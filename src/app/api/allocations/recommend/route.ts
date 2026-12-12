import { route } from "@/lib/api";
import { recommendAllocations } from "@/lib/services/simulation";

export const POST = route(async () => recommendAllocations());
