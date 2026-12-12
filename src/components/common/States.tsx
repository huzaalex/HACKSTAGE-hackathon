import { AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ApiError } from "@/lib/client/api";
import { Button } from "./Button";

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("skeleton block", className)} />;
}

export function ErrorState({ error, onRetry, className, title = "Could not load this" }: { error: ApiError | null; onRetry?: () => void; className?: string; title?: string }) {
  if (!error) return null;
  return (
    <div role="alert" className={cn("flex items-start gap-3 rounded-[3px] border border-red/35 bg-red/[0.06] p-4", className)}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-1 text-[13px] text-ink-2">{error.message}</p>
        <p className="label mt-1.5">code {error.code}</p>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, body, action, className }: { title: string; body?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-2 rounded-[3px] border border-dashed border-line-2 p-5", className)}>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {body && <div className="max-w-prose text-[13px] text-ink-2">{body}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "warn" | "sim"; children: React.ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "flex gap-2 rounded-[3px] border px-3 py-2 text-[12.5px] leading-snug",
        tone === "warn" && "border-gold/35 bg-gold/[0.06] text-ink-2",
        tone === "info" && "border-line-2 bg-surface-2 text-ink-2",
        tone === "sim" && "hatch border-line-2 bg-surface-2 text-ink-2",
        className,
      )}
    >
      {children}
    </p>
  );
}
