"use client";

import { useMemo, useState } from "react";
import { Sparkles, Zap } from "lucide-react";
import type { AdminData } from "@/hooks/useAdmin";
import { cn, formatGC } from "@/lib/utils";
import type { AdminPlayer } from "@/types/cricket";
import { Avatar } from "../Avatar";
import { Button } from "../ui/button";
import { AdminEffectsDialog } from "./AdminEffectsDialog";

function time(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** All current (pending) predictions, with a shortcut to each account's effects. */
export function AdminLiveBets({ data, canEffectAdmins }: { data: AdminData; canEffectAdmins: boolean }) {
  const [effectsFor, setEffectsFor] = useState<AdminPlayer | null>(null);

  const pending = useMemo(() => data.predictions.filter((p) => p.status === "pending"), [data.predictions]);
  const byUser = useMemo(() => new Map(data.players.map((p) => [p.userId, p])), [data.players]);

  const openEffects = (userId: string) => {
    const player = byUser.get(userId);
    if (player) setEffectsFor(player);
  };

  const totalStaked = pending.reduce((sum, p) => sum + p.stake, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:max-w-md">
        <div className="card px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500">Open predictions</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">{formatGC(pending.length)}</p>
        </div>
        <div className="card px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500">Staked &amp; in play</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-300">{formatGC(totalStaked)} GC</p>
        </div>
      </div>

      <section className="card overflow-hidden">
        <h3 className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold text-white">
          <Zap className="size-4 text-emerald-300" /> Current predictions
        </h3>
        {pending.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">No open predictions right now.</p>
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((p) => {
              const player = byUser.get(p.userId);
              const locked = player ? player.role !== "player" && !canEffectAdmins : false;
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={p.username} className="size-9 text-xs" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-100">
                        {p.username}
                        {player ? (
                          <span
                            className={cn(
                              "ml-1.5 align-middle text-[10px] font-semibold uppercase",
                              player.holdWinnings || player.blockRewards || player.lagMs > 0 ? "text-amber-300" : "text-transparent",
                            )}
                          >
                            {player.holdWinnings || player.blockRewards || player.lagMs > 0 ? "• effects on" : ""}
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {p.matchLabel} · {p.optionLabel} · {time(p.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-sm font-semibold tabular-nums text-amber-100">{formatGC(p.stake)} GC</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-9"
                      onClick={() => openEffects(p.userId)}
                      disabled={!player || locked}
                      title={locked ? "Super admin only" : "Account effects"}
                    >
                      <Sparkles className="size-4 text-amber-300" />
                      Effects
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AdminEffectsDialog player={effectsFor} onClose={() => setEffectsFor(null)} actions={data.actions} />
    </div>
  );
}
