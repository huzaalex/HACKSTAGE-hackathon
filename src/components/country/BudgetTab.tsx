"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import type { Intel } from "@/lib/client/types";
import type { Market } from "@/lib/client/markets";
import { fmtEur, fmtInt, fmtPct, fmtSigned, pad2 } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { Button } from "@/components/common/Button";
import { NumberField } from "@/components/common/Field";
import { EmptyState, Notice } from "@/components/common/States";
import { Block, Stat } from "./parts";

export function BudgetTab({ intel, market }: { intel: Intel; market: Market }) {
  const campaign = useStore((s) => s.campaign.data);
  const draft = useStore((s) => s.draft);
  const busy = useStore((s) => s.sim.busy);
  const next = campaign?.budget.nextWeek ?? null;
  const rec = market.recommendation;
  const confirmed = market.confirmed;
  const lastSpend = market.lastWeek?.spend ?? null;

  const draftTotal = useMemo(() => Object.values(draft?.amounts ?? {}).reduce((a, b) => a + b, 0), [draft]);

  if (!campaign || !next)
    return <EmptyState title="No week left to allocate" body="The campaign is complete. Reset the simulation to plan again." />;

  const weekBudget = next.budget;
  const current = confirmed?.amount ?? lastSpend;
  const currentLabel = confirmed
    ? `Confirmed for week ${pad2(next.week)}`
    : lastSpend !== null
      ? `Spent in week ${pad2(campaign.calendar.currentWeek)} (its share carries forward if nothing new is confirmed)`
      : "Nothing confirmed yet";
  const diff = rec && current !== null ? rec.amount - current : null;
  const minPct = intel.country.minAllocationPct ?? campaign.campaign.minAllocationPct;
  const maxPct = intel.country.maxAllocationPct ?? campaign.campaign.maxAllocationPct;
  const draftAmount = draft?.amounts[market.code] ?? 0;
  const draftShare = weekBudget > 0 ? draftAmount / weekBudget : 0;
  const over = draftTotal - weekBudget > 0.01;
  const scaleMax = Math.max(rec?.amount ?? 0, current ?? 0, draftAmount, maxPct * weekBudget) || 1;

  return (
    <div className="flex flex-col gap-8">
      <Block
        title={`Recommendation · week ${pad2(next.week)}`}
        tag={<SourceTag status="CALCULATED" />}
        aside={<span className="label">{fmtEur(weekBudget, 2)} available this week</span>}
      >
        {rec ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <p className="text-[44px] font-semibold leading-none tracking-tight text-acid">{fmtEur(rec.amount)}</p>
              <p className="pb-1 text-[14px] text-ink-2">
                <strong className="font-semibold text-ink">{fmtPct(rec.pct)}</strong> of the week&apos;s budget · advised range {fmtPct(minPct, 0)}–{fmtPct(maxPct, 0)}
              </p>
            </div>
            <p className="text-[13.5px] leading-relaxed text-ink-2">{rec.explanation}</p>
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
              <Stat label="Expected acquisitions" value={fmtInt(rec.expectedAcquisitions)} />
              <Stat label="Expected tourists" value={fmtInt(rec.expectedTourists)} />
              <Stat label="Expected revenue" value={fmtEur(rec.expectedRevenue)} />
            </div>
            <p className="text-[12px] text-ink-3">Expectations use the fixed CPA and the editable assumptions, before market noise. Nothing is applied until confirmed.</p>
          </div>
        ) : (
          <EmptyState title="No recommendation yet" body="The engine recommends next week's split on load and after each simulated week." />
        )}
      </Block>

      <Block title="Current vs suggested" tag={<SourceTag status="CALCULATED" />}>
        <div className="flex flex-col gap-4">
          {[
            { label: "Current", sub: currentLabel, value: current, tone: "bg-ink/85" },
            { label: "Suggested", sub: "Engine recommendation", value: rec?.amount ?? null, tone: "bg-acid" },
            ...(draft?.origin === "MANUAL" ? [{ label: "Your draft", sub: "Not confirmed", value: draftAmount, tone: "hatch bg-gold/80" }] : []),
          ].map((b) => (
            <div key={b.label} className="grid grid-cols-[110px_minmax(0,1fr)_110px] items-center gap-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">{b.label}</p>
                <p className="text-[11px] leading-tight text-ink-3">{b.sub}</p>
              </div>
              <span className="h-2 overflow-hidden rounded-r-[2px] bg-surface-4" aria-hidden>
                <span className={cn("block h-full rounded-r-[2px] transition-[width] duration-700", b.tone)} style={{ width: `${((b.value ?? 0) / scaleMax) * 100}%` }} />
              </span>
              <span className="num text-right text-[14px] font-semibold text-ink">{b.value === null ? "—" : fmtEur(b.value)}</span>
            </div>
          ))}
          {diff !== null && (
            <p className="text-[13px] text-ink-2">
              Difference:{" "}
              <strong className={cn("font-semibold", diff > 0 ? "text-up" : diff < 0 ? "text-down" : "text-ink")}>{fmtSigned(diff, (v) => fmtEur(v))}</strong> per week
              {current ? ` (${fmtSigned(diff / current, (v) => fmtPct(v, 0))})` : ""} if you follow the recommendation.
            </p>
          )}
        </div>
      </Block>

      <Block title="Edit this market's budget" tag={<SourceTag status="USER_PROVIDED" label="Your input" />}>
        <div className="grid gap-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-end">
          <NumberField
            label={`${market.name}, week ${pad2(next.week)}`}
            value={Math.round(draftAmount * 100) / 100}
            onChange={(v) => actions.setDraftAmount(market.code, v ?? 0)}
            prefix="€"
            step={50}
            min={0}
            hint={`${fmtPct(draftShare)} of the week${draftShare < minPct - 1e-6 ? " · below the advised minimum" : draftShare > maxPct + 1e-6 ? " · above the advised maximum" : ""}`}
          />
          <div className="text-[12.5px] leading-relaxed text-ink-3">
            Draft total for all markets:{" "}
            <strong className={cn("font-semibold", over ? "text-red" : "text-ink")}>{fmtEur(draftTotal, 2)}</strong> of {fmtEur(weekBudget, 2)}
            {over ? " · over budget, lower some markets first" : ` · ${fmtEur(weekBudget - draftTotal, 2)} unallocated`}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {draft?.origin === "MANUAL" ? (
            <Button variant="primary" size="md" disabled={over || !!busy} loading={busy === "confirm"} onClick={() => void actions.confirmDraft()}>
              Confirm week {pad2(next.week)} allocation
            </Button>
          ) : (
            <Button variant="primary" size="md" disabled={!rec || !!busy} loading={busy === "confirm"} onClick={() => void actions.confirmRecommended()}>
              Confirm recommendation for week {pad2(next.week)}
            </Button>
          )}
          {draft?.origin === "MANUAL" && (
            <Button variant="ghost" size="md" onClick={actions.resetDraft} disabled={!!busy}>
              Back to recommendation
            </Button>
          )}
          <a href="#simulator" className="text-[12.5px] text-ink-2 underline decoration-line-3 underline-offset-4 hover:text-ink" onClick={() => actions.select(null)}>
            Open the full allocation editor
          </a>
        </div>
        <Notice className="mt-4">
          <span>
            Confirming saves the split for <strong className="font-semibold text-ink">all markets</strong> for week {pad2(next.week)} (unlisted markets get €0).
            Expected results for manual amounts are calculated by the backend on confirmation.
          </span>
        </Notice>
        {confirmed && (
          <p className="mt-4 text-[12.5px] text-ink-2">
            Confirmed: {fmtEur(confirmed.amount)} ({confirmed.origin.toLowerCase().replace("_", " ")}) → expected {fmtInt(confirmed.expectedAcquisitions)} acquisitions,{" "}
            {fmtInt(confirmed.expectedTourists)} tourists, {fmtEur(confirmed.expectedRevenue)} revenue.
          </p>
        )}
      </Block>
    </div>
  );
}
