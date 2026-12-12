/** Typed client for the Stream-Snipe API ({ ok, data } / { ok: false, error } envelope). */
import type {
  AdvanceResult,
  Allocations,
  CampaignPatch,
  CampaignState,
  ConfirmInput,
  ConfirmResult,
  Country,
  CountryPatch,
  Discovery,
  SocialDiscovery,
  DurationPreview,
  FactorWeightsPct,
  Intel,
  LiveRanking,
  OutreachHistory,
  OutreachResult,
  OutreachVariant,
  Performance,
  RankingHistory,
  Recommendation,
  ResetResult,
  Sources,
  StoredRanking,
  StoredStrategy,
  StrategyResult,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
    readonly details: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const toApiError = (e: unknown): ApiError =>
  e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : "Unexpected error", "CLIENT", 0);

type Method = "GET" | "POST" | "PATCH" | "PUT";

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Cannot reach the Stream-Snipe API. Is the server running?", "NETWORK", 0);
  }
  let payload: { ok?: boolean; data?: T; error?: { code?: string; message?: string; details?: unknown } } | null = null;
  try {
    payload = await res.json();
  } catch {
    throw new ApiError(`Unexpected response from the API (HTTP ${res.status})`, "BAD_RESPONSE", res.status);
  }
  if (!res.ok || !payload?.ok)
    throw new ApiError(
      payload?.error?.message ?? `Request failed (HTTP ${res.status})`,
      payload?.error?.code ?? `HTTP_${res.status}`,
      res.status,
      payload?.error?.details ?? null,
    );
  return payload.data as T;
}

const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const api = {
  campaign: () => request<CampaignState>("GET", "/campaign"),
  patchCampaign: (patch: CampaignPatch) => request<CampaignState>("PATCH", "/campaign", patch),
  duration: (q: { startDate?: string; endDate?: string; totalBudget?: number; weeklyBudget?: number }) =>
    request<DurationPreview>("GET", `/campaign/duration${qs(q)}`),
  putWeights: (w: FactorWeightsPct) => request<FactorWeightsPct>("PUT", "/config/weights", w),

  ranking: () => request<LiveRanking>("GET", "/rankings"),
  rankingAt: (week: number) => request<StoredRanking>("GET", `/rankings${qs({ week })}`),
  history: () => request<RankingHistory>("GET", "/rankings/history"),

  performance: () => request<Performance>("GET", "/performance"),
  allocations: (week?: number) => request<Allocations>("GET", `/allocations${qs({ week })}`),
  recommend: () => request<Recommendation>("POST", "/allocations/recommend"),
  confirm: (input: ConfirmInput) => request<ConfirmResult>("POST", "/allocations/confirm", input),
  advance: () => request<AdvanceResult>("POST", "/simulation/advance"),
  reset: () => request<ResetResult>("POST", "/simulation/reset", {}),

  countries: (includeInactive = false) => request<Country[]>("GET", `/countries${includeInactive ? "?includeInactive=true" : ""}`),
  patchCountry: (code: string, patch: CountryPatch) => request<Country>("PATCH", `/countries/${code}`, patch),
  intel: (code: string) => request<Intel>("GET", `/countries/${code}/intelligence`),

  discover: (country: string, force = false) =>
    request<Discovery>("POST", "/creators/discover", force ? { country, force: true } : { country }),
  discoverSocial: (country: string, force = false) =>
    request<SocialDiscovery>("POST", "/creators/social", force ? { country, force: true } : { country }),
  outreach: (creatorId: string, variant: OutreachVariant) =>
    request<OutreachResult>("POST", `/creators/${creatorId}/outreach`, { variant }),
  outreachHistory: (creatorId: string) => request<OutreachHistory>("GET", `/creators/${creatorId}/outreach`),

  strategy: (country: string, explanationLanguage: "en" | "ro") =>
    request<StrategyResult>("POST", "/strategy", { country, explanationLanguage }),
  strategies: (country: string) => request<StoredStrategy[]>("GET", `/strategy${qs({ country })}`),

  sources: () => request<Sources>("GET", "/sources"),
};
