/**
 * The "week completed" digest: picks highlights out of the stored ranking snapshot and the performance rows of
 * one week. Selection only; the numbers are the backend's.
 */
import type { PerformanceRow, StoredRow, WeeklyTotals } from "./types";

export interface Mover {
  code: string;
  name: string;
  from: number | null;
  to: number;
  delta: number;
  prevScore: number | null;
  score: number;
}

export interface WeekSummary {
  week: number;
  totals: WeeklyTotals | null;
  prevTotals: WeeklyTotals | null;
  climbers: Mover[];
  fallers: Mover[];
  topRevenue: { code: string; name: string; revenue: number; tourists: number } | null;
  acquisitionGain: { code: string; name: string; delta: number; acquisitions: number; previous: number } | null;
  /** markets that delivered under their CPA-based estimate this week (response factor below 1) */
  underperformers: { code: string; name: string; factor: number; acquisitions: number; estimated: number }[];
  noMovement: boolean;
}

export function buildWeekSummary(week: number, snapshot: StoredRow[], rows: PerformanceRow[], weekly: WeeklyTotals[]): WeekSummary {
  const movers = snapshot.map<Mover>((r) => ({
    code: r.country.code,
    name: r.country.name,
    from: r.previousRank,
    to: r.rank,
    delta: r.rankMovement,
    prevScore: r.previousScore,
    score: r.score,
  }));
  const climbers = movers.filter((m) => m.delta > 0).sort((a, b) => b.delta - a.delta || a.to - b.to);
  const fallers = movers.filter((m) => m.delta < 0).sort((a, b) => a.delta - b.delta || a.to - b.to);

  const now = rows.filter((r) => r.week === week);
  const prev = new Map(rows.filter((r) => r.week === week - 1).map((r) => [r.country.code, r]));

  const top = [...now].sort((a, b) => b.revenue - a.revenue)[0];
  const gains = now
    .map((r) => ({ r, previous: prev.get(r.country.code)?.acquisitions ?? 0 }))
    .map(({ r, previous }) => ({ code: r.country.code, name: r.country.name, delta: r.acquisitions - previous, acquisitions: r.acquisitions, previous }))
    .sort((a, b) => b.delta - a.delta);
  const under = now
    .filter((r) => r.spend > 0 && r.responseFactor < 0.97)
    .sort((a, b) => a.responseFactor - b.responseFactor)
    .slice(0, 3)
    .map((r) => ({ code: r.country.code, name: r.country.name, factor: r.responseFactor, acquisitions: r.acquisitions, estimated: r.estimatedAcquisitions }));

  return {
    week,
    totals: weekly.find((w) => w.week === week) ?? null,
    prevTotals: weekly.find((w) => w.week === week - 1) ?? null,
    climbers,
    fallers,
    topRevenue: top ? { code: top.country.code, name: top.country.name, revenue: top.revenue, tourists: top.tourists } : null,
    acquisitionGain: gains[0] && gains[0].delta > 0 ? gains[0] : null,
    underperformers: under,
    noMovement: climbers.length === 0 && fallers.length === 0,
  };
}
