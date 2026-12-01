"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, FlaskConical, Radio, Trophy } from "lucide-react";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useNow } from "@/hooks/useNow";
import { USE_MOCK_DATA } from "@/lib/config";
import type { Match, MatchStatus } from "@/types/cricket";
import { LiveScoreboardCard } from "./LiveScoreboardCard";
import { PredictionSlipPanel } from "./PredictionSlip";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { Tabs } from "./ui/tabs";

type Filter = "live" | "upcoming" | "settled";

const STATUS_FOR: Record<Filter, MatchStatus> = {
  live: "live",
  upcoming: "upcoming",
  settled: "completed",
};

const EMPTY: Record<Filter, { icon: typeof Radio; title: string }> = {
  live: { icon: Radio, title: "Nothing live right now" },
  upcoming: { icon: CalendarClock, title: "No fixtures yet" },
  settled: { icon: Trophy, title: "No results yet" },
};

const isPractice = (m: Match) => m.source === "simulated";

function CardSkeleton() {
  return (
    <div className="card space-y-4 p-4 sm:p-5" aria-hidden>
      <div className="flex justify-between">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-3 w-12" />
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-8 w-10 rounded-lg" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-5 w-14" />
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2 pt-2">
        <Skeleton className="h-14 rounded-2xl" />
        <Skeleton className="h-14 rounded-2xl" />
      </div>
    </div>
  );
}

export function LiveCenter() {
  const { matches: allMatches, marketsByMatch, loading, error } = useLiveMatches();
  const [chosen, setChosen] = useState<Filter | null>(null);
  const now = useNow(1000);

  // Real fixtures replace practice matches. Practice only fills in while nothing real is live or scheduled.
  const realActive = allMatches.some((m) => !isPractice(m) && m.status !== "completed");
  const matches = useMemo(
    () => (realActive ? allMatches.filter((m) => !isPractice(m)) : allMatches),
    [allMatches, realActive],
  );
  const practiceFallback = !realActive && matches.some((m) => isPractice(m) && m.status !== "completed");

  const counts = useMemo(
    () => ({
      live: matches.filter((m) => m.status === "live").length,
      upcoming: matches.filter((m) => m.status === "upcoming").length,
      settled: matches.filter((m) => m.status === "completed").length,
    }),
    [matches],
  );

  // Until the player picks a tab, land on the first one that has something in it.
  const filter: Filter = chosen ?? (counts.live > 0 ? "live" : counts.upcoming > 0 ? "upcoming" : "live");

  const visible = useMemo(() => {
    const list = matches.filter((m) => m.status === STATUS_FOR[filter]);
    const realFirst = (a: Match, b: Match) => Number(isPractice(a)) - Number(isPractice(b));
    return filter === "settled"
      ? list.sort((a, b) => realFirst(a, b) || b.updatedAt.localeCompare(a.updatedAt))
      : list.sort((a, b) => realFirst(a, b) || a.startsAt.localeCompare(b.startsAt));
  }, [matches, filter]);

  const empty = EMPTY[filter];
  const EmptyIcon = empty.icon;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 sm:pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 lg:px-6">
      <section aria-labelledby="live-center-heading" className="min-w-0">
        <h1 id="live-center-heading" className="sr-only">
          Live cricket
        </h1>

        <div className="glass sticky top-(--sticky-top) z-30 -mx-4 border-b border-line px-4 py-2 sm:mx-0 sm:rounded-2xl sm:border sm:p-1">
          <Tabs
            fullWidth
            label="Match filter"
            value={filter}
            onChange={setChosen}
            className="bg-transparent p-0 sm:bg-transparent"
            items={[
              { value: "live", label: "Live", count: counts.live },
              { value: "upcoming", label: "Upcoming", count: counts.upcoming },
              { value: "settled", label: "Results", count: counts.settled },
            ]}
          />
        </div>

        {practiceFallback ? (
          <p className="mt-3 flex items-center gap-1.5 px-1 text-[11px] text-zinc-500">
            <FlaskConical className="size-3.5 shrink-0" aria-hidden />
            {USE_MOCK_DATA ? "Demo · simulated in your browser" : "Practice matches until real fixtures sync"}
          </p>
        ) : null}

        {error ? (
          <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-negative/10 px-4 py-3 text-sm text-negative ring-1 ring-inset ring-negative/20">
            <AlertTriangle className="size-4 shrink-0" aria-hidden /> {error}
          </div>
        ) : null}

        <div className="mt-3 space-y-3 sm:space-y-4">
          {loading ? (
            <>
              <CardSkeleton />
              <CardSkeleton />
            </>
          ) : visible.length === 0 ? (
            <div className="card flex flex-col items-center px-6 py-14 text-center animate-in">
              <EmptyIcon className="size-5 text-zinc-600" aria-hidden />
              <p className="mt-3 text-sm font-medium text-zinc-300">{empty.title}</p>
              {filter === "live" && counts.upcoming > 0 ? (
                <Button variant="secondary" size="sm" className="mt-5 rounded-full" onClick={() => setChosen("upcoming")}>
                  See upcoming
                </Button>
              ) : null}
            </div>
          ) : (
            visible.map((match, index) => (
              <div key={match.id} className="animate-in" style={{ animationDelay: `${Math.min(index, 6) * 50}ms` }}>
                <LiveScoreboardCard match={match} markets={marketsByMatch.get(match.id) ?? []} now={now} />
              </div>
            ))
          )}
        </div>
      </section>

      <div className="hidden lg:block">
        <PredictionSlipPanel />
      </div>
    </div>
  );
}
