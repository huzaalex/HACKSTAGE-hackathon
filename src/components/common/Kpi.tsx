import { cn } from "@/lib/utils";

/** Stat tile: label, figure (sans, proportional), context line, provenance tag. */
export function Kpi({
  label,
  value,
  sub,
  tag,
  className,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tag?: React.ReactNode;
  className?: string;
  accent?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2 bg-surface p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="label">{label}</p>
        {tag}
      </div>
      <p className={cn("truncate text-[26px] font-semibold leading-none tracking-tight sm:text-[30px]", accent ? "text-acid" : "text-ink")}>{value}</p>
      {sub && <div className="text-[12px] leading-snug text-ink-3">{sub}</div>}
    </div>
  );
}
