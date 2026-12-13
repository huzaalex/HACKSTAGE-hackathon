import { beforeAll, describe, expect, it } from "vitest";
import {
  LOW_CONFIDENCE_FACTOR,
  MIN_AVG_VIEWS,
  MIN_SUBSCRIBERS,
  meetsReach,
  scoreCreator,
  scoreSocialCreator,
} from "@/lib/domain/creator-score";
import { extractJson, groundedDomains, parseFollowers, roundApprox, validateSocialCandidates } from "@/lib/domain/social-creators";
import { importCountriesCsv } from "@/lib/services/countries";
import { getCampaign } from "@/lib/services/campaign";
import { discoverCreators } from "@/lib/services/creators";
import { discoverSocialCreators } from "@/lib/services/socialCreators";
import { generateOutreach } from "@/lib/services/outreach";

const creator = (over: Record<string, unknown> = {}) => ({
  platform: "tiktok",
  handle: "@beatsbudapest",
  name: "Beats Budapest",
  followers: 123_456,
  niche: "hungarian rap and trap reviews",
  fitReason: "Reviews trap releases for a Hungarian audience.",
  audienceCountry: "HU",
  language: "hu",
  sourceUrl: "https://www.tiktok.com/@beatsbudapest",
  confidence: "high",
  ...over,
});
const grounded = new Set(["tiktok.com", "instagram.com", "index.hu"]);

describe("Gemini JSON parsing", () => {
  it("reads fenced JSON and JSON wrapped in prose", () => {
    expect(extractJson('```json\n{"creators":[]}\n```')).toEqual({ creators: [] });
    expect(extractJson('Here you go: {"creators":[{"a":1}]} Hope it helps.')).toEqual({ creators: [{ a: 1 }] });
  });
  it("fails loudly on output without JSON", () => {
    expect(() => extractJson("I could not find any creators.")).toThrow();
    expect(() => extractJson("{not json}")).toThrow();
  });
  it("parses approximate follower counts and rounds them to 2 significant figures", () => {
    expect(parseFollowers("~120K")).toBe(120_000);
    expect(parseFollowers("1.2M")).toBe(1_200_000);
    expect(parseFollowers("120,000")).toBe(120_000);
    expect(parseFollowers("lots")).toBeNull();
    expect(parseFollowers(null)).toBeNull();
    expect(roundApprox(123_456)).toBe(120_000);
    expect(roundApprox(8_549)).toBe(8_500);
    expect(roundApprox(0)).toBeNull();
  });
  it("collects the domains Google returned, ignoring redirect hosts", () => {
    const d = groundedDomains([
      { web: { uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc", title: "tiktok.com" } },
      { web: { uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/def", title: "Some page title" } },
      { web: { uri: "https://www.index.hu/kultur/2026/rap", title: "x" } },
    ]);
    expect([...d].sort()).toEqual(["index.hu", "tiktok.com"]);
  });
});

describe("creators without a real source are removed", () => {
  it("keeps a grounded creator, normalized and rounded", () => {
    const { kept, removed } = validateSocialCandidates([creator()], grounded);
    expect(removed).toEqual([]);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ handle: "beatsbudapest", followers: 120_000, profileUrl: "https://www.tiktok.com/@beatsbudapest" });
  });
  it("removes missing, invalid and ungrounded sources", () => {
    const { kept, removed } = validateSocialCandidates(
      [
        creator({ sourceUrl: undefined }),
        creator({ handle: "a2", sourceUrl: "not a url" }),
        creator({ handle: "a3", sourceUrl: "https://made-up-blog.example/top-creators" }),
        creator({ handle: "a4", sourceUrl: "ftp://tiktok.com/@a4" }),
      ],
      grounded,
    );
    expect(kept).toEqual([]);
    expect(removed).toHaveLength(4);
    expect(removed[2]).toMatch(/not among the pages Google Search returned/);
  });
  it("removes handles that do not look real and profile pages of another account", () => {
    const { kept, removed } = validateSocialCandidates(
      [
        creator({ handle: "username" }),
        creator({ handle: "has space" }),
        creator({ handle: "@xxxx_creator" }),
        creator({ handle: "realone", sourceUrl: "https://www.tiktok.com/@someoneelse" }),
        creator({ handle: "fromnews", sourceUrl: "https://index.hu/kultur/2026/rap-tiktok" }),
      ],
      grounded,
    );
    expect(kept.map((k) => k.handle)).toEqual(["fromnews"]);
    expect(removed).toHaveLength(4);
    expect(removed[3]).toMatch(/another account/);
  });
  it("drops everything when the search returned no sources", () => {
    expect(validateSocialCandidates([creator()], new Set()).kept).toEqual([]);
  });
  it("rejects bad fields row by row and ignores duplicates", () => {
    const { kept, removed } = validateSocialCandidates([creator({ platform: "snapchat" }), creator(), creator({ handle: "BeatsBudapest" })], grounded);
    expect(kept).toHaveLength(1);
    expect(removed).toEqual(["@beatsbudapest: missing or invalid fields"]);
  });
});

describe("compatibility penalties", () => {
  it("low confidence social creators cannot outrank the same profile with high confidence", () => {
    const base = { texts: ["hip hop rap trap festival summer"], marketMatch: true };
    const high = scoreSocialCreator({ ...base, confidence: "high" });
    const low = scoreSocialCreator({ ...base, confidence: "low" });
    expect(high.overallScore).toBeCloseTo((0.4 * 70 + 0.35 * high.genreScore + 0.25 * high.festivalScore) * 0.9);
    expect(low.overallScore).toBeCloseTo(high.overallScore * (0.5 / 0.9));
    expect(high.explanation.audience.inferred).toBe(true);
  });
  it("applies the low-confidence factor to YouTube channels found only by regional search", () => {
    const input = { subscriberCount: 50_000, avgViews: 5_000, avgLikes: 200, avgComments: 20, texts: ["rap"] };
    const sure = scoreCreator({ ...input, countryEvidence: "LANGUAGE_INFERRED" });
    const unsure = scoreCreator({ ...input, countryEvidence: "SEARCH_REGION_INFERRED" });
    const raw = 0.3 * 40 + 0.25 * unsure.genreScore + 0.2 * unsure.festivalScore + 0.25 * unsure.engagementScore;
    expect(unsure.overallScore).toBeCloseTo(raw * LOW_CONFIDENCE_FACTOR);
    expect(sure.explanation.confidencePenalty).toBe(1);
  });
  it("reach threshold: subscribers or views, hidden subscribers judged on views", () => {
    expect(meetsReach(1, 32)).toBe(false);
    expect(meetsReach(MIN_SUBSCRIBERS, 0)).toBe(true);
    expect(meetsReach(200, MIN_AVG_VIEWS)).toBe(true);
    expect(meetsReach(null, 10_000)).toBe(true);
    expect(meetsReach(null, null)).toBe(false);
  });
});

// ---------- DB: services with mocked YouTube and Gemini ----------

beforeAll(async () => {
  await importCountriesCsv();
  await getCampaign();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function fakeYouTube(): typeof fetch {
  const channel = (id: string, subs: string | null, views: string) => ({
    id,
    snippet: { title: `Channel ${id}`, description: "rap trap", country: "AT" },
    statistics: { ...(subs === null ? { hiddenSubscriberCount: true } : { subscriberCount: subs }), viewCount: "1000", videoCount: "10" },
    contentDetails: { relatedPlaylists: { uploads: `UU-${id}-${views}` } },
  });
  return (async (input: string | URL | Request) => {
    const u = new URL(String(input));
    switch (u.pathname.split("/").pop()) {
      case "search":
        return json({ items: ["TINY", "HIDDEN", "BIG"].map((channelId) => ({ snippet: { channelId } })) });
      case "channels":
        return json({ items: [channel("TINY", "1", "32"), channel("HIDDEN", null, "20000"), channel("BIG", "80000", "3000")] });
      case "playlistItems":
        return json({ items: [{ contentDetails: { videoId: u.searchParams.get("playlistId")! } }] });
      case "videos":
        return json({
          items: u.searchParams
            .get("id")!
            .split(",")
            .map((id) => ({ id, snippet: { title: "trap video" }, statistics: { viewCount: id.split("-")[2], likeCount: "1", commentCount: "0" } })),
        });
    }
    return json({});
  }) as typeof fetch;
}

describe("YouTube reach threshold (DB)", () => {
  it("does not list channels below the threshold and shows hidden subscriber counts as null", async () => {
    process.env.YOUTUBE_API_KEY = "test-key";
    try {
      const r = await discoverCreators("AT", { fetchImpl: fakeYouTube(), query: "reach test" });
      expect(r.creators.map((c) => c.externalId).sort()).toEqual(["BIG", "HIDDEN"]);
      expect(r.creators.find((c) => c.externalId === "HIDDEN")!.verified.subscriberCount).toBeNull();
    } finally {
      process.env.YOUTUBE_API_KEY = "";
    }
  });
});

function fakeGemini(text: string, titles: string[]): typeof fetch {
  let calls = 0;
  const f = (async () => {
    calls++;
    return json({
      candidates: [
        {
          content: { parts: [{ text }] },
          groundingMetadata: {
            webSearchQueries: ["hungarian rap tiktok"],
            groundingChunks: titles.map((title, i) => ({ web: { uri: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/${i}`, title } })),
          },
        },
      ],
    });
  }) as typeof fetch;
  return Object.assign(f, { calls: () => calls });
}

describe("TikTok / Instagram discovery (DB, Gemini mocked)", () => {
  it("without a Gemini key: no crash, a clear message, no creators", async () => {
    const r = await discoverSocialCreators("HU");
    expect(r.mode).toBe("NOT_CONFIGURED");
    expect(r.creators).toEqual([]);
    expect(r.error).toMatch(/GEMINI_API_KEY/);
  });

  it("keeps only grounded creators as AI_ESTIMATED, caches, then falls back to the cache on errors", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    try {
      const text = "```json\n" + JSON.stringify({
        creators: [
          creator(),
          creator({ platform: "instagram", handle: "festivalvibes.hu", sourceUrl: "https://www.instagram.com/festivalvibes.hu/", followers: "~45K", confidence: "low" }),
          creator({ handle: "invented", sourceUrl: "https://nowhere.example/list" }),
          creator({ handle: "nosource", sourceUrl: "" }),
        ],
      }) + "\n```";
      const ok = fakeGemini(text, ["tiktok.com", "instagram.com"]);
      const live = await discoverSocialCreators("HU", { fetchImpl: ok });
      expect(live.mode).toBe("LIVE");
      expect(live.creators.map((c) => c.handle).sort()).toEqual(["@beatsbudapest", "@festivalvibes.hu"]);
      expect(live.creators.every((c) => c.status === "AI_ESTIMATED" && !!c.estimated?.sourceUrl)).toBe(true);
      expect(live.creators.find((c) => c.platform === "instagram")!.estimated!.followers).toBe(45_000);
      expect(live.creators.find((c) => c.platform === "tiktok")!.countryEvidence).toBe("AI_INFERRED");
      expect(live.removed).toHaveLength(2);

      // outreach works for social creators too (no LLM key in tests: template, platform-aware wording)
      const tiktok = live.creators.find((c) => c.platform === "tiktok")!;
      process.env.GEMINI_API_KEY = ""; // never call the real provider from tests
      const draft = await generateOutreach(tiktok.id, "short");
      process.env.GEMINI_API_KEY = "test-key";
      expect(draft.generator).toBe("TEMPLATE");
      expect(draft.message).toMatch(/TikTok content about hungarian rap/);

      const cached = await discoverSocialCreators("HU", { fetchImpl: ok });
      expect(cached.mode).toBe("CACHED");
      expect(cached.creators).toHaveLength(2);

      const quota = (async () => json({ error: { message: "quota" } }, 429)) as typeof fetch;
      const stale = await discoverSocialCreators("HU", { fetchImpl: quota, force: true });
      expect(stale.mode).toBe("STALE_CACHE");
      expect(stale.error).toMatch(/billing/);
      expect(stale.creators).toHaveLength(2);

      const none = await discoverSocialCreators("CZ", { fetchImpl: quota });
      expect(none.mode).toBe("UNAVAILABLE");
      expect(none.creators).toEqual([]);

      const prose = await discoverSocialCreators("PL", { fetchImpl: fakeGemini("Sorry, nothing found.", ["tiktok.com"]) });
      expect(prose.mode).toBe("UNAVAILABLE");
      expect(prose.error).toMatch(/JSON/);
    } finally {
      process.env.GEMINI_API_KEY = "";
    }
  });
});
