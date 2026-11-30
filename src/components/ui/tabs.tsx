"use client";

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
}

export function Tabs<T extends string>({ items, value, onChange, className, label }: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("inline-flex rounded-xl border border-slate-800 bg-slate-900/70 p-1", className)}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors",
              active ? "bg-slate-800 text-white shadow" : "text-slate-400 hover:text-slate-200",
            )}
          >
            {item.label}
            {item.count !== undefined ? (
              <span
                className={cn(
                  "rounded-md px-1.5 text-[11px] tabular-nums",
                  active ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400",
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
