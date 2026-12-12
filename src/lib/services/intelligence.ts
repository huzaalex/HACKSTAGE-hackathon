import { prisma } from "../db";
import { strategicBreakdown } from "../domain/scoring";
import { getCountry } from "./countries";
import { factorWeightsOf, getCampaign } from "./campaign";
import { getAllocations, liveRanking, performance } from "./simulation";
import { listArtists } from "./music";
import { listCreators } from "./creators";
import { latestStrategies } from "./strategist";

/** Everything known about one market, each part carrying its provenance status. */
export async function countryIntelligence(code: string) {
  const country = await getCountry(code);
  const c = await getCampaign();
  const ranking = await liveRanking(); // first: creates the run if none exists, before parallel readers
  const [perf, alloc, top, rising, booking, creators, strategies, sources] = await Promise.all([
    performance({ country: country.code }),
    getAllocations(),
    listArtists({ country: country.code, view: "top" }),
    listArtists({ country: country.code, view: "rising" }),
    listArtists({ country: country.code, view: "booking", limit: 5 }),
    listCreators(country.code, { limit: 10 }),
    latestStrategies(country.code, 1),
    prisma.dataSource.findMany(),
  ]);
  return {
    country,
    strategic: { ...strategicBreakdown(country, factorWeightsOf(c)), status: country.scoreStatus },
    ranking: ranking.rows.find((r) => r.country.code === country.code),
    performance: { status: "SIMULATED", rows: perf.rows },
    nextAllocation: {
      week: alloc.week,
      recommended: alloc.recommended.find((r) => r.country.code === country.code) ?? null,
      confirmed: alloc.confirmed.find((r) => r.country.code === country.code) ?? null,
    },
    artists: { top: top.artists, rising: rising.artists, bookingCandidates: booking.artists },
    creators,
    latestStrategy: strategies[0] ?? null,
    sources,
  };
}
