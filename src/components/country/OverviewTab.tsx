"use client";

import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { actions, useStore } from "@/lib/client/store";
import type { Intel } from "@/lib/client/types";
import type { Market } from "@/lib/client/markets";
import { fmtDateTime, fmtEur, fmtInt, fmtPct, fmtScore, pad2 } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { Button } from "@/components/common/Button";
import { Block, Meter, RankSparkline, Stat } from "./parts";

const CAUSE: Record<string, string> = {
  PERFORMANCE: "driven by its simulated results",
  WEIGHTS: "driven only by the scheduled shift from strategy to performance",
  MIXED: "a mix of simulated results and the scheduled weight shift",
  NONE: "it held its position",
};

const FACTORS = [
  { key: "potential", label: "Market potential" },
  { key: "accessibility", label: "Accessibility" },
  { key: "lineupFit", label: "Line-up fit" },
] as const;

export function OverviewTab({ intel, market }: { intel: Intel; market: Market }) {
  const history = useStore((s) => s.history.data);
  const total = useStore((s) => s.ranking.data?.rows.length ?? 0);
  const generated = useStore((s) => s.strategy[market.code]);
  const llm = useStore((s) => s.sources.data?.integrations.llm);
  const week = useStore((s) => s.campaign.data?.calendar.currentWeek ?? 0);
  const nextWeek = useStore((s) => s.campaign.data?.budget.nextWeek?.week ?? null);

  const ai = generated?.data?.ai ?? intel.latestStrategy?.ai ?? null;
  const aiAt = generated?.data?.createdAt ?? intel.latestStrategy?.createdAt ?? null;
  const comp = market.live.components;
  const sb = market.live.strategicBreakdown;
  const country = intel.country;
  const last = intel.performance.rows.at(-1) ?? null;
  const confirmed = intel.nextAllocation.confirmed;
  const recommended = intel.nextAllocation.recommended;

  const ranks = useMemo(
    () =>
      (history?.ranks ?? [])
        .map((r) => ({ x: r.week, rank: r[market.code] as number }))
        .filter((p) => typeof p.rank === "number"),
    [history, market.code],
  );

  const factorValues = FACTORS.map((f) => ({ ...f, value: country[f.key], weight: sb.weights[f.key], contribution: sb.contributions[f.key] }));
  const strongest = [...factorValues].sort((a, b) => b.value - a.value)[0];
  const weakest = [...factorValues].sort((a, b) => a.value - b.value)[0];
  const mv = market.movement;

  return (
    <div className="flex flex-col gap-8">
      <Block
        title="Why it ranks here"
        tag={ai?.opportunityOverview ? <SourceTag status="AI_ESTIMATED" /> : <SourceTag status="CALCULATED" />}
        aside={aiAt && ai?.opportunityOverview ? <span className="label">{fmtDateTime(aiAt)}</span> : null}
      >
        {ai?.opportunityOverview ? (
          <div className="flex flex-col gap-3">
            <p className="text-[15.5px] leading-relaxed text-ink">{ai.opportunityOverview}</p>
            <p className="text-[12px] text-ink-3">
              From the latest AI strategy ({ai.model}). It rests on calculated scores and, for artists and creators, simulated demo data.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-[15px] leading-relaxed text-ink">
              {market.name} is <strong className="font-semibold">#{market.rank} of {total}</strong> with a score of{" "}
              <strong className="font-semibold">{fmtScore(market.score)}</strong>: {fmtPct(comp.strategic.weight, 0)} strategic fit (
              {fmtScore(comp.strategic.normalized)} after scaling, {fmtScore(comp.strategic.contribution)} pts) and {fmtPct(comp.performance.weight, 0)}{" "}
              simulated performance ({week === 0 ? "neutral until spend happens" : fmtScore(comp.performance.score)},{" "}
              {fmtScore(comp.performance.contribution)} pts). Strongest factor: {strongest.label.toLowerCase()} ({strongest.value}); weakest:{" "}
              {weakest.label.toLowerCase()} ({weakest.value}).
              {mv.basis === "week" &&
                ` In week ${pad2(mv.week)} it went #${mv.from} → #${mv.to}; ${CAUSE[mv.cause] ?? "see the movement split"}.`}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {llm?.configured ? (
                <Button
                  variant="outlineAcid"
                  size="sm"
                  loading={generated?.loading}
                  onClick={() => {
                    void actions.generateStrategy(market.code, "en");
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden /> Generate AI explanation
                </Button>
              ) : (
                <p className="text-[12px] text-ink-3">
                  AI explanation needs an LLM key on the server (<code className="font-mono">GEMINI_API_KEY</code> or{" "}
                  <code className="font-mono">ANTHROPIC_API_KEY</code>). This explanation is assembled from the ranking components.
                </p>
              )}
              {generated?.loading && <span className="text-[12px] text-ink-3">Writing the {market.name} strategy, usually under a minute…</span>}
              {generated?.error && <span className="text-[12px] text-red">{generated.error.message}</span>}
            </div>
          </div>
        )}
      </Block>

      <Block title="Position and money" tag={<SourceTag status="SIMULATED" label="Simulated results" />}>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line sm:grid-cols-4">
          <Stat label="Rank" value={`#${market.rank}`} sub={mv.from !== null ? `Last week #${mv.from}` : "Initial ranking"} />
          <Stat label="Initial strategic score" value={fmtScore(sb.score)} sub="Weighted factor score" tag={<SourceTag status={country.scoreStatus} />} />
          <Stat label="Fixed CPA" value={fmtEur(country.cpa)} sub="Reference, never changed by the simulation" tag={<SourceTag status={country.cpaStatus} />} />
          <Stat
            label={nextWeek ? `Week ${pad2(nextWeek)} allocation` : "Weekly allocation"}
            value={confirmed ? fmtEur(confirmed.amount) : recommended ? fmtEur(recommended.amount) : "—"}
            sub={confirmed ? `Confirmed · ${fmtPct(confirmed.pct)} of the week` : recommended ? "Suggested, not confirmed" : "No week left"}
          />
          <Stat label="Cumulative investment" value={fmtEur(last?.cumSpend ?? 0)} sub={last ? `Through week ${pad2(last.week)}` : "Nothing spent yet"} />
          <Stat label="Est. acquisitions" value={fmtInt(last?.cumAcquisitions ?? 0)} sub={comp.performance.realizedCpa ? `Realised CPA ${fmtEur(comp.performance.realizedCpa, 2)}` : "No spend yet"} />
          <Stat label="Est. tourists" value={fmtInt(last?.cumTourists ?? 0)} sub="Tourist-share assumption applied" />
          <Stat label="Est. revenue" value={fmtEur(last?.cumRevenue ?? 0)} sub="Revenue assumption applied" />
        </div>
      </Block>

      <Block title="Strategic inputs" tag={<SourceTag status={country.scoreStatus} />}>
        <ul className="flex flex-col gap-4">
          {factorValues.map((f) => (
            <li key={f.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5">
              <span className="text-[13.5px] text-ink">{f.label}</span>
              <span className="num text-[13px] text-ink-2">
                <strong className="font-semibold text-ink">{f.value}</strong> × {fmtPct(f.weight, 0)} = {fmtScore(f.contribution)}
              </span>
              <Meter value={f.value} className="col-span-2" />
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] text-ink-3">
          Initial values are AI estimates from the brief; edited values become user input (Settings → market data).
        </p>
      </Block>

      <Block title="Score composition" tag={<SourceTag status="CALCULATED" />}>
        <div className="flex h-3 overflow-hidden rounded-[2px] bg-surface-4" aria-hidden>
          <span className="h-full bg-ink" style={{ width: `${comp.strategic.contribution}%` }} />
          <span className="ml-[2px] h-full bg-acid" style={{ width: `${comp.performance.contribution}%` }} />
        </div>
        <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-[12.5px] text-ink-2">
          <span>
            <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-[1px] bg-ink" />
            Strategic {fmtScore(comp.strategic.contribution)} pts
          </span>
          <span>
            <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-[1px] bg-acid" />
            Performance {fmtScore(comp.performance.contribution)} pts
          </span>
          <span className="text-ink">= {fmtScore(market.score)} of 100</span>
        </div>
        {mv.basis === "week" && (comp.movement.fromWeights !== 0 || comp.movement.fromPerformance !== 0) && (
          <p className="mt-3 text-[12.5px] text-ink-3">
            Movement split this week: {comp.movement.fromPerformance >= 0 ? "+" : "−"}
            {Math.abs(comp.movement.fromPerformance)} from results, {comp.movement.fromWeights >= 0 ? "+" : "−"}
            {Math.abs(comp.movement.fromWeights)} from the weight schedule.
          </p>
        )}
      </Block>

      {ranks.length >= 2 && (
        <Block title="Rank by week" tag={<SourceTag status="CALCULATED" />}>
          <div className="flex items-center gap-5">
            <RankSparkline
              points={ranks}
              max={total}
              width={320}
              height={64}
              label={`Rank by week: ${ranks.map((p) => `week ${p.x} #${p.rank}`).join(", ")}`}
            />
            <p className="text-[12.5px] text-ink-3">
              Week {pad2(ranks[0].x)}: #{ranks[0].rank} → week {pad2(ranks.at(-1)!.x)}: #{ranks.at(-1)!.rank}
            </p>
          </div>
        </Block>
      )}
    </div>
  );
}
