"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { USE_MOCK_DATA } from "@/lib/config";
import { MOCK_USER } from "@/lib/mock/store";
import { createClient } from "@/lib/supabase/client";
import type { AppUser } from "@/types/cricket";

export interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, username: string) => Promise<{ needsConfirmation: boolean }>;
  signInAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function useMockAuthSource(): AuthContextValue {
  return useMemo(
    () => ({
      user: MOCK_USER,
      loading: false,
      signIn: async () => {},
      signUp: async () => ({ needsConfirmation: false }),
      signInAsGuest: async () => {},
      signOut: async () => {},
    }),
    [],
  );
}

function useSupabaseAuthSource(): AuthContextValue {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      setAuthUser(data.user ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const userId = authUser?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    createClient()
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setUsername(data?.username ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: {
        data: { username: name },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) throw error;
    return { needsConfirmation: !data.session };
  }, []);

  const signInAsGuest = useCallback(async () => {
    const { error } = await createClient().auth.signInAnonymously();
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    await createClient().auth.signOut();
    setUsername(null);
  }, []);

  const user = useMemo<AppUser | null>(() => {
    if (!authUser) return null;
    const fallback =
      (authUser.user_metadata?.username as string | undefined) ??
      authUser.email?.split("@")[0] ??
      "guest";
    return {
      id: authUser.id,
      username: username ?? fallback,
      email: authUser.email ?? null,
      isAnonymous: authUser.is_anonymous ?? false,
    };
  }, [authUser, username]);

  return useMemo(
    () => ({ user, loading, signIn, signUp, signInAsGuest, signOut }),
    [user, loading, signIn, signUp, signInAsGuest, signOut],
  );
}

const useAuthSource = USE_MOCK_DATA ? useMockAuthSource : useSupabaseAuthSource;

export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useAuthSource();
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
