"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { USE_MOCK_DATA } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import type { AccountEffects } from "@/types/cricket";
import type { Tables } from "@/types/database";
import { useAuth } from "./useAuth";

const EMPTY: AccountEffects = { lagMs: 0, blockRewards: false, holdWinnings: false };

const AccountEffectsContext = createContext<AccountEffects>(EMPTY);

/** Request latency is capped so an account is never fully bricked. */
const MAX_APPLIED_LAG_MS = 8000;

/**
 * Applies the signed-in account's throttle effect to its own browser by adding
 * a delay in front of every network request. Admin-controlled and fully
 * reversible: clearing the effect restores the original fetch.
 */
function useThrottle(lagMs: number) {
  const originalRef = useRef<typeof window.fetch | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const delay = Math.min(Math.max(lagMs, 0), MAX_APPLIED_LAG_MS);
    if (delay <= 0) return;

    if (!originalRef.current) originalRef.current = window.fetch.bind(window);
    const original = originalRef.current;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    window.fetch = (async (...args: Parameters<typeof window.fetch>) => {
      await wait(delay);
      return original(...args);
    }) as typeof window.fetch;

    return () => {
      if (originalRef.current) window.fetch = originalRef.current;
    };
  }, [lagMs]);
}

function useSupabaseEffects(): AccountEffects {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [loaded, setLoaded] = useState<AccountEffects>(EMPTY);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    let cancelled = false;

    const apply = (row: Pick<Tables<"player_effects">, "lag_ms" | "block_rewards" | "hold_winnings"> | null) => {
      if (cancelled) return;
      setLoaded(
        row
          ? { lagMs: row.lag_ms, blockRewards: row.block_rewards, holdWinnings: row.hold_winnings }
          : EMPTY,
      );
    };

    const load = () =>
      supabase
        .from("player_effects")
        .select("lag_ms, block_rewards, hold_winnings")
        .eq("user_id", userId)
        .maybeSingle()
        .then(({ data }) => apply(data ?? null));

    const channel = supabase
      .channel(`effects:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "player_effects", filter: `user_id=eq.${userId}` },
        (payload) => {
          const row = payload.new as Tables<"player_effects"> | undefined;
          apply(row && "lag_ms" in row ? row : null);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void load();
      });
    const initial = setTimeout(() => void load(), 0);

    return () => {
      cancelled = true;
      clearTimeout(initial);
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // Signed-out accounts have no effects; avoids leaking a prior session's state.
  const effects = userId ? loaded : EMPTY;
  useThrottle(effects.lagMs);
  return effects;
}

export function AccountEffectsProvider({ children }: { children: ReactNode }) {
  if (USE_MOCK_DATA) {
    return <AccountEffectsContext value={EMPTY}>{children}</AccountEffectsContext>;
  }
  return <SupabaseEffectsProvider>{children}</SupabaseEffectsProvider>;
}

function SupabaseEffectsProvider({ children }: { children: ReactNode }) {
  const effects = useSupabaseEffects();
  const value = useMemo(() => effects, [effects]);
  return <AccountEffectsContext value={value}>{children}</AccountEffectsContext>;
}

export function useAccountEffects(): AccountEffects {
  return useContext(AccountEffectsContext);
}
