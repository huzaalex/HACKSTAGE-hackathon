import { z } from "zod";
import { body, route } from "@/lib/api";
import { campaignState, updateFactorWeights } from "@/lib/services/campaign";

const pct = z.number().min(0).max(100);

export const GET = route(async () => (await campaignState()).campaign.factorWeightsPct);
export const PUT = route(async (req) =>
  updateFactorWeights(await body(req, z.object({ potential: pct, accessibility: pct, lineupFit: pct }).strict())),
);
