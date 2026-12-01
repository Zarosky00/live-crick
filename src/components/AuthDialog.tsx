"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Loader2, UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { cn, errorMessage } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { fieldClass } from "./ui/input";

export function AuthDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signIn } = useAuth();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const username = String(form.get("username") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setError(null);
    if (!username || !password) {
      setError("Enter your username and password.");
      return;
    }
    setPending(true);
    try {
      await signIn(username, password);
      toast({ variant: "success", title: `Welcome, ${username.toLowerCase()}` });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Sign in" description="Use the login your admin gave you.">
      <form onSubmit={onSubmit} className="space-y-3">
        <label className="block">
          <span className="sr-only">Username</span>
          <span className="relative block">
            <UserRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
            <input
              name="username"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              className={cn(fieldClass, "h-12 pl-10 sm:h-11")}
              placeholder="Username"
            />
          </span>
        </label>
        <label className="block">
          <span className="sr-only">Password</span>
          <span className="relative block">
            <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              enterKeyHint="go"
              className={cn(fieldClass, "h-12 pl-10 pr-12 sm:h-11")}
              placeholder="Password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="pressable absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </span>
        </label>
        {error ? (
          <p role="alert" className="rounded-xl bg-negative/10 px-3.5 py-2.5 text-sm text-negative ring-1 ring-inset ring-negative/20">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </Dialog>
  );
}
