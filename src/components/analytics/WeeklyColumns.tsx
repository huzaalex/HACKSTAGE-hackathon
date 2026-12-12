"use client";

import { useState } from "react";
import { fmtEur, fmtInt, pad2 } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { ChartFrame, Tip, TipRow } from "./ChartFrame";
import { useWidth } from "./useSize";
import { VIZ, axisFormat, columnPath, linear, niceTicks } from "./viz";

export interface WeekPoint {
  week: number;
  acquisitions: number;
  spend: number;
  tourists: number;
}

/** Weekly acquisitions as columns: single series, so one colour and no legend. */
export function WeeklyColumns({ data, scope, dim }: { data: WeekPoint[]; scope: string; dim?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const M = { top: 12, right: 8, bottom: 24, left: 44 };
  const H = 230;
  const max = Math.max(1, ...data.map((d) => d.acquisitions));
  const ticks = niceTicks(max);
  const y = linear(0, ticks.at(-1)!, H - M.bottom, M.top);
  const tickFmt = axisFormat(ticks.at(-1)!);
  const band = (width - M.left - M.right) / Math.max(1, data.length);
  const bw = Math.min(24, Math.max(2, band - 2));
  const best = data.reduce((b, d) => (d.acquisitions > (b?.acquisitions ?? -1) ? d : b), null as WeekPoint | null);
  const first = data[0];
  const lastD = data.at(-1);
  const change = first && lastD && first.acquisitions > 0 && data.length > 1 ? lastD.acquisitions / first.acquisitions - 1 : null;
  const h = hover !== null ? data[hover] : null;
  const labelStep = Math.max(1, Math.ceil(30 / Math.max(1, band)));

  return (
    <ChartFrame
      title={
        best
          ? `Best week so far: W${pad2(best.week)} with ${fmtInt(best.acquisitions)} acquisitions${change !== null ? ` (latest ${change >= 0 ? "+" : "−"}${Math.abs(Math.round(change * 100))}% vs W${pad2(first.week)})` : ""}`
          : "Weekly acquisitions"
      }
      subtitle={`Estimated ticket acquisitions per simulated week · ${scope}`}
      tags={<SourceTag status="SIMULATED" />}
      table={{
        columns: ["Week", "Acquisitions", "Tourists", "Spend"],
        rows: data.map((d) => [`W${pad2(d.week)}`, fmtInt(d.acquisitions), fmtInt(d.tourists), fmtEur(d.spend)]),
      }}
      dim={dim}
      empty={data.length === 0 ? "Weekly results appear after the first simulated week." : undefined}
    >
      <div ref={ref} className="relative">
        <svg width={width} height={H} role="img" aria-label={`Weekly acquisitions, ${scope}. Table view has every value.`} onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={VIZ.grid} />
              <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill={VIZ.axis} className="num">
                {tickFmt(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = M.left + band * i + band / 2;
            const top = y(d.acquisitions);
            return (
              <g key={d.week} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`Week ${d.week}: ${fmtInt(d.acquisitions)} acquisitions`}>
                <rect x={M.left + band * i} y={M.top} width={band} height={H - M.bottom - M.top} fill="transparent" />
                <path d={columnPath(cx - bw / 2, top, bw, H - M.bottom - top)} fill={VIZ.one} opacity={hover === null || hover === i ? 1 : 0.45} />
                {(data.length - 1 - i) % labelStep === 0 && (
                  <text x={cx} y={H - 6} textAnchor="middle" fontSize={10.5} fill={VIZ.axis} className="num">
                    W{pad2(d.week)}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={M.left} x2={width - M.right} y1={H - M.bottom} y2={H - M.bottom} stroke="rgba(255,255,255,0.18)" />
        </svg>
        {h && (
          <Tip x={M.left + band * hover! + band / 2} y={y(h.acquisitions) - 10} width={width}>
            <p className="label mb-1">Week {pad2(h.week)}</p>
            <TipRow value={fmtInt(h.acquisitions)} label="acquisitions" color={VIZ.one} />
            <TipRow value={fmtInt(h.tourists)} label="tourists" />
            <TipRow value={fmtEur(h.spend)} label="spend" />
          </Tip>
        )}
      </div>
    </ChartFrame>
  );
}
