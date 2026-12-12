import { body, route } from "@/lib/api";
import { countryPatch, getCountry, updateCountry } from "@/lib/services/countries";

export const GET = route(async (_req, p) => getCountry(p.code));
export const PATCH = route(async (req, p) => updateCountry(p.code, await body(req, countryPatch)));
