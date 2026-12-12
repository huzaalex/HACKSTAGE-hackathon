import { body, route } from "@/lib/api";
import { campaignPatch, campaignState, updateCampaign } from "@/lib/services/campaign";

export const GET = route(async () => campaignState());
export const PATCH = route(async (req) => updateCampaign(await body(req, campaignPatch)));
