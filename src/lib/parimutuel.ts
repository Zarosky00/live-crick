import type { MarketOption, MarketOptionKey, PredictionMarket } from "@/types/cricket";

/** Virtual house rake applied to every settled pool. */
export const HOUSE_RAKE = 0.05;
const PAYOUT_FACTOR = 1 - HOUSE_RAKE;

/** Payout for a winning stake once the market is settled (mirrors settle_market). */
export function settledPayout(stake: number, winningPool: number, totalPool: number): number {
  if (winningPool <= 0) return 0;
  return Math.floor((stake / winningPool) * totalPool * PAYOUT_FACTOR);
}

/** Current multiplier for an option if the market settled right now. */
export function estimatedMultiplier(optionPool: number, totalPool: number): number | null {
  if (optionPool <= 0 || totalPool <= 0) return null;
  return (totalPool * PAYOUT_FACTOR) / optionPool;
}

/**
 * Potential return for a new stake, including the effect of the stake itself
 * on both the option pool and the total pool.
 */
export function potentialReturn(
  market: Pick<PredictionMarket, "poolA" | "poolB">,
  option: MarketOptionKey,
  stake: number,
): number {
  if (stake <= 0) return 0;
  const own = option === "A" ? market.poolA : market.poolB;
  const total = market.poolA + market.poolB;
  return settledPayout(stake, own + stake, total + stake);
}

export function buildOptions(
  labelA: string,
  labelB: string,
  poolA: number,
  poolB: number,
): [MarketOption, MarketOption] {
  const total = poolA + poolB;
  const shareA = total > 0 ? (poolA / total) * 100 : 50;
  return [
    { key: "A", label: labelA, pool: poolA, share: shareA, multiplier: estimatedMultiplier(poolA, total) },
    { key: "B", label: labelB, pool: poolB, share: 100 - shareA, multiplier: estimatedMultiplier(poolB, total) },
  ];
}
