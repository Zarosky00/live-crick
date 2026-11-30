"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { USE_MOCK_DATA } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { mapMarket, mapMatch } from "@/lib/supabase/mappers";
import type { Match, PredictionMarket } from "@/types/cricket";
import type { Tables } from "@/types/database";
import { useMockSnapshot } from "./useMockSnapshot";

export interface LiveMatchesContextValue {
  matches: Match[];
  markets: PredictionMarket[];
  marketsByMatch: Map<string, PredictionMarket[]>;
  getMarket: (marketId: string) => PredictionMarket | undefined;
  getMatch: (matchId: string) => Match | undefined;
  loading: boolean;
  error: string | null;
}

interface FeedState {
  matches: Match[];
  markets: PredictionMarket[];
  loading: boolean;
  error: string | null;
}

const LiveMatchesContext = createContext<LiveMatchesContextValue | null>(null);
const SETTLED_OVER_TTL_MS = 10 * 60 * 1000;
const COMPLETED_MATCH_LIMIT = 6;

function useMockFeed(): FeedState {
  const snapshot = useMockSnapshot();
  return useMemo(
    () => ({ matches: snapshot.matches, markets: snapshot.markets, loading: !snapshot.ready, error: null }),
    [snapshot.matches, snapshot.markets, snapshot.ready],
  );
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((x) => x.id === item.id);
  if (index === -1) return [...list, item];
  const next = list.slice();
  next[index] = item;
  return next;
}

function trimMatches(matches: Match[]): Match[] {
  const completed = matches
    .filter((m) => m.status === "completed")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(COMPLETED_MATCH_LIMIT)
    .map((m) => m.id);
  if (completed.length === 0) return matches;
  const drop = new Set(completed);
  return matches.filter((m) => !drop.has(m.id));
}

function trimMarkets(markets: PredictionMarket[], matches: Match[]): PredictionMarket[] {
  const ids = new Set(matches.map((m) => m.id));
  const cutoff = Date.now() - SETTLED_OVER_TTL_MS;
  return markets.filter(
    (m) =>
      ids.has(m.matchId) &&
      (m.type === "match_winner" || m.settledAt === null || new Date(m.settledAt).getTime() > cutoff),
  );
}

function useSupabaseFeed(): FeedState {
  const [state, setState] = useState<FeedState>({ matches: [], markets: [], loading: true, error: null });

  const load = useCallback(async () => {
    const supabase = createClient();
    const [active, completed] = await Promise.all([
      supabase.from("matches").select("*").in("status", ["upcoming", "live"]).order("starts_at"),
      supabase
        .from("matches")
        .select("*")
        .eq("status", "completed")
        .order("updated_at", { ascending: false })
        .limit(COMPLETED_MATCH_LIMIT),
    ]);
    if (active.error || completed.error) {
      setState((s) => ({ ...s, loading: false, error: (active.error ?? completed.error)?.message ?? "Failed to load matches" }));
      return;
    }
    const matches = [...(active.data ?? []), ...(completed.data ?? [])].map(mapMatch);
    const ids = matches.map((m) => m.id);
    let markets: PredictionMarket[] = [];
    if (ids.length > 0) {
      const since = new Date(Date.now() - SETTLED_OVER_TTL_MS).toISOString();
      const { data, error } = await supabase
        .from("markets")
        .select("*")
        .in("match_id", ids)
        .or(`status.in.(open,locked),market_type.eq.match_winner,settled_at.gte.${since}`)
        .order("created_at");
      if (error) {
        setState((s) => ({ ...s, loading: false, error: error.message }));
        return;
      }
      markets = (data ?? []).map(mapMarket);
    }
    setState({ matches, markets, loading: false, error: null });
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const initial = setTimeout(() => void load(), 0);

    const channel = supabase
      .channel("live-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "matches" }, (payload) => {
        setState((s) => {
          if (payload.eventType === "DELETE") {
            const id = (payload.old as Partial<Tables<"matches">>).id;
            const matches = s.matches.filter((m) => m.id !== id);
            return { ...s, matches, markets: trimMarkets(s.markets, matches) };
          }
          const matches = trimMatches(upsert(s.matches, mapMatch(payload.new as Tables<"matches">)));
          return { ...s, matches, markets: trimMarkets(s.markets, matches) };
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "markets" }, (payload) => {
        setState((s) => {
          if (payload.eventType === "DELETE") {
            const id = (payload.old as Partial<Tables<"markets">>).id;
            return { ...s, markets: s.markets.filter((m) => m.id !== id) };
          }
          return { ...s, markets: trimMarkets(upsert(s.markets, mapMarket(payload.new as Tables<"markets">)), s.matches) };
        });
      })
      .subscribe((status) => {
        // Re-sync after (re)connecting so no events are missed.
        if (status === "SUBSCRIBED") void load();
      });

    const resync = setInterval(() => void load(), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(initial);
      clearInterval(resync);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [load]);

  return state;
}

const useFeed = USE_MOCK_DATA ? useMockFeed : useSupabaseFeed;

export function LiveMatchesProvider({ children }: { children: ReactNode }) {
  const feed = useFeed();

  const value = useMemo<LiveMatchesContextValue>(() => {
    const marketsByMatch = new Map<string, PredictionMarket[]>();
    const marketIndex = new Map<string, PredictionMarket>();
    for (const market of feed.markets) {
      marketIndex.set(market.id, market);
      const list = marketsByMatch.get(market.matchId);
      if (list) list.push(market);
      else marketsByMatch.set(market.matchId, [market]);
    }
    const matchIndex = new Map(feed.matches.map((m) => [m.id, m]));
    return {
      matches: feed.matches,
      markets: feed.markets,
      marketsByMatch,
      getMarket: (id) => marketIndex.get(id),
      getMatch: (id) => matchIndex.get(id),
      loading: feed.loading,
      error: feed.error,
    };
  }, [feed]);

  return <LiveMatchesContext value={value}>{children}</LiveMatchesContext>;
}

export function useLiveMatches(): LiveMatchesContextValue {
  const ctx = useContext(LiveMatchesContext);
  if (!ctx) throw new Error("useLiveMatches must be used within LiveMatchesProvider");
  return ctx;
}
