import { z } from "zod";
import { body, query, route } from "@/lib/api";
import { generateStrategy, latestStrategies, strategyInput } from "@/lib/services/strategist";

export const GET = route(async (req) => latestStrategies(query(req, z.object({ country: z.string().length(2) })).country));
export const POST = route(async (req) => generateStrategy(await body(req, strategyInput)));
