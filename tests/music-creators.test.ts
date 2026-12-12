import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyzeArtists, festivalFitScore, momentumScore, parseArtistsCsv, parseHistoryCsv, trendOf } from "@/lib/domain/artists";
import { marketMetrics, normalizedEntropy } from "@/lib/domain/market-metrics";
import { keywordScore, scoreCreator, GENRE_KEYWORDS } from "@/lib/domain/creator-score";

const HEADER = "country_code,artist_name,genre,current_rank,previous_rank,popularity,growth_rate,data_source,data_status";

describe("artist CSV", () => {
  it("parses the shipped demo dataset: 14 countries × ≥10 artists, all SIMULATED", () => {
    const a = parseArtistsCsv(readFileSync("data/artists.csv", "utf8"));
    const h = parseHistoryCsv(readFileSync("data/artist_weekly_rankings.csv", "utf8"));
    expect(a.errors).toEqual([]);
    expect(h.errors).toEqual([]);
    const perCountry = new Map<string, number>();
    for (const r of a.rows) perCountry.set(r.country_code, (perCountry.get(r.country_code) ?? 0) + 1);
    expect(perCountry.size).toBe(14);
    expect([...perCountry.values()].every((n) => n >= 10)).toBe(true);
    expect(a.rows.every((r) => r.data_status === "SIMULATED")).toBe(true);
  });
  it("reports missing columns", () => {
    const r = parseArtistsCsv("country_code,artist_name\nDE,X\n");
    expect(r.rows).toEqual([]);
    expect(r.errors[0]).toMatch(/Missing required columns: genre/);
  });
  it("rejects bad rows by line and keeps good ones", () => {
    const r = parseArtistsCsv(`${HEADER}\nDE,Good,rap,1,2,80,0.1,src,SIMULATED\nDE,Bad,rap,zero,,80,0.1,src,SIMULATED\nDE,BadStatus,rap,3,,80,0.1,src,FAKE\n`);
    expect(r.rows.map((x) => x.artist_name)).toEqual(["Good"]);
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toMatch(/^Line 3/);
  });
  it("handles an empty file", () => {
    expect(parseArtistsCsv("").errors[0]).toMatch(/Missing required columns/);
  });
});

describe("artist momentum and festival fit", () => {
  it("rising, flat and falling histories", () => {
    expect(momentumScore([12, 10, 8, 6, 5, 4, 3, 2, 1], 12).score).toBeGreaterThan(65);
    expect(momentumScore([5, 5, 5, 5], 12).score).toBe(50);
    expect(momentumScore([1, 2, 4, 6, 8, 10, 12], 12).score).toBeLessThan(35);
    expect(momentumScore([3], 12).score).toBe(50);
    expect(trendOf(80)).toBe("RISING");
    expect(trendOf(20)).toBe("DECLINING");
  });
  it("falls back to previous → current without history", () => {
    const [a] = analyzeArtists([{ country_code: "DE", artist_name: "X", genre: "rap", current_rank: 1, previous_rank: 9, popularity: 50, growth_rate: 0.2, data_source: "t", data_status: "SIMULATED" }], []);
    expect(a.momentum.d1).toBeGreaterThan(0);
    expect(a.trend).toBe("RISING");
  });
  it("popularity alone does not win festival fit", () => {
    const popStar = festivalFitScore({ genre: "pop", momentum: 50, growthRate: 0, popularity: 100 });
    const risingRapper = festivalFitScore({ genre: "trap", momentum: 80, growthRate: 0.3, popularity: 40 });
    expect(risingRapper.score).toBeGreaterThan(popStar.score);
  });
});

describe("creator scoring", () => {
  it("matches whole words only", () => {
    expect(keywordScore(["rapid growth tutorial"], GENRE_KEYWORDS).hits).toEqual([]);
    expect(keywordScore(["Deutschrap: new trap freestyle"], GENRE_KEYWORDS).hits).toEqual(expect.arrayContaining(["trap", "freestyle"]));
  });
  it("applies the documented formula", () => {
    const s = scoreCreator({
      subscriberCount: 100_000,
      avgViews: 25_000,
      avgLikes: 1_200,
      avgComments: 300,
      texts: ["rap trap hip hop festival summer"],
      countryEvidence: "API_COUNTRY",
    });
    expect(s.engagementRate).toBeCloseTo(0.06);
    expect(s.engagementScore).toBeCloseTo(100);
    expect(s.overallScore).toBeCloseTo(0.3 * 100 + 0.25 * s.genreScore + 0.2 * s.festivalScore + 0.25 * 100);
    expect(s.explanation.audience.inferred).toBe(false);
  });
  it("copes with hidden likes and missing stats", () => {
    const s = scoreCreator({ subscriberCount: null, avgViews: null, avgLikes: null, avgComments: null, texts: [], countryEvidence: "SEARCH_REGION_INFERRED" });
    expect(s.engagementRate).toBeNull();
    expect(s.engagementScore).toBe(0);
    expect(s.explanation.audience.inferred).toBe(true);
  });
});

describe("market metrics", () => {
  const run = (country: string, artist: string, origin: string | null, genre: string, streams: number[]) => ({
    country, artist, origin, genre, weeks: streams.map((s, i) => ({ rank: i + 1, streams: s })),
  });
  const runs = [
    run("DE", "Local Star", "DE", "rap", [600, 600]),
    run("DE", "Global Act", "US", "pop", [300, 300]),
    run("DE", "Mystery", null, "rock", [100, 100]),
    run("AT", "Global Act", "US", "pop", [500]),
    run("AT", "Ösi", "AT", "rap", [500]),
  ];
  const { countries, crossCountryArtists } = marketMetrics(runs, [{ name: "local star" }]);
  const de = countries.find((c) => c.country === "DE")!;

  it("splits local, international and unknown streams", () => {
    expect(de.metrics.localVsInternational.localShare).toBe(0.6);
    expect(de.metrics.localVsInternational.internationalShare).toBe(0.3);
    expect(de.metrics.localVsInternational.unknownOriginShare).toBe(0.1);
  });
  it("dominance, cross-country share and line-up overlap", () => {
    expect(de.metrics.artistDominance.score).toBe(100); // 3 artists: top 5 = everything
    expect(de.metrics.artistDominance.hhi).toBe(0.46); // .36 + .09 + .01
    expect(de.metrics.crossCountryPopularity.artists).toEqual(["Global Act"]);
    expect(crossCountryArtists).toEqual([{ artist: "Global Act", origin: "US", markets: ["AT", "DE"], totalStreams: 1100, onLineup: false }]);
    expect(de.metrics.beachPleaseAffinity.lineupShare).toBe(0.6);
    expect(de.metrics.beachPleaseAffinity.lineupOverlap).toBe(1); // capped at 25%
    expect(de.annualTop[0]).toMatchObject({ rank: 1, artist: "Local Star", annualStreams: 1200, onLineup: true });
  });
  it("diversity: equal split = 100, one artist = 0", () => {
    expect(normalizedEntropy([1, 1, 1])).toBeCloseTo(1);
    expect(normalizedEntropy([5])).toBe(0);
    const at = countries.find((c) => c.country === "AT")!;
    expect(at.metrics.marketDiversity.artistEntropy).toBe(1);
  });
  it("falls back to rank points without stream counts", () => {
    const r = marketMetrics([{ country: "GR", artist: "A", origin: "GR", genre: "trap", weeks: [{ rank: 1, streams: null }, { rank: 2, streams: null }] }], []);
    expect(r.countries[0].basis).toBe("RANK_POINTS");
    expect(r.countries[0].annualTop[0].annualStreams).toBeNull();
  });
});
