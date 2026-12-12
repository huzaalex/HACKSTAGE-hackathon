"use client";

import { useMemo } from "react";
import { useStore, actions } from "@/lib/client/store";
import { fmtDate, fmtEur, fmtEurCompact, fmtInt, fmtPct, fmtRange, pad2 } from "@/lib/client/format";
import { Section, Reveal } from "@/components/common/Section";
import { SourceTag } from "@/components/common/SourceTag";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { Kpi } from "@/components/common/Kpi";
import { ErrorState, Skeleton, Notice } from "@/components/common/States";
import { TargetTrack } from "./TargetTrack";

export function OverviewSection() {
  const campaign = useStore((s) => s.campaign);
  const perf = useStore((s) => s.performance.data);
  const rec = useStore((s) => s.recommendation.data);
  const c = campaign.data;

  const totals = useMemo(() => {
    const last = perf?.weekly.at(-1);
    let acquisitions = 0;
    let revenue = 0;
    for (const w of perf?.weekly ?? []) {
      acquisitions += w.acquisitions;
      revenue += w.revenue;
    }
    return { tourists: last?.cumTourists ?? 0, acquisitions, revenue };
  }, [perf]);

  return (
    <Section
      id="overview"
      index="01"
      kicker="Campaign overview"
      title={
        <>
          Road to <span className="text-acid">{c ? fmtInt(c.target.tourists) : "…"}</span>
        </>
      }
      lede={
        <>
          One target, {c ? c.calendar.totalWeeks : "…"} weeks, one budget split across the international markets. Tourists, acquisitions and
          revenue below are <strong className="font-semibold text-ink">simulated estimates</strong> from fixed CPAs and editable assumptions,
          not verified attendance.
        </>
      }
    >
      {campaign.error && !c && <ErrorState error={campaign.error} onRetry={() => void actions.refresh()} title="The campaign could not be loaded" />}
      {!c && !campaign.error && (
        <div className="grid gap-px">
          <Skeleton className="h-[220px]" />
          <Skeleton className="mt-4 h-[260px]" />
        </div>
      )}
      {c && (
        <div className="flex flex-col gap-6">
          <Reveal>
            <TargetTrack
              target={c.target.tourists}
              deadline={c.target.deadline}
              tourists={totals.tourists}
              week={c.calendar.currentWeek}
              totalWeeks={c.calendar.totalWeeks}
              spent={c.budget.spent}
              remaining={c.budget.remaining}
              totalBudget={c.budget.totalBudget}
              expected={rec ? { amount: rec.totals.amount, tourists: rec.totals.tourists } : null}
            />
          </Reveal>
          <Reveal delay={80}>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[4px] border border-line bg-line md:grid-cols-4">
              <Kpi
                label="Total budget"
                value={<AnimatedNumber value={c.budget.totalBudget} format={(n) => fmtEur(n)} />}
                sub={`${fmtEur(c.budget.weeklyBudget, 2)} per full week on average`}
                tag={<SourceTag status="USER_PROVIDED" />}
              />
              <Kpi
                label="Remaining budget"
                value={<AnimatedNumber value={c.budget.remaining} format={(n) => fmtEur(n)} />}
                sub={`${fmtEur(c.budget.spent)} spent · ${c.budget.remainingWeeks} weeks left`}
                tag={<SourceTag status="CALCULATED" />}
              />
              <Kpi
                label="This week's budget"
                value={c.budget.nextWeek ? <AnimatedNumber value={c.budget.nextWeek.budget} format={(n) => fmtEur(n)} /> : "—"}
                sub={
                  c.budget.nextWeek
                    ? `Week ${pad2(c.budget.nextWeek.week)} · ${fmtRange(c.budget.nextWeek.startDate, c.budget.nextWeek.endDate)}${c.budget.nextWeek.days < 7 ? ` · ${c.budget.nextWeek.days} days` : ""}`
                    : "Campaign complete"
                }
                tag={<SourceTag status="CALCULATED" />}
              />
              <Kpi
                label="Simulation week"
                value={
                  <>
                    {pad2(c.calendar.currentWeek)}
                    <span className="text-ink-4"> / {pad2(c.calendar.totalWeeks)}</span>
                  </>
                }
                sub={`${fmtDate(c.calendar.startDate)} → ${fmtDate(c.calendar.endDate)}${c.campaign.startDateIsDefault ? " · starts today" : ""}`}
                tag={<SourceTag status="CALCULATED" />}
              />
              <Kpi
                label="Est. acquisitions"
                value={<AnimatedNumber value={totals.acquisitions} format={fmtInt} />}
                sub="Ad-driven ticket acquisitions, cumulative"
                tag={<SourceTag status="SIMULATED" />}
              />
              <Kpi
                label="Est. tourists"
                value={<AnimatedNumber value={totals.tourists} format={fmtInt} />}
                sub={`International · ${fmtPct(c.campaign.assumptions.touristShare, 0)} of acquisitions (assumption)`}
                tag={<SourceTag status="SIMULATED" />}
                accent
              />
              <Kpi
                label="Est. revenue"
                value={<AnimatedNumber value={totals.revenue} format={(n) => fmtEurCompact(n)} />}
                sub={`${fmtEur(c.campaign.assumptions.revenuePerVisitor)} per acquisition (assumption)`}
                tag={<SourceTag status="SIMULATED" />}
              />
              <Kpi
                label="Deadline"
                value={fmtDate(c.target.deadline)}
                sub={`Campaign ends ${fmtDate(c.calendar.endDate)}${c.calendar.finalWeekPartial ? ` · last week ${c.calendar.finalWeekDays} days` : ""}`}
                tag={<SourceTag status="USER_PROVIDED" label="Brief" />}
              />
            </div>
          </Reveal>
          <Notice tone="sim">
            <span>
              <strong className="font-semibold text-ink">How to read this.</strong> Acquisitions = budget ÷ fixed CPA, varied by a seeded market
              response. Tourists and revenue apply the editable assumptions (tourist share {fmtPct(c.campaign.assumptions.touristShare, 0)},{" "}
              {fmtEur(c.campaign.assumptions.revenuePerVisitor)} per acquisition). Change them in the simulator.
            </span>
          </Notice>
        </div>
      )}
    </Section>
  );
}
