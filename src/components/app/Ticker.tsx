"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/client/store";
import { useMarkets } from "@/lib/client/hooks";
import { fmtDate, fmtEurCompact, fmtInt, pad2 } from "@/lib/client/format";

/** Marquee band at the seam between the hero and the app. Content comes from the live campaign state. */
export function Ticker() {
  const c = useStore((s) => s.campaign.data);
  const markets = useMarkets();
  const items = useMemo(() => {
    if (!c) return [];
    const base = [
      `Road to ${fmtInt(c.target.tourists)}`,
      `${markets.length || "—"} markets`,
      `${fmtEurCompact(c.budget.totalBudget)} budget`,
      `Week ${pad2(c.calendar.currentWeek)} of ${pad2(c.calendar.totalWeeks)}`,
      `Deadline ${fmtDate(c.target.deadline)}`,
    ];
    const movers = markets
      .filter((m) => m.movement.basis !== "initial" && m.movement.delta !== 0)
      .sort((a, b) => Math.abs(b.movement.delta) - Math.abs(a.movement.delta))
      .slice(0, 4)
      .map((m) => `${m.name} ${m.movement.delta > 0 ? "▲" : "▼"}${Math.abs(m.movement.delta)} → #${m.rank}`);
    const leader = markets[0] ? [`#1 ${markets[0].name}`] : [];
    return [...base, ...leader, ...movers];
  }, [c, markets]);

  if (!items.length) return <div className="h-11 border-y border-line bg-night" aria-hidden />;
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {items.map((t, i) => (
        <li key={i} className="flex items-center whitespace-nowrap">
          <span className="display px-6 text-[17px] tracking-[0.04em] text-ink">{t}</span>
          <span aria-hidden className="text-acid">✦</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="relative flex h-11 items-center overflow-hidden border-y border-line bg-night" role="marquee" aria-label="Campaign ticker">
      <div className="animate-marquee flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
