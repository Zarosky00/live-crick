"use client";

import { useMemo } from "react";
import type { WinningChoice } from "@/lib/mock/engine";
import { mockStore } from "@/lib/mock/store";
import type { SettlementResult } from "@/types/cricket";
import { useMockSnapshot } from "./useMockSnapshot";

export interface MockAdminControls {
  paused: boolean;
  settle: (marketId: string, winning: WinningChoice) => SettlementResult;
  playNextBall: () => void;
  setPaused: (paused: boolean) => void;
  reset: () => void;
}

/** Dev-only simulator controls. Only meaningful when NEXT_PUBLIC_USE_MOCK_DATA=true. */
export function useMockAdmin(): MockAdminControls {
  const { paused } = useMockSnapshot();
  return useMemo(
    () => ({
      paused,
      settle: (marketId, winning) => mockStore.adminSettle(marketId, winning),
      playNextBall: () => mockStore.playNextBall(),
      setPaused: (value) => mockStore.setPaused(value),
      reset: () => mockStore.resetDemo(),
    }),
    [paused],
  );
}
