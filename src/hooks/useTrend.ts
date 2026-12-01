"use client";

import { useEffect, useRef, useState } from "react";

/** Briefly reports whether a number just went up or down (for odds/score flashes). */
export function useTrend(value: number | null, durationMs = 1200): "up" | "down" | null {
  const previous = useRef<number | null>(value);
  const [trend, setTrend] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (value === null || before === null || Math.abs(value - before) < 0.005) return;
    const start = setTimeout(() => setTrend(value > before ? "up" : "down"), 0);
    const end = setTimeout(() => setTrend(null), durationMs);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [value, durationMs]);

  return trend;
}
