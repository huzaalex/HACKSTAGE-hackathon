"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { actions, getState, toast, useStore } from "@/lib/client/store";
import { api, toApiError, type ApiError } from "@/lib/client/api";
import type { CampaignPatch, CampaignState, DurationPreview } from "@/lib/client/types";
import { useDebounced } from "@/lib/client/hooks";
import { fmtDate, fmtEur, fmtPct } from "@/lib/client/format";
import { Button } from "@/components/common/Button";
import { DateField, NumberField, RangeField, Segmented } from "@/components/common/Field";
import { SourceTag } from "@/components/common/SourceTag";

interface Form {
  budgetMode: "total" | "weekly";
  totalBudget: number | null;
  weeklyBudget: number | null;
  startDate: string;
  startIsDefault: boolean;
  endDate: string;
  potential: number;
  accessibility: number;
  lineupFit: number;
  strategicStart: number;
  strategicEnd: number;
  perfAcquisitions: number;
  perfTourists: number;
  perfRevenue: number;
  perfEfficiency: number;
  touristShare: number;
  revenuePerVisitor: number | null;
  extraRevenuePerTourist: number | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const pct100 = (f: number) => r2(f * 100);

function fromCampaign(c: CampaignState): Form {
  const k = c.campaign;
  return {
    budgetMode: "total",
    totalBudget: k.totalBudget,
    weeklyBudget: r2(c.budget.weeklyBudget),
    startDate: c.calendar.startDate,
    startIsDefault: k.startDateIsDefault,
    endDate: c.calendar.endDate,
    potential: k.factorWeightsPct.potential,
    accessibility: k.factorWeightsPct.accessibility,
    lineupFit: k.factorWeightsPct.lineupFit,
    strategicStart: pct100(k.strategicWeightStart),
    strategicEnd: pct100(k.strategicWeightEnd),
    perfAcquisitions: pct100(k.perfWeights.acquisitions),
    perfTourists: pct100(k.perfWeights.tourists),
    perfRevenue: pct100(k.perfWeights.revenue),
    perfEfficiency: pct100(k.perfWeights.efficiency),
    touristShare: pct100(k.assumptions.touristShare),
    revenuePerVisitor: k.assumptions.revenuePerVisitor,
    extraRevenuePerTourist: k.assumptions.extraRevenuePerTourist,
  };
}

/** Builds the PATCH from what actually changed; factor weights go to their own endpoint. */
function diff(f: Form, c: CampaignState) {
  const base = fromCampaign(c);
  const patch: CampaignPatch = {};
  if (f.budgetMode === "total" && f.totalBudget !== null && f.totalBudget !== base.totalBudget) patch.totalBudget = f.totalBudget;
  if (f.budgetMode === "weekly" && f.weeklyBudget !== null && f.weeklyBudget !== base.weeklyBudget) patch.weeklyBudget = f.weeklyBudget;
  if (f.startIsDefault !== base.startIsDefault || (!f.startIsDefault && f.startDate !== base.startDate)) patch.startDate = f.startIsDefault ? null : f.startDate;
  if (f.endDate !== base.endDate) patch.endDate = f.endDate;
  if (f.strategicStart !== base.strategicStart) patch.strategicWeightStart = f.strategicStart / 100;
  if (f.strategicEnd !== base.strategicEnd) patch.strategicWeightEnd = f.strategicEnd / 100;
  const perf = ["perfAcquisitions", "perfTourists", "perfRevenue", "perfEfficiency"] as const;
  if (perf.some((k) => f[k] !== base[k])) {
    patch.perfAcquisitionsWeight = f.perfAcquisitions / 100;
    patch.perfTouristsWeight = f.perfTourists / 100;
    patch.perfRevenueWeight = f.perfRevenue / 100;
    patch.perfEfficiencyWeight = f.perfEfficiency / 100;
  }
  if (f.touristShare !== base.touristShare) patch.touristShare = f.touristShare / 100;
  if (f.revenuePerVisitor !== null && f.revenuePerVisitor !== base.revenuePerVisitor) patch.revenuePerVisitor = f.revenuePerVisitor;
  if (f.extraRevenuePerTourist !== null && f.extraRevenuePerTourist !== base.extraRevenuePerTourist) patch.extraRevenuePerTourist = f.extraRevenuePerTourist;
  const weights =
    f.potential !== base.potential || f.accessibility !== base.accessibility || f.lineupFit !== base.lineupFit
      ? { potential: f.potential, accessibility: f.accessibility, lineupFit: f.lineupFit }
      : null;
  return { patch, weights, changed: Object.keys(patch).length > 0 || !!weights };
}

export function CampaignSetup() {
  const c = useStore((s) => s.campaign.data);
  const busy = useStore((s) => s.sim.busy);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [preview, setPreview] = useState<{ data: DurationPreview | null; error: ApiError | null }>({ data: null, error: null });

  const { changed, patch, weights } = useMemo(() => (form && c ? diff(form, c) : { changed: false, patch: {}, weights: null }), [form, c]);
  // reseed from the server whenever there are no local edits
  useEffect(() => {
    if (c && !changed) setForm(fromCampaign(c));
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = useDebounced(
    form
      ? {
          startDate: form.startIsDefault ? undefined : form.startDate,
          endDate: form.endDate,
          ...(form.budgetMode === "total" ? { totalBudget: form.totalBudget ?? undefined } : { weeklyBudget: form.weeklyBudget ?? undefined }),
        }
      : null,
    300,
  );
  const qKey = JSON.stringify(q);
  useEffect(() => {
    if (!q) return;
    let alive = true;
    api
      .duration(q)
      .then((data) => alive && setPreview({ data, error: null }))
      .catch((e) => alive && setPreview({ data: null, error: toApiError(e) }));
    return () => {
      alive = false;
    };
  }, [qKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c || !form) return <div className="skeleton h-[640px] rounded-[4px]" />;
  const started = c.calendar.currentWeek > 0;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const factorSum = r2(form.potential + form.accessibility + form.lineupFit);
  const perfSum = form.perfAcquisitions + form.perfTourists + form.perfRevenue + form.perfEfficiency;
  const invalid = Math.abs(factorSum - 100) > 0.5 ? `Strategic weights must add up to 100% (now ${factorSum}%).` : perfSum <= 0 ? "Performance weights cannot all be zero." : null;
  const pv = preview.data;
  const synced = pv?.budget;

  const apply = async () => {
    setError(null);
    let err: ApiError | null = null;
    if (Object.keys(patch).length) err = await actions.patchCampaign(patch);
    if (!err && weights) err = await actions.putWeights(weights);
    if (err) return setError(err);
    // the server normalises some inputs (performance weights): show what it stored
    const fresh = getState().campaign.data;
    if (fresh) setForm(fromCampaign(fresh));
    toast({ tone: "ok", title: "Campaign updated", body: "Ranking, recommendation and budgets were recalculated by the backend." });
  };

  return (
    <div className="rounded-[4px] border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5 sm:p-6">
        <div>
          <h3 className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-ink">Campaign setup</h3>
          <p className="mt-1.5 text-[12.5px] text-ink-3">Editable inputs. The backend recalculates the calendar, budgets and ranking on apply.</p>
        </div>
        <SourceTag status="USER_PROVIDED" />
      </div>

      <div className="flex flex-col gap-7 p-5 sm:p-6">
        <fieldset className="flex flex-col gap-4">
          <legend className="label mb-3 text-ink">Budget and calendar</legend>
          <Segmented
            label="Budget input"
            value={form.budgetMode}
            onChange={(v) => set("budgetMode", v)}
            options={[
              { value: "total", label: "Edit total" },
              { value: "weekly", label: "Edit weekly" },
            ]}
            size="xs"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {form.budgetMode === "total" ? (
              <>
                <NumberField label="Total budget" prefix="€" step={1000} min={0} value={form.totalBudget} onChange={(v) => set("totalBudget", v)} />
                <ReadOnly label="Weekly budget (synced)" value={synced ? fmtEur(synced.weeklyBudget, 2) : "…"} hint="Per full 7-day week" />
              </>
            ) : (
              <>
                <NumberField label="Weekly budget" prefix="€" step={100} min={0} value={form.weeklyBudget} onChange={(v) => set("weeklyBudget", v)} hint="Per full 7-day week" />
                <ReadOnly label="Total budget (synced)" value={synced ? fmtEur(synced.totalBudget, 2) : "…"} />
              </>
            )}
            <div className="flex flex-col gap-1.5">
              <DateField
                label="Start date"
                value={form.startDate}
                onChange={(v) => setForm((f) => (f ? { ...f, startDate: v, startIsDefault: false } : f))}
                lockedReason={started ? "Frozen once week 01 is simulated. Reset to change it." : undefined}
                hint={form.startIsDefault ? "Defaults to today" : undefined}
              />
              {!started && !form.startIsDefault && (
                <button type="button" className="self-start text-[11.5px] text-ink-3 underline underline-offset-4 hover:text-ink" onClick={() => set("startIsDefault", true)}>
                  Use today instead
                </button>
              )}
            </div>
            <DateField label="End date" value={form.endDate} onChange={(v) => set("endDate", v)} hint={`Festival deadline ${fmtDate(c.target.deadline)}`} />
          </div>
          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[3px] border border-line bg-line text-center">
            <ReadOnlyCell label="Weeks" value={pv ? String(pv.totalWeeks) : "…"} />
            <ReadOnlyCell label="Days" value={pv ? String(pv.totalDays) : "…"} />
            <ReadOnlyCell label="Remaining" value={`${c.budget.remainingWeeks} wks`} />
          </div>
          {pv?.finalWeekPartial && <p className="text-[12px] text-ink-3">The last week is partial ({pv.finalWeekDays} days) and gets a proportional budget.</p>}
          {preview.error && <p className="text-[12px] text-red">{preview.error.message}</p>}
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="label mb-3 text-ink">Strategic score weights</legend>
          <div className="grid grid-cols-3 gap-3">
            <NumberField label="Potential" suffix="%" step={5} min={0} max={100} value={form.potential} onChange={(v) => set("potential", v ?? 0)} />
            <NumberField label="Accessibility" suffix="%" step={5} min={0} max={100} value={form.accessibility} onChange={(v) => set("accessibility", v ?? 0)} />
            <NumberField label="Line-up fit" suffix="%" step={5} min={0} max={100} value={form.lineupFit} onChange={(v) => set("lineupFit", v ?? 0)} />
          </div>
          <p className={cn("text-[12px]", Math.abs(factorSum - 100) > 0.5 ? "text-red" : "text-ink-3")}>Sum {factorSum}% (must be 100%)</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <RangeField label="Strategic share at start" min={0} max={100} step={5} value={form.strategicStart} onChange={(v) => set("strategicStart", v)} display={(v) => `${v}%`} />
            <RangeField label="Strategic share at end" min={0} max={100} step={5} value={form.strategicEnd} onChange={(v) => set("strategicEnd", v)} display={(v) => `${v}%`} />
          </div>
          <p className="text-[12px] text-ink-3">The ranking blends strategy and performance; the strategic share moves linearly from the start value to the end value.</p>
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="label mb-3 text-ink">Performance score weights</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(
              [
                ["perfAcquisitions", "Acquisitions"],
                ["perfTourists", "Tourists"],
                ["perfRevenue", "Revenue"],
                ["perfEfficiency", "Efficiency (acq. per €)"],
              ] as const
            ).map(([k, label]) => (
              <RangeField
                key={k}
                label={label}
                min={0}
                max={100}
                step={5}
                value={form[k]}
                onChange={(v) => set(k, v)}
                display={(v) => (perfSum > 0 ? fmtPct(v / perfSum, 0) : "—")}
              />
            ))}
          </div>
          <p className="text-[12px] text-ink-3">Shown as normalised shares; the backend rescales them to sum to 1.</p>
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="label mb-3 flex items-center gap-2 text-ink">
            Assumptions <SourceTag status="USER_PROVIDED" label="Assumption" />
          </legend>
          <RangeField
            label="Tourist attribution (share of acquisitions who travel)"
            min={0}
            max={100}
            step={1}
            value={form.touristShare}
            onChange={(v) => set("touristShare", v)}
            display={(v) => `${v}%`}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumberField label="Revenue per acquisition" prefix="€" step={5} min={0} value={form.revenuePerVisitor} onChange={(v) => set("revenuePerVisitor", v)} />
            <NumberField label="Extra revenue per tourist" prefix="€" step={5} min={0} value={form.extraRevenuePerTourist} onChange={(v) => set("extraRevenuePerTourist", v)} hint="Travel spend on top, optional" />
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="rounded-[3px] border border-red/40 bg-red/[0.06] px-3 py-2 text-[12.5px] text-ink-2">
            <strong className="font-semibold text-red">Not applied.</strong> {error.message} <span className="label">({error.code})</span>
          </p>
        )}
        {invalid && <p className="text-[12.5px] text-red">{invalid}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!changed || !!invalid || !!busy} loading={busy === "config"} onClick={() => void apply()}>
            Apply changes
          </Button>
          <Button
            variant="ghost"
            disabled={!changed || !!busy}
            onClick={() => {
              setError(null);
              setForm(fromCampaign(c));
            }}
          >
            Discard
          </Button>
          {changed && <span className="label text-gold">Unsaved changes</span>}
        </div>
      </div>
    </div>
  );
}

function ReadOnly({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="label flex min-h-5 items-center text-ink-3">{label}</span>
      <span className="num flex h-10 items-center rounded-[3px] border border-dashed border-line-2 px-3 text-[14px] text-ink-2">{value}</span>
      {hint && <span className="text-[11.5px] text-ink-3">{hint}</span>}
    </div>
  );
}

function ReadOnlyCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface-2 px-3 py-2.5">
      <p className="label">{label}</p>
      <p className="num mt-1 text-[16px] font-semibold text-ink">{value}</p>
    </div>
  );
}
