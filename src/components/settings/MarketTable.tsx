"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import type { ApiError } from "@/lib/client/api";
import type { Country, CountryPatch } from "@/lib/client/types";
import { Flag } from "@/components/common/Flag";
import { SourceTag } from "@/components/common/SourceTag";
import { Button } from "@/components/common/Button";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorState, Skeleton } from "@/components/common/States";

interface RowDraft {
  cpa: number | null;
  potential: number | null;
  accessibility: number | null;
  lineupFit: number | null;
  minPct: number | null; // percent, null = campaign default
  maxPct: number | null;
}
const toDraft = (c: Country): RowDraft => ({
  cpa: c.cpa,
  potential: c.potential,
  accessibility: c.accessibility,
  lineupFit: c.lineupFit,
  minPct: c.minAllocationPct === null ? null : Math.round(c.minAllocationPct * 1000) / 10,
  maxPct: c.maxAllocationPct === null ? null : Math.round(c.maxAllocationPct * 1000) / 10,
});
function patchOf(c: Country, d: RowDraft): CountryPatch {
  const p: CountryPatch = {};
  const base = toDraft(c);
  if (d.cpa !== null && d.cpa !== base.cpa) p.cpa = d.cpa;
  if (d.potential !== null && d.potential !== base.potential) p.potential = d.potential;
  if (d.accessibility !== null && d.accessibility !== base.accessibility) p.accessibility = d.accessibility;
  if (d.lineupFit !== null && d.lineupFit !== base.lineupFit) p.lineupFit = d.lineupFit;
  if (d.minPct !== base.minPct) p.minAllocationPct = d.minPct === null ? null : d.minPct / 100;
  if (d.maxPct !== base.maxPct) p.maxAllocationPct = d.maxPct === null ? null : d.maxPct / 100;
  return p;
}

function Cell({
  value,
  onChange,
  label,
  min,
  max,
  step = 1,
  placeholder,
  width = "w-20",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  width?: string;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));
  useEffect(() => setText((t) => (t !== "" && Number(t) === value ? t : value === null ? "" : String(value))), [value]);
  return (
    <input
      aria-label={label}
      type="number"
      inputMode="decimal"
      value={text}
      min={min}
      max={max}
      step={step}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        const n = e.target.value === "" ? null : Number(e.target.value);
        onChange(n !== null && Number.isFinite(n) ? n : null);
      }}
      className={cn(
        "num h-8 rounded-[3px] border border-line-2 bg-surface-2 px-2 text-right text-[13px] text-ink outline-none placeholder:text-ink-4 hover:border-line-3 focus:border-acid/70",
        width,
      )}
    />
  );
}

/** Per-market reference data. Score and CPA edits become USER_PROVIDED on the server. */
export function MarketTable() {
  const countries = useStore((s) => s.countries);
  const campaign = useStore((s) => s.campaign.data);
  const busy = useStore((s) => s.sim.busy);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [errors, setErrors] = useState<Record<string, ApiError | null>>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [deactivate, setDeactivate] = useState<Country | null>(null);

  const list = countries.data ?? [];
  const draftOf = (c: Country) => drafts[c.code] ?? toDraft(c);
  const setField = (c: Country, k: keyof RowDraft, v: number | null) => setDrafts((d) => ({ ...d, [c.code]: { ...draftOf(c), [k]: v } }));

  const save = async (c: Country, patch: CountryPatch) => {
    const err = await actions.patchCountry(c.code, patch);
    setErrors((e) => ({ ...e, [c.code]: err }));
    if (!err) {
      setDrafts((d) => {
        const { [c.code]: _drop, ...rest } = d;
        return rest;
      });
      setSaved(c.code);
      setTimeout(() => setSaved((s) => (s === c.code ? null : s)), 1600);
    }
  };

  if (countries.error && !countries.data) return <ErrorState error={countries.error} title="Markets could not be loaded" />;
  if (!countries.data) return <Skeleton className="h-[420px]" />;
  const defMin = campaign ? Math.round(campaign.campaign.minAllocationPct * 1000) / 10 : null;
  const defMax = campaign ? Math.round(campaign.campaign.maxAllocationPct * 1000) / 10 : null;

  return (
    <div className="overflow-hidden rounded-[4px] border border-line bg-surface">
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-line-2 bg-surface-2">
              {["Market", "Fixed CPA €", "Potential", "Accessibility", "Line-up fit", "Min share %", "Max share %", "Status", ""].map((h, i) => (
                <th key={i} scope="col" className={cn("label px-3 py-2.5 font-normal first:pl-5", i > 0 && i < 7 && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const d = draftOf(c);
              const patch = patchOf(c, d);
              const dirty = Object.keys(patch).length > 0;
              const invalid =
                (d.cpa !== null && d.cpa <= 0) ||
                [d.potential, d.accessibility, d.lineupFit].some((v) => v !== null && (v < 0 || v > 100)) ||
                (d.minPct !== null && d.maxPct !== null && d.minPct > d.maxPct);
              return (
                <tr key={c.code} className={cn("border-b border-line align-middle last:border-b-0", !c.active && "opacity-55")}>
                  <th scope="row" className="py-2.5 pl-5 pr-3 font-normal">
                    <span className="flex items-center gap-2.5">
                      <Flag code={c.code} className="w-6" />
                      <span>
                        <span className="block font-semibold text-ink">{c.name}</span>
                        <span className="label">
                          {c.code} · {c.language}
                        </span>
                      </span>
                    </span>
                  </th>
                  <td className="px-3 py-2 text-right">
                    <div className="flex flex-col items-end gap-1">
                      <Cell label={`${c.name} CPA`} value={d.cpa} onChange={(v) => setField(c, "cpa", v)} min={1} step={0.5} />
                      <SourceTag status={c.cpaStatus} className="scale-90" />
                    </div>
                  </td>
                  {(["potential", "accessibility", "lineupFit"] as const).map((k) => (
                    <td key={k} className="px-3 py-2 text-right">
                      <Cell label={`${c.name} ${k}`} value={d[k]} onChange={(v) => setField(c, k, v)} min={0} max={100} width="w-16" />
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">
                    <Cell label={`${c.name} minimum share`} value={d.minPct} onChange={(v) => setField(c, "minPct", v)} min={0} max={100} step={0.5} placeholder={defMin !== null ? `${defMin}` : "default"} width="w-16" />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Cell label={`${c.name} maximum share`} value={d.maxPct} onChange={(v) => setField(c, "maxPct", v)} min={0} max={100} step={0.5} placeholder={defMax !== null ? `${defMax}` : "default"} width="w-16" />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-col items-start gap-1">
                      <SourceTag status={c.scoreStatus} />
                      <button
                        type="button"
                        className="text-[11.5px] text-ink-3 underline underline-offset-4 hover:text-ink disabled:opacity-50"
                        disabled={!!busy}
                        onClick={() => (c.active ? setDeactivate(c) : void save(c, { active: true }))}
                      >
                        {c.active ? "Active · remove" : "Inactive · restore"}
                      </button>
                    </div>
                  </td>
                  <td className="py-2 pl-3 pr-5 text-right">
                    <div className="flex flex-col items-end gap-1">
                      {saved === c.code && !dirty ? (
                        <span className="label flex items-center gap-1 text-acid">
                          <Check className="h-3.5 w-3.5" aria-hidden /> Saved
                        </span>
                      ) : (
                        <Button size="xs" variant={dirty ? "primary" : "ghost"} disabled={!dirty || invalid || !!busy} onClick={() => void save(c, patch)}>
                          Save
                        </Button>
                      )}
                      {dirty && (
                        <button
                          type="button"
                          className="text-[11px] text-ink-3 hover:text-ink"
                          onClick={() =>
                            setDrafts((x) => {
                              const { [c.code]: _drop, ...rest } = x;
                              return rest;
                            })
                          }
                        >
                          Undo
                        </button>
                      )}
                      {errors[c.code] && <span className="max-w-[160px] text-right text-[11px] text-red">{errors[c.code]!.message}</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-[12px] text-ink-3">
        Empty share cells use the campaign defaults ({defMin ?? "—"}% – {defMax ?? "—"}%). Edited CPAs and scores are stored as user input; the simulation
        itself never changes a CPA.
      </p>
      <ConfirmDialog
        open={!!deactivate}
        tone="danger"
        title={`Remove ${deactivate?.name ?? ""}?`}
        confirmLabel="Remove from ranking"
        busy={busy === "config"}
        onCancel={() => setDeactivate(null)}
        onConfirm={async () => {
          if (deactivate) await save(deactivate, { active: false });
          setDeactivate(null);
        }}
      >
        The market leaves the ranking and gets no allocation from the next recommendation on. Its data and history are kept; you can restore it here.
      </ConfirmDialog>
    </div>
  );
}
