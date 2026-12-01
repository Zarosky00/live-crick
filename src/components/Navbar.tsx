"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gift, LogIn, LogOut, ShieldCheck, Timer, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { usePredictions } from "@/hooks/usePredictions";
import { useToast } from "@/hooks/useToast";
import { DAILY_CLAIM_AMOUNT, USE_MOCK_DATA } from "@/lib/config";
import { isActiveRoute, navTransition } from "@/lib/navigation";
import { cn, formatCountdown } from "@/lib/utils";
import { Avatar } from "./Avatar";
import { DailyCoinsModal, useDailyCooldown } from "./DailyCoinsModal";
import { WalletBadge } from "./WalletBadge";
import { Button } from "./ui/button";

const LINKS = [
  { href: "/", label: "Live" },
  { href: "/predictions", label: "Predictions" },
  { href: "/leaderboard", label: "Leaderboard" },
] as const;

function Logo() {
  return (
    <Link href="/" className="pressable flex shrink-0 items-center gap-2" aria-label="PitchCall home">
      <span className="flex size-7 items-center justify-center rounded-lg bg-white">
        <Zap className="size-3.5 fill-zinc-950 text-zinc-950" strokeWidth={2.5} aria-hidden />
      </span>
      <span className="text-[16px] font-semibold tracking-tight text-white">PitchCall</span>
    </Link>
  );
}

/** `pathname` is null in the static shell of routes with unknown params (e.g. a match page). */
function DesktopNavLinks({ pathname, className }: { pathname: string | null; className?: string }) {
  const { isAdmin } = useAuth();
  const { active } = usePredictions();
  const links = isAdmin ? [...LINKS, { href: "/admin", label: "Admin" } as const] : LINKS;

  return (
    <nav className={cn("items-center gap-0.5", className)} aria-label="Primary">
      {links.map(({ href, label }) => {
        const current = pathname !== null && isActiveRoute(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            transitionTypes={pathname === null ? undefined : navTransition(pathname, href)}
            aria-current={current ? "page" : undefined}
            className={cn(
              "pressable flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium",
              current ? "bg-white/[0.08] text-white" : "text-zinc-500 hover:text-zinc-100",
            )}
          >
            {label}
            {href === "/predictions" && active.length > 0 ? (
              <span className="font-mono text-[11px] tabular-nums text-zinc-500">{active.length}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function DesktopNavWithPath({ className }: { className?: string }) {
  return <DesktopNavLinks pathname={usePathname()} className={className} />;
}

/**
 * The pathname read sits in its own Suspense leaf: on routes with dynamic
 * params it isn't known while the static shell prerenders, and the rest of
 * the header must not wait for it.
 */
function DesktopNav({ className }: { className?: string }) {
  return (
    <Suspense fallback={<DesktopNavLinks pathname={null} className={className} />}>
      <DesktopNavWithPath className={className} />
    </Suspense>
  );
}

/** Desktop account dropdown. Phones use the Account tab instead. */
function ProfileMenu() {
  const { user, signOut, isAdmin, isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;
  const roleLabel = USE_MOCK_DATA ? "Demo player" : isSuperAdmin ? "Super admin" : isAdmin ? "Administrator" : "Player";
  const itemClass = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/5 hover:text-white";

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account: ${user.username}`}
        className="pressable flex size-9 items-center justify-center rounded-full hover:ring-1 hover:ring-white/15"
      >
        <Avatar name={user.username} />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-12 z-50 w-56 rounded-2xl border border-line-strong bg-panel-2 p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9)] animate-in"
        >
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-medium text-white">{user.username}</p>
            <p className="truncate text-xs text-zinc-500">{roleLabel}</p>
          </div>
          <div className="my-1 h-px bg-line" />
          {isAdmin ? (
            <Link href="/admin" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
              <ShieldCheck className="size-4 text-zinc-500" /> Admin
            </Link>
          ) : null}
          <Link href="/predictions" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
            <Zap className="size-4 text-zinc-500" /> Predictions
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
              className={itemClass}
            >
              <LogOut className="size-4 text-zinc-500" /> Sign out
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DailyClaimButton() {
  const { remainingMs, ready } = useDailyCooldown();
  const [open, setOpen] = useState(false);
  const cooling = remainingMs !== null && !ready;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={cooling ? `Next daily claim in ${formatCountdown(remainingMs ?? 0)}` : `Claim daily +${DAILY_CLAIM_AMOUNT} GC`}
        className={cn(
          "pressable relative flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium ring-1 ring-inset",
          "w-9 lg:w-auto lg:px-3.5",
          cooling ? "text-zinc-500 ring-white/10 hover:text-zinc-200" : "text-white ring-accent/40 hover:bg-accent/10",
        )}
      >
        {cooling ? <Timer className="size-4" aria-hidden /> : <Gift className="size-4 text-accent" aria-hidden />}
        <span className="hidden lg:inline">
          {cooling ? (
            <span className="font-mono tabular-nums">{formatCountdown(remainingMs ?? 0)}</span>
          ) : (
            <>+{DAILY_CLAIM_AMOUNT}</>
          )}
        </span>
        {!cooling && remainingMs !== null ? (
          <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-accent ring-2 ring-obsidian lg:hidden" />
        ) : null}
      </button>
      <DailyCoinsModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function Navbar() {
  const { user, loading, isAdmin } = useAuth();
  const { openAuth } = useAuthDialog();

  return (
    <header
      className="glass pt-safe sticky top-0 z-40 border-b border-line"
      style={{ viewTransitionName: "site-header" }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 lg:h-16 lg:px-6">
        <Logo />
        <DesktopNav className="ml-6 hidden lg:flex" />
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <WalletBadge />
              {isAdmin ? null : <DailyClaimButton />}
              <div className="hidden lg:block">
                <ProfileMenu />
              </div>
            </>
          ) : (
            <Button size="sm" variant="secondary" className="rounded-full" onClick={openAuth} disabled={loading}>
              <LogIn className="size-4" />
              Sign in
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
