/**
 * Client-side live cricket simulator. Mirrors the pg_cron engine in
 * supabase/migrations/002_live_simulator.sql so mock mode behaves like the
 * hosted backend: one ball per tick, over-by-over markets that open, lock and
 * settle, house liquidity in every pool, and a rotating slate of matches.
 */
import { randomId } from "@/lib/utils";
import type {
  BallOutcome,
  LiveScore,
  MarketOptionKey,
  MarketStatus,
  MarketType,
  MatchFormat,
  MatchStatus,
  TeamSide,
} from "@/types/cricket";
import { ROSTERS, TEAM_NAMES } from "./rosters";

export const MOCK_TICK_MS = 3000;

export interface SimState {
  firstBatting: TeamSide;
  innings: 1 | 2;
  runs: [number, number];
  wkts: [number, number];
  balls: [number, number];
  striker: number;
  nonStriker: number;
  nextBatter: number;
  bowler: number;
  batRuns: number[];
  batBalls: number[];
  bowlBalls: number[];
  bowlRuns: number[];
  bowlWkts: number[];
  overRuns: number;
  overWkts: number;
  overBoundaries: number;
  recent: BallOutcome[];
  breakUntil: number | null;
  result: string | null;
  winner: TeamSide | "TIE" | null;
}

export interface MockMatchRow {
  id: string;
  externalMatchId: string;
  seriesName: string;
  teamA: string;
  teamB: string;
  format: MatchFormat;
  status: MatchStatus;
  startsAt: number;
  updatedAt: number;
  sim: SimState | null;
}

export interface MockMarketRow {
  id: string;
  matchId: string;
  question: string;
  type: MarketType;
  labelA: string;
  labelB: string;
  poolA: number;
  poolB: number;
  status: MarketStatus;
  winningOption: MarketOptionKey | null;
  innings: 1 | 2 | null;
  overNumber: number | null;
  threshold: number | null;
  locksAt: number;
  settledAt: number | null;
  createdAt: number;
}

export interface World {
  matches: MockMatchRow[];
  markets: MockMarketRow[];
}

export type WinningChoice = MarketOptionKey | "VOID";
/** Settles one market: updates its status and pays out any player stakes. */
export type Settler = (market: MockMarketRow, winning: WinningChoice, now: number) => void;

const maxBalls = (format: MatchFormat) => (format === "T20" ? 120 : 300);
const other = (side: TeamSide): TeamSide => (side === "A" ? "B" : "A");
const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

function rollBall(format: MatchFormat): BallOutcome {
  const r = Math.random() * 100;
  if (format === "T20") {
    if (r < 30) return "0";
    if (r < 63) return "1";
    if (r < 73) return "2";
    if (r < 74) return "3";
    if (r < 86) return "4";
    if (r < 92) return "6";
    if (r < 97) return "W";
    return "Wd";
  }
  if (r < 42) return "0";
  if (r < 74) return "1";
  if (r < 82) return "2";
  if (r < 83) return "3";
  if (r < 92) return "4";
  if (r < 94) return "6";
  if (r < 97) return "W";
  return "Wd";
}

function seedPool(shareA: number): [number, number] {
  const total = 600 + Math.floor(Math.random() * 2400);
  return [Math.max(50, Math.round(total * shareA)), Math.max(50, Math.round(total * (1 - shareA)))];
}

function newSim(): SimState {
  return {
    firstBatting: Math.random() < 0.5 ? "A" : "B",
    innings: 1,
    runs: [0, 0],
    wkts: [0, 0],
    balls: [0, 0],
    striker: 0,
    nonStriker: 1,
    nextBatter: 2,
    bowler: 0,
    batRuns: Array(11).fill(0),
    batBalls: Array(11).fill(0),
    bowlBalls: Array(5).fill(0),
    bowlRuns: Array(5).fill(0),
    bowlWkts: Array(5).fill(0),
    overRuns: 0,
    overWkts: 0,
    overBoundaries: 0,
    recent: [],
    breakUntil: null,
    result: null,
    winner: null,
  };
}

export function createOverMarkets(
  world: World,
  match: MockMatchRow,
  innings: 1 | 2,
  over: number,
  runRate: number | null,
  locksAt: number,
  now: number,
): void {
  if (world.markets.some((m) => m.matchId === match.id && m.innings === innings && m.overNumber === over)) return;
  const t20 = match.format === "T20";
  const base = Math.round(runRate ?? (t20 ? 8 : 5.5)) + Math.floor(Math.random() * 3) - 1;
  const threshold = Math.max(t20 ? 6 : 4, Math.min(14, base));

  const common = { matchId: match.id, labelA: "Yes", labelB: "No", status: "open" as const, winningOption: null, innings, overNumber: over, locksAt, settledAt: null, createdAt: now };
  const [ra, rb] = seedPool(0.42 + Math.random() * 0.16);
  const [wa, wb] = seedPool((t20 ? 0.28 : 0.2) + Math.random() * 0.12);
  const [ba, bb] = seedPool((t20 ? 0.58 : 0.42) + Math.random() * 0.14);
  world.markets.push(
    { ...common, id: randomId(), type: "over_runs", question: `Over ${over}: ${threshold} or more runs?`, poolA: ra, poolB: rb, threshold },
    { ...common, id: randomId(), type: "over_wicket", question: `Wicket in over ${over}?`, poolA: wa, poolB: wb, threshold: null },
    { ...common, id: randomId(), type: "over_boundary", question: `Boundary in over ${over}?`, poolA: ba, poolB: bb, threshold: null },
  );
}

export function createMatch(
  world: World,
  teamA: string,
  teamB: string,
  format: MatchFormat,
  seriesName: string,
  startsAt: number,
  now: number,
): MockMatchRow {
  const match: MockMatchRow = {
    id: randomId(),
    externalMatchId: `mock-${Math.random().toString(36).slice(2, 10)}`,
    seriesName,
    teamA,
    teamB,
    format,
    status: "upcoming",
    startsAt,
    updatedAt: now,
    sim: null,
  };
  world.matches.push(match);
  const [a, b] = seedPool(0.35 + Math.random() * 0.3);
  world.markets.push({
    id: randomId(),
    matchId: match.id,
    question: "Who will win the match?",
    type: "match_winner",
    labelA: teamA,
    labelB: teamB,
    poolA: a * 3,
    poolB: b * 3,
    status: "open",
    winningOption: null,
    innings: null,
    overNumber: null,
    threshold: null,
    locksAt: startsAt + 12 * 60 * 60 * 1000,
    settledAt: null,
    createdAt: now,
  });
  createOverMarkets(world, match, 1, 1, null, startsAt, now);
  createOverMarkets(world, match, 1, 2, null, startsAt + MOCK_TICK_MS * 7, now);
  return match;
}

function lockOver(world: World, matchId: string, innings: 1 | 2, over: number): void {
  for (const m of world.markets) {
    if (m.matchId === matchId && m.innings === innings && m.overNumber === over && m.status === "open") {
      m.status = "locked";
    }
  }
}

function openOverMarkets(world: World, matchId: string, innings: 1 | 2 | null): MockMarketRow[] {
  return world.markets.filter(
    (m) =>
      m.matchId === matchId &&
      m.type !== "match_winner" &&
      (m.status === "open" || m.status === "locked") &&
      (innings === null || m.innings === innings),
  );
}

export function startMatch(world: World, match: MockMatchRow, now: number): void {
  if (match.status !== "upcoming") return;
  match.status = "live";
  match.sim = newSim();
  match.updatedAt = now;
  lockOver(world, match.id, 1, 1);
}

export function playBall(world: World, match: MockMatchRow, now: number, settle: Settler): void {
  const st = match.sim;
  if (match.status !== "live" || !st) return;
  if (st.breakUntil !== null) {
    if (st.breakUntil > now) return;
    st.breakUntil = null;
    lockOver(world, match.id, st.innings, 1);
  }

  const limit = maxBalls(match.format);
  const idx = st.innings - 1;
  const outcome = rollBall(match.format);
  const legal = outcome !== "Wd";
  const wicket = outcome === "W";
  const runs = outcome === "Wd" ? 1 : wicket ? 0 : Number(outcome);

  st.bowlRuns[st.bowler] += runs;
  if (legal) {
    st.bowlBalls[st.bowler] += 1;
    st.batBalls[st.striker] += 1;
    st.batRuns[st.striker] += runs;
  }
  if (wicket) st.bowlWkts[st.bowler] += 1;

  st.runs[idx] += runs;
  if (wicket) st.wkts[idx] += 1;
  if (legal) st.balls[idx] += 1;

  st.overRuns += runs;
  if (wicket) st.overWkts += 1;
  if (outcome === "4" || outcome === "6") st.overBoundaries += 1;
  st.recent = [...st.recent, outcome].slice(-6);

  if (wicket) {
    st.striker = st.nextBatter;
    st.nextBatter += 1;
  } else if (legal && (runs === 1 || runs === 3)) {
    [st.striker, st.nonStriker] = [st.nonStriker, st.striker];
  }

  const curRuns = st.runs[idx];
  const curBalls = st.balls[idx];
  const overDone = legal && curBalls % 6 === 0;
  const inningsDone =
    st.wkts[idx] >= 10 || curBalls >= limit || (st.innings === 2 && curRuns > st.runs[0]);

  if (overDone) {
    const completed = curBalls / 6;
    for (const m of world.markets) {
      if (m.matchId !== match.id || m.innings !== st.innings || m.overNumber !== completed) continue;
      if (m.status !== "open" && m.status !== "locked") continue;
      const win: MarketOptionKey =
        m.type === "over_runs"
          ? st.overRuns >= (m.threshold ?? 0) ? "A" : "B"
          : m.type === "over_wicket"
            ? st.overWkts > 0 ? "A" : "B"
            : st.overBoundaries > 0 ? "A" : "B";
      settle(m, win, now);
    }
    st.overRuns = 0;
    st.overWkts = 0;
    st.overBoundaries = 0;
    [st.striker, st.nonStriker] = [st.nonStriker, st.striker];
    st.bowler = (st.bowler + 1) % 5;

    if (!inningsDone) {
      lockOver(world, match.id, st.innings, completed + 1);
      if (completed + 2 <= limit / 6) {
        createOverMarkets(world, match, st.innings, completed + 2, (curRuns * 6) / Math.max(curBalls, 1), now + MOCK_TICK_MS * 7, now);
      }
    }
  }

  if (st.innings === 2 && curBalls >= limit - 30) {
    for (const m of world.markets) {
      if (m.matchId === match.id && m.type === "match_winner" && m.status === "open") m.status = "locked";
    }
  }

  if (inningsDone) {
    for (const m of openOverMarkets(world, match.id, st.innings)) settle(m, "VOID", now);

    if (st.innings === 1) {
      st.innings = 2;
      st.striker = 0;
      st.nonStriker = 1;
      st.nextBatter = 2;
      st.bowler = 0;
      st.batRuns = Array(11).fill(0);
      st.batBalls = Array(11).fill(0);
      st.bowlBalls = Array(5).fill(0);
      st.bowlRuns = Array(5).fill(0);
      st.bowlWkts = Array(5).fill(0);
      st.overRuns = 0;
      st.overWkts = 0;
      st.overBoundaries = 0;
      st.recent = [];
      st.breakUntil = now + MOCK_TICK_MS * 6;
      const reqRate = ((st.runs[0] + 1) * 6) / limit;
      createOverMarkets(world, match, 2, 1, reqRate, st.breakUntil, now);
      createOverMarkets(world, match, 2, 2, reqRate, st.breakUntil + MOCK_TICK_MS * 7, now);
    } else {
      const chasing = other(st.firstBatting);
      const winner: TeamSide | "TIE" =
        st.runs[1] > st.runs[0] ? chasing : st.runs[1] < st.runs[0] ? st.firstBatting : "TIE";
      st.winner = winner;
      if (winner === "TIE") {
        st.result = "Match tied";
      } else {
        const name = winner === "A" ? match.teamA : match.teamB;
        st.result =
          winner === st.firstBatting
            ? `${name} won by ${st.runs[0] - st.runs[1]} runs`
            : `${name} won by ${10 - st.wkts[1]} wickets`;
      }
      match.status = "completed";
      const winnerMarket = world.markets.find(
        (m) => m.matchId === match.id && m.type === "match_winner" && (m.status === "open" || m.status === "locked"),
      );
      if (winnerMarket) settle(winnerMarket, winner === "TIE" ? "VOID" : winner, now);
      for (const m of openOverMarkets(world, match.id, null)) settle(m, "VOID", now);
    }
  }

  match.updatedAt = now;
}

const T20_SERIES = ["Global T20 Showdown", "Champions T20 Cup", "Summer T20I Series", "Twilight T20 Trophy"];
const ODI_SERIES = ["World ODI League", "Tri-Nations ODI Cup", "Bilateral ODI Series"];

function spawnMatches(world: World, now: number): void {
  const active = () => world.matches.filter((m) => m.status === "upcoming" || m.status === "live");
  // Keep up to four fixtures on the board and always at least one upcoming.
  while (active().length < 4 || !active().some((m) => m.status === "upcoming")) {
    const busy = new Set(active().flatMap((m) => [m.teamA, m.teamB]));
    const free = TEAM_NAMES.filter((t) => !busy.has(t));
    if (free.length < 2) return;
    const a = pick(free);
    const b = pick(free.filter((t) => t !== a));
    const format: MatchFormat = Math.random() < 0.7 ? "T20" : "ODI";
    const lastStart = Math.max(now, ...world.matches.filter((m) => m.status === "upcoming").map((m) => m.startsAt));
    const startsAt = lastStart + (2 + Math.floor(Math.random() * 3)) * 60 * 1000;
    createMatch(world, a, b, format, pick(format === "T20" ? T20_SERIES : ODI_SERIES), startsAt, now);
  }
}

function addLiquidity(world: World): void {
  for (const m of world.markets) {
    if (m.status !== "open" || Math.random() >= 0.35) continue;
    const total = m.poolA + m.poolB;
    const pickA = total > 0 ? Math.random() < m.poolA / total : Math.random() < 0.5;
    const amount = 10 + Math.floor(Math.random() * 240);
    if (pickA) m.poolA += amount;
    else m.poolB += amount;
  }
}

function prune(world: World, now: number): void {
  const completed = world.matches
    .filter((m) => m.status === "completed")
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const dropped = new Set(completed.slice(6).map((m) => m.id));
  if (dropped.size) world.matches = world.matches.filter((m) => !dropped.has(m.id));
  world.markets = world.markets.filter(
    (m) =>
      !dropped.has(m.matchId) &&
      !(m.type !== "match_winner" && m.settledAt !== null && now - m.settledAt > 10 * 60 * 1000),
  );
}

export function tick(world: World, now: number, settle: Settler): void {
  for (const match of world.matches) {
    if (match.status === "upcoming" && match.startsAt <= now) startMatch(world, match, now);
  }
  for (const m of world.markets) {
    if (m.status === "open" && m.locksAt <= now) m.status = "locked";
  }
  for (const match of world.matches) {
    if (match.status === "live") playBall(world, match, now, settle);
  }
  addLiquidity(world);
  spawnMatches(world, now);
  prune(world, now);
}

/** Plays balls instantly until the given innings reaches `balls` legal deliveries. */
export function fastForward(world: World, match: MockMatchRow, innings: 1 | 2, balls: number, now: number, settle: Settler): void {
  startMatch(world, match, now);
  for (let guard = 0; guard < 2000; guard += 1) {
    const st = match.sim;
    if (!st || st.result !== null) return;
    if (st.innings > innings || (st.innings === innings && st.balls[innings - 1] >= balls)) return;
    if (st.breakUntil !== null) st.breakUntil = now - 1;
    playBall(world, match, now, settle);
  }
}

/** Initial slate: AUS vs ENG T20 (live), NZ vs SA ODI (live chase), WI vs SL (settled), IND vs PAK (upcoming). */
export function seedWorld(now: number, settle: Settler): World {
  const world: World = { matches: [], markets: [] };
  const minute = 60 * 1000;

  const done = createMatch(world, "West Indies", "Sri Lanka", "T20", "Caribbean T20 Cup", now - 180 * minute, now);
  fastForward(world, done, 2, 999, now, settle);

  const ausEng = createMatch(world, "Australia", "England", "T20", "Ashes T20I Series", now - 20 * minute, now);
  fastForward(world, ausEng, 1, 86, now, settle);

  const nzSa = createMatch(world, "New Zealand", "South Africa", "ODI", "Southern Cross ODI Series", now - 90 * minute, now);
  fastForward(world, nzSa, 2, 64, now, settle);

  createMatch(world, "India", "Pakistan", "T20", "Champions T20 Cup", now + 2 * minute, now);

  // Drop the backlog of settled over markets created while fast-forwarding.
  world.markets = world.markets.filter((m) => m.type === "match_winner" || m.status === "open" || m.status === "locked");
  return world;
}

/** Converts simulator state into the public LiveScore shape. */
export function toLiveScore(match: MockMatchRow): LiveScore | null {
  const st = match.sim;
  if (!st) return null;
  const batting = st.innings === 1 ? st.firstBatting : other(st.firstBatting);
  const bowling = other(batting);
  const batRoster = ROSTERS[batting === "A" ? match.teamA : match.teamB]?.batters ?? [];
  const bowlRoster = ROSTERS[bowling === "A" ? match.teamA : match.teamB]?.bowlers ?? [];
  const idx = st.innings - 1;
  const limit = maxBalls(match.format);

  return {
    currentInnings: st.innings,
    battingTeam: batting,
    innings: [
      { team: st.firstBatting, runs: st.runs[0], wickets: st.wkts[0], balls: st.balls[0] },
      ...(st.innings === 2 ? [{ team: batting, runs: st.runs[1], wickets: st.wkts[1], balls: st.balls[1] }] : []),
    ],
    target: st.innings === 2 ? st.runs[0] + 1 : null,
    maxOvers: limit / 6,
    striker: { name: batRoster[st.striker] ?? null, runs: st.batRuns[st.striker] ?? 0, balls: st.batBalls[st.striker] ?? 0 },
    nonStriker: { name: batRoster[st.nonStriker] ?? null, runs: st.batRuns[st.nonStriker] ?? 0, balls: st.batBalls[st.nonStriker] ?? 0 },
    bowler: { name: bowlRoster[st.bowler] ?? null, balls: st.bowlBalls[st.bowler], runs: st.bowlRuns[st.bowler], wickets: st.bowlWkts[st.bowler] },
    recentBalls: st.recent,
    thisOver: {
      number: Math.min(Math.floor(st.balls[idx] / 6) + 1, limit / 6),
      runs: st.overRuns,
      wickets: st.overWkts,
      boundaries: st.overBoundaries,
    },
    breakUntil: st.breakUntil !== null ? new Date(st.breakUntil).toISOString() : null,
    result: st.result,
    winner: st.winner,
    statusText: null,
    shortA: null,
    shortB: null,
  };
}
