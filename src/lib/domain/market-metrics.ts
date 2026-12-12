import { genreFit } from "./artists";

/** One artist's chart run in one market. */
export interface ChartRun {
  country: string;
  artist: string;
  origin: string | null; // ISO2 home country; null = unknown
  genre: string;
  weeks: { rank: number; streams: number | null }[];
}
export interface LineupArtist {
  name: string;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const key = (name: string) => name.trim().toLowerCase();

/** Shannon entropy of shares, normalized to 0..1 by ln(n). One item (or none) = 0. */
export function normalizedEntropy(weights: number[]) {
  const total = weights.reduce((s, w) => s + w, 0);
  const ps = weights.filter((w) => w > 0).map((w) => w / total);
  if (ps.length < 2) return 0;
  return -ps.reduce((s, p) => s + p * Math.log(p), 0) / Math.log(ps.length);
}

/** Lineup stream share at or above this counts as full overlap (affinity overlap = 100). */
export const LINEUP_SHARE_FULL = 0.25;
/** An artist charting in at least this many of the markets counts as cross-country. */
export const CROSS_COUNTRY_MIN = 2;

/**
 * The five market metrics, per country, over the whole chart window.
 * Weight of an artist = annual streams; if a market has no stream counts,
 * rank points (chartSize + 1 − rank per week) are used instead (basis = RANK_POINTS).
 */
export function marketMetrics(runs: ChartRun[], lineup: LineupArtist[], topN = 20) {
  const onLineup = new Set(lineup.map((l) => key(l.name)));
  const marketsOf = new Map<string, Set<string>>();
  for (const r of runs) marketsOf.set(key(r.artist), (marketsOf.get(key(r.artist)) ?? new Set()).add(r.country));
  const isCross = (artist: string) => (marketsOf.get(key(artist))?.size ?? 0) >= CROSS_COUNTRY_MIN;

  const byCountry = new Map<string, ChartRun[]>();
  for (const r of runs) byCountry.set(r.country, [...(byCountry.get(r.country) ?? []), r]);

  const countries = [...byCountry.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([country, list]) => {
      const hasStreams = list.every((r) => r.weeks.every((w) => w.streams != null));
      const chartSize = Math.max(...list.flatMap((r) => r.weeks.map((w) => w.rank)));
      const weekCount = Math.max(...list.map((r) => r.weeks.length));
      const artists = list
        .map((r) => ({
          artist: r.artist,
          origin: r.origin,
          genre: r.genre,
          isLocal: r.origin ? r.origin === country : null,
          crossCountry: isCross(r.artist),
          onLineup: onLineup.has(key(r.artist)),
          weeksPresent: r.weeks.length,
          weight: r.weeks.reduce((s, w) => s + (hasStreams ? w.streams! : chartSize + 1 - w.rank), 0),
        }))
        .sort((a, b) => b.weight - a.weight);
      const total = artists.reduce((s, a) => s + a.weight, 0) || 1;
      const share = (pred: (a: (typeof artists)[number]) => boolean) =>
        artists.filter(pred).reduce((s, a) => s + a.weight, 0) / total;

      const top5Share = artists.slice(0, 5).reduce((s, a) => s + a.weight, 0) / total;
      const hhi = artists.reduce((s, a) => s + (a.weight / total) ** 2, 0);

      const localShare = share((a) => a.isLocal === true);
      const unknownShare = share((a) => a.isLocal === null);

      const crossShare = share((a) => a.crossCountry);

      const genreWeights = new Map<string, number>();
      for (const a of artists) genreWeights.set(a.genre, (genreWeights.get(a.genre) ?? 0) + a.weight);
      const artistEntropy = normalizedEntropy(artists.map((a) => a.weight));
      const genreEntropy = normalizedEntropy([...genreWeights.values()]);

      const lineupShare = share((a) => a.onLineup);
      const lineupOverlap = Math.min(1, lineupShare / LINEUP_SHARE_FULL);
      const weightedGenreFit = artists.reduce((s, a) => s + genreFit(a.genre) * a.weight, 0) / total;

      return {
        country,
        basis: hasStreams ? "STREAMS" : "RANK_POINTS",
        weeks: weekCount,
        chartedArtists: artists.length,
        metrics: {
          artistDominance: { score: r3(100 * top5Share), top5Share: r3(top5Share), hhi: r3(hhi) },
          localVsInternational: {
            score: r3(100 * localShare),
            localShare: r3(localShare),
            internationalShare: r3(1 - localShare - unknownShare),
            unknownOriginShare: r3(unknownShare),
          },
          crossCountryPopularity: {
            score: r3(100 * crossShare),
            crossCountryShare: r3(crossShare),
            artists: artists.filter((a) => a.crossCountry).map((a) => a.artist),
          },
          marketDiversity: {
            score: r3(100 * (0.5 * artistEntropy + 0.5 * genreEntropy)),
            artistEntropy: r3(artistEntropy),
            genreEntropy: r3(genreEntropy),
            genres: genreWeights.size,
          },
          beachPleaseAffinity: {
            score: r3(100 * (0.5 * lineupOverlap + 0.5 * weightedGenreFit)),
            lineupShare: r3(lineupShare),
            lineupOverlap: r3(lineupOverlap),
            genreFit: r3(weightedGenreFit),
            lineupArtists: artists.filter((a) => a.onLineup).map((a) => a.artist),
          },
        },
        annualTop: artists.slice(0, topN).map((a, i) => ({
          rank: i + 1,
          artist: a.artist,
          origin: a.origin,
          isLocal: a.isLocal,
          genre: a.genre,
          annualStreams: hasStreams ? a.weight : null,
          share: r3(a.weight / total),
          weeksPresent: a.weeksPresent,
          crossCountry: a.crossCountry,
          onLineup: a.onLineup,
        })),
      };
    });

  const totals = new Map<string, { origin: string | null; streams: number }>();
  for (const r of runs) {
    const t = totals.get(key(r.artist)) ?? { origin: r.origin, streams: 0 };
    t.streams += r.weeks.reduce((s, w) => s + (w.streams ?? 0), 0);
    totals.set(key(r.artist), t);
  }
  const crossCountryArtists = runs
    .filter((r, i) => isCross(r.artist) && runs.findIndex((x) => key(x.artist) === key(r.artist)) === i)
    .map((r) => ({
      artist: r.artist,
      origin: r.origin,
      markets: [...marketsOf.get(key(r.artist))!].sort(),
      totalStreams: totals.get(key(r.artist))!.streams,
      onLineup: onLineup.has(key(r.artist)),
    }))
    .sort((a, b) => b.markets.length - a.markets.length || b.totalStreams - a.totalStreams);

  return { countries, crossCountryArtists };
}
