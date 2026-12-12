import { z } from "zod";
import { prisma, json } from "../db";
import { floor2 } from "../domain/budget";
import { projectOutcome } from "../domain/outcomes";
import { getCountry } from "./countries";
import { assumptionsOf, getCampaign } from "./campaign";
import { computeRecommendation } from "./simulation";
import { listArtists } from "./music";
import { listCreators } from "./creators";
import { festivalBrief, generateStructured } from "./llm";

const StrategySchema = z.object({
  opportunityOverview: z.string(),
  campaignAngle: z.string(),
  slogans: z.array(z.object({ text: z.string(), language: z.string(), explanation: z.string() })),
  socialCopy: z.array(z.object({ platform: z.string(), text: z.string(), language: z.string(), explanation: z.string() })),
  contentConcepts: z.array(z.object({ platform: z.enum(["tiktok", "instagram"]), title: z.string(), concept: z.string() })),
  recommendedCreators: z.array(z.object({ creatorId: z.string(), why: z.string() })),
  outreachMessages: z.array(z.object({ creatorId: z.string(), language: z.string(), message: z.string() })),
  localArtists: z.array(z.object({ name: z.string(), why: z.string() })),
  emergingArtists: z.array(z.object({ name: z.string(), why: z.string() })),
  budgetCommentary: z.string(),
  risks: z.array(z.string()),
  nextActions: z.array(z.string()),
  dataCaveats: z.array(z.string()),
});

export const strategyInput = z.object({
  country: z.string().trim().length(2),
  explanationLanguage: z.enum(["en", "ro"]).default("en"),
});

/** Inputs are computed here (CALCULATED); the model only writes the narrative on top of them. */
async function gatherInputs(code: string) {
  const country = await getCountry(code);
  const { c, budget, rec, live, week } = await computeRecommendation();
  const row = live.rows.find((r) => r.countryId === country.id)!;
  const allocation = rec.rows.find((r) => r.countryId === country.id)!;
  const a = assumptionsOf(c);
  const minPct = country.minAllocationPct ?? c.minAllocationPct;
  const maxPct = country.maxAllocationPct ?? c.maxAllocationPct;
  const scenario = (name: string, amount: number) => {
    const o = projectOutcome(amount, country.cpa, a);
    return { name, weeklyBudget: amount, ...o, overRemainingWeeks: { budget: amount * budget.remainingWeeks, tourists: o.tourists * budget.remainingWeeks } };
  };
  const creators = (await listCreators(country.code, { limit: 6 })).map((k) => ({
    creatorId: k.id,
    name: k.name,
    status: k.status,
    language: k.language,
    subscribers: k.verified.subscriberCount,
    recentTitles: (k.verified.recentVideos as { title: string }[]).map((v) => v.title).slice(0, 3),
    overallScore: Math.round(k.calculated.overallScore),
    countryInferred: k.countryInferred,
  }));
  const top = (await listArtists({ country: country.code, view: "top" })).artists;
  const rising = (await listArtists({ country: country.code, view: "rising" })).artists;
  return {
    country: { code: country.code, name: country.name, language: country.language, cpa: country.cpa, cpaStatus: country.cpaStatus },
    strategicScores: { potential: country.potential, accessibility: country.accessibility, lineupFit: country.lineupFit, status: country.scoreStatus },
    ranking: { week: live.week, rank: row.rank, of: live.rows.length, score: Math.round(row.score * 10) / 10, movementCause: row.movementCause, status: "CALCULATED" },
    assumptions: { ...a, status: "USER_PROVIDED", note: "assumptions, not facts" },
    budget: {
      nextWeek: week,
      weekBudget: budget.nextWeek!.budget,
      remainingWeeks: budget.remainingWeeks,
      suggestedWeeklyBudget: allocation.amount,
      suggestedShare: allocation.pct,
      status: "CALCULATED",
    },
    scenarios: [
      scenario("conservative (minimum share)", floor2(minPct * budget.nextWeek!.budget)),
      scenario("recommended", allocation.amount),
      scenario("aggressive (maximum share)", floor2(maxPct * budget.nextWeek!.budget)),
    ],
    creators,
    topArtists: top.slice(0, 10).map((x) => ({ name: x.name, genre: x.genre, rank: x.currentRank, trend: x.trend, festivalFit: Math.round(x.festivalFitScore), status: x.status })),
    emergingArtists: rising.slice(0, 6).map((x) => ({ name: x.name, genre: x.genre, rank: x.currentRank, momentum: Math.round(x.momentumScore), status: x.status })),
  };
}

export async function generateStrategy(input: z.infer<typeof strategyInput>) {
  const inputs = await gatherInputs(input.country);
  const explain = input.explanationLanguage === "ro" ? "Romanian" : "English";
  const { data, model } = await generateStructured({
    system:
      "You are a senior festival marketing strategist. Use ONLY the data provided. Never invent statistics, follower counts, " +
      "prices, dates or artist names. Every record carries a provenance status; when a recommendation relies on SIMULATED or " +
      "AI_ESTIMATED data, say so in dataCaveats. Budget numbers are already calculated: comment on them, do not change them.",
    prompt: [
      `Festival facts:\n${festivalBrief((await getCampaign()).touristTarget)}`,
      `Country data (JSON):\n${JSON.stringify(inputs, null, 2)}`,
      `Write slogans, social copy and outreach messages in the local language (ISO "${inputs.country.language}").`,
      `Write every explanation, overview, commentary, risk and action in ${explain}.`,
      "recommendedCreators and outreachMessages must use creatorId values from the data. localArtists and emergingArtists must use names from the data.",
      "Give 3–5 slogans, 3–4 social posts, 4 TikTok/Instagram concepts, outreach for the top 2–3 creators, 3–5 risks and 4–6 next actions.",
    ].join("\n\n"),
    schema: StrategySchema,
    effort: "high",
  });

  // drop anything the model referenced that is not in the data
  const creatorIds = new Set(inputs.creators.map((c) => c.creatorId));
  const artistNames = new Set([...inputs.topArtists, ...inputs.emergingArtists].map((a) => a.name));
  const removed: string[] = [];
  const keep = <T>(xs: T[], ok: (x: T) => boolean, label: (x: T) => string) =>
    xs.filter((x) => (ok(x) ? true : (removed.push(label(x)), false)));
  const ai = {
    ...data,
    recommendedCreators: keep(data.recommendedCreators, (x) => creatorIds.has(x.creatorId), (x) => `creator ${x.creatorId}`),
    outreachMessages: keep(data.outreachMessages, (x) => creatorIds.has(x.creatorId), (x) => `outreach ${x.creatorId}`),
    localArtists: keep(data.localArtists, (x) => artistNames.has(x.name), (x) => `artist ${x.name}`),
    emergingArtists: keep(data.emergingArtists, (x) => artistNames.has(x.name), (x) => `artist ${x.name}`),
  };
  const content = {
    country: inputs.country,
    calculated: { status: "CALCULATED", ranking: inputs.ranking, budget: inputs.budget, scenarios: inputs.scenarios },
    ai: { status: "AI_ESTIMATED", model, ...ai },
    removedUnsupportedReferences: removed,
    dataStatuses: {
      creators: [...new Set(inputs.creators.map((c) => c.status))],
      artists: [...new Set(inputs.topArtists.map((a) => a.status))],
      strategicScores: inputs.strategicScores.status,
    },
  };
  const country = await getCountry(input.country);
  const saved = await prisma.campaignStrategy.create({
    data: { countryId: country.id, content: JSON.stringify(content), inputs: JSON.stringify(inputs), model },
  });
  return { id: saved.id, createdAt: saved.createdAt, ...content };
}

export async function latestStrategies(code: string, limit = 5) {
  const country = await getCountry(code);
  const rows = await prisma.campaignStrategy.findMany({ where: { countryId: country.id }, orderBy: { createdAt: "desc" }, take: limit });
  return rows.map((r) => ({ id: r.id, createdAt: r.createdAt, model: r.model, status: r.status, ...json<object>(r.content, {}) }));
}
