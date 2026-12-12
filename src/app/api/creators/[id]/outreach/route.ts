import { z } from "zod";
import { body, route } from "@/lib/api";
import { OUTREACH_VARIANTS, generateOutreach, listOutreach } from "@/lib/services/outreach";

export const GET = route(async (_req, p) => listOutreach(p.id));
export const POST = route(async (req, p) => {
  const { variant } = await body(req, z.object({ variant: z.enum(OUTREACH_VARIANTS).default("short") }).strict());
  return generateOutreach(p.id, variant);
});
