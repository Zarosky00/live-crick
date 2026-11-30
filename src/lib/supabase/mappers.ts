import { buildOptions } from "@/lib/parimutuel";
import { DAILY_CLAIM_COOLDOWN_MS } from "@/lib/config";
import { matchLabel } from "@/lib/teams";
import type {
  BallOutcome,
  BatterLine,
  BowlerLine,
  InningsScore,
  LeaderboardEntry,
  LiveScore,
  MarketOptionKey,
  Match,
  MatchFormat,
  PredictionMarket,
  PredictionSlip,
  TeamSide,
  UserWallet,
} from "@/types/cricket";
import type { Json, Tables } from "@/types/database";

type JsonObject = { [key: string]: Json | undefined };

function asObject(value: Json | undefined): JsonObject | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function asNumber(value: Json | undefined, fallback = 0): number {
  return typeof value === "number" ? value : fallback;
}
function asString(value: Json | undefined): string | null {
  return typeof value === "string" ? value : null;
}
function asSide(value: Json | undefined): TeamSide {
  return value === "B" ? "B" : "A";
}
function asOption(value: string | null): MarketOptionKey | null {
  return value === "A" || value === "B" ? value : null;
}

function mapBatter(value: Json | undefined): BatterLine | null {
  const o = asObject(value);
  if (!o) return null;
  return { name: asString(o.name), runs: asNumber(o.runs), balls: asNumber(o.balls) };
}

function mapBowler(value: Json | undefined): BowlerLine | null {
  const o = asObject(value);
  if (!o) return null;
  return {
    name: asString(o.name),
    balls: asNumber(o.balls),
    runs: asNumber(o.runs),
    wickets: asNumber(o.wickets),
  };
}

const BALLS: ReadonlySet<string> = new Set(["0", "1", "2", "3", "4", "6", "W", "Wd"]);

export function mapScore(json: Json): LiveScore | null {
  const o = asObject(json);
  if (!o || !Array.isArray(o.innings)) return null;

  const innings: InningsScore[] = o.innings.flatMap((entry) => {
    const i = asObject(entry);
    return i
      ? [{ team: asSide(i.team), runs: asNumber(i.runs), wickets: asNumber(i.wickets), balls: asNumber(i.balls) }]
      : [];
  });
  const over = asObject(o.this_over);
  const winner = o.winner === "A" || o.winner === "B" || o.winner === "TIE" ? o.winner : null;

  return {
    currentInnings: o.current_innings === 2 ? 2 : 1,
    battingTeam: asSide(o.batting_team),
    innings,
    target: typeof o.target === "number" ? o.target : null,
    maxOvers: asNumber(o.max_overs, 20),
    striker: mapBatter(o.striker),
    nonStriker: mapBatter(o.non_striker),
    bowler: mapBowler(o.bowler),
    recentBalls: Array.isArray(o.recent_balls)
      ? o.recent_balls.filter((b): b is BallOutcome => typeof b === "string" && BALLS.has(b))
      : [],
    thisOver: over
      ? {
          number: asNumber(over.number, 1),
          runs: asNumber(over.runs),
          wickets: asNumber(over.wickets),
          boundaries: asNumber(over.boundaries),
        }
      : null,
    breakUntil: asString(o.break_until),
    result: asString(o.result),
    winner,
  };
}

export function mapMatch(row: Tables<"matches">): Match {
  return {
    id: row.id,
    externalMatchId: row.external_match_id,
    seriesName: row.series_name,
    teamA: row.team_a,
    teamB: row.team_b,
    format: (row.format === "ODI" ? "ODI" : "T20") as MatchFormat,
    status: row.status,
    score: mapScore(row.score_json),
    startsAt: row.starts_at,
    updatedAt: row.updated_at,
  };
}

export function mapMarket(row: Tables<"markets">): PredictionMarket {
  return {
    id: row.id,
    matchId: row.match_id,
    question: row.question,
    type: row.market_type,
    status: row.status,
    options: buildOptions(row.option_a_label, row.option_b_label, row.pool_a, row.pool_b),
    poolA: row.pool_a,
    poolB: row.pool_b,
    totalPool: row.pool_a + row.pool_b,
    winningOption: asOption(row.winning_option),
    innings: row.innings === 1 || row.innings === 2 ? row.innings : null,
    overNumber: row.over_number,
    threshold: row.threshold,
    locksAt: row.locks_at,
    settledAt: row.settled_at,
    createdAt: row.created_at,
  };
}

export function mapWallet(row: Tables<"wallets">): UserWallet {
  return {
    userId: row.user_id,
    balance: row.balance,
    lastDailyClaimAt: row.last_daily_claim_at,
    nextDailyClaimAt: row.last_daily_claim_at
      ? new Date(new Date(row.last_daily_claim_at).getTime() + DAILY_CLAIM_COOLDOWN_MS).toISOString()
      : null,
    updatedAt: row.updated_at,
  };
}

export type PredictionWithMarket = Tables<"predictions"> & {
  market: (Pick<Tables<"markets">, "question" | "option_a_label" | "option_b_label" | "match_id"> & {
    match: Pick<Tables<"matches">, "team_a" | "team_b"> | null;
  }) | null;
};

export function mapPrediction(row: PredictionWithMarket): PredictionSlip {
  const option = asOption(row.selected_option) ?? "A";
  const market = row.market;
  return {
    id: row.id,
    userId: row.user_id,
    marketId: row.market_id,
    matchId: market?.match_id ?? null,
    matchLabel: market?.match ? matchLabel(market.match.team_a, market.match.team_b) : "Match",
    question: market?.question ?? "Market",
    selectedOption: option,
    optionLabel: market ? (option === "A" ? market.option_a_label : market.option_b_label) : option,
    stake: row.stake,
    payout: row.payout,
    status: row.status,
    createdAt: row.created_at,
    settledAt: row.settled_at,
  };
}

export function mapLeaderboard(row: Tables<"public_leaderboard">): LeaderboardEntry | null {
  if (!row.user_id || !row.username) return null;
  return {
    rank: row.rank ?? 0,
    userId: row.user_id,
    username: row.username,
    avatarUrl: row.avatar_url,
    balance: row.balance ?? 0,
    totalPredictions: row.total_predictions ?? 0,
    wins: row.wins ?? 0,
    losses: row.losses ?? 0,
    winRate: Number(row.win_rate ?? 0),
    currentStreak: row.current_streak ?? 0,
  };
}
