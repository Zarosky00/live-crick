import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Tone = "emerald" | "amber" | "rose" | "slate" | "sky";

const TONES: Record<Tone, string> = {
  emerald: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  amber: "bg-amber-400/15 text-amber-300 ring-amber-400/30",
  rose: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
  slate: "bg-slate-700/40 text-slate-300 ring-slate-600/40",
  sky: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
}

export function Badge({ className, tone = "slate", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ring-inset",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
