import { z } from "zod";
import { query, route } from "@/lib/api";
import { musicMarkets } from "@/lib/services/music";

const q = z.object({ country: z.string().length(2).optional() });

export const GET = route(async (req) => musicMarkets(query(req, q).country));
