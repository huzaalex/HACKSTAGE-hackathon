import { body, route } from "@/lib/api";
import { countryInput, createCountry, listCountries } from "@/lib/services/countries";

export const GET = route(async (req) => listCountries(new URL(req.url).searchParams.get("includeInactive") === "true"));
export const POST = route(async (req) => createCountry(await body(req, countryInput)));
