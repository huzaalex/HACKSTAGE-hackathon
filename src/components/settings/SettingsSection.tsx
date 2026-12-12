"use client";

import { useEffect, useState } from "react";
import { Lock, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { actions, getState, toast, useStore } from "@/lib/client/store";
import type { ApiError } from "@/lib/client/api";
import type { CampaignPatch, CampaignState } from "@/lib/client/types";
import { fmtDate, fmtDateTime, fmtEur, fmtInt, fmtPct, pad2 } from "@/lib/client/format";
import { Section } from "@/components/common/Section";
import { SourceTag } from "@/components/common/SourceTag";
import { Button } from "@/components/common/Button";
import { NumberField } from "@/components/common/Field";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Skeleton } from "@/components/common/States";
import { MarketTable } from "./MarketTable";

function Panel({ title, tag, children, className }: { title: string; tag?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-[4px] border border-line bg-surface", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <h3 className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-ink">{title}</h3>
        {tag}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function Row({ label, value, fixed, note }: { label: string; value: React.ReactNode; fixed?: boolean; note?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <dt className="flex items-center gap-2 text-[13px] text-ink-2">
        {fixed ? <Lock className="h-3.5 w-3.5 text-ink-4" aria-label="Fixed" /> : <Pencil className="h-3.5 w-3.5 text-ink-4" aria-label="Editable" />}
        {label}
      </dt>
      <dd className="text-right">
        <span className="num text-[13.5px] font-semibold text-ink">{value}</span>
        {note && <span className="block text-[11.5px] text-ink-3">{note}</span>}
      </dd>
    </div>
  );
}

interface Engine {
  minAllocationPct: number | null;
  maxAllocationPct: number | null;
  allocationAlphaStart: number | null;
  allocationAlphaEnd: number | null;
  allocationCpaBeta: number | null;
  weeklyNoise: number | null;
  countryBias: number | null;
  seed: number | null;
}
const engineOf = (c: CampaignState): Engine => ({
  minAllocationPct: Math.round(c.campaign.minAllocationPct * 1000) / 10,
  maxAllocationPct: Math.round(c.campaign.maxAllocationPct * 1000) / 10,
  allocationAlphaStart: c.campaign.allocationAlphaStart,
  allocationAlphaEnd: c.campaign.allocationAlphaEnd,
  allocationCpaBeta: c.campaign.allocationCpaBeta,
  weeklyNoise: Math.round(c.campaign.weeklyNoise * 100),
  countryBias: Math.round(c.campaign.countryBias * 100),
  seed: c.campaign.seed,
});

function EngineForm({ c }: { c: CampaignState }) {
  const busy = useStore((s) => s.sim.busy);
  const [f, setF] = useState<Engine>(() => engineOf(c));
  const [error, setError] = useState<ApiError | null>(null);
  const base = engineOf(c);
  const patch: CampaignPatch = {};
  if (f.minAllocationPct !== null && f.minAllocationPct !== base.minAllocationPct) patch.minAllocationPct = f.minAllocationPct / 100;
  if (f.maxAllocationPct !== null && f.maxAllocationPct !== base.maxAllocationPct) patch.maxAllocationPct = f.maxAllocationPct / 100;
  if (f.allocationAlphaStart !== null && f.allocationAlphaStart !== base.allocationAlphaStart) patch.allocationAlphaStart = f.allocationAlphaStart;
  if (f.allocationAlphaEnd !== null && f.allocationAlphaEnd !== base.allocationAlphaEnd) patch.allocationAlphaEnd = f.allocationAlphaEnd;
  if (f.allocationCpaBeta !== null && f.allocationCpaBeta !== base.allocationCpaBeta) patch.allocationCpaBeta = f.allocationCpaBeta;
  if (f.weeklyNoise !== null && f.weeklyNoise !== base.weeklyNoise) patch.weeklyNoise = f.weeklyNoise / 100;
  if (f.countryBias !== null && f.countryBias !== base.countryBias) patch.countryBias = f.countryBias / 100;
  if (f.seed !== null && f.seed !== base.seed) patch.seed = Math.trunc(f.seed);
  const dirty = Object.keys(patch).length > 0;
  useEffect(() => {
    if (!dirty) setF(engineOf(c));
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof Engine) => (v: number | null) => setF((x) => ({ ...x, [k]: v }));

  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="label mb-3 text-ink">Budget limits per market (defaults)</legend>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Minimum share" suffix="%" step={0.5} min={0} max={100} value={f.minAllocationPct} onChange={set("minAllocationPct")} hint="Every active market gets at least this" />
          <NumberField label="Maximum share" suffix="%" step={0.5} min={0} max={100} value={f.maxAllocationPct} onChange={set("maxAllocationPct")} hint="No market gets more than this" />
        </div>
      </fieldset>
      <fieldset>
        <legend className="label mb-3 text-ink">Allocation engine</legend>
        <div className="grid grid-cols-3 gap-3">
          <NumberField label="Alpha, start" step={0.1} min={0} max={5} value={f.allocationAlphaStart} onChange={set("allocationAlphaStart")} />
          <NumberField label="Alpha, end" step={0.1} min={0} max={5} value={f.allocationAlphaEnd} onChange={set("allocationAlphaEnd")} />
          <NumberField label="CPA beta" step={0.1} min={0} max={3} value={f.allocationCpaBeta} onChange={set("allocationCpaBeta")} />
        </div>
        <p className="mt-2 text-[12px] text-ink-3">Higher alpha concentrates budget on top-scored markets (it grows from start to end); higher beta favours cheap CPAs.</p>
      </fieldset>
      <fieldset>
        <legend className="label mb-3 flex items-center gap-2 text-ink">
          Simulation engine <SourceTag status="SIMULATED" />
        </legend>
        <div className="grid grid-cols-3 gap-3">
          <NumberField label="Weekly noise" suffix="±%" step={1} min={0} max={90} value={f.weeklyNoise} onChange={set("weeklyNoise")} />
          <NumberField label="Market bias" suffix="±%" step={1} min={0} max={90} value={f.countryBias} onChange={set("countryBias")} />
          <NumberField label="Seed" step={1} value={f.seed} onChange={set("seed")} hint="Used from the next reset" />
        </div>
        <p className="mt-2 text-[12px] text-ink-3">The market response is seeded and repeatable: the same seed and inputs always give the same run.</p>
      </fieldset>
      {error && (
        <p role="alert" className="text-[12.5px] text-red">
          {error.message} ({error.code})
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          disabled={!dirty || !!busy}
          loading={busy === "config"}
          onClick={async () => {
            setError(null);
            const err = await actions.patchCampaign(patch);
            if (err) return setError(err);
            const fresh = getState().campaign.data;
            if (fresh) setF(engineOf(fresh));
            toast({ tone: "ok", title: "Engine settings saved", body: "The recommendation was recalculated." });
          }}
        >
          Save engine settings
        </Button>
        <Button variant="ghost" disabled={!dirty || !!busy} onClick={() => setF(engineOf(c))}>
          Discard
        </Button>
      </div>
    </div>
  );
}

export function SettingsSection() {
  const c = useStore((s) => s.campaign.data);
  const campaignError = useStore((s) => s.campaign.error);
  const sources = useStore((s) => s.sources);
  const busy = useStore((s) => s.sim.busy);
  const [confirmReset, setConfirmReset] = useState(false);
  const integ = sources.data?.integrations;

  return (
    <Section
      id="settings"
      index="05"
      kicker="Settings"
      title="Configuration and data sources"
      lede={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <Pencil className="h-3.5 w-3.5" aria-hidden /> editable
          </span>
          <span className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" aria-hidden /> fixed by the brief or the running simulation
          </span>
          <span>Every saved change is validated and recalculated by the backend.</span>
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel title="Campaign configuration" tag={<SourceTag status="USER_PROVIDED" />}>
          {c ? (
            <>
              <dl>
                <Row label="Foreign visitors target" value={fmtInt(c.target.tourists)} note="Edit in Campaign setup" />
                <Row label="Deadline" value={fmtDate(c.target.deadline)} fixed note="Festival date" />
                <Row label="Campaign" value={`${fmtDate(c.calendar.startDate)} → ${fmtDate(c.calendar.endDate)}`} note={`${c.calendar.totalWeeks} weeks${c.calendar.currentWeek > 0 ? " · start frozen" : ""}`} />
                <Row label="Total budget" value={fmtEur(c.budget.totalBudget)} note={`${fmtEur(c.budget.weeklyBudget, 2)} / full week`} />
                <Row label="Strategic weights" value={`${c.campaign.factorWeightsPct.potential} / ${c.campaign.factorWeightsPct.accessibility} / ${c.campaign.factorWeightsPct.lineupFit}`} note="Potential / access / line-up fit %" />
                <Row label="Strategy → performance" value={`${fmtPct(c.campaign.strategicWeightStart, 0)} → ${fmtPct(c.campaign.strategicWeightEnd, 0)}`} note="Strategic share, start → end" />
                <Row label="Tourist attribution" value={fmtPct(c.campaign.assumptions.touristShare, 0)} note="Assumption" />
                <Row label="Revenue per acquisition" value={fmtEur(c.campaign.assumptions.revenuePerVisitor)} note={`+ ${fmtEur(c.campaign.assumptions.extraRevenuePerTourist)} per tourist · assumption`} />
              </dl>
              <a href="#simulator" className="mt-4 inline-block text-[12.5px] text-ink-2 underline decoration-line-3 underline-offset-4 hover:text-ink">
                Edit budget, dates, weights and assumptions in the simulator
              </a>
            </>
          ) : (
            <Skeleton className="h-64" />
          )}
        </Panel>

        <Panel title="Engine and limits" tag={<SourceTag status="USER_PROVIDED" />}>
          {c ? <EngineForm c={c} /> : <Skeleton className="h-64" />}
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title="API connection status">
            <ul className="flex flex-col gap-3">
              {[
                {
                  name: "Stream-Snipe API",
                  ok: !campaignError || campaignError.code !== "NETWORK",
                  detail: campaignError?.code === "NETWORK" ? "Unreachable" : c ? `Connected · run ${c.run?.status.toLowerCase() ?? "not started"}` : "Connecting…",
                },
                {
                  name: "YouTube Data API v3",
                  ok: !!integ?.youtube.configured,
                  detail: integ ? (integ.youtube.configured ? "Key configured · live discovery with 24 h cache" : "No YOUTUBE_API_KEY · simulated creators shown") : "…",
                },
                {
                  name: `AI provider (${integ?.llm.provider ?? "…"})`,
                  ok: !!integ?.llm.configured,
                  detail: integ ? (integ.llm.configured ? `Configured · ${integ.llm.model}` : `No ${integ.llm.provider === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY"} · strategy disabled, outreach uses templates`) : "…",
                },
              ].map((s) => (
                <li key={s.name} className="flex items-start gap-3">
                  <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", s.ok ? "bg-acid" : "bg-gold")} />
                  <span>
                    <span className="block text-[13.5px] font-semibold text-ink">{s.name}</span>
                    <span className="block text-[12px] text-ink-3">{s.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="ghost" className="mt-4" onClick={() => void actions.reloadSources()}>
              Re-check
            </Button>
          </Panel>

          <Panel title="Danger zone">
            <p className="text-[13px] leading-relaxed text-ink-2">
              Reset archives the current run{c ? ` (week ${pad2(c.calendar.currentWeek)})` : ""} and starts again at week 00. Configuration, market data,
              creators and strategies are kept.
            </p>
            <Button variant="danger" className="mt-4" disabled={!!busy} onClick={() => setConfirmReset(true)}>
              Reset simulation
            </Button>
          </Panel>
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-ink">Market reference data</h3>
          <span className="flex gap-1.5">
            <SourceTag status="USER_PROVIDED" label="CPA from brief" />
            <SourceTag status="AI_ESTIMATED" label="Initial scores" />
          </span>
        </div>
        <MarketTable />
      </div>

      <div className="mt-6">
        <Panel title="Data sources">
          {sources.data ? (
            <ul className="grid gap-px overflow-hidden rounded-[3px] border border-line bg-line md:grid-cols-2">
              {sources.data.sources.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 bg-surface-2 p-4">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-ink">{s.name}</p>
                    <p className="label mt-1 truncate">{s.key}</p>
                    {s.description && <p className="mt-1 text-[12px] text-ink-3">{s.description}</p>}
                    <p className="mt-1 text-[12px] text-ink-3">{s.retrievedAt ? `Retrieved ${fmtDateTime(s.retrievedAt)}` : "No retrieval time"}</p>
                    {s.url && (
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[12px] text-ink-2 underline underline-offset-4 hover:text-ink">
                        Source link
                      </a>
                    )}
                  </div>
                  <SourceTag status={s.status} />
                </li>
              ))}
            </ul>
          ) : (
            <Skeleton className="h-32" />
          )}
          <p className="mt-4 text-[12px] leading-relaxed text-ink-3">
            Provenance labels used across the app: <SourceTag status="VERIFIED_API" /> <SourceTag status="USER_PROVIDED" /> <SourceTag status="CALCULATED" />{" "}
            <SourceTag status="AI_ESTIMATED" /> <SourceTag status="SIMULATED" />
          </p>
        </Panel>
      </div>

      <ConfirmDialog
        open={confirmReset}
        tone="danger"
        title="Reset the simulation?"
        confirmLabel="Reset to week 00"
        busy={busy === "reset"}
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          await actions.reset();
          setConfirmReset(false);
        }}
      >
        This archives the current run and starts a new one at week 00. Configuration and market data are kept; the archived run stays in the database.
      </ConfirmDialog>
    </Section>
  );
}
