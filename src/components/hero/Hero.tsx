"use client";

/**
 * Temporary hero. Self-contained on purpose: it imports nothing from the dashboard, the store or the API,
 * and the page only passes it plain values. Swap this folder for the final hero without touching anything else.
 * See ./README.md for the contract.
 */
import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowDown } from "lucide-react";
import { FluidType } from "@/components/ui/fluid-type";
import { LiquidGlassButton } from "@/components/ui/apple-tahoe-liquid-glass-button";

export interface HeroProps {
  /** International tourist target, e.g. 150000. */
  targetTourists: number;
  /** Target date as YYYY-MM-DD. */
  deadline: string;
  /** Anchor the call to action scrolls to, e.g. "#ranking". */
  ctaHref: string;
  ctaLabel?: string;
  /** Optional facts shown under the number. */
  facts?: string[];
  /** Background photo (public path). Defaults to the night-vision crowd. */
  image?: string;
}

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`))
    .toUpperCase();

export function Hero({
  targetTourists,
  deadline,
  ctaHref,
  ctaLabel = "See the market ranking",
  facts = [],
  image = "/images/hero-crowd-nightvision.jpg",
}: HeroProps) {
  const year = deadline.slice(0, 4);
  const target = new Intl.NumberFormat("en-GB").format(targetTourists);
  // FluidType needs WebGL2; without it the canvas stays empty, so the number falls back to outlined CSS type.
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => {
    setWebgl(!!document.createElement("canvas").getContext("webgl2"));
  }, []);

  return (
    <section
      aria-label={`Road to ${target} international tourists by ${formatDate(deadline)}`}
      className="relative isolate flex min-h-[640px] flex-col overflow-hidden bg-night h-[100svh] max-h-[1080px]"
    >
      <Image
        src={image}
        alt=""
        fill
        preload
        loading="eager"
        fetchPriority="high"
        sizes="100vw"
        className="-z-20 object-cover object-[50%_35%] opacity-80"
      />
      {/* legibility: darken the top for the navbar, melt the bottom into the page */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_85%_at_50%_40%,transparent_35%,rgb(5_5_5/0.75)_100%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-gradient-to-b from-night/85 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[55%] bg-gradient-to-t from-night via-night/80 to-transparent" />
      <div aria-hidden className="grain pointer-events-none absolute inset-0 -z-10" />

      <div className="relative mx-auto flex w-full max-w-[1520px] flex-1 flex-col px-5 pt-28 pb-10 sm:px-8 md:pt-32 lg:px-12">
        <p className="kicker animate-rise flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
          <span className="inline-block h-2 w-2 rounded-full bg-acid shadow-[0_0_12px_#00ff00]" aria-hidden />
          Road to {target}
          <span className="text-ink-4" aria-hidden>/</span>
          Beach, Please! {year} international campaign
        </p>

        <div className="relative mt-4 min-h-[180px] flex-1">
          {webgl !== false && (
            <FluidType
              lines={[target]}
              className="font-display absolute inset-0"
              colors={["#03260c", "#00ff00", "#3b0846", "#e24cf8"]}
              outline="rgba(255,255,255,0.78)"
              spill={0.12}
              aberration={60}
            />
          )}
          {webgl === false && (
            <p
              className="display absolute inset-0 flex items-center justify-center text-[clamp(96px,26vw,440px)] text-transparent [-webkit-text-stroke:2px_rgba(255,255,255,0.8)]"
              aria-hidden
            >
              {target}
            </p>
          )}
        </div>

        <div className="mt-6 grid items-end gap-6 md:grid-cols-[1fr_auto]">
          <div className="animate-rise [animation-delay:120ms]">
            <h1 className="display text-balance text-[clamp(34px,4.6vw,68px)] text-ink">
              International tourists
              <span className="text-acid"> by {formatDate(deadline)}</span>
            </h1>
            {facts.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
                {facts.map((f) => (
                  <li key={f} className="kicker text-ink-2">
                    {f}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="animate-rise [animation-delay:240ms]">
            <LiquidGlassButton asChild appearance="dark" interactive size="default" tint="#0b3d10">
              <a href={ctaHref} className="group gap-3 text-[13px] font-extrabold uppercase tracking-[0.08em] text-white">
                {ctaLabel}
                <ArrowDown className="h-4 w-4 transition-transform duration-300 group-hover:translate-y-0.5" aria-hidden />
              </a>
            </LiquidGlassButton>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Hero;
