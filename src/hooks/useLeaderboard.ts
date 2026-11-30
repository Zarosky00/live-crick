"use client";

import { useCallback, useEffect, useState } from "react";
import { USE_MOCK_DATA } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { mapLeaderboard } from "@/lib/supabase/mappers";
import type { LeaderboardEntry } from "@/types/cricket";
import { useMockSnapshot } from "./useMockSnapshot";

export interface LeaderboardState {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
}

function useMockLeaderboard(): LeaderboardState {
  const snapshot = useMockSnapshot();
  return { entries: snapshot.leaderboard, loading: !snapshot.ready, error: null };
}

function useSupabaseLeaderboard(): LeaderboardState {
  const [state, setState] = useState<LeaderboardState>({ entries: [], loading: true, error: null });

  const load = useCallback(async () => {
    const { data, error } = await createClient()
      .from("public_leaderboard")
      .select("*")
      .order("rank", { ascending: true })
      .limit(50);
    if (error) {
      setState((s) => ({ ...s, loading: false, error: error.message }));
      return;
    }
    setState({
      entries: (data ?? []).flatMap((row) => {
        const entry = mapLeaderboard(row);
        return entry ? [entry] : [];
      }),
      loading: false,
      error: null,
    });
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const id = setInterval(() => void load(), 30_000);
    return () => {
      clearTimeout(initial);
      clearInterval(id);
    };
  }, [load]);

  return state;
}

/** Top players ranked by Game Coins balance, with win rate and current streak. */
export const useLeaderboard: () => LeaderboardState = USE_MOCK_DATA ? useMockLeaderboard : useSupabaseLeaderboard;
