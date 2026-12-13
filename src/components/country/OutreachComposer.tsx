"use client";

import { useState } from "react";
import { Check, Copy, Mail } from "lucide-react";
import { actions, useStore } from "@/lib/client/store";
import type { Creator, OutreachVariant } from "@/lib/client/types";
import { SourceTag } from "@/components/common/SourceTag";
import { Button } from "@/components/common/Button";
import { Segmented } from "@/components/common/Field";

// the backend's "detailed" variant is the professional, full proposal
const VARIANTS: { value: OutreachVariant; label: string }[] = [
  { value: "detailed", label: "Professional" },
  { value: "casual", label: "Casual" },
  { value: "short", label: "Short" },
];

/** Drafts a first-contact proposal. Editable, copyable, never sent by the app. */
export function OutreachComposer({ creator }: { creator: Creator }) {
  const [variant, setVariant] = useState<OutreachVariant>("detailed");
  const [copied, setCopied] = useState(false);
  const key = `${creator.id}:${variant}`;
  const entry = useStore((s) => s.outreach[key]);
  const data = entry?.data;

  const copy = async () => {
    if (!entry?.text) return;
    try {
      await navigator.clipboard.writeText(entry.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mt-4 rounded-[3px] border border-line-2 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Message style" value={variant} onChange={setVariant} options={VARIANTS} />
        <Button variant="primary" size="sm" loading={entry?.loading} onClick={() => void actions.generateOutreach(creator.id, variant)}>
          <Mail className="h-3.5 w-3.5" aria-hidden />
          {data ? "Regenerate" : "Generate outreach message"}
        </Button>
      </div>

      {entry?.error && <p className="mt-3 text-[12.5px] text-red">{entry.error.message}</p>}

      {data && entry.text !== null && (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <SourceTag status={data.status} label={data.generator === "LLM" ? "AI draft" : "Template"} />
            <span className="label">Language {data.language.toUpperCase()}</span>
            {data.model && <span className="label">{data.model}</span>}
            <span className="label text-ink-3">Not sent</span>
          </div>
          <label className="sr-only" htmlFor={`msg-${key}`}>
            Outreach message, editable
          </label>
          <textarea
            id={`msg-${key}`}
            value={entry.text}
            onChange={(e) => actions.editOutreach(key, e.target.value)}
            rows={Math.min(16, Math.max(7, entry.text.split("\n").length + 1))}
            className="w-full resize-y rounded-[3px] border border-line-2 bg-surface-2 p-3 text-[13.5px] leading-relaxed text-ink outline-none focus:border-acid/70"
          />
          {data.englishSummary && <p className="text-[12.5px] text-ink-2">English summary: {data.englishSummary}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] text-ink-3">{data.note}</p>
            <Button size="sm" variant="secondary" onClick={() => void copy()}>
              {copied ? <Check className="h-3.5 w-3.5 text-acid" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              {copied ? "Copied" : "Copy message"}
            </Button>
          </div>
        </div>
      )}
      {!data && !entry?.loading && (
        <p className="mt-3 text-[12.5px] text-ink-3">
          Drafts a personalised proposal in the creator&apos;s language. If the AI provider is unavailable, a localised template is used. You review, edit and send it
          yourself: nothing is sent from here.
        </p>
      )}
    </div>
  );
}
