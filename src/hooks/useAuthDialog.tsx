"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AuthDialog } from "@/components/AuthDialog";

interface AuthDialogContextValue {
  openAuth: () => void;
}

const AuthDialogContext = createContext<AuthDialogContextValue | null>(null);

/** Lets any component open the shared sign-in dialog. */
export function AuthDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openAuth = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ openAuth }), [openAuth]);
  return (
    <AuthDialogContext value={value}>
      {children}
      <AuthDialog open={open} onClose={close} />
    </AuthDialogContext>
  );
}

export function useAuthDialog(): AuthDialogContextValue {
  const ctx = useContext(AuthDialogContext);
  if (!ctx) throw new Error("useAuthDialog must be used within AuthDialogProvider");
  return ctx;
}
