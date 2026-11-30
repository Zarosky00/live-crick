"use client";

import { useState } from "react";
import { CalendarClock, Gift, Loader2 } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { useToast } from "@/hooks/useToast";
import { useWallet } from "@/hooks/useWallet";
import { DAILY_CLAIM_AMOUNT } from "@/lib/config";
import { errorMessage, formatCountdown, formatGC } from "@/lib/utils";
import { Button } from "./ui/button";
import { CoinIcon } from "./ui/coin";
import { Dialog } from "./ui/dialog";

/** Milliseconds until the next daily claim, or 0 when it can be claimed now. */
export function useDailyCooldown(): { remainingMs: number | null; ready: boolean } {
  const { wallet } = useWallet();
  const now = useNow(1000);
  if (now === null || !wallet) return { remainingMs: null, ready: false };
  const next = wallet.nextDailyClaimAt ? new Date(wallet.nextDailyClaimAt).getTime() : 0;
  const remainingMs = Math.max(0, next - now);
  return { remainingMs, ready: remainingMs === 0 };
}

export function DailyCoinsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { claimDaily, wallet } = useWallet();
  const { toast } = useToast();
  const { remainingMs, ready } = useDailyCooldown();
  const [pending, setPending] = useState(false);
  const [claimed, setClaimed] = useState(false);

  const close = () => {
    setClaimed(false);
    onClose();
  };

  const claim = async () => {
    setPending(true);
    try {
      const updated = await claimDaily();
      setClaimed(true);
      toast({
        variant: "success",
        title: `+${formatGC(DAILY_CLAIM_AMOUNT)} Game Coins claimed`,
        description: `New balance: ${formatGC(updated.balance)} GC`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Could not claim", description: errorMessage(error) });
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Daily Game Coins"
      description="Top up your balance once every 24 hours. Game Coins are free and have no cash value."
    >
      <div className="flex flex-col items-center rounded-xl border border-amber-400/20 bg-linear-to-b from-amber-400/10 to-transparent px-6 py-8 text-center">
        <div className="relative">
          <CoinIcon className="size-16 text-base" />
          <Gift className="absolute -right-3 -top-2 size-6 text-emerald-300" aria-hidden />
        </div>
        <p className="mt-4 font-mono text-4xl font-black tabular-nums text-amber-200">
          +{formatGC(DAILY_CLAIM_AMOUNT)} <span className="text-lg text-amber-300/70">GC</span>
        </p>
        {wallet ? (
          <p className="mt-2 text-sm text-slate-400">
            Current balance <span className="font-mono tabular-nums text-slate-200">{formatGC(wallet.balance)} GC</span>
          </p>
        ) : null}
      </div>

      <div className="mt-5">
        {claimed ? (
          <Button className="w-full" size="lg" variant="secondary" onClick={close}>
            Back to the action
          </Button>
        ) : ready ? (
          <Button className="w-full" size="lg" variant="amber" onClick={claim} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Gift className="size-4" />}
            Claim +{formatGC(DAILY_CLAIM_AMOUNT)} GC
          </Button>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 py-3 text-sm text-slate-400">
            <CalendarClock className="size-4" />
            Next claim in{" "}
            <span className="font-mono font-semibold tabular-nums text-slate-200">
              {remainingMs === null ? "…" : formatCountdown(remainingMs)}
            </span>
          </div>
        )}
      </div>
    </Dialog>
  );
}
