"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import { useMarkets } from "@/lib/client/hooks";
import { Section } from "@/components/common/Section";
import { Button } from "@/components/common/Button";
import { Flag } from "@/components/common/Flag";
import { ErrorState } from "@/components/common/States";
import { BumpChart } from "./BumpChart";
import { WeeklyColumns, type WeekPoint } from "./WeeklyColumns";
import { PaceChart } from "./PaceChart";
import { MarketBars, type MarketTotals } from "./MarketBars";
import { ShareComparison, type ShareRow } from "./ShareComparison";
import { CpaDumbbell } from "./CpaDumbbell";
import { StrategyScatter } from "./StrategyScatter";
import { Movers, type MoverRow } from "./Movers";

const WINDOW = 4;

export function AnalyticsSection() {
  const markets = useMarkets();
  const perf = useStore((s) => s.performance);
  const history = useStore((s) => s.history);
  const rec = useStore((s) => s.recommendation.data);
  const c = useStore((s) => s.campaign.data);
  const [focus, setFocus] = useState<string | null>(null);
  const dim = perf.loading || history.loading;
  const names = useMemo(() => Object.fromEntries(markets.map((m) => [m.code, m.name])), [markets]);
  const toggleFocus = (code: string) => setFocus((f) => (f === code ? null : code));

  const weekly = useMemo<WeekPoint[]>(() => {
    const p = perf.data;
    if (!p) return [];
    if (!focus) return p.weekly.map((w) => ({ week: w.week, acquisitions: w.acquisitions, spend: w.spend, tourists: w.tourists }));
    return p.rows.filter((r) => r.country.code === focus).map((r) => ({ week: r.week, acquisitions: r.acquisitions, spend: r.spend, tourists: r.tourists }));
  }, [perf.data, focus]);

  const totals = useMemo<MarketTotals[]>(
    () => markets.map((m) => ({ code: m.code, name: m.name, spend: m.cum?.spend ?? 0, acquisitions: m.cum?.acquisitions ?? 0, tourists: m.cum?.tourists ?? 0, revenue: m.cum?.revenue ?? 0 })),
    [markets],
  );

  const { shares, planned } = useMemo(() => {
    const spend = totals.reduce((s, t) => s + t.spend, 0);
    const tourists = totals.reduce((s, t) => s + t.tourists, 0);
    if (spend > 0 && tourists > 0)
      return { planned: false, shares: totals.map<ShareRow>((t) => ({ code: t.code, name: t.name, spendShare: t.spend / spend, touristShare: t.tourists / tourists })) };
    if (rec && rec.totals.tourists > 0)
      return {
        planned: true,
        shares: rec.rows.map<ShareRow>((r) => ({ code: r.country.code, name: r.country.name, spendShare: r.pct, touristShare: r.expectedTourists / rec.totals.tourists })),
      };
    return { planned: false, shares: [] };
  }, [totals, rec]);

  const cpa = useMemo(() => markets.map((m) => ({ code: m.code, name: m.name, reference: m.cpa, realized: m.live.components.performance.realizedCpa })), [markets]);
  const scatter = useMemo(
    () => markets.map((m) => ({ code: m.code, name: m.name, strategic: m.live.components.strategic.normalized, performance: m.performanceScore, rank: m.rank })),
    [markets],
  );

  const movers = useMemo(() => {
    const ranks = history.data?.ranks ?? [];
    const last = ranks.at(-1);
    if (!last || ranks.length < 2) return { rising: [], falling: [], window: null };
    const base = ranks[Math.max(0, ranks.length - 1 - WINDOW)];
    const rows: MoverRow[] = markets
      .filter((m) => typeof base[m.code] === "number" && typeof last[m.code] === "number")
      .map((m) => ({ code: m.code, name: m.name, from: base[m.code] as number, to: last[m.code] as number, delta: (base[m.code] as number) - (last[m.code] as number) }));
    return {
      rising: rows.filter((r) => r.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 4),
      falling: rows.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 4),
      window: { from: base.week, to: last.week },
    };
  }, [history.data, markets]);
  const top = useMemo(() => [...totals].filter((t) => t.tourists > 0).sort((a, b) => b.tourists - a.tourists).slice(0, 4), [totals]);
  const focusName = focus ? names[focus] : null;

  return (
    <Section
      id="analytics"
      index="04"
      kicker="Analytics"
      title="What the weeks are telling us"
      lede="Each chart answers one question about the run. Focus a market to follow it through every chart; open its file for the detail."
    >
      {/* one filter row scoping everything below */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="label mr-1">Focus market</span>
        <div className="flex flex-wrap gap-1.5">
          {markets.map((m) => (
            <button
              key={m.code}
              type="button"
              aria-pressed={focus === m.code}
              onClick={() => toggleFocus(m.code)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-[3px] border px-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors",
                focus === m.code ? "border-acid bg-acid/10 text-ink" : "border-line-2 text-ink-3 hover:border-line-3 hover:text-ink",
              )}
              title={m.name}
            >
              <Flag code={m.code} className="w-5" />
              {m.code}
            </button>
          ))}
        </div>
        {focus && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setFocus(null)}>
              <X className="h-3.5 w-3.5" aria-hidden /> Clear
            </Button>
            <Button size="sm" variant="outlineAcid" onClick={() => actions.select(focus)}>
              Open {focusName} file
            </Button>
          </>
        )}
      </div>

      {(perf.error || history.error) && !perf.data && (
        <ErrorState className="mb-6" error={perf.error ?? history.error} onRetry={() => void actions.refresh()} title="Analytics data could not be loaded" />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="min-w-0 xl:col-span-2">
          <BumpChart history={history.data} names={names} focus={focus} onFocus={toggleFocus} dim={dim} />
        </div>
        <PaceChart
          points={(perf.data?.weekly ?? []).map((w) => ({ week: w.week, cumTourists: w.cumTourists }))}
          target={c?.target.tourists ?? perf.data?.target ?? 0}
          totalWeeks={c?.calendar.totalWeeks ?? 1}
          dim={dim}
        />
        <WeeklyColumns data={weekly} scope={focusName ?? "all markets"} dim={dim} />
        <MarketBars data={totals} focus={focus} onFocus={toggleFocus} dim={dim} />
        <ShareComparison data={shares} planned={planned} dim={dim} />
        <CpaDumbbell data={cpa} dim={dim} />
        <StrategyScatter data={scatter} focus={focus} onFocus={toggleFocus} dim={dim} />
      </div>
      <div className="mt-6">
        <Movers top={top} rising={movers.rising} falling={movers.falling} window={movers.window} onFocus={toggleFocus} />
      </div>
    </Section>
  );
}
