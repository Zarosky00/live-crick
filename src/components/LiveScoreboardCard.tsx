"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { formatClock } from "@/lib/predictions";
import { matchHref, navTransition } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import type { Match, PredictionMarket } from "@/types/cricket";
import { BallStrip, cardMarkets, inningsFor, matchLine, MatchStatus, TeamLine, type MarketGroup } from "./MatchBits";
import { MarketCard } from "./MarketCard";

export function LiveScoreboardCard({
  match,
  markets,
  now,
  defaultExpanded = false,
}: {
  match: Match;
  markets: PredictionMarket[];
  now: number | null;
  defaultExpanded?: boolean;
}) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const score = match.score;
  const live = match.status === "live";
  const completed = match.status === "completed";
  const practice = match.source === "simulated";
  const href = matchHref(match.id);
  const { winner, groups } = cardMarkets(match, markets);
  // Completed matches tuck the winner market into the drawer with everything else.
  const featured = completed ? null : winner;
  // Groups you can still bet on come first (e.g. the next over while the current one is locked).
  const hasOpen = (g: MarketGroup) => g.markets.some((m) => m.status === "open");
  const drawerGroups = (completed && winner ? [{ key: "winner", title: "Match winner", markets: [winner] }, ...groups] : groups)
    .filter((g) => g.markets.length > 0)
    .sort((a, b) => Number(hasOpen(b)) - Number(hasOpen(a)));
  const drawerMarkets = drawerGroups.flatMap((g) => g.markets);
  const drawerOpenCount = drawerMarkets.filter((m) => m.status === "open").length;

  const battingSide = live && score && score.innings.length > 0 ? score.battingTeam : null;
  const winnerSide = score?.winner === "A" || score?.winner === "B" ? score.winner : null;
  const dimSide = (side: "A" | "B") => (battingSide ? battingSide !== side : winnerSide ? winnerSide !== side : false);
  const line =
    matchLine(match, now) ?? (match.status === "upcoming" ? `First ball ${formatClock(match.startsAt)}` : null);
  const formatLabel = match.format === "OTHER" ? "Match" : match.format;

  return (
    <article className="card overflow-hidden" aria-label={`${match.teamA} vs ${match.teamB}`}>
      <Link
        href={href}
        transitionTypes={navTransition(pathname, href)}
        className="group/match block px-4 pb-4 pt-3.5 transition-colors hover:bg-white/[0.015] sm:px-5"
      >
        <header className="flex items-center gap-2">
          <p className="eyebrow min-w-0 truncate">
            {formatLabel}
            <span className="text-zinc-700"> · </span>
            {match.seriesName}
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {practice ? <span className="text-[11px] text-zinc-600">Practice</span> : null}
            <MatchStatus match={match} now={now} />
            <ChevronRight
              className="-mr-1 size-4 text-zinc-600 transition-transform duration-300 group-hover/match:translate-x-0.5 group-hover/match:text-zinc-400"
              aria-hidden
            />
          </div>
        </header>

        <div className="mt-3.5 space-y-3">
          <TeamLine
            name={match.teamA}
            short={score?.shortA}
            innings={inningsFor(match, "A")}
            batting={battingSide === "A"}
            winner={winnerSide === "A"}
            dim={dimSide("A")}
          />
          <TeamLine
            name={match.teamB}
            short={score?.shortB}
            innings={inningsFor(match, "B")}
            batting={battingSide === "B"}
            winner={winnerSide === "B"}
            dim={dimSide("B")}
          />
        </div>

        {line || (practice && live && score) ? (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {line ? <p className="whitespace-nowrap text-xs tabular-nums text-zinc-400">{line}</p> : <span />}
            {practice && live && score && !score.breakUntil ? <BallStrip balls={score.recentBalls} /> : null}
          </div>
        ) : null}
      </Link>

      {featured ? (
        <div className="border-t border-line px-4 py-4 sm:px-5">
          <MarketCard market={featured} now={now} embedded />
        </div>
      ) : null}

      {drawerMarkets.length > 0 ? (
        <>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex min-h-11 w-full items-center gap-2 border-t border-line px-4 text-left text-[13px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.02] sm:px-5"
          >
            <span>{completed ? "Settled markets" : practice ? "Over markets" : "More markets"}</span>
            {drawerOpenCount > 0 ? (
              <span className="flex items-center gap-1 text-[11px] tabular-nums text-accent">
                <span className="size-1 rounded-full bg-accent" aria-hidden />
                {drawerOpenCount} open
              </span>
            ) : (
              <span className="font-mono text-[11px] tabular-nums text-zinc-600">{drawerMarkets.length}</span>
            )}
            <ChevronDown
              className={cn("ml-auto size-4 text-zinc-500 transition-transform duration-300", expanded && "rotate-180")}
              aria-hidden
            />
          </button>
          <div className="collapsible" data-open={expanded}>
            <div inert={!expanded}>
              <div className="space-y-5 border-t border-line px-4 py-4 sm:px-5">
                {drawerGroups.map((group) => (
                  <section key={group.key}>
                    <h4 className="eyebrow mb-2.5 flex items-center gap-1.5">
                      <span className="text-zinc-300">{group.title}</span>
                      {group.state ? <span>· {group.state}</span> : null}
                    </h4>
                    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                      {group.markets.map((market) => (
                        <MarketCard key={market.id} market={market} now={now} />
                      ))}
                    </div>
                  </section>
                ))}
                <Link
                  href={href}
                  transitionTypes={navTransition(pathname, href)}
                  className="pressable flex h-10 items-center justify-center gap-1 rounded-xl text-[13px] font-medium text-zinc-400 ring-1 ring-inset ring-white/[0.06] hover:bg-white/[0.03] hover:text-white"
                >
                  All markets <ChevronRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </>
      ) : !featured ? (
        <Link
          href={href}
          transitionTypes={navTransition(pathname, href)}
          className="block border-t border-line px-4 py-3 text-center text-xs text-zinc-500 hover:text-zinc-300 sm:px-5"
        >
          No markets right now
        </Link>
      ) : null}
    </article>
  );
}
