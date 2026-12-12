import { z } from "zod";
import type { SocialConfidence } from "./creator-score";

/** TikTok / Instagram creators found by Gemini with Google Search. Pure logic, no DB: parsing and the anti-invention filter. */

export const SOCIAL_PLATFORMS = ["tiktok", "instagram"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

/** "~120K", "1.2M", "120,000" or a number; anything else is unknown (null), never a guess. */
export function parseFollowers(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== "string") return null;
  const m = v.trim().replace(/^~/, "").replace(/[,\s]/g, "").match(/^(\d+(?:\.\d+)?)([km])?\+?$/i);
  if (!m) return null;
  const n = Number(m[1]) * (m[2]?.toLowerCase() === "m" ? 1_000_000 : m[2]?.toLowerCase() === "k" ? 1_000 : 1);
  return n > 0 ? n : null;
}

/** Two significant figures, so an estimate never looks measured: 123,456 → 120,000. */
export function roundApprox(n: number | null): number | null {
  if (n === null || !Number.isFinite(n) || n <= 0) return null;
  if (n < 100) return Math.round(n);
  const step = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

const isoOrNull = (len: 2) => z.string().trim().regex(new RegExp(`^[A-Za-z]{${len}}$`)).nullable().optional().catch(null);

/** One creator as Gemini is asked to return it. Rows are checked one by one, so one bad row never sinks the rest. */
export const SocialCandidateSchema = z.object({
  platform: z.string().trim().toLowerCase().pipe(z.enum(SOCIAL_PLATFORMS)),
  handle: z.string().trim().min(1),
  name: z.string().trim().min(1).nullable().optional().catch(null),
  followers: z.unknown().transform(parseFollowers),
  niche: z.string().trim().min(1),
  fitReason: z.string().trim().min(1),
  audienceCountry: isoOrNull(2),
  language: isoOrNull(2),
  sourceUrl: z.string().trim().min(1),
  confidence: z.string().trim().toLowerCase().pipe(z.enum(["low", "medium", "high"])),
});
export const SocialResponseSchema = z.object({ creators: z.array(z.unknown()) });

/** The search tool cannot be combined with JSON mode, so the model writes JSON in text: take the first object, fenced or not. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in the model output");
  return JSON.parse(body.slice(start, end + 1));
}

export interface GroundingChunk {
  web?: { uri?: string; title?: string };
}

const hostOf = (u: string) => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.hostname.toLowerCase().replace(/^(www|m|vm)\./, "") : null;
  } catch {
    return null;
  }
};

/** Sites Google Search actually returned. Chunk titles are domains ("tiktok.com"); chunk URIs are usually Google redirect links. */
export function groundedDomains(chunks: GroundingChunk[]) {
  const out = new Set<string>();
  for (const c of chunks) {
    const title = c.web?.title?.trim().toLowerCase().replace(/^www\./, "");
    if (title && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(title)) out.add(title);
    const host = c.web?.uri ? hostOf(c.web.uri) : null;
    if (host && !host.endsWith("vertexaisearch.cloud.google.com")) out.add(host);
  }
  return out;
}

const HANDLE: Record<SocialPlatform, RegExp> = { tiktok: /^[a-z0-9._]{2,24}$/, instagram: /^[a-z0-9._]{1,30}$/ };
// placeholder-looking or malformed handles a model writes when it has nothing real
const FAKE_HANDLE = /^(user(name)?|handle|creator|influencer|example|unknown|none|null|test|sample|placeholder|n\/?a)[._]?\d*$|x{3,}|\.\.|^\.|\.$/;
const PLATFORM_HOSTS = new Set(["tiktok.com", "instagram.com"]);
const sameSite = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`);
export const normalizeHandle = (h: string) => h.trim().replace(/^@+/, "").toLowerCase();
export const profileUrl = (platform: SocialPlatform, handle: string) =>
  platform === "tiktok" ? `https://www.tiktok.com/@${handle}` : `https://www.instagram.com/${handle}/`;

export interface ValidSocialCreator {
  platform: SocialPlatform;
  handle: string; // normalized, no "@"
  name: string | null;
  followers: number | null; // already rounded to 2 significant figures
  niche: string;
  fitReason: string;
  audienceCountry: string | null;
  language: string | null;
  sourceUrl: string;
  confidence: SocialConfidence;
  profileUrl: string;
}

const labelOf = (r: unknown) =>
  r && typeof r === "object" && "handle" in r && typeof r.handle === "string" ? `@${normalizeHandle(r.handle)}` : "unnamed creator";

/**
 * Keeps only creators backed by a real web source, like the strategist drops anything not in its data:
 * valid handle, a source URL on a site Google Search returned, and (on TikTok/Instagram pages) a page about that handle.
 */
export function validateSocialCandidates(raw: unknown[], domains: Set<string>) {
  const kept: ValidSocialCreator[] = [];
  const removed: string[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const p = SocialCandidateSchema.safeParse(r);
    if (!p.success) {
      removed.push(`${labelOf(r)}: missing or invalid fields`);
      continue;
    }
    const c = p.data;
    const handle = normalizeHandle(c.handle);
    const tag = `${c.platform} @${handle}`;
    if (!HANDLE[c.platform].test(handle) || FAKE_HANDLE.test(handle)) {
      removed.push(`${tag}: handle does not look real`);
      continue;
    }
    const host = hostOf(c.sourceUrl);
    if (!host) {
      removed.push(`${tag}: no valid source URL`);
      continue;
    }
    if (![...domains].some((d) => sameSite(host, d))) {
      removed.push(`${tag}: source ${host} was not among the pages Google Search returned`);
      continue;
    }
    if (PLATFORM_HOSTS.has(host) && !decodeURIComponent(new URL(c.sourceUrl).pathname).toLowerCase().includes(handle)) {
      removed.push(`${tag}: source page is about another account`);
      continue;
    }
    const key = `${c.platform}:${handle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({
      platform: c.platform,
      handle,
      name: c.name ?? null,
      followers: roundApprox(c.followers),
      niche: c.niche,
      fitReason: c.fitReason,
      audienceCountry: c.audienceCountry?.toUpperCase() ?? null,
      language: c.language?.toLowerCase() ?? null,
      sourceUrl: c.sourceUrl,
      confidence: c.confidence,
      profileUrl: profileUrl(c.platform, handle),
    });
  }
  return { kept, removed };
}
