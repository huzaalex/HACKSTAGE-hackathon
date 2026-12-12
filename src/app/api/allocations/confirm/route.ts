import { body, route } from "@/lib/api";
import { confirmAllocations, confirmInput } from "@/lib/services/simulation";

export const POST = route(async (req) => confirmAllocations(await body(req, confirmInput)));
