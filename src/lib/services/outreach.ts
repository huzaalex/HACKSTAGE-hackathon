import { z } from "zod";
import { prisma, json } from "../db";
import { festivalBrief, generateStructured, llmConfigured } from "./llm";
import { getCampaign } from "./campaign";
import { getCreator } from "./creators";
import { AppError } from "../errors";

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
  if (c.country.language === "hu") {
    const huHook = videos[0] ? `„${videos[0].title}” című tartalmat` : c.niche ? `${c.niche} témájú tartalmaidat` : "legutóbbi tartalmaidat";
    const subject = "Együttműködési ötlet: Beach, Please!";
    const text = {
      short: `Szia ${name},\n\nA Beach, Please! fesztivál csapatából írok. Nagyon tetszett ${huHook}, és úgy gondoljuk, hogy a közönséged ${country} piacán szívesen találkozna a romániai Fekete-tenger partján rendezett fesztiválunkkal. Nyitott lennél egy tartalmi együttműködésre? Szívesen megosztjuk a részleteket.\n\nÜdv,\n[Neved]`,
      detailed: `Szia ${name},\n\nA Beach, Please! nemzetközi marketingcsapatából írok. A Costinești-ben, Románia Fekete-tengeri partján rendezett hip-hop és trap fesztiválon dolgozunk. Megtaláltam ${huHook}, és a stílusod illik ahhoz a közösséghez, amelyet ${country} piacáról szeretnénk elhozni.\n\nAlkotói együttműködéseket tervezünk a következő kiadásra: fesztiváltartalmakat, utazást és kulisszák mögötti formátumokat, amelyek illeszkednek a ${c.platform === "youtube" ? "csatornádhoz" : "fiókodhoz"}. A koncepciót együtt alakítanánk ki, hogy valóban hasonlítsa a saját tartalmaidat, ne egy reklámot.\n\nHa érdekel, szívesen beszélgetnék röviden, megosztanám a részleteket, és meghallgatnám az ötleteidet.\n\nÜdv,\n[Neved]\nBeach, Please! marketing`,
      casual: `Sziasztok ${name}!\n\nNagyon tetszett ${huHook}. A Beach, Please! csapatától írok — ez a hip-hop és trap fesztivál a román tengerparton. Nagyon szívesen látnánk egy fesztiváltartalom-projektet a közönségeddel ${country} piacáról. Beszélgetnél róla?\n\n[Neved]`,
    }[variant];
    return { language: "hu", subject, message: text };
  }
  if (c.country.language === "ro") {
    const roHook = videos[0] ? `clipul „${videos[0].title}”` : c.niche ? `conținutul despre ${c.niche}` : "conținutul recent";
    const subject = "Idee de colaborare: Beach, Please!";
    const text = {
      short: `Salut ${name},\n\nScriem din partea echipei Beach, Please! Ne-a plăcut ${roHook}, iar publicul tău din ${country} ar putea aprecia festivalul de pe litoralul românesc al Mării Negre. Ai fi deschis la o colaborare de conținut? Îți împărtășim detalii.\n\nToate cele bune,\n[Numele tău]`,
      detailed: `Salut ${name},\n\nLucrez în echipa de marketing internațional Beach, Please!, festivalul hip-hop și trap de la Costinești, pe litoralul românesc al Mării Negre. Am descoperit ${roHook}, iar stilul tău se potriveste comunității pe care dorim să o aducem din ${country}.\n\nPlanificăm colaborări cu creatori pentru următoarea ediție: conținut despre festival, călătorii și format behind-the-scenes pentru ${c.platform === "youtube" ? "canalul" : "contul"} tău. Vom construi conceptul împreună, astfel încât să rămână autentic, nu să arate ca o reclamă.\n\nDacă ești interesat, mi-ar plăcea o scurtă conversație pentru a împărtăși detalii și a auzi ideile tale.\n\nToate cele bune,\n[Numele tău]\nBeach, Please! marketing`,
      casual: `Hei ${name}!\n\nNe-a plăcut ${roHook}. Suntem echipa Beach, Please! (festivalul hip-hop de pe litoralul românesc). Ne-ar face plăcere să creezi conținut pentru comunitatea ta din ${country}. Ai vrea să discutăm?\n\n[Numele tău]`,
    }[variant];
    return { language: "ro", subject, message: text };
  }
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
  let templateNote: string | null = null;

  if (llmConfigured()) {
    try {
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
          `Write every part of the message, including subject and englishSummary, in the language with ISO code "${language}". If that is unclear, use the main language of ${c.country.name}.`,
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
    } catch (e) {
      if (!(e instanceof AppError) || e.code !== "LLM_RATE_LIMIT") throw e;
      out = templateMessage(c, variant);
      generator = "TEMPLATE";
      templateNote = "AI provider rate limit hit: localised template used. Retry later for an AI-generated draft.";
    }
  } else {
    out = templateMessage(c, variant);
    generator = "TEMPLATE";
    templateNote = "No AI provider configured: localised template. Set GEMINI_API_KEY or ANTHROPIC_API_KEY for AI-generated drafts.";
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
        ? templateNote
        : "AI-generated draft. Review before sending.",
    createdAt: saved.createdAt,
  };
}

export async function listOutreach(creatorId: string) {
  return prisma.outreachMessage.findMany({ where: { creatorId }, orderBy: { createdAt: "desc" } });
}
