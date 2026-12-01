"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, Ticket } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useNow } from "@/hooks/useNow";
import { usePredictions } from "@/hooks/usePredictions";
import { navTransition } from "@/lib/navigation";
import { PREDICTION_LABEL, PREDICTION_TONE, predictionNet } from "@/lib/predictions";
import { cn, formatGC } from "@/lib/utils";
import type { PredictionSlip } from "@/types/cricket";
import { PredictionDetailsSheet } from "./PredictionDetailsSheet";
import { PickFigure, PredictionProgress } from "./PredictionProgress";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { Tabs } from "./ui/tabs";

type View = "active" | "history";

function PredictionCard({ p, now, onOpen }: { p: PredictionSlip; now: number | null; onOpen: () => void }) {
  const { getMarket } = useLiveMatches();
  const market = getMarket(p.marketId);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="card pressable block w-full p-4 text-left transition-colors hover:border-line-strong"
      aria-label={`${p.question}: ${p.optionLabel}, ${PREDICTION_LABEL[p.status]}. View details`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow min-w-0 truncate">
          {p.matchLabel}
          <span className="text-zinc-700"> · </span>
          {p.question}
        </p>
        {p.status === "pending" ? null : <Badge tone={PREDICTION_TONE[p.status]}>{PREDICTION_LABEL[p.status]}</Badge>}
      </div>
      <div className="mt-2 flex items-end justify-between gap-4">
        <p className="min-w-0 truncate text-[15px] font-semibold tracking-tight text-white">{p.optionLabel}</p>
        <PickFigure prediction={p} market={market} />
      </div>
      {p.status === "pending" ? <PredictionProgress prediction={p} market={market} now={now} className="mt-3.5" /> : null}
    </button>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-2.5 md:grid-cols-2" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card space-y-3 p-4">
          <Skeleton className="h-3 w-40" />
          <div className="flex justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-14" />
          </div>
          <Skeleton className="h-1 w-full" />
        </div>
      ))}
    </div>
  );
}

export function PredictionsView() {
  const pathname = usePathname();
  const { user, loading: authLoading } = useAuth();
  const { openAuth } = useAuthDialog();
  const { active, history, predictions, loading } = usePredictions();
  const now = useNow(1000);
  const [view, setView] = useState<View>("active");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const rows = view === "active" ? active : history;
  const selected = selectedId ? predictions.find((p) => p.id === selectedId) : undefined;

  const staked = active.reduce((sum, p) => sum + p.stake, 0);
  const settledNet = history.reduce((sum, p) => sum + predictionNet(p), 0);
  const wins = history.filter((p) => p.status === "won").length;
  const decided = history.filter((p) => p.status === "won" || p.status === "lost").length;

  if (!authLoading && !user) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-24 text-center">
        <Ticket className="size-6 text-zinc-600" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-white">Your predictions</h1>
        <Button className="mt-6 w-full max-w-60" size="lg" onClick={openAuth}>
          <LogIn className="size-4" /> Sign in
        </Button>
      </div>
    );
  }

  const stats = [
    { label: "Picks", value: formatGC(predictions.length), tone: "text-white" },
    { label: "In play", value: formatGC(staked), tone: "text-white" },
    { label: "Win rate", value: decided ? `${Math.round((wins / decided) * 100)}%` : "–", tone: "text-white" },
    {
      label: "Net",
      value: `${settledNet > 0 ? "+" : ""}${formatGC(settledNet)}`,
      tone: settledNet > 0 ? "text-accent" : settledNet < 0 ? "text-negative" : "text-white",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 pt-5 sm:pt-7 lg:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Predictions</h1>

      <dl className="mt-4 grid grid-cols-4 divide-x divide-line rounded-2xl bg-white/[0.02] py-3 ring-1 ring-inset ring-white/[0.05]">
        {stats.map((stat) => (
          <div key={stat.label} className="min-w-0 px-2 text-center sm:px-4">
            <dt className="truncate text-[11px] text-zinc-500">{stat.label}</dt>
            <dd className={cn("mt-0.5 truncate font-mono text-[15px] font-semibold tabular-nums sm:text-lg", stat.tone)}>
              {loading ? <Skeleton className="mx-auto h-5 w-10" /> : stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="glass sticky top-(--sticky-top) z-30 -mx-4 mt-4 border-b border-line px-4 py-2 sm:mx-0 sm:rounded-2xl sm:border sm:p-1">
        <Tabs
          fullWidth
          label="Prediction view"
          value={view}
          onChange={setView}
          className="bg-transparent p-0"
          items={[
            { value: "active", label: "Active", count: active.length },
            { value: "history", label: "History", count: history.length },
          ]}
        />
      </div>

      <div className="mt-3">
        {loading || authLoading ? (
          <ListSkeleton />
        ) : rows.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-14 text-center animate-in">
            <Ticket className="size-5 text-zinc-600" aria-hidden />
            <p className="mt-3 text-sm font-medium text-zinc-300">{view === "active" ? "No active picks" : "Nothing settled yet"}</p>
            <Link
              href="/"
              transitionTypes={navTransition(pathname, "/")}
              className="pressable mt-5 rounded-full bg-white/[0.06] px-4 py-2 text-[13px] font-medium text-white ring-1 ring-inset ring-white/10 hover:bg-white/10"
            >
              Live matches
            </Link>
          </div>
        ) : (
          <ul className="grid gap-2.5 md:grid-cols-2">
            {rows.map((p, index) => (
              <li key={p.id} className="animate-in" style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}>
                <PredictionCard
                  p={p}
                  now={now}
                  onOpen={() => {
                    setSelectedId(p.id);
                    setDetailsOpen(true);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <PredictionDetailsSheet prediction={selected} open={detailsOpen} onClose={() => setDetailsOpen(false)} />
    </div>
  );
}
