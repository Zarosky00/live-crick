import { cn } from "@/lib/utils";

/** Game Coins glyph. */
export function CoinIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-amber-300 to-amber-500 text-[8px] font-black leading-none text-amber-950 ring-1 ring-amber-200/60",
        className,
      )}
    >
      GC
    </span>
  );
}
