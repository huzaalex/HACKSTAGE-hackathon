"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * FLIP reorder animation: children marked data-flip="<key>" glide from their previous position when `order` changes.
 * Positions are offsetTop values relative to the (positioned) container, so page scroll does not matter.
 */
export function useFlip<T extends HTMLElement>(order: string) {
  const ref = useRef<T>(null);
  const prev = useRef<Map<string, number>>(new Map());
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-flip]"));
    const next = new Map(items.map((it) => [it.dataset.flip!, it.offsetTop]));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && prev.current.size)
      for (const it of items) {
        const before = prev.current.get(it.dataset.flip!);
        const after = next.get(it.dataset.flip!)!;
        if (before === undefined || before === after) continue;
        it.animate([{ transform: `translateY(${before - after}px)` }, { transform: "translateY(0)" }], {
          duration: 900,
          easing: "cubic-bezier(.23,1,.32,1)",
        });
      }
    prev.current = next;
  }, [order]);
  return ref;
}
