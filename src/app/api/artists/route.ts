import { z } from "zod";
import { query, route } from "@/lib/api";
import { ARTIST_VIEWS, listArtists } from "@/lib/services/music";

const q = z.object({
  country: z.string().length(2).optional(),
  view: z.enum(ARTIST_VIEWS).optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export const GET = route(async (req) => listArtists(query(req, q)));
