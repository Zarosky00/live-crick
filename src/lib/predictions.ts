import { settledPayout } from "@/lib/parimutuel";
import type { MarketType, PredictionMarket, PredictionSlip, PredictionStatus } from "@/types/cricket";

export const MARKET_TYPE_LABEL: Record<MarketType, string> = {
  match_winner: "Match winner",
  over_runs: "Runs in the over",
  over_wicket: "Wicket in the over",
  over_boundary: "Boundary in the over",
  innings_total: "Innings total",
  custom: "Special",
};

export const PREDICTION_TONE: Record<PredictionStatus, "neutral" | "accent" | "negative" | "muted"> = {
  pending: "neutral",
  won: "accent",
  lost: "negative",
  refunded: "muted",
};

export const PREDICTION_LABEL: Record<PredictionStatus, string> = {
  pending: "Pending",
  won: "Won",
  lost: "Lost",
  refunded: "Refunded",
};

/** Settled profit or loss; 0 while pending. */
export function predictionNet(p: PredictionSlip): number {
  return p.status === "pending" ? 0 : p.payout - p.stake;
}

/** What a pending prediction would return if its market settled for it right now. */
export function projectedReturn(p: PredictionSlip, market: PredictionMarket | undefined): number | null {
  if (!market || p.status !== "pending") return null;
  const pool = p.selectedOption === "A" ? market.poolA : market.poolB;
  return settledPayout(p.stake, pool, market.totalPool);
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
