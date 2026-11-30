"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronUp, Info, Loader2, Lock, MousePointerClick, Ticket, Trash2, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useNow } from "@/hooks/useNow";
import { usePredictionSlip } from "@/hooks/usePredictionSlip";
import { usePredictions } from "@/hooks/usePredictions";
import { useToast } from "@/hooks/useToast";
import { useWallet } from "@/hooks/useWallet";
import { MAX_STAKE, QUICK_STAKES } from "@/lib/config";
import { HOUSE_RAKE, potentialReturn } from "@/lib/parimutuel";
import { matchLabel } from "@/lib/teams";
import { cn, errorMessage, formatGC, formatMultiplier } from "@/lib/utils";
import { MarketStatusBadge } from "./MarketCard";
import { Button } from "./ui/button";
import { CoinIcon } from "./ui/coin";

function SlipBody({ onPlaced }: { onPlaced?: () => void }) {
  const { selection, clear } = usePredictionSlip();
  const { getMarket, getMatch } = useLiveMatches();
  const { user } = useAuth();
  const { openAuth } = useAuthDialog();
  const { wallet } = useWallet();
  const { placePrediction, active } = usePredictions();
  const { toast } = useToast();
  const now = useNow(1000);
  const [stakeInput, setStakeInput] = useState("100");
  const [pending, setPending] = useState(false);

  const market = selection ? getMarket(selection.marketId) : undefined;
  const match = selection ? getMatch(selection.matchId) : undefined;

  if (!selection) {
    return (
      <div className="flex flex-col items-center px-4 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-slate-800/80">
          <MousePointerClick className="size-5 text-emerald-300" />
        </span>
        <p className="mt-3 text-sm font-semibold text-slate-200">Your slip is empty</p>
        <p className="mt-1 max-w-56 text-xs text-slate-500">
          Tap any option on a live market to load it here and set your Game Coins stake.
        </p>
        {active.length > 0 ? (
          <Link href="/predictions" className="mt-4 text-xs font-semibold text-emerald-300 hover:text-emerald-200">
            {active.length} active prediction{active.length === 1 ? "" : "s"} →
          </Link>
        ) : null}
      </div>
    );
  }

  if (!market) {
    return (
      <div className="px-4 py-8 text-center text-sm text-slate-400">
        This market is no longer available.
        <Button variant="ghost" size="sm" className="mx-auto mt-3" onClick={clear}>
          Clear slip
        </Button>
      </div>
    );
  }

  const option = market.options[selection.option === "A" ? 0 : 1];
  const balance = wallet?.balance ?? 0;
  const stake = Math.floor(Number(stakeInput) || 0);
  const locked = market.status !== "open" || (now !== null && new Date(market.locksAt).getTime() <= now);
  const insufficient = user !== null && stake > balance;
  const tooLarge = stake > MAX_STAKE;
  const payout = potentialReturn(market, selection.option, stake);
  const profit = payout - stake;

  const setStake = (value: number) => setStakeInput(String(Math.max(0, Math.min(value, MAX_STAKE))));

  const place = async () => {
    if (!user) {
      openAuth();
      return;
    }
    setPending(true);
    try {
      await placePrediction(market.id, selection.option, stake);
      toast({
        variant: "success",
        title: "Prediction placed",
        description: `${formatGC(stake)} GC on “${option.label}” · ${market.question}`,
      });
      clear();
      onPlaced?.();
    } catch (error) {
      toast({ variant: "error", title: "Prediction not placed", description: errorMessage(error) });
    } finally {
      setPending(false);
    }
  };

  let cta = `Place Prediction · ${formatGC(stake)} GC`;
  let disabled = pending;
  if (!user) cta = "Sign in to play";
  else if (locked) {
    cta = "Market locked";
    disabled = true;
  } else if (stake <= 0) {
    cta = "Enter a stake";
    disabled = true;
  } else if (tooLarge) {
    cta = `Max stake is ${formatGC(MAX_STAKE)} GC`;
    disabled = true;
  } else if (insufficient) {
    cta = "Insufficient Game Coins";
    disabled = true;
  }

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {match ? matchLabel(match.teamA, match.teamB) : "Match"}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-200">{market.question}</p>
          </div>
          <button
            type="button"
            onClick={clear}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Remove selection"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="truncate rounded-md bg-emerald-500/15 px-2 py-1 text-sm font-bold text-emerald-300">
            {option.label}
          </span>
          <div className="flex items-center gap-2">
            <MarketStatusBadge market={market} now={now} />
            <span className="font-mono text-sm font-bold tabular-nums text-white">{formatMultiplier(option.multiplier)}</span>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="stake" className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-400">
          <span>Stake</span>
          {user ? (
            <span className="tabular-nums">
              Balance <span className="font-mono text-slate-200">{formatGC(balance)} GC</span>
            </span>
          ) : null}
        </label>
        <div
          className={cn(
            "flex h-12 items-center gap-2 rounded-lg border bg-slate-950 px-3 focus-within:ring-2",
            insufficient || tooLarge
              ? "border-rose-500/60 focus-within:ring-rose-500/30"
              : "border-slate-700 focus-within:border-emerald-500 focus-within:ring-emerald-500/30",
          )}
        >
          <CoinIcon className="size-5 text-[7px]" />
          <input
            id="stake"
            inputMode="numeric"
            value={stakeInput}
            onChange={(e) => setStakeInput(e.target.value.replace(/[^0-9]/g, "").slice(0, 7))}
            className="w-full bg-transparent font-mono text-lg font-bold tabular-nums text-white outline-none"
            aria-describedby="stake-hint"
          />
          <span className="text-xs font-semibold text-slate-500">GC</span>
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {QUICK_STAKES.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => setStake(amount)}
              className={cn(
                "rounded-md border py-1.5 font-mono text-xs font-bold tabular-nums transition-colors",
                stake === amount
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 text-slate-300 hover:border-slate-500",
              )}
            >
              {amount}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setStake(balance)}
            disabled={!user || balance <= 0}
            className="rounded-md border border-amber-400/40 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-400/10 disabled:opacity-40"
          >
            MAX
          </button>
        </div>
      </div>

      <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-sm tabular-nums">
        <div className="flex justify-between text-slate-400">
          <span>Potential return</span>
          <span className="font-mono text-lg font-black text-emerald-300">{formatGC(payout)} GC</span>
        </div>
        <div className="flex justify-between text-xs text-slate-500">
          <span>Net if correct</span>
          <span className={cn("font-mono", profit >= 0 ? "text-emerald-400/80" : "text-rose-400/80")}>
            {profit >= 0 ? "+" : ""}
            {formatGC(profit)} GC
          </span>
        </div>
        <p id="stake-hint" className="flex gap-1.5 pt-1 text-[11px] leading-snug text-slate-500">
          <Info className="mt-0.5 size-3 shrink-0" aria-hidden />
          Parimutuel pool: winners split the total pool minus a {HOUSE_RAKE * 100}% virtual rake, in proportion to stake.
          Returns move with the pool until the market locks.
        </p>
      </div>

      <Button
        size="lg"
        className="w-full"
        variant={!user ? "secondary" : "primary"}
        onClick={place}
        disabled={disabled}
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : locked && user ? <Lock className="size-4" /> : null}
        {pending ? "Placing…" : cta}
      </Button>
    </div>
  );
}

/** Sticky sidebar on desktop, bottom drawer on mobile. */
export function PredictionSlip() {
  const { selection, drawerOpen, setDrawerOpen } = usePredictionSlip();

  return (
    <>
      <aside className="sticky top-20 hidden h-fit overflow-hidden rounded-2xl border border-slate-800 bg-panel/95 shadow-xl shadow-black/30 lg:block">
        <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
          <Ticket className="size-4 text-emerald-400" aria-hidden />
          <h2 className="text-sm font-bold text-white">Prediction Slip</h2>
          {selection ? <span className="ml-auto rounded bg-emerald-500/15 px-1.5 text-xs font-bold text-emerald-300">1</span> : null}
        </div>
        <SlipBody />
      </aside>

      <div className="lg:hidden">
        {!drawerOpen ? (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="fixed inset-x-3 bottom-3 z-40 flex h-12 items-center justify-between rounded-xl border border-slate-700 bg-slate-900/95 px-4 text-sm font-semibold text-white shadow-2xl backdrop-blur"
          >
            <span className="flex items-center gap-2">
              <Ticket className="size-4 text-emerald-400" aria-hidden /> Prediction Slip
              {selection ? <span className="rounded bg-emerald-500 px-1.5 text-xs font-bold text-slate-950">1</span> : null}
            </span>
            <ChevronUp className="size-4 text-slate-400" aria-hidden />
          </button>
        ) : (
          <div className="fixed inset-0 z-50 flex flex-col justify-end">
            <button
              type="button"
              aria-label="Close prediction slip"
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Prediction slip"
              className="relative max-h-[88vh] overflow-y-auto rounded-t-2xl border-t border-slate-700 bg-slate-900 animate-in"
            >
              <div className="sticky top-0 flex items-center gap-2 border-b border-slate-800 bg-slate-900 px-4 py-3">
                <Ticket className="size-4 text-emerald-400" aria-hidden />
                <h2 className="text-sm font-bold text-white">Prediction Slip</h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="ml-auto rounded-md p-1 text-slate-400 hover:bg-slate-800"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>
              <SlipBody onPlaced={() => setDrawerOpen(false)} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
