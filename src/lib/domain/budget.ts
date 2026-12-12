import { AppError } from "../errors";

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const floor2 = (n: number) => Math.floor(n * 100 + 1e-6) / 100;

function assertMoney(name: string, v: number) {
  if (!Number.isFinite(v) || v < 0) throw new AppError(`${name} must be a non-negative number`, "INVALID_BUDGET");
}

/** A "weekly budget" means 7 days of spend; total = weekly × totalDays / 7 (handles the partial final week). */
export function syncBudget(input: { totalBudget?: number; weeklyBudget?: number }, totalDays: number) {
  if (!(totalDays > 0)) throw new AppError("Campaign must last at least one day", "INVALID_DURATION");
  const hasTotal = input.totalBudget !== undefined;
  if (hasTotal === (input.weeklyBudget !== undefined))
    throw new AppError("Provide exactly one of totalBudget or weeklyBudget", "INVALID_BUDGET");
  if (hasTotal) {
    assertMoney("totalBudget", input.totalBudget!);
    return { totalBudget: round2(input.totalBudget!), weeklyBudget: round2((input.totalBudget! * 7) / totalDays) };
  }
  assertMoney("weeklyBudget", input.weeklyBudget!);
  return { totalBudget: round2((input.weeklyBudget! * totalDays) / 7), weeklyBudget: round2(input.weeklyBudget!) };
}

/**
 * Budget available for one week: remaining money spread evenly over remaining days.
 * Unspent money from earlier weeks rolls forward; a budget change applies from the next week.
 */
export function weekBudget(remainingBudget: number, weekDays: number, remainingDays: number): number {
  if (remainingDays <= 0 || remainingBudget <= 0) return 0;
  return floor2((remainingBudget * weekDays) / remainingDays);
}
