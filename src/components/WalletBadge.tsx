"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet } from "@/hooks/useWallet";
import { cn, formatGC } from "@/lib/utils";
import { CoinIcon } from "./ui/coin";

/** Live Game Coins balance pill. Flashes green/red when the balance changes. */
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
        "flex h-9 items-center gap-2 rounded-full border bg-slate-900/80 pl-1.5 pr-3 transition-colors",
        flash === "up" && "border-emerald-400/70 bg-emerald-500/10",
        flash === "down" && "border-rose-400/60 bg-rose-500/10",
        !flash && "border-slate-700/80",
        className,
      )}
      aria-live="polite"
      aria-label={balance === null ? "Game Coins balance loading" : `${formatGC(balance)} Game Coins`}
    >
      <CoinIcon className="size-6 text-[9px]" />
      <span className="font-mono text-sm font-bold tabular-nums text-amber-200">
        {loading || balance === null ? "····" : formatGC(balance)}
      </span>
      <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:inline">GC</span>
    </div>
  );
}
