"use client";

/**
 * App state: server resources fetched from the API plus a little UI state. No business rule is recomputed here:
 * the backend owns ranking, allocation, simulation and outcomes; the store only fetches, caches and sequences calls.
 */
import { useSyncExternalStore } from "react";
import { api, toApiError, type ApiError } from "./api";
import { fmtEur } from "./format";
import type {
  AdvanceResult,
  Allocations,
  CampaignPatch,
  CampaignState,
  Country,
  CountryPatch,
  Discovery,
  SocialDiscovery,
  FactorWeightsPct,
  Intel,
  LiveRanking,
  OutreachResult,
  OutreachVariant,
  Performance,
  RankingHistory,
  Recommendation,
  Sources,
  StoredRanking,
  StrategyResult,
} from "./types";

export interface Res<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
}
const idle = <T>(): Res<T> => ({ data: null, error: null, loading: false });

export type PanelTab = "overview" | "budget" | "music" | "creators" | "strategy";
export type Busy = false | "advance" | "confirm" | "reset" | "config";

export interface Toast {
  id: number;
  tone: "ok" | "error" | "info";
  title: string;
  body?: string;
}

export interface Draft {
  week: number;
  amounts: Record<string, number>;
  /** where the numbers came from; MANUAL once edited */
  origin: "RECOMMENDED" | "CONFIRMED" | "MANUAL";
}

export interface OutreachEntry extends Res<OutreachResult> {
  text: string | null;
}

export interface State {
  booted: boolean;
  campaign: Res<CampaignState>;
  ranking: Res<LiveRanking>;
  /** stored snapshot of the current week: week-over-week movement */
  snapshot: Res<StoredRanking>;
  history: Res<RankingHistory>;
  performance: Res<Performance>;
  allocations: Res<Allocations>;
  recommendation: Res<Recommendation>;
  sources: Res<Sources>;
  countries: Res<Country[]>;
  intel: Record<string, Res<Intel>>;
  discovery: Record<string, Res<Discovery>>;
  social: Record<string, Res<SocialDiscovery>>; // TikTok/Instagram, AI_ESTIMATED
  outreach: Record<string, OutreachEntry>; // key `${creatorId}:${variant}`
  strategy: Record<string, Res<StrategyResult>>;
  sim: { busy: Busy; playing: boolean; autoConfirm: boolean; last: AdvanceResult | null; lastError: ApiError | null };
  draft: Draft | null;
  summaryWeek: number | null;
  selected: string | null;
  panelTab: PanelTab;
  toasts: Toast[];
}

const initial: State = {
  booted: false,
  campaign: idle(),
  ranking: idle(),
  snapshot: idle(),
  history: idle(),
  performance: idle(),
  allocations: idle(),
  recommendation: idle(),
  sources: idle(),
  countries: idle(),
  intel: {},
  discovery: {},
  social: {},
  outreach: {},
  strategy: {},
  sim: { busy: false, playing: false, autoConfirm: false, last: null, lastError: null },
  draft: null,
  summaryWeek: null,
  selected: null,
  panelTab: "overview",
  toasts: [],
};

let state: State = initial;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<State> | ((s: State) => Partial<State>)) => {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  emit();
};
const setSim = (patch: Partial<State["sim"]>) => set((s) => ({ sim: { ...s.sim, ...patch } }));
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const getState = () => state;

/** Selectors must return stored references or primitives (derive objects with useMemo in the component). */
export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(initial),
  );
}

type ResKey = { [K in keyof State]: State[K] extends Res<infer _> ? K : never }[keyof State];
type DataOf<K extends ResKey> = State[K] extends Res<infer T> ? T : never;

async function load<K extends ResKey>(key: K, fn: () => Promise<DataOf<K>>): Promise<DataOf<K> | null> {
  set((s) => ({ [key]: { ...(s[key] as Res<DataOf<K>>), loading: true } }) as Partial<State>);
  try {
    const data = await fn();
    set({ [key]: { data, error: null, loading: false } } as Partial<State>);
    return data;
  } catch (e) {
    const error = toApiError(e);
    set((s) => ({ [key]: { data: (s[key] as Res<DataOf<K>>).data, error, loading: false } }) as Partial<State>);
    return null;
  }
}

async function loadKeyed<T>(
  key: "intel" | "discovery" | "social" | "strategy",
  id: string,
  fn: () => Promise<T>,
): Promise<T | null> {
  const map = () => state[key] as Record<string, Res<T>>;
  set({ [key]: { ...map(), [id]: { data: map()[id]?.data ?? null, error: null, loading: true } } } as Partial<State>);
  try {
    const data = await fn();
    set({ [key]: { ...map(), [id]: { data, error: null, loading: false } } } as Partial<State>);
    return data;
  } catch (e) {
    const error = toApiError(e);
    set({ [key]: { ...map(), [id]: { data: map()[id]?.data ?? null, error, loading: false } } } as Partial<State>);
    return null;
  }
}

// ---------- toasts ----------

let toastId = 0;
export function toast(t: Omit<Toast, "id">) {
  const id = ++toastId;
  set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
  window.setTimeout(() => dismissToast(id), t.tone === "error" ? 9000 : 5000);
}
export const dismissToast = (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));

// ---------- draft allocation ----------

function seedDraft(force = false) {
  const next = state.campaign.data?.budget.nextWeek;
  if (!next) return set({ draft: null });
  const d = state.draft;
  if (!force && d && d.week === next.week && d.origin === "MANUAL") return; // keep unconfirmed edits
  const confirmed = state.allocations.data?.week === next.week ? state.allocations.data.confirmed : [];
  const rec = state.recommendation.data?.week === next.week ? state.recommendation.data.rows : [];
  const source = confirmed.length ? confirmed : rec;
  const amounts: Record<string, number> = {};
  for (const r of source) amounts[r.country.code] = r.amount;
  set({ draft: { week: next.week, amounts, origin: confirmed.length ? "CONFIRMED" : "RECOMMENDED" } });
}

// ---------- refresh ----------

let running: Promise<void> | null = null;
let queued: Promise<void> | null = null;

/** Serialised: a refresh requested while one runs is queued once, so callers always see data newer than their write. */
function refreshCore(): Promise<void> {
  if (!running) {
    running = doRefresh().finally(() => {
      running = null;
    });
    return running;
  }
  queued ??= running.then(() => {
    queued = null;
    return refreshCore();
  });
  return queued;
}

/**
 * Reloads everything that a simulation step or a configuration change can affect.
 * Order matters: the live ranking call creates the run when none exists, so it goes before parallel readers.
 */
async function doRefresh() {
  {
    const campaign = await load("campaign", () => api.campaign().then(keepUnsavedTarget));
    await load("ranking", api.ranking);
    const week = campaign?.calendar.currentWeek ?? 0;
    await Promise.all([
      load("history", api.history),
      load("performance", api.performance),
      week > 0 ? load("snapshot", () => api.rankingAt(week)) : Promise.resolve(set({ snapshot: idle() })),
      campaign?.budget.nextWeek ? load("recommendation", api.recommend) : Promise.resolve(set({ recommendation: idle() })),
    ]);
    await load("allocations", () => api.allocations());
    seedDraft();
    // country intelligence depends on ranking, allocation and performance: drop the cache, refetch what is open
    const open = state.selected;
    set({ intel: open && state.intel[open] ? { [open]: state.intel[open] } : {} });
    if (open) void loadKeyed("intel", open, () => api.intel(open));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function hasConfirmedForNext() {
  const next = state.campaign.data?.budget.nextWeek;
  const a = state.allocations.data;
  return !!next && !!a && a.week === next.week && a.confirmed.length > 0;
}

// ---------- actions ----------

let targetSave: ReturnType<typeof setTimeout> | undefined;
// a target typed but not yet stored: a refresh already in flight must not put the older server value back
let unsavedTarget: number | null = null;
function keepUnsavedTarget(c: CampaignState): CampaignState {
  return unsavedTarget === null ? c : { ...c, target: { ...c.target, tourists: unsavedTarget } };
}

export const actions = {
  /**
   * Foreign visitors target. campaign.target.tourists stays the one value every view reads: it updates at once,
   * and the backend (which stores it and derives targetProgress from it) is told after a short pause in typing.
   */
  setTouristTarget(tourists: number) {
    const c = state.campaign.data;
    if (!c || c.target.tourists === tourists) return;
    unsavedTarget = tourists;
    set({ campaign: { ...state.campaign, data: keepUnsavedTarget(c) } });
    clearTimeout(targetSave);
    targetSave = setTimeout(() => {
      api
        .patchCampaign({ touristTarget: tourists })
        .then(() => {
          if (unsavedTarget === tourists) unsavedTarget = null;
          return refreshCore();
        })
        .catch((e) => {
          if (unsavedTarget === tourists) unsavedTarget = null;
          toast({ tone: "error", title: "Target not saved", body: toApiError(e).message });
          return refreshCore(); // show the stored value again
        });
    }, 400);
  },
  async boot() {
    if (state.booted) return;
    set({ booted: true });
    void load("sources", api.sources);
    void load("countries", () => api.countries(true));
    await refreshCore();
  },

  refresh: refreshCore,

  async reloadSources() {
    await load("sources", api.sources);
  },

  // ---- selection / panel ----
  select(code: string | null) {
    set({ selected: code });
    if (code && !state.intel[code]?.data) void loadKeyed("intel", code, () => api.intel(code));
  },
  step(dir: 1 | -1) {
    const rows = state.ranking.data?.rows;
    if (!rows?.length || !state.selected) return;
    const i = rows.findIndex((r) => r.country.code === state.selected);
    const next = rows[(i + dir + rows.length) % rows.length];
    actions.select(next.country.code);
  },
  setPanelTab(tab: PanelTab) {
    set({ panelTab: tab });
  },
  loadIntel(code: string) {
    return loadKeyed("intel", code, () => api.intel(code));
  },

  // ---- allocation ----
  setDraftAmount(code: string, amount: number) {
    const d = state.draft;
    if (!d) return;
    set({ draft: { ...d, amounts: { ...d.amounts, [code]: Math.max(0, amount) }, origin: "MANUAL" } });
  },
  resetDraft() {
    const d = state.draft;
    const rec = state.recommendation.data;
    if (!d || !rec || rec.week !== d.week) return;
    const amounts: Record<string, number> = {};
    for (const r of rec.rows) amounts[r.country.code] = r.amount;
    set({ draft: { ...d, amounts, origin: "RECOMMENDED" } });
  },
  async confirmRecommended() {
    if (state.sim.busy) return false;
    setSim({ busy: "confirm" });
    try {
      const r = await api.confirm({ source: "RECOMMENDED" });
      set({ allocations: { data: { week: r.week, recommended: r.recommended, confirmed: r.confirmed }, error: null, loading: false } });
      seedDraft(true);
      toast({ tone: "ok", title: `Week ${r.week} allocation confirmed`, body: "Engine recommendation confirmed. Nothing is spent until you advance the week." });
      if (state.selected) void loadKeyed("intel", state.selected, () => api.intel(state.selected!));
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast({ tone: "error", title: "Allocation not confirmed", body: err.message });
      return false;
    } finally {
      setSim({ busy: false });
    }
  },
  async confirmDraft() {
    const d = state.draft;
    if (!d || state.sim.busy) return false;
    setSim({ busy: "confirm" });
    try {
      const r = await api.confirm({
        allocations: Object.entries(d.amounts).map(([countryCode, amount]) => ({ countryCode, amount: Math.round(amount * 100) / 100 })),
      });
      set({ allocations: { data: { week: r.week, recommended: r.recommended, confirmed: r.confirmed }, error: null, loading: false } });
      seedDraft(true);
      toast({
        tone: r.warnings.length ? "info" : "ok",
        title: `Week ${r.week} allocation confirmed`,
        body: r.warnings.length ? r.warnings.join(" · ") : `Allocated ${fmtEur(r.allocated)} of ${fmtEur(r.weekBudget)}.`,
      });
      if (state.selected) void loadKeyed("intel", state.selected, () => api.intel(state.selected!));
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast({ tone: "error", title: "Allocation not confirmed", body: err.message });
      return false;
    } finally {
      setSim({ busy: false });
    }
  },

  // ---- simulation ----
  setAutoConfirm(on: boolean) {
    setSim({ autoConfirm: on });
  },
  /** One week. A synchronous busy check plus the backend's own week guard make double clicks harmless. */
  async advance(): Promise<AdvanceResult | null> {
    if (state.sim.busy) return null;
    setSim({ busy: "advance", lastError: null });
    try {
      if (state.sim.autoConfirm && !hasConfirmedForNext()) await api.confirm({ source: "RECOMMENDED" });
      const result = await api.advance();
      setSim({ last: result });
      set({ summaryWeek: result.week });
      await refreshCore();
      if (result.campaignComplete) {
        setSim({ playing: false });
        toast({ tone: "info", title: "Campaign complete", body: `All ${result.totalWeeks} weeks simulated. Reset to run it again.` });
      }
      return result;
    } catch (e) {
      const err = toApiError(e);
      setSim({ lastError: err, playing: false });
      toast({ tone: "error", title: "Week not simulated", body: err.message });
      // the server may have moved on (CONFLICT): resync instead of guessing
      if (err.code === "CONFLICT") await refreshCore();
      return null;
    } finally {
      setSim({ busy: false });
    }
  },
  async play() {
    if (state.sim.playing) return;
    setSim({ playing: true, lastError: null });
    while (state.sim.playing) {
      const r = await actions.advance();
      if (!r || r.campaignComplete) break;
      await sleep(1500); // time to read the movement
    }
    setSim({ playing: false });
  },
  pause() {
    setSim({ playing: false });
  },
  async reset() {
    if (state.sim.busy) return false;
    setSim({ playing: false, busy: "reset" });
    try {
      const r = await api.reset();
      setSim({ last: null, lastError: null });
      set({ summaryWeek: null, draft: null, intel: {}, strategy: {} });
      await refreshCore();
      toast({ tone: "ok", title: "Simulation reset", body: `New run at week 0 (seed ${r.seed}). The previous run is archived, not deleted.` });
      return true;
    } catch (e) {
      toast({ tone: "error", title: "Reset failed", body: toApiError(e).message });
      return false;
    } finally {
      setSim({ busy: false });
    }
  },
  showSummary(week: number | null) {
    set({ summaryWeek: week });
  },

  // ---- configuration ----
  async patchCampaign(patch: CampaignPatch): Promise<ApiError | null> {
    if (state.sim.busy) return null;
    setSim({ busy: "config" });
    try {
      const data = keepUnsavedTarget(await api.patchCampaign(patch));
      set({ campaign: { data, error: null, loading: false } });
      await refreshCore();
      return null;
    } catch (e) {
      return toApiError(e);
    } finally {
      setSim({ busy: false });
    }
  },
  async putWeights(w: FactorWeightsPct): Promise<ApiError | null> {
    if (state.sim.busy) return null;
    setSim({ busy: "config" });
    try {
      await api.putWeights(w);
      await refreshCore();
      return null;
    } catch (e) {
      return toApiError(e);
    } finally {
      setSim({ busy: false });
    }
  },
  async patchCountry(code: string, patch: CountryPatch): Promise<ApiError | null> {
    if (state.sim.busy) return null;
    setSim({ busy: "config" });
    try {
      await api.patchCountry(code, patch);
      await Promise.all([load("countries", () => api.countries(true)), refreshCore()]);
      return null;
    } catch (e) {
      return toApiError(e);
    } finally {
      setSim({ busy: false });
    }
  },

  // ---- intelligence ----
  discover(code: string, force = false) {
    return loadKeyed("discovery", code, () => api.discover(code, force));
  },
  discoverSocial(code: string, force = false) {
    return loadKeyed("social", code, () => api.discoverSocial(code, force));
  },
  async generateOutreach(creatorId: string, variant: OutreachVariant) {
    const key = `${creatorId}:${variant}`;
    const prev = state.outreach[key];
    set((s) => ({ outreach: { ...s.outreach, [key]: { data: prev?.data ?? null, text: prev?.text ?? null, error: null, loading: true } } }));
    try {
      const data = await api.outreach(creatorId, variant);
      set((s) => ({
        outreach: { ...s.outreach, [key]: { data, text: `${data.subject}\n\n${data.message}`, error: null, loading: false } },
      }));
    } catch (e) {
      const error = toApiError(e);
      set((s) => ({ outreach: { ...s.outreach, [key]: { data: prev?.data ?? null, text: prev?.text ?? null, error, loading: false } } }));
    }
  },
  editOutreach(key: string, text: string) {
    const e = state.outreach[key];
    if (!e) return;
    set((s) => ({ outreach: { ...s.outreach, [key]: { ...e, text } } }));
  },
  async generateStrategy(code: string, lang: "en" | "ro") {
    const r = await loadKeyed("strategy", code, () => api.strategy(code, lang));
    if (r) toast({ tone: "ok", title: `${r.country.name} strategy ready`, body: "AI-written narrative on top of calculated numbers. Review before use." });
    return r;
  },
};
