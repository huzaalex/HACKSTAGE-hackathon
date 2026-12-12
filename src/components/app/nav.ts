export const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "ranking", label: "Market Ranking" },
  { id: "simulator", label: "Campaign Simulator" },
  { id: "analytics", label: "Analytics" },
  { id: "settings", label: "Settings" },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];
