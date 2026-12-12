import { estimateAcquisitions, estimateTourists, estimateRevenue, type Assumptions } from "./outcomes";
import { EMPTY_METRICS, type CumulativeMetrics } from "./ranking";
import { uniformAt } from "./rng";

export interface SimParams {
  seed: number;
  week: number;
  weeklyNoise: number; // ±fraction applied per country-week
  countryBias: number; // ±fraction fixed per country for the whole run
  assumptions: Assumptions;
}

/**
 * Seeded multiplier on the CPA-based estimate: a persistent country bias (unknown real market response)
 * times weekly noise. Depends only on (seed, country, week), so results never depend on call order.
 */
export function responseFactor(seed: number, code: string, week: number, weeklyNoise: number, countryBias: number) {
  const bias = 1 + countryBias * (2 * uniformAt(seed, "bias", code) - 1);
  const noise = 1 + weeklyNoise * (2 * uniformAt(seed, "week", week, code) - 1);
  return bias * noise;
}

export interface SimCountry {
  id: string;
  code: string;
  cpa: number;
  spend: number;
}

export function simulateWeek(countries: SimCountry[], previous: Record<string, CumulativeMetrics>, p: SimParams) {
  return countries.map((c) => {
    const estimated = estimateAcquisitions(c.spend, c.cpa);
    const factor = responseFactor(p.seed, c.code, p.week, p.weeklyNoise, p.countryBias);
    const acquisitions = estimated * factor;
    const tourists = estimateTourists(acquisitions, p.assumptions);
    const revenue = estimateRevenue(acquisitions, tourists, p.assumptions);
    const prev = previous[c.id] ?? EMPTY_METRICS;
    return {
      countryId: c.id,
      week: p.week,
      spend: c.spend,
      cpa: c.cpa,
      estimatedAcquisitions: estimated,
      responseFactor: factor,
      acquisitions,
      tourists,
      revenue,
      cumSpend: prev.cumSpend + c.spend,
      cumAcquisitions: prev.cumAcquisitions + acquisitions,
      cumTourists: prev.cumTourists + tourists,
      cumRevenue: prev.cumRevenue + revenue,
    };
  });
}
