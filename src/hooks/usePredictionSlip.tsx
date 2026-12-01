"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { MarketOptionKey, SlipSelection } from "@/types/cricket";

export interface PredictionSlipContextValue {
  selection: SlipSelection | null;
  select: (selection: SlipSelection) => void;
  clear: () => void;
  isSelected: (marketId: string, option: MarketOptionKey) => boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
}

const PredictionSlipContext = createContext<PredictionSlipContextValue | null>(null);

export function PredictionSlipProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<SlipSelection | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Tapping the selected option again removes it; any other pick opens the slip.
  const select = useCallback(
    (next: SlipSelection) => {
      const same = selection?.marketId === next.marketId && selection.option === next.option;
      setSelection(same ? null : next);
      setDrawerOpen(!same);
    },
    [selection],
  );

  const clear = useCallback(() => {
    setSelection(null);
    setDrawerOpen(false);
  }, []);

  const value = useMemo<PredictionSlipContextValue>(
    () => ({
      selection,
      select,
      clear,
      isSelected: (marketId, option) => selection?.marketId === marketId && selection.option === option,
      drawerOpen,
      setDrawerOpen,
    }),
    [selection, select, clear, drawerOpen],
  );

  return <PredictionSlipContext value={value}>{children}</PredictionSlipContext>;
}

export function usePredictionSlip(): PredictionSlipContextValue {
  const ctx = useContext(PredictionSlipContext);
  if (!ctx) throw new Error("usePredictionSlip must be used within PredictionSlipProvider");
  return ctx;
}
