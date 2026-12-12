import { z } from "zod";
import { query, route } from "@/lib/api";
import { getAllocations } from "@/lib/services/simulation";

const q = z.object({ week: z.coerce.number().int().min(1).optional() });

export const GET = route(async (req) => getAllocations(query(req, q).week));
