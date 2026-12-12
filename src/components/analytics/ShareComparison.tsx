"use client";

import { useState } from "react";
import { fmtPct } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { ChartFrame, LegendItem, Tip, TipRow } from "./ChartFrame";
import { useWidth } from "./useSize";
import { VIZ, barPath } from "./viz";

export interface ShareRow {
  code: string;
  name: string;
  spendShare: number;
  touristShare: number;
}

/** Budget distribution against what it returned: share of spend vs share of tourists, per market. */
export function ShareComparison({ data, planned, dim }: { data: ShareRow[]; planned: boolean; dim?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const rows = [...data].sort((a, b) => b.touristShare - b.spendShare - (a.touristShare - a.spendShare));
  const max = Math.max(0.01, ...rows.flatMap((r) => [r.spendShare, r.touristShare]));
  const L = 112;
  const R = 62;
  const rowH = 30;
  const bh = 9;
  const H = rows.length * rowH;
  const plotW = Math.max(40, width - L - R);
  const best = rows[0];
  const worst = rows.at(-1);
  const h = rows.find((r) => r.code === hover);
  const pp = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)} pp`;

  return (
    <ChartFrame
      title={
        best && worst
          ? `${best.name} returns the most per euro (${pp(best.touristShare - best.spendShare)}); ${worst.name} the least (${pp(worst.touristShare - worst.spendShare)})`
          : "Budget distribution vs what it returns"
      }
      subtitle={
        planned
          ? "Planned: next week's recommended split and its expected tourists (before market response)."
          : "Cumulative share of total spend vs share of simulated tourists. Sorted by the gap."
      }
      tags={<SourceTag status={planned ? "CALCULATED" : "SIMULATED"} />}
      legend={
        <>
          <LegendItem color={VIZ.two} label="Share of spend" />
          <LegendItem color={VIZ.one} label="Share of tourists" />
        </>
      }
      table={{
        columns: ["Market", "Share of spend", "Share of tourists", "Gap"],
        rows: rows.map((r) => [r.name, fmtPct(r.spendShare), fmtPct(r.touristShare), pp(r.touristShare - r.spendShare)]),
      }}
      dim={dim}
      empty={rows.length === 0 ? "No allocation yet." : undefined}
    >
      <div ref={ref} className="relative">
        <svg width={width} height={H} role="img" aria-label="Share of spend and share of tourists per market. Table view has every value." onPointerLeave={() => setHover(null)}>
          {rows.map((r, i) => {
            const y0 = i * rowH + (rowH - (bh * 2 + 2)) / 2;
            const gap = r.touristShare - r.spendShare;
            return (
              <g key={r.code} onPointerEnter={() => setHover(r.code)} onFocus={() => setHover(r.code)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${r.name}: ${fmtPct(r.spendShare)} of spend, ${fmtPct(r.touristShare)} of tourists`}>
                <rect x={0} y={i * rowH} width={width} height={rowH} fill={hover === r.code ? "rgba(255,255,255,0.03)" : "transparent"} />
                <text x={0} y={i * rowH + rowH / 2 + 4} fontSize={12} fill="rgba(255,255,255,0.72)">
                  {r.name}
                </text>
                <path d={barPath(L, y0, Math.max(1, (r.spendShare / max) * plotW), bh, 3)} fill={VIZ.two} />
                <path d={barPath(L, y0 + bh + 2, Math.max(1, (r.touristShare / max) * plotW), bh, 3)} fill={VIZ.one} />
                <text x={width - 4} y={i * rowH + rowH / 2 + 4} fontSize={11.5} textAnchor="end" fill="#fff" className="num">
                  {pp(gap)}
                </text>
              </g>
            );
          })}
          <line x1={L} x2={L} y1={0} y2={H} stroke="rgba(255,255,255,0.18)" />
        </svg>
        {h && (
          <Tip x={L + (Math.max(h.spendShare, h.touristShare) / max) * plotW} y={rows.indexOf(h) * rowH - 6} width={width}>
            <p className="label mb-1">{h.name}</p>
            <TipRow value={fmtPct(h.spendShare)} label="of spend" color={VIZ.two} />
            <TipRow value={fmtPct(h.touristShare)} label="of tourists" color={VIZ.one} />
          </Tip>
        )}
      </div>
    </ChartFrame>
  );
}
