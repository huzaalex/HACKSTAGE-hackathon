/** Bounds of the editable foreign visitors target. The value lives on Campaign.touristTarget (default in prisma/schema.prisma). */
export const TOURIST_TARGET = { min: 10_000, max: 500_000, step: 1_000 } as const;

export const clampTouristTarget = (n: number) => Math.min(TOURIST_TARGET.max, Math.max(TOURIST_TARGET.min, Math.round(n)));
