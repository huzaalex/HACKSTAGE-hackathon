"use client";

import { useEffect, useId, useState } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

interface BaseProps {
  label: string;
  hint?: React.ReactNode;
  tag?: React.ReactNode;
  disabled?: boolean;
  /** locked = fixed by design or by the simulation state; shows a lock and the reason */
  lockedReason?: string;
  className?: string;
  error?: string | null;
}

function FieldShell({ label, hint, tag, lockedReason, className, error, id, children }: BaseProps & { id: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex min-h-5 items-center justify-between gap-2">
        <label htmlFor={id} className="label flex items-center gap-1.5 text-ink-2">
          {lockedReason && <Lock className="h-3 w-3" aria-hidden />}
          {label}
        </label>
        {tag}
      </div>
      {children}
      {(error || hint || lockedReason) && (
        <p id={`${id}-hint`} className={cn("text-[11.5px] leading-snug", error ? "text-red" : "text-ink-3")}>
          {error ?? lockedReason ?? hint}
        </p>
      )}
    </div>
  );
}

const inputCls =
  "h-10 w-full min-w-0 rounded-[3px] border border-line-2 bg-surface-2 px-3 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-4 hover:border-line-3 focus:border-acid/70 focus:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-55";

/** Number input that keeps the user's text while typing and reports a parsed number (or null). */
export function NumberField({
  value,
  onChange,
  prefix,
  suffix,
  step = 1,
  min,
  max,
  ...base
}: BaseProps & {
  value: number | null;
  onChange: (v: number | null) => void;
  prefix?: string;
  suffix?: string;
  step?: number;
  min?: number;
  max?: number;
}) {
  const id = useId();
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => {
    setText((t) => (Number(t) === value ? t : value == null ? "" : String(value)));
  }, [value]);
  return (
    <FieldShell {...base} id={id}>
      <div className="relative flex items-center">
        {prefix && <span className="pointer-events-none absolute left-3 text-[14px] text-ink-3">{prefix}</span>}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          className={cn(inputCls, "num", prefix && "pl-7", suffix && "pr-10")}
          value={text}
          step={step}
          min={min}
          max={max}
          disabled={base.disabled || !!base.lockedReason}
          aria-invalid={!!base.error || undefined}
          aria-describedby={base.hint || base.error || base.lockedReason ? `${id}-hint` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const n = e.target.value === "" ? null : Number(e.target.value);
            onChange(n !== null && Number.isFinite(n) ? n : null);
          }}
        />
        {suffix && <span className="pointer-events-none absolute right-3 text-[12px] text-ink-3">{suffix}</span>}
      </div>
    </FieldShell>
  );
}

export function DateField({ value, onChange, min, max, ...base }: BaseProps & { value: string; onChange: (v: string) => void; min?: string; max?: string }) {
  const id = useId();
  return (
    <FieldShell {...base} id={id}>
      <input
        id={id}
        type="date"
        className={cn(inputCls, "num")}
        value={value}
        min={min}
        max={max}
        disabled={base.disabled || !!base.lockedReason}
        aria-describedby={base.hint || base.error || base.lockedReason ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </FieldShell>
  );
}

/** Slider with its value; `display` formats the number shown next to the label. */
export function RangeField({
  value,
  onChange,
  min,
  max,
  step,
  display,
  ...base
}: BaseProps & { value: number; onChange: (v: number) => void; min: number; max: number; step: number; display: (v: number) => string }) {
  const id = useId();
  const fill = ((value - min) / (max - min || 1)) * 100;
  return (
    <FieldShell {...base} id={id} tag={<span className="num text-[13px] font-semibold text-ink">{display(value)}</span>}>
      <input
        id={id}
        type="range"
        className="range"
        style={{ "--fill": `${fill}%` } as React.CSSProperties}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={base.disabled || !!base.lockedReason}
        aria-valuetext={display(value)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </FieldShell>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors duration-200",
          checked ? "border-acid bg-acid/25" : "border-line-3 bg-surface-3",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full transition-[left,background-color] duration-200 ease-[cubic-bezier(.23,1,.32,1)]",
            checked ? "left-[18px] bg-acid" : "left-[2px] bg-ink-3",
          )}
        />
      </button>
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-[13px] font-semibold text-ink">{label}</span>
        {description && <span className="block text-[12px] leading-snug text-ink-3">{description}</span>}
      </label>
    </div>
  );
}

/** Segmented control (single choice). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "sm",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
  size?: "xs" | "sm";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[3px] border border-line-2 bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-[2px] font-mono uppercase tracking-[0.08em] transition-colors",
            size === "xs" ? "h-6 px-2 text-[10px]" : "h-7 px-2.5 text-[10.5px]",
            value === o.value ? "bg-ink text-black" : "text-ink-3 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
