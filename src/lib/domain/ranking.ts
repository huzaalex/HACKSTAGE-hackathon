import { normalizeWeights } from "./scoring";

export interface CumulativeMetrics {
  cumSpend: number;
  cumAcquisitions: number;
  cumTourists: number;
  cumRevenue: number;
}

export interface PerfWeights {
  acquisitions: number;
  tourists: number;
  revenue: number;
  efficiency: number;
}

export const EMPTY_METRICS: CumulativeMetrics = { cumSpend: 0, cumAcquisitions: 0, cumTourists: 0, cumRevenue: 0 };

/**
 * Min-max to 0..100 so no metric dominates through its unit scale.
 * null (no data) and the all-equal case map to a neutral 50.
 */
export function minMax(values: (number | null)[]): number[] {
  const known = values.filter((v): v is number => v !== null);
  if (known.length === 0) return values.map(() => 50);
  const lo = Math.min(...known);
  const hi = Math.max(...known);
  return values.map((v) => (v === null || hi === lo ? 50 : ((v - lo) / (hi - lo)) * 100));
}

/** Strategic share interpolated linearly from start to end over campaign progress (0..1). */
export function strategicWeightAt(progress: number, start: number, end: number): number {
  const p = Math.min(1, Math.max(0, progress));
  return start + (end - start) * p;
}

export function performanceScores(ids: string[], metrics: Record<string, CumulativeMetrics>, weights: PerfWeights) {
  const w = normalizeWeights(weights);
  const m = ids.map((id) => metrics[id] ?? EMPTY_METRICS);
  const acq = minMax(m.map((x) => x.cumAcquisitions));
  const tour = minMax(m.map((x) => x.cumTourists));
  const rev = minMax(m.map((x) => x.cumRevenue));
  // efficiency = realized acquisitions per euro; unknown until a country has spend
  const eff = minMax(m.map((x) => (x.cumSpend > 0 ? x.cumAcquisitions / x.cumSpend : null)));
  const out: Record<string, { score: number; normalized: PerfWeights; weights: PerfWeights; realizedCpa: number | null }> = {};
  ids.forEach((id, i) => {
    const normalized = { acquisitions: acq[i], tourists: tour[i], revenue: rev[i], efficiency: eff[i] };
    out[id] = {
      score:
        normalized.acquisitions * w.acquisitions +
        normalized.tourists * w.tourists +
        normalized.revenue * w.revenue +
        normalized.efficiency * w.efficiency,
      normalized,
      weights: w,
      realizedCpa: m[i].cumAcquisitions > 0 ? m[i].cumSpend / m[i].cumAcquisitions : null,
    };
  });
  return out;
}

const EPS = 1e-9;

/** Competition ranking (1,1,3): exact ties share a rank. */
export function rankScores(scores: Record<string, number>): Record<string, number> {
  const ids = Object.keys(scores);
  const ranks: Record<string, number> = {};
  for (const id of ids) ranks[id] = 1 + ids.filter((o) => scores[o] > scores[id] + EPS).length;
  return ranks;
}

export type MovementCause = "INITIAL" | "NONE" | "PERFORMANCE" | "WEIGHTS" | "MIXED";

export interface RankingInput {
  countries: { id: string; strategicScore: number }[];
  metrics: Record<string, CumulativeMetrics>;
  strategicWeight: number;
  perfWeights: PerfWeights;
  /** last stored snapshot, if any */
  previous?: Record<string, { rank: number; score: number; performanceScore: number }>;
}

export interface RankingRow {
  countryId: string;
  strategicScore: number;
  performanceScore: number;
  strategicWeight: number;
  score: number;
  rank: number;
  previousRank: number | null;
  previousScore: number | null;
  rankMovement: number;
  weightOnlyRank: number | null;
  movementCause: MovementCause;
  components: {
    strategic: { score: number; normalized: number; weight: number; contribution: number };
    performance: { score: number; weight: number; contribution: number; normalized: PerfWeights; metricWeights: PerfWeights; realizedCpa: number | null };
    movement: { total: number; fromWeights: number; fromPerformance: number };
  };
}

/**
 * score = w·strategicNormalized + (1−w)·performance, both min-max scaled to 0..100 across countries
 * so the 80/20 → 20/80 schedule means what it says (raw strategic scores sit in a narrow band).
 * Movement is split by re-ranking last week's performance scores under this week's weights
 * (time weight and strategic factor weights): that rank change is weight-only, the rest is performance.
 */
export function computeRanking(input: RankingInput): RankingRow[] {
  const ids = input.countries.map((c) => c.id);
  const w = input.strategicWeight;
  const perf = performanceScores(ids, input.metrics, input.perfWeights);
  const stratNorm = Object.fromEntries(minMax(input.countries.map((c) => c.strategicScore)).map((v, i) => [ids[i], v]));
  const scores: Record<string, number> = {};
  for (const c of input.countries) scores[c.id] = w * stratNorm[c.id] + (1 - w) * perf[c.id].score;
  const ranks = rankScores(scores);

  const prev = input.previous;
  const hasPrev = prev && ids.every((id) => prev[id]);
  let weightOnlyRanks: Record<string, number> | null = null;
  if (hasPrev) {
    const wo: Record<string, number> = {};
    for (const c of input.countries) wo[c.id] = w * stratNorm[c.id] + (1 - w) * prev![c.id].performanceScore;
    weightOnlyRanks = rankScores(wo);
  }

  return input.countries
    .map((c): RankingRow => {
      const p = perf[c.id];
      const previousRank = hasPrev ? prev![c.id].rank : null;
      const weightOnlyRank = weightOnlyRanks ? weightOnlyRanks[c.id] : null;
      const total = previousRank === null ? 0 : previousRank - ranks[c.id];
      const fromWeights = previousRank === null ? 0 : previousRank - weightOnlyRank!;
      const fromPerformance = total - fromWeights;
      const movementCause: MovementCause =
        previousRank === null
          ? "INITIAL"
          : fromWeights === 0 && fromPerformance === 0
            ? "NONE"
            : fromWeights === 0
              ? "PERFORMANCE"
              : fromPerformance === 0
                ? "WEIGHTS"
                : "MIXED";
      return {
        countryId: c.id,
        strategicScore: c.strategicScore,
        performanceScore: p.score,
        strategicWeight: w,
        score: scores[c.id],
        rank: ranks[c.id],
        previousRank,
        previousScore: hasPrev ? prev![c.id].score : null,
        rankMovement: total,
        weightOnlyRank,
        movementCause,
        components: {
          strategic: { score: c.strategicScore, normalized: stratNorm[c.id], weight: w, contribution: w * stratNorm[c.id] },
          performance: {
            score: p.score,
            weight: 1 - w,
            contribution: (1 - w) * p.score,
            normalized: p.normalized,
            metricWeights: p.weights,
            realizedCpa: p.realizedCpa,
          },
          movement: { total, fromWeights, fromPerformance },
        },
      };
    })
    .sort((a, b) => a.rank - b.rank || b.strategicScore - a.strategicScore);
}
