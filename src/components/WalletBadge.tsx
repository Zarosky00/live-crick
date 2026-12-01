"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet } from "@/hooks/useWallet";
import { cn, formatGC } from "@/lib/utils";
import { CoinIcon } from "./ui/coin";
import { Ticker } from "./ui/live";

/** Live Game Coins balance pill. The figure rolls and the ring glints when it changes. */
export function WalletBadge({ className }: { className?: string }) {
  const { wallet, loading } = useWallet();
  const balance = wallet?.balance ?? null;
  const previous = useRef<number | null>(null);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    if (balance === null) return;
    const before = previous.current;
    previous.current = balance;
    if (before === null || before === balance) return;
    const start = setTimeout(() => setFlash(balance > before ? "up" : "down"), 0);
    const end = setTimeout(() => setFlash(null), 1000);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [balance]);

  return (
    <div
      className={cn(
        "flex h-9 items-center gap-2 rounded-full bg-white/[0.04] pl-1.5 pr-3 ring-1 ring-inset transition-shadow duration-500",
        flash === "up" ? "ring-accent/60 shadow-[0_0_16px_-4px_rgb(208_240_76/0.5)]" : flash === "down" ? "ring-white/25" : "ring-white/[0.08]",
        className,
      )}
      aria-live="polite"
      aria-label={balance === null ? "Game Coins balance loading" : `${formatGC(balance)} Game Coins`}
    >
      <CoinIcon className="size-6 text-[8px]" />
      {loading || balance === null ? (
        <span className="h-3.5 w-12 animate-shimmer rounded" aria-hidden />
      ) : (
        <span className="overflow-hidden font-mono text-[13px] font-semibold tabular-nums text-white">
          <Ticker value={formatGC(balance)} />
        </span>
      )}
    </div>
  );
}
