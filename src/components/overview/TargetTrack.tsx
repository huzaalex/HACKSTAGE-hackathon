"use client";

import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { SourceTag } from "@/components/common/SourceTag";
import { fmtDate, fmtEur, fmtEurCompact, fmtInt, fmtPct } from "@/lib/client/format";

/**
 * Progress to the tourist target, against the straight-line pace the target implies, plus the honest gap:
 * what the target would cost at the cost per tourist seen so far (or expected from the recommended mix).
 */
export function TargetTrack({
  target,
  deadline,
  tourists,
  week,
  totalWeeks,
  spent,
  remaining,
  totalBudget,
  expected,
}: {
  target: number;
  deadline: string;
  tourists: number;
  week: number;
  totalWeeks: number;
  spent: number;
  remaining: number;
  totalBudget: number;
  expected: { amount: number; tourists: number } | null;
}) {
  const progress = Math.min(1, tourists / target);
  const pace = week > 0 ? (target * week) / totalWeeks : 0;
  const paceShare = Math.min(1, pace / target);
  // ratio of backend numbers: spend so far ÷ simulated tourists so far (before week 1: the recommended week's expectation)
  const perTourist = tourists > 0 && spent > 0 ? spent / tourists : expected && expected.tourists > 0 ? expected.amount / expected.tourists : null;
  const basis = tourists > 0 && spent > 0 ? "so far" : "expected from the recommended mix";
  const needed = perTourist ? perTourist * target : null;
  const reachable = perTourist ? tourists + remaining / perTourist : null;

  return (
    <div className="relative overflow-hidden rounded-[4px] border border-line bg-surface">
      <div className="grid gap-8 p-5 sm:p-7 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="label">Estimated international tourists</p>
            <SourceTag status="SIMULATED" />
          </div>
          <p className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <AnimatedNumber value={tourists} format={fmtInt} className="text-[clamp(52px,7vw,96px)] font-semibold leading-[0.9] tracking-[-0.03em] text-ink" />
            <span className="text-[clamp(20px,2.2vw,30px)] font-medium text-ink-3">/ {fmtInt(target)}</span>
          </p>

          <div className="mt-7">
            <div
              role="progressbar"
              aria-label="Progress to the tourist target"
              aria-valuemin={0}
              aria-valuemax={target}
              aria-valuenow={Math.round(tourists)}
              aria-valuetext={`${fmtInt(tourists)} of ${fmtInt(target)} (${fmtPct(progress)})`}
              className="relative h-3 rounded-[2px] bg-surface-4"
            >
              <div
                className="absolute inset-y-0 left-0 rounded-[2px] bg-acid shadow-[0_0_18px_rgb(0_255_0/0.45)] transition-[width] duration-1000 ease-[cubic-bezier(.23,1,.32,1)]"
                style={{ width: `max(${progress > 0 ? "4px" : "0px"}, ${progress * 100}%)` }}
              />
              {[0.25, 0.5, 0.75].map((t) => (
                <span key={t} aria-hidden className="absolute -bottom-1 -top-1 w-px bg-night/90" style={{ left: `${t * 100}%` }} />
              ))}
              {week > 0 && (
                <span
                  aria-hidden
                  className="absolute -bottom-2 -top-2 border-l-[1.5px] border-dashed border-ink-2"
                  style={{ left: `${paceShare * 100}%` }}
                />
              )}
            </div>
            <div className="mt-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-[12.5px] text-ink-3">
              <span>
                <strong className="font-semibold text-ink">{fmtPct(progress, progress < 0.1 ? 2 : 1)}</strong> of target · {fmtInt(Math.max(0, target - tourists))} to go
              </span>
              {week > 0 ? (
                <span>
                  <span aria-hidden className="mr-1.5 inline-block h-3 w-0 translate-y-0.5 border-l-[1.5px] border-dashed border-ink-2" />
                  Straight-line pace: {fmtInt(pace)} by week {week}
                </span>
              ) : (
                <span>Advance the simulation to start tracking</span>
              )}
              <span>Deadline {fmtDate(deadline)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-5 border-t border-line pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="label">Budget reality check</p>
              <SourceTag status="CALCULATED" />
            </div>
            {perTourist ? (
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
                <div>
                  <dt className="text-[12px] text-ink-3">Cost per tourist ({basis})</dt>
                  <dd className="mt-1 text-[22px] font-semibold text-ink">{fmtEur(perTourist, 2)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-3">Budget the target needs at that rate</dt>
                  <dd className="mt-1 text-[22px] font-semibold text-gold">{fmtEurCompact(needed)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-3">Tourists the full budget reaches</dt>
                  <dd className="mt-1 text-[22px] font-semibold text-ink">≈ {fmtInt(reachable)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-3">Budget set</dt>
                  <dd className="mt-1 text-[22px] font-semibold text-ink">{fmtEurCompact(totalBudget)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-[13px] text-ink-3">Shown once a week is recommended or simulated.</p>
            )}
          </div>
          {perTourist && needed && needed > totalBudget && (
            <p className="text-[12.5px] leading-snug text-ink-2">
              At this cost per tourist the budget covers about {fmtPct(Math.min(1, (reachable ?? 0) / target), 0)} of the target. Raise the budget,
              shift weight to cheaper markets, or revisit the tourist-share assumption.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
