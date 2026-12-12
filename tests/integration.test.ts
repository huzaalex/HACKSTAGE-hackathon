import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { importCountriesCsv, updateCountry } from "@/lib/services/countries";
import { campaignPatch, campaignState, getCampaign, updateCampaign, updateFactorWeights } from "@/lib/services/campaign";
import { clampTouristTarget } from "@/lib/domain/target";
import { importArtists, listArtists, musicMarkets } from "@/lib/services/music";
import { discoverCreators, loadSimulatedCreators } from "@/lib/services/creators";
import {
  advanceWeek,
  confirmAllocations,
  liveRanking,
  performance,
  rankingHistory,
  recommendAllocations,
  resetSimulation,
  storedRanking,
} from "@/lib/services/simulation";

const BRIEF_CPA: Record<string, number> = { DE: 38, GB: 45, FR: 42, IT: 34, ES: 36, NL: 33, PL: 24, HU: 14, BG: 19, CZ: 22, AT: 31, GR: 17, IL: 40, TR: 35 };

beforeAll(async () => {
  await importCountriesCsv();
  await getCampaign();
  await updateCampaign({ startDate: "2027-01-01", totalBudget: 248_000 }); // 36 weeks, last one 3 days
  await importArtists();
  await loadSimulatedCreators();
  await resetSimulation(150000);
});

async function playWeek() {
  await recommendAllocations();
  await confirmAllocations({ source: "RECOMMENDED" });
  return advanceWeek();
}

describe("campaign setup", () => {
  it("has all 14 countries with the exact brief CPA", async () => {
    const cs = await prisma.country.findMany();
    expect(cs).toHaveLength(14);
    for (const c of cs) expect(c.cpa).toBe(BRIEF_CPA[c.code]);
  });
  it("derives duration and weekly budget", async () => {
    const s = await campaignState();
    expect(s.calendar.totalWeeks).toBe(36);
    expect(s.calendar.finalWeekDays).toBe(3);
    expect(s.budget.weeklyBudget).toBe(7_000);
    expect(s.budget.nextWeek?.budget).toBe(7_000);
    const w = await updateCampaign({ weeklyBudget: 10_000 });
    expect(w.campaign.totalBudget).toBeCloseTo(10_000 * 248 / 7, 1);
    await updateCampaign({ totalBudget: 248_000 });
  });
  it("keeps the foreign visitors target on the campaign, within bounds", async () => {
    expect((await campaignState()).target.tourists).toBe(150_000);
    expect((await updateCampaign({ touristTarget: 10_000 })).target.tourists).toBe(10_000);
    expect((await performance({})).target).toBe(10_000);
    for (const bad of [9_999, 500_001, 150_000.5]) expect(() => campaignPatch.parse({ touristTarget: bad })).toThrow();
    expect([clampTouristTarget(5), clampTouristTarget(600_000), clampTouristTarget(42_000)]).toEqual([10_000, 500_000, 42_000]);
    await updateCampaign({ touristTarget: 150_000 });
  });
  it("initial ranking is reproducible from strategic scores", async () => {
    const a = await liveRanking();
    const b = await liveRanking();
    expect(a.rows.map((r) => r.country.code)).toEqual(b.rows.map((r) => r.country.code));
    expect(a.strategicWeight).toBeCloseTo(0.8);
    const w0 = await storedRanking(0);
    expect(w0.rows).toHaveLength(14);
  });
});

describe("weekly simulation", () => {
  it("refuses to advance without a confirmed allocation", async () => {
    await expect(advanceWeek()).rejects.toThrow(/No confirmed allocation/);
  });

  it("recommendation is visible but not applied until confirmed", async () => {
    const rec = await recommendAllocations();
    expect(rec.applied).toBe(false);
    expect(rec.rows).toHaveLength(14);
    expect(rec.totals.amount).toBeLessThanOrEqual(rec.weekBudget);
    const conf = await prisma.allocation.count({ where: { kind: "CONFIRMED" } });
    expect(conf).toBe(0);
  });

  it("rejects manual allocations above the weekly budget", async () => {
    await expect(confirmAllocations({ allocations: [{ countryCode: "HU", amount: 999_999 }] })).rejects.toThrow(/exceed/);
  });

  it("advances, persists history, never changes CPA, and moves rankings", async () => {
    const w1 = await playWeek();
    expect(w1.week).toBe(1);
    expect(w1.status).toBe("SIMULATED");
    const hu = w1.performance.find((p) => p.country.code === "HU")!;
    expect(hu.cpa).toBe(14);
    expect(hu.estimatedAcquisitions).toBeCloseTo(hu.spend / 14);

    // weeks 2..5: week 3 relies on carry-forward
    await playWeek();
    const w3 = await advanceWeek();
    expect(w3.warnings[0]).toMatch(/carried forward/);
    await playWeek();
    await playWeek();

    const stored1 = await prisma.weekPerformance.findMany({ where: { week: 1 } });
    expect(stored1).toHaveLength(14);
    expect(stored1.find((r) => r.countryId === hu.countryId)!.acquisitions).toBeCloseTo(hu.acquisitions); // not overwritten

    const hist = await rankingHistory();
    expect(hist.ranks).toHaveLength(6); // weeks 0..5
    const week0 = (await storedRanking(0)).rows.map((r) => r.country.code);
    const week5 = (await storedRanking(5)).rows.map((r) => r.country.code);
    expect(week5).not.toEqual(week0);

    const cs = await prisma.country.findMany();
    for (const c of cs) expect(c.cpa).toBe(BRIEF_CPA[c.code]);

    const perf = await performance({});
    expect(perf.weekly).toHaveLength(5);
    expect(perf.weekly[4].cumTourists).toBeGreaterThan(perf.weekly[0].cumTourists);
  });

  it("flags weight-only rank changes", async () => {
    await updateFactorWeights({ potential: 5, accessibility: 90, lineupFit: 5 });
    const live = await liveRanking();
    const moved = live.rows.filter((r) => r.rankMovement !== 0);
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every((r) => r.movementCause === "WEIGHTS")).toBe(true);
    await updateFactorWeights({ potential: 40, accessibility: 30, lineupFit: 30 });
  });

  it("manual edits mark scores USER_PROVIDED", async () => {
    const c = await updateCountry("PL", { potential: 90 });
    expect(c.scoreStatus).toBe("USER_PROVIDED");
    await updateCountry("PL", { potential: 74 });
  });

  it("start date is frozen after the simulation started", async () => {
    await expect(updateCampaign({ startDate: "2027-02-01" })).rejects.toThrow(/frozen/);
  });

  it("reset archives history and replays identically with the same seed", async () => {
    const firstWeek1 = await prisma.weekPerformance.findMany({ where: { week: 1, run: { status: { not: "ARCHIVED" } } }, orderBy: { countryId: "asc" } });
    await resetSimulation(150000);
    expect(await prisma.simulationRun.count({ where: { status: "ARCHIVED" } })).toBeGreaterThan(0);
    expect((await campaignState()).calendar.currentWeek).toBe(0);
    await playWeek();
    const again = await prisma.weekPerformance.findMany({ where: { week: 1, run: { status: { not: "ARCHIVED" } } }, orderBy: { countryId: "asc" } });
    expect(again.map((r) => r.acquisitions)).toEqual(firstWeek1.map((r) => r.acquisitions));
  });

  it("runs to the final partial week and stops", async () => {
    await updateCampaign({ endDate: "2027-01-10" }); // 10 days: weeks of 7 + 3
    await playWeek();
    // week 1 was played on the reset run already, so this was week 2 (3 days)
    const s = await campaignState();
    expect(s.calendar.currentWeek).toBe(2);
    expect(s.budget.nextWeek).toBeNull();
    await expect(advanceWeek()).rejects.toThrow(/complete/);
    await updateCampaign({ endDate: "2027-09-05" });
  });
});

describe("music intelligence", () => {
  it("serves top, rising, declining, hip-hop and booking views", async () => {
    const top = await listArtists({ country: "DE", view: "top" });
    expect(top.artists).toHaveLength(10);
    expect(top.artists[0].currentRank).toBe(1);
    for (const v of ["rising", "declining", "hiphop", "booking"] as const) {
      const r = await listArtists({ view: v });
      expect(r.count).toBeGreaterThan(0);
    }
  });
  it("re-import with uploaded CSV text replaces only that country", async () => {
    const deBefore = (await listArtists({ country: "DE" })).count;
    const res = await importArtists({
      artistsCsv:
        "country_code,artist_name,genre,current_rank,previous_rank,popularity,growth_rate,data_source,data_status\nGR,Test Artist,trap,1,5,60,0.4,manual,USER_PROVIDED\nZZ,Nobody,rap,1,,1,0,x,USER_PROVIDED\n",
    });
    expect(res.imported).toBe(1);
    expect(res.errors[0]).toMatch(/Unknown country ZZ/);
    expect((await listArtists({ country: "GR" })).count).toBe(1);
    expect((await listArtists({ country: "DE" })).count).toBe(deBefore);
    await importArtists();
  });
  it("computes the five market metrics and a 52-week annual top for every market", async () => {
    const m = await musicMarkets();
    expect(m.countries).toHaveLength(14);
    for (const c of m.countries) {
      expect(c.basis).toBe("STREAMS");
      expect(c.weeks).toBe(52);
      expect(c.annualTop.length).toBeGreaterThanOrEqual(10);
      for (const metric of Object.values(c.metrics)) expect(metric.score).toBeGreaterThanOrEqual(0);
      for (const metric of Object.values(c.metrics)) expect(metric.score).toBeLessThanOrEqual(100);
    }
    expect(m.crossCountryArtists.length).toBeGreaterThan(0);
    expect(m.dataStatuses.lineup).toEqual(["SIMULATED"]);
    const de = await musicMarkets("de");
    expect(de.countries.map((c) => c.country)).toEqual(["DE"]);
    await expect(musicMarkets("ZZ")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("YouTube discovery", () => {
  it("falls back to SIMULATED creators when no key is configured", async () => {
    const r = await discoverCreators("DE");
    expect(r.mode).toBe("SIMULATED_FALLBACK");
    expect(r.creators.length).toBe(5);
    expect(r.creators.every((c) => c.status === "SIMULATED")).toBe(true);
  });

  it("uses live data, caches it, and serves stale cache on API failure", async () => {
    process.env.YOUTUBE_API_KEY = "test-key";
    try {
      const ok = fakeYouTube();
      const live = await discoverCreators("PL", { fetchImpl: ok, query: "polski rap" });
      expect(live.mode).toBe("LIVE");
      expect(live.creators[0].status).toBe("VERIFIED_API");
      expect(live.creators[0].countryInferred).toBe(false);
      expect(live.creators[0].calculated.engagementRate).toBeCloseTo((100 + 10) / 2000);

      const cached = await discoverCreators("PL", { fetchImpl: ok, query: "polski rap" });
      expect(cached.mode).toBe("CACHED");

      const failing = (async () => new Response(JSON.stringify({ error: { message: "quotaExceeded" } }), { status: 403 })) as typeof fetch;
      const stale = await discoverCreators("PL", { fetchImpl: failing, query: "polski rap", force: true });
      expect(stale.mode).toBe("STALE_CACHE");
      expect(stale.stale).toBe(true);
      expect(stale.error).toMatch(/403/);
      expect(stale.error).not.toMatch(/test-key/);
      expect(stale.creators[0].status).toBe("VERIFIED_API");

      const none = await discoverCreators("CZ", { fetchImpl: failing });
      expect(none.mode).toBe("SIMULATED_FALLBACK");
      expect(none.error).toMatch(/quotaExceeded/);
    } finally {
      process.env.YOUTUBE_API_KEY = "";
    }
  });
});

function fakeYouTube(): typeof fetch {
  const body = (u: URL) => {
    switch (u.pathname.split("/").pop()) {
      case "search":
        return { items: [{ snippet: { channelId: "UC1" } }] };
      case "channels":
        return {
          items: [
            {
              id: "UC1",
              snippet: { title: "Polski Rap Kanał", description: "rap i trap, festiwal", country: "PL", defaultLanguage: "pl" },
              statistics: { subscriberCount: "50000", viewCount: "900000", videoCount: "120" },
              contentDetails: { relatedPlaylists: { uploads: "UU1" } },
            },
          ],
        };
      case "playlistItems":
        return { items: [{ contentDetails: { videoId: "v1" } }] };
      case "videos":
        return { items: [{ id: "v1", snippet: { title: "Freestyle na festiwalu" }, statistics: { viewCount: "2000", likeCount: "100", commentCount: "10" } }] };
    }
    return {};
  };
  return (async (input: string | URL | Request) => new Response(JSON.stringify(body(new URL(String(input)))), { status: 200 })) as typeof fetch;
}
