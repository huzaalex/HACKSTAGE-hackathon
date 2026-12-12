import { useId } from "react";
import { cn } from "@/lib/utils";

/** Simplified national flags drawn inline (no image requests). Unknown codes fall back to a code chip. */
const star = (cx: number, cy: number, R: number, rot = -90) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? R * 0.382 : R;
    const a = ((rot + i * 36) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
};
const h3 = (a: string, b: string, c: string) => (
  <>
    <rect width="30" height="20" fill={b} />
    <rect width="30" height="6.67" fill={a} />
    <rect y="13.33" width="30" height="6.67" fill={c} />
  </>
);
const v3 = (a: string, b: string, c: string) => (
  <>
    <rect width="30" height="20" fill={b} />
    <rect width="10" height="20" fill={a} />
    <rect x="20" width="10" height="20" fill={c} />
  </>
);

function GB({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <clipPath id={`${id}s`}>
        <path d="M0,0 v30 h60 v-30 z" />
      </clipPath>
      <clipPath id={`${id}t`}>
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <g clipPath={`url(#${id}s)`}>
        <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}t)`} stroke="#C8102E" strokeWidth="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </g>
    </svg>
  );
}

const FLAGS: Record<string, React.ReactNode> = {
  DE: h3("#000000", "#DD0000", "#FFCE00"),
  FR: v3("#0055A4", "#FFFFFF", "#EF4135"),
  IT: v3("#009246", "#FFFFFF", "#CE2B37"),
  ES: (
    <>
      <rect width="30" height="20" fill="#AA151B" />
      <rect y="5" width="30" height="10" fill="#F1BF00" />
    </>
  ),
  NL: h3("#AE1C28", "#FFFFFF", "#21468B"),
  PL: (
    <>
      <rect width="30" height="20" fill="#DC143C" />
      <rect width="30" height="10" fill="#FFFFFF" />
    </>
  ),
  HU: h3("#CD2A3E", "#FFFFFF", "#436F4D"),
  BG: h3("#FFFFFF", "#00966E", "#D62612"),
  CZ: (
    <>
      <rect width="30" height="20" fill="#D7141A" />
      <rect width="30" height="10" fill="#FFFFFF" />
      <path d="M0,0 L15,10 L0,20 Z" fill="#11457E" />
    </>
  ),
  AT: h3("#C8102E", "#FFFFFF", "#C8102E"),
  GR: (
    <>
      <rect width="30" height="20" fill="#0D5EAF" />
      {[1, 3, 5, 7].map((i) => (
        <rect key={i} y={(i * 20) / 9} width="30" height={20 / 9} fill="#FFFFFF" />
      ))}
      <rect width={(20 / 9) * 5} height={(20 / 9) * 5} fill="#0D5EAF" />
      <rect x={(20 / 9) * 2} width={20 / 9} height={(20 / 9) * 5} fill="#FFFFFF" />
      <rect y={(20 / 9) * 2} width={(20 / 9) * 5} height={20 / 9} fill="#FFFFFF" />
    </>
  ),
  IL: (
    <>
      <rect width="30" height="20" fill="#FFFFFF" />
      <rect y="2" width="30" height="3" fill="#0038B8" />
      <rect y="15" width="30" height="3" fill="#0038B8" />
      <path d="M15,6.2 L18.3,11.9 L11.7,11.9 Z M15,13.8 L11.7,8.1 L18.3,8.1 Z" fill="none" stroke="#0038B8" strokeWidth="0.9" />
    </>
  ),
  TR: (
    <>
      <rect width="30" height="20" fill="#E30A17" />
      <circle cx="11" cy="10" r="5" fill="#FFFFFF" />
      <circle cx="12.25" cy="10" r="4" fill="#E30A17" />
      <polygon points={star(17.4, 10, 2.1, 180)} fill="#FFFFFF" />
    </>
  ),
};

export function Flag({ code, className, title }: { code: string; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const body = code === "GB" ? <GB id={id} /> : FLAGS[code];
  return (
    <span
      role="img"
      aria-label={title ?? `${code} flag`}
      className={cn(
        "relative inline-flex aspect-[3/2] w-7 shrink-0 overflow-hidden rounded-[2px] bg-surface-4 ring-1 ring-white/15",
        className,
      )}
    >
      {body ? (
        code === "GB" ? (
          body
        ) : (
          <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
            {body}
          </svg>
        )
      ) : (
        <span className="label m-auto text-[9px] text-ink">{code}</span>
      )}
    </span>
  );
}
