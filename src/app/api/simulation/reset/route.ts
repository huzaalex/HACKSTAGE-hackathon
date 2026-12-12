import { z } from "zod";
import { body, route } from "@/lib/api";
import { resetSimulation } from "@/lib/services/simulation";

export const POST = route(async (req) => {
  const { seed } = await body(req, z.object({ seed: z.number().int().optional() }).strict());
  return resetSimulation(seed);
});
