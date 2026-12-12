import { route } from "@/lib/api";
import { countryIntelligence } from "@/lib/services/intelligence";

export const GET = route(async (_req, p) => countryIntelligence(p.code));
