import { z } from "zod";
import type { Campaign, SimulationRun } from "@prisma/client";
import { prisma } from "../db";
import { AppError } from "../errors";
import { CAMPAIGN_END, calendarSummary, today, toUtcDate } from "../domain/calendar";
import { round2, syncBudget, weekBudget } from "../domain/budget";
import { normalizeWeights, weightsFromPercent, type FactorWeights } from "../domain/scoring";
import type { PerfWeights } from "../domain/ranking";
import type { Assumptions } from "../domain/outcomes";
import { TOURIST_TARGET } from "../domain/target";

export const DEFAULT_TOTAL_BUDGET = 500_000;

export async function getCampaign(): Promise<Campaign> {
  const c = await prisma.campaign.findFirst({ where: { active: true }, orderBy: { createdAt: "desc" } });
  return c ?? prisma.campaign.create({ data: { name: "Stream Snipe", endDate: toUtcDate(CAMPAIGN_END), totalBudget: DEFAULT_TOTAL_BUDGET } });
}

/** Latest non-archived run, without creating one. */
export const findCurrentRun = (campaignId: string) =>
  prisma.simulationRun.findFirst({ where: { campaignId, status: { not: "ARCHIVED" } }, orderBy: { createdAt: "desc" } });

export const assumptionsOf = (c: Campaign): Assumptions => ({
  touristShare: c.touristShare,
  revenuePerVisitor: c.revenuePerVisitor,
  extraRevenuePerTourist: c.extraRevenuePerTourist,
});
export const factorWeightsOf = (c: Campaign): FactorWeights =>
  normalizeWeights({ potential: c.potentialWeight, accessibility: c.accessibilityWeight, lineupFit: c.lineupFitWeight });
export const perfWeightsOf = (c: Campaign): PerfWeights => ({
  acquisitions: c.perfAcquisitionsWeight,
  tourists: c.perfTouristsWeight,
  revenue: c.perfRevenueWeight,
  efficiency: c.perfEfficiencyWeight,
});

export const effectiveStart = (c: Campaign, run?: SimulationRun | null) => run?.startDate ?? c.startDate ?? today();
export const calendarOf = (c: Campaign, run?: SimulationRun | null) => calendarSummary(effectiveStart(c, run), c.endDate);

export async function spentSoFar(runId: string) {
  const agg = await prisma.weekBudget.aggregate({ where: { runId }, _sum: { spent: true } });
  return agg._sum.spent ?? 0;
}

export function budgetState(c: Campaign, run: SimulationRun | null, spent: number) {
  const cal = calendarOf(c, run);
  const done = run?.currentWeek ?? 0;
  const remaining = Math.max(0, c.totalBudget - spent);
  const upcoming = cal.weeks.slice(done);
  const remainingDays = upcoming.reduce((s, w) => s + w.days, 0);
  const next = upcoming[0];
  return {
    totalBudget: c.totalBudget,
    weeklyBudget: syncBudget({ totalBudget: c.totalBudget }, cal.totalDays).weeklyBudget,
    spent: round2(spent),
    remaining: round2(remaining),
    remainingWeeks: upcoming.length,
    remainingDays,
    nextWeek: next ? { ...next, budget: weekBudget(remaining, next.days, remainingDays) } : null,
    status: "CALCULATED" as const,
  };
}

export async function campaignState() {
  const c = await getCampaign();
  const run = await findCurrentRun(c.id);
  const cal = calendarOf(c, run);
  const spent = run ? await spentSoFar(run.id) : 0;
  return {
    campaign: {
      ...c,
      startDate: cal.startDate,
      startDateIsDefault: !c.startDate && !run?.startDate,
      endDate: cal.endDate,
      factorWeightsPct: pct(factorWeightsOf(c)),
      perfWeights: normalizeWeights(perfWeightsOf(c)),
      assumptions: { ...assumptionsOf(c), status: "USER_PROVIDED", note: "Assumptions, not facts. Editable." },
    },
    calendar: { ...cal, currentWeek: run?.currentWeek ?? 0 },
    budget: budgetState(c, run, spent),
    run: run && { id: run.id, seed: run.seed, currentWeek: run.currentWeek, status: run.status },
    target: { tourists: c.touristTarget, deadline: CAMPAIGN_END },
  };
}

const pct = <T extends { [K in keyof T]: number }>(w: T) =>
  Object.fromEntries((Object.entries(w) as [string, number][]).map(([k, v]) => [k, round2(v * 100)])) as T;

const frac = z.number().min(0).max(1);
export const campaignPatch = z
  .object({
    name: z.string().trim().min(1),
    startDate: z.string().nullable(), // null = use today's date at runtime
    endDate: z.string(),
    totalBudget: z.number().nonnegative(),
    weeklyBudget: z.number().nonnegative(),
    touristTarget: z.number().int().min(TOURIST_TARGET.min).max(TOURIST_TARGET.max),
    strategicWeightStart: frac,
    strategicWeightEnd: frac,
    perfAcquisitionsWeight: z.number().nonnegative(),
    perfTouristsWeight: z.number().nonnegative(),
    perfRevenueWeight: z.number().nonnegative(),
    perfEfficiencyWeight: z.number().nonnegative(),
    touristShare: frac,
    revenuePerVisitor: z.number().nonnegative(),
    extraRevenuePerTourist: z.number().nonnegative(),
    minAllocationPct: frac,
    maxAllocationPct: frac,
    allocationAlphaStart: z.number().min(0).max(5),
    allocationAlphaEnd: z.number().min(0).max(5),
    allocationCpaBeta: z.number().min(0).max(3),
    weeklyNoise: z.number().min(0).max(0.9),
    countryBias: z.number().min(0).max(0.9),
    seed: z.number().int(),
  })
  .partial()
  .strict();

/**
 * Applies config changes. totalBudget and weeklyBudget are two views of one number:
 * send either and the other is derived from the (possibly new) campaign length.
 */
export async function updateCampaign(patch: z.infer<typeof campaignPatch>) {
  const c = await getCampaign();
  const run = await findCurrentRun(c.id);
  const started = (run?.currentWeek ?? 0) > 0;
  const { totalBudget, weeklyBudget, startDate, endDate, ...rest } = patch;

  if (startDate !== undefined && started)
    throw new AppError("The start date is frozen once the simulation has started. Reset the simulation first.", "SIMULATION_STARTED", 409);
  const data: Partial<Campaign> = { ...rest };
  if (startDate !== undefined) data.startDate = startDate === null ? null : toUtcDate(startDate);
  if (endDate !== undefined) data.endDate = toUtcDate(endDate);

  const next = { ...c, ...data } as Campaign;
  const cal = calendarOf(next, run); // throws on start > end
  if (run && cal.totalWeeks < run.currentWeek)
    throw new AppError(`End date would remove already simulated weeks (current week ${run.currentWeek})`, "INVALID_DURATION");

  // a duration change alone keeps the total; the weekly budget is re-derived on read
  if (totalBudget !== undefined || weeklyBudget !== undefined)
    data.totalBudget = syncBudget({ totalBudget, weeklyBudget }, cal.totalDays).totalBudget;
  if (data.totalBudget !== undefined && run) {
    const spent = await spentSoFar(run.id);
    if (data.totalBudget < spent - 0.01)
      throw new AppError(`Total budget cannot be lower than the €${round2(spent)} already spent`, "BUDGET_BELOW_SPENT");
  }
  const min = data.minAllocationPct ?? c.minAllocationPct;
  const max = data.maxAllocationPct ?? c.maxAllocationPct;
  if (min > max) throw new AppError("minAllocationPct must be ≤ maxAllocationPct", "INVALID_LIMITS");
  normalizeWeights(perfWeightsOf(next)); // throws if all zero

  await prisma.campaign.update({ where: { id: c.id }, data });
  return campaignState();
}

/** Factor weights in percent (must sum to 100); stored normalized. */
export async function updateFactorWeights(p: FactorWeights) {
  const w = weightsFromPercent(p);
  const c = await getCampaign();
  await prisma.campaign.update({
    where: { id: c.id },
    data: { potentialWeight: w.potential, accessibilityWeight: w.accessibility, lineupFitWeight: w.lineupFit },
  });
  return pct(w);
}

/** Pure preview: duration and budget split for arbitrary dates, nothing stored. */
export function previewDuration(input: { startDate?: string; endDate?: string; totalBudget?: number; weeklyBudget?: number }) {
  const cal = calendarSummary(input.startDate ? toUtcDate(input.startDate) : today(), toUtcDate(input.endDate ?? CAMPAIGN_END));
  const budget =
    input.totalBudget !== undefined || input.weeklyBudget !== undefined
      ? syncBudget({ totalBudget: input.totalBudget, weeklyBudget: input.weeklyBudget }, cal.totalDays)
      : null;
  return { ...cal, budget, status: "CALCULATED" };
}
