import { z } from "zod";
import { body, route } from "@/lib/api";
import { discoverCreators } from "@/lib/services/creators";

const input = z
  .object({ country: z.string().trim().length(2), query: z.string().trim().max(120).optional(), force: z.boolean().optional() })
  .strict();

export const POST = route(async (req) => {
  const { country, ...opts } = await body(req, input);
  return discoverCreators(country, opts);
});
