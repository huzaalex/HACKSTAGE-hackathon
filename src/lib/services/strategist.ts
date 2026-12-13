import { z } from "zod";
import { prisma, json } from "../db";
import { floor2 } from "../domain/budget";
import { projectOutcome } from "../domain/outcomes";
import { getCountry } from "./countries";
import { assumptionsOf, getCampaign } from "./campaign";
import { computeRecommendation } from "./simulation";
import { listArtists } from "./music";
import { bestCreators } from "./creators";
import { festivalBrief, generateStructured } from "./llm";
import { AppError } from "../errors";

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
  explanationLanguage: z.enum(["en", "ro"]).optional(),
});

const LANGUAGE_NAMES: Record<string, string> = {
  bg: "Bulgarian",
  cs: "Czech",
  de: "German",
  el: "Greek",
  en: "English",
  es: "Spanish",
  fr: "French",
  he: "Hebrew",
  hu: "Hungarian",
  it: "Italian",
  nl: "Dutch",
  pl: "Polish",
  tr: "Turkish",
};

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
  const creators = (await bestCreators(country.code, 6)).map((k) => ({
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
  const countryLanguage = LANGUAGE_NAMES[inputs.country.language] ?? inputs.country.language;
  let data: z.infer<typeof StrategySchema>;
  let model: string;
  try {
    ({ data, model } = await generateStructured({
      system:
        "You are a senior festival marketing strategist. Use ONLY the data provided. Never invent statistics, follower counts, " +
        "prices, dates or artist names. Every record carries a provenance status; when a recommendation relies on SIMULATED or " +
        "AI_ESTIMATED data, say so in dataCaveats. Budget numbers are already calculated: comment on them, do not change them.",
      prompt: [
        `Festival facts:\n${festivalBrief((await getCampaign()).touristTarget)}`,
        `Country data (JSON):\n${JSON.stringify(inputs, null, 2)}`,
        `Write ALL generated text in ${countryLanguage}, the main language of ${inputs.country.name} (ISO "${inputs.country.language}").`,
        "This includes opportunityOverview, campaignAngle, every slogan, slogan explanation, social copy, social explanation, content concept title and concept, creator reasons, outreach messages, artist reasons, budgetCommentary, every risk and every nextAction.",
        "Do not switch to English or another language.",
        "recommendedCreators and outreachMessages must use creatorId values from the data. localArtists and emergingArtists must use names from the data.",
        "Give 3–5 slogans, 3–4 social posts, 4 TikTok/Instagram concepts, outreach for the top 2–3 creators, 3–5 risks and 4–6 next actions.",
      ].join("\n\n"),
      schema: StrategySchema,
      effort: "high",
    }));
  } catch (e) {
    if (!(e instanceof AppError) || e.code !== "LLM_RATE_LIMIT") throw e;
    const local = inputs.country.language === "ro";
    const hungarian = inputs.country.language === "hu";
    data = {
      opportunityOverview: hungarian
        ? `${inputs.country.name} a(z) ${inputs.ranking.rank}. helyen áll a ${inputs.ranking.of} piac közül, és a következő hétre javasolt költségvetése ${inputs.budget.suggestedWeeklyBudget.toLocaleString("hu-HU")} EUR.`
        : local
        ? `${inputs.country.name} este poziționat pe locul ${inputs.ranking.rank} din ${inputs.ranking.of}, cu un buget recomandat de ${inputs.budget.suggestedWeeklyBudget.toLocaleString("ro-RO")} EUR în săptămâna următoare.`
        : `${inputs.country.name} ranks ${inputs.ranking.rank} of ${inputs.ranking.of}, with a recommended budget of ${inputs.budget.suggestedWeeklyBudget.toLocaleString("en-GB")} EUR for the next week.`,
      campaignAngle: hungarian ? "Helyi növekedés a Beach, Please! fesztiválon" : local ? "Creștere locală pentru Beach, Please!" : "Local growth for Beach, Please!",
      slogans: [
        { text: hungarian ? "Fedezd fel a hangot. Gyere a fesztiválra!" : local ? "Sună românește. Trăiește festivalul." : "Discover the sound. Join the festival.", language: inputs.country.language, explanation: hungarian ? "Közvetlen meghívás a célközönségnek." : local ? "Mesaj direct pentru publicul țintă." : "Direct invitation for the target audience." },
        { text: hungarian ? "A zenétől a tengerpartig." : local ? "Din iubirea ta pentru muzică, spre litoral." : "From your music taste to the coastline.", language: inputs.country.language, explanation: hungarian ? "A helyi kultúrát köti össze az utazással." : local ? "Conectează cultura locală cu călătoria." : "Connects local culture with travel." },
      ],
      socialCopy: [
        { platform: "TikTok", text: hungarian ? `Fedezd fel ${inputs.country.name} művészeit és alkotóit a Beach, Please! fesztiválon!` : local ? `Descoperă artiști și creatori din ${inputs.country.name} pentru Beach, Please!` : `Discover artists and creators from ${inputs.country.name} for Beach, Please!`, language: inputs.country.language, explanation: hungarian ? "Felfedező jellegű bejegyzés." : local ? "Postare de descoperire." : "Discovery post." },
      ],
      contentConcepts: [
        { platform: "tiktok", title: hungarian ? "Út a fesztiválhoz" : local ? "Drumul către festival" : "The road to the festival", concept: hungarian ? "Készíts rövid tartalmat a zenéről és a tengerpartra vezető utazásról." : local ? "Creează conținut scurt despre muzică și călătoria spre litoral." : "Create short content about music and the trip to the coast." },
        { platform: "instagram", title: hungarian ? "A piac portréja" : local ? "Profilul pieței" : "Market profile", concept: hungarian ? "Mutasd be a helyi adatokból rendelkezésre álló alkotókat és művészeket." : local ? "Prezintă creatorii și artiștii relevanți din datele locale." : "Present relevant creators and artists from the local data." },
      ],
      recommendedCreators: inputs.creators.slice(0, 3).map((creator) => ({ creatorId: creator.creatorId, why: hungarian ? "Ez az alkotó rendelkezik a kiválasztott piacra vonatkozó legerősebb elérhető adatokkal." : local ? "Creatorul are cele mai bune date disponibile pentru piața selectată." : "This creator has the strongest available data for the selected market." })),
      outreachMessages: inputs.creators.slice(0, 2).map((creator) => ({
        creatorId: creator.creatorId,
        language: inputs.country.language,
        message: hungarian ? `Szia ${creator.name}, érdekel a Beach, Please! tartalomkészítési együttműködés?` : local ? `Salut ${creator.name}, ești interesat să creezi conținut pentru Beach, Please!?` : `Hi ${creator.name}, would you be interested in creating content for Beach, Please!?`,
      })),
      localArtists: inputs.topArtists.slice(0, 3).map((artist) => ({ name: artist.name, why: hungarian ? "A helyi piaci adatokban vezető előadó." : local ? "Artist de top în datele pieței locale." : "Top artist in the local market data." })),
      emergingArtists: inputs.emergingArtists.slice(0, 3).map((artist) => ({ name: artist.name, why: hungarian ? "Releváns lendületet mutat az elérhető adatokban." : local ? "Arată un impuls relevant în datele disponibile." : "Shows relevant momentum in the available data." })),
      budgetCommentary: hungarian
        ? `A következő hét ajánlott költségvetése automatikusan ${inputs.budget.suggestedWeeklyBudget.toLocaleString("hu-HU")} EUR.`
        : local
        ? `Bugetul recomandat pentru următoarea săptămână este calculat automat la ${inputs.budget.suggestedWeeklyBudget.toLocaleString("ro-RO")} EUR.`
        : `The recommended next-week budget is calculated at ${inputs.budget.suggestedWeeklyBudget.toLocaleString("en-GB")} EUR.`,
      risks: [
        hungarian ? "Az alkotói és előadói adatok részben szimuláltak lehetnek." : local ? "Datele creaturilor și ale artiștilor pot fi simulate." : "Creator and artist records may be simulated.",
        hungarian ? "A valós költségeket és elérést ellenőrizni kell." : local ? "Costurile și acoperirea reală trebuie validată." : "Real costs and reach must be validated.",
      ],
      nextActions: [
        hungarian ? "Ellenőrizd az ajánlott alkotókat." : local ? "Validează creatorii recomandați." : "Validate the recommended creators.",
        hungarian ? "Teszteld a két tartalomkoncepciót." : local ? "Testează cele două concepte de conținut." : "Test the two content concepts.",
        hungarian ? "Kövesd a költségvetést és a heti eredményeket." : local ? "Monitorizează bugetul și rezultatele săptămânale." : "Monitor budget and weekly results.",
        hungarian ? "Próbáld újra az MI-stratégiát a szolgáltatói korlát visszaállása után." : local ? "Reîncearcă strategia AI după ridicarea limitei." : "Retry the AI strategy after the provider limit resets.",
      ],
      dataCaveats: [
        hungarian
          ? "Ez a stratégia helyileg készült, mert a mesterséges intelligencia szolgáltató ideiglenesen korlátozza a használatot."
          : local
            ? "Strategia a fost generată local deoarece AI provider-ul este temporar limitat."
            : "This strategy was generated locally because the AI provider is temporarily rate-limited.",
      ],
    };
    model = "calculated-template";
  }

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
