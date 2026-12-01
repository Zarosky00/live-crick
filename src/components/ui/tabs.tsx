"use client";

import type { KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  label: string;
  /** Stretch to the container width (segmented control). */
  fullWidth?: boolean;
}

/** Segmented control with a sliding selection pill. Equal-width segments. */
export function Tabs<T extends string>({ items, value, onChange, className, label, fullWidth = false }: TabsProps<T>) {
  const index = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = items[(index + step + items.length) % items.length];
    onChange(next.value);
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[(index + step + items.length) % items.length]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        "relative grid rounded-2xl bg-white/[0.04] p-1",
        fullWidth ? "w-full" : "inline-grid",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-xl bg-white/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] transition-transform duration-300 ease-out-soft"
        style={{ width: `calc((100% - 0.5rem) / ${items.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            className={cn(
              "relative z-10 flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium transition-colors duration-200",
              active ? "text-white" : "text-zinc-500 hover:text-zinc-200",
            )}
          >
            <span className="truncate">{item.label}</span>
            {item.count ? (
              <span
                className={cn(
                  // Labels win over counts on the narrowest phones.
                  "font-mono text-[11px] tabular-nums transition-colors max-[319px]:hidden",
                  active ? "text-zinc-400" : "text-zinc-600",
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
