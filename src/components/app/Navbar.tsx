"use client";

import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/client/store";
import { pad2 } from "@/lib/client/format";
import { SECTIONS, type SectionId } from "./nav";

function useActiveSection() {
  const [active, setActive] = useState<SectionId | null>(null);
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id as SectionId);
      },
      { rootMargin: "-45% 0px -54% 0px" },
    );
    els.forEach((e) => io.observe(e));
    // above the first section (hero) nothing is active
    const onScroll = () => {
      const first = els[0];
      if (first && first.getBoundingClientRect().top > window.innerHeight * 0.46) setActive(null);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  return active;
}

export function Navbar() {
  const active = useActiveSection();
  const [open, setOpen] = useState(false);
  const cal = useStore((s) => s.campaign.data?.calendar);
  const apiDown = useStore((s) => s.campaign.error?.code === "NETWORK");

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      {/* refraction map for .liquid-glass (globals.css); hidden, only referenced by backdrop-filter */}
      <svg aria-hidden className="pointer-events-none absolute h-0 w-0">
        <filter id="liquid-glass-filter" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.008 0.02" numOctaves="2" seed="7" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="28" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <nav
        aria-label="Sections"
        className="liquid-glass mx-auto grid h-14 max-w-[1520px] grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-full pl-5 pr-2"
      >
        <a href="#top" className="shrink-0 justify-self-start" aria-label="Stream Snipe, back to top">
          <span className="display text-[22px] leading-none tracking-[0.01em]">Stream Snipe</span>
        </a>

        <ul className="hidden items-center gap-0.5 lg:flex">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={active === s.id ? "true" : undefined}
                className={cn(
                  "flex h-9 items-center rounded-full px-3.5 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors duration-200",
                  active === s.id ? "bg-white/[0.12] text-ink" : "text-ink-2 hover:bg-white/[0.06] hover:text-ink",
                )}
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="col-start-3 flex items-center gap-2 justify-self-end">
          <a
            href="#simulator"
            className="num hidden h-9 items-center gap-2 rounded-full border border-line-2 bg-surface-2/70 px-3.5 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-2 hover:border-line-3 sm:flex"
            title={apiDown ? "API unreachable" : "Current simulation week"}
          >
            {cal ? (
              <>
                Week <span className="text-ink">{pad2(cal.currentWeek)}</span>/{pad2(cal.totalWeeks)}
              </>
            ) : apiDown ? (
              "API offline"
            ) : (
              "Loading"
            )}
          </a>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/5 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>
      {open && (
        <ul id="mobile-nav" className="animate-rise mx-auto mt-2 max-w-[1520px] rounded-[4px] border border-line-2 bg-night/95 p-2 backdrop-blur-md lg:hidden">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={() => setOpen(false)}
                aria-current={active === s.id ? "true" : undefined}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-[3px] px-3 font-mono text-[12px] uppercase tracking-[0.1em]",
                  active === s.id ? "bg-white/[0.06] text-ink" : "text-ink-2",
                )}
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
