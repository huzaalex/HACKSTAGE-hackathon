import { z } from "zod";
import { prisma, json } from "../db";
import { festivalBrief, generateStructured, llmConfigured } from "./llm";
import { getCampaign } from "./campaign";
import { getCreator } from "./creators";

export const OUTREACH_VARIANTS = ["short", "detailed", "casual"] as const;
export type OutreachVariant = (typeof OUTREACH_VARIANTS)[number];

const VARIANT_GUIDE: Record<OutreachVariant, string> = {
  short: "Under 90 words. Direct, one clear ask.",
  detailed: "150–250 words. Explain the collaboration idea, what the creator would get, and a concrete next step.",
  casual: "Relaxed, friendly tone as from one music fan to another. Under 130 words. No slang that would read as forced.",
};

const OutreachSchema = z.object({
  language: z.string().describe("ISO 639-1 code of the language the message is written in"),
  subject: z.string(),
  message: z.string(),
  englishSummary: z.string().describe("One-sentence English summary for the marketing team"),
});

type CreatorWithCountry = Awaited<ReturnType<typeof getCreator>>;

const PLATFORM_NAME: Record<string, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" };
// first contact on TikTok/Instagram is a direct message, not an email
const PLATFORM_GUIDE: Record<string, string> = {
  tiktok: "Format: a TikTok direct message. At most 60 words whatever the variant, casual and quick to read, no formal greeting. The subject is a 3–6 word preview line.",
  instagram: "Format: an Instagram direct message. At most 90 words whatever the variant, friendly, one or two short paragraphs. The subject is a 3–6 word preview line.",
};

/** No-LLM fallback: English template personalised from stored data. */
function templateMessage(c: CreatorWithCountry, variant: OutreachVariant) {
  const videos = json<{ title: string }[]>(c.recentVideos, []);
  const hook = videos[0] ? `your video "${videos[0].title}"` : c.niche ? `your ${PLATFORM_NAME[c.platform] ?? ""} content about ${c.niche}` : "your recent videos";
  const name = c.name;
  const country = c.country.name;
  const text = {
    short: `Hi ${name},\n\nI'm on the Beach, Please! festival team. We loved ${hook} and think your audience in ${country} would enjoy the festival on the Romanian Black Sea coast. Would you be open to a content collaboration? Happy to share details.\n\nBest,\n[Your name]`,
    detailed: `Hi ${name},\n\nI work on the international marketing team for Beach, Please!, the hip-hop and trap festival in Costinești on Romania's Black Sea coast. I came across ${hook}, and your style fits the community we want to bring from ${country}.\n\nWe're planning creator collaborations for the next edition: festival content, travel and behind-the-scenes formats built around your ${c.platform === "youtube" ? "channel" : "account"}. We'd shape the concept with you so it feels like your content, not an ad.\n\nIf you're interested, I'd love a short call to share the details and hear your ideas.\n\nBest,\n[Your name]\nBeach, Please! marketing`,
    casual: `Hey ${name}!\n\nBig fan of ${hook}. I'm with the Beach, Please! team (the hip-hop festival on the beach in Romania 🌊). We'd love to have you on board for some festival content with your crew from ${country}. Up for a chat?\n\n[Your name]`,
  }[variant];
  return { language: "en", subject: "Collaboration idea: Beach, Please! festival", message: text };
}

export async function generateOutreach(creatorId: string, variant: OutreachVariant) {
  const c = await getCreator(creatorId);
  const language = c.language ?? c.country.language;
  let out: { language: string; subject: string; message: string; englishSummary?: string };
  let generator: "LLM" | "TEMPLATE";
  let model: string | null = null;

  if (llmConfigured()) {
    const videos = json<{ title: string }[]>(c.recentVideos, []).map((v) => v.title);
    const platform = PLATFORM_NAME[c.platform] ?? c.platform;
    const r = await generateStructured({
      system:
        "You write first-contact collaboration proposals from a festival marketing team to content creators. " +
        "Sound like a real person who watched their content: specific, warm, plain. Avoid generic AI phrasing, " +
        "superlatives, emoji walls and clichés like 'I hope this message finds you well'. Never invent facts, numbers, fees or dates.",
      prompt: [
        `Festival facts:\n${festivalBrief((await getCampaign()).touristTarget)}`,
        `Creator (${c.status === "SIMULATED" ? "SIMULATED demo profile" : c.status === "AI_ESTIMATED" ? `${platform} account found by web search; details are estimates` : "public YouTube data"}):`,
        `- ${platform} account: ${c.name}${c.handle ? ` (${c.handle})` : ""}`,
        `- Market: ${c.country.name}; content language: ${language}`,
        ...(c.niche ? [`- Niche: ${c.niche}`] : []),
        `- Description: ${c.description ?? "n/a"}`,
        `- Recent video titles: ${videos.join(" | ") || "n/a"}`,
        `Write the message in the language with ISO code "${language}". If that is unclear, use the main language of ${c.country.name}.`,
        `Variant "${variant}": ${VARIANT_GUIDE[variant]}`,
        ...(PLATFORM_GUIDE[c.platform] ? [PLATFORM_GUIDE[c.platform]] : []),
        videos.length
          ? "Reference one specific piece of their content."
          : "Reference their niche in general terms. Do not mention any specific post or video: none is known.",
        "End with a simple next step. Sign as [Your name], Beach, Please! team.",
      ].join("\n"),
      schema: OutreachSchema,
      effort: "medium",
    });
    out = r.data;
    model = r.model;
    generator = "LLM";
  } else {
    out = templateMessage(c, variant);
    generator = "TEMPLATE";
  }

  const saved = await prisma.outreachMessage.create({
    data: {
      creatorId: c.id,
      variant,
      language: out.language,
      text: `${out.subject}\n\n${out.message}`,
      generator,
      model,
      status: generator === "LLM" ? "AI_ESTIMATED" : "CALCULATED",
    },
  });
  return {
    id: saved.id,
    creatorId: c.id,
    creatorName: c.name,
    variant,
    language: out.language,
    subject: out.subject,
    message: out.message,
    englishSummary: out.englishSummary ?? null,
    generator,
    model,
    status: saved.status,
    editable: true,
    sent: false, // never sent automatically
    note:
      generator === "TEMPLATE"
        ? "No AI provider configured: English template. Set GEMINI_API_KEY or ANTHROPIC_API_KEY for messages in the creator's language."
        : "AI-generated draft. Review before sending.",
    createdAt: saved.createdAt,
  };
}

export async function listOutreach(creatorId: string) {
  return prisma.outreachMessage.findMany({ where: { creatorId }, orderBy: { createdAt: "desc" } });
}
