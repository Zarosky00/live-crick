import { cn } from "@/lib/utils";

/** Monochrome initials avatar. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-semibold uppercase text-zinc-200 ring-1 ring-inset ring-white/10",
        className,
      )}
    >
      {name.slice(0, 2)}
    </span>
  );
}
