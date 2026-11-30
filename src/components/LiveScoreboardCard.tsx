"use client";

import { useState } from "react";
import { ChevronDown, Clock, Trophy } from "lucide-react";
import { teamMeta } from "@/lib/teams";
import { cn, formatCountdown, formatOvers, runRate } from "@/lib/utils";
import type { BallOutcome, InningsScore, Match, PredictionMarket, TeamSide } from "@/types/cricket";
import { MarketCard } from "./MarketCard";
import { Badge } from "./ui/badge";

const BALL_STYLES: Record<BallOutcome, string> = {
  "0": "bg-slate-800 text-slate-400",
  "1": "bg-slate-700 text-slate-100",
  "2": "bg-slate-700 text-slate-100",
  "3": "bg-slate-700 text-slate-100",
  "4": "bg-emerald-500 text-slate-950",
  "6": "bg-amber-400 text-slate-950",
  W: "bg-rose-500 text-white",
  Wd: "bg-slate-800 text-sky-300 text-[9px]",
};

function BallStrip({ balls }: { balls: BallOutcome[] }) {
  const padded: (BallOutcome | null)[] = [...Array(Math.max(0, 6 - balls.length)).fill(null), ...balls];
  return (
    <div className="flex items-center gap-1" aria-label={`Last balls: ${balls.join(" ") || "none yet"}`}>
      {padded.map((ball, i) => (
        <span
          key={`${i}-${ball ?? "x"}`}
          className={cn(
            "flex size-6 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums",
            ball ? BALL_STYLES[ball] : "border border-dashed border-slate-700 text-transparent",
            ball && i === padded.length - 1 && "ring-2 ring-white/30 animate-in",
          )}
        >
          {ball ?? "·"}
        </span>
      ))}
    </div>
  );
}

function TeamRow({
  name,
  short,
  innings,
  batting,
  winner,
}: {
  name: string;
  short?: string | null;
  innings: InningsScore | undefined;
  batting: boolean;
  winner: boolean;
}) {
  const meta = teamMeta(name, short);
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={cn("flex h-7 min-w-11 shrink-0 items-center justify-center rounded-md px-1 text-xs font-black ring-1 ring-inset", meta.badge)}>
          {meta.short}
        </span>
        <span className={cn("truncate text-sm font-semibold", batting || winner ? "text-white" : "text-slate-400")}>
          {name}
        </span>
        {batting ? <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" aria-label="Batting" /> : null}
        {winner ? <Trophy className="size-3.5 shrink-0 text-amber-300" aria-label="Winner" /> : null}
      </div>
      {innings ? (
        <div className="shrink-0 text-right font-mono tabular-nums">
          <span className={cn("text-lg font-bold", batting ? "text-white" : "text-slate-300")}>
            {innings.runs}/{innings.wickets}
          </span>
          <span className="ml-1.5 text-xs text-slate-500">{formatOvers(innings.balls)} ov</span>
        </div>
      ) : (
        <span className="text-xs text-slate-600">Yet to bat</span>
      )}
    </div>
  );
}

function selectMarkets(match: Match, markets: PredictionMarket[]) {
  const winner = markets.find((m) => m.type === "match_winner") ?? null;
  const overs = markets.filter((m) => m.overNumber !== null);
  // Innings-total and admin-created markets, newest first; settled ones stay visible as results.
  const extra = markets
    .filter((m) => m.overNumber === null && m.type !== "match_winner")
    .sort((a, b) => (a.status === "open" ? -1 : 0) - (b.status === "open" ? -1 : 0) || b.createdAt.localeCompare(a.createdAt));
  const extraGroup = extra.length > 0 ? [{ title: "More markets", markets: extra }] : [];
  const score = match.score;
  let innings: 1 | 2 = 1;
  let current = 1;
  if (match.status === "live" && score) {
    innings = score.currentInnings;
    current = score.thisOver?.number ?? 1;
  }
  const byOver = (n: number) =>
    overs
      .filter((m) => m.innings === innings && m.overNumber === n)
      .sort((a, b) => a.type.localeCompare(b.type));
  if (match.status === "completed") return { winner, groups: extraGroup };
  if (match.source !== "simulated") return { winner, groups: extraGroup };
  if (match.status === "upcoming") {
    return {
      winner,
      groups: [...extraGroup, { title: "Over 1 · first innings", markets: byOver(1) }, { title: "Over 2", markets: byOver(2) }],
    };
  }
  return {
    winner,
    groups: [
      ...extraGroup,
      { title: `Over ${current} · in play`, markets: byOver(current) },
      { title: `Over ${current + 1} · next up`, markets: byOver(current + 1) },
    ],
  };
}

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
  const [expanded, setExpanded] = useState(defaultExpanded);
  const score = match.score;
  // Latest innings per side (Tests have two each).
  const inningsFor = (side: TeamSide) => score?.innings.filter((i) => i.team === side).at(-1);
  const current = score ? score.innings[score.innings.length - 1] : undefined;
  const live = match.status === "live";
  const real = match.source !== "simulated";
  const limitedOvers = (score?.maxOvers ?? 0) > 0;
  const startsIn = now === null ? null : new Date(match.startsAt).getTime() - now;
  const breakLeft = score?.breakUntil && now !== null ? new Date(score.breakUntil).getTime() - now : null;
  const { winner, groups } = selectMarkets(match, markets);
  const openCount = markets.filter((m) => m.status === "open").length;

  const ballsLeft = score && current ? score.maxOvers * 6 - current.balls : 0;
  const need = score?.target && current ? score.target - current.runs : null;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-800 bg-panel/90 shadow-xl shadow-black/20">
      <header className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Badge tone="slate">{match.format === "OTHER" ? "Match" : match.format}</Badge>
          {real ? (
            <Badge tone="sky" title="Live data from CricketData.org">
              Real match
            </Badge>
          ) : (
            <Badge tone="slate" className="text-slate-400" title="Simulated practice match">
              Practice
            </Badge>
          )}
          <span className="truncate text-xs font-medium text-slate-400">{match.seriesName}</span>
        </div>
        {live ? (
          <Badge tone="rose" className="shrink-0">
            <span className="size-1.5 rounded-full bg-rose-400 animate-live" aria-hidden /> Live
          </Badge>
        ) : match.status === "upcoming" ? (
          <Badge tone="sky" className="shrink-0">
            <Clock className="size-2.5" aria-hidden />
            {startsIn !== null && startsIn > 0 ? `Starts in ${formatCountdown(startsIn)}` : "Starting"}
          </Badge>
        ) : (
          <Badge tone="slate" className="shrink-0">Result</Badge>
        )}
      </header>

      <div className="space-y-2.5 px-4 py-3.5">
        <TeamRow
          name={match.teamA}
          short={score?.shortA}
          innings={inningsFor("A")}
          batting={live && score?.battingTeam === "A" && Boolean(current)}
          winner={score?.winner === "A"}
        />
        <TeamRow
          name={match.teamB}
          short={score?.shortB}
          innings={inningsFor("B")}
          batting={live && score?.battingTeam === "B" && Boolean(current)}
          winner={score?.winner === "B"}
        />
      </div>

      {real && match.status !== "completed" && (score?.statusText || match.venue) ? (
        <div className="space-y-1 border-t border-slate-800/80 bg-slate-950/40 px-4 py-3 text-xs">
          {score?.statusText ? <p className="font-semibold text-amber-200">{score.statusText}</p> : null}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 tabular-nums text-slate-400">
            {live && current && limitedOvers ? (
              <span>
                CRR <span className="font-mono font-semibold text-slate-200">{runRate(current.runs, current.balls).toFixed(2)}</span>
                {need !== null && need > 0 && ballsLeft > 0 ? (
                  <span className="ml-3 text-amber-300">
                    Need <span className="font-mono font-bold">{need}</span> off{" "}
                    <span className="font-mono font-bold">{ballsLeft}</span> · RRR{" "}
                    <span className="font-mono font-bold">{runRate(need, ballsLeft).toFixed(2)}</span>
                  </span>
                ) : null}
              </span>
            ) : null}
            {match.venue ? <span className="truncate text-slate-500">{match.venue}</span> : null}
          </div>
          <p className="text-[10px] text-slate-600">
            Live data · updated {new Date(match.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>
      ) : null}

      {!real && live && score && current ? (
        <div className="space-y-3 border-t border-slate-800/80 bg-slate-950/40 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs tabular-nums">
            <span className="text-slate-400">
              CRR <span className="font-mono font-semibold text-slate-200">{runRate(current.runs, current.balls).toFixed(2)}</span>
            </span>
            {need !== null && need > 0 ? (
              <span className="text-amber-300">
                Need <span className="font-mono font-bold">{need}</span> off{" "}
                <span className="font-mono font-bold">{ballsLeft}</span> balls · RRR{" "}
                <span className="font-mono font-bold">{runRate(need, Math.max(ballsLeft, 1)).toFixed(2)}</span>
              </span>
            ) : score.target === null ? (
              <span className="text-slate-500">1st innings</span>
            ) : null}
          </div>

          {breakLeft !== null && breakLeft > 0 ? (
            <p className="rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
              Innings break · chase of <span className="font-mono font-bold">{score.target}</span> begins in{" "}
              <span className="font-mono font-bold">{formatCountdown(breakLeft)}</span>
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="space-y-0.5">
                {score.striker?.name ? (
                  <p className="flex justify-between gap-2">
                    <span className="truncate font-semibold text-slate-100">{score.striker.name}*</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {score.striker.runs} ({score.striker.balls})
                    </span>
                  </p>
                ) : null}
                {score.nonStriker?.name ? (
                  <p className="flex justify-between gap-2">
                    <span className="truncate text-slate-400">{score.nonStriker.name}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {score.nonStriker.runs} ({score.nonStriker.balls})
                    </span>
                  </p>
                ) : null}
              </div>
              {score.bowler?.name ? (
                <p className="flex justify-between gap-2 sm:flex-col sm:items-end sm:justify-start">
                  <span className="truncate text-slate-400">
                    <span className="text-slate-600">Bowling </span>
                    {score.bowler.name}
                  </span>
                  <span className="font-mono tabular-nums text-slate-300">
                    {formatOvers(score.bowler.balls)}-{score.bowler.runs}-{score.bowler.wickets}
                  </span>
                </p>
              ) : null}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <BallStrip balls={score.recentBalls} />
            {score.thisOver ? (
              <span className="text-right text-[11px] tabular-nums text-slate-500">
                Over {score.thisOver.number}:{" "}
                <span className="font-mono font-semibold text-slate-300">{score.thisOver.runs} runs</span>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {match.status === "completed" && score?.result ? (
        <div className="border-t border-slate-800/80 bg-amber-400/5 px-4 py-2.5 text-sm font-semibold text-amber-200">
          {score.result}
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between border-t border-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-900/60"
      >
        <span>
          Prediction markets
          {openCount > 0 ? (
            <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 tabular-nums text-emerald-300">{openCount} open</span>
          ) : null}
        </span>
        <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} aria-hidden />
      </button>

      {expanded ? (
        <div className="space-y-4 border-t border-slate-800/80 bg-slate-950/30 p-3 sm:p-4">
          {winner ? <MarketCard market={winner} now={now} /> : null}
          {groups.map((group) =>
            group.markets.length > 0 ? (
              <section key={group.title}>
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{group.title}</h4>
                <div className="grid gap-2 md:grid-cols-3">
                  {group.markets.map((market) => (
                    <MarketCard key={market.id} market={market} now={now} compact />
                  ))}
                </div>
              </section>
            ) : null,
          )}
          {!winner && groups.every((g) => g.markets.length === 0) ? (
            <p className="py-4 text-center text-sm text-slate-500">No markets for this match right now.</p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
