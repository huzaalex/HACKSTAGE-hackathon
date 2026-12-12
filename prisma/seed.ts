import { prisma } from "../src/lib/db";
import { importCountriesCsv } from "../src/lib/services/countries";
import { getCampaign } from "../src/lib/services/campaign";
import { importArtists } from "../src/lib/services/music";
import { loadSimulatedCreators } from "../src/lib/services/creators";
import { simulationState } from "../src/lib/services/simulation";

async function main() {
  await prisma.dataSource.upsert({
    where: { key: "seed:countries" },
    update: {},
    create: {
      key: "seed:countries",
      name: "Market list",
      status: "USER_PROVIDED",
      description: "CPA values from the brief (USER_PROVIDED). Initial strategic scores are AI_ESTIMATED until edited.",
    },
  });
  const countries = await importCountriesCsv();
  await getCampaign();
  const artists = await importArtists();
  const creators = await loadSimulatedCreators();
  const sim = await simulationState(); // creates the run and its week-0 ranking
  console.log(
    `Seeded ${countries} countries, ${artists.imported} artists (${artists.errors.length} row errors), ` +
      `${creators} SIMULATED creators, run ${sim.runId} (${sim.totalWeeks} weeks).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
