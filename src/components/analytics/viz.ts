/**
 * Chart tokens and scale helpers. Two-series pair validated with the dataviz palette validator
 * (dark mode, surface #0b0c0b): lightness band, chroma floor, CVD and normal-vision separation, contrast all pass.
 */
export const VIZ = {
  one: "#1fb84c", // results / single series
  two: "#e24cf8", // spend / reference series
  focus: "#00ff00", // the focused market (emphasis form)
  muted: "rgba(255,255,255,0.2)",
  grid: "rgba(255,255,255,0.07)",
  axis: "rgba(255,255,255,0.54)",
  ref: "rgba(255,255,255,0.72)",
  surface: "#0b0c0b",
} as const;

export const linear = (d0: number, d1: number, r0: number, r1: number) => {
  const k = (r1 - r0) / (d1 - d0 || 1);
  return (v: number) => r0 + (v - d0) * k;
};

/** One tick style per axis: in full below 10,000, compact (10K, 150K) on an axis that reaches it. */
export const axisFormat = (max: number) => {
  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
  const full = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
  return (v: number) => (max >= 10_000 ? compact.format(v) : full.format(v));
};

/** Clean ticks from 0 to a rounded maximum. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const e = raw / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
  const top = Math.ceil(max / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/** Top-rounded bar path: square at the baseline, 4px radius at the data end. */
export function columnPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

/** Right-rounded horizontal bar path. */
export function barPath(x: number, y: number, w: number, h: number, r = 4) {
  if (w <= 0) return "";
  const rr = Math.min(r, h / 2, w);
  return `M${x},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} H${x} Z`;
}
