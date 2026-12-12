import { z } from "zod";
import { query, route } from "@/lib/api";
import { listCreators } from "@/lib/services/creators";

const q = z.object({
  country: z.string().length(2).optional(),
  status: z.enum(["VERIFIED_API", "SIMULATED", "AI_ESTIMATED"]).optional(),
  platform: z.enum(["youtube", "tiktok", "instagram"]).optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export const GET = route(async (req) => {
  const { country, ...opts } = query(req, q);
  return listCreators(country, opts);
});
