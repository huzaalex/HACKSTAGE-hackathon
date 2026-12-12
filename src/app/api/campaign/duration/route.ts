import { z } from "zod";
import { query, route } from "@/lib/api";
import { previewDuration } from "@/lib/services/campaign";

const q = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  totalBudget: z.coerce.number().nonnegative().optional(),
  weeklyBudget: z.coerce.number().nonnegative().optional(),
});

// pure calculation: nothing is stored
export const GET = route(async (req) => previewDuration(query(req, q)));
