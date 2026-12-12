import { z } from "zod";
import { query, route } from "@/lib/api";
import { performance } from "@/lib/services/simulation";

const q = z.object({ week: z.coerce.number().int().min(1).optional(), country: z.string().length(2).optional() });

export const GET = route(async (req) => performance(query(req, q)));
