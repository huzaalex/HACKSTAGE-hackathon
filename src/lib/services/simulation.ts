import { z } from "zod";
import type { Campaign, Country } from "@prisma/client";
import { prisma, json } from "../db";
import { AppError } from "../errors";
import { toUtcDate } from "../domain/calendar";
import { floor2, round2 } from "../domain/budget";
import { strategicBreakdown } from "../domain/scoring";
import { computeRanking, strategicWeightAt, type CumulativeMetrics, type RankingRow } from "../domain/ranking";
import { recommendAllocation, validateManualAllocation } from "../domain/allocation";
import { projectOutcome } from "../domain/outcomes";
import { simulateWeek } from "../domain/simulation";
import { listCountries } from "./countries";
import {
  TOURIST_TARGET,
  assumptionsOf,
  budgetState,
  calendarOf,
  factorWeightsOf,
  findCurrentRun,
  getCampaign,
  perfWeightsOf,
  spentSoFar,
} from "./campaign";

type Prev = Record<string, { rank: number; score: number; performanceScore: number }>;

async function snapshotMap(runId: string, week: number): Promise<Prev | undefined> {
  const rows = await prisma.rankingSnapshot.findMany({ where: { runId, week } });
  if (!rows.length) return undefined;
  return Object.fromEntries(rows.map((r) => [r.countryId, { rank: r.rank, score: r.score, performanceScore: r.performanceScore }]));
}

/** Latest cumulative metrics per country at or before `week`. */
async function cumulativeAt(runId: string, week: number): Promise<Record<string, CumulativeMetrics>> {
  const rows = await prisma.weekPerformance.findMany({ where: { runId, week: { lte: week } }, orderBy: { week: "asc" } });
  const out: Record<string, CumulativeMetrics> = {};
  for (const r of rows) out[r.countryId] = { cumSpend: r.cumSpend, cumAcquisitions: r.cumAcquisitions, cumTourists: r.cumTourists, cumRevenue: r.cumRevenue };
  return out;
}

function rank(c: Campaign, countries: Country[], week: number, totalWeeks: number, metrics: Record<string, CumulativeMetrics>, previous?: Prev) {
  const fw = factorWeightsOf(c);
  const strategicWeight = strategicWeightAt(week / totalWeeks, c.strategicWeightStart, c.strategicWeightEnd);
  const rows = computeRanking({
    countries: countries.map((k) => ({ id: k.id, strategicScore: strategicBreakdown(k, fw).score })),
    metrics,
    strategicWeight,
    perfWeights: perfWeightsOf(c),
    previous,
  });
  return { strategicWeight, rows };
}

const snapshotData = (runId: string, week: number, rows: RankingRow[]) =>
  rows.map((r) => ({
    runId,
    week,
    countryId: r.countryId,
    strategicScore: r.strategicScore,
    performanceScore: r.performanceScore,
    strategicWeight: r.strategicWeight,
    score: r.score,
    rank: r.rank,
    previousRank: r.previousRank,
    previousScore: r.previousScore,
    rankMovement: r.rankMovement,
    weightOnlyRank: r.weightOnlyRank,
    movementCause: r.movementCause,
    components: JSON.stringify(r.components),
  }));

async function createRun(c: Campaign, seed = c.seed) {
  const countries = await listCountries();
  const { rows } = rank(c, countries, 0, calendarOf(c).totalWeeks, {});
  return prisma.$transaction(async (tx) => {
    const run = await tx.simulationRun.create({ data: { campaignId: c.id, seed } });
    await tx.rankingSnapshot.createMany({ data: snapshotData(run.id, 0, rows) });
    return run;
  });
}

async function context() {
  const c = await getCampaign();
  const run = (await findCurrentRun(c.id)) ?? (await createRun(c));
  const countries = await listCountries();
  return { c, run, countries, cal: calendarOf(c, run) };
}

const decorate = (countries: Country[], c: Campaign) => {
  const byId = new Map(countries.map((k) => [k.id, k]));
  const fw = factorWeightsOf(c);
  return (r: RankingRow) => {
    const k = byId.get(r.countryId)!;
    return {
      country: { code: k.code, name: k.name, cpa: k.cpa, cpaStatus: k.cpaStatus, scoreStatus: k.scoreStatus },
      ...r,
      strategicBreakdown: strategicBreakdown(k, fw),
    };
  };
};

// ---------- rankings ----------

/** Ranking from the current configuration and latest results; movement is relative to the last stored snapshot. */
export async function liveRanking() {
  const { c, run, countries, cal } = await context();
  const metrics = await cumulativeAt(run.id, run.currentWeek);
  const { strategicWeight, rows } = rank(c, countries, run.currentWeek, cal.totalWeeks, metrics, await snapshotMap(run.id, run.currentWeek));
  return {
    week: run.currentWeek,
    totalWeeks: cal.totalWeeks,
    strategicWeight,
    performanceWeight: 1 - strategicWeight,
    status: "CALCULATED",
    note: "Live: current weights and scores vs the last stored snapshot. Movement cause WEIGHTS = caused only by weight/score edits.",
    rows: rows.map(decorate(countries, c)),
  };
}

export async function storedRanking(week: number) {
  const { run } = await context();
  const rows = await prisma.rankingSnapshot.findMany({ where: { runId: run.id, week }, include: { country: true }, orderBy: { rank: "asc" } });
  if (!rows.length) throw new AppError(`No ranking stored for week ${week}`, "NOT_FOUND", 404);
  return {
    week,
    status: "CALCULATED",
    rows: rows.map(({ country, components, ...r }) => ({
      country: { code: country.code, name: country.name, cpa: country.cpa },
      ...r,
      components: json(components, {}),
    })),
  };
}

/** Recharts-ready: [{ week, DE: 3, FR: 1, ... }] for ranks and scores. */
export async function rankingHistory() {
  const { run } = await context();
  const rows = await prisma.rankingSnapshot.findMany({ where: { runId: run.id }, include: { country: true }, orderBy: { week: "asc" } });
  const byWeek = new Map<number, { ranks: Record<string, number>; scores: Record<string, number> }>();
  for (const r of rows) {
    const w = byWeek.get(r.week) ?? { ranks: {}, scores: {} };
    w.ranks[r.country.code] = r.rank;
    w.scores[r.country.code] = round2(r.score);
    byWeek.set(r.week, w);
  }
  return {
    ranks: [...byWeek].map(([week, w]) => ({ week, ...w.ranks })),
    scores: [...byWeek].map(([week, w]) => ({ week, ...w.scores })),
  };
}

// ---------- allocations ----------

async function confirmedFor(runId: string, week: number) {
  return prisma.allocation.findMany({ where: { runId, week, kind: "CONFIRMED" } });
}

/** Computes next week's recommendation without storing anything. */
export async function computeRecommendation() {
  const { c, run, countries, cal } = await context();
  const budget = budgetState(c, run, await spentSoFar(run.id));
  if (!budget.nextWeek) throw new AppError("Campaign is complete: no weeks left to allocate", "CAMPAIGN_COMPLETE", 409);
  const week = budget.nextWeek.week;
  const live = await liveRanking();
  const scoreById = new Map(live.rows.map((r) => [r.countryId, r.score]));
  const rec = recommendAllocation(
    countries.map((k) => ({
      id: k.id,
      code: k.code,
      name: k.name,
      score: scoreById.get(k.id) ?? 0,
      cpa: k.cpa,
      minPct: k.minAllocationPct ?? c.minAllocationPct,
      maxPct: k.maxAllocationPct ?? c.maxAllocationPct,
    })),
    {
      weekBudget: budget.nextWeek.budget,
      progress: (week - 1) / cal.totalWeeks,
      alphaStart: c.allocationAlphaStart,
      alphaEnd: c.allocationAlphaEnd,
      cpaBeta: c.allocationCpaBeta,
      assumptions: assumptionsOf(c),
    },
  );
  return { c, run, countries, budget, week, rec, live };
}

export async function recommendAllocations() {
  const { run, countries, budget, week, rec } = await computeRecommendation();
  await prisma.$transaction(
    rec.rows.map((r) => {
      const data = {
        amount: r.amount,
        pct: r.pct,
        expectedAcquisitions: r.expectedAcquisitions,
        expectedTourists: r.expectedTourists,
        expectedRevenue: r.expectedRevenue,
        explanation: r.explanation,
        origin: "ENGINE",
      };
      return prisma.allocation.upsert({
        where: { runId_week_countryId_kind: { runId: run.id, week, countryId: r.countryId, kind: "RECOMMENDED" } },
        create: { runId: run.id, week, countryId: r.countryId, kind: "RECOMMENDED", ...data },
        update: data,
      });
    }),
  );
  // compare with what is confirmed for this week, else what ran last week
  const current = await confirmedFor(run.id, week);
  const previous = current.length ? current : await confirmedFor(run.id, week - 1);
  const prevById = new Map(previous.map((p) => [p.countryId, p]));
  const byId = new Map(countries.map((k) => [k.id, k]));
  return {
    week,
    weekBudget: budget.nextWeek!.budget,
    weekDays: budget.nextWeek!.days,
    alpha: rec.alpha,
    referenceCpa: rec.referenceCpa,
    applied: false,
    note: "Recommendation only. Confirm via POST /api/allocations/confirm.",
    comparedWith: current.length ? `confirmed allocation for week ${week}` : previous.length ? `week ${week - 1} allocation` : null,
    status: "CALCULATED",
    totals: rec.totals,
    rows: rec.rows.map((r) => {
      const p = prevById.get(r.countryId);
      return {
        country: { code: r.code, name: byId.get(r.countryId)!.name, cpa: byId.get(r.countryId)!.cpa },
        ...r,
        previousAmount: p?.amount ?? null,
        previousPct: p?.pct ?? null,
        deltaAmount: p ? round2(r.amount - p.amount) : null,
      };
    }),
  };
}

export const confirmInput = z.union([
  z.object({ source: z.literal("RECOMMENDED") }).strict(),
  z
    .object({
      allocations: z.array(z.object({ countryCode: z.string().trim().toUpperCase().length(2), amount: z.number().nonnegative() })).min(1),
    })
    .strict(),
]);

export async function confirmAllocations(input: z.infer<typeof confirmInput>) {
  const { c, run, countries } = await context();
  const budget = budgetState(c, run, await spentSoFar(run.id));
  if (!budget.nextWeek) throw new AppError("Campaign is complete", "CAMPAIGN_COMPLETE", 409);
  const week = budget.nextWeek.week;
  const weekBudget = budget.nextWeek.budget;
  const byCode = new Map(countries.map((k) => [k.code, k]));

  let amounts: { countryId: string; amount: number }[];
  let origin: string;
  if ("source" in input) {
    const rec = await prisma.allocation.findMany({ where: { runId: run.id, week, kind: "RECOMMENDED" } });
    if (!rec.length) throw new AppError("No recommendation for this week. Call POST /api/allocations/recommend first.", "NO_RECOMMENDATION", 409);
    amounts = rec.map((r) => ({ countryId: r.countryId, amount: r.amount }));
    origin = "ENGINE";
  } else {
    const given = new Map<string, number>();
    for (const a of input.allocations) {
      const k = byCode.get(a.countryCode);
      if (!k) throw new AppError(`Unknown or inactive country ${a.countryCode}`, "UNKNOWN_COUNTRY");
      given.set(k.id, a.amount);
    }
    amounts = countries.map((k) => ({ countryId: k.id, amount: round2(given.get(k.id) ?? 0) }));
    origin = "MANUAL";
  }
  const limits = Object.fromEntries(
    countries.map((k) => [k.id, { name: k.name, minPct: k.minAllocationPct ?? c.minAllocationPct, maxPct: k.maxAllocationPct ?? c.maxAllocationPct }]),
  );
  const check = validateManualAllocation(amounts, weekBudget, limits);
  const a = assumptionsOf(c);
  await prisma.$transaction(
    amounts.map(({ countryId, amount }) => {
      const k = countries.find((x) => x.id === countryId)!;
      const o = projectOutcome(amount, k.cpa, a);
      const data = {
        amount,
        pct: weekBudget > 0 ? amount / weekBudget : 0,
        origin,
        expectedAcquisitions: o.acquisitions,
        expectedTourists: o.tourists,
        expectedRevenue: o.revenue,
        explanation: origin === "MANUAL" ? "Set manually" : null,
      };
      return prisma.allocation.upsert({
        where: { runId_week_countryId_kind: { runId: run.id, week, countryId, kind: "CONFIRMED" } },
        create: { runId: run.id, week, countryId, kind: "CONFIRMED", ...data },
        update: data,
      });
    }),
  );
  return { weekBudget, allocated: round2(check.sum), unallocated: round2(check.unallocated), warnings: check.warnings, ...(await getAllocations(week)) };
}

export async function getAllocations(week?: number) {
  const { run } = await context();
  const w = week ?? run.currentWeek + 1;
  const rows = await prisma.allocation.findMany({ where: { runId: run.id, week: w }, include: { country: true }, orderBy: { amount: "desc" } });
  const shape = (kind: string) =>
    rows
      .filter((r) => r.kind === kind)
      .map(({ country, ...r }) => ({ country: { code: country.code, name: country.name, cpa: country.cpa }, ...r }));
  return { week: w, recommended: shape("RECOMMENDED"), confirmed: shape("CONFIRMED") };
}

// ---------- advance / reset ----------

export async function advanceWeek() {
  const { c, run, countries, cal } = await context();
  const spent = await spentSoFar(run.id);
  const budget = budgetState(c, run, spent);
  if (!budget.nextWeek) throw new AppError("Campaign is complete: all weeks simulated. Reset to start over.", "CAMPAIGN_COMPLETE", 409);
  const week = budget.nextWeek.week;
  const weekBudget = budget.nextWeek.budget;
  const warnings: string[] = [];

  // allocation: confirmed for this week, else carry last week's shares forward
  let alloc = await confirmedFor(run.id, week);
  let carried = false;
  if (!alloc.length) {
    const prev = await confirmedFor(run.id, week - 1);
    if (!prev.length)
      throw new AppError(
        `No confirmed allocation for week ${week}. Recommend and confirm one first (POST /api/allocations/recommend, then /confirm).`,
        "NO_ALLOCATION",
        409,
      );
    alloc = prev.map((p) => ({ ...p, amount: floor2(p.pct * weekBudget) }));
    carried = true;
    warnings.push(`No new allocation confirmed: week ${week - 1} shares were carried forward.`);
  }
  const active = new Set(countries.map((k) => k.id));
  alloc = alloc.filter((a) => active.has(a.countryId));
  const sum = alloc.reduce((s, a) => s + a.amount, 0);
  if (sum > weekBudget + 0.01) {
    const f = weekBudget / sum;
    alloc = alloc.map((a) => ({ ...a, amount: floor2(a.amount * f) }));
    warnings.push(`Confirmed allocation (€${round2(sum)}) exceeded this week's budget (€${weekBudget}); scaled down proportionally.`);
  }
  const spendById = new Map(alloc.map((a) => [a.countryId, a.amount]));

  const prevCum = await cumulativeAt(run.id, week - 1);
  const results = simulateWeek(
    countries.map((k) => ({ id: k.id, code: k.code, cpa: k.cpa, spend: spendById.get(k.id) ?? 0 })),
    prevCum,
    { seed: run.seed, week, weeklyNoise: c.weeklyNoise, countryBias: c.countryBias, assumptions: assumptionsOf(c) },
  );
  const metrics = Object.fromEntries(results.map((r) => [r.countryId, r]));
  const { strategicWeight, rows } = rank(c, countries, week, cal.totalWeeks, metrics, await snapshotMap(run.id, week - 1));
  const weekSpent = results.reduce((s, r) => s + r.spend, 0);
  const wk = cal.weeks[week - 1];

  await prisma.$transaction(async (tx) => {
    // optimistic guard: a concurrent advance for the same week fails here
    const moved = await tx.simulationRun.updateMany({
      where: { id: run.id, currentWeek: week - 1 },
      data: {
        currentWeek: week,
        status: week === cal.totalWeeks ? "COMPLETED" : "ACTIVE",
        ...(week === 1 ? { startDate: toUtcDate(cal.startDate) } : {}),
      },
    });
    if (moved.count !== 1) throw new AppError("Simulation changed concurrently; reload and retry", "CONFLICT", 409);
    if (carried)
      await tx.allocation.createMany({
        data: alloc.map((a) => ({
          runId: run.id,
          week,
          countryId: a.countryId,
          kind: "CONFIRMED",
          origin: "CARRIED_FORWARD",
          amount: a.amount,
          pct: weekBudget > 0 ? a.amount / weekBudget : 0,
          expectedAcquisitions: a.expectedAcquisitions,
          expectedTourists: a.expectedTourists,
          expectedRevenue: a.expectedRevenue,
          explanation: `Carried forward from week ${week - 1}`,
        })),
      });
    await tx.weekBudget.create({
      data: {
        runId: run.id,
        week,
        startDate: toUtcDate(wk.startDate),
        endDate: toUtcDate(wk.endDate),
        days: wk.days,
        budget: weekBudget,
        allocated: round2(sum),
        spent: round2(weekSpent),
      },
    });
    await tx.weekPerformance.createMany({ data: results.map((r) => ({ runId: run.id, ...r })) });
    await tx.rankingSnapshot.createMany({ data: snapshotData(run.id, week, rows) });
  });

  const totals = results.reduce(
    (t, r) => ({
      spend: t.spend + r.spend,
      acquisitions: t.acquisitions + r.acquisitions,
      tourists: t.tourists + r.tourists,
      revenue: t.revenue + r.revenue,
      cumTourists: t.cumTourists + r.cumTourists,
    }),
    { spend: 0, acquisitions: 0, tourists: 0, revenue: 0, cumTourists: 0 },
  );
  const byId = new Map(countries.map((k) => [k.id, k]));
  return {
    week,
    totalWeeks: cal.totalWeeks,
    period: wk,
    weekBudget,
    strategicWeight,
    campaignComplete: week === cal.totalWeeks,
    warnings,
    status: "SIMULATED",
    totals: { ...totals, targetProgress: totals.cumTourists / TOURIST_TARGET },
    performance: results.map((r) => ({ country: { code: byId.get(r.countryId)!.code, name: byId.get(r.countryId)!.name }, ...r })),
    ranking: rows.map(decorate(countries, c)),
  };
}

/** Archives the current run (history kept) and starts a fresh one at week 0. */
export async function resetSimulation(seed?: number) {
  const c = await getCampaign();
  if (seed !== undefined) await prisma.campaign.update({ where: { id: c.id }, data: { seed } });
  await prisma.simulationRun.updateMany({ where: { campaignId: c.id, status: { not: "ARCHIVED" } }, data: { status: "ARCHIVED" } });
  const run = await createRun(c, seed ?? c.seed);
  return { runId: run.id, seed: run.seed, currentWeek: 0 };
}

// ---------- performance ----------

export async function performance(filter: { week?: number; country?: string }) {
  const { run } = await context();
  const rows = await prisma.weekPerformance.findMany({
    where: {
      runId: run.id,
      ...(filter.week !== undefined ? { week: filter.week } : {}),
      ...(filter.country ? { country: { code: filter.country.toUpperCase() } } : {}),
    },
    include: { country: true },
    orderBy: [{ week: "asc" }, { country: { code: "asc" } }],
  });
  const weekly = new Map<number, { week: number; spend: number; acquisitions: number; tourists: number; revenue: number; cumTourists: number; cumRevenue: number }>();
  for (const r of rows) {
    const w = weekly.get(r.week) ?? { week: r.week, spend: 0, acquisitions: 0, tourists: 0, revenue: 0, cumTourists: 0, cumRevenue: 0 };
    w.spend += r.spend;
    w.acquisitions += r.acquisitions;
    w.tourists += r.tourists;
    w.revenue += r.revenue;
    w.cumTourists += r.cumTourists;
    w.cumRevenue += r.cumRevenue;
    weekly.set(r.week, w);
  }
  const series = [...weekly.values()].map((w) => ({ ...w, targetProgress: w.cumTourists / TOURIST_TARGET }));
  return {
    runId: run.id,
    currentWeek: run.currentWeek,
    status: "SIMULATED",
    target: TOURIST_TARGET,
    weekly: series,
    rows: rows.map(({ country, ...r }) => ({ country: { code: country.code, name: country.name }, ...r })),
  };
}

export async function simulationState() {
  const { run, cal } = await context();
  return { runId: run.id, seed: run.seed, currentWeek: run.currentWeek, totalWeeks: cal.totalWeeks, status: run.status };
}
