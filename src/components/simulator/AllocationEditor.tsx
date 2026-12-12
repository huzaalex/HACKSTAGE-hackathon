"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import { useMarkets } from "@/lib/client/hooks";
import { fmtEur, fmtPct, fmtSigned, pad2 } from "@/lib/client/format";
import { Button } from "@/components/common/Button";
import { SourceTag } from "@/components/common/SourceTag";
import { Flag } from "@/components/common/Flag";
import { EmptyState, ErrorState } from "@/components/common/States";

/** Next week's split: engine recommendation, editable draft, explicit confirmation. */
export function AllocationEditor() {
  const markets = useMarkets();
  const c = useStore((s) => s.campaign.data);
  const recRes = useStore((s) => s.recommendation);
  const allocations = useStore((s) => s.allocations.data);
  const draft = useStore((s) => s.draft);
  const busy = useStore((s) => s.sim.busy);
  const next = c?.budget.nextWeek;
  const rec = recRes.data;

  const total = useMemo(() => Object.values(draft?.amounts ?? {}).reduce((a, b) => a + b, 0), [draft]);
  if (!c) return null;
  if (!next) return <EmptyState title="Nothing left to allocate" body="All weeks are simulated. Reset to plan a new run." />;

  const confirmed = allocations?.week === next.week && allocations.confirmed.length > 0;
  const over = total - next.budget > 0.01;
  const state =
    draft?.origin === "MANUAL"
      ? { label: "Manual edits · not confirmed", cls: "text-gold border-gold/40" }
      : confirmed
        ? { label: "Confirmed", cls: "text-acid border-acid/40" }
        : { label: "Recommendation · not confirmed", cls: "text-ink-2 border-line-3" };

  return (
    <div id="allocation" className="section-anchor rounded-[4px] border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-ink">Allocation · week {pad2(next.week)}</h3>
            <span className={cn("label rounded-[2px] border px-1.5 py-[3px]", state.cls)}>{state.label}</span>
            <SourceTag status="CALCULATED" label="Engine" />
          </div>
          <p className="mt-2 text-[13px] text-ink-2">
            Week budget <strong className="font-semibold text-ink">{fmtEur(next.budget, 2)}</strong> · draft total{" "}
            <strong className={cn("font-semibold", over ? "text-red" : "text-ink")}>{fmtEur(total, 2)}</strong> ·{" "}
            {over ? <span className="text-red">{fmtEur(total - next.budget, 2)} over budget</span> : `${fmtEur(next.budget - total, 2)} unallocated`}
            {rec && ` · α ${rec.alpha.toFixed(2)}, median CPA ${fmtEur(rec.referenceCpa, 1)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {draft?.origin === "MANUAL" && (
            <Button variant="ghost" size="sm" onClick={actions.resetDraft} disabled={!!busy}>
              Back to recommendation
            </Button>
          )}
          {draft?.origin === "MANUAL" ? (
            <Button variant="primary" size="sm" disabled={over || !!busy} loading={busy === "confirm"} onClick={() => void actions.confirmDraft()}>
              Confirm draft
            </Button>
          ) : (
            <Button variant={confirmed ? "secondary" : "primary"} size="sm" disabled={!rec || !!busy} loading={busy === "confirm"} onClick={() => void actions.confirmRecommended()}>
              {confirmed ? "Re-confirm recommendation" : "Confirm recommendation"}
            </Button>
          )}
        </div>
      </div>

      {recRes.error && <ErrorState className="m-5" error={recRes.error} onRetry={() => void actions.refresh()} title="No recommendation" />}

      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-line">
              {["Market", "Rank", "Fixed CPA", "Recommended", "Share", "Your amount", "Δ vs recommended", "Last week"].map((h, i) => (
                <th key={h} scope="col" className={cn("label px-3 py-2.5 font-normal first:pl-5 sm:first:pl-6", i >= 2 && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {markets.map((m) => {
              const amount = draft?.amounts[m.code] ?? 0;
              const recAmount = m.recommendation?.amount ?? null;
              const delta = recAmount === null ? null : amount - recAmount;
              return (
                <tr key={m.code} className="border-b border-line last:border-b-0 hover:bg-surface-2">
                  <th scope="row" className="py-2 pl-5 pr-3 font-normal sm:pl-6">
                    <button type="button" onClick={() => actions.select(m.code)} className="flex items-center gap-2.5 text-left hover:text-acid">
                      <Flag code={m.code} className="w-6" />
                      <span className="font-semibold text-ink">{m.name}</span>
                    </button>
                  </th>
                  <td className="num px-3 py-2 text-right text-ink-2">#{m.rank}</td>
                  <td className="num px-3 py-2 text-right text-ink-2">{fmtEur(m.cpa)}</td>
                  <td className="num px-3 py-2 text-right text-ink">{recAmount === null ? "—" : fmtEur(recAmount, 2)}</td>
                  <td className="num px-3 py-2 text-right text-ink-3">{next.budget > 0 ? fmtPct(amount / next.budget) : "—"}</td>
                  <td className="px-3 py-1.5 text-right">
                    <label className="sr-only" htmlFor={`alloc-${m.code}`}>
                      {m.name} amount for week {next.week}
                    </label>
                    <input
                      id={`alloc-${m.code}`}
                      type="number"
                      min={0}
                      step={10}
                      inputMode="decimal"
                      value={Math.round(amount * 100) / 100}
                      onChange={(e) => actions.setDraftAmount(m.code, Number(e.target.value) || 0)}
                      className="num h-8 w-28 rounded-[3px] border border-line-2 bg-surface-2 px-2 text-right text-[13px] text-ink outline-none hover:border-line-3 focus:border-acid/70"
                    />
                  </td>
                  <td className={cn("num px-3 py-2 text-right", delta === null || Math.abs(delta) < 0.01 ? "text-ink-4" : delta > 0 ? "text-up" : "text-down")}>
                    {delta === null || Math.abs(delta) < 0.01 ? "±0" : fmtSigned(delta, (v) => fmtEur(v))}
                  </td>
                  <td className="num px-3 py-2 pr-5 text-right text-ink-3 sm:pr-6">{m.lastWeek ? fmtEur(m.lastWeek.spend) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-[12px] text-ink-3 sm:px-6">
        Recommendation = (score/100)^α × (median CPA ÷ CPA)^β, kept within each market&apos;s min/max share. Manual amounts outside those limits are
        allowed and flagged on confirmation. Nothing is spent until a week is simulated.
      </p>
    </div>
  );
}
