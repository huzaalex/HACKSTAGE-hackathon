import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Movement } from "@/lib/client/markets";

/** Rank movement: arrow + number + colour, never colour alone. */
export function MovementBadge({ movement, size = "md", className }: { movement: Movement; size?: "sm" | "md"; className?: string }) {
  const { kind, delta } = movement;
  const sm = size === "sm";
  if (kind === "initial")
    return (
      <span className={cn("label inline-flex items-center rounded-[2px] border border-line-2 px-1.5 py-[3px] text-ink-3", className)} title="Initial ranking: no previous week yet">
        New
      </span>
    );
  const Icon = kind === "up" ? ArrowUp : kind === "down" ? ArrowDown : Minus;
  const label =
    kind === "same" ? "No change" : `${kind === "up" ? "Up" : "Down"} ${Math.abs(delta)} position${Math.abs(delta) === 1 ? "" : "s"}`;
  return (
    <span
      title={`${label}${movement.from !== null ? ` (#${movement.from} → #${movement.to})` : ""}`}
      aria-label={label}
      className={cn(
        "num inline-flex items-center gap-1 rounded-[2px] font-bold leading-none",
        sm ? "px-1.5 py-1 text-[11px]" : "px-2 py-1.5 text-[13px]",
        kind === "up" && "bg-up/12 text-up",
        kind === "down" && "bg-down/12 text-down",
        kind === "same" && "bg-white/[0.05] text-ink-3",
        className,
      )}
    >
      <Icon className={sm ? "h-3 w-3" : "h-3.5 w-3.5"} strokeWidth={3} aria-hidden />
      {kind === "same" ? "0" : Math.abs(delta)}
    </span>
  );
}
