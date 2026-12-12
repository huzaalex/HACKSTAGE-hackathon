import { parse } from "csv-parse/sync";
import { z } from "zod";
import { PROVENANCE } from "./provenance";

/** How well a genre matches a hip-hop/trap festival bill (0..1). Unknown genres get 0.3. */
export const FESTIVAL_GENRE_FIT: Record<string, number> = {
  "hip-hop": 1,
  rap: 1,
  trap: 1,
  drill: 1,
  "afro-trap": 0.85,
  "r&b": 0.75,
  reggaeton: 0.7,
  electronic: 0.65,
  dance: 0.6,
  pop: 0.5,
  "pop-folk": 0.45,
  indie: 0.35,
  rock: 0.3,
  folk: 0.25,
};
export const HIPHOP_GENRES = new Set(["hip-hop", "rap", "trap", "drill", "afro-trap"]);
export const genreFit = (genre: string) => FESTIVAL_GENRE_FIT[genre.toLowerCase()] ?? 0.3;

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

/**
 * Momentum from rank history (oldest → newest; lower rank = better).
 * d_w = (rank w weeks ago − rank now) / chartSize, for w = 1, 4, 8 (falls back to the oldest point).
 * score = 50 + 100 × (0.5·d1 + 0.3·d4 + 0.2·d8), clamped to 0..100. 50 = flat.
 */
export function momentumScore(history: number[], chartSize: number) {
  if (history.length < 2 || chartSize <= 0) return { score: 50, d1: 0, d4: 0, d8: 0 };
  const now = history[history.length - 1];
  const d = (w: number) => (history[Math.max(0, history.length - 1 - w)] - now) / chartSize;
  const d1 = d(1);
  const d4 = d(4);
  const d8 = d(8);
  return { score: clamp(50 + 100 * (0.5 * d1 + 0.3 * d4 + 0.2 * d8)), d1, d4, d8 };
}

export type Trend = "RISING" | "DECLINING" | "STABLE";
export const trendOf = (momentum: number): Trend => (momentum >= 65 ? "RISING" : momentum <= 35 ? "DECLINING" : "STABLE");

/**
 * Booking suitability, deliberately not popularity-led:
 * 50% genre fit, 30% growth (half rank momentum, half popularity growth), 20% audience size.
 */
export function festivalFitScore(a: { genre: string; momentum: number; growthRate: number; popularity: number }) {
  const genre = genreFit(a.genre);
  const growth = 0.5 * (a.momentum / 100) + 0.5 * clamp(0.5 + a.growthRate, 0, 1);
  const audience = clamp(a.popularity) / 100;
  return {
    score: 100 * (0.5 * genre + 0.3 * growth + 0.2 * audience),
    components: { genreFit: genre, growth, audience },
  };
}

// ---------- CSV ----------

export const ARTIST_COLUMNS = [
  "country_code",
  "artist_name",
  "genre",
  "current_rank",
  "previous_rank",
  "popularity",
  "growth_rate",
  "data_source",
  "data_status",
] as const;
export const HISTORY_COLUMNS = ["country_code", "artist_name", "week_start", "rank", "data_status"] as const;

const status = z.enum(PROVENANCE);
const int = z.coerce.number().int().positive();

const artistRow = z.object({
  country_code: z.string().trim().toUpperCase().length(2),
  artist_name: z.string().trim().min(1),
  origin_country: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().toUpperCase().length(2).optional()),
  genre: z.string().trim().toLowerCase().min(1),
  current_rank: int,
  previous_rank: z.preprocess((v) => (v === "" || v == null ? undefined : v), int.optional()),
  popularity: z.coerce.number().min(0).max(100),
  growth_rate: z.coerce.number(),
  data_source: z.string().trim().min(1),
  data_status: status,
});
const historyRow = z.object({
  country_code: z.string().trim().toUpperCase().length(2),
  artist_name: z.string().trim().min(1),
  week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rank: int,
  streams: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().nonnegative().optional()),
  data_status: status,
});
const lineupRow = z.object({
  artist_name: z.string().trim().min(1),
  origin_country: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().toUpperCase().length(2).optional()),
  genre: z.string().trim().toLowerCase().optional(),
  billing: z.string().trim().optional(),
  data_status: status,
});

export type ArtistCsvRow = z.infer<typeof artistRow>;
export type HistoryCsvRow = z.infer<typeof historyRow>;

function parseCsv<T>(text: string, required: readonly string[], schema: z.ZodType<T>) {
  const records = parse(text, { columns: true, skip_empty_lines: true, trim: true, bom: true }) as Record<string, string>[];
  const header = records.length ? Object.keys(records[0]) : (text.split(/\r?\n/)[0] ?? "").split(",").map((s) => s.trim());
  const missing = required.filter((c) => !header.includes(c));
  if (missing.length) return { rows: [] as T[], errors: [`Missing required columns: ${missing.join(", ")}`] };
  const rows: T[] = [];
  const errors: string[] = [];
  records.forEach((r, i) => {
    const res = schema.safeParse(r);
    if (res.success) rows.push(res.data);
    else errors.push(`Line ${i + 2}: ${res.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`);
  });
  return { rows, errors };
}

export const parseArtistsCsv = (text: string) => parseCsv(text, ARTIST_COLUMNS, artistRow);
export const parseHistoryCsv = (text: string) => parseCsv(text, HISTORY_COLUMNS, historyRow);
export const parseLineupCsv = (text: string) => parseCsv(text, ["artist_name", "data_status"], lineupRow);

/** Joins rows with their history and computes momentum + festival fit. */
export function analyzeArtists(artists: ArtistCsvRow[], history: HistoryCsvRow[]) {
  const byKey = new Map<string, HistoryCsvRow[]>();
  for (const h of history) {
    const k = `${h.country_code}|${h.artist_name}`;
    byKey.set(k, [...(byKey.get(k) ?? []), h]);
  }
  const chartSize: Record<string, number> = {};
  for (const a of artists) chartSize[a.country_code] = Math.max(chartSize[a.country_code] ?? 0, a.current_rank, a.previous_rank ?? 0);

  return artists.map((a) => {
    const h = (byKey.get(`${a.country_code}|${a.artist_name}`) ?? []).sort((x, y) => x.week_start.localeCompare(y.week_start));
    // history must end at the current rank; without history fall back to previous → current
    let ranks = h.map((x) => x.rank);
    if (!ranks.length || ranks[ranks.length - 1] !== a.current_rank) ranks = [...ranks, a.current_rank];
    if (ranks.length < 2 && a.previous_rank) ranks = [a.previous_rank, a.current_rank];
    const m = momentumScore(ranks, chartSize[a.country_code]);
    const fit = festivalFitScore({ genre: a.genre, momentum: m.score, growthRate: a.growth_rate, popularity: a.popularity });
    return {
      ...a,
      history: h,
      momentum: m,
      trend: trendOf(m.score),
      festivalFit: fit,
      isHipHop: HIPHOP_GENRES.has(a.genre),
    };
  });
}
