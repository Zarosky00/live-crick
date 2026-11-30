"use client";

import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Loader2 } from "lucide-react";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useNow } from "@/hooks/useNow";
import type { MatchStatus } from "@/types/cricket";
import { LiveScoreboardCard } from "./LiveScoreboardCard";
import { PredictionSlip } from "./PredictionSlip";
import { Tabs } from "./ui/tabs";

type Filter = "live" | "upcoming" | "settled";

const STATUS_FOR: Record<Filter, MatchStatus> = {
  live: "live",
  upcoming: "upcoming",
  settled: "completed",
};

const EMPTY_COPY: Record<Filter, string> = {
  live: "No matches in play right now. Check Upcoming for the next first ball.",
  upcoming: "No upcoming fixtures scheduled yet. New matches are added automatically.",
  settled: "No settled matches yet.",
};

export function LiveCenter() {
  const { matches, marketsByMatch, loading, error } = useLiveMatches();
  const [filter, setFilter] = useState<Filter>("live");
  const now = useNow(1000);

  const counts = useMemo(
    () => ({
      live: matches.filter((m) => m.status === "live").length,
      upcoming: matches.filter((m) => m.status === "upcoming").length,
      settled: matches.filter((m) => m.status === "completed").length,
    }),
    [matches],
  );

  const visible = useMemo(() => {
    const list = matches.filter((m) => m.status === STATUS_FOR[filter]);
    return filter === "settled"
      ? list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : list.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }, [matches, filter]);

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 pb-24 lg:grid-cols-[minmax(0,1fr)_360px] lg:pb-8">
      <section aria-labelledby="live-center-heading" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 id="live-center-heading" className="flex items-center gap-2 text-2xl font-black tracking-tight text-white">
              <Activity className="size-6 text-emerald-400" aria-hidden />
              Live Cricket Center
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Call every over with free Game Coins. Pools update ball by ball.
            </p>
          </div>
          <Tabs
            label="Match filter"
            value={filter}
            onChange={setFilter}
            items={[
              { value: "live", label: "Live Now", count: counts.live },
              { value: "upcoming", label: "Upcoming", count: counts.upcoming },
              { value: "settled", label: "Settled", count: counts.settled },
            ]}
          />
        </div>

        {error ? (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <AlertTriangle className="size-4 shrink-0" /> {error}
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-panel/60 py-20 text-sm text-slate-400">
            <Loader2 className="size-4 animate-spin" /> Loading live matches…
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 py-16 text-center text-sm text-slate-500">
            {EMPTY_COPY[filter]}
          </div>
        ) : (
          <div className="space-y-4">
            {visible.map((match, index) => (
              <LiveScoreboardCard
                key={match.id}
                match={match}
                markets={marketsByMatch.get(match.id) ?? []}
                now={now}
                defaultExpanded={index === 0 && filter !== "settled"}
              />
            ))}
          </div>
        )}
      </section>

      <PredictionSlip />
    </div>
  );
}
