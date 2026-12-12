"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { actions, useStore, type PanelTab } from "@/lib/client/store";
import { useMarket, useMediaQuery } from "@/lib/client/hooks";
import { fmtEur, fmtScore, pad2 } from "@/lib/client/format";
import { Flag } from "@/components/common/Flag";
import { MovementBadge } from "@/components/common/MovementBadge";
import { Tabs } from "@/components/common/Tabs";
import { ErrorState, Skeleton } from "@/components/common/States";
import { OverviewTab } from "./OverviewTab";
import { BudgetTab } from "./BudgetTab";
import { MusicTab } from "./MusicTab";
import { CreatorsTab } from "./CreatorsTab";
import { StrategyTab } from "./StrategyTab";

const TABS: { value: PanelTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "budget", label: "Budget" },
  { value: "music", label: "Music" },
  { value: "creators", label: "Creators & outreach" },
  { value: "strategy", label: "AI strategy" },
];

/**
 * The market file: slides in from the right over the ranking. On wide screens it is non-modal, so the ranking
 * stays usable beside it and clicking another market swaps the file in place; on small screens it covers the page.
 */
export function CountryPanel() {
  const selected = useStore((s) => s.selected);
  const tab = useStore((s) => s.panelTab);
  const [code, setCode] = useState<string | null>(selected);
  const open = !!selected;
  const wide = useMediaQuery("(min-width: 1280px)");
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // keep the last market rendered while the panel slides out
  useEffect(() => {
    if (selected) setCode(selected);
  }, [selected]);

  // focus in on open, back to the opener on close
  useEffect(() => {
    if (open) {
      if (!opener.current) opener.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
    } else if (opener.current) {
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [open]);

  // new market or tab: start at the top of the file
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selected, tab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return; // a confirm dialog handles its own Esc
      if (e.key === "Escape") actions.select(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // small screens: the panel is modal, lock the page behind it
  useEffect(() => {
    if (!open || wide) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, wide]);

  return (
    <>
      <div
        aria-hidden
        onClick={() => actions.select(null)}
        className={cn(
          "fixed inset-0 z-[60] bg-black/65 backdrop-blur-[1px] transition-opacity duration-500 xl:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal={!wide}
        aria-labelledby="market-file-title"
        inert={!open}
        className={cn(
          "fixed inset-y-0 right-0 z-[70] flex w-full flex-col border-l border-line-2 bg-surface shadow-[-24px_0_80px_rgb(0_0_0/0.55)] transition-transform duration-[600ms] ease-[cubic-bezier(.23,1,.32,1)] will-change-transform sm:w-[min(820px,94vw)] xl:w-[min(880px,60vw)]",
          open ? "translate-x-0" : "translate-x-[105%]",
        )}
      >
        {code && <PanelBody code={code} closeRef={closeRef} scrollRef={scrollRef} />}
      </aside>
    </>
  );
}

function PanelBody({
  code,
  closeRef,
  scrollRef,
}: {
  code: string;
  closeRef: React.RefObject<HTMLButtonElement | null>;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const market = useMarket(code);
  const intel = useStore((s) => s.intel[code]);
  const tab = useStore((s) => s.panelTab);
  const total = useStore((s) => s.ranking.data?.rows.length ?? 0);
  const name = market?.name ?? intel?.data?.country.name ?? code;

  return (
    <>
      <header className="relative shrink-0 border-b border-line px-5 pt-5 sm:px-7">
        <div className="flex items-start gap-4">
          <Flag code={code} title={`${name} flag`} className="mt-1 w-12" />
          <div className="min-w-0 flex-1">
            <p className="label">Market file · {code}</p>
            <h2 id="market-file-title" className="display mt-1.5 truncate text-[clamp(34px,4vw,52px)]">
              {name}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => actions.step(-1)}
              className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-line-2 text-ink-2 hover:border-line-3 hover:text-ink"
              aria-label="Previous market in the ranking"
              title="Previous market"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => actions.step(1)}
              className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-line-2 text-ink-2 hover:border-line-3 hover:text-ink"
              aria-label="Next market in the ranking"
              title="Next market"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              ref={closeRef}
              type="button"
              onClick={() => actions.select(null)}
              className="ml-1 flex h-9 w-9 items-center justify-center rounded-[3px] bg-ink text-black hover:bg-acid"
              aria-label="Close market file"
              title="Close (Esc)"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>
        {market && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-ink-2">
            <span className="flex items-baseline gap-1.5">
              <span className="display text-[28px] leading-none text-acid">#{pad2(market.rank)}</span>
              <span className="text-ink-3">of {total}</span>
            </span>
            <MovementBadge movement={market.movement} />
            {market.movement.from !== null && (
              <span className="num">
                #{market.movement.from} → #{market.movement.to}
              </span>
            )}
            <span className="num">
              Score <strong className="font-semibold text-ink">{fmtScore(market.score)}</strong>
              {market.movement.prevScore !== null && <span className="text-ink-3"> (was {fmtScore(market.movement.prevScore)})</span>}
            </span>
            <span className="num">
              CPA <strong className="font-semibold text-ink">{fmtEur(market.cpa)}</strong>
            </span>
          </div>
        )}
        <Tabs tabs={TABS} value={tab} onChange={actions.setPanelTab} idBase="market" className="-mx-3 mt-4" />
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div role="tabpanel" id={`market-panel-${tab}`} aria-labelledby={`market-tab-${tab}`} className="px-5 py-6 sm:px-7">
          {intel?.error && !intel.data && <ErrorState error={intel.error} onRetry={() => void actions.loadIntel(code)} title={`${name}: market file not loaded`} />}
          {!intel?.data && !intel?.error && (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-28" />
              <Skeleton className="h-44" />
              <Skeleton className="h-32" />
            </div>
          )}
          {intel?.data && market && (
            <>
              {tab === "overview" && <OverviewTab intel={intel.data} market={market} />}
              {tab === "budget" && <BudgetTab intel={intel.data} market={market} />}
              {tab === "music" && <MusicTab intel={intel.data} />}
              {tab === "creators" && <CreatorsTab intel={intel.data} />}
              {tab === "strategy" && <StrategyTab intel={intel.data} market={market} />}
            </>
          )}
        </div>
      </div>
    </>
  );
}
