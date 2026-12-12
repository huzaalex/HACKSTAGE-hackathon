import { AppError } from "../errors";

/** Editable ASSUMPTIONS, not facts. */
export interface Assumptions {
  touristShare: number; // share of acquired customers who are international festival tourists (0..1)
  revenuePerVisitor: number; // EUR per acquired customer
  extraRevenuePerTourist: number; // optional EUR on top, per tourist
}

export function assertCpa(cpa: number) {
  if (!Number.isFinite(cpa) || cpa <= 0) throw new AppError(`Invalid CPA: ${cpa}. CPA must be > 0`, "INVALID_CPA");
}

/** EstimatedAcquisitions = CountryBudget / FixedCPA. Ad acquisitions, not confirmed attendance. */
export function estimateAcquisitions(budget: number, cpa: number): number {
  assertCpa(cpa);
  if (!Number.isFinite(budget) || budget < 0) throw new AppError("Budget must be ≥ 0", "INVALID_BUDGET");
  return budget / cpa;
}

export const estimateTourists = (acquisitions: number, a: Assumptions) => acquisitions * a.touristShare;

export const estimateRevenue = (acquisitions: number, tourists: number, a: Assumptions) =>
  acquisitions * a.revenuePerVisitor + tourists * a.extraRevenuePerTourist;

export function projectOutcome(budget: number, cpa: number, a: Assumptions) {
  const acquisitions = estimateAcquisitions(budget, cpa);
  const tourists = estimateTourists(acquisitions, a);
  return { acquisitions, tourists, revenue: estimateRevenue(acquisitions, tourists, a) };
}
