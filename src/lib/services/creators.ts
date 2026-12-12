import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { Country, Creator } from "@prisma/client";
import { prisma, json } from "../db";
import { AppError, notFound } from "../errors";
import { MIN_AVG_VIEWS, MIN_SUBSCRIBERS, scoreCreator, type CountryEvidence } from "../domain/creator-score";
import { DATA_DIR, getCountry } from "./countries";

const API = "https://www.googleapis.com/youtube/v3";
export const CREATORS_FILE = path.join(DATA_DIR, "creators_simulated.csv");

type Fetch = typeof fetch;
type RecentVideo = { title: string; views: number | null; likes: number | null; comments: number | null; publishedAt: string | null };

interface CreatorRecord {
  externalId: string;
  name: string;
  handle: string | null;
  description: string | null;
  language: string | null;
  channelCountry: string | null;
  countryEvidence: CountryEvidence;
  url: string | null;
  subscriberCount: number | null;
  viewCount: number | null;
  videoCount: number | null;
  recentVideos: RecentVideo[];
  avgViews: number | null;
  avgLikes: number | null;
  avgComments: number | null;
  status: "VERIFIED_API" | "SIMULATED";
}

const avg = (xs: (number | null)[]) => {
  const k = xs.filter((x): x is number => x !== null);
  return k.length ? k.reduce((a, b) => a + b, 0) / k.length : null;
};

async function saveCreator(country: Country, r: CreatorRecord, retrievedAt: Date) {
  const s = scoreCreator({
    subscriberCount: r.subscriberCount,
    avgViews: r.avgViews,
    avgLikes: r.avgLikes,
    avgComments: r.avgComments,
    texts: [r.name, r.description ?? "", ...r.recentVideos.map((v) => v.title)],
    countryEvidence: r.countryEvidence,
  });
  const data = {
    name: r.name,
    handle: r.handle,
    description: r.description,
    language: r.language,
    channelCountry: r.channelCountry,
    countryEvidence: r.countryEvidence,
    url: r.url,
    recentVideos: JSON.stringify(r.recentVideos),
    subscriberCount: r.subscriberCount,
    viewCount: r.viewCount,
    videoCount: r.videoCount,
    avgRecentViews: r.avgViews,
    engagementRate: s.engagementRate,
    audienceScore: s.audienceScore,
    genreScore: s.genreScore,
    festivalScore: s.festivalScore,
    engagementScore: s.engagementScore,
    overallScore: s.overallScore,
    scoreExplanation: JSON.stringify(s.explanation),
    status: r.status,
    retrievedAt,
  };
  const creator = await prisma.creator.upsert({
    where: { externalId_countryId: { externalId: r.externalId, countryId: country.id } },
    create: { externalId: r.externalId, countryId: country.id, ...data },
    update: data,
  });
  await prisma.creatorStat.create({
    data: {
      creatorId: creator.id,
      subscriberCount: r.subscriberCount,
      viewCount: r.viewCount,
      videoCount: r.videoCount,
      avgRecentViews: r.avgViews,
      engagementRate: s.engagementRate,
      status: r.status,
      retrievedAt,
    },
  });
  return creator;
}

// ---------- SIMULATED fallback ----------

const simRow = z.object({
  country_code: z.string().toUpperCase().length(2),
  channel_id: z.string().startsWith("SIM-"),
  channel_name: z.string().min(1),
  handle: z.string(),
  language: z.string(),
  description: z.string(),
  subscriber_count: z.coerce.number().int().nonnegative(),
  view_count: z.coerce.number().int().nonnegative(),
  video_count: z.coerce.number().int().nonnegative(),
  avg_recent_views: z.coerce.number().nonnegative(),
  avg_recent_likes: z.coerce.number().nonnegative(),
  avg_recent_comments: z.coerce.number().nonnegative(),
  recent_video_titles: z.string(),
  country_evidence: z.enum(["API_COUNTRY", "LANGUAGE_INFERRED", "SEARCH_REGION_INFERRED"]),
  data_status: z.literal("SIMULATED"),
});

export async function loadSimulatedCreators(file = CREATORS_FILE) {
  if (!existsSync(/*turbopackIgnore: true*/ file)) throw new AppError("Simulated creator CSV not found", "CSV_MISSING", 404);
  const rows = z.array(simRow).parse(parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8"), { columns: true, skip_empty_lines: true, trim: true, bom: true }));
  const countries = new Map((await prisma.country.findMany()).map((c) => [c.code, c]));
  const at = new Date();
  let n = 0;
  for (const r of rows) {
    const country = countries.get(r.country_code);
    if (!country) continue;
    await saveCreator(
      country,
      {
        externalId: r.channel_id,
        name: r.channel_name,
        handle: r.handle,
        description: r.description,
        language: r.language,
        channelCountry: r.country_evidence === "API_COUNTRY" ? r.country_code : null,
        countryEvidence: r.country_evidence,
        url: null,
        subscriberCount: r.subscriber_count,
        viewCount: r.view_count,
        videoCount: r.video_count,
        recentVideos: r.recent_video_titles.split(" | ").map((title) => ({ title, views: null, likes: null, comments: null, publishedAt: null })),
        avgViews: r.avg_recent_views,
        avgLikes: r.avg_recent_likes,
        avgComments: r.avg_recent_comments,
        status: "SIMULATED",
      },
      at,
    );
    n++;
  }
  await prisma.dataSource.upsert({
    where: { key: "csv:creators-simulated" },
    create: { key: "csv:creators-simulated", name: "Simulated creator fallback", status: "SIMULATED", retrievedAt: at },
    update: { retrievedAt: at },
  });
  return n;
}

// ---------- YouTube Data API v3 ----------

class YouTubeError extends Error {}

async function yt<T>(fetchImpl: Fetch, endpoint: string, params: Record<string, string>, key: string): Promise<T> {
  const qs = new URLSearchParams({ ...params, key });
  const res = await fetchImpl(`${API}/${endpoint}?${qs}`);
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  // never echo the URL: it carries the key
  if (!res.ok) throw new YouTubeError(`YouTube ${endpoint} failed (${res.status}): ${body.error?.message ?? res.statusText}`);
  return body as T;
}

const num = (s?: string) => (s === undefined ? null : Number(s));
const chunk = <T>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

export const DEFAULT_QUERY = "rap hip hop trap music festival";

/** ~120 quota units per call: search (100) + channels (1) + playlistItems (1 per channel) + videos (1 per 50). */
async function fetchLive(country: Country, query: string, key: string, fetchImpl: Fetch): Promise<CreatorRecord[]> {
  const after = new Date(Date.now() - 180 * 86_400_000).toISOString();
  const search = await yt<{ items?: { snippet: { channelId: string } }[] }>(
    fetchImpl,
    "search",
    { part: "snippet", type: "video", q: query, regionCode: country.code, relevanceLanguage: country.language, maxResults: "25", publishedAfter: after },
    key,
  );
  const channelIds = [...new Set((search.items ?? []).map((i) => i.snippet.channelId))].slice(0, 15);
  if (!channelIds.length) return [];

  type Ch = {
    id: string;
    snippet: { title: string; description?: string; customUrl?: string; country?: string; defaultLanguage?: string };
    statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  };
  const channels = await yt<{ items?: Ch[] }>(fetchImpl, "channels", { part: "snippet,statistics,contentDetails", id: channelIds.join(","), maxResults: "50" }, key);

  const uploads = new Map<string, string[]>();
  for (const ch of channels.items ?? []) {
    const pl = ch.contentDetails?.relatedPlaylists?.uploads;
    if (!pl) continue;
    const items = await yt<{ items?: { contentDetails: { videoId: string } }[] }>(fetchImpl, "playlistItems", { part: "contentDetails", playlistId: pl, maxResults: "5" }, key);
    uploads.set(ch.id, (items.items ?? []).map((i) => i.contentDetails.videoId));
  }
  type Vid = {
    id: string;
    snippet: { title: string; publishedAt?: string; defaultAudioLanguage?: string; defaultLanguage?: string };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  };
  const videos = new Map<string, Vid>();
  for (const ids of chunk([...uploads.values()].flat(), 50)) {
    const v = await yt<{ items?: Vid[] }>(fetchImpl, "videos", { part: "snippet,statistics", id: ids.join(",") }, key);
    for (const it of v.items ?? []) videos.set(it.id, it);
  }

  return (channels.items ?? []).map((ch) => {
    const vids = (uploads.get(ch.id) ?? []).map((id) => videos.get(id)).filter((v): v is Vid => !!v);
    const recent: RecentVideo[] = vids.map((v) => ({
      title: v.snippet.title,
      views: num(v.statistics?.viewCount),
      likes: num(v.statistics?.likeCount), // null when the creator hides likes
      comments: num(v.statistics?.commentCount),
      publishedAt: v.snippet.publishedAt ?? null,
    }));
    const langs = [ch.snippet.defaultLanguage, ...vids.map((v) => v.snippet.defaultAudioLanguage ?? v.snippet.defaultLanguage)]
      .filter(Boolean)
      .map((l) => l!.toLowerCase().slice(0, 2));
    const evidence: CountryEvidence =
      ch.snippet.country === country.code ? "API_COUNTRY" : langs.includes(country.language) ? "LANGUAGE_INFERRED" : "SEARCH_REGION_INFERRED";
    return {
      externalId: ch.id,
      name: ch.snippet.title,
      handle: ch.snippet.customUrl ?? null,
      description: ch.snippet.description ?? null,
      language: langs[0] ?? null,
      channelCountry: ch.snippet.country ?? null,
      countryEvidence: evidence,
      url: `https://www.youtube.com/channel/${ch.id}`,
      subscriberCount: ch.statistics?.hiddenSubscriberCount ? null : num(ch.statistics?.subscriberCount),
      viewCount: num(ch.statistics?.viewCount),
      videoCount: num(ch.statistics?.videoCount),
      recentVideos: recent,
      avgViews: avg(recent.map((v) => v.views)),
      avgLikes: avg(recent.map((v) => v.likes)),
      avgComments: avg(recent.map((v) => v.comments)),
      status: "VERIFIED_API" as const,
    };
  });
}

export type DiscoveryMode = "LIVE" | "CACHED" | "STALE_CACHE" | "SIMULATED_FALLBACK";

/**
 * Live discovery with a DB cache. On API failure: stale cache if any (flagged), else the SIMULATED set (flagged).
 * Real data is never silently replaced.
 */
export async function discoverCreators(code: string, opts: { query?: string; force?: boolean; fetchImpl?: Fetch } = {}) {
  const country = await getCountry(code);
  const query = opts.query?.trim() || DEFAULT_QUERY;
  const key = process.env.YOUTUBE_API_KEY;
  const ttlH = Number(process.env.YOUTUBE_CACHE_TTL_HOURS ?? 24) || 24;
  const cacheKey = `yt:discover:${country.code}:${query.toLowerCase()}`;
  const cache = await prisma.apiCache.findUnique({ where: { key: cacheKey } });
  const fromCache = async (mode: DiscoveryMode, error?: string) => ({
    mode,
    stale: mode === "STALE_CACHE",
    error: error ?? null,
    fetchedAt: cache!.fetchedAt,
    expiresAt: cache!.expiresAt,
    creators: await listCreators(country.code, { ids: json<string[]>(cache!.payload, []) }),
  });
  const fallback = async (reason: string) => ({
    mode: "SIMULATED_FALLBACK" as DiscoveryMode,
    stale: false,
    error: reason,
    fetchedAt: null,
    expiresAt: null,
    creators: await listCreators(country.code, { status: "SIMULATED" }),
  });

  if (!key) return fallback("YOUTUBE_API_KEY is not set: showing SIMULATED creators");
  if (cache && cache.expiresAt > new Date() && !opts.force) return fromCache("CACHED");

  try {
    const records = await fetchLive(country, query, key, opts.fetchImpl ?? fetch);
    const at = new Date();
    const saved = [];
    for (const r of records) saved.push(await saveCreator(country, r, at));
    const payload = JSON.stringify(saved.map((s) => s.id));
    const expiresAt = new Date(at.getTime() + ttlH * 3_600_000);
    await prisma.apiCache.upsert({
      where: { key: cacheKey },
      create: { key: cacheKey, payload, fetchedAt: at, expiresAt },
      update: { payload, fetchedAt: at, expiresAt, lastError: null },
    });
    await prisma.dataSource.upsert({
      where: { key: "youtube:v3" },
      create: { key: "youtube:v3", name: "YouTube Data API v3", status: "VERIFIED_API", url: "https://developers.google.com/youtube/v3", retrievedAt: at },
      update: { retrievedAt: at },
    });
    return {
      mode: "LIVE" as DiscoveryMode,
      stale: false,
      error: null,
      fetchedAt: at,
      expiresAt,
      creators: await listCreators(country.code, { ids: saved.map((s) => s.id) }),
    };
  } catch (e) {
    const msg = e instanceof YouTubeError ? e.message : `YouTube request failed: ${(e as Error).message}`;
    if (cache) {
      await prisma.apiCache.update({ where: { key: cacheKey }, data: { lastError: msg } });
      return fromCache("STALE_CACHE", msg);
    }
    return fallback(`${msg}. No cached live data: showing SIMULATED creators`);
  }
}

const shapeCreator = (c: Creator & { country: { code: string } }) => ({
  id: c.id,
  platform: c.platform,
  externalId: c.externalId,
  country: c.country.code,
  name: c.name,
  handle: c.handle,
  url: c.url,
  language: c.language,
  description: c.description,
  status: c.status,
  retrievedAt: c.retrievedAt,
  verified: {
    status: c.status,
    channelCountry: c.channelCountry,
    subscriberCount: c.subscriberCount,
    viewCount: c.viewCount,
    videoCount: c.videoCount,
    recentVideos: json(c.recentVideos, []),
  },
  calculated: {
    status: "CALCULATED",
    avgRecentViews: c.avgRecentViews,
    engagementRate: c.engagementRate,
    audienceScore: c.audienceScore,
    genreScore: c.genreScore,
    festivalScore: c.festivalScore,
    engagementScore: c.engagementScore,
    overallScore: c.overallScore,
    explanation: json(c.scoreExplanation, {}),
  },
  // TikTok/Instagram only: web-search estimates, never measured
  estimated:
    c.status === "AI_ESTIMATED"
      ? { status: "AI_ESTIMATED", followers: c.followerEstimate, niche: c.niche, fitReason: c.fitReason, confidence: c.confidence, sourceUrl: c.sourceUrl }
      : null,
  countryEvidence: c.countryEvidence,
  countryInferred: c.countryEvidence !== "API_COUNTRY",
});

/** Real (VERIFIED_API) YouTube creators of a market when discovery found any, else the SIMULATED demo set. */
export async function bestCreators(code: string, limit: number) {
  const real = await listCreators(code, { status: "VERIFIED_API", limit });
  return real.length ? real : listCreators(code, { status: "SIMULATED", limit });
}

export async function listCreators(code?: string, opts: { status?: string; platform?: string; ids?: string[]; limit?: number } = {}) {
  const rows = await prisma.creator.findMany({
    where: {
      ...(code ? { country: { code: code.toUpperCase() } } : {}),
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.platform ? { platform: opts.platform } : {}),
      ...(opts.ids ? { id: { in: opts.ids } } : {}),
      // real YouTube channels below the reach threshold are never listed (hidden subscriber counts: judged on views)
      OR: [{ status: { not: "VERIFIED_API" } }, { subscriberCount: { gte: MIN_SUBSCRIBERS } }, { avgRecentViews: { gte: MIN_AVG_VIEWS } }],
    },
    include: { country: { select: { code: true } } },
    orderBy: { overallScore: "desc" },
    take: opts.limit,
  });
  return rows.map(shapeCreator);
}

export async function getCreator(id: string) {
  const c = await prisma.creator.findUnique({ where: { id }, include: { country: true } });
  if (!c) throw notFound("Creator");
  return c;
}
