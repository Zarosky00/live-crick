import { cn } from "@/lib/utils";

/** Accent dot with a slow expanding halo. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("relative inline-flex size-1.5 shrink-0", className)}>
      <span className="absolute inset-0 rounded-full bg-accent opacity-0 animate-ring" />
      <span className="relative size-full rounded-full bg-accent" />
    </span>
  );
}

/** Renders a value that rolls up into place whenever it changes. */
export function Ticker({ value, className }: { value: string | number; className?: string }) {
  return (
    <span key={value} className={cn("inline-block animate-tick", className)}>
      {value}
    </span>
  );
}
