import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Artist } from "@prisma/client";
import { prisma } from "../db";
import { AppError, notFound } from "../errors";
import { HIPHOP_GENRES, analyzeArtists, parseArtistsCsv, parseHistoryCsv, parseLineupCsv, trendOf } from "../domain/artists";
import { marketMetrics } from "../domain/market-metrics";
import { DATA_DIR } from "./countries";

export const ARTISTS_FILE = path.join(DATA_DIR, "artists.csv");
export const HISTORY_FILE = path.join(DATA_DIR, "artist_weekly_rankings.csv");

/**
 * Imports artist charts. CSV text wins over files; history is optional.
 * Artists of every country present in the import are replaced; other countries are untouched.
 */
export async function importArtists(input: { artistsCsv?: string; historyCsv?: string } = {}) {
  let artistsText = input.artistsCsv;
  if (artistsText === undefined) {
    if (!existsSync(ARTISTS_FILE)) throw new AppError(`Artist CSV not found at data/artists.csv`, "CSV_MISSING", 404);
    artistsText = readFileSync(ARTISTS_FILE, "utf8");
  }
  const historyText = input.historyCsv ?? (input.artistsCsv === undefined && existsSync(HISTORY_FILE) ? readFileSync(HISTORY_FILE, "utf8") : "");
  const a = parseArtistsCsv(artistsText);
  const h = historyText ? parseHistoryCsv(historyText) : { rows: [], errors: [] };
  if (!a.rows.length) throw new AppError("No valid artist rows to import", "CSV_INVALID", 400, { errors: [...a.errors, ...h.errors] });

  const countries = await prisma.country.findMany();
  const idByCode = new Map(countries.map((c) => [c.code, c.id]));
  const errors = [...a.errors, ...h.errors.map((e) => `history ${e}`)];
  const known = a.rows.filter((r) => {
    if (idByCode.has(r.country_code)) return true;
    errors.push(`Unknown country ${r.country_code} for ${r.artist_name}`);
    return false;
  });
  const analyzed = analyzeArtists(known, h.rows);
  const sourceKey = input.artistsCsv === undefined ? "csv:artists" : "csv:artists-upload";
  const codes = [...new Set(known.map((r) => r.country_code))];

  await prisma.$transaction(async (tx) => {
    await tx.artist.deleteMany({ where: { countryId: { in: codes.map((c) => idByCode.get(c)!) } } });
    for (const r of analyzed) {
      await tx.artist.create({
        data: {
          countryId: idByCode.get(r.country_code)!,
          name: r.artist_name,
          origin: r.origin_country ?? null,
          genre: r.genre,
          currentRank: r.current_rank,
          previousRank: r.previous_rank ?? null,
          popularity: r.popularity,
          growthRate: r.growth_rate,
          momentumScore: r.momentum.score,
          festivalFitScore: r.festivalFit.score,
          sourceKey,
          status: r.data_status,
          history: { create: r.history.map((x) => ({ weekStart: new Date(`${x.week_start}T00:00:00Z`), rank: x.rank, streams: x.streams ?? null, status: x.data_status })) },
        },
      });
    }
    const statuses = [...new Set(known.map((r) => r.data_status))];
    await tx.dataSource.upsert({
      where: { key: sourceKey },
      create: { key: sourceKey, name: "Artist charts CSV", status: statuses.length === 1 ? statuses[0] : "USER_PROVIDED", retrievedAt: new Date() },
      update: { status: statuses.length === 1 ? statuses[0] : "USER_PROVIDED", retrievedAt: new Date() },
    });
  });
  return { imported: analyzed.length, countries: codes, historyRows: h.rows.length, errors };
}

export const LINEUP_FILE = path.join(DATA_DIR, "festival_lineup.csv");

/** The five market metrics + annual top artists, from the stored charts and data/festival_lineup.csv. */
export async function musicMarkets(country?: string) {
  const lineup = existsSync(LINEUP_FILE) ? parseLineupCsv(readFileSync(LINEUP_FILE, "utf8")) : { rows: [], errors: ["data/festival_lineup.csv not found"] };
  const artists = await prisma.artist.findMany({
    include: { country: { select: { code: true } }, history: { orderBy: { weekStart: "asc" }, select: { rank: true, streams: true } } },
  });
  const runs = artists.map((a) => ({
    country: a.country.code,
    artist: a.name,
    origin: a.origin,
    genre: a.genre,
    // no history = one week at the current rank
    weeks: a.history.length ? a.history : [{ rank: a.currentRank, streams: null }],
  }));
  const { countries, crossCountryArtists } = marketMetrics(runs, lineup.rows.map((l) => ({ name: l.artist_name })));
  const code = country?.toUpperCase();
  if (code && !countries.some((c) => c.country === code)) throw notFound(`Chart data for ${code}`);
  const chartStatuses = [...new Set(artists.map((a) => a.status))];
  const lineupStatuses = [...new Set(lineup.rows.map((l) => l.data_status))];
  return {
    status: "CALCULATED",
    dataStatuses: { charts: chartStatuses, lineup: lineupStatuses },
    note:
      "Metrics are CALCULATED from the stored charts. Demo charts and the demo line-up are SIMULATED: replace data/festival_lineup.csv with the real line-up.",
    lineupErrors: lineup.errors,
    countries: code ? countries.filter((c) => c.country === code) : countries,
    crossCountryArtists: code ? crossCountryArtists.filter((a) => a.markets.includes(code)) : crossCountryArtists,
  };
}

export const ARTIST_VIEWS =["all", "top", "rising", "declining", "hiphop", "booking"] as const;
export type ArtistView = (typeof ARTIST_VIEWS)[number];

const shape = (a: Artist & { country: { code: string }; history?: { weekStart: Date; rank: number }[] }) => ({
  id: a.id,
  country: a.country.code,
  name: a.name,
  origin: a.origin,
  isLocal: a.origin ? a.origin === a.country.code : null,
  genre: a.genre,
  currentRank: a.currentRank,
  previousRank: a.previousRank,
  rankChange: a.previousRank ? a.previousRank - a.currentRank : null,
  popularity: a.popularity,
  growthRate: a.growthRate,
  momentumScore: a.momentumScore,
  trend: trendOf(a.momentumScore),
  festivalFitScore: a.festivalFitScore,
  isHipHop: HIPHOP_GENRES.has(a.genre),
  status: a.status,
  scoresStatus: "CALCULATED",
  history: a.history?.map((h) => ({ weekStart: h.weekStart.toISOString().slice(0, 10), rank: h.rank })),
});

export async function listArtists(opts: { country?: string; view?: ArtistView; limit?: number }) {
  const view = opts.view ?? "all";
  const rows = await prisma.artist.findMany({
    where: opts.country ? { country: { code: opts.country.toUpperCase() } } : {},
    include: { country: { select: { code: true } }, history: { orderBy: { weekStart: "asc" }, select: { weekStart: true, rank: true } } },
  });
  let out = rows.map(shape);
  switch (view) {
    case "top":
      out = out.filter((a) => a.currentRank <= 10).sort((x, y) => x.country.localeCompare(y.country) || x.currentRank - y.currentRank);
      break;
    case "rising":
      out = out.filter((a) => a.trend === "RISING").sort((x, y) => y.momentumScore - x.momentumScore);
      break;
    case "declining":
      out = out.filter((a) => a.trend === "DECLINING").sort((x, y) => x.momentumScore - y.momentumScore);
      break;
    case "hiphop":
      out = out.filter((a) => a.isHipHop).sort((x, y) => y.festivalFitScore - x.festivalFitScore);
      break;
    case "booking":
      out = out.filter((a) => a.festivalFitScore >= 65).sort((x, y) => y.festivalFitScore - x.festivalFitScore);
      break;
    default:
      out.sort((x, y) => x.country.localeCompare(y.country) || x.currentRank - y.currentRank);
  }
  return {
    view,
    count: out.length,
    note: "Momentum and festival fit are CALCULATED; underlying chart data carries its own status (demo data is SIMULATED).",
    artists: opts.limit ? out.slice(0, opts.limit) : out,
  };
}
