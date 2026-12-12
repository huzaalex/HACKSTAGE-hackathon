"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import { api, toApiError, type ApiError } from "@/lib/client/api";
import type { StoredRanking } from "@/lib/client/types";
import { buildWeekSummary, type Mover } from "@/lib/client/summary";
import { fmtEur, fmtInt, fmtPct, fmtScore, fmtSigned, pad2 } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { Flag } from "@/components/common/Flag";
import { ErrorState, Skeleton } from "@/components/common/States";

/** "Week NN completed": what changed, for the latest week or any earlier one. */
export function WeekSummary() {
  const c = useStore((s) => s.campaign.data);
  const perf = useStore((s) => s.performance.data);
  const snapshot = useStore((s) => s.snapshot.data);
  const selected = useStore((s) => s.summaryWeek);
  const last = useStore((s) => s.sim.last);
  const current = c?.calendar.currentWeek ?? 0;
  const week = selected && selected <= current ? selected : current;

  // earlier weeks: fetch that week's stored ranking
  const [past, setPast] = useState<{ week: number; data: StoredRanking | null; error: ApiError | null } | null>(null);
  useEffect(() => {
    if (!week || week === current) return;
    let alive = true;
    setPast({ week, data: null, error: null });
    api
      .rankingAt(week)
      .then((data) => alive && setPast({ week, data, error: null }))
      .catch((e) => alive && setPast({ week, data: null, error: toApiError(e) }));
    return () => {
      alive = false;
    };
  }, [week, current]);

  const rows = week === current ? (snapshot?.week === week ? snapshot.rows : null) : past?.week === week ? past.data?.rows ?? null : null;
  const summary = useMemo(() => (rows && perf ? buildWeekSummary(week, rows, perf.rows, perf.weekly) : null), [rows, perf, week]);
  const warnings = last && last.week === week ? last.warnings : [];

  if (!c) return <Skeleton className="h-[420px] rounded-[4px]" />;
  if (current === 0)
    return (
      <div className="flex h-full flex-col justify-center rounded-[4px] border border-dashed border-line-2 p-6 sm:p-8">
        <p className="display text-[44px] leading-[0.9] text-ink-3">No week simulated yet</p>
        <p className="mt-4 max-w-[52ch] text-[14px] leading-relaxed text-ink-3">
          Confirm the week 01 allocation and advance. Each completed week shows who climbed and fell, the top revenue market, the biggest acquisition
          gain and the markets that delivered below their CPA expectation.
        </p>
      </div>
    );

  const t = summary?.totals;
  const p = summary?.prevTotals;
  const acqChange = t && p && p.acquisitions > 0 ? t.acquisitions / p.acquisitions - 1 : null;

  return (
    <div className="flex h-full flex-col rounded-[4px] border border-line bg-surface" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5 sm:p-6">
        <div>
          <div className="flex items-center gap-2">
            <SourceTag status="SIMULATED" />
            {week !== current && <span className="label text-gold">History</span>}
          </div>
          <h3 className="display mt-3 text-[clamp(38px,4vw,56px)] leading-[0.9]">
            Week {pad2(week)} <span className="text-acid">completed</span>
          </h3>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Browse weeks">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-line-2 text-ink-2 hover:text-ink disabled:opacity-30"
            disabled={week <= 1}
            onClick={() => actions.showSummary(week - 1)}
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <label className="sr-only" htmlFor="summary-week">
            Week
          </label>
          <select
            id="summary-week"
            value={week}
            onChange={(e) => actions.showSummary(Number(e.target.value))}
            className="h-9 rounded-[3px] border border-line-2 bg-surface-2 px-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink outline-none"
          >
            {Array.from({ length: current }, (_, i) => current - i).map((w) => (
              <option key={w} value={w}>
                Week {pad2(w)}
                {w === current ? " (latest)" : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-line-2 text-ink-2 hover:text-ink disabled:opacity-30"
            disabled={week >= current}
            onClick={() => actions.showSummary(week + 1)}
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {past?.error && week !== current && <ErrorState className="m-5" error={past.error} title={`Week ${week} could not be loaded`} />}
      {!summary && !past?.error && (
        <div className="flex flex-col gap-2 p-6">
          <Skeleton className="h-16" />
          <Skeleton className="h-40" />
        </div>
      )}

      {summary && (
        <div className="flex flex-1 flex-col gap-6 p-5 sm:p-6">
          {t && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <div>
                <dt className="label">Spend</dt>
                <dd className="mt-1 text-[20px] font-semibold text-ink">{fmtEur(t.spend)}</dd>
              </div>
              <div>
                <dt className="label">Acquisitions</dt>
                <dd className="mt-1 text-[20px] font-semibold text-ink">{fmtInt(t.acquisitions)}</dd>
                {acqChange !== null && (
                  <dd className={cn("num text-[12px] font-semibold", acqChange >= 0 ? "text-up" : "text-down")}>
                    {fmtSigned(acqChange, (v) => fmtPct(v))} vs W{pad2(week - 1)}
                  </dd>
                )}
              </div>
              <div>
                <dt className="label">Tourists</dt>
                <dd className="mt-1 text-[20px] font-semibold text-ink">{fmtInt(t.tourists)}</dd>
                <dd className="text-[12px] text-ink-3">{fmtInt(t.cumTourists)} cumulative</dd>
              </div>
              <div>
                <dt className="label">Revenue</dt>
                <dd className="mt-1 text-[20px] font-semibold text-ink">{fmtEur(t.revenue)}</dd>
                <dd className="text-[12px] text-ink-3">{c ? fmtPct(t.cumTourists / c.target.tourists, 2) : "—"} of tourist target</dd>
              </div>
            </dl>
          )}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <MoverList title="Climbed" movers={summary.climbers} tone="up" empty="Nobody climbed." />
            <MoverList title="Fell" movers={summary.fallers} tone="down" empty="Nobody fell." />
          </div>

          <div className="grid gap-px overflow-hidden rounded-[3px] border border-line bg-line sm:grid-cols-3">
            <Highlight
              label="Highest revenue"
              code={summary.topRevenue?.code}
              name={summary.topRevenue?.name}
              value={summary.topRevenue ? fmtEur(summary.topRevenue.revenue) : "—"}
              sub={summary.topRevenue ? `${fmtInt(summary.topRevenue.tourists)} tourists` : undefined}
            />
            <Highlight
              label="Biggest acquisition gain"
              code={summary.acquisitionGain?.code}
              name={summary.acquisitionGain?.name}
              value={summary.acquisitionGain ? fmtSigned(summary.acquisitionGain.delta, fmtInt) : "—"}
              sub={summary.acquisitionGain ? `${fmtInt(summary.acquisitionGain.previous)} → ${fmtInt(summary.acquisitionGain.acquisitions)}` : "No market improved"}
            />
            <Highlight
              label="Below CPA expectation"
              code={summary.underperformers[0]?.code}
              name={summary.underperformers[0]?.name}
              value={summary.underperformers[0] ? `${fmtPct(summary.underperformers[0].factor, 0)}` : "—"}
              sub={
                summary.underperformers.length
                  ? summary.underperformers.map((u) => `${u.code} ${fmtPct(u.factor, 0)}`).join(" · ") + " of CPA-expected"
                  : "Every market met its CPA expectation"
              }
              tone={summary.underperformers.length ? "down" : undefined}
            />
          </div>

          {summary.noMovement && <p className="text-[13px] text-ink-3">No ranking changes this week.</p>}
          {warnings.map((w) => (
            <p key={w} className="rounded-[3px] border border-gold/35 bg-gold/[0.06] px-3 py-2 text-[12.5px] text-ink-2">
              {w}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function MoverList({ title, movers, tone, empty }: { title: string; movers: Mover[]; tone: "up" | "down"; empty: string }) {
  const Icon = tone === "up" ? ArrowUp : ArrowDown;
  return (
    <div>
      <p className={cn("label flex items-center gap-1.5", tone === "up" ? "text-up" : "text-down")}>
        <Icon className="h-3 w-3" strokeWidth={3} aria-hidden /> {title}
      </p>
      {movers.length ? (
        <ul className="mt-2.5 flex flex-col gap-2">
          {movers.slice(0, 4).map((m) => (
            <li key={m.code}>
              <button type="button" onClick={() => actions.select(m.code)} className="flex w-full items-center gap-2.5 text-left hover:text-acid">
                <Flag code={m.code} className="w-6" />
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{m.name}</span>
                <span className="num text-[12.5px] text-ink-2">
                  #{m.from} → #{m.to}
                </span>
                <span className={cn("num w-9 text-right text-[12.5px] font-bold", tone === "up" ? "text-up" : "text-down")}>{fmtSigned(m.delta)}</span>
              </button>
              {m.prevScore !== null && (
                <p className="num pl-[34px] text-[11.5px] text-ink-3">
                  score {fmtScore(m.prevScore)} → {fmtScore(m.score)}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2.5 text-[13px] text-ink-3">{empty}</p>
      )}
    </div>
  );
}

function Highlight({ label, code, name, value, sub, tone }: { label: string; code?: string; name?: string; value: string; sub?: string; tone?: "down" }) {
  return (
    <div className="bg-surface-2 p-4">
      <p className="label">{label}</p>
      {code && name ? (
        <button type="button" onClick={() => actions.select(code)} className="mt-2 flex items-center gap-2 text-left hover:text-acid">
          <Flag code={code} className="w-6" />
          <span className="text-[14px] font-semibold text-ink">{name}</span>
        </button>
      ) : (
        <p className="mt-2 text-[14px] text-ink-3">—</p>
      )}
      <p className={cn("num mt-2 text-[20px] font-semibold", tone === "down" ? "text-down" : "text-ink")}>{value}</p>
      {sub && <p className="mt-0.5 text-[11.5px] leading-snug text-ink-3">{sub}</p>}
    </div>
  );
}
