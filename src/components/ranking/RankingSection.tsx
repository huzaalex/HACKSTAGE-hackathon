"use client";

import { useCallback, useMemo } from "react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import { useMarkets } from "@/lib/client/hooks";
import { fmtPct, pad2 } from "@/lib/client/format";
import { Section } from "@/components/common/Section";
import { SourceTag } from "@/components/common/SourceTag";
import { ErrorState, Notice, Skeleton } from "@/components/common/States";
import { MarketRow } from "./MarketRow";
import { useFlip } from "./useFlip";

const HEAD = ["Rank", "Move", "Market", "Score", "Strategic", "Performance", "Fixed CPA", "Budget / wk", "Est. acq. to date", "Est. tourists to date", ""];

export function RankingSection() {
  const markets = useMarkets();
  const ranking = useStore((s) => s.ranking);
  const week = useStore((s) => s.campaign.data?.calendar.currentWeek ?? 0);
  const selected = useStore((s) => s.selected);
  const confirmedWeek = useStore((s) => (s.allocations.data?.confirmed.length ? s.allocations.data.week : null));
  const order = useMemo(() => markets.map((m) => m.code).join(","), [markets]);
  const listRef = useFlip<HTMLOListElement>(order);
  const open = useCallback((code: string) => actions.select(code), []);

  const r = ranking.data;
  const reranked = markets.some((m) => m.movement.basis === "config");
  const moved = markets.filter((m) => m.movement.basis === "week" && m.movement.delta !== 0).length;

  return (
    <Section
      id="ranking"
      index="02"
      kicker="Market ranking"
      title="The market chart"
      lede={
        <>
          Every market ranked on one score: strategic fit (potential, accessibility, line-up fit) blended with simulated performance. The blend
          moves from strategy toward results as the campaign runs. Open a market for its full intelligence file.
        </>
      }
      actions={
        r && (
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <div className="flex items-center gap-2">
              <SourceTag status="CALCULATED" />
              <span className="label">
                {week === 0 ? "Initial ranking · week 00" : `Week ${pad2(week)} vs week ${pad2(week - 1)}`}
              </span>
            </div>
            <BlendMeter strategic={r.strategicWeight} />
          </div>
        )
      }
    >
      {ranking.error && !r && <ErrorState error={ranking.error} onRetry={() => void actions.refresh()} title="The ranking could not be loaded" />}
      {!r && !ranking.error && (
        <div className="flex flex-col gap-1">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-[76px]" />
          ))}
        </div>
      )}
      {r && (
        <>
          {reranked && (
            <Notice tone="warn" className="mb-4">
              <span>
                Weights or market scores changed since the last stored week. Movement now shows the effect of that change; it becomes
                week-over-week again after the next simulated week.
              </span>
            </Notice>
          )}
          <div className="overflow-hidden rounded-[4px] border border-line bg-surface">
            <div className="mr-head mr-grid border-b border-line-2 bg-surface-2 px-4 py-2.5" aria-hidden>
              {HEAD.map((h, i) => (
                <span key={i} className={cn("label", i === 7 && confirmedWeek && "text-acid")}>
                  {i === 7 && confirmedWeek ? `Confirmed / wk` : h}
                </span>
              ))}
            </div>
            <ol ref={listRef} className="relative" aria-label="Markets by rank">
              {markets.map((m) => (
                <MarketRow key={m.code} m={m} week={week} selected={selected === m.code} onOpen={open} />
              ))}
            </ol>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-ink-3">
            <p>
              {week === 0
                ? "Week 00: ranked on strategic fit only (performance is neutral until spend happens)."
                : moved
                  ? `${moved} market${moved === 1 ? "" : "s"} changed position in week ${pad2(week)}.`
                  : `No position changes in week ${pad2(week)}.`}{" "}
              Ties share a rank. LW = last week&apos;s position.
            </p>
            <p className="flex items-center gap-3">
              <span className="text-up">▲ climbed</span>
              <span className="text-down">▼ fell</span>
              <span>— unchanged</span>
            </p>
          </div>
        </>
      )}
    </Section>
  );
}

function BlendMeter({ strategic }: { strategic: number }) {
  return (
    <div className="w-[260px]" aria-label={`Score blend: ${fmtPct(strategic, 0)} strategic, ${fmtPct(1 - strategic, 0)} performance`}>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-4" aria-hidden>
        <span className="h-full bg-ink transition-[width] duration-700" style={{ width: `${strategic * 100}%` }} />
        <span className="h-full flex-1 bg-acid" />
      </div>
      <div className="mt-1.5 flex justify-between">
        <span className="label text-ink-2">Strategic {fmtPct(strategic, 0)}</span>
        <span className="label text-acid">Performance {fmtPct(1 - strategic, 0)}</span>
      </div>
    </div>
  );
}
