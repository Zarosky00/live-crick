"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createAccount,
  deleteAccount,
  resetPassword,
  setAccountDisabled,
  setAccountRole,
  type ActionResult,
} from "@/app/admin/actions";
import { createClient } from "@/lib/supabase/client";
import {
  mapAdminDashboard,
  mapAdminPlayer,
  mapAdminPrediction,
  mapAdminSettings,
  mapAdminTransaction,
} from "@/lib/supabase/mappers";
import type {
  AdminDashboard,
  AdminPlayer,
  AdminPredictionRow,
  AdminSettings,
  AdminTransactionRow,
  MarketOptionKey,
  UserRole,
} from "@/types/cricket";
import { useAuth } from "./useAuth";

export interface AdminData {
  dashboard: AdminDashboard | null;
  players: AdminPlayer[];
  predictions: AdminPredictionRow[];
  transactions: AdminTransactionRow[];
  settings: AdminSettings | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  actions: {
    createAccount: (input: { username: string; password: string; startingBalance: number; role: UserRole }) => Promise<string>;
    resetPassword: (userId: string, password: string) => Promise<void>;
    setDisabled: (userId: string, disabled: boolean) => Promise<void>;
    setRole: (userId: string, role: UserRole) => Promise<void>;
    deleteAccount: (userId: string) => Promise<void>;
    adjustBalance: (userId: string, amount: number, note: string) => Promise<number>;
    setPlayerEffects: (userId: string, effects: { lagMs: number; blockRewards: boolean; holdWinnings: boolean }) => Promise<void>;
    releaseWinnings: (userId: string) => Promise<number>;
    dailyRewards: (action: "hold" | "resume" | "give_all" | "remove_all" | "give_one", options?: { userId?: string; amount?: number }) => Promise<void>;
    settleMarket: (marketId: string, winning: MarketOptionKey | "VOID") => Promise<void>;
    setMarketStatus: (marketId: string, status: "open" | "locked") => Promise<void>;
    voidMatch: (matchId: string) => Promise<number>;
    createMarket: (input: {
      matchId: string;
      question: string;
      optionA: string;
      optionB: string;
      locksAt: string;
      houseLiquidity: number;
    }) => Promise<void>;
    updateSettings: (input: { simEnabled: boolean; realDataEnabled: boolean; syncIntervalMinutes: number }) => Promise<void>;
    setApiKey: (key: string) => Promise<void>;
    syncNow: () => Promise<void>;
  };
}

function unwrap<T>(result: ActionResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

function rpcError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

/** Admin console data + controls. Reads go through admin-only RPCs/RLS; account changes go through server actions. */
export function useAdmin(): AdminData {
  const { isAdmin } = useAuth();
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [predictions, setPredictions] = useState<AdminPredictionRow[]>([]);
  const [transactions, setTransactions] = useState<AdminTransactionRow[]>([]);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const supabase = createClient();
    const [d, p, pr, tx, s] = await Promise.all([
      supabase.rpc("admin_dashboard"),
      supabase.rpc("admin_list_players"),
      supabase.rpc("admin_recent_predictions", { p_limit: 100 }),
      supabase.rpc("admin_recent_transactions", { p_limit: 100 }),
      supabase.rpc("admin_get_settings"),
    ]);
    const firstError = d.error ?? p.error ?? pr.error ?? tx.error ?? s.error;
    if (firstError) {
      setError(firstError.message);
    } else {
      setError(null);
      setDashboard(mapAdminDashboard(d.data));
      setPlayers((p.data ?? []).map(mapAdminPlayer));
      setPredictions((pr.data ?? []).map(mapAdminPrediction));
      setTransactions((tx.data ?? []).map(mapAdminTransaction));
      setSettings(mapAdminSettings(s.data));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    const supabase = createClient();
    const schedule = () => {
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => void refresh(), 1200);
    };
    const channel = supabase
      .channel("admin-console")
      .on("postgres_changes", { event: "*", schema: "public", table: "predictions" }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "coin_transactions" }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "wallets" }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "player_effects" }, schedule)
      .subscribe();
    const initial = setTimeout(() => void refresh(), 0);
    const poll = setInterval(() => void refresh(), 20_000);
    return () => {
      clearTimeout(initial);
      clearInterval(poll);
      if (debounce.current) clearTimeout(debounce.current);
      supabase.removeChannel(channel);
    };
  }, [isAdmin, refresh]);

  const actions = useMemo<AdminData["actions"]>(
    () => ({
      createAccount: async (input) => {
        const data = unwrap(await createAccount(input));
        await refresh();
        return data.username;
      },
      resetPassword: async (userId, password) => {
        unwrap(await resetPassword({ userId, password }));
      },
      setDisabled: async (userId, disabled) => {
        unwrap(await setAccountDisabled({ userId, disabled }));
        await refresh();
      },
      setRole: async (userId, role) => {
        unwrap(await setAccountRole({ userId, role }));
        await refresh();
      },
      deleteAccount: async (userId) => {
        unwrap(await deleteAccount({ userId }));
        await refresh();
      },
      adjustBalance: async (userId, amount, note) => {
        const { data, error } = await createClient().rpc("admin_adjust_balance", {
          p_user_id: userId,
          p_amount: amount,
          p_note: note,
        });
        rpcError(error);
        await refresh();
        const balance = (data as { balance?: number } | null)?.balance;
        return typeof balance === "number" ? balance : 0;
      },
      setPlayerEffects: async (userId, effects) => {
        const { error } = await createClient().rpc("admin_set_player_effects", {
          p_user_id: userId,
          p_lag_ms: effects.lagMs,
          p_block_rewards: effects.blockRewards,
          p_hold_winnings: effects.holdWinnings,
        });
        rpcError(error);
        await refresh();
      },
      releaseWinnings: async (userId) => {
        const { data, error } = await createClient().rpc("admin_release_winnings", { p_user_id: userId });
        rpcError(error);
        await refresh();
        const released = (data as { released?: number } | null)?.released;
        return typeof released === "number" ? released : 0;
      },
      dailyRewards: async (action, options) => {
        const { error } = await createClient().rpc("admin_daily_rewards", {
          p_action: action,
          p_user_id: options?.userId ?? undefined,
          p_amount: options?.amount ?? undefined,
        });
        rpcError(error);
        await refresh();
      },
      settleMarket: async (marketId, winning) => {
        const { error } = await createClient().rpc("admin_settle_market", {
          p_market_id: marketId,
          p_winning_option: winning,
        });
        rpcError(error);
        await refresh();
      },
      setMarketStatus: async (marketId, status) => {
        const { error } = await createClient().rpc("admin_set_market_status", { p_market_id: marketId, p_status: status });
        rpcError(error);
      },
      voidMatch: async (matchId) => {
        const { data, error } = await createClient().rpc("admin_void_match", { p_match_id: matchId });
        rpcError(error);
        await refresh();
        return data ?? 0;
      },
      createMarket: async (input) => {
        const { error } = await createClient().rpc("admin_create_market", {
          p_match_id: input.matchId,
          p_question: input.question,
          p_option_a: input.optionA,
          p_option_b: input.optionB,
          p_locks_at: input.locksAt,
          p_house_liquidity: input.houseLiquidity,
        });
        rpcError(error);
      },
      updateSettings: async (input) => {
        const { data, error } = await createClient().rpc("admin_update_settings", {
          p_sim_enabled: input.simEnabled,
          p_real_data_enabled: input.realDataEnabled,
          p_sync_interval_minutes: input.syncIntervalMinutes,
        });
        rpcError(error);
        setSettings(mapAdminSettings(data));
      },
      setApiKey: async (key) => {
        const { error } = await createClient().rpc("admin_set_cricket_api_key", { p_key: key });
        rpcError(error);
        await refresh();
      },
      syncNow: async () => {
        const { error } = await createClient().rpc("admin_trigger_sync");
        rpcError(error);
        await refresh();
      },
    }),
    [refresh],
  );

  return { dashboard, players, predictions, transactions, settings, loading: isAdmin && loading, error, refresh, actions };
}
