"use client";

import { useCallback, useState } from "react";
import { Check, Gift, Loader2 } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { useToast } from "@/hooks/useToast";
import { useWallet } from "@/hooks/useWallet";
import { DAILY_CLAIM_AMOUNT, DAILY_CLAIM_COOLDOWN_MS } from "@/lib/config";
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

/** Claims the daily top-up and reports the result as a toast. Resolves true on success. */
export function useDailyClaim(): { claim: () => Promise<boolean>; pending: boolean } {
  const { claimDaily } = useWallet();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  const claim = useCallback(async () => {
    setPending(true);
    try {
      const updated = await claimDaily();
      toast({
        variant: "success",
        title: `+${formatGC(DAILY_CLAIM_AMOUNT)} Game Coins`,
        description: `Balance ${formatGC(updated.balance)}`,
      });
      return true;
    } catch (error) {
      toast({ variant: "error", title: "Could not claim", description: errorMessage(error) });
      return false;
    } finally {
      setPending(false);
    }
  }, [claimDaily, toast]);

  return { claim, pending };
}

export function DailyCoinsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { wallet } = useWallet();
  const { remainingMs, ready } = useDailyCooldown();
  const { claim, pending } = useDailyClaim();
  const [claimed, setClaimed] = useState(false);

  const close = () => {
    setClaimed(false);
    onClose();
  };

  const progress = remainingMs === null ? 0 : 1 - Math.min(1, remainingMs / DAILY_CLAIM_COOLDOWN_MS);

  return (
    <Dialog open={open} onClose={close} title="Daily coins">
      <div className="well flex flex-col items-center px-6 py-8 text-center">
        <div className="relative">
          <CoinIcon className="size-14 text-sm shadow-[0_10px_30px_-10px_rgb(255_255_255/0.35)]" />
          {claimed ? (
            <Check
              className="absolute -bottom-1 -right-2 size-6 rounded-full bg-accent p-1 text-zinc-950 animate-pop"
              strokeWidth={3}
            />
          ) : null}
        </div>
        <p className="mt-5 font-mono text-4xl font-semibold tabular-nums tracking-tight text-white">
          +{formatGC(DAILY_CLAIM_AMOUNT)}
        </p>
        {wallet ? (
          <p className="mt-1.5 font-mono text-xs tabular-nums text-zinc-500">{formatGC(wallet.balance)} now</p>
        ) : null}
      </div>

      <div className="mt-4">
        {claimed ? (
          <Button className="w-full" size="lg" variant="secondary" onClick={close}>
            Done
          </Button>
        ) : ready ? (
          <Button className="w-full" size="lg" variant="accent" onClick={async () => setClaimed(await claim())} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Gift className="size-4" />}
            Claim
          </Button>
        ) : (
          <div className="px-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-500">Next in</span>
              <span className="font-mono tabular-nums text-zinc-200">{remainingMs === null ? "…" : formatCountdown(remainingMs)}</span>
            </div>
            <div className="relative mt-2.5 h-1 overflow-hidden rounded-full bg-white/[0.08] animate-sheen">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
