"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { USE_MOCK_DATA } from "@/lib/config";
import { mockStore } from "@/lib/mock/store";
import { createClient } from "@/lib/supabase/client";
import { mapPrediction, type PredictionWithMarket } from "@/lib/supabase/mappers";
import type { MarketOptionKey, PredictionSlip } from "@/types/cricket";
import { useAuth } from "./useAuth";
import { useMockSnapshot } from "./useMockSnapshot";
import { useWallet } from "./useWallet";

export interface PredictionsContextValue {
  predictions: PredictionSlip[];
  active: PredictionSlip[];
  history: PredictionSlip[];
  loading: boolean;
  placePrediction: (marketId: string, option: MarketOptionKey, stake: number) => Promise<void>;
  refresh: () => Promise<void>;
}

interface PredictionSource {
  predictions: PredictionSlip[];
  loading: boolean;
  placePrediction: (marketId: string, option: MarketOptionKey, stake: number) => Promise<void>;
  refresh: () => Promise<void>;
}

const PredictionsContext = createContext<PredictionsContextValue | null>(null);

const PREDICTION_SELECT =
  "*, market:markets(question, option_a_label, option_b_label, match_id, match:matches(team_a, team_b))";

function useMockPredictionSource(): PredictionSource {
  const snapshot = useMockSnapshot();
  const placePrediction = useCallback(async (marketId: string, option: MarketOptionKey, stake: number) => {
    mockStore.placePrediction(marketId, option, stake);
  }, []);
  const refresh = useCallback(async () => {}, []);
  return useMemo(
    () => ({ predictions: snapshot.predictions, loading: !snapshot.ready, placePrediction, refresh }),
    [snapshot.predictions, snapshot.ready, placePrediction, refresh],
  );
}

function useSupabasePredictionSource(): PredictionSource {
  const { user } = useAuth();
  const { refresh: refreshWallet } = useWallet();
  const userId = user?.id ?? null;
  const [state, setState] = useState<{ userId: string | null; predictions: PredictionSlip[]; loaded: boolean }>({
    userId: null,
    predictions: [],
    loaded: false,
  });

  const fetchPredictions = useCallback(async (id: string) => {
    const { data, error } = await createClient()
      .from("predictions")
      .select(PREDICTION_SELECT)
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(200)
      .overrideTypes<PredictionWithMarket[], { merge: false }>();
    if (error) throw error;
    setState({ userId: id, predictions: (data ?? []).map(mapPrediction), loaded: true });
  }, []);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const load = () =>
      fetchPredictions(userId).catch(() => setState((s) => ({ userId, predictions: s.userId === userId ? s.predictions : [], loaded: true })));

    const channel = supabase
      .channel(`predictions:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "predictions", filter: `user_id=eq.${userId}` },
        () => void load(),
      )
      .subscribe((status) => {
        // Initial load, and a re-sync after any reconnect.
        if (status === "SUBSCRIBED") void load();
      });
    const initial = setTimeout(() => void load(), 0);

    return () => {
      clearTimeout(initial);
      supabase.removeChannel(channel);
    };
  }, [userId, fetchPredictions]);

  const refresh = useCallback(async () => {
    if (userId) await fetchPredictions(userId);
  }, [userId, fetchPredictions]);

  const placePrediction = useCallback(
    async (marketId: string, option: MarketOptionKey, stake: number) => {
      if (!userId) throw new Error("Sign in to place a prediction");
      const { error } = await createClient().rpc("place_prediction", {
        p_market_id: marketId,
        p_option: option,
        p_stake: stake,
      });
      if (error) throw error;
      await Promise.all([fetchPredictions(userId), refreshWallet()]);
    },
    [userId, fetchPredictions, refreshWallet],
  );

  const current = state.userId === userId ? state : { predictions: [], loaded: false };
  return useMemo(
    () => ({
      predictions: userId ? current.predictions : [],
      loading: Boolean(userId) && !current.loaded,
      placePrediction,
      refresh,
    }),
    [userId, current.predictions, current.loaded, placePrediction, refresh],
  );
}

const usePredictionSource = USE_MOCK_DATA ? useMockPredictionSource : useSupabasePredictionSource;

export function PredictionsProvider({ children }: { children: ReactNode }) {
  const source = usePredictionSource();
  const value = useMemo<PredictionsContextValue>(
    () => ({
      ...source,
      active: source.predictions.filter((p) => p.status === "pending"),
      history: source.predictions.filter((p) => p.status !== "pending"),
    }),
    [source],
  );
  return <PredictionsContext value={value}>{children}</PredictionsContext>;
}

export function usePredictions(): PredictionsContextValue {
  const ctx = useContext(PredictionsContext);
  if (!ctx) throw new Error("usePredictions must be used within PredictionsProvider");
  return ctx;
}
