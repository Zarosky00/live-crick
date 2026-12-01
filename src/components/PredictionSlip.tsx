"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, Lock, MousePointerClick, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useNow } from "@/hooks/useNow";
import { usePredictionSlip } from "@/hooks/usePredictionSlip";
import { usePredictions } from "@/hooks/usePredictions";
import { useToast } from "@/hooks/useToast";
import { useWallet } from "@/hooks/useWallet";
import { MAX_STAKE, QUICK_STAKES } from "@/lib/config";
import { navTransition } from "@/lib/navigation";
import { potentialReturn } from "@/lib/parimutuel";
import { matchLabel } from "@/lib/teams";
import { cn, errorMessage, formatGC, formatMultiplier } from "@/lib/utils";
import type { SlipSelection } from "@/types/cricket";
import { MarketStatusBadge } from "./MarketBits";
import { Button } from "./ui/button";
import { CoinIcon } from "./ui/coin";
import { Ticker } from "./ui/live";
import { Sheet } from "./ui/sheet";

/** All slip state and rules in one place, shared by the desktop panel and the phone sheet. */
function useSlip(selection: SlipSelection | null, onPlaced?: () => void) {
  const { clear } = usePredictionSlip();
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
  const option = market && selection ? market.options[selection.option === "A" ? 0 : 1] : undefined;
  const balance = wallet?.balance ?? 0;
  const stake = Math.floor(Number(stakeInput) || 0);
  const locked = !market || market.status !== "open" || (now !== null && new Date(market.locksAt).getTime() <= now);
  const insufficient = user !== null && stake > balance;
  const tooLarge = stake > MAX_STAKE;
  const payout = market && selection ? potentialReturn(market, selection.option, stake) : 0;

  const setStake = (value: number) => setStakeInput(String(Math.max(0, Math.min(value, MAX_STAKE))));

  const place = async () => {
    if (!user) {
      openAuth();
      return;
    }
    if (!market || !selection || !option) return;
    setPending(true);
    try {
      await placePrediction(market.id, selection.option, stake);
      toast({
        variant: "success",
        title: "Prediction placed",
        description: `${formatGC(stake)} GC on ${option.label}`,
      });
      clear();
      onPlaced?.();
    } catch (error) {
      toast({ variant: "error", title: "Not placed", description: errorMessage(error) });
    } finally {
      setPending(false);
    }
  };

  let cta = "Place prediction";
  let disabled = pending;
  if (!user) cta = "Sign in to play";
  else if (locked) {
    cta = "Locked";
    disabled = true;
  } else if (stake <= 0) {
    cta = "Enter a stake";
    disabled = true;
  } else if (tooLarge) {
    cta = `Max ${formatGC(MAX_STAKE)} GC`;
    disabled = true;
  } else if (insufficient) {
    cta = "Not enough coins";
    disabled = true;
  }

  return {
    selection,
    market,
    match,
    option,
    user,
    balance,
    stake,
    stakeInput,
    setStakeInput,
    setStake,
    locked,
    insufficient,
    tooLarge,
    payout,
    place,
    pending,
    cta,
    disabled,
    clear,
    active,
    now,
  };
}

type SlipModel = ReturnType<typeof useSlip>;

function SlipEmpty({ model, onNavigate }: { model: SlipModel; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex flex-col items-center px-2 py-8 text-center">
      <MousePointerClick className="size-5 text-zinc-600" aria-hidden />
      <p className="mt-3 text-sm font-medium text-zinc-300">Pick an outcome</p>
      <div className="mt-4 flex flex-col items-center gap-2">
        {pathname !== "/" ? (
          <Link
            href="/"
            transitionTypes={navTransition(pathname, "/")}
            onClick={onNavigate}
            className="pressable rounded-full bg-white/[0.06] px-4 py-2 text-[13px] font-medium text-white ring-1 ring-inset ring-white/10 hover:bg-white/10"
          >
            Live matches
          </Link>
        ) : null}
        {model.active.length > 0 ? (
          <Link
            href="/predictions"
            transitionTypes={navTransition(pathname, "/predictions")}
            onClick={onNavigate}
            className="text-[13px] text-zinc-400 hover:text-white"
          >
            {model.active.length} active →
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function SlipUnavailable({ model }: { model: SlipModel }) {
  return (
    <div className="py-8 text-center text-sm text-zinc-400">
      This market is gone.
      <Button variant="secondary" size="sm" className="mx-auto mt-4 flex" onClick={model.clear}>
        Clear
      </Button>
    </div>
  );
}

function SlipDetails({ model }: { model: SlipModel }) {
  const { market, match, option, user, balance, stake, insufficient, tooLarge, now } = model;
  const id = useId();
  const stakeId = `${id}-stake`;
  if (!market || !option) return <SlipUnavailable model={model} />;
  const invalid = insufficient || tooLarge;

  return (
    <div className="space-y-4">
      <div className="well px-3.5 pb-3.5 pt-3">
        <div className="flex items-center gap-2">
          <p className="eyebrow min-w-0 flex-1 truncate">
            {match ? `${matchLabel(match.teamA, match.teamB, match.score?.shortA, match.score?.shortB)} · ` : ""}
            {market.question}
          </p>
          <MarketStatusBadge market={market} now={now} quiet />
          <button
            type="button"
            onClick={model.clear}
            className="pressable -my-1 -mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-white/5 hover:text-white"
            aria-label="Remove selection"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-[17px] font-semibold tracking-tight text-white">{option.label}</p>
          <p className="shrink-0 font-mono text-[17px] font-semibold tabular-nums text-accent">
            {formatMultiplier(option.multiplier)}
          </p>
        </div>
      </div>

      <div>
        <label htmlFor={stakeId} className="mb-1.5 flex items-center justify-between px-1 text-[11px] text-zinc-500">
          <span>Stake</span>
          {user ? (
            <span className={cn("font-mono tabular-nums", insufficient && "text-negative")}>{formatGC(balance)} available</span>
          ) : null}
        </label>
        <div
          className={cn(
            "flex h-14 items-center gap-3 rounded-2xl bg-white/[0.03] pl-4 pr-2 ring-1 ring-inset transition-shadow",
            invalid
              ? "ring-negative/50"
              : "ring-white/10 focus-within:ring-white/30 focus-within:shadow-[0_0_0_4px_rgb(255_255_255/0.04)]",
          )}
        >
          <CoinIcon className="size-6 text-[8px]" />
          <input
            id={stakeId}
            inputMode="numeric"
            pattern="[0-9]*"
            enterKeyHint="done"
            autoComplete="off"
            value={model.stakeInput}
            onChange={(e) => model.setStakeInput(e.target.value.replace(/[^0-9]/g, "").slice(0, 7))}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            className="w-full min-w-0 bg-transparent font-mono text-2xl font-semibold tabular-nums text-white outline-none"
            aria-invalid={invalid}
          />
          <button
            type="button"
            onClick={() => model.setStake(balance)}
            disabled={!user || balance <= 0}
            className="pressable h-9 shrink-0 rounded-xl px-3 text-xs font-semibold text-zinc-300 ring-1 ring-inset ring-white/10 hover:bg-white/5 hover:text-white disabled:opacity-40"
          >
            Max
          </button>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {QUICK_STAKES.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => model.setStake(amount)}
              aria-pressed={stake === amount}
              className={cn(
                "pressable h-10 min-w-0 rounded-xl font-mono text-[13px] font-semibold tabular-nums ring-1 ring-inset",
                stake === amount
                  ? "bg-white text-zinc-950 ring-white"
                  : "bg-white/[0.03] text-zinc-300 ring-white/[0.06] hover:bg-white/[0.06]",
              )}
            >
              {amount}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Return figure and the confirm button. Pinned in the sheet footer so it stays above the keyboard. */
function SlipAction({ model }: { model: SlipModel }) {
  const ready = model.user && !model.disabled;
  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <span className="text-[13px] text-zinc-500">Returns</span>
        <span className="overflow-hidden font-mono text-lg font-semibold tabular-nums text-white">
          <Ticker value={formatGC(model.payout)} />
          <span className="ml-1 text-xs font-medium text-zinc-500">GC</span>
        </span>
      </div>
      <Button
        size="lg"
        className="h-12 w-full whitespace-nowrap"
        variant={!model.user ? "secondary" : "primary"}
        onClick={model.place}
        disabled={model.disabled}
      >
        {model.pending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : model.locked && model.user ? (
          <Lock className="size-4" />
        ) : null}
        {model.pending ? "Placing…" : ready ? `Place ${formatGC(model.stake)} GC` : model.cta}
      </Button>
    </div>
  );
}

/** Sticky slip beside the markets on large screens. */
export function PredictionSlipPanel() {
  const { selection } = usePredictionSlip();
  const model = useSlip(selection);

  return (
    <aside className="card sticky top-24 hidden h-fit overflow-hidden lg:block" aria-label="Prediction slip">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
        <h2 className="text-sm font-semibold text-white">Slip</h2>
        {selection ? <span className="size-1.5 rounded-full bg-accent animate-pop" aria-hidden /> : null}
      </div>
      <div className="p-5">
        {selection ? (
          <div className="space-y-5">
            <SlipDetails model={model} />
            {model.market ? <SlipAction model={model} /> : null}
          </div>
        ) : (
          <SlipEmpty model={model} />
        )}
      </div>
    </aside>
  );
}

/** Bottom sheet slip below the lg breakpoint. Opened by tapping odds or the Slip tab. */
export function PredictionSlipSheet() {
  const { selection, drawerOpen, setDrawerOpen } = usePredictionSlip();
  const isDesktop = useMediaQuery("(min-width: 64rem)");
  // Keep showing the last pick while the sheet animates closed after placing.
  const [lastSelection, setLastSelection] = useState(selection);
  if (selection && selection !== lastSelection) setLastSelection(selection);
  const shown = drawerOpen ? selection : (selection ?? lastSelection);

  const close = () => setDrawerOpen(false);
  const model = useSlip(shown, close);
  const showDetails = Boolean(shown && model.market);

  return (
    <Sheet
      open={drawerOpen && !isDesktop}
      onClose={close}
      title="Slip"
      expandable={false}
      size="sm"
      footer={showDetails ? <SlipAction model={model} /> : undefined}
    >
      {shown ? <SlipDetails model={model} /> : <SlipEmpty model={model} onNavigate={close} />}
    </Sheet>
  );
}
