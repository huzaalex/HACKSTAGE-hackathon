import { describe, expect, it } from "vitest";
import { normalizeWeights, strategicBreakdown, strategicScore, weightsFromPercent } from "@/lib/domain/scoring";
import { calendarSummary, campaignWeeks, toUtcDate } from "@/lib/domain/calendar";
import { syncBudget, weekBudget } from "@/lib/domain/budget";
import { estimateAcquisitions, estimateRevenue, estimateTourists, projectOutcome } from "@/lib/domain/outcomes";
import { computeRanking, minMax, performanceScores, rankScores, strategicWeightAt } from "@/lib/domain/ranking";
import { recommendAllocation, validateManualAllocation, waterFill } from "@/lib/domain/allocation";
import { responseFactor, simulateWeek } from "@/lib/domain/simulation";

const A = { touristShare: 0.35, revenuePerVisitor: 150, extraRevenuePerTourist: 20 };
const d = (s: string) => toUtcDate(s);

describe("strategic scoring", () => {
  it("computes the weighted score", () => {
    expect(strategicScore({ potential: 80, accessibility: 60, lineupFit: 100 }, { potential: 0.5, accessibility: 0.25, lineupFit: 0.25 })).toBe(80);
  });
  it("normalizes weights that do not sum to 1", () => {
    expect(normalizeWeights({ a: 2, b: 2, c: 4 })).toEqual({ a: 0.25, b: 0.25, c: 0.5 });
    const b = strategicBreakdown({ potential: 100, accessibility: 0, lineupFit: 0 }, { potential: 40, accessibility: 30, lineupFit: 30 });
    expect(b.score).toBeCloseTo(40);
    expect(b.contributions.potential).toBeCloseTo(40);
  });
  it("requires percentage weights to add up to 100", () => {
    expect(weightsFromPercent({ potential: 50, accessibility: 30, lineupFit: 20 }).potential).toBeCloseTo(0.5);
    expect(() => weightsFromPercent({ potential: 50, accessibility: 30, lineupFit: 30 })).toThrow(/100%/);
  });
  it("rejects zero/negative weights and out-of-range scores", () => {
    expect(() => normalizeWeights({ a: 0, b: 0 })).toThrow();
    expect(() => normalizeWeights({ a: -1, b: 2 })).toThrow();
    expect(() => strategicScore({ potential: 101, accessibility: 0, lineupFit: 0 }, { potential: 1, accessibility: 1, lineupFit: 1 })).toThrow();
  });
});

describe("calendar", () => {
  it("counts weeks dynamically and handles a partial final week", () => {
    const c = calendarSummary(d("2027-01-01"), d("2027-09-05")); // 248 days
    expect(c.totalDays).toBe(248);
    expect(c.totalWeeks).toBe(36);
    expect(c.finalWeekDays).toBe(3);
    expect(c.finalWeekPartial).toBe(true);
    expect(c.weeks[35]).toEqual({ week: 36, startDate: "2027-09-03", endDate: "2027-09-05", days: 3 });
  });
  it("has full weeks when the span divides by 7", () => {
    const c = calendarSummary(d("2027-01-04"), d("2027-09-05"));
    expect(c.totalWeeks).toBe(35);
    expect(c.finalWeekPartial).toBe(false);
  });
  it("supports a one-day campaign and rejects start after end", () => {
    expect(campaignWeeks(d("2027-09-05"), d("2027-09-05"))).toHaveLength(1);
    expect(() => campaignWeeks(d("2027-09-06"), d("2027-09-05"))).toThrow();
    expect(() => toUtcDate("2027-02-30")).toThrow();
  });
});

describe("budget", () => {
  it("syncs total ↔ weekly both ways", () => {
    expect(syncBudget({ totalBudget: 70_000 }, 70)).toEqual({ totalBudget: 70_000, weeklyBudget: 7_000 });
    expect(syncBudget({ weeklyBudget: 7_000 }, 70)).toEqual({ totalBudget: 70_000, weeklyBudget: 7_000 });
    expect(syncBudget({ weeklyBudget: 7_000 }, 248).totalBudget).toBe(248_000);
  });
  it("handles zero budget and rejects bad input", () => {
    expect(syncBudget({ totalBudget: 0 }, 10)).toEqual({ totalBudget: 0, weeklyBudget: 0 });
    expect(() => syncBudget({}, 10)).toThrow();
    expect(() => syncBudget({ totalBudget: 1, weeklyBudget: 1 }, 10)).toThrow();
    expect(() => syncBudget({ totalBudget: -5 }, 10)).toThrow();
  });
  it("week budgets add back up to the total, final partial week prorated", () => {
    const weeks = campaignWeeks(d("2027-01-01"), d("2027-09-05"));
    let remaining = 248_000;
    let days = 248;
    const budgets = weeks.map((w) => {
      const b = weekBudget(remaining, w.days, days);
      remaining -= b;
      days -= w.days;
      return b;
    });
    expect(budgets[0]).toBe(7_000);
    expect(budgets[35]).toBeCloseTo(3_000, 0);
    expect(budgets.reduce((a, b) => a + b, 0)).toBeCloseTo(248_000, 0);
    expect(weekBudget(0, 7, 10)).toBe(0);
  });
});

describe("acquisitions, tourists, revenue", () => {
  it("uses budget / fixed CPA", () => {
    expect(estimateAcquisitions(3_800, 38)).toBe(100);
    expect(estimateTourists(100, A)).toBe(35);
    expect(estimateRevenue(100, 35, A)).toBe(100 * 150 + 35 * 20);
    expect(projectOutcome(0, 14, A)).toEqual({ acquisitions: 0, tourists: 0, revenue: 0 });
  });
  it("rejects invalid CPA", () => {
    for (const cpa of [0, -3, NaN, Infinity]) expect(() => estimateAcquisitions(100, cpa)).toThrow(/CPA/);
  });
});

describe("dynamic ranking", () => {
  const countries = [
    { id: "A", strategicScore: 80 },
    { id: "B", strategicScore: 60 },
  ];
  const pw = { acquisitions: 1, tourists: 1, revenue: 1, efficiency: 1 };

  it("min-max normalizes; nulls and all-equal map to 50", () => {
    expect(minMax([0, 5, 10])).toEqual([0, 50, 100]);
    expect(minMax([3, 3])).toEqual([50, 50]);
    expect(minMax([null, 4, 8])).toEqual([50, 0, 100]);
  });
  it("interpolates the strategic weight from 80% to 20%", () => {
    expect(strategicWeightAt(0, 0.8, 0.2)).toBeCloseTo(0.8);
    expect(strategicWeightAt(0.5, 0.8, 0.2)).toBeCloseTo(0.5);
    expect(strategicWeightAt(1, 0.8, 0.2)).toBeCloseTo(0.2);
    expect(strategicWeightAt(2, 0.8, 0.2)).toBeCloseTo(0.2);
  });
  it("with no history ranks purely by strategy", () => {
    const rows = computeRanking({ countries, metrics: {}, strategicWeight: 0.8, perfWeights: pw });
    expect(rows.map((r) => r.countryId)).toEqual(["A", "B"]);
    expect(rows[0].movementCause).toBe("INITIAL");
    expect(rows[0].performanceScore).toBe(50);
  });
  it("all equal scores share rank 1", () => {
    expect(rankScores({ A: 50, B: 50, C: 50 })).toEqual({ A: 1, B: 1, C: 1 });
    expect(rankScores({ A: 50, B: 50, C: 70 })).toEqual({ A: 2, B: 2, C: 1 });
  });
  it("strategy dominates early: a one-week performance gap does not flip the order at 80/20", () => {
    const metrics = {
      A: { cumSpend: 1000, cumAcquisitions: 20, cumTourists: 7, cumRevenue: 3000 },
      B: { cumSpend: 1000, cumAcquisitions: 60, cumTourists: 21, cumRevenue: 9000 },
    };
    expect(computeRanking({ countries, metrics, strategicWeight: 0.8, perfWeights: pw })[0].countryId).toBe("A");
  });
  it("a lower-strategy country climbs when it outperforms, attributed to PERFORMANCE", () => {
    const week0 = computeRanking({ countries, metrics: {}, strategicWeight: 0.4, perfWeights: pw });
    const prev = Object.fromEntries(week0.map((r) => [r.countryId, { rank: r.rank, score: r.score, performanceScore: r.performanceScore }]));
    const metrics = {
      A: { cumSpend: 1000, cumAcquisitions: 20, cumTourists: 7, cumRevenue: 3000 },
      B: { cumSpend: 1000, cumAcquisitions: 60, cumTourists: 21, cumRevenue: 9000 },
    };
    const rows = computeRanking({ countries, metrics, strategicWeight: 0.4, perfWeights: pw, previous: prev });
    const b = rows.find((r) => r.countryId === "B")!;
    expect(b.rank).toBe(1);
    expect(b.rankMovement).toBe(1);
    expect(b.movementCause).toBe("PERFORMANCE");
    expect(b.components.strategic.contribution + b.components.performance.contribution).toBeCloseTo(b.score);
  });
  it("a change caused only by weights is attributed to WEIGHTS", () => {
    const metrics = {
      A: { cumSpend: 1000, cumAcquisitions: 20, cumTourists: 7, cumRevenue: 3000 },
      B: { cumSpend: 1000, cumAcquisitions: 60, cumTourists: 21, cumRevenue: 9000 },
    };
    const strongA = [
      { id: "A", strategicScore: 95 },
      { id: "B", strategicScore: 50 },
    ];
    const before = computeRanking({ countries: strongA, metrics, strategicWeight: 0.8, perfWeights: pw });
    expect(before[0].countryId).toBe("A");
    const prev = Object.fromEntries(before.map((r) => [r.countryId, { rank: r.rank, score: r.score, performanceScore: r.performanceScore }]));
    const after = computeRanking({ countries: strongA, metrics, strategicWeight: 0.2, perfWeights: pw, previous: prev });
    expect(after[0].countryId).toBe("B");
    expect(after.every((r) => r.movementCause === "WEIGHTS")).toBe(true);
  });
  it("performance score blends normalized metrics", () => {
    const p = performanceScores(["X", "Y"], { X: { cumSpend: 10, cumAcquisitions: 1, cumTourists: 1, cumRevenue: 1 } }, pw);
    // Y has no data: volumes 0 → normalized 0; efficiency unknown → 50
    expect(p.Y.score).toBeCloseTo(12.5);
    expect(p.X.score).toBeCloseTo(87.5);
  });
});

describe("allocation", () => {
  const countries = [
    { id: "HU", code: "HU", name: "Hungary", score: 70, cpa: 14, minPct: 0.05, maxPct: 0.4 },
    { id: "DE", code: "DE", name: "Germany", score: 80, cpa: 38, minPct: 0.05, maxPct: 0.4 },
    { id: "GB", code: "GB", name: "UK", score: 75, cpa: 45, minPct: 0.05, maxPct: 0.4 },
    { id: "GR", code: "GR", name: "Greece", score: 60, cpa: 17, minPct: 0.05, maxPct: 0.4 },
  ];
  const params = { weekBudget: 10_000, progress: 0, alphaStart: 1, alphaEnd: 2, cpaBeta: 0.5, assumptions: A };

  it("spends at most the week budget, within limits, not all on the cheapest CPA", () => {
    const r = recommendAllocation(countries, params);
    expect(r.totals.amount).toBeLessThanOrEqual(10_000);
    expect(r.totals.amount).toBeGreaterThan(9_999);
    for (const row of r.rows) {
      expect(row.pct).toBeGreaterThanOrEqual(0.05 - 1e-9);
      expect(row.pct).toBeLessThanOrEqual(0.4 + 1e-9);
      expect(row.explanation).toMatch(/Expected/);
    }
    const hu = r.rows.find((x) => x.code === "HU")!;
    expect(hu.pct).toBeLessThan(0.5);
    expect(r.rows.find((x) => x.code === "DE")!.amount).toBeGreaterThan(1_000);
  });
  it("concentrates more on high scores late in the campaign", () => {
    const early = recommendAllocation(countries, params);
    const late = recommendAllocation(countries, { ...params, progress: 1 });
    const de = (x: typeof early) => x.rows.find((r) => r.code === "DE")!.pct; // highest score
    const gr = (x: typeof early) => x.rows.find((r) => r.code === "GR")!.pct; // lowest score
    expect(de(late)).toBeGreaterThan(de(early));
    expect(gr(late)).toBeLessThan(gr(early));
  });
  it("handles zero budget", () => {
    const r = recommendAllocation(countries, { ...params, weekBudget: 0 });
    expect(r.rows.every((x) => x.amount === 0 && x.expectedAcquisitions === 0)).toBe(true);
  });
  it("water-fill respects bounds and sums to 1", () => {
    const s = waterFill([100, 1, 1, 1], [0.1, 0.1, 0.1, 0.1], [0.4, 0.4, 0.4, 0.4]);
    expect(s[0]).toBeCloseTo(0.4);
    expect(s.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(waterFill([1, 1], [0, 0], [1, 1])).toEqual([0.5, 0.5]);
    expect(() => waterFill([1, 1], [0.6, 0.6], [1, 1])).toThrow(/infeasible/);
  });
  it("manual allocation cannot exceed the week budget; limit breaches are warnings", () => {
    const limits = { HU: { minPct: 0.05, maxPct: 0.4, name: "Hungary" }, DE: { minPct: 0.05, maxPct: 0.4, name: "Germany" } };
    expect(() => validateManualAllocation([{ countryId: "HU", amount: 6000 }, { countryId: "DE", amount: 5000 }], 10_000, limits)).toThrow(/exceed/);
    const ok = validateManualAllocation([{ countryId: "HU", amount: 9000 }, { countryId: "DE", amount: 0 }], 10_000, limits);
    expect(ok.warnings).toHaveLength(2);
    expect(ok.unallocated).toBe(1000);
  });
});

describe("simulation", () => {
  const cs = [
    { id: "a", code: "HU", cpa: 14, spend: 1400 },
    { id: "b", code: "DE", cpa: 38, spend: 3800 },
  ];
  const p = { seed: 42, week: 1, weeklyNoise: 0.15, countryBias: 0.1, assumptions: A };

  it("is reproducible for the same seed and differs for another", () => {
    expect(simulateWeek(cs, {}, p)).toEqual(simulateWeek(cs, {}, p));
    expect(simulateWeek(cs, {}, { ...p, seed: 43 })[0].acquisitions).not.toBe(simulateWeek(cs, {}, p)[0].acquisitions);
  });
  it("does not depend on country order", () => {
    const fwd = simulateWeek(cs, {}, p);
    const rev = simulateWeek([...cs].reverse(), {}, p);
    expect(rev.find((r) => r.countryId === "a")).toEqual(fwd.find((r) => r.countryId === "a"));
  });
  it("without noise equals the CPA formula exactly and accumulates", () => {
    const w1 = simulateWeek(cs, {}, { ...p, weeklyNoise: 0, countryBias: 0 });
    expect(w1[0].acquisitions).toBe(100);
    expect(w1[0].tourists).toBeCloseTo(35);
    const w2 = simulateWeek(cs, { a: w1[0], b: w1[1] }, { ...p, week: 2, weeklyNoise: 0, countryBias: 0 });
    expect(w2[0].cumAcquisitions).toBe(200);
    expect(w2[0].cpa).toBe(14);
  });
  it("noise stays within configured bounds", () => {
    for (let w = 1; w < 50; w++) {
      const f = responseFactor(7, "PL", w, 0.15, 0.1);
      expect(f).toBeGreaterThanOrEqual(0.9 * 0.85);
      expect(f).toBeLessThanOrEqual(1.1 * 1.15);
    }
  });
});
