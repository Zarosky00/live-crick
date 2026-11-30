"use client";

import { useState, type FormEvent } from "react";
import { Loader2, UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { STARTER_BALANCE } from "@/lib/config";
import { errorMessage, formatGC } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Tabs } from "./ui/tabs";

type Mode = "signin" | "signup";

const inputClass =
  "h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30";

export function AuthDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signIn, signUp, signInAsGuest } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>("signin");
  const [pending, setPending] = useState<"form" | "guest" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const username = String(form.get("username") ?? "").trim();
    setError(null);

    if (mode === "signup" && !/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      setError("Username must be 3–20 letters, numbers or underscores.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setPending("form");
    try {
      if (mode === "signin") {
        await signIn(email, password);
        toast({ variant: "success", title: "Welcome back" });
        onClose();
      } else {
        const { needsConfirmation } = await signUp(email, password, username);
        if (needsConfirmation) {
          toast({ variant: "info", title: "Check your inbox", description: "Confirm your email to start playing." });
        } else {
          toast({
            variant: "success",
            title: "Account created",
            description: `${formatGC(STARTER_BALANCE)} starter Game Coins added to your wallet.`,
          });
        }
        onClose();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(null);
    }
  };

  const playAsGuest = async () => {
    setError(null);
    setPending("guest");
    try {
      await signInAsGuest();
      toast({
        variant: "success",
        title: "You're in",
        description: `Playing as a guest with ${formatGC(STARTER_BALANCE)} starter Game Coins.`,
      });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={mode === "signin" ? "Sign in to PitchCall" : "Create your PitchCall account"}
      description={`New players start with ${formatGC(STARTER_BALANCE)} free Game Coins.`}
    >
      <Tabs
        label="Authentication mode"
        className="mb-4 w-full [&>button]:flex-1 [&>button]:justify-center"
        value={mode}
        onChange={(value) => {
          setMode(value);
          setError(null);
        }}
        items={[
          { value: "signin", label: "Sign in" },
          { value: "signup", label: "Sign up" },
        ]}
      />
      <form onSubmit={onSubmit} className="space-y-3">
        {mode === "signup" ? (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-400">Username</span>
            <input name="username" required autoComplete="username" className={inputClass} placeholder="cover_drive_99" />
          </label>
        ) : null}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">Email</span>
          <input name="email" type="email" required autoComplete="email" className={inputClass} placeholder="you@example.com" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            className={inputClass}
            placeholder="••••••••"
          />
        </label>
        {error ? (
          <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={pending !== null}>
          {pending === "form" ? <Loader2 className="size-4 animate-spin" /> : null}
          {mode === "signin" ? "Sign in" : "Create account"}
        </Button>
      </form>
      <div className="my-4 flex items-center gap-3 text-xs text-slate-600">
        <span className="h-px flex-1 bg-slate-800" /> or <span className="h-px flex-1 bg-slate-800" />
      </div>
      <Button variant="outline" size="lg" className="w-full" onClick={playAsGuest} disabled={pending !== null}>
        {pending === "guest" ? <Loader2 className="size-4 animate-spin" /> : <UserRound className="size-4" />}
        Play instantly as guest
      </Button>
    </Dialog>
  );
}
