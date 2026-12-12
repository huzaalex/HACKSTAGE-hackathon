"use client";

import { useMemo, useState } from "react";
import type { RankingHistory } from "@/lib/client/types";
import { pad2 } from "@/lib/client/format";
import { ChartFrame, LegendItem, Tip, TipRow } from "./ChartFrame";
import { useWidth } from "./useSize";
import { VIZ, linear } from "./viz";
import { SourceTag } from "@/components/common/SourceTag";

/** Rank by week for every market. Emphasis form: the focused market in colour, the rest grey, all named at the end. */
export function BumpChart({
  history,
  names,
  focus,
  onFocus,
  dim,
}: {
  history: RankingHistory | null;
  names: Record<string, string>;
  focus: string | null;
  onFocus: (code: string) => void;
  dim?: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const rows = useMemo(() => history?.ranks ?? [], [history]);
  const codes = useMemo(() => Object.keys(names), [names]);
  const weeks = rows.map((r) => r.week);
  const n = codes.length || 14;
  const M = { top: 10, right: 86, bottom: 26, left: 34 };
  const rowH = 24;
  const H = M.top + (n - 1) * rowH + M.bottom + 4;
  const x = linear(weeks[0] ?? 0, weeks.at(-1) ?? 1, M.left, Math.max(M.left + 40, width - M.right));
  const y = (rank: number) => M.top + (rank - 1) * rowH;
  const last = rows.at(-1);
  const series = codes.map((code) => ({ code, pts: rows.filter((r) => typeof r[code] === "number").map((r) => ({ w: r.week, rank: r[code] as number })) }));
  const order = [...series].sort((a, b) => (a.code === focus ? 1 : 0) - (b.code === focus ? 1 : 0)); // focus drawn last

  // end labels, joined when markets tie on a rank
  const ends = useMemo(() => {
    const byRank = new Map<number, string[]>();
    if (last) for (const c of codes) if (typeof last[c] === "number") byRank.set(last[c] as number, [...(byRank.get(last[c] as number) ?? []), c]);
    return [...byRank].map(([rank, cs]) => ({ rank, codes: cs }));
  }, [last, codes]);

  const table = {
    columns: ["Market", ...weeks.map((w) => `W${pad2(w)}`)],
    rows: codes.map((c) => [names[c] ?? c, ...rows.map((r) => (typeof r[c] === "number" ? `#${r[c]}` : "—"))]),
  };
  const hw = hover !== null ? rows[hover] : null;

  // default title: who leads now and who climbed furthest since the first ranked week
  const first = rows[0];
  const insight = (() => {
    if (!first || !last || rows.length < 2) return "How the market order has shifted";
    const leader = codes.find((c) => last[c] === 1);
    let best: { code: string; from: number; to: number } | null = null;
    for (const c of codes) {
      const a = first[c];
      const b = last[c];
      if (typeof a !== "number" || typeof b !== "number" || a - b <= 0) continue;
      if (!best || a - b > best.from - best.to) best = { code: c, from: a, to: b };
    }
    const name = (c: string) => names[c] ?? c;
    if (best && best.code === leader) return `${name(leader)} climbed #${best.from} → #1 and leads after week ${pad2(last.week)}`;
    const lead = leader ? `${name(leader)} leads after week ${pad2(last.week)}` : `Order after week ${pad2(last.week)}`;
    return best ? `${lead}; ${name(best.code)} climbed furthest (#${best.from} → #${best.to})` : `${lead}; no market has climbed since W${pad2(first.week)}`;
  })();
  const labelStep = Math.max(1, Math.ceil(weeks.length / Math.max(2, Math.floor((width - M.left - M.right) / 44))));

  return (
    <ChartFrame
      title={focus ? `${names[focus]}: from #${first?.[focus] ?? "—"} to #${last?.[focus] ?? "—"}` : insight}
      subtitle="Rank by simulated week (1 at the top). Click a line or a name to focus a market."
      tags={<SourceTag status="CALCULATED" />}
      legend={
        <>
          <LegendItem kind="line" color={VIZ.focus} label={focus ? names[focus] : "Focused market"} />
          <LegendItem kind="line" color={VIZ.muted} label="Other markets" />
        </>
      }
      table={table}
      dim={dim}
      empty={rows.length < 2 ? "Ranking evolution appears after the first simulated week." : undefined}
    >
      <div ref={ref} className="relative">
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Rank by week for ${codes.length} markets${focus ? `, ${names[focus]} highlighted` : ""}. Table view has every value.`}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const px = e.clientX - r.left;
            let best = 0;
            weeks.forEach((w, i) => {
              if (Math.abs(x(w) - px) < Math.abs(x(weeks[best]) - px)) best = i;
            });
            setHover(best);
          }}
        >
          {Array.from({ length: n }, (_, i) => (
            <g key={i}>
              <line x1={M.left} x2={width - M.right} y1={y(i + 1)} y2={y(i + 1)} stroke={VIZ.grid} />
              <text x={M.left - 10} y={y(i + 1) + 4} textAnchor="end" fontSize={10.5} fill={VIZ.axis} className="num">
                {i + 1}
              </text>
            </g>
          ))}
          {weeks.map((w, i) =>
            (weeks.length - 1 - i) % labelStep === 0 ? (
              <text key={w} x={x(w)} y={H - 6} textAnchor="middle" fontSize={10.5} fill={VIZ.axis} className="num">
                W{pad2(w)}
              </text>
            ) : null,
          )}
          {hw && <line x1={x(hw.week)} x2={x(hw.week)} y1={M.top - 6} y2={y(n) + 6} stroke="rgba(255,255,255,0.35)" />}
          {order.map(({ code, pts }) => {
            const isFocus = code === focus;
            const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.w).toFixed(1)},${y(p.rank).toFixed(1)}`).join(" ");
            return (
              <g key={code} onClick={() => onFocus(code)} className="cursor-pointer">
                <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                <path d={d} fill="none" stroke={isFocus ? VIZ.focus : VIZ.muted} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {isFocus &&
                  pts
                    .filter((_, i) => pts.length <= 20 || i === pts.length - 1)
                    .map((p) => <circle key={p.w} cx={x(p.w)} cy={y(p.rank)} r={4} fill={VIZ.focus} stroke={VIZ.surface} strokeWidth={2} />)}
              </g>
            );
          })}
          {ends.map(({ rank, codes: cs }) => {
            const has = focus !== null && cs.includes(focus);
            return (
              <text
                key={rank}
                x={width - M.right + 10}
                y={y(rank) + 4}
                fontSize={11}
                fontWeight={has ? 700 : 400}
                fill={has ? "#fff" : VIZ.axis}
                className="num cursor-pointer"
                onClick={() => onFocus(cs[0])}
              >
                {cs.join(" · ")}
              </text>
            );
          })}
        </svg>
        {hw && (
          <Tip x={x(hw.week)} y={0} width={width}>
            <p className="label mb-1">Week {pad2(hw.week)}</p>
            {codes
              .filter((c) => typeof hw[c] === "number")
              .sort((a, b) => (hw[a] as number) - (hw[b] as number))
              .map((c) => (
                <TipRow key={c} value={`#${hw[c]}`} label={names[c] ?? c} color={c === focus ? VIZ.focus : undefined} />
              ))}
          </Tip>
        )}
      </div>
    </ChartFrame>
  );
}
