"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Segmented } from "@/components/common/Field";

export interface TableData {
  columns: string[];
  rows: (string | number)[][];
}

/**
 * Card for one chart: the title states the insight, the subtitle says what is plotted.
 * Every chart has a table twin; while data refetches the previous render stays, dimmed.
 */
export function ChartFrame({
  title,
  subtitle,
  tags,
  legend,
  controls,
  table,
  empty,
  dim,
  children,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  tags?: React.ReactNode;
  legend?: React.ReactNode;
  controls?: React.ReactNode;
  table: TableData;
  empty?: React.ReactNode;
  dim?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <figure className={cn("flex min-w-0 flex-col rounded-[4px] border border-line bg-surface", className)}>
      <figcaption className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5">
        <div className="min-w-0 max-w-[60ch]">
          <div className="flex flex-wrap items-center gap-2">{tags}</div>
          <p className="mt-2.5 text-[16px] font-semibold leading-snug text-ink">{title}</p>
          {subtitle && <p className="mt-1 text-[12.5px] leading-snug text-ink-3">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {controls}
          {!empty && (
            <Segmented
              label="Chart or table"
              size="xs"
              value={view}
              onChange={setView}
              options={[
                { value: "chart", label: "Chart" },
                { value: "table", label: "Table" },
              ]}
            />
          )}
        </div>
      </figcaption>
      <div className={cn("relative flex-1 px-5 pb-5 pt-4 transition-opacity duration-300", dim && "opacity-50")}>
        {empty ? (
          <div className="flex min-h-[200px] items-center justify-center text-center text-[13px] text-ink-3">{empty}</div>
        ) : view === "chart" ? (
          <>
            {legend && <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1.5">{legend}</div>}
            {children}
          </>
        ) : (
          <div className="relative max-h-[420px] overflow-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b border-line-2">
                  {table.columns.map((c, i) => (
                    <th key={c} scope="col" className={cn("label py-2 pr-4 font-normal", i > 0 && "text-right")}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-b border-line last:border-b-0">
                    {r.map((v, j) =>
                      j === 0 ? (
                        <th key={j} scope="row" className="py-1.5 pr-4 font-normal text-ink">
                          {v}
                        </th>
                      ) : (
                        <td key={j} className="num py-1.5 pr-4 text-right text-ink-2">
                          {v}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </figure>
  );
}

export function LegendItem({ color, label, kind = "rect", dashed }: { color: string; label: string; kind?: "rect" | "line" | "ring"; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-2 text-[12px] text-ink-2">
      {kind === "rect" && <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} />}
      {kind === "line" && (
        <span aria-hidden className="h-0 w-4" style={{ borderTop: `${dashed ? "1.5px dashed" : "2px solid"} ${color}` }} />
      )}
      {kind === "ring" && <span aria-hidden className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: color }} />}
      {label}
    </span>
  );
}

/** Tooltip positioned inside a relative chart box; flips left near the right edge. Values lead, labels follow. */
export function Tip({ x, y, width, children }: { x: number; y: number; width: number; children: React.ReactNode }) {
  const left = x > width - 220 ? x - 12 : x + 12;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-[150px] max-w-[240px] rounded-[3px] border border-line-3 bg-[#151715]/95 px-3 py-2 text-[12px] shadow-[0_10px_30px_rgb(0_0_0/0.5)] backdrop-blur"
      style={{ left, top: Math.max(0, y), transform: x > width - 220 ? "translateX(-100%)" : undefined }}
    >
      {children}
    </div>
  );
}

export function TipRow({ value, label, color, dashed }: { value: string; label: string; color?: string; dashed?: boolean }) {
  return (
    <p className="flex items-center gap-2 py-0.5">
      {color && <span aria-hidden className="h-0 w-3 shrink-0" style={{ borderTop: `${dashed ? "1.5px dashed" : "2px solid"} ${color}` }} />}
      <strong className="num font-semibold text-ink">{value}</strong>
      <span className="truncate text-ink-3">{label}</span>
    </p>
  );
}
