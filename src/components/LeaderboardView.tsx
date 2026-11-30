"use client";

import { Crown, Flame, Loader2, Medal, Trophy } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import { cn, formatGC } from "@/lib/utils";
import { CoinIcon } from "./ui/coin";

const PODIUM = [
  { icon: Crown, tone: "text-amber-300", ring: "ring-amber-400/40 bg-amber-400/10" },
  { icon: Medal, tone: "text-slate-200", ring: "ring-slate-300/30 bg-slate-300/10" },
  { icon: Medal, tone: "text-orange-300", ring: "ring-orange-400/30 bg-orange-400/10" },
] as const;

export function LeaderboardView() {
  const { entries, loading, error } = useLeaderboard();
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-white">
        <Trophy className="size-6 text-amber-300" aria-hidden /> Leaderboard
      </h1>
      <p className="mt-1 text-sm text-slate-400">Top players by Game Coins balance, with win rate and current streak.</p>

      {error ? (
        <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</p>
      ) : null}

      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-800 bg-panel/80">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
            <Loader2 className="size-4 animate-spin" /> Loading leaderboard…
          </div>
        ) : entries.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-500">No players yet. Be the first on the board.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="w-14 px-4 py-3">#</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3 text-right">Game Coins</th>
                <th className="hidden px-4 py-3 text-right sm:table-cell">Win rate</th>
                <th className="px-4 py-3 text-right">Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {entries.map((entry) => {
                const podium = entry.rank <= 3 ? PODIUM[entry.rank - 1] : null;
                const me = user?.id === entry.userId;
                return (
                  <tr key={entry.userId} className={cn(me ? "bg-emerald-500/10" : "hover:bg-slate-900/50")}>
                    <td className="px-4 py-3">
                      {podium ? (
                        <span className={cn("flex size-7 items-center justify-center rounded-full ring-1", podium.ring)}>
                          <podium.icon className={cn("size-3.5", podium.tone)} aria-label={`Rank ${entry.rank}`} />
                        </span>
                      ) : (
                        <span className="pl-2 font-mono text-slate-500">{entry.rank}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 items-center justify-center rounded-full bg-slate-800 text-xs font-bold uppercase text-slate-300">
                          {entry.username.slice(0, 2)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-100">
                            {entry.username}
                            {me ? <span className="ml-1.5 text-[10px] font-bold uppercase text-emerald-300">You</span> : null}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {entry.wins}W · {entry.losses}L · {entry.totalPredictions} calls
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-200">
                        <CoinIcon className="size-4 text-[6px]" />
                        {formatGC(entry.balance)}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 text-right font-mono text-slate-300 sm:table-cell">
                      {entry.wins + entry.losses > 0 ? `${entry.winRate.toFixed(1)}%` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {entry.currentStreak > 0 ? (
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-orange-300">
                          <Flame className="size-3.5" aria-hidden />
                          {entry.currentStreak}
                        </span>
                      ) : (
                        <span className="font-mono text-slate-600">0</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
