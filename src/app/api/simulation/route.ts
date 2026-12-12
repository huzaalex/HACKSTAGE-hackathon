import { route } from "@/lib/api";
import { simulationState } from "@/lib/services/simulation";

export const GET = route(async () => simulationState());
