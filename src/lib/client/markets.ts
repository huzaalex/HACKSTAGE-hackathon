/**
 * Joins what the API returns per market (live ranking, stored snapshot, recommendation, confirmed allocation,
 * performance) into one view model per row. Presentation only: every number comes from the backend.
 */
import type {
  AllocationRecord,
  Allocations,
  LiveRanking,
  LiveRow,
  MovementCause,
  Performance,
  PerformanceRow,
  Recommendation,
  RecommendationRow,
  StoredRanking,
  StoredRow,
} from "./types";

export interface Movement {
  /** "week": stored week-over-week snapshot; "config": live re-rank after weight or score edits; "initial": week 0 */
  basis: "week" | "config" | "initial";
  kind: "up" | "down" | "same" | "initial";
  from: number | null;
  to: number;
  /** positions gained (+) or lost (−) */
  delta: number;
  prevScore: number | null;
  score: number;
  cause: MovementCause | string;
  week: number;
}

export interface Market {
  code: string;
  name: string;
  cpa: number;
  cpaStatus: string;
  scoreStatus: string;
  rank: number;
  score: number;
  /** weighted factor score (potential, accessibility, line-up fit): the market's initial strategic score */
  strategicScore: number;
  performanceScore: number;
  strategicWeight: number;
  movement: Movement;
  recommendation: RecommendationRow | null;
  confirmed: AllocationRecord | null;
  /** cumulative to the current week; null before any simulated week */
  cum: { spend: number; acquisitions: number; tourists: number; revenue: number } | null;
  lastWeek: PerformanceRow | null;
  live: LiveRow;
}

export function movementOf(live: LiveRow, snap: StoredRow | undefined, week: number): Movement {
  const kind = (d: number): Movement["kind"] => (d > 0 ? "up" : d < 0 ? "down" : "same");
  if (live.previousRank !== null && live.movementCause !== "NONE" && live.movementCause !== "INITIAL")
    return {
      basis: "config",
      kind: kind(live.rankMovement),
      from: live.previousRank,
      to: live.rank,
      delta: live.rankMovement,
      prevScore: live.previousScore,
      score: live.score,
      cause: live.movementCause,
      week,
    };
  if (week > 0 && snap && snap.previousRank !== null)
    return {
      basis: "week",
      kind: kind(snap.rankMovement),
      from: snap.previousRank,
      to: snap.rank,
      delta: snap.rankMovement,
      prevScore: snap.previousScore,
      score: snap.score,
      cause: snap.movementCause,
      week,
    };
  return { basis: "initial", kind: "initial", from: null, to: live.rank, delta: 0, prevScore: null, score: live.score, cause: "INITIAL", week };
}

export function buildMarkets(input: {
  ranking: LiveRanking | null;
  snapshot: StoredRanking | null;
  recommendation: Recommendation | null;
  allocations: Allocations | null;
  performance: Performance | null;
  week: number;
}): Market[] {
  const { ranking, snapshot, recommendation, allocations, performance, week } = input;
  if (!ranking) return [];
  const snap = new Map((snapshot?.week === week ? snapshot.rows : []).map((r) => [r.country.code, r]));
  const rec = new Map((recommendation?.rows ?? []).map((r) => [r.country.code, r]));
  const conf = new Map(
    (allocations && (!recommendation || allocations.week === recommendation.week) ? allocations.confirmed : []).map((r) => [r.country.code, r]),
  );
  const last = new Map<string, PerformanceRow>();
  for (const r of performance?.rows ?? []) last.set(r.country.code, r); // rows are ordered by week
  return ranking.rows.map((r) => {
    const p = last.get(r.country.code) ?? null;
    return {
      code: r.country.code,
      name: r.country.name,
      cpa: r.country.cpa,
      cpaStatus: r.country.cpaStatus,
      scoreStatus: r.country.scoreStatus,
      rank: r.rank,
      score: r.score,
      strategicScore: r.strategicBreakdown.score,
      performanceScore: r.performanceScore,
      strategicWeight: r.strategicWeight,
      movement: movementOf(r, snap.get(r.country.code), week),
      recommendation: rec.get(r.country.code) ?? null,
      confirmed: conf.get(r.country.code) ?? null,
      cum: p ? { spend: p.cumSpend, acquisitions: p.cumAcquisitions, tourists: p.cumTourists, revenue: p.cumRevenue } : null,
      lastWeek: p && p.week === week ? p : null,
      live: r,
    };
  });
}
