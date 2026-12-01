"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Gift, Loader2, LogOut, ShieldCheck, Timer, Trophy, Zap, type LucideIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usePredictions } from "@/hooks/usePredictions";
import { useToast } from "@/hooks/useToast";
import { useWallet } from "@/hooks/useWallet";
import { DAILY_CLAIM_AMOUNT, USE_MOCK_DATA } from "@/lib/config";
import { navTransition } from "@/lib/navigation";
import { formatCountdown, formatGC } from "@/lib/utils";
import { Avatar } from "./Avatar";
import { useDailyClaim, useDailyCooldown } from "./DailyCoinsModal";
import { Button } from "./ui/button";
import { CoinIcon } from "./ui/coin";
import { Sheet } from "./ui/sheet";

function SheetLink({
  href,
  icon: Icon,
  label,
  meta,
  onNavigate,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  meta?: string;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  return (
    <Link
      href={href}
      transitionTypes={navTransition(pathname, href)}
      onClick={onNavigate}
      className="pressable flex min-h-12 items-center gap-3 px-4 py-3 hover:bg-white/[0.03]"
    >
      <Icon className="size-4 text-zinc-500" aria-hidden />
      <span className="flex-1 text-[15px] text-zinc-100">{label}</span>
      {meta ? <span className="font-mono text-xs tabular-nums text-zinc-500">{meta}</span> : null}
      <ChevronRight className="size-4 text-zinc-600" aria-hidden />
    </Link>
  );
}

/** Phone account hub: balance, daily claim, shortcuts and sign-out. */
export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, isAdmin, isSuperAdmin, signOut } = useAuth();
  const { wallet } = useWallet();
  const { active, history } = usePredictions();
  const { remainingMs, ready } = useDailyCooldown();
  const { claim, pending } = useDailyClaim();
  const { toast } = useToast();

  if (!user) return null;

  const wins = history.filter((p) => p.status === "won").length;
  const decided = history.filter((p) => p.status === "won" || p.status === "lost").length;
  const roleLabel = USE_MOCK_DATA ? "Demo player" : isSuperAdmin ? "Super admin" : isAdmin ? "Administrator" : "Player";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={user.username}
      eyebrow={roleLabel}
      icon={<Avatar name={user.username} className="size-9 text-xs ring-0" />}
      expandable={false}
      size="sm"
    >
      <div className="space-y-4 pt-1">
        <section className="well p-4">
          <div className="flex items-center gap-2.5">
            <CoinIcon className="size-7 text-[9px]" />
            <span className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-white">
              {wallet ? formatGC(wallet.balance) : "–"}
            </span>
          </div>
          {isAdmin ? null : (
            <div className="mt-4">
              {ready ? (
                <Button variant="accent" className="w-full" onClick={() => void claim()} disabled={pending}>
                  {pending ? <Loader2 className="size-4 animate-spin" /> : <Gift className="size-4" />}
                  Claim +{formatGC(DAILY_CLAIM_AMOUNT)}
                </Button>
              ) : (
                <p className="flex h-11 items-center justify-center gap-2 rounded-xl bg-white/[0.03] text-sm text-zinc-500">
                  <Timer className="size-4" aria-hidden />
                  <span className="font-mono tabular-nums text-zinc-300">
                    {remainingMs === null ? "…" : formatCountdown(remainingMs)}
                  </span>
                </p>
              )}
            </div>
          )}
        </section>

        <dl className="grid grid-cols-3 divide-x divide-line rounded-2xl bg-white/[0.02] py-3 text-center ring-1 ring-inset ring-white/[0.05]">
          {[
            { label: "Active", value: String(active.length) },
            { label: "Settled", value: String(history.length) },
            { label: "Win rate", value: decided ? `${Math.round((wins / decided) * 100)}%` : "–" },
          ].map((stat) => (
            <div key={stat.label}>
              <dt className="text-[11px] text-zinc-500">{stat.label}</dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-white">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <nav aria-label="Account" className="divide-y divide-line overflow-hidden rounded-2xl bg-white/[0.02] ring-1 ring-inset ring-white/[0.05]">
          <SheetLink
            href="/predictions"
            icon={Zap}
            label="Predictions"
            meta={active.length ? String(active.length) : undefined}
            onNavigate={onClose}
          />
          <SheetLink href="/leaderboard" icon={Trophy} label="Leaderboard" onNavigate={onClose} />
          {isAdmin ? <SheetLink href="/admin" icon={ShieldCheck} label="Admin" onNavigate={onClose} /> : null}
        </nav>

        {!USE_MOCK_DATA ? (
          <Button
            variant="ghost"
            size="lg"
            className="w-full"
            onClick={async () => {
              onClose();
              await signOut();
              toast({ variant: "info", title: "Signed out" });
            }}
          >
            <LogOut className="size-4" /> Sign out
          </Button>
        ) : null}

        <p className="text-center text-[11px] text-zinc-600">Game Coins have no cash value.</p>
      </div>
    </Sheet>
  );
}
