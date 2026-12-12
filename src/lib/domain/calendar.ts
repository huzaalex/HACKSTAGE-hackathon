import { AppError } from "../errors";

export const CAMPAIGN_END = "2027-09-05";
const DAY = 86_400_000;

/** Parses "YYYY-MM-DD" or a Date into a UTC-midnight Date. */
export function toUtcDate(d: string | Date): Date {
  if (d instanceof Date) return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) throw new AppError(`Invalid date "${d}", expected YYYY-MM-DD`, "INVALID_DATE");
  const out = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (out.getUTCMonth() !== +m[2] - 1) throw new AppError(`Invalid date "${d}"`, "INVALID_DATE");
  return out;
}

/** Today's local calendar date as UTC midnight. */
export function today(now = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);

/** Inclusive day count: same start and end = 1 day. */
export function daysInclusive(start: Date, end: Date): number {
  return Math.round((toUtcDate(end).getTime() - toUtcDate(start).getTime()) / DAY) + 1;
}

export interface CampaignWeek {
  week: number;
  startDate: string;
  endDate: string;
  days: number;
}

/** 7-day periods from start; the last one is cut at end (partial week). */
export function campaignWeeks(start: Date, end: Date): CampaignWeek[] {
  const totalDays = daysInclusive(start, end);
  if (totalDays < 1) throw new AppError("Campaign start must be on or before the end date", "INVALID_DURATION");
  const weeks: CampaignWeek[] = [];
  for (let offset = 0, week = 1; offset < totalDays; offset += 7, week++) {
    const days = Math.min(7, totalDays - offset);
    const s = addDays(toUtcDate(start), offset);
    weeks.push({ week, startDate: isoDate(s), endDate: isoDate(addDays(s, days - 1)), days });
  }
  return weeks;
}

export function calendarSummary(start: Date, end: Date) {
  const weeks = campaignWeeks(start, end);
  const last = weeks[weeks.length - 1];
  return {
    startDate: isoDate(toUtcDate(start)),
    endDate: isoDate(toUtcDate(end)),
    totalDays: daysInclusive(start, end),
    totalWeeks: weeks.length,
    finalWeekDays: last.days,
    finalWeekPartial: last.days < 7,
    weeks,
  };
}
