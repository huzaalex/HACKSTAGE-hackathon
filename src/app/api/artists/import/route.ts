import { z } from "zod";
import { body, route } from "@/lib/api";
import { importArtists } from "@/lib/services/music";

// empty body = re-import data/artists.csv (+ data/artist_weekly_rankings.csv)
const input = z.object({ artistsCsv: z.string().max(5_000_000).optional(), historyCsv: z.string().max(20_000_000).optional() }).strict();

export const POST = route(async (req) => importArtists(await body(req, input)));
