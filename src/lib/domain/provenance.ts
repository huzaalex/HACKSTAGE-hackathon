export const PROVENANCE = ["VERIFIED_API", "USER_PROVIDED", "CALCULATED", "AI_ESTIMATED", "SIMULATED"] as const;
export type Provenance = (typeof PROVENANCE)[number];
