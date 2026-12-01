"use client";

import { Check } from "lucide-react";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { usePredictionSlip } from "@/hooks/usePredictionSlip";
import { usePredictions } from "@/hooks/usePredictions";
import { HOUSE_RAKE } from "@/lib/parimutuel";
import { formatClock, MARKET_TYPE_LABEL, PREDICTION_LABEL, PREDICTION_TONE, projectedReturn } from "@/lib/predictions";
import { matchLabel } from "@/lib/teams";
import { cn, formatCountdown, formatGC, formatMultiplier } from "@/lib/utils";
import type { MarketOptionKey, PredictionMarket } from "@/types/cricket";
import { MarketStatusBadge, PoolBar } from "./MarketBits";
import { MatchSummary } from "./MatchSummary";
import { Badge } from "./ui/badge";
import { CoinIcon } from "./ui/coin";
import { Sheet } from "./ui/sheet";

/** Full breakdown of one market: split, odds, timing, your stakes, and pick buttons. */
export function MarketDetailsSheet({
  market,
  now,
  open,
  onClose,
}: {
  market: PredictionMarket;
  now: number | null;
  open: boolean;
  onClose: () => void;
}) {
  const { getMatch } = useLiveMatches();
  const { predictions } = usePredictions();
  const { select, isSelected, selection } = usePredictionSlip();
  const match = getMatch(market.matchId);
  const mine = predictions.filter((p) => p.marketId === market.id);
  const lockMs = now === null ? null : new Date(market.locksAt).getTime() - now;
  const bettable = market.status === "open" && (lockMs === null || lockMs > 0);
  const highlight: MarketOptionKey | null = selection?.marketId === market.id ? selection.option : (mine[0]?.selectedOption ?? null);
  const context = [
    match ? matchLabel(match.teamA, match.teamB, match.score?.shortA, match.score?.shortB) : null,
    market.overNumber ? `Over ${market.overNumber}` : MARKET_TYPE_LABEL[market.type],
  ]
    .filter(Boolean)
    .join(" · ");

  const footer = bettable ? (
    <div className="grid grid-cols-2 gap-2">
      {market.options.map((option) => {
        const selected = isSelected(market.id, option.key);
        return (
          <button
            key={option.key}
            type="button"
            onClick={() => {
              onClose();
              if (!selected) select({ marketId: market.id, matchId: market.matchId, option: option.key });
            }}
            className={cn(
              "pressable flex h-12 min-w-0 items-center justify-between gap-2 rounded-2xl px-4 text-left ring-1 ring-inset",
              selected ? "bg-accent/[0.08] ring-accent/60" : "bg-white/[0.05] ring-white/10 hover:bg-white/10",
            )}
          >
            <span className="truncate text-sm font-medium text-zinc-100">{option.label}</span>
            <span className={cn("font-mono text-sm font-semibold tabular-nums", selected ? "text-accent" : "text-white")}>
              {formatMultiplier(option.multiplier)}
            </span>
          </button>
        );
      })}
    </div>
  ) : undefined;

  return (
    <Sheet open={open} onClose={onClose} title={market.question} eyebrow={context} footer={footer} size="md">
      <div className="space-y-5 pt-1">
        <div className="flex items-center justify-between gap-3 text-xs text-zinc-500">
          <MarketStatusBadge market={market} now={now} />
          <span className="tabular-nums">
            {market.status === "settled" || market.status === "void"
              ? market.settledAt
                ? `Settled ${formatClock(market.settledAt)}`
                : null
              : lockMs !== null && lockMs > 0
                ? `Locks ${formatClock(market.locksAt)} · ${formatCountdown(lockMs)}`
                : `Locked ${formatClock(market.locksAt)}`}
          </span>
        </div>

        <section aria-label="Options" className="well p-4">
          <ul className="space-y-3">
            {market.options.map((option) => {
              const won = market.status === "settled" && market.winningOption === option.key;
              return (
                <li key={option.key} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-zinc-100">
                      <span className="truncate">{option.label}</span>
                      {won ? <Check className="size-4 shrink-0 text-accent" strokeWidth={2.5} aria-label="Winning option" /> : null}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">{formatGC(option.pool)} GC</p>
                  </div>
                  <span className="font-mono text-lg font-semibold tabular-nums text-white">{formatMultiplier(option.multiplier)}</span>
                </li>
              );
            })}
          </ul>
          <PoolBar market={market} highlight={highlight} labels className="mt-4" />
          <p className="mt-3 flex items-center justify-end gap-1.5 border-t border-line pt-3 font-mono text-xs tabular-nums text-zinc-400">
            <CoinIcon className="size-3.5 text-[5px]" />
            {formatGC(market.totalPool)}
            <span className="font-sans text-zinc-600">pool</span>
          </p>
        </section>

        {mine.length > 0 ? (
          <section>
            <h3 className="eyebrow mb-2">Your picks</h3>
            <ul className="well divide-y divide-line">
              {mine.map((p) => {
                const projected = projectedReturn(p, market);
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-100">{p.optionLabel}</p>
                      <p className="font-mono text-xs tabular-nums text-zinc-500">{formatGC(p.stake)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={PREDICTION_TONE[p.status]}>{PREDICTION_LABEL[p.status]}</Badge>
                      <p className="font-mono text-xs tabular-nums text-zinc-300">
                        {p.status === "pending" ? (projected !== null ? `≈ ${formatGC(projected)}` : "–") : formatGC(p.payout)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {match ? <MatchSummary match={match} onNavigate={onClose} /> : null}

        <p className="text-center text-[11px] text-zinc-600">
          Pool odds · {HOUSE_RAKE * 100}% rake · move until lock
        </p>
      </div>
    </Sheet>
  );
}
