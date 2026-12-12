import { route } from "@/lib/api";
import { rankingHistory } from "@/lib/services/simulation";

export const GET = route(async () => rankingHistory());
