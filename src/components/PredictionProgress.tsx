"use client";

import { formatClock, predictionNet, projectedReturn } from "@/lib/predictions";
import { cn, formatGC } from "@/lib/utils";
import type { PredictionMarket, PredictionSlip } from "@/types/cricket";

/** Headline figure for a placed pick (estimated return while pending, net once settled) over its stake. */
export function PickFigure({
  prediction,
  market,
  className,
}: {
  prediction: PredictionSlip;
  market: PredictionMarket | undefined;
  className?: string;
}) {
  const p = prediction;
  const projected = projectedReturn(p, market);
  const net = predictionNet(p);
  let value = `${net > 0 ? "+" : ""}${formatGC(net)}`;
  let tone = net > 0 ? "text-accent" : net < 0 ? "text-negative" : "text-zinc-400";
  if (p.status === "pending") {
    value = projected !== null ? formatGC(projected) : "–";
    tone = "text-white";
  } else if (p.status === "refunded") {
    value = "Refunded";
    tone = "text-zinc-400";
  }

  return (
    <div className={cn("shrink-0 text-right", className)}>
      <p className={cn("font-mono text-sm font-semibold tabular-nums", tone)}>
        {p.status === "pending" && projected !== null ? (
          <span className="mr-1 font-sans text-[11px] font-normal text-zinc-500">est.</span>
        ) : null}
        {value}
      </p>
      <p className="text-[11px] text-zinc-600">
        Stake <span className="font-mono tabular-nums">{formatGC(p.stake)}</span>
      </p>
    </div>
  );
}

const FILL = {
  pending: "bg-accent",
  won: "bg-accent",
  lost: "bg-zinc-500",
  refunded: "bg-zinc-400",
} as const;

const RESULT = { pending: "Result", won: "Won", lost: "Lost", refunded: "Refunded" } as const;

/**
 * A prediction's journey as one segmented line: placed, locked, settled.
 * Finished steps fill in; the step in progress has a light running along it.
 */
export function PredictionProgress({
  prediction,
  market,
  now,
  detailed = false,
  className,
}: {
  prediction: PredictionSlip;
  market: PredictionMarket | undefined;
  now: number | null;
  /** Labels and times under the line. */
  detailed?: boolean;
  className?: string;
}) {
  const p = prediction;
  const settled = p.status !== "pending";
  const locksAt = market ? new Date(market.locksAt).getTime() : null;
  const locked = settled || (market ? market.status !== "open" || (now !== null && locksAt !== null && locksAt <= now) : false);
  const steps = [
    { label: "Placed", time: formatClock(p.createdAt), done: true },
    { label: locked ? "Locked" : "Locks", time: market ? formatClock(market.locksAt) : null, done: locked },
    { label: RESULT[p.status], time: p.settledAt ? formatClock(p.settledAt) : null, done: settled },
  ];
  const activeIndex = steps.findIndex((s) => !s.done);

  return (
    <div className={className}>
      <div
        className="flex h-1 gap-[3px]"
        role="img"
        aria-label={`Progress: ${steps
          .filter((s) => s.done)
          .map((s) => s.label)
          .join(", ")}`}
      >
        {steps.map((step, i) => (
          <span
            key={i}
            className={cn("relative h-full flex-1 overflow-hidden rounded-full bg-white/[0.08]", i === activeIndex && "animate-sheen")}
          >
            <span
              className={cn(
                "absolute inset-0 origin-left rounded-full transition-transform duration-700 ease-out-soft",
                FILL[p.status],
                step.done ? "scale-x-100 animate-grow-x" : "scale-x-0",
              )}
              style={{ transitionDelay: `${i * 140}ms`, animationDelay: `${i * 140}ms` }}
            />
          </span>
        ))}
      </div>
      {detailed ? (
        <ol className="mt-2.5 grid grid-cols-3 gap-2 text-[11px] leading-tight">
          {steps.map((step, i) => (
            <li key={i} className={cn(i === 1 && "text-center", i === 2 && "text-right")}>
              <p
                className={cn(
                  "font-medium",
                  step.done ? (i === 2 && p.status === "lost" ? "text-negative" : "text-zinc-200") : "text-zinc-500",
                )}
              >
                {step.label}
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-zinc-600">{step.time ?? "–"}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
