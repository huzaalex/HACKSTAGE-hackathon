"use client";

import { useState } from "react";
import { fmtScore } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { ChartFrame, LegendItem, Tip, TipRow } from "./ChartFrame";
import { useWidth } from "./useSize";
import { VIZ, linear } from "./viz";

export interface ScatterPoint {
  code: string;
  name: string;
  strategic: number; // scaled 0..100
  performance: number; // 0..100
  rank: number;
}

/** Strategic fit vs simulated performance, both on the ranking's 0–100 scales; quadrants split at the neutral 50. */
export function StrategyScatter({ data, focus, onFocus, dim }: { data: ScatterPoint[]; focus: string | null; onFocus: (c: string) => void; dim?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const M = { top: 14, right: 18, bottom: 34, left: 40 };
  const H = 320;
  const x = linear(0, 100, M.left, width - M.right);
  const y = linear(0, 100, H - M.bottom, M.top);
  const over = data.filter((d) => d.performance > 50 && d.strategic < 50);
  const under = data.filter((d) => d.performance < 50 && d.strategic > 50);
  const leaders = data.filter((d) => d.performance >= 50 && d.strategic >= 50);
  const h = data.find((d) => d.code === hover);
  const flat = data.every((d) => Math.abs(d.performance - 50) < 0.01);
  const count = (list: ScatterPoint[], one: string, many: string) => (list.length === 1 ? `${list[0].name} ${one}` : `${list.length} markets ${many}`);
  const proven = leaders.length === 1 ? `${leaders[0].name} is the only proven leader` : `${leaders.length} proven leaders`;
  const title = over.length
    ? `${count(over, "outperforms its strategic profile", "outperform their strategic profile")}${under.length ? `; ${under.length} strong-profile market${under.length === 1 ? "" : "s"} underdeliver${under.length === 1 ? "s" : ""}` : ""}`
    : under.length
      ? `${under.length} strong-profile market${under.length === 1 ? " underdelivers" : "s underdeliver"}${leaders.length ? `; ${proven}` : ""}`
      : leaders.length
        ? `${proven}: above 50 on strategy and results`
        : "Strategy vs results";

  // greedy label placement: right-above, right-below, left-above, left-below; first spot that stays in the plot and clear of dots and labels
  const labels = (() => {
    const CHAR_W = 6.8;
    const dots = data.map((d) => ({ cx: x(d.strategic), cy: y(d.performance) }));
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const out: Record<string, { x: number; y: number; anchor: "start" | "end" }> = {};
    const ordered = [...data].sort((a, b) => (a.code === focus ? -1 : b.code === focus ? 1 : a.rank - b.rank));
    for (const d of ordered) {
      const cx = x(d.strategic);
      const cy = y(d.performance);
      const w = d.code.length * CHAR_W + 2;
      const cands = [
        { x: cx + 8, y: cy - 6, anchor: "start" as const },
        { x: cx + 8, y: cy + 15, anchor: "start" as const },
        { x: cx - 8, y: cy - 6, anchor: "end" as const },
        { x: cx - 8, y: cy + 15, anchor: "end" as const },
      ];
      const box = (c: (typeof cands)[number]) => ({ x0: c.anchor === "start" ? c.x : c.x - w, x1: c.anchor === "start" ? c.x + w : c.x, y0: c.y - 9, y1: c.y + 2 });
      const inside = (b: ReturnType<typeof box>) => b.x0 >= M.left - 2 && b.x1 <= width - 2 && b.y0 >= 0 && b.y1 <= H - M.bottom + 2;
      const clear = (b: ReturnType<typeof box>) =>
        !placed.some((p) => p.x0 < b.x1 && p.x1 > b.x0 && p.y0 < b.y1 && p.y1 > b.y0) &&
        !dots.some((p) => p.cx + 5 > b.x0 && p.cx - 5 < b.x1 && p.cy + 5 > b.y0 && p.cy - 5 < b.y1);
      const pick = cands.find((c) => inside(box(c)) && clear(box(c))) ?? cands.find((c) => inside(box(c))) ?? cands[0];
      placed.push(box(pick));
      out[d.code] = pick;
    }
    return out;
  })();

  return (
    <ChartFrame
      title={title}
      subtitle="x: strategic fit, scaled across markets · y: simulated performance score. Both 0–100 as used in the ranking."
      tags={<SourceTag status="CALCULATED" />}
      legend={
        <>
          <LegendItem kind="ring" color={VIZ.one} label="Market" />
          <LegendItem kind="ring" color={VIZ.focus} label="Focused market" />
        </>
      }
      table={{
        columns: ["Market", "Rank", "Strategic (scaled)", "Performance"],
        rows: [...data].sort((a, b) => a.rank - b.rank).map((d) => [d.name, `#${d.rank}`, fmtScore(d.strategic), fmtScore(d.performance)]),
      }}
      dim={dim}
      empty={flat ? "Performance is neutral (50) for every market until the first simulated week." : undefined}
    >
      <div ref={ref} className="relative">
        <svg
          width={width}
          height={H}
          role="img"
          aria-label="Scatter of strategic fit against simulated performance. Table view has every value."
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const px = e.clientX - r.left;
            const py = e.clientY - r.top;
            let best: string | null = null;
            let dist = 28;
            for (const d of data) {
              const dd = Math.hypot(x(d.strategic) - px, y(d.performance) - py);
              if (dd < dist) {
                dist = dd;
                best = d.code;
              }
            }
            setHover(best);
          }}
          onClick={() => hover && onFocus(hover)}
        >
          {[0, 25, 50, 75, 100].map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={M.top} y2={H - M.bottom} stroke={VIZ.grid} />
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={VIZ.grid} />
              <text x={x(t)} y={H - M.bottom + 16} textAnchor="middle" fontSize={10.5} fill={VIZ.axis} className="num">
                {t}
              </text>
              <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill={VIZ.axis} className="num">
                {t}
              </text>
            </g>
          ))}
          <line x1={x(50)} x2={x(50)} y1={M.top} y2={H - M.bottom} stroke={VIZ.ref} strokeWidth={1.5} strokeDasharray="6 4" />
          <line x1={M.left} x2={width - M.right} y1={y(50)} y2={y(50)} stroke={VIZ.ref} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={width - M.right} y={y(50) - 6} textAnchor="end" fontSize={10.5} fill={VIZ.ref}>
            Neutral 50
          </text>
          {(
            [
              [x(97), y(97), "end", "Proven leaders"],
              [x(3), y(97), "start", "Overperformers"],
              [x(97), y(3) - 4, "end", "Underdelivering"],
              [x(3), y(3) - 4, "start", "Deprioritise"],
            ] as const
          ).map(([qx, qy, anchor, label]) => (
            <text key={label} x={qx} y={qy + 10} textAnchor={anchor} fontSize={10.5} fill="rgba(255,255,255,0.4)" className="uppercase" letterSpacing="0.08em">
              {label}
            </text>
          ))}
          <text x={(M.left + width - M.right) / 2} y={H - 4} textAnchor="middle" fontSize={10.5} fill={VIZ.axis}>
            Strategic fit (scaled)
          </text>
          {data.map((d) => {
            const isFocus = d.code === focus;
            return (
              <g key={d.code} className="cursor-pointer">
                <circle cx={x(d.strategic)} cy={y(d.performance)} r={hover === d.code ? 6 : 5} fill={isFocus ? VIZ.focus : VIZ.one} stroke={VIZ.surface} strokeWidth={2} />
                <text x={labels[d.code].x} y={labels[d.code].y} textAnchor={labels[d.code].anchor} fontSize={10.5} fill={isFocus ? "#fff" : "rgba(255,255,255,0.6)"} fontWeight={isFocus ? 700 : 400}>
                  {d.code}
                </text>
              </g>
            );
          })}
        </svg>
        {h && (
          <Tip x={x(h.strategic)} y={y(h.performance) - 10} width={width}>
            <p className="label mb-1">
              {h.name} · #{h.rank}
            </p>
            <TipRow value={fmtScore(h.strategic)} label="strategic (scaled)" />
            <TipRow value={fmtScore(h.performance)} label="performance" />
          </Tip>
        )}
      </div>
    </ChartFrame>
  );
}
