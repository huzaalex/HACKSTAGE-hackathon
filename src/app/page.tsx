import { Hero } from "@/components/hero";
import { StreamSnipeApp } from "@/components/app/StreamSnipeApp";
import { TOURIST_TARGET } from "@/lib/services/campaign";
import { CAMPAIGN_END } from "@/lib/domain/calendar";

// The hero gets plain values from the backend's own constants (the same ones /api/campaign returns as `target`),
// so it stays replaceable and never waits for data.
export default function Home() {
  return (
    <div id="top">
      <Hero
        targetTourists={TOURIST_TARGET}
        deadline={CAMPAIGN_END}
        ctaHref="#ranking"
        ctaLabel="See the market ranking"
        facts={["Nibiru × Beach, Please!", "International marketing intelligence", "Simulated, labelled, explainable"]}
      />
      <StreamSnipeApp />
    </div>
  );
}
