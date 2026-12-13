/**
 * Client-side view of the API contracts. Types are derived from the backend services (type-only imports, erased
 * at build time) so the frontend cannot drift from the server. Dates arrive as ISO strings over JSON.
 * The few loosely typed JSON columns (stored ranking components, creator videos, saved strategies) are narrowed here.
 */
import type { z } from "zod";
import type { Country as CountryModel, DataSource as DataSourceModel } from "@prisma/client";
import type { campaignPatch, campaignState, previewDuration } from "@/lib/services/campaign";
import type { countryPatch } from "@/lib/services/countries";
import type {
  advanceWeek,
  confirmAllocations,
  getAllocations,
  liveRanking,
  performance as performanceFn,
  rankingHistory,
  recommendAllocations,
  resetSimulation,
  storedRanking,
} from "@/lib/services/simulation";
import type { countryIntelligence } from "@/lib/services/intelligence";
import type { discoverCreators, listCreators } from "@/lib/services/creators";
import type { discoverSocialCreators } from "@/lib/services/socialCreators";
import type { generateOutreach, listOutreach, OutreachVariant } from "@/lib/services/outreach";
import type { generateStrategy } from "@/lib/services/strategist";
import type { listArtists } from "@/lib/services/music";
import type { RankingRow } from "@/lib/domain/ranking";
import type { scoreCreator } from "@/lib/domain/creator-score";
import type { Provenance } from "@/lib/domain/provenance";

export type Jsonify<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Result<F extends (...args: any) => any> = Jsonify<Awaited<ReturnType<F>>>;

export type { Provenance, OutreachVariant };

// ---- campaign ----
export type CampaignState = Result<typeof campaignState>;
export type CampaignPatch = z.infer<typeof campaignPatch>;
export type DurationPreview = Result<typeof previewDuration>;
export type FactorWeightsPct = CampaignState["campaign"]["factorWeightsPct"];

// ---- rankings ----
export type LiveRanking = Result<typeof liveRanking>;
export type LiveRow = LiveRanking["rows"][number];
type StoredRankingRaw = Result<typeof storedRanking>;
export type StoredRow = Omit<StoredRankingRaw["rows"][number], "components"> & { components: Jsonify<RankingRow["components"]> };
export type StoredRanking = Omit<StoredRankingRaw, "rows"> & { rows: StoredRow[] };
export type RankingHistory = { ranks: ({ week: number } & Record<string, number>)[]; scores: ({ week: number } & Record<string, number>)[] };
export type MovementCause = RankingRow["movementCause"];

// ---- allocations & simulation ----
export type Recommendation = Result<typeof recommendAllocations>;
export type RecommendationRow = Recommendation["rows"][number];
export type Allocations = Result<typeof getAllocations>;
export type AllocationRecord = Allocations["confirmed"][number];
export type ConfirmResult = Result<typeof confirmAllocations>;
export type ConfirmInput = { source: "RECOMMENDED" } | { allocations: { countryCode: string; amount: number }[] };
export type AdvanceResult = Result<typeof advanceWeek>;
export type ResetResult = Result<typeof resetSimulation>;
export type Performance = Result<typeof performanceFn>;
export type PerformanceRow = Performance["rows"][number];
export type WeeklyTotals = Performance["weekly"][number];

// ---- markets ----
export type Country = Jsonify<CountryModel>;
export type CountryPatch = z.infer<typeof countryPatch>;
export type DataSource = Jsonify<DataSourceModel>;
export type Sources = {
  sources: DataSource[];
  integrations: {
    youtube: { configured: boolean };
    social: { configured: boolean };
    llm: { provider: "anthropic" | "gemini"; configured: boolean; model: string | null };
  };
};

// ---- music ----
export type Artist = Result<typeof listArtists>["artists"][number];

// ---- creators ----
export type RecentVideo = { title: string; views: number | null; likes: number | null; comments: number | null; publishedAt: string | null };
export type CreatorExplanation = ReturnType<typeof scoreCreator>["explanation"];
type CreatorRaw = Result<typeof listCreators>[number];
export type Creator = Omit<CreatorRaw, "verified" | "calculated"> & {
  verified: Omit<CreatorRaw["verified"], "recentVideos"> & { recentVideos: RecentVideo[] };
  calculated: Omit<CreatorRaw["calculated"], "explanation"> & { explanation: Partial<CreatorExplanation> };
};
type DiscoveryRaw = Result<typeof discoverCreators>;
export type Discovery = Omit<DiscoveryRaw, "creators"> & { creators: Creator[] };
export type DiscoveryMode = DiscoveryRaw["mode"];
type SocialRaw = Result<typeof discoverSocialCreators>;
export type SocialDiscovery = Omit<SocialRaw, "creators"> & { creators: Creator[] };
export type SocialMode = SocialRaw["mode"];

// ---- outreach ----
export type OutreachResult = Result<typeof generateOutreach>;
export type OutreachHistory = Result<typeof listOutreach>;

// ---- strategy ----
export type StrategyResult = Result<typeof generateStrategy>;
/** GET /api/strategy returns saved documents: the same content plus model and status. */
export type StoredStrategy = StrategyResult & { model: string; status: string };

// ---- country intelligence ----
type IntelRaw = Result<typeof countryIntelligence>;
export type Intel = Omit<IntelRaw, "creators" | "latestStrategy"> & { creators: Creator[]; latestStrategy: StoredStrategy | null };
