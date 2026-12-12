import { existsSync, readFileSync } from "node:fs";
import type { Country } from "@prisma/client";
import { prisma, json } from "../db";
import { AppError } from "../errors";
import { parseLineupCsv } from "../domain/artists";
import { scoreSocialCreator } from "../domain/creator-score";
import { extractJson, groundedDomains, SocialResponseSchema, validateSocialCandidates, type ValidSocialCreator } from "../domain/social-creators";
import { getCampaign } from "./campaign";
import { getCountry } from "./countries";
import { listCreators } from "./creators";
import { festivalBrief, generateGrounded, groundingConfigured } from "./llm";
import { LINEUP_FILE } from "./music";

type Fetch = typeof fetch;
export type SocialMode = "LIVE" | "CACHED" | "STALE_CACHE" | "NOT_CONFIGURED" | "UNAVAILABLE";
type Payload = { ids: string[]; removed: string[]; queries: string[] };

const SYSTEM =
  "You research real social media creators with Google Search. Report only accounts you found on a web page during this search. " +
  "Never invent, complete or guess a handle, a follower count or a source. If you find fewer creators, return fewer. Answer with JSON only.";

async function buildPrompt(country: Country) {
  const lineup = existsSync(LINEUP_FILE) ? parseLineupCsv(readFileSync(LINEUP_FILE, "utf8")).rows : [];
  const genres = [...new Set(lineup.map((a) => a.genre).filter(Boolean))].join(", ") || "hip-hop, rap, trap";
  return [
    `Festival facts:\n${festivalBrief((await getCampaign()).touristTarget)}`,
    `Market: ${country.name} (${country.code}); main language: ${country.language}.`,
    `Festival genres: ${genres}.`,
    `Line-up names (demo data, they may not exist online; use them only as style hints): ${lineup.map((a) => a.artist_name).join(", ") || "n/a"}.`,
    `Task: find up to 8 TikTok and Instagram creators with an audience in ${country.name} who post about hip-hop, rap, trap, festivals, nightlife, music or beach and travel lifestyle, and who could promote this festival to people in ${country.name}.`,
    "Rules:",
    "- Only accounts that appear on a page you found with Google Search. sourceUrl = the exact URL of that page (the original page, not a Google link).",
    "- followers: approximate number stated by the source, or null if it does not say. Never guess.",
    "- audienceCountry: ISO 3166-1 alpha-2 code of the country of the creator's audience, per the source; null if unknown.",
    "- language: ISO 639-1 code of the creator's content language, or null.",
    '- confidence: "high" if the source is the creator\'s own profile or a recent article about them that makes the market clear; "medium" if the source mentions them but details are uncertain; "low" otherwise.',
    "- niche: what they post, in a few words. fitReason: one sentence on why they fit Beach, Please! and this market.",
    "Answer with only this JSON object, no other text:",
    '{"creators":[{"platform":"tiktok or instagram","handle":"...","name":"...","followers":120000,"niche":"...","fitReason":"...","audienceCountry":"HU","language":"hu","sourceUrl":"https://...","confidence":"low, medium or high"}]}',
  ].join("\n");
}

async function saveSocialCreator(country: Country, v: ValidSocialCreator, at: Date) {
  // the fit reason is the model's own argument, so only the niche and name feed the keyword scores
  const s = scoreSocialCreator({ texts: [v.niche, v.name ?? ""], marketMatch: v.audienceCountry === country.code, confidence: v.confidence });
  const data = {
    platform: v.platform,
    name: v.name ?? `@${v.handle}`,
    handle: `@${v.handle}`,
    description: null,
    language: v.language,
    channelCountry: null,
    countryEvidence: "AI_INFERRED",
    url: v.profileUrl,
    recentVideos: "[]",
    subscriberCount: null,
    viewCount: null,
    videoCount: null,
    avgRecentViews: null,
    engagementRate: null,
    audienceScore: s.audienceScore,
    genreScore: s.genreScore,
    festivalScore: s.festivalScore,
    engagementScore: 0,
    overallScore: s.overallScore,
    scoreExplanation: JSON.stringify(s.explanation),
    status: "AI_ESTIMATED",
    followerEstimate: v.followers,
    niche: v.niche,
    fitReason: v.fitReason,
    sourceUrl: v.sourceUrl,
    confidence: v.confidence,
    retrievedAt: at,
  };
  const externalId = `${v.platform}:${v.handle}`;
  return prisma.creator.upsert({
    where: { externalId_countryId: { externalId, countryId: country.id } },
    create: { externalId, countryId: country.id, ...data },
    update: data,
  });
}

const reason = (e: AppError) =>
  e.code === "LLM_RATE_LIMIT"
    ? "Gemini refused the Google Search request (quota or rate limit). On a free key, search grounding may need billing enabled on the Google AI Studio project"
    : e.message;

/**
 * TikTok and Instagram creators from Gemini with Google Search grounding. Everything is AI_ESTIMATED.
 * Cached with the YouTube TTL. Never throws for a provider problem: the panel keeps working and shows the reason.
 */
export async function discoverSocialCreators(code: string, opts: { force?: boolean; fetchImpl?: Fetch } = {}) {
  const country = await getCountry(code);
  const cacheKey = `social:discover:${country.code}`;
  const ttlH = Number(process.env.YOUTUBE_CACHE_TTL_HOURS ?? 24) || 24;
  const cache = await prisma.apiCache.findUnique({ where: { key: cacheKey } });
  const cached = async (mode: SocialMode, error: string | null) => {
    const p = json<Payload>(cache!.payload, { ids: [], removed: [], queries: [] });
    return { mode, error, fetchedAt: cache!.fetchedAt, expiresAt: cache!.expiresAt, removed: p.removed, creators: await listCreators(country.code, { ids: p.ids }) };
  };
  const none = (mode: SocialMode, error: string) => ({ mode, error, fetchedAt: null, expiresAt: null, removed: [] as string[], creators: [] as Awaited<ReturnType<typeof listCreators>> });

  const notConfigured = "GEMINI_API_KEY is not set: TikTok and Instagram creators need Gemini with Google Search";
  if (!groundingConfigured()) return cache ? cached("NOT_CONFIGURED", notConfigured) : none("NOT_CONFIGURED", notConfigured);
  if (cache && cache.expiresAt > new Date() && !opts.force) return cached("CACHED", null);

  try {
    const r = await generateGrounded({ system: SYSTEM, prompt: await buildPrompt(country), fetchImpl: opts.fetchImpl });
    let raw: unknown[];
    try {
      raw = SocialResponseSchema.parse(extractJson(r.text)).creators;
    } catch {
      throw new AppError("Gemini did not return the creator list as JSON", "LLM_INVALID_OUTPUT", 502);
    }
    const { kept, removed } = validateSocialCandidates(raw, groundedDomains(r.chunks));
    const at = new Date();
    const ids: string[] = [];
    for (const v of kept) ids.push((await saveSocialCreator(country, v, at)).id);
    const payload = JSON.stringify({ ids, removed, queries: r.queries } satisfies Payload);
    const expiresAt = new Date(at.getTime() + ttlH * 3_600_000);
    await prisma.apiCache.upsert({
      where: { key: cacheKey },
      create: { key: cacheKey, payload, fetchedAt: at, expiresAt },
      update: { payload, fetchedAt: at, expiresAt, lastError: null },
    });
    await prisma.dataSource.upsert({
      where: { key: "gemini:google-search" },
      create: {
        key: "gemini:google-search",
        name: "Gemini with Google Search grounding (TikTok, Instagram)",
        status: "AI_ESTIMATED",
        description: "Creators found by web search. Followers are approximate; nothing is measured. Creators without a real web source are removed.",
        url: "https://ai.google.dev/gemini-api/docs/google-search",
        retrievedAt: at,
      },
      update: { retrievedAt: at },
    });
    return { mode: "LIVE" as SocialMode, error: null, fetchedAt: at, expiresAt, removed, creators: await listCreators(country.code, { ids }) };
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    const msg = reason(e);
    if (cache) {
      await prisma.apiCache.update({ where: { key: cacheKey }, data: { lastError: msg } });
      return cached("STALE_CACHE", msg);
    }
    return none("UNAVAILABLE", msg);
  }
}
