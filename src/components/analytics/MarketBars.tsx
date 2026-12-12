"use client";

import { useState } from "react";
import { fmtEur, fmtEurCompact, fmtInt } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { Segmented } from "@/components/common/Field";
import { ChartFrame, Tip, TipRow } from "./ChartFrame";
import { useWidth } from "./useSize";
import { VIZ, barPath } from "./viz";

export interface MarketTotals {
  code: string;
  name: string;
  spend: number;
  acquisitions: number;
  tourists: number;
  revenue: number;
}

type Metric = "tourists" | "revenue" | "acquisitions";
const LABEL: Record<Metric, string> = { tourists: "tourists", revenue: "revenue", acquisitions: "acquisitions" };
const fmt = (m: Metric, v: number) => (m === "revenue" ? fmtEurCompact(v) : fmtInt(v));

/** Ranked bars of cumulative results per market (single series, focused market emphasised). */
export function MarketBars({ data, focus, onFocus, dim }: { data: MarketTotals[]; focus: string | null; onFocus: (c: string) => void; dim?: boolean }) {
  const [metric, setMetric] = useState<Metric>("tourists");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const rows = [...data].sort((a, b) => b[metric] - a[metric]);
  const max = Math.max(1, ...rows.map((r) => r[metric]));
  const total = rows.reduce((s, r) => s + r[metric], 0);
  const L = 112;
  const R = 70;
  const rowH = 26;
  const bh = 14;
  const H = rows.length * rowH;
  const plotW = Math.max(40, width - L - R);
  const top = rows[0];
  const h = rows.find((r) => r.code === hover);

  return (
    <ChartFrame
      title={top && total > 0 ? `${top.name} leads on ${LABEL[metric]}: ${Math.round((top[metric] / total) * 100)}% of the total` : "Results by market"}
      subtitle={`Cumulative simulated ${LABEL[metric]} per market. Tourists and revenue scale with acquisitions under the current assumptions, so the order only differs through those assumptions.`}
      tags={<SourceTag status="SIMULATED" />}
      controls={
        <Segmented
          label="Metric"
          size="xs"
          value={metric}
          onChange={setMetric}
          options={[
            { value: "tourists", label: "Tourists" },
            { value: "revenue", label: "Revenue" },
            { value: "acquisitions", label: "Acquisitions" },
          ]}
        />
      }
      table={{
        columns: ["Market", "Tourists", "Revenue", "Acquisitions", "Spend"],
        rows: rows.map((r) => [r.name, fmtInt(r.tourists), fmtEur(r.revenue), fmtInt(r.acquisitions), fmtEur(r.spend)]),
      }}
      dim={dim}
      empty={total === 0 ? "Market results appear after the first simulated week." : undefined}
    >
      <div ref={ref} className="relative">
        <svg width={width} height={H} role="img" aria-label={`Cumulative ${LABEL[metric]} by market, ranked. Table view has every value.`} onPointerLeave={() => setHover(null)}>
          {rows.map((r, i) => {
            const y = i * rowH + (rowH - bh) / 2;
            const w = (r[metric] / max) * plotW;
            const isFocus = r.code === focus;
            return (
              <g
                key={r.code}
                className="cursor-pointer"
                onClick={() => onFocus(r.code)}
                onPointerEnter={() => setHover(r.code)}
                onFocus={() => setHover(r.code)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${r.name}: ${fmt(metric, r[metric])} ${LABEL[metric]}`}
              >
                <rect x={0} y={i * rowH} width={width} height={rowH} fill={hover === r.code ? "rgba(255,255,255,0.03)" : "transparent"} />
                <text x={0} y={y + bh / 2 + 4} fontSize={12} fill={isFocus ? "#fff" : "rgba(255,255,255,0.72)"} fontWeight={isFocus ? 700 : 400}>
                  {r.name}
                </text>
                <path d={barPath(L, y, Math.max(1, w), bh)} fill={isFocus ? VIZ.focus : VIZ.one} />
                <text x={L + w + 8} y={y + bh / 2 + 4} fontSize={11.5} fill="#fff" className="num">
                  {fmt(metric, r[metric])}
                </text>
              </g>
            );
          })}
          <line x1={L} x2={L} y1={0} y2={H} stroke="rgba(255,255,255,0.18)" />
        </svg>
        {h && (
          <Tip x={L + (h[metric] / max) * plotW} y={rows.indexOf(h) * rowH - 6} width={width}>
            <p className="label mb-1">{h.name}</p>
            <TipRow value={fmtInt(h.tourists)} label="tourists" />
            <TipRow value={fmtEur(h.revenue)} label="revenue" />
            <TipRow value={fmtInt(h.acquisitions)} label="acquisitions" />
            <TipRow value={fmtEur(h.spend)} label="spend" />
          </Tip>
        )}
      </div>
    </ChartFrame>
  );
}
