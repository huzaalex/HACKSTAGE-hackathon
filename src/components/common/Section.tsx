"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Page section with an anchor id (navbar target), a numbered kicker and a poster-type title. */
export function Section({
  id,
  index,
  kicker,
  title,
  lede,
  actions,
  children,
  className,
}: {
  id: string;
  index: string;
  kicker: string;
  /** Without a title the kicker becomes the section heading, so the heading outline stays intact. */
  title?: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const Kicker = title ? "p" : "h2";
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("section-anchor relative border-t border-line", className)}>
      <div className="mx-auto w-full max-w-[1520px] px-5 py-16 sm:px-8 md:py-20 lg:px-12">
        <Reveal>
          <header className="mb-10 grid gap-6 md:mb-12 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <Kicker id={title ? undefined : `${id}-title`} className="kicker flex items-center gap-3">
                <span className="text-acid">{index}</span>
                <span aria-hidden className="h-px w-8 bg-line-3" />
                {kicker}
              </Kicker>
              {title && (
                <h2 id={`${id}-title`} className="display mt-4 text-[clamp(40px,5.4vw,76px)]">
                  {title}
                </h2>
              )}
              {lede && <div className="mt-4 max-w-[68ch] text-[15px] leading-relaxed text-ink-2">{lede}</div>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </header>
        </Reveal>
        {children}
      </div>
    </section>
  );
}

/** Fades content up the first time it enters the viewport. */
export function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cn(
        "transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none",
        shown ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
