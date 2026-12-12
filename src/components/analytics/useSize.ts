"use client";

import { useCallback, useState } from "react";

/**
 * Width of an element, tracked with a ResizeObserver.
 * A callback ref, so measuring starts whenever the element mounts: charts first render
 * a loading or empty state without it, and a mount-only effect would never see it.
 */
export function useWidth<T extends HTMLElement>(fallback = 640) {
  const [w, setW] = useState(fallback);
  const ref = useCallback(
    (el: T | null) => {
      if (!el) return;
      setW(el.clientWidth || fallback);
      const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || fallback));
      ro.observe(el);
      return () => ro.disconnect();
    },
    [fallback],
  );
  return [ref, w] as const;
}
