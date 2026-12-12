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
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const cal = useStore((s) => s.campaign.data?.calendar);
  const apiDown = useStore((s) => s.campaign.error?.code === "NETWORK");
  const busy = useStore((s) => s.sim.busy);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <nav
        aria-label="Sections"
        className={cn(
          "mx-auto flex h-14 max-w-[1520px] items-center gap-3 rounded-[4px] border pl-4 pr-2 transition-[background-color,border-color,backdrop-filter] duration-300",
          scrolled || open ? "border-line-2 bg-night/88 backdrop-blur-md" : "border-transparent bg-transparent",
        )}
      >
        <a href="#top" className="flex shrink-0 items-baseline gap-2" aria-label="Stream-Snipe, back to top">
          <span className="display text-[22px] leading-none tracking-[0.01em]">
            Stream<span className="text-acid">-</span>Snipe
          </span>
          <span className="label hidden text-ink-3 sm:inline">for Nibiru × Beach, Please!</span>
        </a>

        <ul className="mx-auto hidden items-center gap-0.5 lg:flex">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={active === s.id ? "true" : undefined}
                className={cn(
                  "relative flex h-9 items-center rounded-[3px] px-3 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors",
                  active === s.id ? "text-ink" : "text-ink-3 hover:text-ink",
                )}
              >
                {active === s.id && <span aria-hidden className="mr-2 h-1.5 w-1.5 rounded-full bg-acid shadow-[0_0_8px_#00ff00]" />}
                {s.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <a
            href="#simulator"
            className="num hidden h-9 items-center gap-2 rounded-[3px] border border-line-2 bg-surface-2/70 px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-2 hover:border-line-3 sm:flex"
            title={apiDown ? "API unreachable" : "Current simulation week"}
          >
            <span
              aria-hidden
              className={cn("h-1.5 w-1.5 rounded-full", apiDown ? "bg-red" : busy ? "animate-pulse-dot bg-gold" : "bg-acid")}
            />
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
            className="flex h-9 w-9 items-center justify-center rounded-[3px] text-ink-2 hover:bg-white/5 lg:hidden"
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
                <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", active === s.id ? "bg-acid" : "bg-line-3")} />
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
