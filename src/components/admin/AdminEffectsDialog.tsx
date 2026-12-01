"use client";

import { useState } from "react";
import { Gauge, HandCoins, Loader2, PauseCircle, Sparkles } from "lucide-react";
import type { AdminData } from "@/hooks/useAdmin";
import { useToast } from "@/hooks/useToast";
import { cn, errorMessage, formatGC } from "@/lib/utils";
import type { AdminPlayer } from "@/types/cricket";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";

const THROTTLE_STEPS: { value: number; label: string }[] = [
  { value: 0, label: "Off" },
  { value: 1500, label: "Mild" },
  { value: 4000, label: "Heavy" },
  { value: 8000, label: "Severe" },
];

function EffectToggle({
  checked,
  onChange,
  label,
  description,
  icon,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="well flex w-full items-start justify-between gap-4 p-3 text-left hover:border-line-strong"
    >
      <span className="flex items-start gap-2.5">
        <span className="mt-0.5 text-amber-300">{icon}</span>
        <span>
          <span className="block text-sm font-semibold text-slate-100">{label}</span>
          <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
        </span>
      </span>
      <span className={cn("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-amber-500" : "bg-white/15")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-5.5" : "left-0.5")} />
      </span>
    </button>
  );
}

/** Admin control for an account's reversible effects. */
export function AdminEffectsDialog({
  player,
  onClose,
  actions,
}: {
  player: AdminPlayer | null;
  onClose: () => void;
  actions: AdminData["actions"];
}) {
  if (!player) return null;
  // Remount on account change so the form seeds from that account's effects.
  return <EffectsDialogBody key={player.userId} player={player} onClose={onClose} actions={actions} />;
}

function EffectsDialogBody({
  player,
  onClose,
  actions,
}: {
  player: AdminPlayer;
  onClose: () => void;
  actions: AdminData["actions"];
}) {
  const { toast } = useToast();
  const [lagMs, setLagMs] = useState(player.lagMs);
  const [blockRewards, setBlockRewards] = useState(player.blockRewards);
  const [holdWinnings, setHoldWinnings] = useState(player.holdWinnings);
  const [saving, setSaving] = useState(false);
  const [releasing, setReleasing] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await actions.setPlayerEffects(player.userId, { lagMs, blockRewards, holdWinnings });
      toast({ variant: "success", title: `Effects updated for ${player.username}` });
      onClose();
    } catch (error) {
      toast({ variant: "error", title: "Could not update effects", description: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const release = async () => {
    setReleasing(true);
    try {
      const released = await actions.releaseWinnings(player.userId);
      toast({ variant: "success", title: `Released ${formatGC(released)} GC to ${player.username}` });
    } catch (error) {
      toast({ variant: "error", title: "Could not release winnings", description: errorMessage(error) });
    } finally {
      setReleasing(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Account effects · ${player.username}`}
      description="Reversible controls that only affect this account inside the app."
      icon={<Sparkles className="size-5 text-amber-300" />}
    >
      <div className="space-y-3">
        <div className="well p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Gauge className="size-4 text-amber-300" /> Throttle
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Adds delay to this account&apos;s own requests, so the app feels sluggish for them.</p>
          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            {THROTTLE_STEPS.map((step) => (
              <button
                key={step.value}
                type="button"
                onClick={() => setLagMs(step.value)}
                className={cn(
                  "rounded-lg border py-2 text-xs font-semibold",
                  lagMs === step.value ? "border-amber-500 bg-amber-500/15 text-amber-200" : "border-line-strong text-slate-400",
                )}
              >
                {step.label}
              </button>
            ))}
          </div>
        </div>

        <EffectToggle
          checked={blockRewards}
          onChange={setBlockRewards}
          label="Freeze daily rewards"
          description="This account cannot claim its daily Game Coins."
          icon={<PauseCircle className="size-4" />}
        />
        <EffectToggle
          checked={holdWinnings}
          onChange={setHoldWinnings}
          label="Hold winnings"
          description="Bet winnings are parked instead of paid, until you release them."
          icon={<HandCoins className="size-4" />}
        />

        {player.heldBalance > 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/20 bg-amber-400/10 px-3.5 py-3 text-sm">
            <span className="text-amber-100">
              <span className="font-mono font-semibold tabular-nums">{formatGC(player.heldBalance)} GC</span> held
            </span>
            <Button size="sm" variant="secondary" onClick={() => void release()} disabled={releasing}>
              {releasing ? <Loader2 className="size-4 animate-spin" /> : <HandCoins className="size-4" />}
              Release
            </Button>
          </div>
        ) : null}

        <Button className="w-full" onClick={() => void save()} disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          Save effects
        </Button>
      </div>
    </Dialog>
  );
}
