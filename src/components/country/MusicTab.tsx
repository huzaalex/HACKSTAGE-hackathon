"use client";

import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Artist, Intel } from "@/lib/client/types";
import { fmtNum, fmtPct, fmtSigned, pad2 } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { EmptyState, Notice } from "@/components/common/States";
import { Block, Meter, RankSparkline } from "./parts";

const TREND = {
  RISING: { label: "Rising fast", cls: "text-up border-up/40 bg-up/[0.08]", Icon: ArrowUp },
  STABLE: { label: "Stable", cls: "text-ink-2 border-line-2", Icon: Minus },
  DECLINING: { label: "Declining", cls: "text-down border-down/40 bg-down/[0.08]", Icon: ArrowDown },
} as const;

function TrendChip({ trend }: { trend: Artist["trend"] }) {
  const t = TREND[trend];
  return (
    <span className={cn("label inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-[3px]", t.cls)}>
      <t.Icon className="h-3 w-3" strokeWidth={3} aria-hidden />
      {t.label}
    </span>
  );
}

function RankChange({ change }: { change: number | null }) {
  if (change === null) return <span className="label text-ink-3">New</span>;
  if (change === 0) return <span className="num text-[12px] text-ink-3">±0</span>;
  return (
    <span className={cn("num inline-flex items-center gap-0.5 text-[12px] font-bold", change > 0 ? "text-up" : "text-down")}>
      {change > 0 ? <ArrowUp className="h-3 w-3" strokeWidth={3} aria-hidden /> : <ArrowDown className="h-3 w-3" strokeWidth={3} aria-hidden />}
      {Math.abs(change)}
    </span>
  );
}

function ArtistRow({ a }: { a: Artist }) {
  const hist = (a.history ?? []).map((h, i) => ({ x: i, rank: h.rank }));
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-line py-3.5 last:border-b-0 sm:grid-cols-[40px_minmax(0,1.4fr)_minmax(0,1fr)_96px_auto]">
      <div className="flex flex-col items-start">
        <span className="display text-[28px] leading-none text-ink">{pad2(a.currentRank)}</span>
        <span className="mt-1">
          <RankChange change={a.rankChange} />
        </span>
      </div>
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold text-ink">{a.name}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className={cn("label rounded-[2px] px-1.5 py-[2px]", a.isHipHop ? "bg-acid/12 text-acid" : "bg-white/[0.06] text-ink-2")}>{a.genre}</span>
          <TrendChip trend={a.trend} />
        </p>
      </div>
      <div className="col-span-2 grid grid-cols-3 gap-3 sm:col-span-1">
        <div>
          <p className="label">Popularity</p>
          <p className="num mt-1 text-[13px] text-ink">{fmtNum(a.popularity, 0)}</p>
          <Meter value={a.popularity} className="mt-1.5" />
        </div>
        <div>
          <p className="label">Momentum</p>
          <p className="num mt-1 text-[13px] text-ink">
            {fmtNum(a.momentumScore, 0)} <span className="text-[11px] text-ink-3">{fmtSigned(a.growthRate, (v) => fmtPct(v, 0))}</span>
          </p>
          <Meter value={a.momentumScore} className="mt-1.5" tone={a.trend === "RISING" ? "acid" : "ink"} />
        </div>
        <div title="Festival fit = 50% genre fit + 30% growth + 20% audience">
          <p className="label">Festival fit</p>
          <p className="num mt-1 text-[13px] font-semibold text-ink">{fmtNum(a.festivalFitScore, 0)}</p>
          <Meter value={a.festivalFitScore} className="mt-1.5" tone="magenta" />
        </div>
      </div>
      <div className="hidden sm:block">
        {hist.length >= 2 && (
          <RankSparkline points={hist} max={Math.max(20, ...hist.map((h) => h.rank))} width={96} height={30} label={`${a.name} rank history: ${hist.map((h) => `#${h.rank}`).join(", ")}`} />
        )}
      </div>
      <div className="col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto">
        <span className="label text-ink-3">
          was {a.previousRank ? `#${a.previousRank}` : "—"}
        </span>
      </div>
    </li>
  );
}

export function MusicTab({ intel }: { intel: Intel }) {
  const { top, rising, bookingCandidates } = intel.artists;
  const statuses = [...new Set([...top, ...rising].map((a) => a.status))];
  const simulated = statuses.includes("SIMULATED");
  if (!top.length && !rising.length)
    return <EmptyState title="No chart data for this market" body="Import artist charts (POST /api/artists/import) to fill this section." />;
  return (
    <div className="flex flex-col gap-8">
      <Notice tone={simulated ? "sim" : "info"}>
        <span>
          {simulated ? (
            <>
              <strong className="font-semibold text-ink">Demo chart data.</strong> Artist names and ranks come from the simulated CSV; momentum and festival fit are calculated
              from it. Do not present them as real charts.
            </>
          ) : (
            "Chart data with its own provenance; momentum and festival fit are calculated."
          )}
        </span>
      </Notice>

      <Block
        title="Top 10 artists"
        tag={
          <span className="flex gap-1.5">
            {statuses.map((s) => (
              <SourceTag key={s} status={s} />
            ))}
            <SourceTag status="CALCULATED" label="Scores calculated" />
          </span>
        }
      >
        <ol>
          {top.map((a) => (
            <ArtistRow key={a.id} a={a} />
          ))}
        </ol>
      </Block>

      <Block title="Rising artists" tag={<SourceTag status="CALCULATED" label="Momentum ≥ 65" />}>
        {rising.length ? (
          <ul className="grid gap-px overflow-hidden rounded-[3px] border border-line bg-line sm:grid-cols-2">
            {rising.map((a) => (
              <li key={a.id} className="flex items-center gap-4 bg-surface-2 p-4">
                <span className="display text-[30px] leading-none text-acid">{fmtNum(a.momentumScore, 0)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold text-ink">{a.name}</p>
                  <p className="mt-0.5 text-[12px] text-ink-3">
                    {a.genre} · chart #{a.currentRank}
                    {a.previousRank ? ` (was #${a.previousRank})` : ""} · popularity {fmtSigned(a.growthRate, (v) => fmtPct(v, 0))}
                  </p>
                </div>
                <TrendChip trend={a.trend} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No fast risers this week" body="No artist in this chart has momentum of 65 or more." />
        )}
      </Block>

      <Block title="Booking candidates" tag={<SourceTag status="CALCULATED" label="Festival fit ≥ 65" />}>
        {bookingCandidates.length ? (
          <ol className="flex flex-col gap-2">
            {bookingCandidates.map((a, i) => (
              <li key={a.id} className="grid grid-cols-[24px_minmax(0,1fr)_minmax(0,160px)_40px] items-center gap-3">
                <span className="label">{i + 1}</span>
                <span className="truncate text-[14px] text-ink">
                  {a.name} <span className="text-ink-3">· {a.genre}</span>
                </span>
                <Meter value={a.festivalFitScore} tone="magenta" />
                <span className="num text-right text-[13px] font-semibold text-ink">{fmtNum(a.festivalFitScore, 0)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState title="No strong festival fits" body="No artist reaches a festival fit of 65 in this market." />
        )}
        <p className="mt-4 text-[12px] text-ink-3">Festival fit = 50% genre fit (hip-hop, rap, trap, drill score highest) + 30% growth + 20% audience. Popularity alone does not make a booking.</p>
      </Block>
    </div>
  );
}
