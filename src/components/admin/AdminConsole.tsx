"use client";

import { useState } from "react";
import { Activity, ChevronRight, Gauge, Gift, Loader2, LogIn, Settings2, ShieldAlert, Trophy, Users, Zap } from "lucide-react";
import { useAdmin } from "@/hooks/useAdmin";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { USE_MOCK_DATA } from "@/lib/config";
import { cn, formatGC } from "@/lib/utils";
import { Button } from "../ui/button";
import { AdminActivity } from "./AdminActivity";
import { AdminLiveBets } from "./AdminLiveBets";
import { AdminMarkets } from "./AdminMarkets";
import { AdminPlayers } from "./AdminPlayers";
import { AdminRewards } from "./AdminRewards";
import { AdminSettings } from "./AdminSettings";

type Tab = "overview" | "players" | "livebets" | "markets" | "rewards" | "activity" | "settings";

const TABS: { value: Tab; label: string; icon: typeof Gauge }[] = [
  { value: "overview", label: "Overview", icon: Gauge },
  { value: "players", label: "Accounts", icon: Users },
  { value: "livebets", label: "Live bets", icon: Zap },
  { value: "markets", label: "Markets", icon: Trophy },
  { value: "rewards", label: "Rewards", icon: Gift },
  { value: "activity", label: "Activity", icon: Activity },
  { value: "settings", label: "Settings", icon: Settings2 },
];

function Stat({ label, value, tone = "text-white" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="card px-4 py-3.5">
      <p className="truncate text-[11px] font-medium text-zinc-500">{label}</p>
      <p className={cn("mt-1 truncate font-mono text-lg font-semibold tabular-nums tracking-tight sm:text-xl", tone)}>{value}</p>
    </div>
  );
}

function GateMessage({ icon, title, body, action }: { icon: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-white/5 ring-1 ring-inset ring-line">{icon}</span>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-white">{title}</h1>
      {body ? <p className="mt-2 text-sm leading-relaxed text-zinc-400">{body}</p> : null}
      {action}
    </div>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const { user, loading, isAdmin } = useAuth();
  const { openAuth } = useAuthDialog();

  if (USE_MOCK_DATA) {
    return (
      <GateMessage
        icon={<ShieldAlert className="size-7 text-zinc-400" />}
        title="Admin needs the backend"
        body="The admin panel works with Supabase. Set NEXT_PUBLIC_USE_MOCK_DATA=false to use it."
      />
    );
  }
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-zinc-400">
        <Loader2 className="size-4 animate-spin" /> Checking access…
      </div>
    );
  }
  if (!user) {
    return (
      <GateMessage
        icon={<ShieldAlert className="size-7 text-amber-300" />}
        title="Admin sign-in required"
        action={
          <Button className="mt-7 w-full max-w-xs" size="lg" onClick={openAuth}>
            <LogIn className="size-4" /> Sign in
          </Button>
        }
      />
    );
  }
  if (!isAdmin) {
    return (
      <GateMessage
        icon={<ShieldAlert className="size-7 text-rose-300" />}
        title="Admins only"
        body="Your account doesn't have access to the admin panel."
      />
    );
  }
  return <>{children}</>;
}

function Console() {
  const data = useAdmin();
  const { isSuperAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>("overview");
  const d = data.dashboard;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-5 sm:pt-7 lg:px-6">
      <p className="eyebrow flex items-center gap-1.5 text-violet-300/80">
        <ShieldAlert className="size-3.5" aria-hidden /> {isSuperAdmin ? "Super administrator" : "Administrator"}
      </p>
      <h1 className="mt-1.5 text-[26px] font-semibold leading-tight tracking-tight text-white sm:text-3xl">Admin panel</h1>
      <p className="mt-1.5 text-sm text-zinc-400">Accounts, Game Coins, markets and match feeds. Updates live.</p>

      <div className="glass sticky top-(--sticky-top) z-30 -mx-4 mt-5 border-b border-line px-4 py-2.5 sm:mx-0 sm:w-fit sm:rounded-2xl sm:border sm:p-1.5">
        <nav className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 sm:mx-0 sm:px-0" aria-label="Admin sections">
          {TABS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              aria-current={tab === value ? "page" : undefined}
              className={cn(
                "pressable flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold",
                tab === value ? "bg-white/10 text-white" : "text-zinc-400 hover:text-zinc-200",
              )}
            >
              <Icon className={cn("size-4", tab === value ? "text-violet-300" : "text-zinc-500")} aria-hidden /> {label}
            </button>
          ))}
        </nav>
      </div>

      {data.error ? (
        <p className="mt-4 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{data.error}</p>
      ) : null}

      {data.loading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-zinc-400">
          <Loader2 className="size-4 animate-spin" /> Loading admin data…
        </div>
      ) : (
        <div key={tab} className="mt-5 animate-in">
          {tab === "overview" && d ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-7">
                <Stat label="Players" value={formatGC(d.players)} />
                <Stat label="GC in wallets" value={formatGC(d.coinsInWallets)} tone="text-amber-100" />
                <Stat label="GC in play" value={formatGC(d.coinsInPlay)} tone="text-emerald-300" />
                <Stat label="Open markets" value={formatGC(d.openMarkets)} />
                <Stat label="Live real" value={formatGC(d.liveReal)} tone="text-sky-300" />
                <Stat label="Live practice" value={formatGC(d.livePractice)} />
                <Stat label="Disabled" value={formatGC(d.disabled)} tone={d.disabled ? "text-rose-300" : "text-white"} />
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <Stat label="Predictions (24h)" value={formatGC(d.predictions24h)} />
                <Stat label="Staked (24h)" value={`${formatGC(d.staked24h)} GC`} />
                <Stat label="Paid out (24h)" value={`${formatGC(d.paidOut24h)} GC`} />
              </div>
              {data.settings && !data.settings.hasApiKey ? (
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className="pressable flex w-full items-center gap-3 rounded-2xl border border-amber-300/20 bg-amber-400/10 px-4 py-3.5 text-left text-sm text-amber-100 hover:bg-amber-400/15"
                >
                  <span className="flex-1">Real cricket data is waiting for a CricketData.org API key. Add it in Settings.</span>
                  <ChevronRight className="size-4 shrink-0" aria-hidden />
                </button>
              ) : null}
              <AdminActivity data={data} compact />
            </div>
          ) : null}
          {tab === "players" ? <AdminPlayers data={data} isSuperAdmin={isSuperAdmin} /> : null}
          {tab === "livebets" ? <AdminLiveBets data={data} canEffectAdmins={isSuperAdmin} /> : null}
          {tab === "markets" ? <AdminMarkets data={data} /> : null}
          {tab === "rewards" ? <AdminRewards data={data} /> : null}
          {tab === "activity" ? <AdminActivity data={data} /> : null}
          {tab === "settings" ? <AdminSettings data={data} /> : null}
        </div>
      )}
    </div>
  );
}

export function AdminConsole() {
  return (
    <Gate>
      <Console />
    </Gate>
  );
}
