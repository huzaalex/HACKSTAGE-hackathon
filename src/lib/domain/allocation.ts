import { AppError } from "../errors";
import { floor2 } from "./budget";
import { assertCpa, projectOutcome, type Assumptions } from "./outcomes";

const EPS = 1e-9;

/**
 * Distributes 1.0 proportionally to weights while keeping each share within [min, max].
 * Max violators are pinned first, then min violators; the rest share what is left.
 */
export function waterFill(weights: number[], mins: number[], maxs: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const sumMin = mins.reduce((a, b) => a + b, 0);
  const sumMax = maxs.reduce((a, b) => a + b, 0);
  if (sumMin > 1 + EPS || sumMax < 1 - EPS || mins.some((m, i) => m > maxs[i] + EPS))
    throw new AppError(
      `Allocation limits are infeasible (sum of minimums ${(sumMin * 100).toFixed(1)}%, sum of maximums ${(sumMax * 100).toFixed(1)}%)`,
      "INFEASIBLE_LIMITS",
    );
  const shares = new Array<number>(n).fill(0);
  const pinned = new Array<boolean>(n).fill(false);
  for (let iter = 0; iter <= n; iter++) {
    const free = shares.map((_, i) => i).filter((i) => !pinned[i]);
    if (free.length === 0) break;
    const remaining = 1 - shares.reduce((a, s, i) => a + (pinned[i] ? s : 0), 0);
    const wsum = free.reduce((a, i) => a + weights[i], 0);
    for (const i of free) shares[i] = wsum > 0 ? (remaining * weights[i]) / wsum : remaining / free.length;
    const over = free.filter((i) => shares[i] > maxs[i] + EPS);
    const under = free.filter((i) => shares[i] < mins[i] - EPS);
    const fix = over.length ? over : under;
    if (!fix.length) break;
    for (const i of fix) {
      shares[i] = over.length ? maxs[i] : mins[i];
      pinned[i] = true;
    }
  }
  return shares;
}

export interface AllocationCountry {
  id: string;
  code: string;
  name: string;
  score: number; // current ranking score 0..100
  cpa: number;
  minPct: number;
  maxPct: number;
}

export interface AllocationParams {
  weekBudget: number;
  progress: number; // 0..1
  alphaStart: number;
  alphaEnd: number;
  cpaBeta: number;
  assumptions: Assumptions;
}

export interface AllocationRow {
  countryId: string;
  code: string;
  amount: number;
  pct: number;
  rawWeight: number;
  expectedAcquisitions: number;
  expectedTourists: number;
  expectedRevenue: number;
  explanation: string;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * weight_i = (score_i/100)^α × (medianCPA / CPA_i)^β, then clamped by per-country limits.
 * α grows with progress, so early weeks explore broadly and late weeks concentrate on winners.
 * β < 1 rewards cheap markets without sending everything to the lowest CPA.
 */
export function recommendAllocation(countries: AllocationCountry[], p: AllocationParams) {
  countries.forEach((c) => assertCpa(c.cpa));
  const progress = Math.min(1, Math.max(0, p.progress));
  const alpha = p.alphaStart + (p.alphaEnd - p.alphaStart) * progress;
  const refCpa = median(countries.map((c) => c.cpa));
  const weights = countries.map((c) => Math.pow(Math.max(c.score, 1) / 100, alpha) * Math.pow(refCpa / c.cpa, p.cpaBeta));
  const shares = waterFill(
    weights,
    countries.map((c) => c.minPct),
    countries.map((c) => c.maxPct),
  );
  const rows: AllocationRow[] = countries.map((c, i) => {
    const amount = floor2(shares[i] * p.weekBudget);
    const o = projectOutcome(amount, c.cpa, p.assumptions);
    const limit =
      Math.abs(shares[i] - c.maxPct) < 1e-6 ? " Capped at the maximum share." : Math.abs(shares[i] - c.minPct) < 1e-6 ? " Raised to the minimum share." : "";
    return {
      countryId: c.id,
      code: c.code,
      amount,
      pct: shares[i],
      rawWeight: weights[i],
      expectedAcquisitions: o.acquisitions,
      expectedTourists: o.tourists,
      expectedRevenue: o.revenue,
      explanation:
        `${c.name}: ranking score ${c.score.toFixed(1)} (α=${alpha.toFixed(2)}) and fixed CPA €${c.cpa} vs median €${refCpa} (β=${p.cpaBeta}) ` +
        `give ${(shares[i] * 100).toFixed(1)}% of the week.${limit} ` +
        `Expected ${o.acquisitions.toFixed(0)} acquisitions → ${o.tourists.toFixed(0)} tourists → €${o.revenue.toFixed(0)} (assumption-based).`,
    };
  });
  const totals = rows.reduce(
    (t, r) => ({
      amount: t.amount + r.amount,
      acquisitions: t.acquisitions + r.expectedAcquisitions,
      tourists: t.tourists + r.expectedTourists,
      revenue: t.revenue + r.expectedRevenue,
    }),
    { amount: 0, acquisitions: 0, tourists: 0, revenue: 0 },
  );
  return { alpha, referenceCpa: refCpa, rows, totals };
}

/** Validates a manual allocation. Limits are advisory for manual input: violations are warnings. */
export function validateManualAllocation(
  amounts: { countryId: string; amount: number }[],
  weekBudget: number,
  limits: Record<string, { minPct: number; maxPct: number; name: string }>,
) {
  for (const a of amounts) {
    if (!limits[a.countryId]) throw new AppError(`Unknown country ${a.countryId}`, "UNKNOWN_COUNTRY");
    if (!Number.isFinite(a.amount) || a.amount < 0) throw new AppError("Allocation amounts must be ≥ 0", "INVALID_ALLOCATION");
  }
  const sum = amounts.reduce((s, a) => s + a.amount, 0);
  if (sum > weekBudget + 0.01)
    throw new AppError(`Allocations (€${sum.toFixed(2)}) exceed the week's budget (€${weekBudget.toFixed(2)})`, "BUDGET_EXCEEDED", 400, {
      sum,
      weekBudget,
    });
  const warnings: string[] = [];
  if (weekBudget > 0)
    for (const a of amounts) {
      const l = limits[a.countryId];
      const pct = a.amount / weekBudget;
      if (pct < l.minPct - 1e-6) warnings.push(`${l.name} is below its minimum share (${(l.minPct * 100).toFixed(1)}%)`);
      if (pct > l.maxPct + 1e-6) warnings.push(`${l.name} is above its maximum share (${(l.maxPct * 100).toFixed(1)}%)`);
    }
  return { sum, unallocated: weekBudget - sum, warnings };
}
