import { cn } from "@/lib/utils";

/** Game Coins glyph: a quiet platinum coin. */
export function CoinIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-linear-to-b from-zinc-100 to-zinc-400 text-[8px] font-bold leading-none tracking-tight text-zinc-900 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.5)]",
        className,
      )}
    >
      GC
    </span>
  );
}
