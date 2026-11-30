"use client";

import { useState } from "react";
import { Activity, Gauge, Loader2, LogIn, Settings2, ShieldAlert, Trophy, Users } from "lucide-react";
import { useAdmin } from "@/hooks/useAdmin";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { USE_MOCK_DATA } from "@/lib/config";
import { cn, formatGC } from "@/lib/utils";
import { Button } from "../ui/button";
import { AdminActivity } from "./AdminActivity";
import { AdminMarkets } from "./AdminMarkets";
import { AdminPlayers } from "./AdminPlayers";
import { AdminSettings } from "./AdminSettings";

type Tab = "overview" | "players" | "markets" | "activity" | "settings";

const TABS: { value: Tab; label: string; icon: typeof Gauge }[] = [
  { value: "overview", label: "Overview", icon: Gauge },
  { value: "players", label: "Accounts", icon: Users },
  { value: "markets", label: "Markets", icon: Trophy },
  { value: "activity", label: "Activity", icon: Activity },
  { value: "settings", label: "Settings", icon: Settings2 },
];

function Stat({ label, value, tone = "text-white" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-panel/80 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={cn("mt-1 font-mono text-xl font-bold tabular-nums", tone)}>{value}</p>
    </div>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const { user, loading, isAdmin } = useAuth();
  const { openAuth } = useAuthDialog();

  if (USE_MOCK_DATA) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center text-sm text-slate-400">
        The admin panel needs the Supabase backend. Set <code className="text-slate-200">NEXT_PUBLIC_USE_MOCK_DATA=false</code>.
      </div>
    );
  }
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-slate-400">
        <Loader2 className="size-4 animate-spin" /> Checking access…
      </div>
    );
  }
  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <ShieldAlert className="mx-auto size-10 text-amber-300" />
        <h1 className="mt-4 text-2xl font-black text-white">Admin sign-in required</h1>
        <Button className="mt-6" size="lg" onClick={openAuth}>
          <LogIn className="size-4" /> Sign in
        </Button>
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <ShieldAlert className="mx-auto size-10 text-rose-300" />
        <h1 className="mt-4 text-2xl font-black text-white">Admins only</h1>
        <p className="mt-2 text-sm text-slate-400">Your account doesn&apos;t have access to the admin panel.</p>
      </div>
    );
  }
  return <>{children}</>;
}

function Console() {
  const data = useAdmin();
  const [tab, setTab] = useState<Tab>("overview");
  const d = data.dashboard;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-white">
            <ShieldAlert className="size-6 text-violet-300" /> Admin panel
          </h1>
          <p className="mt-1 text-sm text-slate-400">Accounts, Game Coins, markets and match feeds. Updates live.</p>
        </div>
        <nav className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1" aria-label="Admin sections">
          {TABS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              aria-current={tab === value ? "page" : undefined}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold",
                tab === value ? "bg-slate-800 text-white" : "text-slate-400 hover:text-slate-200",
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </nav>
      </div>

      {data.error ? (
        <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{data.error}</p>
      ) : null}

      {data.loading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-slate-400">
          <Loader2 className="size-4 animate-spin" /> Loading admin data…
        </div>
      ) : (
        <div className="mt-5">
          {tab === "overview" && d ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
                <Stat label="Players" value={formatGC(d.players)} />
                <Stat label="GC in wallets" value={formatGC(d.coinsInWallets)} tone="text-amber-200" />
                <Stat label="GC in play" value={formatGC(d.coinsInPlay)} tone="text-emerald-300" />
                <Stat label="Open markets" value={formatGC(d.openMarkets)} />
                <Stat label="Live real" value={formatGC(d.liveReal)} tone="text-sky-300" />
                <Stat label="Live practice" value={formatGC(d.livePractice)} />
                <Stat label="Disabled" value={formatGC(d.disabled)} tone={d.disabled ? "text-rose-300" : "text-white"} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Predictions (24h)" value={formatGC(d.predictions24h)} />
                <Stat label="Staked (24h)" value={`${formatGC(d.staked24h)} GC`} />
                <Stat label="Paid out (24h)" value={`${formatGC(d.paidOut24h)} GC`} />
              </div>
              {data.settings && !data.settings.hasApiKey ? (
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className="w-full rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-left text-sm text-amber-200 hover:bg-amber-400/15"
                >
                  Real cricket data is waiting for a CricketData.org API key. Add it in Settings →
                </button>
              ) : null}
              <AdminActivity data={data} compact />
            </div>
          ) : null}
          {tab === "players" ? <AdminPlayers data={data} /> : null}
          {tab === "markets" ? <AdminMarkets data={data} /> : null}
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
