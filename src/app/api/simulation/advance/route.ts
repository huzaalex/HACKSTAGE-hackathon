import { route } from "@/lib/api";
import { advanceWeek } from "@/lib/services/simulation";

export const POST = route(async () => advanceWeek());
