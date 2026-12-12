"use client";

import { useState } from "react";
import { ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import { fmtDate, fmtEur, fmtRange, pad2 } from "@/lib/client/format";
import { Button } from "@/components/common/Button";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Toggle } from "@/components/common/Field";
import { SourceTag } from "@/components/common/SourceTag";

type Pending = null | "needs-allocation" | "unconfirmed-edits" | "reset";

/** Week counter and the run controls. The backend simulates; this only sequences calls and reports outcomes. */
export function ControlDeck() {
  const c = useStore((s) => s.campaign.data);
  const sim = useStore((s) => s.sim);
  const allocations = useStore((s) => s.allocations.data);
  const draft = useStore((s) => s.draft);
  const rec = useStore((s) => s.recommendation.data);
  const [pending, setPending] = useState<Pending>(null);

  if (!c) return <div className="skeleton h-[420px] rounded-[4px]" />;
  const cal = c.calendar;
  const next = c.budget.nextWeek;
  const complete = !next;
  const confirmedNext = !!next && allocations?.week === next.week && allocations.confirmed.length > 0;
  const origin = confirmedNext ? allocations!.confirmed[0].origin : null;
  const canCarry = cal.currentWeek > 0;
  const editsPending = draft?.origin === "MANUAL";
  const busy = !!sim.busy;

  const status = complete
    ? { dot: "bg-ink-3", text: "Campaign complete: every week has been simulated." }
    : confirmedNext
      ? { dot: "bg-acid", text: `Week ${pad2(next.week)} allocation confirmed (${origin === "MANUAL" ? "manual" : origin === "ENGINE" ? "engine recommendation" : "carried forward"}).` }
      : sim.autoConfirm
        ? { dot: "bg-gold", text: `Week ${pad2(next.week)}: the engine recommendation will be confirmed automatically before simulating.` }
        : canCarry
          ? { dot: "bg-gold", text: `Week ${pad2(next.week)} not confirmed: week ${pad2(cal.currentWeek)} shares carry forward.` }
          : { dot: "bg-red", text: "Week 01 needs a confirmed allocation before the first simulation." };

  const advance = () => {
    if (busy || complete) return;
    if (editsPending) return setPending("unconfirmed-edits");
    if (!confirmedNext && !canCarry && !sim.autoConfirm) return setPending("needs-allocation");
    void actions.advance();
  };
  const play = () => {
    if (!confirmedNext && !canCarry && !sim.autoConfirm) return setPending("needs-allocation");
    void actions.play();
  };
  const progress = cal.totalWeeks ? cal.currentWeek / cal.totalWeeks : 0;

  return (
    <div className="flex h-full flex-col rounded-[4px] border border-line bg-surface">
      <div className="border-b border-line p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="label">Simulation week</p>
            <p className="mt-2 flex items-baseline gap-3" aria-live="polite">
              <span className="display text-[92px] leading-[0.8] text-ink sm:text-[112px]">{pad2(cal.currentWeek)}</span>
              <span className="display text-[34px] leading-none text-ink-4">/ {pad2(cal.totalWeeks)}</span>
            </p>
          </div>
          <SourceTag status="SIMULATED" className="mt-1" />
        </div>
        <div className="mt-5 flex gap-[2px]" aria-hidden>
          {cal.weeks.map((w) => (
            <span
              key={w.week}
              className={cn(
                "h-2 flex-1 rounded-[1px] transition-colors duration-500",
                w.week <= cal.currentWeek ? "bg-acid" : next && w.week === next.week ? "bg-ink-3" : "bg-surface-4",
              )}
              style={w.days < 7 ? { flexGrow: w.days / 7 } : undefined}
            />
          ))}
        </div>
        <p className="mt-2 text-[12px] text-ink-3">
          {Math.round(progress * 100)}% of the calendar · {c.budget.remainingWeeks} weeks remaining · ends {fmtDate(cal.endDate)}
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
        {next && (
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="label">Next up</dt>
              <dd className="mt-1 text-[15px] font-semibold text-ink">
                Week {pad2(next.week)} · {fmtRange(next.startDate, next.endDate)}
              </dd>
              {next.days < 7 && <dd className="text-[12px] text-gold">Partial week: {next.days} days</dd>}
            </div>
            <div>
              <dt className="label">Budget this week</dt>
              <dd className="mt-1 text-[15px] font-semibold text-ink">{fmtEur(next.budget, 2)}</dd>
              <dd className="text-[12px] text-ink-3">Remaining budget ÷ remaining days</dd>
            </div>
          </dl>
        )}

        <p className="flex items-start gap-2.5 text-[13px] leading-snug text-ink-2">
          <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", status.dot)} />
          {status.text}
        </p>

        <Button
          variant="primary"
          size="xl"
          className="w-full"
          disabled={complete || (busy && sim.busy !== "advance")}
          loading={sim.busy === "advance"}
          onClick={advance}
        >
          {sim.busy === "advance" ? `Simulating week ${next ? pad2(next.week) : ""}…` : complete ? "Campaign complete" : "Advance to next week"}
          {sim.busy !== "advance" && !complete && <ArrowRight className="h-5 w-5" aria-hidden />}
        </Button>

        <div className="grid grid-cols-3 gap-2">
          {sim.playing ? (
            <Button variant="secondary" onClick={actions.pause}>
              <Pause className="h-4 w-4" aria-hidden /> Pause
            </Button>
          ) : (
            <Button variant="secondary" onClick={play} disabled={complete || busy}>
              <Play className="h-4 w-4" aria-hidden /> Play
            </Button>
          )}
          <Button variant="secondary" disabled={busy || sim.playing || cal.currentWeek === 0} onClick={() => actions.showSummary(cal.currentWeek)}>
            Latest
          </Button>
          <Button variant="danger" onClick={() => setPending("reset")} disabled={busy}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Reset
          </Button>
        </div>

        <Toggle
          checked={sim.autoConfirm}
          onChange={actions.setAutoConfirm}
          label="Auto-confirm the engine recommendation each week"
          description="Off: the last confirmed split carries forward. On: each step confirms that week's recommendation first (useful with Play)."
        />

        {sim.lastError && (
          <p role="alert" className="rounded-[3px] border border-red/40 bg-red/[0.06] px-3 py-2 text-[12.5px] text-ink-2">
            <strong className="font-semibold text-red">Not simulated.</strong> {sim.lastError.message} <span className="label">({sim.lastError.code})</span>
          </p>
        )}
      </div>

      <ConfirmDialog
        open={pending === "needs-allocation"}
        title="Confirm week 01 first"
        confirmLabel="Confirm recommendation & advance"
        busy={sim.busy === "confirm" || sim.busy === "advance"}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          const ok = await actions.confirmRecommended();
          setPending(null);
          if (ok) void actions.advance();
        }}
        extra={
          <a href="#allocation" onClick={() => setPending(null)} className="mr-auto text-[12.5px] text-ink-2 underline decoration-line-3 underline-offset-4 hover:text-ink">
            Review allocation
          </a>
        }
      >
        The first week needs a confirmed split of {next ? fmtEur(next.budget, 2) : "the budget"} across the markets. You can confirm the engine
        recommendation{rec ? ` (expected ${Math.round(rec.totals.acquisitions)} acquisitions)` : ""} now, or review and edit it first.
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === "unconfirmed-edits"}
        title="Unconfirmed edits"
        confirmLabel="Confirm edits & advance"
        busy={sim.busy === "confirm" || sim.busy === "advance"}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          const ok = await actions.confirmDraft();
          setPending(null);
          if (ok) void actions.advance();
        }}
        extra={
          <Button
            variant="ghost"
            className="mr-auto"
            onClick={() => {
              setPending(null);
              void actions.advance();
            }}
          >
            Advance without them
          </Button>
        }
      >
        You edited the week {next ? pad2(next.week) : ""} allocation but did not confirm it. The simulation only uses confirmed amounts
        {confirmedNext ? " (the split confirmed earlier)" : canCarry ? " (otherwise last week's shares carry forward)" : ""}.
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === "reset"}
        tone="danger"
        title="Reset the simulation?"
        confirmLabel="Reset to week 00"
        busy={sim.busy === "reset"}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          await actions.reset();
          setPending(null);
        }}
      >
        This archives the current run ({cal.currentWeek} simulated week{cal.currentWeek === 1 ? "" : "s"}) and starts a new one at week 00 with the same
        seed. Configuration, market data and generated content are kept; the archived run stays in the database.
      </ConfirmDialog>
    </div>
  );
}
