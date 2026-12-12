// Live check of the configured LLM provider: one outreach draft + one strategy (costs a few API calls).
//   npx tsx --env-file=.env scripts/llm-smoke.ts [PL]
import { prisma } from "../src/lib/db";
import { generateOutreach } from "../src/lib/services/outreach";
import { generateStrategy } from "../src/lib/services/strategist";

async function main() {
  const code = process.argv[2] ?? "PL";
  const c = await prisma.creator.findFirst({ where: { country: { code } }, orderBy: { overallScore: "desc" } });
  const o = await generateOutreach(c!.id, "short");
  console.log(`OUTREACH ${o.generator} ${o.model} lang=${o.language}\n${o.subject}\n${o.message}\nEN: ${o.englishSummary}\n`);

  const s = await generateStrategy({ country: code, explanationLanguage: "en" });
  console.log(`STRATEGY ${s.ai.model}`);
  console.log("angle:", s.ai.campaignAngle);
  console.log("slogans:", s.ai.slogans.map((x) => x.text).join(" | "));
  console.log("creators:", s.ai.recommendedCreators.length, "outreach:", s.ai.outreachMessages.length);
  console.log("artists:", s.ai.localArtists.map((x) => x.name).join(", "));
  console.log("removed:", s.removedUnsupportedReferences);
  console.log("caveats:", s.ai.dataCaveats.join(" | "));
  console.log("scenarios:", s.calculated.scenarios.map((x) => `${x.name}: €${x.weeklyBudget} → ${x.tourists.toFixed(0)} tourists/wk`).join("; "));
}

main()
  .catch((e) => {
    console.error("FAIL", e.code, e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
