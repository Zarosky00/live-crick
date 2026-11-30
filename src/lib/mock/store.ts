/**
 * Reactive in-browser game store used when NEXT_PUBLIC_USE_MOCK_DATA=true.
 * It owns the simulated world (matches + markets) and the demo player's wallet,
 * predictions and Game Coins ledger, and applies the same rules as the
 * Supabase RPCs (place_prediction, claim_daily_coins, settle_market).
 */
import {
  DAILY_CLAIM_AMOUNT,
  DAILY_CLAIM_COOLDOWN_MS,
  MAX_STAKE,
  STARTER_BALANCE,
} from "@/lib/config";
import { buildOptions, settledPayout } from "@/lib/parimutuel";
import { matchLabel } from "@/lib/teams";
import { randomId } from "@/lib/utils";
import type {
  AppUser,
  CoinTransaction,
  CoinTransactionType,
  LeaderboardEntry,
  Match,
  MarketOptionKey,
  PredictionMarket,
  PredictionSlip,
  SettlementResult,
  UserWallet,
} from "@/types/cricket";
import {
  MOCK_TICK_MS,
  seedWorld,
  tick,
  toLiveScore,
  type MockMarketRow,
  type WinningChoice,
  type World,
} from "./engine";

export const MOCK_USER: AppUser = {
  id: "mock-player",
  username: "you",
  email: null,
  isAnonymous: false,
  role: "player",
  isDisabled: false,
};

export interface MockSnapshot {
  ready: boolean;
  paused: boolean;
  matches: Match[];
  markets: PredictionMarket[];
  wallet: UserWallet | null;
  predictions: PredictionSlip[];
  transactions: CoinTransaction[];
  leaderboard: LeaderboardEntry[];
}

const EMPTY_SNAPSHOT: MockSnapshot = {
  ready: false,
  paused: false,
  matches: [],
  markets: [],
  wallet: null,
  predictions: [],
  transactions: [],
  leaderboard: [],
};

interface Bot {
  id: string;
  username: string;
  balance: number;
  wins: number;
  losses: number;
  streak: number;
  joinedAt: number;
}

interface PersistedState {
  version: 1;
  balance: number;
  lastDailyClaimAt: number | null;
  predictions: PredictionSlip[];
  transactions: CoinTransaction[];
}

const STORAGE_KEY = "pitchcall-mock-v1";
const BOT_NAMES = [
  "CoverDriveKing", "YorkerQueen", "SillyPoint", "DoosraDan", "PowerplayPro",
  "SwingSultan", "GullyGuru", "DeathOverDiva", "NightWatchman",
];

const iso = (ms: number) => new Date(ms).toISOString();

class MockGameStore {
  private world: World | null = null;
  private balance = STARTER_BALANCE;
  private lastDailyClaimAt: number | null = null;
  private updatedAt = 0;
  private predictions: PredictionSlip[] = [];
  private transactions: CoinTransaction[] = [];
  private bots: Bot[] = [];
  private paused = false;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private snapshot: MockSnapshot = EMPTY_SNAPSHOT;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stopTimer();
    };
  };

  getSnapshot = (): MockSnapshot => this.snapshot;
  getServerSnapshot = (): MockSnapshot => EMPTY_SNAPSHOT;

  // ---------------------------------------------------------------------------
  // Player actions
  // ---------------------------------------------------------------------------

  placePrediction(marketId: string, option: MarketOptionKey, stake: number): PredictionSlip {
    const world = this.requireWorld();
    const now = Date.now();
    if (!Number.isInteger(stake) || stake <= 0) throw new Error("Stake must be greater than zero");
    if (stake > MAX_STAKE) throw new Error("Stake exceeds the 1,000,000 GC limit");
    const market = world.markets.find((m) => m.id === marketId);
    if (!market) throw new Error("Market not found");
    if (market.status !== "open" || now >= market.locksAt) throw new Error("Market is locked");
    if (this.balance < stake) throw new Error("Insufficient Game Coins");

    this.balance -= stake;
    if (option === "A") market.poolA += stake;
    else market.poolB += stake;

    const match = world.matches.find((m) => m.id === market.matchId);
    const slip: PredictionSlip = {
      id: randomId(),
      userId: MOCK_USER.id,
      marketId,
      matchId: market.matchId,
      matchLabel: match ? matchLabel(match.teamA, match.teamB) : "Match",
      question: market.question,
      selectedOption: option,
      optionLabel: option === "A" ? market.labelA : market.labelB,
      stake,
      payout: 0,
      status: "pending",
      createdAt: iso(now),
      settledAt: null,
    };
    this.predictions = [slip, ...this.predictions];
    this.log("bet_stake", -stake, slip.id, now);
    this.emit();
    return slip;
  }

  claimDaily(): UserWallet {
    this.requireWorld();
    const now = Date.now();
    if (this.lastDailyClaimAt !== null && this.lastDailyClaimAt + DAILY_CLAIM_COOLDOWN_MS > now) {
      throw new Error("Daily Game Coins already claimed");
    }
    this.balance += DAILY_CLAIM_AMOUNT;
    this.lastDailyClaimAt = now;
    this.log("daily_claim", DAILY_CLAIM_AMOUNT, null, now);
    this.emit();
    return this.buildWallet();
  }

  // ---------------------------------------------------------------------------
  // Demo / admin controls
  // ---------------------------------------------------------------------------

  adminSettle(marketId: string, winning: WinningChoice): SettlementResult {
    const market = this.requireWorld().markets.find((m) => m.id === marketId);
    if (!market) throw new Error("Market not found");
    const result = this.settle(market, winning, Date.now());
    this.emit();
    return result;
  }

  playNextBall(): void {
    const world = this.requireWorld();
    tick(world, Date.now(), this.settle);
    this.emit();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.emit();
  }

  resetDemo(): void {
    if (typeof window !== "undefined") window.localStorage.removeItem(STORAGE_KEY);
    this.world = null;
    this.balance = STARTER_BALANCE;
    this.lastDailyClaimAt = null;
    this.predictions = [];
    this.transactions = [];
    this.bots = [];
    this.paused = false;
    this.start(true);
  }

  // ---------------------------------------------------------------------------
  // Settlement (mirrors public.settle_market)
  // ---------------------------------------------------------------------------

  private settle = (market: MockMarketRow, winning: WinningChoice, now: number): SettlementResult => {
    const marketId = market.id;
    if (market.status === "settled" || market.status === "void") throw new Error("Market already settled");

    const total = market.poolA + market.poolB;
    const winningPool = winning === "A" ? market.poolA : winning === "B" ? market.poolB : 0;
    const refund = winning === "VOID" || winningPool === 0 || winningPool === total;
    const result: SettlementResult = { marketId, status: refund ? "void" : "settled", winners: 0, losers: 0, refunds: 0, paidOut: 0 };

    this.predictions = this.predictions.map((p) => {
      if (p.marketId !== marketId || p.status !== "pending") return p;
      if (refund) {
        this.balance += p.stake;
        this.log("bet_refund", p.stake, p.id, now);
        result.refunds += 1;
        result.paidOut += p.stake;
        return { ...p, status: "refunded", payout: p.stake, settledAt: iso(now) };
      }
      if (p.selectedOption === winning) {
        const payout = settledPayout(p.stake, winningPool, total);
        this.balance += payout;
        if (payout > 0) this.log("bet_win", payout, p.id, now);
        result.winners += 1;
        result.paidOut += payout;
        return { ...p, status: "won", payout, settledAt: iso(now) };
      }
      result.losers += 1;
      return { ...p, status: "lost", payout: 0, settledAt: iso(now) };
    });

    market.status = refund ? "void" : "settled";
    market.winningOption = winning === "VOID" ? null : winning;
    market.settledAt = now;
    this.moveBots();
    return result;
  };

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private start(force = false): void {
    if (typeof window === "undefined") return;
    if (!this.world || force) {
      const now = Date.now();
      this.restore();
      this.world = seedWorld(now, this.settle);
      this.bots = BOT_NAMES.map((username, i) => ({
        id: `bot-${i}`,
        username,
        balance: 600 + Math.floor(Math.random() * 4200),
        wins: 3 + Math.floor(Math.random() * 30),
        losses: 3 + Math.floor(Math.random() * 25),
        streak: Math.floor(Math.random() * 5),
        joinedAt: now - (i + 1) * 86_400_000,
      }));
      this.refundOrphans(now);
      this.emit();
    }
    if (!this.timer) {
      this.timer = setInterval(() => {
        if (this.paused || !this.world) return;
        tick(this.world, Date.now(), this.settle);
        this.emit();
      }, MOCK_TICK_MS);
    }
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private requireWorld(): World {
    if (!this.world) throw new Error("The match simulator is still loading");
    return this.world;
  }

  /** Pending predictions from a previous visit point at markets that no longer exist. */
  private refundOrphans(now: number): void {
    const ids = new Set(this.world?.markets.map((m) => m.id));
    this.predictions = this.predictions.map((p) => {
      if (p.status !== "pending" || ids.has(p.marketId)) return p;
      this.balance += p.stake;
      this.log("bet_refund", p.stake, p.id, now);
      return { ...p, status: "refunded", payout: p.stake, settledAt: iso(now) };
    });
  }

  private log(type: CoinTransactionType, amount: number, referenceId: string | null, now: number): void {
    this.updatedAt = now;
    this.transactions = [
      { id: randomId(), userId: MOCK_USER.id, type, amount, balanceAfter: this.balance, referenceId, createdAt: iso(now) },
      ...this.transactions,
    ].slice(0, 500);
  }

  private moveBots(): void {
    const bot = this.bots[Math.floor(Math.random() * this.bots.length)];
    if (!bot) return;
    if (Math.random() < 0.5) {
      bot.balance += 50 + Math.floor(Math.random() * 350);
      bot.wins += 1;
      bot.streak += 1;
    } else {
      bot.balance = Math.max(0, bot.balance - (50 + Math.floor(Math.random() * 200)));
      bot.losses += 1;
      bot.streak = 0;
    }
  }

  private restore(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.log("signup_bonus", STARTER_BALANCE, null, Date.now());
        return;
      }
      const saved = JSON.parse(raw) as PersistedState;
      if (saved.version !== 1) return;
      this.balance = saved.balance;
      this.lastDailyClaimAt = saved.lastDailyClaimAt;
      this.predictions = saved.predictions;
      this.transactions = saved.transactions;
    } catch {
      // Corrupt storage: start fresh.
    }
  }

  private persist(): void {
    try {
      const state: PersistedState = {
        version: 1,
        balance: this.balance,
        lastDailyClaimAt: this.lastDailyClaimAt,
        predictions: this.predictions.slice(0, 200),
        transactions: this.transactions.slice(0, 200),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage full or unavailable: keep in memory only.
    }
  }

  private buildWallet(): UserWallet {
    return {
      userId: MOCK_USER.id,
      balance: this.balance,
      lastDailyClaimAt: this.lastDailyClaimAt !== null ? iso(this.lastDailyClaimAt) : null,
      nextDailyClaimAt:
        this.lastDailyClaimAt !== null ? iso(this.lastDailyClaimAt + DAILY_CLAIM_COOLDOWN_MS) : null,
      updatedAt: iso(this.updatedAt || Date.now()),
    };
  }

  private buildLeaderboard(): LeaderboardEntry[] {
    const settled = this.predictions.filter((p) => p.status === "won" || p.status === "lost");
    const firstLoss = settled.findIndex((p) => p.status === "lost");
    const me = {
      id: MOCK_USER.id,
      username: MOCK_USER.username,
      balance: this.balance,
      wins: settled.filter((p) => p.status === "won").length,
      losses: settled.filter((p) => p.status === "lost").length,
      streak: firstLoss === -1 ? settled.length : firstLoss,
      total: this.predictions.length,
    };
    const rows = [
      ...this.bots.map((b) => ({ ...b, total: b.wins + b.losses })),
      me,
    ].sort((a, b) => b.balance - a.balance);

    return rows.map((r, i) => ({
      rank: i + 1,
      userId: r.id,
      username: r.username,
      avatarUrl: null,
      balance: r.balance,
      totalPredictions: r.total,
      wins: r.wins,
      losses: r.losses,
      winRate: r.wins + r.losses > 0 ? Math.round((r.wins * 1000) / (r.wins + r.losses)) / 10 : 0,
      currentStreak: r.streak,
    }));
  }

  private toMarket(m: MockMarketRow): PredictionMarket {
    return {
      id: m.id,
      matchId: m.matchId,
      question: m.question,
      type: m.type,
      status: m.status,
      options: buildOptions(m.labelA, m.labelB, m.poolA, m.poolB),
      poolA: m.poolA,
      poolB: m.poolB,
      totalPool: m.poolA + m.poolB,
      winningOption: m.winningOption,
      innings: m.innings,
      overNumber: m.overNumber,
      threshold: m.threshold,
      locksAt: iso(m.locksAt),
      settledAt: m.settledAt !== null ? iso(m.settledAt) : null,
      createdAt: iso(m.createdAt),
    };
  }

  private emit(): void {
    const world = this.world;
    if (!world) return;
    this.snapshot = {
      ready: true,
      paused: this.paused,
      matches: world.matches.map((m) => ({
        id: m.id,
        externalMatchId: m.externalMatchId,
        seriesName: m.seriesName,
        teamA: m.teamA,
        teamB: m.teamB,
        format: m.format,
        status: m.status,
        source: "simulated" as const,
        venue: null,
        score: toLiveScore(m),
        startsAt: iso(m.startsAt),
        updatedAt: iso(m.updatedAt),
      })),
      markets: world.markets.map((m) => this.toMarket(m)),
      wallet: this.buildWallet(),
      predictions: this.predictions,
      transactions: this.transactions,
      leaderboard: this.buildLeaderboard(),
    };
    this.persist();
    this.listeners.forEach((listener) => listener());
  }
}

export const mockStore = new MockGameStore();
