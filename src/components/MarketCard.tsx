"use client";

import { CheckCircle2, Lock, Timer } from "lucide-react";
import { usePredictionSlip } from "@/hooks/usePredictionSlip";
import { cn, formatCountdown, formatGC, formatMultiplier } from "@/lib/utils";
import type { MarketOption, PredictionMarket } from "@/types/cricket";
import { Badge } from "./ui/badge";
import { CoinIcon } from "./ui/coin";

export function MarketStatusBadge({ market, now }: { market: PredictionMarket; now: number | null }) {
  if (market.status === "settled") return <Badge tone="sky">Settled</Badge>;
  if (market.status === "void") return <Badge tone="slate">Void · refunded</Badge>;
  if (market.status === "locked") {
    return (
      <Badge tone="amber">
        <Lock className="size-2.5" aria-hidden /> Locked
      </Badge>
    );
  }
  const remaining = now === null ? null : new Date(market.locksAt).getTime() - now;
  const showTimer = remaining !== null && remaining > 0 && remaining < 60 * 60 * 1000;
  return (
    <Badge tone="emerald">
      Open
      {showTimer ? (
        <span className="flex items-center gap-0.5 font-mono normal-case tabular-nums">
          <Timer className="size-2.5" aria-hidden />
          {formatCountdown(remaining)}
        </span>
      ) : null}
    </Badge>
  );
}

function OptionButton({
  market,
  option,
  disabled,
  compact,
}: {
  market: PredictionMarket;
  option: MarketOption;
  disabled: boolean;
  compact: boolean;
}) {
  const { select, isSelected } = usePredictionSlip();
  const selected = isSelected(market.id, option.key);
  const won = market.status === "settled" && market.winningOption === option.key;
  const lost = market.status === "settled" && market.winningOption !== option.key;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={() => select({ marketId: market.id, matchId: market.matchId, option: option.key })}
      className={cn(
        "group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-all",
        selected
          ? "border-emerald-400 bg-emerald-500/15 ring-2 ring-emerald-400/30"
          : "border-slate-700/80 bg-slate-950/60 hover:border-emerald-500/60 hover:bg-slate-900",
        disabled && !won && "cursor-not-allowed opacity-60 hover:border-slate-700/80 hover:bg-slate-950/60",
        won && "border-sky-400/60 bg-sky-500/10 opacity-100",
        lost && "opacity-40",
      )}
    >
      <span className="min-w-0">
        <span className="flex items-center gap-1 truncate text-sm font-semibold text-slate-100">
          {won ? <CheckCircle2 className="size-3.5 shrink-0 text-sky-300" aria-label="Winning option" /> : null}
          <span className="truncate">{option.label}</span>
        </span>
        <span className="block whitespace-nowrap text-[11px] tabular-nums text-slate-500">
          {option.share.toFixed(0)}%<span className={cn(compact && "md:hidden")}> of pool</span>
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 rounded-md px-2 py-1 font-mono text-sm font-bold tabular-nums",
          selected ? "bg-emerald-400 text-slate-950" : "bg-slate-800 text-emerald-300 group-hover:bg-slate-700",
        )}
      >
        {formatMultiplier(option.multiplier)}
      </span>
    </button>
  );
}

export function MarketCard({
  market,
  now,
  compact = false,
}: {
  market: PredictionMarket;
  now: number | null;
  compact?: boolean;
}) {
  const [a, b] = market.options;
  const locked = market.status !== "open" || (now !== null && new Date(market.locksAt).getTime() <= now);

  return (
    <div className={cn("rounded-xl border border-slate-800 bg-slate-900/60 p-3", compact && "p-2.5")}>
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <p className="text-sm font-semibold leading-snug text-slate-200">{market.question}</p>
        <MarketStatusBadge market={market} now={now} />
      </div>

      <div className="flex gap-2">
        <OptionButton market={market} option={a} disabled={locked} compact={compact} />
        <OptionButton market={market} option={b} disabled={locked} compact={compact} />
      </div>

      <div className="mt-2.5">
        <div
          className="flex h-1.5 overflow-hidden rounded-full bg-slate-800"
          role="img"
          aria-label={`Pool split ${a.share.toFixed(0)}% ${a.label}, ${b.share.toFixed(0)}% ${b.label}`}
        >
          <div className="bg-emerald-400 transition-all duration-700" style={{ width: `${a.share}%` }} />
          <div className="bg-amber-400 transition-all duration-700" style={{ width: `${b.share}%` }} />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums text-slate-500">
          <span className="text-emerald-300/80">{a.share.toFixed(0)}%</span>
          <span className="flex items-center gap-1">
            <CoinIcon className="size-3 text-[5px]" />
            {formatGC(market.totalPool)} GC pool
          </span>
          <span className="text-amber-300/80">{b.share.toFixed(0)}%</span>
        </div>
      </div>
    </div>
  );
}
