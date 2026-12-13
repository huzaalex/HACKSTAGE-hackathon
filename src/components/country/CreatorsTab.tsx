"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { actions, useStore } from "@/lib/client/store";
import type { Creator, DiscoveryMode, Intel, SocialMode } from "@/lib/client/types";
import { fmtCompact, fmtDateTime, fmtNum, fmtPct } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { Button } from "@/components/common/Button";
import { Segmented } from "@/components/common/Field";
import { EmptyState, ErrorState, Notice, Skeleton } from "@/components/common/States";
import { Block, Meter } from "./parts";
import { OutreachComposer } from "./OutreachComposer";

type SortKey = "overall" | "subscribers" | "views" | "engagement" | "genre" | "festival";
const SORTS: { value: SortKey; label: string }[] = [
  { value: "overall", label: "Compatibility" },
  { value: "subscribers", label: "Subscribers" },
  { value: "views", label: "Avg views" },
  { value: "engagement", label: "Engagement" },
  { value: "genre", label: "Hip-hop" },
  { value: "festival", label: "Festival" },
];
const sortValue: Record<SortKey, (c: Creator) => number> = {
  overall: (c) => c.calculated.overallScore,
  subscribers: (c) => c.verified.subscriberCount ?? c.estimated?.followers ?? -1,
  views: (c) => c.calculated.avgRecentViews ?? -1,
  engagement: (c) => c.calculated.engagementRate ?? -1,
  genre: (c) => c.calculated.genreScore,
  festival: (c) => c.calculated.festivalScore,
};

// Display grouping of the keyword hits the backend matched (it scores genre and festival/lifestyle hits).
const RAP = new Set(["hip hop", "hip-hop", "hiphop", "rap", "trap", "drill", "freestyle", "cypher"]);
const LIVE = new Set(["festival", "fest", "concert", "konzert", "live", "tour", "party", "rave"]);
type Category = "all" | "rap" | "festival" | "lifestyle";
const CATEGORIES: { value: Category; label: string }[] = [
  { value: "all", label: "All" },
  { value: "rap", label: "Rap & trap" },
  { value: "festival", label: "Festival & live" },
  { value: "lifestyle", label: "Lifestyle & travel" },
];
const hitsOf = (c: Creator) => ({
  genre: c.calculated.explanation.genre?.hits ?? [],
  festival: (c.calculated.explanation.festival?.hits ?? []).filter((h) => LIVE.has(h)),
  lifestyle: (c.calculated.explanation.festival?.hits ?? []).filter((h) => !LIVE.has(h)),
});
const inCategory = (c: Creator, cat: Category) => {
  if (cat === "all") return true;
  const h = hitsOf(c);
  if (cat === "rap") return h.genre.some((x) => RAP.has(x));
  if (cat === "festival") return h.festival.length > 0;
  return h.lifestyle.length > 0;
};

type Platform = "all" | "youtube" | "tiktok" | "instagram";
const PLATFORMS: { value: Platform; label: string }[] = [
  { value: "all", label: "All" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "instagram", label: "Instagram" },
];
const PLATFORM_NAME: Record<string, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" };

const EVIDENCE: Record<string, string> = {
  AI_INFERRED: "Inferred from web sources (AI estimate)",
  API_COUNTRY: "Channel country set on YouTube",
  LANGUAGE_INFERRED: "Language matches the market (inferred)",
  SEARCH_REGION_INFERRED: "Found by regional search only (inferred)",
};
const confidence = (c: Creator) =>
  c.status === "SIMULATED"
    ? "Demo profile"
    : c.estimated
      ? `${(c.estimated.confidence ?? "low").replace(/^./, (x) => x.toUpperCase())} confidence`
      : c.countryEvidence === "API_COUNTRY" ? "High confidence" : c.countryEvidence === "LANGUAGE_INFERRED" ? "Medium confidence" : "Low confidence";

const MODE: Record<DiscoveryMode, { title: string; tone: "info" | "warn" | "sim" }> = {
  LIVE: { title: "Live from the YouTube Data API", tone: "info" },
  CACHED: { title: "Cached YouTube results", tone: "info" },
  STALE_CACHE: { title: "YouTube unavailable: showing older cached results", tone: "warn" },
  SIMULATED_FALLBACK: { title: "YouTube not connected: simulated demo creators", tone: "sim" },
};
const SOCIAL_MODE: Record<SocialMode, { title: string; tone: "info" | "warn" }> = {
  LIVE: { title: "TikTok & Instagram: AI estimates from Google Search", tone: "info" },
  CACHED: { title: "TikTok & Instagram: cached AI estimates", tone: "info" },
  STALE_CACHE: { title: "TikTok & Instagram search unavailable: showing older estimates", tone: "warn" },
  NOT_CONFIGURED: { title: "TikTok & Instagram not connected", tone: "warn" },
  UNAVAILABLE: { title: "TikTok & Instagram search unavailable", tone: "warn" },
};

export function CreatorsTab({ intel }: { intel: Intel }) {
  const code = intel.country.code;
  const discovery = useStore((s) => s.discovery[code]);
  const social = useStore((s) => s.social[code]);
  const ytConfigured = useStore((s) => s.sources.data?.integrations.youtube.configured ?? false);
  const socialConfigured = useStore((s) => s.sources.data?.integrations.social.configured ?? false);
  const [sort, setSort] = useState<SortKey>("overall");
  const [category, setCategory] = useState<Category>("all");
  const [platform, setPlatform] = useState<Platform>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (!discovery) void actions.discover(code);
  }, [code, discovery]);
  useEffect(() => {
    if (!social) void actions.discoverSocial(code);
  }, [code, social]);

  const d = discovery?.data;
  const sd = social?.data;
  const refreshing = !!discovery?.loading || !!social?.loading;
  const refresh = () => {
    void actions.discover(code, true);
    void actions.discoverSocial(code, true);
  };
  const creators = useMemo(() => {
    const list = [...(d?.creators ?? intel.creators), ...(sd?.creators ?? [])];
    return list
      .filter((c) => (platform === "all" || c.platform === platform) && inCategory(c, category))
      .sort((a, b) => sortValue[sort](b) - sortValue[sort](a));
  }, [d, sd, intel.creators, platform, category, sort]);

  return (
    <div className="flex flex-col gap-6">
      {discovery?.loading && !d && (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      )}
      {discovery?.error && <ErrorState error={discovery.error} onRetry={() => void actions.discover(code)} title="Creator discovery failed" />}
      {d && (
        <Notice tone={MODE[d.mode].tone}>
          <span className="flex-1">
            <strong className="font-semibold text-ink">{MODE[d.mode].title}.</strong>{" "}
            {d.error ? `${d.error}. ` : ""}
            {d.fetchedAt ? `Retrieved ${fmtDateTime(d.fetchedAt)}.` : ""}
            {d.mode === "SIMULATED_FALLBACK" && " Statistics are invented for the demo and must not be presented as real."}
          </span>
          {(ytConfigured || socialConfigured) && (
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="flex shrink-0 items-center gap-1.5 text-[12px] font-semibold text-ink hover:text-acid disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} aria-hidden /> Refresh
            </button>
          )}
        </Notice>
      )}
      {social?.loading && !sd && <Notice tone="info">Searching TikTok and Instagram with Gemini and Google Search. This can take a minute.</Notice>}
      {social?.error && (
        <Notice tone="warn">
          <strong className="font-semibold text-ink">TikTok &amp; Instagram search failed.</strong> {social.error.message}. YouTube creators are unaffected.
        </Notice>
      )}
      {sd && (
        <Notice tone={SOCIAL_MODE[sd.mode].tone}>
          <span className="flex-1">
            <strong className="font-semibold text-ink">{SOCIAL_MODE[sd.mode].title}.</strong> {sd.error ? `${sd.error}. ` : ""}
            {sd.fetchedAt ? `Retrieved ${fmtDateTime(sd.fetchedAt)}. ` : ""}
            {sd.creators.length > 0 && "Found by web search: follower counts are approximate and nothing is measured. "}
            {sd.removed.length > 0 && `${sd.removed.length} result${sd.removed.length === 1 ? "" : "s"} removed for lacking a real web source.`}
          </span>
        </Notice>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Segmented label="Filter by platform" value={platform} onChange={setPlatform} options={PLATFORMS} size="xs" />
          <Segmented label="Filter by category" value={category} onChange={setCategory} options={CATEGORIES} size="xs" />
        </div>
        <label className="flex items-center gap-2">
          <span className="label">Sort</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="h-8 rounded-[3px] border border-line-2 bg-surface-2 px-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink outline-none focus:border-acid/70"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {creators.length === 0 && (d || !discovery?.loading) && (
        <EmptyState title="No creators in this view" body={category === "all" && platform === "all" ? "Discovery returned no creators for this market." : "No creator matched these filters. Try All."} />
      )}

      <ul className="flex flex-col gap-3">
        {creators.map((c) => (
          <CreatorCard key={c.id} c={c} open={openId === c.id} onToggle={() => setOpenId((id) => (id === c.id ? null : c.id))} />
        ))}
      </ul>

      <Block title="How compatibility is scored" tag={<SourceTag status="CALCULATED" />}>
        <p className="text-[12.5px] leading-relaxed text-ink-3">
          Overall = 30% audience match (channel country or language) + 25% hip-hop/trap relevance + 20% festival &amp; lifestyle relevance + 25% engagement.
          Relevance scores count distinct keyword matches in the channel name, description and recent video titles (20 points each).
          Channels the market is only inferred for (low confidence) keep 80% of their score.
          TikTok and Instagram creators have no measured stats: 40% audience (inferred) + 35% hip-hop/trap + 25% festival &amp; lifestyle, from their niche,
          then × 0.9, 0.75 or 0.5 for high, medium or low confidence.
        </p>
      </Block>
    </div>
  );
}

function CreatorCard({ c, open, onToggle }: { c: Creator; open: boolean; onToggle: () => void }) {
  const hits = hitsOf(c);
  const initials = c.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <li className={cn("rounded-[3px] border bg-surface-2 p-4 transition-colors", open ? "border-line-3" : "border-line")}>
      <div className="flex items-start gap-4">
        <span
          aria-hidden
          className={cn(
            "display flex h-12 w-12 shrink-0 items-center justify-center rounded-[3px] text-[20px]",
            c.status === "SIMULATED" ? "hatch bg-surface-4 text-ink-2" : c.estimated ? "bg-magenta/12 text-magenta" : "bg-acid-deep text-acid",
          )}
        >
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-[15.5px] font-semibold text-ink">{c.name}</p>
            <span className="label inline-flex shrink-0 items-center rounded-[3px] border border-line-2 px-1.5 py-[3px] leading-none text-ink-2">
              {PLATFORM_NAME[c.platform] ?? c.platform}
            </span>
            <SourceTag status={c.status} />
          </div>
          <p className="mt-1 truncate text-[12px] text-ink-3">
            {c.handle ?? "no handle"} · {c.language?.toUpperCase() ?? "language unknown"} · {confidence(c)}
          </p>
        </div>
        <div className="text-right">
          <p className="label">Compatibility</p>
          <p className="num mt-1 text-[26px] font-semibold leading-none text-ink">{fmtNum(c.calculated.overallScore, 0)}</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
        {c.estimated ? (
          <>
            <div>
              <dt className="label">Followers (approx.)</dt>
              <dd className="num mt-1 text-[14px] text-ink" title="Estimate from a web source, rounded. Not measured.">
                {c.estimated.followers === null ? "Unknown" : `~${fmtCompact(c.estimated.followers)}`}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="label">Niche</dt>
              <dd className="mt-1 text-[13px] leading-snug text-ink-2">{c.estimated.niche}</dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt className="label">Subscribers</dt>
              <dd className="num mt-1 text-[14px] text-ink">{c.verified.subscriberCount === null ? "Hidden" : fmtCompact(c.verified.subscriberCount)}</dd>
            </div>
            <div>
              <dt className="label">Avg recent views</dt>
              <dd className="num mt-1 text-[14px] text-ink">{fmtCompact(c.calculated.avgRecentViews)}</dd>
            </div>
            <div>
              <dt className="label">Est. engagement</dt>
              <dd className="num mt-1 text-[14px] text-ink" title="(likes + comments) ÷ views, recent videos">
                {c.calculated.engagementRate === null ? "—" : fmtPct(c.calculated.engagementRate, 1)}
              </dd>
            </div>
          </>
        )}
        <div>
          <dt className="label">Hip-hop / trap relevance</dt>
          <dd className="mt-1 flex items-center gap-2">
            <span className="num w-7 text-[14px] text-ink">{fmtNum(c.calculated.genreScore, 0)}</span>
            <Meter value={c.calculated.genreScore} />
          </dd>
        </div>
        <div>
          <dt className="label">Festival &amp; lifestyle</dt>
          <dd className="mt-1 flex items-center gap-2">
            <span className="num w-7 text-[14px] text-ink">{fmtNum(c.calculated.festivalScore, 0)}</span>
            <Meter value={c.calculated.festivalScore} tone="magenta" />
          </dd>
        </div>
        <div>
          <dt className="label">Audience match</dt>
          <dd className="mt-1 text-[12.5px] leading-snug text-ink-2">{EVIDENCE[c.countryEvidence] ?? c.countryEvidence}</dd>
        </div>
      </dl>

      {(hits.genre.length > 0 || hits.festival.length > 0 || hits.lifestyle.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {hits.genre.map((h) => (
            <span key={`g-${h}`} className="label rounded-[2px] bg-acid/10 px-1.5 py-[2px] text-acid">
              {h}
            </span>
          ))}
          {hits.festival.map((h) => (
            <span key={`f-${h}`} className="label rounded-[2px] bg-magenta/12 px-1.5 py-[2px] text-magenta">
              {h}
            </span>
          ))}
          {hits.lifestyle.map((h) => (
            <span key={`l-${h}`} className="label rounded-[2px] bg-gold/10 px-1.5 py-[2px] text-gold">
              {h}
            </span>
          ))}
        </div>
      )}

      {c.estimated?.fitReason && (
        <p className="mt-3 text-[12.5px] leading-snug text-ink-2">
          <span className="label mr-1.5 text-ink-4">Why it fits</span>
          {c.estimated.fitReason}
        </p>
      )}

      {c.verified.recentVideos.length > 0 && (
        <p className="mt-3 truncate text-[12px] text-ink-3" title={c.verified.recentVideos.map((v) => v.title).join(" | ")}>
          Recent: {c.verified.recentVideos.slice(0, 3).map((v) => v.title).join(" · ")}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant={open ? "secondary" : "outlineAcid"} size="sm" onClick={onToggle} aria-expanded={open}>
          {open ? "Close outreach" : "Generate outreach message"}
        </Button>
        {c.url ? (
          <a
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-[3px] px-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-ink-2 hover:bg-white/[0.06] hover:text-ink"
          >
            {c.estimated ? "Open profile" : "Open channel"} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        ) : (
          <span className="label px-2 text-ink-4">Simulated profile: no channel link</span>
        )}
        <span className="label ml-auto text-ink-4">
          {c.status === "VERIFIED_API"
            ? `Retrieved ${fmtDateTime(c.retrievedAt)}`
            : c.estimated
              ? `Web search ${fmtDateTime(c.retrievedAt)}`
              : "Source: demo CSV"}
        </span>
      </div>

      {open && <OutreachComposer creator={c} />}
    </li>
  );
}
