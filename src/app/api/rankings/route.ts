import { z } from "zod";
import { query, route } from "@/lib/api";
import { liveRanking, storedRanking } from "@/lib/services/simulation";

const q = z.object({ week: z.coerce.number().int().min(0).optional() });

export const GET = route(async (req) => {
  const { week } = query(req, q);
  return week === undefined ? liveRanking() : storedRanking(week);
});
