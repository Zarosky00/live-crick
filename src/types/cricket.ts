/**
 * Global domain types for PitchCall.
 * Every UI component consumes these shapes; hooks translate raw Supabase rows
 * or the local mock engine into them.
 */

export type MatchFormat = "T20" | "ODI" | "TEST" | "T10" | "OTHER";
/** Where a match comes from: the practice simulator, the real-data feed, or an admin. */
export type MatchSource = "simulated" | "cricapi" | "manual";
export type UserRole = "player" | "admin" | "super_admin";
export type MatchStatus = "upcoming" | "live" | "completed";
export type TeamSide = "A" | "B";
export type MarketOptionKey = "A" | "B";
export type MarketType =
  | "match_winner"
  | "over_runs"
  | "over_wicket"
  | "over_boundary"
  | "innings_total"
  | "custom";
export type MarketStatus = "open" | "locked" | "settled" | "void";
export type PredictionStatus = "pending" | "won" | "lost" | "refunded";
export type CoinTransactionType =
  | "signup_bonus"
  | "daily_claim"
  | "bet_stake"
  | "bet_win"
  | "bet_refund"
  | "admin_adjustment";

/** One delivery as shown in the "last 6 balls" strip. `Wd` is a wide. */
export type BallOutcome = "0" | "1" | "2" | "3" | "4" | "6" | "W" | "Wd";

export interface InningsScore {
  team: TeamSide;
  runs: number;
  wickets: number;
  /** Legal deliveries bowled. */
  balls: number;
}

export interface BatterLine {
  name: string | null;
  runs: number;
  balls: number;
}

export interface BowlerLine {
  name: string | null;
  balls: number;
  runs: number;
  wickets: number;
}

export interface OverTally {
  number: number;
  runs: number;
  wickets: number;
  boundaries: number;
}

export interface LiveScore {
  currentInnings: 1 | 2;
  battingTeam: TeamSide;
  innings: InningsScore[];
  target: number | null;
  maxOvers: number;
  striker: BatterLine | null;
  nonStriker: BatterLine | null;
  bowler: BowlerLine | null;
  recentBalls: BallOutcome[];
  thisOver: OverTally | null;
  /** ISO timestamp while the innings break is running. */
  breakUntil: string | null;
  result: string | null;
  winner: TeamSide | "TIE" | null;
  /** Official status line from the real-data feed, e.g. "India need 45 runs in 30 balls". */
  statusText: string | null;
  shortA: string | null;
  shortB: string | null;
}

export interface Match {
  id: string;
  externalMatchId: string | null;
  seriesName: string;
  teamA: string;
  teamB: string;
  format: MatchFormat;
  status: MatchStatus;
  source: MatchSource;
  venue: string | null;
  score: LiveScore | null;
  startsAt: string;
  updatedAt: string;
}

export interface MarketOption {
  key: MarketOptionKey;
  label: string;
  /** Game Coins staked on this option. */
  pool: number;
  /** Share of the total pool, 0–100. */
  share: number;
  /** Estimated parimutuel multiplier after rake, or null if the pool is empty. */
  multiplier: number | null;
}

export interface PredictionMarket {
  id: string;
  matchId: string;
  question: string;
  type: MarketType;
  status: MarketStatus;
  options: [MarketOption, MarketOption];
  poolA: number;
  poolB: number;
  totalPool: number;
  winningOption: MarketOptionKey | null;
  innings: 1 | 2 | null;
  overNumber: number | null;
  threshold: number | null;
  locksAt: string;
  settledAt: string | null;
  createdAt: string;
}

export interface UserWallet {
  userId: string;
  balance: number;
  lastDailyClaimAt: string | null;
  nextDailyClaimAt: string | null;
  updatedAt: string;
}

/** A placed prediction, denormalised for display. */
export interface PredictionSlip {
  id: string;
  userId: string;
  marketId: string;
  matchId: string | null;
  matchLabel: string;
  question: string;
  selectedOption: MarketOptionKey;
  optionLabel: string;
  stake: number;
  payout: number;
  status: PredictionStatus;
  createdAt: string;
  settledAt: string | null;
}

/** An option the player has loaded into the slip but not yet placed. */
export interface SlipSelection {
  marketId: string;
  matchId: string;
  option: MarketOptionKey;
}

export interface CoinTransaction {
  id: string;
  userId: string;
  type: CoinTransactionType;
  /** Signed amount: stakes are negative, credits positive. */
  amount: number;
  balanceAfter: number;
  referenceId: string | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  balance: number;
  totalPredictions: number;
  wins: number;
  losses: number;
  /** 0–100 */
  winRate: number;
  currentStreak: number;
}

export interface AppUser {
  id: string;
  username: string;
  email: string | null;
  isAnonymous: boolean;
  role: UserRole;
  isDisabled: boolean;
}

// -----------------------------------------------------------------------------
// Admin panel
// -----------------------------------------------------------------------------

export interface AdminDashboard {
  players: number;
  admins: number;
  disabled: number;
  coinsInWallets: number;
  coinsInPlay: number;
  pendingPredictions: number;
  predictions24h: number;
  staked24h: number;
  paidOut24h: number;
  openMarkets: number;
  lockedMarkets: number;
  liveReal: number;
  livePractice: number;
  upcoming: number;
}

export interface AdminPlayer {
  userId: string;
  username: string;
  role: UserRole;
  isDisabled: boolean;
  balance: number;
  /** Winnings parked by the "hold winnings" effect, awaiting release. */
  heldBalance: number;
  lastDailyClaimAt: string | null;
  totalPredictions: number;
  pendingPredictions: number;
  wins: number;
  losses: number;
  inPlay: number;
  /** Account effects (admin-controlled). */
  lagMs: number;
  blockRewards: boolean;
  holdWinnings: boolean;
  createdAt: string;
}

export interface AdminPredictionRow {
  id: string;
  createdAt: string;
  userId: string;
  username: string;
  matchLabel: string;
  question: string;
  optionLabel: string;
  stake: number;
  payout: number;
  status: PredictionStatus;
}

/** The signed-in account's own active effects, read from player_effects. */
export interface AccountEffects {
  lagMs: number;
  blockRewards: boolean;
  holdWinnings: boolean;
}

export interface AdminTransactionRow {
  id: string;
  createdAt: string;
  username: string;
  type: CoinTransactionType;
  amount: number;
  balanceAfter: number;
  note: string | null;
}

export interface AdminSettings {
  simEnabled: boolean;
  realDataEnabled: boolean;
  syncIntervalMinutes: number;
  /** Global daily-reward switch. When false, nobody can claim. */
  dailyClaimEnabled: boolean;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastSyncMessage: string | null;
  apiHitsToday: number | null;
  apiHitsLimit: number | null;
  hasApiKey: boolean;
}

export interface SettlementResult {
  marketId: string;
  status: "settled" | "void";
  winners: number;
  losers: number;
  refunds: number;
  paidOut: number;
}
