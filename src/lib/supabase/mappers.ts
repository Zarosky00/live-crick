import { buildOptions } from "@/lib/parimutuel";
import { DAILY_CLAIM_COOLDOWN_MS } from "@/lib/config";
import { matchLabel } from "@/lib/teams";
import type {
  AdminDashboard,
  AdminPlayer,
  AdminPredictionRow,
  AdminSettings,
  AdminTransactionRow,
  BallOutcome,
  BatterLine,
  BowlerLine,
  InningsScore,
  LeaderboardEntry,
  LiveScore,
  MarketOptionKey,
  Match,
  MatchFormat,
  MatchSource,
  PredictionMarket,
  PredictionSlip,
  TeamSide,
  UserWallet,
} from "@/types/cricket";
import type { Database, Json, Tables } from "@/types/database";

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
  if (!o) return null;
  // Upcoming real matches carry a status line but no innings yet.
  const rawInnings = Array.isArray(o.innings) ? o.innings : typeof o.status_text === "string" ? [] : null;
  if (!rawInnings) return null;

  const innings: InningsScore[] = rawInnings.flatMap((entry) => {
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
    statusText: asString(o.status_text),
    shortA: asString(o.short_a),
    shortB: asString(o.short_b),
  };
}

const FORMATS: ReadonlySet<string> = new Set(["T20", "ODI", "TEST", "T10", "OTHER"]);
const SOURCES: ReadonlySet<string> = new Set(["simulated", "cricapi", "manual"]);

export function mapMatch(row: Tables<"matches">): Match {
  return {
    id: row.id,
    externalMatchId: row.external_match_id,
    seriesName: row.series_name,
    teamA: row.team_a,
    teamB: row.team_b,
    format: (FORMATS.has(row.format) ? row.format : "OTHER") as MatchFormat,
    status: row.status,
    source: (SOURCES.has(row.source) ? row.source : "simulated") as MatchSource,
    venue: row.venue,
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

// -----------------------------------------------------------------------------
// Admin RPC results
// -----------------------------------------------------------------------------

function num(value: Json | undefined): number {
  return typeof value === "number" ? value : Number(value ?? 0) || 0;
}

export function mapAdminDashboard(json: Json): AdminDashboard {
  const o = asObject(json) ?? {};
  return {
    players: num(o.players),
    admins: num(o.admins),
    disabled: num(o.disabled),
    coinsInWallets: num(o.coins_in_wallets),
    coinsInPlay: num(o.coins_in_play),
    pendingPredictions: num(o.pending_predictions),
    predictions24h: num(o.predictions_24h),
    staked24h: num(o.staked_24h),
    paidOut24h: num(o.paid_out_24h),
    openMarkets: num(o.open_markets),
    lockedMarkets: num(o.locked_markets),
    liveReal: num(o.live_real),
    livePractice: num(o.live_practice),
    upcoming: num(o.upcoming),
  };
}

export function mapAdminSettings(json: Json): AdminSettings {
  const o = asObject(json) ?? {};
  return {
    simEnabled: o.sim_enabled !== false,
    realDataEnabled: o.real_data_enabled !== false,
    syncIntervalMinutes: num(o.sync_interval_minutes) || 15,
    dailyClaimEnabled: o.daily_claim_enabled !== false,
    lastSyncAt: asString(o.last_sync_at),
    lastSyncStatus: asString(o.last_sync_status),
    lastSyncMessage: asString(o.last_sync_message),
    apiHitsToday: typeof o.api_hits_today === "number" ? o.api_hits_today : null,
    apiHitsLimit: typeof o.api_hits_limit === "number" ? o.api_hits_limit : null,
    hasApiKey: o.has_api_key === true,
  };
}

type AdminPlayerRow = Database["public"]["Functions"]["admin_list_players"]["Returns"][number];
type AdminPredictionDbRow = Database["public"]["Functions"]["admin_recent_predictions"]["Returns"][number];
type AdminTransactionDbRow = Database["public"]["Functions"]["admin_recent_transactions"]["Returns"][number];

function toRole(role: string): "player" | "admin" | "super_admin" {
  return role === "admin" || role === "super_admin" ? role : "player";
}

export function mapAdminPlayer(row: AdminPlayerRow): AdminPlayer {
  return {
    userId: row.user_id,
    username: row.username,
    role: toRole(row.role),
    isDisabled: row.is_disabled,
    balance: row.balance,
    heldBalance: row.held_balance,
    lastDailyClaimAt: row.last_daily_claim_at,
    totalPredictions: row.total_predictions,
    pendingPredictions: row.pending_predictions,
    wins: row.wins,
    losses: row.losses,
    inPlay: row.in_play,
    lagMs: row.lag_ms,
    blockRewards: row.block_rewards,
    holdWinnings: row.hold_winnings,
    createdAt: row.created_at,
  };
}

export function mapAdminPrediction(row: AdminPredictionDbRow): AdminPredictionRow {
  return {
    id: row.id,
    createdAt: row.created_at,
    userId: row.user_id,
    username: row.username,
    matchLabel: row.match_label,
    question: row.question,
    optionLabel: row.option_label,
    stake: row.stake,
    payout: row.payout,
    status: row.status,
  };
}

export function mapAdminTransaction(row: AdminTransactionDbRow): AdminTransactionRow {
  return {
    id: row.id,
    createdAt: row.created_at,
    username: row.username,
    type: row.type,
    amount: row.amount,
    balanceAfter: row.balance_after,
    note: row.note,
  };
}
