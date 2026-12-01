import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** `amber` is kept as an alias of `accent`. */
type Variant = "primary" | "accent" | "amber" | "secondary" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "lg" | "icon";

const ACCENT = "bg-accent text-zinc-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.45)] hover:brightness-105";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-zinc-50 text-zinc-950 shadow-[inset_0_-1px_0_rgb(0_0_0/0.12)] hover:bg-white",
  accent: ACCENT,
  amber: ACCENT,
  secondary: "bg-white/[0.06] text-zinc-100 ring-1 ring-inset ring-white/10 hover:bg-white/10",
  ghost: "text-zinc-400 hover:bg-white/5 hover:text-white",
  outline: "text-zinc-200 ring-1 ring-inset ring-white/15 hover:bg-white/5",
  danger: "bg-negative text-white hover:brightness-110",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 rounded-xl px-3.5 text-[13px]",
  md: "h-11 rounded-xl px-4 text-sm",
  lg: "h-12 rounded-2xl px-5 text-[15px]",
  icon: "size-10 rounded-xl",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "pressable inline-flex items-center justify-center gap-2 font-semibold tracking-tight disabled:pointer-events-none disabled:opacity-40",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
});
