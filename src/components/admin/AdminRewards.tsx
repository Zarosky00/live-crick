"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CircleSlash, Gift, HandCoins, Loader2, Pause, Play, Users } from "lucide-react";
import type { AdminData } from "@/hooks/useAdmin";
import { useToast } from "@/hooks/useToast";
import { DAILY_CLAIM_AMOUNT } from "@/lib/config";
import { cn, errorMessage, formatGC } from "@/lib/utils";
import { Button } from "../ui/button";
import { Field, Input, Select } from "../ui/input";

type BulkAction = "give_all" | "remove_all" | "hold" | "resume" | "give_one";

export function AdminRewards({ data }: { data: AdminData }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<BulkAction | null>(null);
  const [allAmount, setAllAmount] = useState(String(DAILY_CLAIM_AMOUNT));
  const [oneAmount, setOneAmount] = useState(String(DAILY_CLAIM_AMOUNT));
  const [oneUser, setOneUser] = useState("");

  const paused = data.settings ? !data.settings.dailyClaimEnabled : false;
  const players = useMemo(() => data.players.filter((p) => p.role === "player"), [data.players]);

  const run = async (action: BulkAction, options: { userId?: string; amount?: number }, done: string) => {
    setBusy(action);
    try {
      await data.actions.dailyRewards(action, options);
      toast({ variant: "success", title: done });
    } catch (error) {
      toast({ variant: "error", title: "Action failed", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const giveOne = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(oneAmount) || 0;
    const player = players.find((p) => p.userId === oneUser);
    if (!player || amount <= 0) return;
    void run("give_one", { userId: oneUser, amount }, `+${formatGC(amount)} GC to ${player.username}`);
  };

  const bulkAmount = Number(allAmount) || 0;

  return (
    <div className="space-y-4">
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Gift className="size-4 text-amber-300" /> Daily rewards
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Players claim <span className="font-mono text-slate-200">{formatGC(DAILY_CLAIM_AMOUNT)} GC</span> every 24 hours.
            </p>
          </div>
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
              paused ? "bg-rose-500/15 text-rose-300" : "bg-emerald-500/15 text-emerald-300",
            )}
          >
            {paused ? "Paused for everyone" : "Active"}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {paused ? (
            <Button variant="secondary" onClick={() => void run("resume", {}, "Daily rewards resumed")} disabled={busy !== null}>
              {busy === "resume" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
              Resume for all
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => void run("hold", {}, "Daily rewards paused")} disabled={busy !== null}>
              {busy === "hold" ? <Loader2 className="size-4 animate-spin" /> : <Pause className="size-4" />}
              Hold for all
            </Button>
          )}
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Users className="size-4 text-sky-300" /> Every player at once
        </h3>
        <p className="mt-1 text-xs text-slate-400">Grant or claw back Game Coins across all player wallets. Removals never push a balance below zero.</p>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Field label="Amount (GC)">
            <Input
              value={allAmount}
              onChange={(e) => setAllAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 9))}
              inputMode="numeric"
              className="max-w-40 font-mono tabular-nums"
            />
          </Field>
          <Button
            onClick={() => void run("give_all", { amount: bulkAmount }, `+${formatGC(bulkAmount)} GC to ${players.length} players`)}
            disabled={busy !== null || bulkAmount <= 0}
          >
            {busy === "give_all" ? <Loader2 className="size-4 animate-spin" /> : <HandCoins className="size-4" />}
            Give to all
          </Button>
          <Button
            variant="danger"
            onClick={() => void run("remove_all", { amount: bulkAmount }, `Removed up to ${formatGC(bulkAmount)} GC from each player`)}
            disabled={busy !== null || bulkAmount <= 0}
          >
            {busy === "remove_all" ? <Loader2 className="size-4 animate-spin" /> : <CircleSlash className="size-4" />}
            Remove from all
          </Button>
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Gift className="size-4 text-emerald-300" /> Reward one account
        </h3>
        <form onSubmit={giveOne} className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
          <Field label="Account">
            <Select value={oneUser} onChange={(e) => setOneUser(e.target.value)}>
              <option value="">Select a player…</option>
              {players.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.username} · {formatGC(p.balance)} GC
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount (GC)">
            <Input
              value={oneAmount}
              onChange={(e) => setOneAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 9))}
              inputMode="numeric"
              className="font-mono tabular-nums"
            />
          </Field>
          <Button type="submit" disabled={busy !== null || !oneUser || Number(oneAmount) <= 0}>
            {busy === "give_one" ? <Loader2 className="size-4 animate-spin" /> : <Gift className="size-4" />}
            Give reward
          </Button>
        </form>
      </section>
    </div>
  );
}
