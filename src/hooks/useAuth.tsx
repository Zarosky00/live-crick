"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { normalizeUsername, usernameToEmail } from "@/lib/accounts";
import { USE_MOCK_DATA } from "@/lib/config";
import { MOCK_USER } from "@/lib/mock/store";
import { createClient } from "@/lib/supabase/client";
import type { AppUser, UserRole } from "@/types/cricket";

export interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  /** True for both admins and super admins. */
  isAdmin: boolean;
  /** True only for super admins (can manage admin accounts and assign roles). */
  isSuperAdmin: boolean;
  /** Accounts are issued by an admin; players sign in with username + password. */
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

interface ProfileState {
  userId: string;
  username: string;
  role: UserRole;
  isDisabled: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function useMockAuthSource(): AuthContextValue {
  return useMemo(
    () => ({
      user: MOCK_USER,
      loading: false,
      isAdmin: false,
      isSuperAdmin: false,
      signIn: async () => {},
      signOut: async () => {},
      refreshProfile: async () => {},
    }),
    [],
  );
}

function useSupabaseAuthSource(): AuthContextValue {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileState | null>(null);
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

  const loadProfile = useCallback(async (id: string) => {
    const { data } = await createClient()
      .from("profiles")
      .select("username, role, is_disabled")
      .eq("id", id)
      .maybeSingle();
    if (data) {
      setProfile({
        userId: id,
        username: data.username,
        role: data.role === "admin" || data.role === "super_admin" ? data.role : "player",
        isDisabled: data.is_disabled,
      });
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => void loadProfile(userId), 0);
    return () => clearTimeout(timer);
  }, [userId, loadProfile]);

  const signIn = useCallback(async (username: string, password: string) => {
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(normalizeUsername(username)),
      password,
    });
    if (error) {
      throw new Error(error.message === "Invalid login credentials" ? "Wrong username or password" : error.message);
    }
    const { data: prof } = await supabase.from("profiles").select("is_disabled").eq("id", data.user.id).maybeSingle();
    if (prof?.is_disabled) {
      await supabase.auth.signOut();
      throw new Error("This account has been disabled. Contact an admin.");
    }
  }, []);

  const signOut = useCallback(async () => {
    await createClient().auth.signOut();
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (userId) await loadProfile(userId);
  }, [userId, loadProfile]);

  const user = useMemo<AppUser | null>(() => {
    if (!authUser) return null;
    const own = profile && profile.userId === authUser.id ? profile : null;
    return {
      id: authUser.id,
      username: own?.username ?? authUser.email?.split("@")[0] ?? "player",
      email: authUser.email ?? null,
      isAnonymous: authUser.is_anonymous ?? false,
      role: own?.role ?? "player",
      isDisabled: own?.isDisabled ?? false,
    };
  }, [authUser, profile]);

  return useMemo(
    () => ({
      user,
      loading,
      isAdmin: user?.role === "admin" || user?.role === "super_admin",
      isSuperAdmin: user?.role === "super_admin",
      signIn,
      signOut,
      refreshProfile,
    }),
    [user, loading, signIn, signOut, refreshProfile],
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
