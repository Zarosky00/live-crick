"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { USE_MOCK_DATA } from "@/lib/config";
import { mockStore } from "@/lib/mock/store";
import { createClient } from "@/lib/supabase/client";
import { mapWallet } from "@/lib/supabase/mappers";
import type { UserWallet } from "@/types/cricket";
import type { Tables } from "@/types/database";
import { useAuth } from "./useAuth";
import { useMockSnapshot } from "./useMockSnapshot";

export interface WalletContextValue {
  wallet: UserWallet | null;
  loading: boolean;
  claimDaily: () => Promise<UserWallet>;
  refresh: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

function useMockWalletSource(): WalletContextValue {
  const snapshot = useMockSnapshot();
  const claimDaily = useCallback(async () => mockStore.claimDaily(), []);
  const refresh = useCallback(async () => {}, []);
  return useMemo(
    () => ({ wallet: snapshot.wallet, loading: !snapshot.ready, claimDaily, refresh }),
    [snapshot.wallet, snapshot.ready, claimDaily, refresh],
  );
}

function useSupabaseWalletSource(): WalletContextValue {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<{ userId: string | null; wallet: UserWallet | null; loaded: boolean }>({
    userId: null,
    wallet: null,
    loaded: false,
  });

  const fetchWallet = useCallback(async (id: string): Promise<UserWallet | null> => {
    const { data, error } = await createClient().from("wallets").select("*").eq("user_id", id).maybeSingle();
    if (error) throw error;
    const wallet = data ? mapWallet(data) : null;
    setState({ userId: id, wallet, loaded: true });
    return wallet;
  }, []);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const load = () => fetchWallet(userId).catch(() => setState({ userId, wallet: null, loaded: true }));

    const channel = supabase
      .channel(`wallet:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallets", filter: `user_id=eq.${userId}` },
        (payload) => {
          const row = payload.new as Tables<"wallets"> | undefined;
          if (row && "balance" in row) setState({ userId, wallet: mapWallet(row), loaded: true });
        },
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
  }, [userId, fetchWallet]);

  const refresh = useCallback(async () => {
    if (userId) await fetchWallet(userId);
  }, [userId, fetchWallet]);

  const claimDaily = useCallback(async () => {
    if (!userId) throw new Error("Sign in to claim daily Game Coins");
    const { error } = await createClient().rpc("claim_daily_coins");
    if (error) throw error;
    const wallet = await fetchWallet(userId);
    if (!wallet) throw new Error("Wallet not found");
    return wallet;
  }, [userId, fetchWallet]);

  const current = state.userId === userId ? state : { wallet: null, loaded: false };
  return useMemo(
    () => ({
      wallet: userId ? current.wallet : null,
      loading: Boolean(userId) && !current.loaded,
      claimDaily,
      refresh,
    }),
    [userId, current.wallet, current.loaded, claimDaily, refresh],
  );
}

const useWalletSource = USE_MOCK_DATA ? useMockWalletSource : useSupabaseWalletSource;

export function WalletProvider({ children }: { children: ReactNode }) {
  const value = useWalletSource();
  return <WalletContext value={value}>{children}</WalletContext>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}
