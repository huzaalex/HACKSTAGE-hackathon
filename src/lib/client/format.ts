/** Display formatting only (en-GB, EUR). No business logic lives here. */
const MINUS = "−";

const cache = new Map<string, Intl.NumberFormat>();
const nf = (opts: Intl.NumberFormatOptions) => {
  const key = JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.NumberFormat("en-GB", opts)));
  return f;
};
const fix = (s: string) => s.replace("-", MINUS);

export const fmtInt = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : fix(nf({ maximumFractionDigits: 0 }).format(n)));
export const fmtNum = (n: number | null | undefined, digits = 1) =>
  n == null || !Number.isFinite(n) ? "—" : fix(nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n));
// compact figures in en-US style (12.9K, 4.2M); below 10,000 numbers are written in full
const cf = (opts: Intl.NumberFormatOptions) => new Intl.NumberFormat("en-US", opts);
export const fmtCompact = (n: number | null | undefined, digits = 1) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : Math.abs(n) < 10_000
      ? fmtInt(n)
      : fix(cf({ notation: "compact", maximumFractionDigits: digits }).format(n));
export const fmtEur = (n: number | null | undefined, digits = 0) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : fix(nf({ style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n));
export const fmtEurCompact = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : Math.abs(n) < 10_000
      ? fmtEur(n)
      : fix(cf({ style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(n));
/** fraction → percent text: 0.047 → "4.7%" */
export const fmtPct = (f: number | null | undefined, digits = 1) =>
  f == null || !Number.isFinite(f) ? "—" : fix(nf({ style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(f));
export const fmtScore = (n: number | null | undefined) => fmtNum(n, 1);

/** Signed number with a real minus sign; zero reads "±0". */
export const fmtSigned = (n: number, format: (v: number) => string = (v) => fmtInt(v)) =>
  n > 0 ? `+${format(n)}` : n < 0 ? `${MINUS}${format(Math.abs(n))}` : `±${format(0)}`;

const df = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts });
const asDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
export const fmtDate = (iso: string | null | undefined) => (iso ? df({ day: "2-digit", month: "short", year: "numeric" }).format(asDate(iso)) : "—");
export const fmtDay = (iso: string | null | undefined) => (iso ? df({ day: "2-digit", month: "short" }).format(asDate(iso)) : "—");
/** "02 Jan – 08 Jan 2027"; repeats the year only when the range crosses one. */
export const fmtRange = (from: string, to: string) =>
  asDate(from).getUTCFullYear() === asDate(to).getUTCFullYear() ? `${fmtDay(from)} – ${fmtDate(to)}` : `${fmtDate(from)} – ${fmtDate(to)}`;
export const fmtDateTime = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso))
    : "—";
export const pad2 = (n: number) => String(Math.max(0, Math.trunc(n))).padStart(2, "0");
