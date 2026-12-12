"use client";

import { useState } from "react";
import { fmtInt, fmtPct, pad2 } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { ChartFrame, LegendItem, Tip, TipRow } from "./ChartFrame";
import { useWidth } from "./useSize";
import { VIZ, axisFormat, linear, niceTicks } from "./viz";

/** Cumulative simulated tourists against the straight-line pace the target implies (one axis, one unit). */
export function PaceChart({
  points,
  target,
  totalWeeks,
  dim,
}: {
  points: { week: number; cumTourists: number }[];
  target: number;
  totalWeeks: number;
  dim?: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const M = { top: 16, right: 92, bottom: 24, left: 48 };
  const H = 250;
  const data = [{ week: 0, cumTourists: 0 }, ...points];
  const ticks = niceTicks(target, 3);
  const y = linear(0, ticks.at(-1)!, H - M.bottom, M.top);
  const tickFmt = axisFormat(ticks.at(-1)!);
  const x = linear(0, totalWeeks, M.left, width - M.right);
  const pace = (w: number) => (target * w) / totalWeeks;
  const last = data.at(-1)!;
  const line = data.map((p, i) => `${i ? "L" : "M"}${x(p.week).toFixed(1)},${y(p.cumTourists).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last.week).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z`;
  const h = hover !== null ? data[hover] : null;
  const share = last.cumTourists / Math.max(1, pace(last.week));

  return (
    <ChartFrame
      title={
        last.week > 0
          ? `${fmtInt(last.cumTourists)} tourists by week ${pad2(last.week)}: ${fmtPct(share, 0)} of the pace ${fmtInt(target)} needs`
          : "Tourists against the pace the target needs"
      }
      subtitle={`Cumulative simulated tourists vs a straight line to ${fmtInt(target)} by week ${totalWeeks}`}
      tags={<SourceTag status="SIMULATED" />}
      legend={
        <>
          <LegendItem kind="line" color={VIZ.one} label="Simulated tourists" />
          <LegendItem kind="line" dashed color={VIZ.ref} label="Pace to target" />
        </>
      }
      table={{
        columns: ["Week", "Cumulative tourists", "Needed by then", "Share of pace"],
        rows: points.map((p) => [`W${pad2(p.week)}`, fmtInt(p.cumTourists), fmtInt(pace(p.week)), fmtPct(p.cumTourists / pace(p.week), 1)]),
      }}
      dim={dim}
      empty={points.length === 0 ? "The tourist curve starts after the first simulated week." : undefined}
    >
      <div ref={ref} className="relative">
        <svg
          width={width}
          height={H}
          role="img"
          aria-label="Cumulative simulated tourists against the straight-line pace to the target. Table view has every value."
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const px = e.clientX - r.left;
            let best = 0;
            data.forEach((p, i) => {
              if (Math.abs(x(p.week) - px) < Math.abs(x(data[best].week) - px)) best = i;
            });
            setHover(best);
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={VIZ.grid} />
              <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill={VIZ.axis} className="num">
                {tickFmt(t)}
              </text>
            </g>
          ))}
          {[0, Math.round(totalWeeks / 2), totalWeeks].map((w) => (
            <text key={w} x={x(w)} y={H - 6} textAnchor="middle" fontSize={10.5} fill={VIZ.axis} className="num">
              W{pad2(w)}
            </text>
          ))}
          {/* reference lines: 1.5px dashed, secondary ink, named at the end */}
          <line x1={x(0)} y1={y(0)} x2={x(totalWeeks)} y2={y(target)} stroke={VIZ.ref} strokeWidth={1.5} strokeDasharray="6 4" />
          <line x1={M.left} x2={width - M.right} y1={y(target)} y2={y(target)} stroke={VIZ.ref} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={width - M.right + 8} y={y(target) + 4} fontSize={11} fill="#fff">
            Target {tickFmt(target)}
          </text>
          <path d={area} fill={VIZ.one} opacity={0.12} />
          <path d={line} fill="none" stroke={VIZ.one} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(last.week)} cy={y(last.cumTourists)} r={4} fill={VIZ.one} stroke={VIZ.surface} strokeWidth={2} />
          <text x={Math.min(x(last.week) + 8, width - M.right + 8)} y={y(last.cumTourists) - 8} fontSize={11} fill="#fff" className="num">
            {fmtInt(last.cumTourists)}
          </text>
          {h && <line x1={x(h.week)} x2={x(h.week)} y1={M.top} y2={H - M.bottom} stroke="rgba(255,255,255,0.35)" />}
        </svg>
        {h && (
          <Tip x={x(h.week)} y={M.top} width={width}>
            <p className="label mb-1">Week {pad2(h.week)}</p>
            <TipRow value={fmtInt(h.cumTourists)} label="simulated tourists" color={VIZ.one} />
            <TipRow value={fmtInt(pace(h.week))} label="needed on pace" color={VIZ.ref} dashed />
          </Tip>
        )}
      </div>
    </ChartFrame>
  );
}
