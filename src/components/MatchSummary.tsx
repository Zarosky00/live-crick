"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { matchHref, navTransition } from "@/lib/navigation";
import { cn, formatOvers } from "@/lib/utils";
import type { Match, TeamSide } from "@/types/cricket";
import { TeamBadge } from "./TeamBadge";
import { LiveDot } from "./ui/live";

/** Compact two-line scorecard used inside detail sheets. Links to the match page unless you're on it. */
export function MatchSummary({ match, className, onNavigate }: { match: Match; className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const href = matchHref(match.id);
  const here = pathname === href;
  const score = match.score;
  const inningsFor = (side: TeamSide) => score?.innings.filter((i) => i.team === side).at(-1);
  const live = match.status === "live";

  const row = (side: TeamSide, name: string, short?: string | null) => {
    const innings = inningsFor(side);
    const strong = (live && score?.battingTeam === side && Boolean(innings)) || score?.winner === side;
    return (
      <div className="flex items-center gap-3">
        <TeamBadge name={name} short={short} className="h-7 w-9 rounded-md text-[9px]" />
        <span className={cn("min-w-0 flex-1 truncate text-sm", strong ? "font-medium text-white" : "text-zinc-400")}>{name}</span>
        {innings ? (
          <span className="font-mono text-sm font-semibold tabular-nums text-zinc-100">
            {innings.runs}/{innings.wickets}
            <span className="ml-1.5 text-[11px] font-normal text-zinc-500">{formatOvers(innings.balls)}</span>
          </span>
        ) : (
          <span className="text-xs text-zinc-600">–</span>
        )}
      </div>
    );
  };

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow truncate">{match.seriesName}</p>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-zinc-400">
          {live ? (
            <>
              <LiveDot /> Live
            </>
          ) : match.status === "upcoming" ? (
            "Upcoming"
          ) : (
            "Final"
          )}
          {here ? null : <ChevronRight className="size-3.5 text-zinc-600" aria-hidden />}
        </span>
      </div>
      {row("A", match.teamA, score?.shortA)}
      {row("B", match.teamB, score?.shortB)}
      {score?.result || score?.statusText ? (
        <p className="border-t border-line pt-2.5 text-xs text-zinc-400">{score.result ?? score.statusText}</p>
      ) : null}
    </>
  );

  if (here) return <div className={cn("well space-y-2.5 p-3.5", className)}>{body}</div>;
  return (
    <Link
      href={href}
      transitionTypes={navTransition(pathname, href)}
      onClick={onNavigate}
      className={cn("well block space-y-2.5 p-3.5 transition-colors hover:bg-white/[0.04]", className)}
    >
      {body}
    </Link>
  );
}
