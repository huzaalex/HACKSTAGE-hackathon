"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { FluidType } from "@/components/ui/fluid-type";

/** Same breakpoint as the hero title: below it FluidType sets "Stream" / "Snipe" on two rows. */
export const STACKED_QUERY = "(max-width: 639px)";

/** CSS cubic-bezier as a function, so the liquid brushes follow the same curves as the animated comet heads. */
function cubicBezier([x1, y1, x2, y2]: readonly number[]) {
  const at = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2;
      if (at(m, x1, x2) < x) lo = m;
      else hi = m;
    }
    return at((lo + hi) / 2, y1, y2);
  };
}
const FALL = [0.55, 0.085, 0.68, 0.53] as const; // comets: ease-in, they speed up as they fall
const SWEEP = [0.65, 0, 0.35, 1] as const; // headline line: ease-in-out
const fall = cubicBezier(FALL);
const sweep = cubicBezier(SWEEP);
const OFF = 60; // comets start and end this far past the corners

type Point = { x: number; y: number };
type Geometry = { w: number; h: number; diag: number; rows: number; rowY: (i: number) => number };

/**
 * Intro over the hero, on every page load: two comets draw an X, a line sweeps the headline row by row, then the
 * screen lights up and the overlay leaves the DOM. The comets and the line are the hero's own liquid glass cursor
 * trail (FluidType, same colours), driven along their paths by scripted brushes; only the glowing comet heads are
 * CSS. It is server-rendered, so the black frame is there from the first paint, and the hero underneath is untouched.
 * Timings, colours and sizes: the --intro-* variables in globals.css.
 */
export function HeroIntro({ title, look }: { title: RefObject<HTMLElement | null>; look: { colors: string[]; aberration: number } }) {
  const root = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  // shared with the brushes, which FluidType calls every frame: the intro's clock (ms), timings and geometry
  const clock = useRef<(() => number) | null>(null);
  const times = useRef({ comet: 0, comet2At: 0, lineAt: 0, line: 0 });
  const geo = useRef<Geometry | null>(null);
  const row = useRef(-1);

  const cometAt = (from: Point, dir: Point, delay: number): Point | null => {
    const g = geo.current;
    const now = clock.current?.();
    if (!g || now === undefined) return null;
    const p = (now - delay) / times.current.comet;
    if (p < 0 || p > 1) return null;
    const s = -OFF + fall(p) * (g.diag + 2 * OFF);
    // paint only on screen: off the edge the liquid piles up against the texture border
    return s < 0 || s > g.diag ? null : { x: from.x + (dir.x / g.diag) * s, y: from.y + (dir.y / g.diag) * s };
  };
  // brush 1: the first comet, then the headline line; brush 2: the second comet (they overlap in time)
  const brushA = () => {
    const g = geo.current;
    const now = clock.current?.();
    if (!g || now === undefined) return null;
    const T = times.current;
    if (now < T.lineAt) return cometAt({ x: g.w, y: 0 }, { x: -g.w, y: g.h }, 0);
    const each = T.line / g.rows;
    const i = Math.floor((now - T.lineAt) / each);
    if (i >= g.rows) return null;
    // lift the brush for a frame when it moves to the next row, so it doesn't draw a stroke back across
    if (i !== row.current) {
      row.current = i;
      return null;
    }
    const p = (now - T.lineAt - i * each) / each;
    const x = -OFF + sweep(p) * (g.w + 2 * OFF);
    return x < 0 || x > g.w ? null : { x, y: g.rowY(i) };
  };
  const brushB = () => {
    const g = geo.current;
    return g ? cometAt({ x: 0, y: 0 }, { x: g.w, y: g.h }, times.current.comet2At) : null;
  };

  useEffect(() => {
    const el = root.current;
    if (done || !el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setDone(true);

    const css = getComputedStyle(el);
    const num = (name: string) => parseFloat(css.getPropertyValue(name));
    const T = {
      comet: num("--intro-comet"),
      comet2At: num("--intro-comet2-at"),
      lineAt: num("--intro-line-at"),
      line: num("--intro-line"),
      revealAt: num("--intro-reveal-at"),
      reveal: num("--intro-reveal"),
    };
    times.current = T;
    const part = (name: string) => el.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
    const timing = (delay: number, duration: number, easing: string): KeyframeAnimationOptions => ({ delay, duration, easing, fill: "both" });

    // the reveal does not depend on the viewport: built once; the black layer is the clock everything follows
    const black = part("black").animate([{ opacity: 1 }, { opacity: 0 }], timing(T.revealAt, T.reveal * 0.6, "cubic-bezier(.4,0,.2,1)"));
    const dim = part("dim").animate([{ opacity: num("--intro-dim") }, { opacity: 0 }], timing(T.revealAt, T.reveal, "cubic-bezier(.45,0,.25,1)"));
    const flash = part("flash").animate(
      [{ opacity: 0 }, { opacity: num("--intro-flash"), offset: 0.22 }, { opacity: 0 }],
      timing(T.revealAt, T.reveal * 0.85, "ease-out"),
    );
    // the liquid still swirling over the hero melts away with the black
    const liquid = part("liquid").animate([{ opacity: 1 }, { opacity: 0 }], timing(T.revealAt + T.reveal * 0.3, T.reveal * 0.7, "ease-out"));
    clock.current = () => Number(black.currentTime ?? 0);

    // geometry follows the viewport: rebuilt on resize, at the same point of the timeline
    let heads: Animation[] = [];
    const build = () => {
      const at = Number(black.currentTime ?? 0);
      heads.forEach((a) => a.cancel());
      const w = innerWidth;
      const h = innerHeight;
      const diag = Math.hypot(w, h);
      // the headline box; FluidType spreads its rows over the box height
      const box = title.current?.getBoundingClientRect() ?? new DOMRect(0, h * 0.4, w, h * 0.2);
      const rows = matchMedia(STACKED_QUERY).matches ? 2 : 1;
      geo.current = { w, h, diag, rows, rowY: (i) => box.top + box.height / 2 + (i - (rows - 1) / 2) * (box.height / rows) * 0.82 };

      // a comet head runs from one corner to the opposite one along the real diagonal; the liquid brush follows it
      const head = (n: 1 | 2, x: number, y: number, dx: number, dy: number, delay: number) => {
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        const pos = (d: number) => `translate(${x}px, ${y}px) rotate(${deg}deg) translateX(${d}px)`;
        return part(`comet-${n}`).animate(
          [{ transform: pos(-OFF), opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.9 }, { transform: pos(diag + OFF), opacity: 0 }],
          timing(delay, T.comet, `cubic-bezier(${FALL.join()})`),
        );
      };
      heads = [head(1, w, 0, -w, h, 0), head(2, 0, 0, w, h, T.comet2At)];
      heads.forEach((a) => (a.currentTime = at));
    };
    build();

    const finish = () => setDone(true);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(build);
    };
    dim.finished.then(finish, () => {}); // cancelled on skip or unmount: nothing to do
    addEventListener("keydown", onKey);
    addEventListener("resize", onResize);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
      clock.current = null;
      [black, dim, flash, liquid, ...heads].forEach((a) => a.cancel());
    };
  }, [done, title]);

  if (done) return null;
  return (
    <>
      <div ref={root} aria-hidden="true" className="hero-intro">
        <div data-part="dim" className="hero-intro-layer bg-black" />
        <div data-part="black" className="hero-intro-layer bg-black" />
        <div data-part="flash" className="hero-intro-layer hero-intro-flash" />
        {/* two brushes, because the comets overlap in time; one WebGL canvas each, each on its own full-screen layer */}
        <div data-part="liquid" className="hero-intro-layer">
          <div className="hero-intro-layer">
            <FluidType lines={[]} fill brush={brushA} {...look} />
          </div>
          <div className="hero-intro-layer">
            <FluidType lines={[]} fill brush={brushB} {...look} />
          </div>
        </div>
        <div data-part="comet-1" className="hero-intro-comet" />
        <div data-part="comet-2" className="hero-intro-comet" />
      </div>
      <button type="button" className="hero-intro-skip" onClick={() => setDone(true)}>
        Skip intro <span aria-hidden>· Esc</span>
      </button>
    </>
  );
}
