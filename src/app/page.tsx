import { Hero } from "@/components/hero";
import { StreamSnipeApp } from "@/components/app/StreamSnipeApp";
import { CAMPAIGN_END } from "@/lib/domain/calendar";

// The hero gets plain values from the backend's own constants (the same ones /api/campaign returns as `target`),
// so it stays replaceable and never waits for data.
export default function Home() {
  return (
    <div id="top">
      <Hero
        deadline={CAMPAIGN_END}
        ctaHref="#ranking"
        ctaLabel="See the market ranking"
      />
      <StreamSnipeApp />
    </div>
  );
}
