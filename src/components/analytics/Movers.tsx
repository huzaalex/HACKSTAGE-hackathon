"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtInt, fmtSigned, pad2 } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { Flag } from "@/components/common/Flag";

export interface MoverRow {
  code: string;
  name: string;
  from: number;
  to: number;
  delta: number;
}

/** Top performers and the markets rising or falling over a recent window. */
export function Movers({
  top,
  rising,
  falling,
  window: span,
  onFocus,
}: {
  top: { code: string; name: string; tourists: number }[];
  rising: MoverRow[];
  falling: MoverRow[];
  window: { from: number; to: number } | null;
  onFocus: (c: string) => void;
}) {
  const col = (title: string, tag: React.ReactNode, body: React.ReactNode) => (
    <div className="min-w-0 bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-ink">{title}</p>
        {tag}
      </div>
      <div className="mt-4">{body}</div>
    </div>
  );
  const moverList = (rows: MoverRow[], tone: "up" | "down") =>
    rows.length ? (
      <ol className="flex flex-col gap-2.5">
        {rows.map((r) => (
          <li key={r.code}>
            <button type="button" onClick={() => onFocus(r.code)} className="flex w-full items-center gap-3 text-left hover:text-acid">
              <Flag code={r.code} className="w-6" />
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{r.name}</span>
              <span className="num text-[12px] text-ink-3">
                #{r.from} → #{r.to}
              </span>
              <span className={cn("num inline-flex w-12 items-center justify-end gap-0.5 text-[12.5px] font-bold", tone === "up" ? "text-up" : "text-down")}>
                {tone === "up" ? <ArrowUp className="h-3 w-3" strokeWidth={3} aria-hidden /> : <ArrowDown className="h-3 w-3" strokeWidth={3} aria-hidden />}
                {fmtSigned(r.delta).replace(/^[+−]/, "")}
              </span>
            </button>
          </li>
        ))}
      </ol>
    ) : (
      <p className="text-[13px] text-ink-3">{span ? "No market moved in this window." : "Needs at least one simulated week."}</p>
    );

  return (
    <div className="grid gap-px overflow-hidden rounded-[4px] border border-line bg-line md:grid-cols-3">
      {col(
        "Top performers",
        <SourceTag status="SIMULATED" />,
        top.length ? (
          <ol className="flex flex-col gap-2.5">
            {top.map((t, i) => (
              <li key={t.code}>
                <button type="button" onClick={() => onFocus(t.code)} className="flex w-full items-center gap-3 text-left hover:text-acid">
                  <span className="label w-4">{i + 1}</span>
                  <Flag code={t.code} className="w-6" />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{t.name}</span>
                  <span className="num text-[12.5px] text-ink-2">{fmtInt(t.tourists)} tourists</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-[13px] text-ink-3">Needs at least one simulated week.</p>
        ),
      )}
      {col("Rising markets", <span className="label">{span ? `W${pad2(span.from)} → W${pad2(span.to)}` : ""}</span>, moverList(rising, "up"))}
      {col("Declining markets", <span className="label">{span ? `W${pad2(span.from)} → W${pad2(span.to)}` : ""}</span>, moverList(falling, "down"))}
    </div>
  );
}
