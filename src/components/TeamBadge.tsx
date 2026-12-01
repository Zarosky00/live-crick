import { teamMeta } from "@/lib/teams";
import { cn } from "@/lib/utils";

/** Monochrome team code. */
export function TeamBadge({ name, short, className }: { name: string; short?: string | null; className?: string }) {
  const meta = teamMeta(name, short);
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-8 w-10 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] px-0.5 text-[10px] font-semibold tracking-wide text-zinc-300 ring-1 ring-inset ring-white/[0.07]",
        className,
      )}
    >
      {meta.short}
    </span>
  );
}
