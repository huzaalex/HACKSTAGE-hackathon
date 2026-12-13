import { z } from "zod";
import { body, route } from "@/lib/api";
import { discoverSocialCreators } from "@/lib/services/socialCreators";

const input = z.object({ country: z.string().trim().length(2), force: z.boolean().optional() }).strict();

export const POST = route(async (req) => {
  const { country, ...opts } = await body(req, input);
  return discoverSocialCreators(country, opts);
});
