"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { LiquidGlass } from "@/components/ui/apple-tahoe-liquid-glass-button";

type Point = { x: number; y: number };

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0 before a, 1 after b, a smooth S-curve between. */
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const outCubic = (t: number) => 1 - (1 - clamp01(t)) ** 3;
const outBack = (t: number) => {
  const u = clamp01(t) - 1;
  return 1 + 2.4 * u ** 3 + 1.4 * u ** 2;
};

// The search, in viewport fractions: where the scope fades in, then the points it sweeps through on its way to the
// title. `from`/`until` are fractions of the search phase.
const START: Point = { x: 0.17, y: 0.3 };
const STOPS: { to: Point; from: number; until: number }[] = [
  { to: { x: 0.8, y: 0.24 }, from: 0.08, until: 0.3 },
  { to: { x: 0.24, y: 0.74 }, from: 0.36, until: 0.56 },
  { to: { x: 0.73, y: 0.63 }, from: 0.61, until: 0.75 },
];
const STEP = 4; // ms between path samples

/**
 * The search path, sampled every STEP ms in viewport fractions: an aim point glides from stop to stop and the scope
 * trails it on a loose spring, so it speeds up, overshoots each stop and corrects. It ends exactly on the title.
 */
function searchPath(end: Point, ms: number): Float32Array {
  const stops = [...STOPS, { to: end, from: 0.8, until: 0.92 }];
  const n = Math.ceil(ms / STEP) + 1;
  const out = new Float32Array(n * 2);
  const omega = (2 * Math.PI) / 0.55; // spring period 0.55 s
  const zeta = 0.45; // damping ratio: about a fifth of overshoot
  const p = { ...START };
  const v = { x: 0, y: 0 };
  for (let i = 0; i < n; i++) {
    const f = (i * STEP) / ms;
    let aim = START;
    for (const s of stops) {
      const k = smooth(s.from, s.until, f);
      aim = { x: aim.x + (s.to.x - aim.x) * k, y: aim.y + (s.to.y - aim.y) * k };
    }
    for (let j = 0; j < STEP; j++) {
      const dt = 0.001;
      v.x += (omega * omega * (aim.x - p.x) - 2 * zeta * omega * v.x) * dt;
      v.y += (omega * omega * (aim.y - p.y) - 2 * zeta * omega * v.y) * dt;
      p.x += v.x * dt;
      p.y += v.y * dt;
    }
    // the last stretch settles onto the title, so the lock starts dead centre
    const settle = smooth(0.9, 1, f);
    out[2 * i] = p.x + (end.x - p.x) * settle;
    out[2 * i + 1] = p.y + (end.y - p.y) * settle;
  }
  return out;
}

const TICKS = Array.from({ length: 72 }, (_, i) => i);

/**
 * Intro over the hero, on every page load: a liquid glass sniper scope searches the dark screen, locks on the
 * "Stream Snipe" title, fires (an abstract flash and shockwave), and the light floods out to the page. The hero is
 * only ever seen through a hole in a dark veil that follows the scope; nothing of it is redrawn. One rAF loop sets
 * transforms and opacities from the elapsed time. It is server-rendered, so the black frame is there from the first
 * paint. Timings, size and intensities: the --intro-* variables in globals.css.
 */
export function HeroIntro({ title }: { title: RefObject<HTMLElement | null> }) {
  const root = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  // the scope's diameter in px, for the glass's bend
  const [lens, setLens] = useState(0);

  useEffect(() => {
    const el = root.current;
    if (done || !el) return;
    // a tab opened in the background skips it, as it would have played out unseen
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return setDone(true);

    const css = getComputedStyle(el);
    const num = (name: string) => parseFloat(css.getPropertyValue(name));
    const SEARCH = num("--intro-search");
    const LOCK = num("--intro-lock");
    const SHOT = SEARCH + LOCK;
    const IGNITE = SHOT + num("--intro-shot");
    const RISE = num("--intro-ignite");
    const END = IGNITE + RISE;
    const FLASH = num("--intro-flash");
    const SHAKE = num("--intro-shake");
    const part = (name: string) => el.querySelector<HTMLElement | SVGElement>(`[data-part="${name}"]`)!;
    const box = el.querySelector<HTMLElement>('[data-part="scope"]')!;
    const [stage, black, veil, scope, rim, ticks, inner, cross, marks, dot, flash, wave] = [
      "stage", "black", "veil", "scope", "rim", "ticks", "inner", "cross", "marks", "dot", "flash", "wave",
    ].map(part);

    // geometry follows the viewport: rebuilt on resize, the timeline itself only depends on the clock
    let w = 0;
    let h = 0;
    let size = 0;
    let end: Point = { x: 0.5, y: 0.5 };
    let path: Float32Array = new Float32Array(2);
    let open = 1; // veil scale at which its clear hole covers the whole screen
    let waveEnd = 1; // shockwave scale at which it passes the farthest corner
    const layout = () => {
      w = innerWidth;
      h = innerHeight;
      size = box.offsetWidth;
      setLens(size);
      const b = title.current?.getBoundingClientRect();
      const c = (v: number) => Math.min(0.85, Math.max(0.15, v));
      end = b ? { x: c((b.left + b.width / 2) / w), y: c((b.top + b.height / 2) / h) } : { x: 0.5, y: 0.5 };
      path = searchPath(end, SEARCH);
      const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - end.x * w, y - end.y * h)));
      open = (far / (size / 2)) * 1.25; // the hole is clear to 0.86 of the scope radius
      waveEnd = (far * 1.1) / (1.5 * Math.max(w, h)); // the wave is 300vmax across
    };
    layout();

    const at = (t: number): Point => {
      if (t >= SEARCH) return { x: end.x * w, y: end.y * h };
      const f = t / STEP;
      const i = Math.floor(f);
      const r = f - i;
      const j = Math.min(i + 1, path.length / 2 - 1);
      return { x: (path[2 * i] * (1 - r) + path[2 * j] * r) * w, y: (path[2 * i + 1] * (1 - r) + path[2 * j + 1] * r) * h };
    };
    const move = (x: number, y: number, s = 1) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)})`;

    const render = (t: number) => {
      const p = at(t);
      // a hand's tremor while searching, gone once it locks
      const loose = 1 - smooth(SEARCH * 0.85, SEARCH, t);
      const x = p.x + loose * size * 0.012 * Math.sin(t / 97);
      const y = p.y + loose * size * 0.01 * Math.cos(t / 131);
      const u = (t - SEARCH) / LOCK; // lock, 0 to 1
      const k = t - SHOT; // ms since the shot
      const g = (t - IGNITE) / RISE; // light rising, 0 to 1

      // the scope grows in, draws a breath before the shot, kicks back, then dissolves into the light
      const kick = k > 0 ? Math.exp(-k / 90) * Math.sin(k / 38) : 0;
      const breath = k < 0 ? smooth(0.7, 1, u) : 1 - smooth(0, 140, k);
      const fade = smooth(0, 0.55, g);
      const s = (0.8 + 0.2 * outBack(t / 750)) * (1 - 0.03 * breath) * (1 - 0.1 * kick) * (1 + 0.4 * fade);
      scope.style.transform = move(x + size * 0.015 * kick, y + size * 0.04 * kick, s);
      scope.style.opacity = String(1 - fade);

      // the lock: rings tighten and turn, brackets snap in with a blink, the light comes up
      const tight = outBack(u / 0.45);
      ticks.style.transform = `rotate(${(t * 0.004 + 45 * outCubic(u / 0.6)).toFixed(2)}deg)`;
      inner.style.transform = `rotate(${(-30 * outCubic(u / 0.6)).toFixed(2)}deg) scale(${(1.28 - 0.28 * tight).toFixed(4)})`;
      cross.style.transform = `scale(${(1.1 - 0.1 * tight).toFixed(4)})`;
      marks.style.transform = `scale(${(1.5 - 0.5 * outCubic((u - 0.08) / 0.42)).toFixed(4)})`;
      marks.style.opacity = u < 0.08 ? "0" : u < 0.16 ? "1" : u < 0.22 ? "0.25" : "1";
      dot.style.opacity = String(smooth(0.3, 0.45, u));
      rim.style.opacity = String(0.45 + 0.55 * smooth(0.15, 0.75, u));

      // the veil's hole follows the scope, widens a little on the lock, then opens past the corners
      const opening = 1 + (open - 1) * clamp01(g) ** 2.2;
      veil.style.transform = move(p.x, p.y, (1 + 0.07 * smooth(0.15, 0.7, u)) * opening);
      veil.style.opacity = String(1 - smooth(0.55, 1, g));
      black.style.opacity = String(1 - smooth(0, 650, t));

      // the shot: a white flash with a green edge, a shockwave out past the corners, a short damped shake
      flash.style.transform = move(p.x, p.y, 0.55 + 0.75 * outCubic(k / 380));
      flash.style.opacity = String(k < 0 ? 0 : FLASH * (k < 45 ? k / 45 : Math.exp(-(k - 45) / 160)));
      wave.style.transform = move(p.x, p.y, 0.02 + (waveEnd - 0.02) * outCubic(k / 700));
      wave.style.opacity = String(k < 0 ? 0 : 1 - smooth(150, 700, k));
      const amp = k > 0 && k < 260 ? SHAKE * Math.exp(-k / 55) : 0;
      stage.style.transform = amp ? `translate3d(${(amp * Math.sin(k / 7)).toFixed(2)}px,${(amp * Math.cos(k / 9)).toFixed(2)}px,0)` : "";
    };

    // The clock moves at most 50 ms a frame: a hitch elsewhere (the glass building its maps, the dashboard mounting)
    // delays the intro instead of making the scope jump.
    let t = 0;
    let last = performance.now();
    let raf = 0;
    const frame = () => {
      const now = performance.now();
      t += Math.min(50, now - last);
      last = now;
      if (t >= END) return setDone(true);
      render(t);
      raf = requestAnimationFrame(frame);
    };
    frame();

    const finish = () => setDone(true);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    const onHide = () => document.hidden && finish();
    let resizing = 0;
    const onResize = () => {
      cancelAnimationFrame(resizing);
      resizing = requestAnimationFrame(layout);
    };
    addEventListener("keydown", onKey);
    addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onHide);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizing);
    };
  }, [done, title]);

  if (done) return null;
  return (
    <>
      <div ref={root} aria-hidden="true" className="hero-intro">
        <div data-part="stage" className="hero-intro-layer">
          <div data-part="veil" className="hero-intro-veil" />
          <div data-part="scope" className="hero-intro-scope">
            {lens > 0 && (
              <LiquidGlass
                appearance="dark"
                refraction={Math.round(lens * 0.12)}
                bezel={Math.round(lens * 0.5)}
                fallbackBlur={1.5}
                className="absolute inset-0"
                style={{ borderRadius: "50%", boxShadow: "none" }}
              />
            )}
            <div data-part="rim" className="hero-intro-rim" />
            <svg className="hero-intro-reticle" viewBox="-100 -100 200 200">
              <g data-part="ticks">
                {TICKS.map((i) => (
                  <line key={i} y1={-97} y2={i % 6 ? -92 : -86} transform={`rotate(${i * 5})`} />
                ))}
              </g>
              <g data-part="inner">
                <circle r={40} strokeDasharray="1 5" />
              </g>
              <g data-part="cross">
                <path d="M0 -84V-9M0 9V84M-84 0H-9M9 0H84" />
                <path d="M-3 -30H3M-3 30H3M-30 -3V3M30 -3V3M-2 -55H2M-2 55H2M-55 -2V2M55 -2V2" />
              </g>
              <g data-part="marks" className="hero-intro-marks">
                <path d="M-116 -94V-116H-94M94 -116H116V-94M116 94V116H94M-94 116H-116V94" />
              </g>
              <circle data-part="dot" r={1.8} className="hero-intro-dot" />
            </svg>
          </div>
          <div data-part="wave" className="hero-intro-wave" />
          <div data-part="flash" className="hero-intro-flash" />
        </div>
        <div data-part="black" className="hero-intro-layer bg-black" />
      </div>
      <button type="button" className="hero-intro-skip" onClick={() => setDone(true)}>
        Skip intro <span aria-hidden>· Esc</span>
      </button>
    </>
  );
}
