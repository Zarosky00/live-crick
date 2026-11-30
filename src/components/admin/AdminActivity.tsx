"use client";

import type { AdminData } from "@/hooks/useAdmin";
import { cn, formatGC } from "@/lib/utils";
import type { CoinTransactionType, PredictionStatus } from "@/types/cricket";
import { Badge } from "../ui/badge";

const PREDICTION_TONE: Record<PredictionStatus, "amber" | "emerald" | "rose" | "slate"> = {
  pending: "amber",
  won: "emerald",
  lost: "rose",
  refunded: "slate",
};

const TX_LABEL: Record<CoinTransactionType, string> = {
  signup_bonus: "Starting coins",
  daily_claim: "Daily claim",
  bet_stake: "Stake",
  bet_win: "Win",
  bet_refund: "Refund",
  admin_adjustment: "Admin adjustment",
};

function time(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function AdminActivity({ data, compact = false }: { data: AdminData; compact?: boolean }) {
  const predictions = compact ? data.predictions.slice(0, 8) : data.predictions;
  const transactions = compact ? data.transactions.slice(0, 8) : data.transactions;

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-panel/80">
        <h3 className="border-b border-slate-800 px-4 py-3 text-sm font-bold text-white">Latest predictions</h3>
        <ul className="divide-y divide-slate-800/70">
          {predictions.length === 0 ? <li className="px-4 py-8 text-center text-sm text-slate-500">No predictions yet.</li> : null}
          {predictions.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate text-slate-200">
                  <span className="font-semibold">{p.username}</span> · {p.optionLabel}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {p.matchLabel} · {p.question} · {time(p.createdAt)}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono tabular-nums text-slate-200">{formatGC(p.stake)} GC</p>
                <Badge tone={PREDICTION_TONE[p.status]}>{p.status === "won" ? `won ${formatGC(p.payout)}` : p.status}</Badge>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-panel/80">
        <h3 className="border-b border-slate-800 px-4 py-3 text-sm font-bold text-white">Game Coins ledger</h3>
        <ul className="divide-y divide-slate-800/70">
          {transactions.length === 0 ? <li className="px-4 py-8 text-center text-sm text-slate-500">No transactions yet.</li> : null}
          {transactions.map((t) => (
            <li key={t.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate text-slate-200">
                  <span className="font-semibold">{t.username}</span> · {TX_LABEL[t.type]}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {t.note ? `${t.note} · ` : ""}
                  {time(t.createdAt)}
                </p>
              </div>
              <div className="shrink-0 text-right font-mono tabular-nums">
                <p className={cn("font-bold", t.amount > 0 ? "text-emerald-300" : "text-rose-300")}>
                  {t.amount > 0 ? "+" : ""}
                  {formatGC(t.amount)}
                </p>
                <p className="text-[11px] text-slate-500">bal {formatGC(t.balanceAfter)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
