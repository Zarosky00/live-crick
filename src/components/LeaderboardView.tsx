"use client";

import { AlertTriangle, Flame } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import { cn, formatGC } from "@/lib/utils";
import type { LeaderboardEntry } from "@/types/cricket";
import { Avatar } from "./Avatar";
import { CoinIcon } from "./ui/coin";
import { Skeleton } from "./ui/skeleton";

function winRate(entry: LeaderboardEntry): string {
  return entry.wins + entry.losses > 0 ? `${Math.round(entry.winRate)}%` : "–";
}

function PodiumCard({ entry, me }: { entry: LeaderboardEntry; me: boolean }) {
  const first = entry.rank === 1;
  return (
    <div
      className={cn(
        "card relative flex min-w-0 flex-col items-center px-2 pb-4 text-center",
        first ? "pt-6 ring-1 ring-accent/30" : "pt-4",
        me && !first && "ring-1 ring-white/20",
      )}
    >
      <div className="relative">
        <Avatar name={entry.username} className={cn(first ? "size-14 text-base" : "size-11 text-sm")} />
        <span
          className={cn(
            "absolute -bottom-1.5 left-1/2 flex size-5 -translate-x-1/2 items-center justify-center rounded-full font-mono text-[10px] font-bold ring-2 ring-panel",
            first ? "bg-accent text-zinc-950" : "bg-zinc-200 text-zinc-900",
          )}
        >
          {entry.rank}
        </span>
      </div>
      <p className="mt-3.5 w-full truncate px-1 text-[13px] font-medium text-white">
        {entry.username}
        {me ? <span className="sr-only"> (you)</span> : null}
      </p>
      <p className="mt-1 flex items-center justify-center gap-1 font-mono text-[13px] font-semibold tabular-nums text-zinc-100">
        <CoinIcon className="size-3.5 text-[5px]" />
        {formatGC(entry.balance)}
      </p>
      <p className="mt-1 font-mono text-[10px] tabular-nums text-zinc-500">{winRate(entry)}</p>
    </div>
  );
}

function Row({ entry, me }: { entry: LeaderboardEntry; me: boolean }) {
  return (
    <li className={cn("flex items-center gap-3 px-4 py-3", me && "bg-white/[0.03]")}>
      <span className="w-6 shrink-0 text-center font-mono text-xs tabular-nums text-zinc-500">{entry.rank}</span>
      <Avatar name={entry.username} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm text-zinc-100">
          <span className="truncate">{entry.username}</span>
          {me ? (
            <>
              <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              <span className="sr-only">(you)</span>
            </>
          ) : null}
        </p>
        <p className="font-mono text-[11px] tabular-nums text-zinc-500">
          {entry.wins}-{entry.losses} · {winRate(entry)}
        </p>
      </div>
      {entry.currentStreak > 0 ? (
        <span className="flex items-center gap-0.5 font-mono text-xs tabular-nums text-zinc-400" title="Current win streak">
          <Flame className="size-3.5" aria-hidden />
          {entry.currentStreak}
        </span>
      ) : null}
      <span className="flex min-w-20 items-center justify-end gap-1.5 font-mono text-sm font-semibold tabular-nums text-white">
        <CoinIcon className="size-4 text-[6px]" />
        {formatGC(entry.balance)}
      </span>
    </li>
  );
}

export function LeaderboardView() {
  const { entries, loading, error } = useLeaderboard();
  const { user } = useAuth();
  const podium = entries.filter((e) => e.rank <= 3);
  const rest = entries.filter((e) => e.rank > 3);
  const mine = user ? entries.find((e) => e.userId === user.id) : undefined;
  // Podium order: 2nd, 1st, 3rd.
  const ordered = [podium.find((e) => e.rank === 2), podium.find((e) => e.rank === 1), podium.find((e) => e.rank === 3)];

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 pt-5 sm:pt-7 lg:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Leaderboard</h1>

      {error ? (
        <p className="mt-4 flex items-center gap-2.5 rounded-2xl bg-negative/10 px-4 py-3 text-sm text-negative ring-1 ring-inset ring-negative/20">
          <AlertTriangle className="size-4 shrink-0" aria-hidden /> {error}
        </p>
      ) : null}

      {mine && mine.rank > 3 ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/[0.03] px-4 py-3 ring-1 ring-inset ring-white/[0.06]">
          <Avatar name={mine.username} />
          <p className="flex-1 text-sm text-zinc-400">
            You <span className="font-mono font-semibold text-white">#{mine.rank}</span>
          </p>
          <span className="flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-white">
            <CoinIcon className="size-4 text-[6px]" />
            {formatGC(mine.balance)}
          </span>
        </div>
      ) : null}

      {loading ? (
        <div className="mt-8 space-y-4" aria-hidden>
          <div className="grid grid-cols-3 items-end gap-2.5">
            <Skeleton className="h-36 rounded-[1.25rem]" />
            <Skeleton className="h-44 rounded-[1.25rem]" />
            <Skeleton className="h-36 rounded-[1.25rem]" />
          </div>
          <Skeleton className="h-64 rounded-[1.25rem]" />
        </div>
      ) : entries.length === 0 ? (
        <p className="card mt-6 px-6 py-14 text-center text-sm text-zinc-500">No players yet.</p>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-3 items-end gap-2.5 sm:gap-4">
            {ordered.map((entry, i) =>
              entry ? (
                <div key={entry.userId} className="animate-in" style={{ animationDelay: `${[80, 0, 140][i]}ms` }}>
                  <PodiumCard entry={entry} me={entry.userId === user?.id} />
                </div>
              ) : (
                <div key={`empty-${i}`} />
              ),
            )}
          </div>

          {rest.length > 0 ? (
            <ul className="card mt-4 divide-y divide-line overflow-hidden animate-in">
              {rest.map((entry) => (
                <Row key={entry.userId} entry={entry} me={entry.userId === user?.id} />
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  );
}
