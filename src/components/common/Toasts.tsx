"use client";

import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { dismissToast, useStore } from "@/lib/client/store";

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 z-[80] flex w-[min(400px,calc(100vw-32px))] flex-col gap-2">
      {toasts.map((t) => {
        const Icon = t.tone === "ok" ? CheckCircle2 : t.tone === "error" ? XCircle : Info;
        return (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={cn(
              "animate-rise pointer-events-auto flex items-start gap-3 rounded-[3px] border bg-surface-2/95 p-3.5 shadow-[0_12px_40px_rgb(0_0_0/0.5)] backdrop-blur",
              t.tone === "ok" && "border-acid/40",
              t.tone === "error" && "border-red/50",
              t.tone === "info" && "border-line-3",
            )}
          >
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", t.tone === "ok" ? "text-acid" : t.tone === "error" ? "text-red" : "text-ink-2")} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-ink">{t.title}</p>
              {t.body && <p className="mt-0.5 text-[12.5px] leading-snug text-ink-2">{t.body}</p>}
            </div>
            <button type="button" onClick={() => dismissToast(t.id)} className="text-ink-3 hover:text-ink" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
