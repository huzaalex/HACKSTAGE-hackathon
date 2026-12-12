"use client";

import { Section } from "@/components/common/Section";
import { ControlDeck } from "./ControlDeck";
import { WeekSummary } from "./WeekSummary";
import { AllocationEditor } from "./AllocationEditor";
import { CampaignSetup } from "./CampaignSetup";

export function SimulatorSection() {
  return (
    <Section
      id="simulator"
      index="03"
      kicker="Campaign simulator"
      title="Run the campaign week by week"
      lede={
        <>
          Each step is simulated by the backend: the confirmed split is spent, every market answers with a seeded response around its fixed CPA, and
          the ranking, budgets and recommendations update. Results are simulated, not measured.
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <ControlDeck />
        <WeekSummary />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:items-start">
        <AllocationEditor />
        <CampaignSetup />
      </div>
    </Section>
  );
}
