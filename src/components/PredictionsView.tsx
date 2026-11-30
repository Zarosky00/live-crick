"use client";

import { useState } from "react";
import Link from "next/link";
import { History, Loader2, LogIn, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { usePredictions } from "@/hooks/usePredictions";
import { cn, formatGC } from "@/lib/utils";
import type { PredictionSlip, PredictionStatus } from "@/types/cricket";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Tabs } from "./ui/tabs";

type View = "active" | "history";

const STATUS_TONE: Record<PredictionStatus, "amber" | "emerald" | "rose" | "slate"> = {
  pending: "amber",
  won: "emerald",
  lost: "rose",
  refunded: "slate",
};

function net(p: PredictionSlip): number {
  if (p.status === "pending") return 0;
  return p.payout - p.stake;
}

function NetCell({ p }: { p: PredictionSlip }) {
  if (p.status === "pending") return <span className="text-slate-500">—</span>;
  const value = net(p);
  return (
    <span className={cn("font-mono font-bold", value > 0 ? "text-emerald-300" : value < 0 ? "text-rose-300" : "text-slate-400")}>
      {value > 0 ? "+" : ""}
      {formatGC(value)}
    </span>
  );
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function PredictionsView() {
  const { user, loading: authLoading } = useAuth();
  const { openAuth } = useAuthDialog();
  const { active, history, predictions, loading } = usePredictions();
  const [view, setView] = useState<View>("active");
  const rows = view === "active" ? active : history;

  const staked = active.reduce((sum, p) => sum + p.stake, 0);
  const settledNet = history.reduce((sum, p) => sum + net(p), 0);
  const wins = history.filter((p) => p.status === "won").length;
  const decided = history.filter((p) => p.status === "won" || p.status === "lost").length;

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <Zap className="mx-auto size-10 text-emerald-400" />
        <h1 className="mt-4 text-2xl font-black text-white">Track every call</h1>
        <p className="mt-2 text-sm text-slate-400">Sign in to see your active predictions and Game Coins history.</p>
        <Button className="mt-6" size="lg" onClick={openAuth}>
          <LogIn className="size-4" /> Sign in to play
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">My Predictions</h1>
          <p className="mt-1 text-sm text-slate-400">Every Game Coins call you&apos;ve made, live and settled.</p>
        </div>
        <Tabs
          label="Prediction view"
          value={view}
          onChange={setView}
          items={[
            { value: "active", label: "Active", count: active.length },
            { value: "history", label: "History", count: history.length },
          ]}
        />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total predictions", value: formatGC(predictions.length) },
          { label: "In play", value: `${formatGC(staked)} GC` },
          { label: "Win rate", value: decided ? `${Math.round((wins / decided) * 100)}%` : "—" },
          {
            label: "Net settled",
            value: `${settledNet > 0 ? "+" : ""}${formatGC(settledNet)} GC`,
            tone: settledNet > 0 ? "text-emerald-300" : settledNet < 0 ? "text-rose-300" : "text-white",
          },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-slate-800 bg-panel/80 p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{stat.label}</dt>
            <dd className={cn("mt-1 font-mono text-lg font-bold tabular-nums", "tone" in stat ? stat.tone : "text-white")}>
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-800 bg-panel/80">
        {loading || authLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
            <Loader2 className="size-4 animate-spin" /> Loading predictions…
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            <History className="mx-auto mb-3 size-8 text-slate-700" />
            {view === "active" ? "No active predictions." : "No settled predictions yet."}{" "}
            <Link href="/" className="font-semibold text-emerald-300 hover:text-emerald-200">
              Browse live markets →
            </Link>
          </div>
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b border-slate-800 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Match</th>
                  <th className="px-4 py-3">Market</th>
                  <th className="px-4 py-3">Pick</th>
                  <th className="px-4 py-3 text-right">Stake</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Net payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {rows.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-200">{p.matchLabel}</p>
                      <p className="text-[11px] text-slate-500">{formatTime(p.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{p.question}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-300">{p.optionLabel}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">{formatGC(p.stake)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[p.status]}>{p.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <NetCell p={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="divide-y divide-slate-800/70 md:hidden">
              {rows.map((p) => (
                <li key={p.id} className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-400">{p.matchLabel}</span>
                    <Badge tone={STATUS_TONE[p.status]}>{p.status}</Badge>
                  </div>
                  <p className="text-sm text-slate-200">{p.question}</p>
                  <div className="flex items-center justify-between text-sm tabular-nums">
                    <span>
                      <span className="font-semibold text-emerald-300">{p.optionLabel}</span>
                      <span className="text-slate-500"> · {formatGC(p.stake)} GC</span>
                    </span>
                    <NetCell p={p} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
