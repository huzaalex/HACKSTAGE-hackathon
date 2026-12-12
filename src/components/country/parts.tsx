import { cn } from "@/lib/utils";

/** Titled block inside the market file. */
export function Block({
  title,
  tag,
  aside,
  children,
  className,
}: {
  title: string;
  tag?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-t border-line pt-5 first:border-t-0 first:pt-0", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-mono text-[11.5px] font-medium uppercase tracking-[0.14em] text-ink">{title}</h3>
          {tag}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tag, className }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tag?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 bg-surface-2 p-3.5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <p className="label">{label}</p>
        {tag}
      </div>
      <p className="mt-2 truncate text-[19px] font-semibold leading-tight text-ink">{value}</p>
      {sub && <p className="mt-1 text-[11.5px] leading-snug text-ink-3">{sub}</p>}
    </div>
  );
}

/** 0..100 bar. */
export function Meter({ value, className, tone = "ink" }: { value: number; className?: string; tone?: "ink" | "acid" | "magenta" }) {
  return (
    <span aria-hidden className={cn("block h-[4px] w-full overflow-hidden rounded-full bg-surface-4", className)}>
      <span
        className={cn("block h-full rounded-full transition-[width] duration-700", tone === "acid" ? "bg-acid" : tone === "magenta" ? "bg-magenta" : "bg-ink/85")}
        style={{ width: `${Math.max(1.5, Math.min(100, value))}%` }}
      />
    </span>
  );
}

/**
 * Rank over time (1 at the top). Thin 2px line, end dot, labelled first and last values.
 * Decorative summary: the exact values are in the accessible label.
 */
export function RankSparkline({
  points,
  max,
  width = 160,
  height = 40,
  className,
  label,
}: {
  points: { x: number; rank: number }[];
  max: number;
  width?: number;
  height?: number;
  className?: string;
  label: string;
}) {
  if (points.length < 2) return null;
  const pad = 4;
  const xs = points.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const sx = (x: number) => pad + ((x - x0) / (x1 - x0 || 1)) * (width - pad * 2);
  const sy = (r: number) => pad + ((r - 1) / Math.max(1, max - 1)) * (height - pad * 2);
  const d = points.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.rank).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label={label}>
      <line x1={pad} x2={width - pad} y1={sy(1)} y2={sy(1)} stroke="rgb(255 255 255 / 0.08)" />
      <path d={d} fill="none" stroke="#fff" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={sx(last.x)} cy={sy(last.rank)} r={3.5} fill="#00ff00" stroke="#0b0c0b" strokeWidth={2} />
    </svg>
  );
}
