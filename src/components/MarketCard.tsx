"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronRight } from "lucide-react";
import { usePredictionSlip } from "@/hooks/usePredictionSlip";
import { usePredictions } from "@/hooks/usePredictions";
import { useTrend } from "@/hooks/useTrend";
import { cn, formatCompact, formatGC, formatMultiplier } from "@/lib/utils";
import type { MarketOption, MarketOptionKey, PredictionMarket } from "@/types/cricket";
import { MarketStatusBadge, PoolBar } from "./MarketBits";
import { MarketDetailsSheet } from "./MarketDetailsSheet";
import { CoinIcon } from "./ui/coin";

function OptionButton({
  market,
  option,
  disabled,
}: {
  market: PredictionMarket;
  option: MarketOption;
  disabled: boolean;
}) {
  const { select, isSelected } = usePredictionSlip();
  const trend = useTrend(option.multiplier);
  const selected = isSelected(market.id, option.key);
  const settled = market.status === "settled";
  const won = settled && market.winningOption === option.key;
  const lost = settled && market.winningOption !== option.key;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`${option.label}, odds ${formatMultiplier(option.multiplier)}`}
      onClick={() => select({ marketId: market.id, matchId: market.matchId, option: option.key })}
      className={cn(
        "pressable relative flex min-h-14 min-w-0 flex-col justify-center gap-0.5 rounded-2xl px-3.5 py-2.5 text-left ring-1 ring-inset",
        selected
          ? "bg-accent/[0.08] ring-accent/60"
          : "bg-white/[0.035] ring-white/[0.06] hover:bg-white/[0.07] hover:ring-white/10",
        disabled && !won && "cursor-not-allowed opacity-40 hover:bg-white/[0.035] hover:ring-white/[0.06]",
        won && "bg-accent/[0.06] ring-accent/35 opacity-100",
        lost && "opacity-30",
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className={cn("truncate text-xs font-medium", selected || won ? "text-white" : "text-zinc-400")}>
          {option.label}
        </span>
        {selected || won ? <Check className="size-3.5 shrink-0 text-accent animate-pop" strokeWidth={2.5} aria-hidden /> : null}
      </span>
      <span
        className={cn(
          "flex items-center gap-1 font-mono text-[17px] font-semibold leading-tight tabular-nums transition-colors duration-500",
          selected || trend === "up" ? "text-accent" : "text-white",
        )}
      >
        {formatMultiplier(option.multiplier)}
        {trend === "up" ? (
          <ArrowUp className="size-3 animate-fade" aria-hidden />
        ) : trend === "down" ? (
          <ArrowDown className="size-3 text-zinc-500 animate-fade" aria-hidden />
        ) : null}
      </span>
    </button>
  );
}

export function MarketCard({
  market,
  now,
  embedded = false,
}: {
  market: PredictionMarket;
  now: number | null;
  /** Render without its own surface (inside a scoreboard card). */
  embedded?: boolean;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { active } = usePredictions();
  const { selection } = usePredictionSlip();
  const [a, b] = market.options;
  const locked = market.status !== "open" || (now !== null && new Date(market.locksAt).getTime() <= now);
  const mine = active.filter((p) => p.marketId === market.id);
  const myStake = mine.reduce((sum, p) => sum + p.stake, 0);
  const mySides = new Set(mine.map((p) => p.selectedOption));
  // Light up your side of the pool: the slip pick first, then a placed prediction.
  const highlight: MarketOptionKey | null =
    selection?.marketId === market.id ? selection.option : mySides.size === 1 ? mine[0].selectedOption : null;

  return (
    <div className={cn(!embedded && "rounded-2xl bg-white/[0.02] p-3.5 ring-1 ring-inset ring-white/[0.05]")}>
      <div className="mb-2.5 flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="group min-w-0 text-left text-[13px] leading-snug text-zinc-300 transition-colors hover:text-white"
        >
          <span className="line-clamp-2">
            {market.question}
            <ChevronRight
              className="ml-0.5 inline size-3.5 -translate-y-px text-zinc-600 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </button>
        <MarketStatusBadge market={market} now={now} quiet className="mt-px" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <OptionButton market={market} option={a} disabled={locked} />
        <OptionButton market={market} option={b} disabled={locked} />
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <PoolBar market={market} highlight={highlight} className="flex-1" />
        <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] tabular-nums text-zinc-500" title={`${formatGC(market.totalPool)} GC pool`}>
          <CoinIcon className="size-3 text-[4px]" />
          {formatCompact(market.totalPool)}
        </span>
      </div>

      {myStake > 0 ? (
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="mt-2.5 flex max-w-full items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-200"
        >
          <span className="size-1 shrink-0 rounded-full bg-accent" aria-hidden />
          <span className="truncate">
            {mine.length === 1 ? mine[0].optionLabel : `${mine.length} picks`}
            <span className="text-zinc-600"> · </span>
            <span className="font-mono tabular-nums">{formatGC(myStake)}</span>
          </span>
        </button>
      ) : null}

      <MarketDetailsSheet market={market} now={now} open={detailsOpen} onClose={() => setDetailsOpen(false)} />
    </div>
  );
}
