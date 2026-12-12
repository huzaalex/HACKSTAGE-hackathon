import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { Country } from "@prisma/client";
import { prisma } from "../db";
import { AppError, notFound } from "../errors";
import { PROVENANCE } from "../domain/provenance";

// data/ is read at runtime, not bundled
export const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "data");

const score = z.coerce.number().min(0).max(100);
const countryCsvRow = z.object({
  country_code: z.string().trim().toUpperCase().length(2),
  country_name: z.string().trim().min(1),
  language: z.string().trim().toLowerCase().min(2).max(3),
  cpa_eur: z.coerce.number().positive(),
  cpa_status: z.enum(PROVENANCE),
  potential: score,
  accessibility: score,
  lineup_fit: score,
  score_status: z.enum(PROVENANCE),
});

/** Upserts countries from data/countries.csv. Existing rows keep user edits unless overwrite=true. */
export async function importCountriesCsv(file = path.join(DATA_DIR, "countries.csv"), overwrite = false) {
  const records = parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8"), { columns: true, skip_empty_lines: true, trim: true, bom: true });
  const rows = z.array(countryCsvRow).parse(records);
  for (const r of rows) {
    const data = {
      name: r.country_name,
      language: r.language,
      cpa: r.cpa_eur,
      cpaStatus: r.cpa_status,
      potential: r.potential,
      accessibility: r.accessibility,
      lineupFit: r.lineup_fit,
      scoreStatus: r.score_status,
    };
    await prisma.country.upsert({ where: { code: r.country_code }, create: { code: r.country_code, ...data }, update: overwrite ? data : {} });
  }
  return rows.length;
}

export const listCountries = (includeInactive = false) =>
  prisma.country.findMany({ where: includeInactive ? {} : { active: true }, orderBy: { code: "asc" } });

export async function getCountry(code: string): Promise<Country> {
  const c = await prisma.country.findUnique({ where: { code: code.toUpperCase() } });
  if (!c) throw notFound(`Country ${code}`);
  return c;
}

export const countryInput = z.object({
  code: z.string().trim().toUpperCase().length(2),
  name: z.string().trim().min(1),
  language: z.string().trim().toLowerCase().min(2).max(3),
  cpa: z.number().positive(),
  potential: z.number().min(0).max(100),
  accessibility: z.number().min(0).max(100),
  lineupFit: z.number().min(0).max(100),
  minAllocationPct: z.number().min(0).max(1).nullish(),
  maxAllocationPct: z.number().min(0).max(1).nullish(),
});

export async function createCountry(input: z.infer<typeof countryInput>) {
  if (await prisma.country.findUnique({ where: { code: input.code } }))
    throw new AppError(`Country ${input.code} already exists`, "CONFLICT", 409);
  return prisma.country.create({ data: { ...input, cpaStatus: "USER_PROVIDED", scoreStatus: "USER_PROVIDED" } });
}

export const countryPatch = countryInput.omit({ code: true }).partial().extend({ active: z.boolean().optional() });

/** Manual edits mark the edited values USER_PROVIDED. */
export async function updateCountry(code: string, patch: z.infer<typeof countryPatch>) {
  const c = await getCountry(code);
  const min = patch.minAllocationPct !== undefined ? patch.minAllocationPct : c.minAllocationPct;
  const max = patch.maxAllocationPct !== undefined ? patch.maxAllocationPct : c.maxAllocationPct;
  if (min != null && max != null && min > max) throw new AppError("minAllocationPct must be ≤ maxAllocationPct", "INVALID_LIMITS");
  const touchesScores = ["potential", "accessibility", "lineupFit"].some((k) => k in patch);
  return prisma.country.update({
    where: { id: c.id },
    data: {
      ...patch,
      ...(touchesScores ? { scoreStatus: "USER_PROVIDED" } : {}),
      ...(patch.cpa !== undefined ? { cpaStatus: "USER_PROVIDED" } : {}),
    },
  });
}
