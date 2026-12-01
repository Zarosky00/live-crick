"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, Clock, MapPin } from "lucide-react";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useNow } from "@/hooks/useNow";
import { usePredictions } from "@/hooks/usePredictions";
import { USE_MOCK_DATA } from "@/lib/config";
import { navTransition } from "@/lib/navigation";
import { formatClock, formatDateTime } from "@/lib/predictions";
import { cn, formatOvers } from "@/lib/utils";
import type { Match, PredictionMarket, PredictionSlip } from "@/types/cricket";
import { MarketCard } from "./MarketCard";
import { BallStrip, inningsFor, matchLine, MatchStatus, pageMarkets, TeamLine } from "./MatchBits";
import { PredictionDetailsSheet } from "./PredictionDetailsSheet";
import { PickFigure, PredictionProgress } from "./PredictionProgress";
import { PredictionSlipPanel } from "./PredictionSlip";
import { Skeleton } from "./ui/skeleton";

function BackLink() {
  const pathname = usePathname();
  return (
    <Link
      href="/"
      transitionTypes={navTransition(pathname, "/")}
      className="pressable -ml-2 inline-flex h-9 items-center gap-0.5 rounded-full pl-1 pr-3 text-[13px] font-medium text-zinc-400 hover:text-white"
    >
      <ChevronLeft className="size-4" aria-hidden /> Live
    </Link>
  );
}

function Hero({ match, now }: { match: Match; now: number | null }) {
  const score = match.score;
  const live = match.status === "live";
  const practice = match.source === "simulated";
  const battingSide = live && score && score.innings.length > 0 ? score.battingTeam : null;
  const winnerSide = score?.winner === "A" || score?.winner === "B" ? score.winner : null;
  const dimSide = (side: "A" | "B") => (battingSide ? battingSide !== side : winnerSide ? winnerSide !== side : false);
  const line = matchLine(match, now, true);
  const onBreak = Boolean(score?.breakUntil && now !== null && new Date(score.breakUntil).getTime() > now);
  const showOver = practice && live && score && !onBreak;
  const formatLabel = match.format === "OTHER" ? "Match" : match.format;

  return (
    <section className="card mt-2 overflow-hidden animate-in" aria-labelledby="match-heading">
      <div className="px-4 pb-5 pt-4 sm:px-6 sm:pt-5">
        <div className="flex items-center gap-2">
          <p className="eyebrow min-w-0 truncate">
            {formatLabel}
            <span className="text-zinc-700"> · </span>
            {match.seriesName}
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {practice ? <span className="text-[11px] text-zinc-600">Practice</span> : null}
            <MatchStatus match={match} now={now} />
          </div>
        </div>
        <h1 id="match-heading" className="sr-only">
          {match.teamA} vs {match.teamB}
        </h1>
        <div className="mt-5 space-y-4">
          <TeamLine
            large
            name={match.teamA}
            short={score?.shortA}
            innings={inningsFor(match, "A")}
            batting={battingSide === "A"}
            winner={winnerSide === "A"}
            dim={dimSide("A")}
          />
          <TeamLine
            large
            name={match.teamB}
            short={score?.shortB}
            innings={inningsFor(match, "B")}
            batting={battingSide === "B"}
            winner={winnerSide === "B"}
            dim={dimSide("B")}
          />
        </div>
        {line ? <p className="mt-4 text-[13px] tabular-nums text-zinc-300">{line}</p> : null}
      </div>

      {showOver && score ? (
        <div className="grid gap-4 border-t border-line px-4 py-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-8 sm:px-6">
          <div>
            <p className="eyebrow mb-2">
              {score.thisOver ? `Over ${score.thisOver.number}` : "This over"}
              {score.thisOver ? (
                <span className="text-zinc-400">
                  {" "}
                  · <span className="font-mono">{score.thisOver.runs}</span> {score.thisOver.runs === 1 ? "run" : "runs"}
                </span>
              ) : null}
            </p>
            <BallStrip balls={score.recentBalls} size="md" />
          </div>
          <dl className="grid content-center gap-1.5 text-xs">
            {score.striker?.name ? (
              <div className="flex justify-between gap-3">
                <dt className="truncate text-zinc-200">{score.striker.name}*</dt>
                <dd className="font-mono tabular-nums text-zinc-300">
                  {score.striker.runs} <span className="text-zinc-600">({score.striker.balls})</span>
                </dd>
              </div>
            ) : null}
            {score.nonStriker?.name ? (
              <div className="flex justify-between gap-3">
                <dt className="truncate text-zinc-500">{score.nonStriker.name}</dt>
                <dd className="font-mono tabular-nums text-zinc-500">
                  {score.nonStriker.runs} <span className="text-zinc-700">({score.nonStriker.balls})</span>
                </dd>
              </div>
            ) : null}
            {score.bowler?.name ? (
              <div className="flex justify-between gap-3 border-t border-line pt-1.5">
                <dt className="truncate text-zinc-500">{score.bowler.name}</dt>
                <dd className="font-mono tabular-nums text-zinc-400">
                  {formatOvers(score.bowler.balls)}-{score.bowler.runs}-{score.bowler.wickets}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}

      {match.status === "upcoming" || match.venue || (!practice && live) ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-3 text-xs text-zinc-500 sm:px-6">
          {match.status === "upcoming" ? (
            <span className="flex items-center gap-1.5 tabular-nums">
              <Clock className="size-3.5" aria-hidden /> {formatDateTime(match.startsAt)}
            </span>
          ) : null}
          {match.venue ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{match.venue}</span>
            </span>
          ) : null}
          {!practice && live ? <span className="ml-auto tabular-nums">Updated {formatClock(match.updatedAt)}</span> : null}
        </div>
      ) : null}
    </section>
  );
}

function SectionTitle({ title, state, count }: { title: string; state?: string; count?: number }) {
  return (
    <h2 className="eyebrow mb-2.5 flex items-center gap-1.5 px-1">
      <span className="text-zinc-200">{title}</span>
      {state ? (
        <span className={cn(state === "Open" && "text-accent")}>
          {state === "Open" ? <span className="mr-1 inline-block size-1 rounded-full bg-accent align-middle" aria-hidden /> : "· "}
          {state}
        </span>
      ) : null}
      {count !== undefined ? <span className="font-mono text-zinc-600">{count}</span> : null}
    </h2>
  );
}

function MarketSection({
  title,
  state,
  markets,
  now,
  delay,
}: {
  title: string;
  state?: string;
  markets: PredictionMarket[];
  now: number | null;
  delay: number;
}) {
  return (
    <section className="mt-7 animate-in" style={{ animationDelay: `${delay}ms` }}>
      <SectionTitle title={title} state={state} />
      <div className={cn("grid gap-2.5", markets.length > 1 && "sm:grid-cols-2")}>
        {markets.map((market) => (
          <MarketCard key={market.id} market={market} now={now} />
        ))}
      </div>
    </section>
  );
}

function PickRow({ p, market, now, onOpen }: { p: PredictionSlip; market: PredictionMarket | undefined; now: number | null; onOpen: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-white/[0.02]"
        aria-label={`${p.question}: ${p.optionLabel}. View details`}
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{p.optionLabel}</p>
            <p className="truncate text-[11px] text-zinc-500">{p.question}</p>
          </div>
          <PickFigure prediction={p} market={market} />
        </div>
        <PredictionProgress prediction={p} market={market} now={now} className="mt-3" />
      </button>
    </li>
  );
}

function SettledRow({ market }: { market: PredictionMarket }) {
  const winning = market.winningOption ? market.options[market.winningOption === "A" ? 0 : 1] : null;
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <p className="min-w-0 truncate text-[13px] text-zinc-400">{market.question}</p>
      {market.status === "void" || !winning ? (
        <span className="shrink-0 text-xs text-zinc-600">Void</span>
      ) : (
        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-100">
          <Check className="size-3.5 text-accent" strokeWidth={2.5} aria-hidden />
          {winning.label}
        </span>
      )}
    </li>
  );
}

export function MatchViewSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-3 sm:pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 lg:px-6" aria-hidden>
      <div className="min-w-0">
        <Skeleton className="h-9 w-16 rounded-full" />
        <div className="card mt-2 space-y-5 p-4 sm:p-6">
          <Skeleton className="h-3 w-40" />
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-9 w-11 rounded-xl" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-7 w-20" />
            </div>
          ))}
        </div>
        <Skeleton className="mt-7 h-3 w-24" />
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/** Everything on one match: live score, your picks, and every market grouped by state. */
export function MatchView() {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const { getMatch, getMarket, marketsByMatch, loading } = useLiveMatches();
  const { predictions } = usePredictions();
  const now = useNow(1000);
  const [settledOpen, setSettledOpen] = useState(false);
  const [pickId, setPickId] = useState<string | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const match = getMatch(id);

  if (loading && !match) return <MatchViewSkeleton />;

  if (!match) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-24 text-center animate-in">
        <p className="text-sm font-medium text-zinc-300">Match not found</p>
        <p className="mt-1 text-xs text-zinc-500">
          {USE_MOCK_DATA ? "Demo matches reset when the page reloads." : "It may have finished a while ago."}
        </p>
        <Link
          href="/"
          transitionTypes={navTransition(pathname, "/")}
          className="pressable mt-5 rounded-full bg-white/[0.06] px-4 py-2 text-[13px] font-medium text-white ring-1 ring-inset ring-white/10 hover:bg-white/10"
        >
          Live matches
        </Link>
      </div>
    );
  }

  const markets = marketsByMatch.get(match.id) ?? [];
  const { main, overGroups, settled } = pageMarkets(markets);
  const mine = predictions
    .filter((p) => p.matchId === match.id)
    .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.createdAt.localeCompare(a.createdAt));
  const pick = pickId ? predictions.find((p) => p.id === pickId) : undefined;
  const sections = [
    ...(main.length > 0 ? [{ key: "main", title: "Match", state: undefined as string | undefined, markets: main }] : []),
    ...overGroups.map((g) => ({ key: g.key, title: g.title, state: g.state as string | undefined, markets: g.markets })),
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-3 sm:pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 lg:px-6">
      <div className="min-w-0">
        <BackLink />
        <Hero match={match} now={now} />

        {mine.length > 0 ? (
          <section className="mt-7 animate-in" style={{ animationDelay: "60ms" }}>
            <SectionTitle title="Your picks" count={mine.length} />
            <ul className="card divide-y divide-line overflow-hidden">
              {mine.map((p) => (
                <PickRow
                  key={p.id}
                  p={p}
                  market={getMarket(p.marketId)}
                  now={now}
                  onOpen={() => {
                    setPickId(p.id);
                    setPickOpen(true);
                  }}
                />
              ))}
            </ul>
          </section>
        ) : null}

        {sections.map((s, i) => (
          <MarketSection key={s.key} title={s.title} state={s.state} markets={s.markets} now={now} delay={90 + i * 50} />
        ))}

        {settled.length > 0 ? (
          <section className="mt-7">
            <button
              type="button"
              onClick={() => setSettledOpen((v) => !v)}
              aria-expanded={settledOpen}
              className="eyebrow flex w-full items-center gap-1.5 px-1 text-left"
            >
              <span className="text-zinc-200">Settled</span>
              <span className="font-mono text-zinc-600">{settled.length}</span>
              <ChevronDown
                className={cn("ml-auto size-4 text-zinc-500 transition-transform duration-300", settledOpen && "rotate-180")}
                aria-hidden
              />
            </button>
            <div className="collapsible" data-open={settledOpen}>
              <div inert={!settledOpen}>
                <ul className="card mt-2.5 divide-y divide-line overflow-hidden">
                  {settled.map((m) => (
                    <SettledRow key={m.id} market={m} />
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ) : null}

        {markets.length === 0 ? (
          <p className="card mt-7 px-6 py-12 text-center text-sm text-zinc-500">No markets on this match yet.</p>
        ) : null}
      </div>

      <div className="hidden lg:block">
        <PredictionSlipPanel />
      </div>

      <PredictionDetailsSheet prediction={pick} open={pickOpen} onClose={() => setPickOpen(false)} />
    </div>
  );
}
