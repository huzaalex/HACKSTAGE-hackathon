import { AppError } from "../errors";

export interface StrategicInputs {
  potential: number;
  accessibility: number;
  lineupFit: number;
}
export type FactorWeights = StrategicInputs;

export const SCORE_MIN = 0;
export const SCORE_MAX = 100;

export function assertScore(name: string, v: number) {
  if (!Number.isFinite(v) || v < SCORE_MIN || v > SCORE_MAX)
    throw new AppError(`${name} must be between ${SCORE_MIN} and ${SCORE_MAX}`, "INVALID_SCORE");
}

/** Scales non-negative weights so they sum to exactly 1. */
export function normalizeWeights<T extends { [K in keyof T]: number }>(w: T): T {
  const entries = Object.entries(w) as [string, number][];
  if (entries.some(([, v]) => !Number.isFinite(v) || v < 0))
    throw new AppError("Weights must be non-negative numbers", "INVALID_WEIGHTS");
  const sum = entries.reduce((a, [, v]) => a + v, 0);
  if (sum <= 0) throw new AppError("Weights must not all be zero", "INVALID_WEIGHTS");
  return Object.fromEntries(entries.map(([k, v]) => [k, v / sum])) as T;
}

/** Accepts percentages (e.g. 40/30/30) that must sum to 100 within ±0.5. */
export function weightsFromPercent(p: FactorWeights): FactorWeights {
  const sum = p.potential + p.accessibility + p.lineupFit;
  if (Math.abs(sum - 100) > 0.5)
    throw new AppError(`Weights must add up to 100% (got ${sum})`, "WEIGHTS_NOT_100", 400, { sum });
  return normalizeWeights(p);
}

export function strategicBreakdown(s: StrategicInputs, w: FactorWeights) {
  assertScore("potential", s.potential);
  assertScore("accessibility", s.accessibility);
  assertScore("lineupFit", s.lineupFit);
  const n = normalizeWeights(w);
  const contributions = {
    potential: s.potential * n.potential,
    accessibility: s.accessibility * n.accessibility,
    lineupFit: s.lineupFit * n.lineupFit,
  };
  return {
    score: contributions.potential + contributions.accessibility + contributions.lineupFit,
    weights: n,
    contributions,
  };
}

export const strategicScore = (s: StrategicInputs, w: FactorWeights) => strategicBreakdown(s, w).score;
