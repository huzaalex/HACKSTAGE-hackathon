import { cn } from "@/lib/utils";

/** Provenance label. Every number in the app carries one, so simulated or estimated values never pass as fact. */
const META: Record<string, { label: string; tone: string; title: string }> = {
  VERIFIED_API: { label: "Verified API", tone: "text-cyan border-cyan/35", title: "Retrieved from an official API, with a retrieval time." },
  USER_PROVIDED: { label: "User input", tone: "text-gold border-gold/35", title: "Entered or supplied by the team. Editable." },
  CALCULATED: { label: "Calculated", tone: "text-ink-2 border-line-2", title: "Derived by a documented formula from other data." },
  AI_ESTIMATED: { label: "AI estimate", tone: "text-magenta border-magenta/40", title: "Estimated by an AI model or analyst judgement. Not measured." },
  SIMULATED: { label: "Simulated", tone: "text-ink-2 border-line-2 hatch", title: "Demonstration data. Not real-world results." },
};

export function SourceTag({ status, className, label }: { status: string | null | undefined; className?: string; label?: string }) {
  const m = (status && META[status]) || { label: status ?? "Unknown", tone: "text-ink-3 border-line-2", title: "Unknown provenance" };
  return (
    <span
      title={m.title}
      className={cn(
        "label inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[3px] border px-1.5 py-[3px] leading-none",
        m.tone,
        className,
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {label ?? m.label}
    </span>
  );
}

export const provenanceLabel = (status: string) => META[status]?.label ?? status;
