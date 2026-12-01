"use client";

import { Lock, Timer } from "lucide-react";
import { cn, formatCountdown } from "@/lib/utils";
import type { MarketOptionKey, PredictionMarket } from "@/types/cricket";

/**
 * Lock state of a market in a few characters. With `quiet`, an open market
 * that isn't about to lock renders nothing (the enabled buttons say it all).
 */
export function MarketStatusBadge({
  market,
  now,
  quiet = false,
  className,
}: {
  market: PredictionMarket;
  now: number | null;
  quiet?: boolean;
  className?: string;
}) {
  const base = cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium", className);
  if (market.status === "settled") return <span className={cn(base, "text-zinc-500")}>Settled</span>;
  if (market.status === "void") return <span className={cn(base, "text-zinc-500")}>Void</span>;
  const remaining = now === null ? null : new Date(market.locksAt).getTime() - now;
  if (market.status === "locked" || (remaining !== null && remaining <= 0)) {
    return (
      <span className={cn(base, "text-zinc-500")}>
        <Lock className="size-3" aria-hidden /> Locked
      </span>
    );
  }
  if (remaining !== null && remaining > 0 && remaining < 60 * 60 * 1000) {
    return (
      <span className={cn(base, "font-mono tabular-nums", remaining <= 10_000 ? "text-accent" : "text-zinc-400")}>
        <Timer className="size-3" aria-hidden />
        {formatCountdown(remaining)}
      </span>
    );
  }
  return quiet ? null : <span className={cn(base, "text-zinc-400")}>Open</span>;
}

/**
 * How the pool is split, as one thin line. The lit side is the winner once
 * settled, otherwise your pick (or option A). A soft light runs along it
 * while the market is open.
 */
export function PoolBar({
  market,
  highlight,
  labels = false,
  className,
}: {
  market: PredictionMarket;
  highlight?: MarketOptionKey | null;
  /** Show each side's share under the line. */
  labels?: boolean;
  className?: string;
}) {
  const [a, b] = market.options;
  const settled = market.status === "settled";
  const open = market.status === "open";
  const lit: MarketOptionKey = settled && market.winningOption ? market.winningOption : (highlight ?? "A");
  const segment = (side: MarketOptionKey) =>
    cn(
      "relative h-full overflow-hidden rounded-full transition-[background-color,box-shadow,opacity] duration-500",
      lit === side ? "bg-accent shadow-[0_0_10px_rgb(208_240_76/0.35)]" : "bg-white/[0.13]",
      lit === side && open && "animate-sheen",
      settled && lit !== side && "opacity-60",
    );

  return (
    <div className={cn("w-full", className)}>
      <div
        className="flex h-1 w-full gap-[3px]"
        role="img"
        aria-label={`Pool split ${a.share.toFixed(0)}% ${a.label}, ${b.share.toFixed(0)}% ${b.label}`}
      >
        {a.share > 0 ? (
          <span
            className={cn(segment("A"), "animate-grow-x transition-[width,background-color,box-shadow,opacity] duration-700 ease-out-soft")}
            style={{ width: b.share > 0 ? `calc(${a.share}% - 1.5px)` : "100%" }}
          />
        ) : null}
        {b.share > 0 ? <span className={cn(segment("B"), "flex-1")} /> : null}
      </div>
      {labels ? (
        <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums text-zinc-500">
          <span className={cn(lit === "A" && "text-zinc-200")}>{a.share.toFixed(0)}%</span>
          <span className={cn(lit === "B" && "text-zinc-200")}>{b.share.toFixed(0)}%</span>
        </div>
      ) : null}
    </div>
  );
}
