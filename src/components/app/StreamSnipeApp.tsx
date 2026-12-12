"use client";

import { useEffect } from "react";
import { actions } from "@/lib/client/store";
import { Navbar } from "./Navbar";
import { Ticker } from "./Ticker";
import { OverviewSection } from "@/components/overview/OverviewSection";
import { RankingSection } from "@/components/ranking/RankingSection";
import { SimulatorSection } from "@/components/simulator/SimulatorSection";
import { AnalyticsSection } from "@/components/analytics/AnalyticsSection";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { CountryPanel } from "@/components/country/CountryPanel";
import { Toasts } from "@/components/common/Toasts";
import { SourceTag } from "@/components/common/SourceTag";

/** Everything below the hero. Independent of the hero, which the page renders separately. */
export function StreamSnipeApp() {
  useEffect(() => {
    void actions.boot();
  }, []);
  return (
    <>
      <Navbar />
      <main>
        <Ticker />
        <OverviewSection />
        <RankingSection />
        <SimulatorSection />
        <AnalyticsSection />
        <SettingsSection />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8 lg:px-12">
          <p className="display text-[20px]">
            Stream<span className="text-acid">-</span>Snipe
          </p>
          <p className="flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
            Marketing intelligence for Nibiru × Beach, Please!. Simulated results are labelled <SourceTag status="SIMULATED" /> and are not
            verified attendance.
          </p>
        </div>
      </footer>
      <CountryPanel />
      <Toasts />
    </>
  );
}
