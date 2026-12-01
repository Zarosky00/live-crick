"use client";

import { Clock } from "lucide-react";
import { cn, formatCountdown, formatOvers, runRate } from "@/lib/utils";
import type { BallOutcome, InningsScore, Match, PredictionMarket, TeamSide } from "@/types/cricket";
import { TeamBadge } from "./TeamBadge";
import { LiveDot, Ticker } from "./ui/live";

const BALL_STYLES: Record<BallOutcome, string> = {
  "0": "text-zinc-500 ring-white/[0.08]",
  "1": "bg-white/[0.06] text-zinc-200 ring-white/[0.06]",
  "2": "bg-white/[0.06] text-zinc-200 ring-white/[0.06]",
  "3": "bg-white/[0.06] text-zinc-200 ring-white/[0.06]",
  "4": "bg-accent/15 text-accent ring-accent/30",
  "6": "bg-accent text-zinc-950 ring-accent",
  W: "bg-white text-zinc-950 ring-white",
  Wd: "text-zinc-400 ring-white/[0.08]",
};

/** Last six deliveries. Boundaries take the accent, wickets invert. */
export function BallStrip({ balls, size = "sm", className }: { balls: BallOutcome[]; size?: "sm" | "md"; className?: string }) {
  const padded: (BallOutcome | null)[] = [...Array(Math.max(0, 6 - balls.length)).fill(null), ...balls.slice(-6)];
  return (
    <div
      className={cn("flex shrink-0 items-center", size === "md" ? "gap-1.5" : "gap-1", className)}
      aria-label={`Last balls: ${balls.join(" ") || "none yet"}`}
    >
      {padded.map((ball, i) => (
        <span
          key={`${i}-${ball ?? "x"}`}
          className={cn(
            "flex items-center justify-center rounded-full font-mono font-semibold tabular-nums ring-1 ring-inset",
            size === "md" ? "size-7 text-[11px]" : "size-5 text-[10px]",
            ball ? BALL_STYLES[ball] : "text-transparent ring-white/[0.05]",
            ball === "Wd" && (size === "md" ? "text-[9px]" : "text-[8px]"),
            ball && i === padded.length - 1 && "animate-pop",
          )}
        >
          {ball ?? "·"}
        </span>
      ))}
    </div>
  );
}

/** Live, countdown to the first ball, or final. */
export function MatchStatus({ match, now, className }: { match: Match; now: number | null; className?: string }) {
  if (match.status === "live") {
    return (
      <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-zinc-100", className)}>
        <LiveDot /> Live
      </span>
    );
  }
  if (match.status === "upcoming") {
    const startsIn = now === null ? null : new Date(match.startsAt).getTime() - now;
    return (
      <span className={cn("inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-zinc-400", className)}>
        <Clock className="size-3" aria-hidden />
        {startsIn !== null && startsIn > 0 ? formatCountdown(startsIn) : "Soon"}
      </span>
    );
  }
  return <span className={cn("shrink-0 text-[11px] font-medium text-zinc-500", className)}>Final</span>;
}

/** One team: code, name, and a score that rolls when it changes. */
export function TeamLine({
  name,
  short,
  innings,
  batting,
  winner,
  dim,
  large = false,
}: {
  name: string;
  short?: string | null;
  innings: InningsScore | undefined;
  batting: boolean;
  winner: boolean;
  /** The other side has the strike or won. */
  dim: boolean;
  large?: boolean;
}) {
  const strong = batting || winner || !dim;
  return (
    <div className="flex items-center gap-3">
      <TeamBadge name={name} short={short} className={large ? "h-9 w-11 rounded-xl text-[11px]" : undefined} />
      <p
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2 font-medium tracking-tight",
          large ? "text-base" : "text-[15px]",
          strong ? "text-white" : "text-zinc-500",
        )}
      >
        <span className="truncate">{name}</span>
        {batting ? (
          <>
            <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
            <span className="sr-only">batting</span>
          </>
        ) : null}
      </p>
      {innings ? (
        <div className="shrink-0 text-right">
          <p
            className={cn(
              "overflow-hidden font-mono font-semibold leading-none tabular-nums",
              large ? "text-[26px]" : "text-xl",
              strong ? "text-white" : "text-zinc-500",
            )}
          >
            <Ticker value={innings.runs} />
            <span className="text-zinc-600">/</span>
            <Ticker value={innings.wickets} />
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-zinc-500">
            {formatOvers(innings.balls)}
            <span className="text-zinc-600"> ov</span>
          </p>
        </div>
      ) : (
        <span className="shrink-0 text-xs text-zinc-600">Yet to bat</span>
      )}
    </div>
  );
}

export function inningsFor(match: Match, side: TeamSide): InningsScore | undefined {
  return match.score?.innings.filter((i) => i.team === side).at(-1);
}

/** The one line that matters right now: chase equation, run rate, break or result. */
export function matchLine(match: Match, now: number | null, withRequiredRate = false): string | null {
  const score = match.score;
  if (match.status === "completed") return score?.result ?? null;
  if (match.status !== "live" || !score) return null;
  const current = score.innings[score.innings.length - 1];
  const breakLeft = score.breakUntil && now !== null ? new Date(score.breakUntil).getTime() - now : null;
  if (breakLeft !== null && breakLeft > 0) return `Innings break · ${formatCountdown(breakLeft)}`;
  if (match.source !== "simulated" && score.statusText) return score.statusText;
  if (!current) return null;
  const ballsLeft = score.maxOvers > 0 ? score.maxOvers * 6 - current.balls : 0;
  const need = score.target !== null ? score.target - current.runs : null;
  if (need !== null && need > 0 && ballsLeft > 0) {
    const base = `Need ${need} off ${ballsLeft}`;
    return withRequiredRate ? `${base} · RRR ${runRate(need, ballsLeft).toFixed(2)}` : base;
  }
  return current.balls > 0 ? `CRR ${runRate(current.runs, current.balls).toFixed(2)}` : null;
}

export interface MarketGroup {
  key: string;
  title: string;
  /** Short state shown next to the title, e.g. "Open" or "In play". */
  state?: string;
  markets: PredictionMarket[];
}

/** Winner market plus the over groups worth showing on a list card: the over in play and the next one. */
export function cardMarkets(match: Match, markets: PredictionMarket[]) {
  const winner = markets.find((m) => m.type === "match_winner") ?? null;
  const overs = markets.filter((m) => m.overNumber !== null);
  // Innings-total and admin-created markets, open first then newest; settled ones stay visible as results.
  const extra = markets
    .filter((m) => m.overNumber === null && m.type !== "match_winner")
    .sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.createdAt.localeCompare(a.createdAt));
  const extraGroup: MarketGroup[] = extra.length > 0 ? [{ key: "more", title: "More markets", markets: extra }] : [];
  const score = match.score;
  let innings: 1 | 2 = 1;
  let current = 1;
  if (match.status === "live" && score) {
    innings = score.currentInnings;
    current = score.thisOver?.number ?? 1;
  }
  const byOver = (n: number) =>
    overs.filter((m) => m.innings === innings && m.overNumber === n).sort((a, b) => a.type.localeCompare(b.type));
  if (match.status === "completed" || match.source !== "simulated") return { winner, groups: extraGroup };
  if (match.status === "upcoming") {
    return {
      winner,
      groups: [
        ...extraGroup,
        { key: "o1", title: "Over 1", markets: byOver(1) },
        { key: "o2", title: "Over 2", markets: byOver(2) },
      ],
    };
  }
  return {
    winner,
    groups: [
      { key: `o${current}`, title: `Over ${current}`, state: "In play", markets: byOver(current) },
      { key: `o${current + 1}`, title: `Over ${current + 1}`, state: "Next", markets: byOver(current + 1) },
      ...extraGroup,
    ],
  };
}

/** Every market on a match, for the match page: long-running ones, live overs (open first), then settled. */
export function pageMarkets(markets: PredictionMarket[]) {
  const isDone = (m: PredictionMarket) => m.status === "settled" || m.status === "void";
  const main = markets
    .filter((m) => m.overNumber === null)
    .sort(
      (a, b) =>
        Number(b.type === "match_winner") - Number(a.type === "match_winner") ||
        Number(isDone(a)) - Number(isDone(b)) ||
        b.createdAt.localeCompare(a.createdAt),
    );

  const live = new Map<string, PredictionMarket[]>();
  for (const m of markets) {
    if (m.overNumber === null || isDone(m)) continue;
    const key = `${m.innings ?? 1}-${m.overNumber}`;
    const list = live.get(key);
    if (list) list.push(m);
    else live.set(key, [m]);
  }
  const overGroups: MarketGroup[] = [...live.values()]
    .map((list) => {
      const first = list[0];
      const open = list.some((m) => m.status === "open");
      return {
        key: `${first.innings ?? 1}-${first.overNumber}`,
        title: `Over ${first.overNumber}${first.innings === 2 ? " · 2nd inns" : ""}`,
        state: open ? "Open" : "In play",
        markets: list.sort((a, b) => a.type.localeCompare(b.type)),
        sortKey: (first.innings ?? 1) * 1000 + (first.overNumber ?? 0),
        open,
      };
    })
    .sort((a, b) => Number(b.open) - Number(a.open) || a.sortKey - b.sortKey)
    .map(({ key, title, state, markets: list }) => ({ key, title, state, markets: list }));

  const settled = markets
    .filter((m) => m.overNumber !== null && isDone(m))
    .sort((a, b) => (b.settledAt ?? b.createdAt).localeCompare(a.settledAt ?? a.createdAt));

  return { main, overGroups, settled };
}
