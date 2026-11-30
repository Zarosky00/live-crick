"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gift, LogIn, LogOut, Radio, ShieldCheck, Timer, Trophy, UserRound, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { useToast } from "@/hooks/useToast";
import { DAILY_CLAIM_AMOUNT, USE_MOCK_DATA } from "@/lib/config";
import { cn, formatCountdown } from "@/lib/utils";
import { DailyCoinsModal, useDailyCooldown } from "./DailyCoinsModal";
import { WalletBadge } from "./WalletBadge";
import { Button } from "./ui/button";

const LINKS = [
  { href: "/", label: "Live Matches", icon: Radio },
  { href: "/predictions", label: "My Predictions", icon: Zap },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
] as const;

function NavLinks({ className }: { className?: string }) {
  const pathname = usePathname();
  const { isAdmin } = useAuth();
  const links = isAdmin ? [...LINKS, { href: "/admin", label: "Admin", icon: ShieldCheck } as const] : LINKS;
  return (
    <nav className={className} aria-label="Primary">
      {links.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors",
              active ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200",
            )}
          >
            <Icon className={cn("size-4", active && "text-emerald-400")} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function ProfileMenu() {
  const { user, signOut } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (!user) return null;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-9 items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/80 pl-1 pr-3 text-sm font-semibold text-slate-200 hover:border-slate-500"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold uppercase text-emerald-300">
          {user.username.slice(0, 2)}
        </span>
        <span className="hidden max-w-28 truncate md:inline">{user.username}</span>
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-slate-800 bg-slate-900 p-2 shadow-2xl animate-in"
        >
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-semibold text-white">{user.username}</p>
            <p className="truncate text-xs text-slate-500">
              {USE_MOCK_DATA ? "Demo player (mock mode)" : user.role === "admin" ? "Administrator" : "Player"}
            </p>
          </div>
          {user.role === "admin" ? (
            <Link
              href="/admin"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="mt-1 flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-violet-300 hover:bg-slate-800"
            >
              <ShieldCheck className="size-4" /> Admin panel
            </Link>
          ) : null}
          <Link
            href="/predictions"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-slate-800"
          >
            <UserRound className="size-4" /> My predictions
          </Link>
          {!USE_MOCK_DATA ? (
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setOpen(false);
                await signOut();
                toast({ variant: "info", title: "Signed out" });
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="size-4" /> Sign out
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DailyClaimButton() {
  const { user } = useAuth();
  const { openAuth } = useAuthDialog();
  const { remainingMs, ready } = useDailyCooldown();
  const [open, setOpen] = useState(false);

  const cooling = user !== null && remainingMs !== null && !ready;

  return (
    <>
      <Button
        variant={cooling ? "outline" : "amber"}
        size="sm"
        className="h-9 rounded-full px-3"
        onClick={() => (user ? setOpen(true) : openAuth())}
        aria-label={cooling ? `Next daily claim in ${formatCountdown(remainingMs ?? 0)}` : `Claim daily +${DAILY_CLAIM_AMOUNT} GC`}
      >
        {cooling ? <Timer className="size-4 text-slate-400" /> : <Gift className="size-4" />}
        {cooling ? (
          <span className="font-mono tabular-nums">{formatCountdown(remainingMs ?? 0)}</span>
        ) : (
          <span>
            <span className="hidden lg:inline">Claim Daily </span>+{DAILY_CLAIM_AMOUNT} GC
          </span>
        )}
      </Button>
      <DailyCoinsModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function Navbar() {
  const { user, loading } = useAuth();
  const { openAuth } = useAuthDialog();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-obsidian/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="PitchCall home">
          <span className="flex size-8 items-center justify-center rounded-lg bg-linear-to-br from-emerald-400 to-emerald-600 shadow-lg shadow-emerald-500/30">
            <Zap className="size-4 text-slate-950" strokeWidth={3} />
          </span>
          <span className="text-lg font-black tracking-tight text-white">
            Pitch<span className="text-emerald-400">Call</span>
          </span>
        </Link>

        <NavLinks className="ml-4 hidden items-center gap-1 md:flex" />

        <div className="ml-auto flex items-center gap-2">
          {user ? <WalletBadge /> : null}
          <DailyClaimButton />
          {user ? (
            <ProfileMenu />
          ) : (
            <Button size="sm" variant="secondary" className="h-9 rounded-full" onClick={openAuth} disabled={loading}>
              <LogIn className="size-4" />
              Sign in
            </Button>
          )}
        </div>
      </div>
      <NavLinks className="flex gap-1 overflow-x-auto border-t border-slate-800/60 px-3 py-2 md:hidden" />
    </header>
  );
}
