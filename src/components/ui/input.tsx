import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** 16px text below `sm` stops iOS Safari from zooming in when a field is focused. */
export const fieldClass =
  "h-11 w-full rounded-xl border border-line-strong bg-white/[0.03] px-3.5 text-base text-zinc-100 transition-colors placeholder:text-zinc-600 hover:border-white/20 focus:border-white/30 focus:bg-white/[0.05] focus:outline-none focus:ring-4 focus:ring-white/[0.06] disabled:opacity-50 sm:h-10 sm:text-sm";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(fieldClass, className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, ...props },
  ref,
) {
  return <select ref={ref} className={cn(fieldClass, "pr-8", className)} {...props} />;
});

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-400">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-[11px] leading-snug text-zinc-500">{hint}</span> : null}
    </label>
  );
}
