"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore } from "./store";
import { buildMarkets, type Market } from "./markets";

/** All markets as view models, in ranking order. */
export function useMarkets(): Market[] {
  const ranking = useStore((s) => s.ranking.data);
  const snapshot = useStore((s) => s.snapshot.data);
  const recommendation = useStore((s) => s.recommendation.data);
  const allocations = useStore((s) => s.allocations.data);
  const performance = useStore((s) => s.performance.data);
  const week = useStore((s) => s.campaign.data?.calendar.currentWeek ?? 0);
  return useMemo(
    () => buildMarkets({ ranking, snapshot, recommendation, allocations, performance, week }),
    [ranking, snapshot, recommendation, allocations, performance, week],
  );
}

export function useMarket(code: string | null): Market | null {
  const markets = useMarkets();
  return useMemo(() => markets.find((m) => m.code === code) ?? null, [markets, code]);
}

export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return match;
}

/** Debounced copy of a value. */
export function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
