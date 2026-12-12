"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

/** Accessible tab list (arrow keys move between tabs). Panels are rendered by the caller with matching ids. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  idBase,
  className,
}: {
  tabs: { value: T; label: string; badge?: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  idBase: string;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div role="tablist" aria-orientation="horizontal" className={cn("relative flex gap-1 overflow-x-auto", className)}>
      {tabs.map((t, i) => (
        <button
          key={t.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          type="button"
          id={`${idBase}-tab-${t.value}`}
          aria-selected={value === t.value}
          aria-controls={`${idBase}-panel-${t.value}`}
          tabIndex={value === t.value ? 0 : -1}
          onClick={() => onChange(t.value)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            const j = (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
            onChange(tabs[j].value);
            refs.current[j]?.focus();
          }}
          className={cn(
            "relative flex h-10 shrink-0 items-center gap-2 px-3 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors",
            value === t.value ? "text-ink" : "text-ink-3 hover:text-ink-2",
          )}
        >
          {t.label}
          {t.badge}
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-2 -bottom-px h-[2px] origin-left bg-acid transition-transform duration-300 ease-[cubic-bezier(.23,1,.32,1)]",
              value === t.value ? "scale-x-100" : "scale-x-0",
            )}
          />
        </button>
      ))}
    </div>
  );
}
