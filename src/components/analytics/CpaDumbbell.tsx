"use client";

import { useState } from "react";
import { fmtEur, fmtPct } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { ChartFrame, LegendItem, Tip, TipRow } from "./ChartFrame";
import { useWidth } from "./useSize";
import { VIZ, linear, niceTicks } from "./viz";

export interface CpaRow {
  code: string;
  name: string;
  reference: number;
  realized: number | null;
}

/** Fixed reference CPA vs the CPA the simulation realised, per market. */
export function CpaDumbbell({ data, dim }: { data: CpaRow[]; dim?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const rows = data.filter((r) => r.realized !== null).sort((a, b) => a.realized! / a.reference - b.realized! / b.reference);
  const max = Math.max(1, ...rows.flatMap((r) => [r.reference, r.realized!]));
  const ticks = niceTicks(max, 4);
  const L = 112;
  const R = 70;
  const rowH = 26;
  const H = rows.length * rowH + 22;
  const x = linear(0, ticks.at(-1)!, L, Math.max(L + 40, width - R));
  const best = rows[0];
  const worst = rows.at(-1);
  const h = rows.find((r) => r.code === hover);
  const ratio = (r: CpaRow) => r.realized! / r.reference - 1;

  return (
    <ChartFrame
      title={
        best && worst
          ? `${best.name} beat its CPA by ${fmtPct(-ratio(best), 0)}; ${worst.name} ${ratio(worst) > 0 ? `missed by ${fmtPct(ratio(worst), 0)}` : `beat it by ${fmtPct(-ratio(worst), 0)}`}`
          : "Reference CPA vs realised CPA"
      }
      subtitle="Fixed reference CPA from the brief vs cumulative spend ÷ simulated acquisitions. Lower is better."
      tags={
        <>
          <SourceTag status="USER_PROVIDED" label="CPA reference" />
          <SourceTag status="SIMULATED" />
        </>
      }
      legend={
        <>
          <LegendItem kind="ring" color={VIZ.two} label="Reference CPA (fixed)" />
          <LegendItem color={VIZ.one} label="Realised CPA (simulated)" />
        </>
      }
      table={{
        columns: ["Market", "Reference CPA", "Realised CPA", "Difference"],
        rows: rows.map((r) => [r.name, fmtEur(r.reference), fmtEur(r.realized, 2), `${ratio(r) >= 0 ? "+" : "−"}${fmtPct(Math.abs(ratio(r)), 1)}`]),
      }}
      dim={dim}
      empty={rows.length === 0 ? "Realised CPA appears once markets have spend." : undefined}
    >
      <div ref={ref} className="relative">
        <svg width={width} height={H} role="img" aria-label="Reference versus realised CPA per market. Table view has every value." onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={0} y2={H - 22} stroke={VIZ.grid} />
              <text x={x(t)} y={H - 6} textAnchor="middle" fontSize={10.5} fill={VIZ.axis} className="num">
                €{t}
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const cy = i * rowH + rowH / 2;
            return (
              <g key={r.code} onPointerEnter={() => setHover(r.code)} onFocus={() => setHover(r.code)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${r.name}: reference ${fmtEur(r.reference)}, realised ${fmtEur(r.realized, 2)}`}>
                <rect x={0} y={i * rowH} width={width} height={rowH} fill={hover === r.code ? "rgba(255,255,255,0.03)" : "transparent"} />
                <text x={0} y={cy + 4} fontSize={12} fill="rgba(255,255,255,0.72)">
                  {r.name}
                </text>
                <line x1={x(r.reference)} x2={x(r.realized!)} y1={cy} y2={cy} stroke="rgba(255,255,255,0.35)" strokeWidth={2} />
                <circle cx={x(r.reference)} cy={cy} r={4.5} fill={VIZ.surface} stroke={VIZ.two} strokeWidth={2} />
                <circle cx={x(r.realized!)} cy={cy} r={4.5} fill={VIZ.one} stroke={VIZ.surface} strokeWidth={2} />
                <text x={width - 4} y={cy + 4} textAnchor="end" fontSize={11.5} fill="#fff" className="num">
                  {fmtEur(r.realized, 1)}
                </text>
              </g>
            );
          })}
        </svg>
        {h && (
          <Tip x={x(Math.max(h.reference, h.realized!))} y={rows.indexOf(h) * rowH - 6} width={width}>
            <p className="label mb-1">{h.name}</p>
            <TipRow value={fmtEur(h.realized, 2)} label="realised" color={VIZ.one} />
            <TipRow value={fmtEur(h.reference)} label="reference" color={VIZ.two} />
            <TipRow value={`${ratio(h) >= 0 ? "+" : "−"}${fmtPct(Math.abs(ratio(h)), 1)}`} label="difference" />
          </Tip>
        )}
      </div>
    </ChartFrame>
  );
}
