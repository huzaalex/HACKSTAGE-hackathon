"use client";

import { memo } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Market } from "@/lib/client/markets";
import { fmtEur, fmtInt, fmtPct, fmtScore, fmtSigned, pad2 } from "@/lib/client/format";
import { Flag } from "@/components/common/Flag";
import { MovementBadge } from "@/components/common/MovementBadge";

function Stat({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("flex min-w-0 flex-col justify-between", className)}>
      <span className="mr-stat-label label">{label}</span>
      <span className="num block truncate text-[13.5px] text-ink">{children}</span>
    </span>
  );
}

/** One line of the market chart: a big rank numeral, last week's position, movement, the score and the money. */
export const MarketRow = memo(function MarketRow({
  m,
  selected,
  week,
  onOpen,
}: {
  m: Market;
  selected: boolean;
  week: number;
  onOpen: (code: string) => void;
}) {
  const mv = m.movement;
  const scoreDelta = mv.prevScore !== null ? m.score - mv.prevScore : null;
  const suggested = m.confirmed ?? m.recommendation;
  return (
    <li data-flip={m.code} className="relative">
      <button
        type="button"
        onClick={() => onOpen(m.code)}
        aria-haspopup="dialog"
        aria-expanded={selected}
        aria-label={`${m.name}, rank ${m.rank}. Open market file`}
        className={cn(
          "mr-grid group relative w-full overflow-hidden border-b border-line px-3 py-4 text-left transition-colors duration-200 sm:px-4 xl:py-3.5",
          selected ? "bg-surface-3" : "hover:bg-surface-2",
        )}
      >
        {/* flash once per simulated week when the market moved */}
        {mv.basis !== "initial" && mv.kind !== "same" && (
          <span key={`${week}-${mv.basis}`} aria-hidden className={cn("pointer-events-none absolute inset-0", mv.kind === "up" ? "mr-flash-up" : "mr-flash-down")} />
        )}
        <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px] transition-colors", selected ? "bg-acid" : "bg-transparent group-hover:bg-line-3")} />

        <span className="mr-rank relative flex flex-col items-start">
          <span className={cn("display text-[40px] leading-[0.85] sm:text-[46px]", m.rank === 1 ? "text-acid" : "text-ink")}>{pad2(m.rank)}</span>
          <span className="label mt-1.5 text-[9.5px]">{mv.from !== null ? `LW ${pad2(mv.from)}` : "LW —"}</span>
        </span>

        <span className="mr-move relative flex flex-col items-start gap-1">
          <MovementBadge movement={mv} />
          {mv.from !== null && mv.kind !== "same" && (
            <span className="num whitespace-nowrap text-[11px] text-ink-3">
              #{mv.from} → #{mv.to}
            </span>
          )}
        </span>

        <span className="mr-market relative flex items-center gap-3">
          <Flag code={m.code} title={`${m.name} flag`} className="w-8" />
          <span className="min-w-0">
            <span className="block truncate text-[16px] font-semibold leading-tight text-ink sm:text-[17px]">{m.name}</span>
            <span className="label mt-1 block truncate">
              {m.code} · CPA {fmtEur(m.cpa)}
              {mv.basis === "config" && <span className="text-gold"> · re-ranked by config</span>}
            </span>
          </span>
        </span>

        <span className="mr-score relative block min-w-0 text-right xl:text-left">
          <span className="flex items-baseline justify-end gap-2 xl:justify-start">
            <span className="num text-[20px] font-semibold leading-none text-ink">{fmtScore(m.score)}</span>
            {scoreDelta !== null && Math.abs(scoreDelta) >= 0.05 && (
              <span className={cn("num text-[11.5px] font-semibold", scoreDelta > 0 ? "text-up" : "text-down")}>{fmtSigned(scoreDelta, (v) => fmtScore(v))}</span>
            )}
          </span>
          <span className="mt-2 hidden h-[3px] w-full rounded-full bg-surface-4 sm:block" aria-hidden>
            <span className="block h-full rounded-full bg-ink/80 transition-[width] duration-700 ease-[cubic-bezier(.23,1,.32,1)]" style={{ width: `${Math.max(2, Math.min(100, m.score))}%` }} />
          </span>
          {mv.prevScore !== null && <span className="label mt-1.5 block text-[9.5px]">was {fmtScore(mv.prevScore)}</span>}
        </span>

        <span className="mr-stats relative">
          <Stat label="Strategic">{fmtScore(m.strategicScore)}</Stat>
          <Stat label="Performance">{week === 0 ? <span className="text-ink-4" title="No simulated weeks yet: neutral 50 for every market">—</span> : fmtScore(m.performanceScore)}</Stat>
          <Stat label="Fixed CPA">{fmtEur(m.cpa)}</Stat>
          <Stat label={m.confirmed ? "Confirmed / wk" : "Suggested / wk"}>
            {suggested ? (
              <>
                {fmtEur(suggested.amount)} <span className="text-[11px] text-ink-3">{fmtPct(suggested.pct, 0)}</span>
              </>
            ) : (
              "—"
            )}
          </Stat>
          <Stat label="Est. acq. to date">{m.cum ? fmtInt(m.cum.acquisitions) : "—"}</Stat>
          <Stat label="Est. tourists to date">{m.cum ? fmtInt(m.cum.tourists) : "—"}</Stat>
        </span>

        <span className="mr-chev relative text-ink-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink">
          <ChevronRight className="h-5 w-5" aria-hidden />
        </span>
      </button>
    </li>
  );
});
