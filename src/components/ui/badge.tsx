import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** `accent`, `neutral`, `muted` and `negative` are the palette; the colour names are kept as aliases. */
type Tone = "accent" | "neutral" | "muted" | "negative" | "emerald" | "amber" | "rose" | "slate" | "sky" | "violet";

const ACCENT = "bg-accent/10 text-accent ring-accent/20";
const NEUTRAL = "bg-white/[0.06] text-zinc-200 ring-white/10";
const MUTED = "bg-transparent text-zinc-500 ring-white/[0.08]";
const NEGATIVE = "bg-negative/10 text-negative ring-negative/20";

const TONES: Record<Tone, string> = {
  accent: ACCENT,
  neutral: NEUTRAL,
  muted: MUTED,
  negative: NEGATIVE,
  emerald: ACCENT,
  amber: NEUTRAL,
  rose: NEGATIVE,
  slate: MUTED,
  sky: NEUTRAL,
  violet: NEUTRAL,
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
}

export function Badge({ className, tone = "muted", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
