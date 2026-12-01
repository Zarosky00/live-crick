"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Ban, Coins, KeyRound, Loader2, RefreshCw, Search, ShieldCheck, Sparkles, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import type { AdminData } from "@/hooks/useAdmin";
import { useToast } from "@/hooks/useToast";
import { MAX_STARTING_BALANCE, MIN_PASSWORD_LENGTH, normalizeUsername } from "@/lib/accounts";
import { STARTER_BALANCE } from "@/lib/config";
import { cn, errorMessage, formatGC } from "@/lib/utils";
import type { AdminPlayer, UserRole } from "@/types/cricket";
import { Avatar } from "../Avatar";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { CoinIcon } from "../ui/coin";
import { Dialog } from "../ui/dialog";
import { Field, Input, Select } from "../ui/input";
import { AdminEffectsDialog } from "./AdminEffectsDialog";

const ROLE_LABEL: Record<UserRole, string> = { player: "player", admin: "admin", super_admin: "super admin" };

function roleTone(role: UserRole): "sky" | "violet" | "slate" {
  return role === "super_admin" ? "violet" : role === "admin" ? "sky" : "slate";
}

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function CreateAccountForm({ actions, isSuperAdmin }: { actions: AdminData["actions"]; isSuperAdmin: boolean }) {
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState(generatePassword);
  const [balance, setBalance] = useState(String(STARTER_BALANCE));
  const [role, setRole] = useState<UserRole>("player");
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<{ username: string; password: string; balance: number } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    try {
      const amount = Number(balance);
      const name = await actions.createAccount({ username, password, startingBalance: amount, role });
      setCreated({ username: name, password, balance: amount });
      toast({ variant: "success", title: `Account "${name}" created`, description: `${formatGC(amount)} GC starting balance` });
      setUsername("");
      setPassword(generatePassword());
    } catch (error) {
      toast({ variant: "error", title: "Could not create account", description: errorMessage(error) });
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="card border-emerald-400/20 p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
        <UserPlus className="size-4 text-emerald-300" /> Create account
      </h3>
      <p className="mt-1 text-xs text-zinc-400">Players can&apos;t sign up themselves. Share the username and password with them.</p>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_160px_120px_auto] lg:items-end">
        <Field label="Username">
          <Input
            value={username}
            onChange={(e) => setUsername(normalizeUsername(e.target.value).replace(/[^a-z0-9_]/g, "").slice(0, 20))}
            placeholder="player_one"
            required
            minLength={3}
            autoComplete="off"
          />
        </Field>
        <Field label="Password">
          <div className="flex gap-1.5">
            <Input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              required
              autoComplete="new-password"
              className="font-mono"
            />
            <Button variant="secondary" size="icon" className="size-11 shrink-0 sm:size-10" onClick={() => setPassword(generatePassword())} aria-label="Generate password">
              <RefreshCw className="size-4" />
            </Button>
          </div>
        </Field>
        <Field label="Starting Game Coins">
          <Input
            value={balance}
            onChange={(e) => setBalance(e.target.value.replace(/[^0-9]/g, "").slice(0, 9))}
            inputMode="numeric"
            required
            className="font-mono tabular-nums"
          />
        </Field>
        <Field label="Role">
          <Select value={role} onChange={(e) => setRole(e.target.value as UserRole)} disabled={!isSuperAdmin}>
            <option value="player">Player</option>
            {isSuperAdmin ? <option value="admin">Admin</option> : null}
            {isSuperAdmin ? <option value="super_admin">Super admin</option> : null}
          </Select>
        </Field>
        <Button type="submit" className="h-11 sm:h-10" disabled={pending || username.length < 3 || Number(balance) > MAX_STARTING_BALANCE}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
          Create
        </Button>
      </form>
      {created ? (
        <div className="well mt-4 p-3.5 text-sm">
          <p className="font-semibold text-emerald-300">Share these login details</p>
          <div className="mt-2 grid gap-1 break-all font-mono text-zinc-200 sm:grid-cols-3">
            <span>
              <span className="text-zinc-500">username </span>
              {created.username}
            </span>
            <span>
              <span className="text-zinc-500">password </span>
              {created.password}
            </span>
            <span>
              <span className="text-zinc-500">balance </span>
              {formatGC(created.balance)} GC
            </span>
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">The password isn&apos;t shown again after you leave this page.</p>
        </div>
      ) : null}
    </section>
  );
}

type DialogState =
  | { kind: "coins"; player: AdminPlayer }
  | { kind: "password"; player: AdminPlayer }
  | { kind: "delete"; player: AdminPlayer }
  | null;

function PlayerDialogs({
  state,
  onClose,
  actions,
}: {
  state: DialogState;
  onClose: () => void;
  actions: AdminData["actions"];
}) {
  const { toast } = useToast();
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"add" | "remove">("add");
  const [note, setNote] = useState("");
  const [password, setPassword] = useState(generatePassword);
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);

  const close = () => {
    setAmount("");
    setNote("");
    setConfirm("");
    setPassword(generatePassword());
    onClose();
  };

  if (!state) return null;
  const { player } = state;

  const run = async (fn: () => Promise<void>) => {
    setPending(true);
    try {
      await fn();
      close();
    } catch (error) {
      toast({ variant: "error", title: "Action failed", description: errorMessage(error) });
    } finally {
      setPending(false);
    }
  };

  if (state.kind === "coins") {
    const value = Number(amount) || 0;
    return (
      <Dialog open onClose={close} title={`Adjust Game Coins · ${player.username}`} description={`Current balance ${formatGC(player.balance)} GC`}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const signed = direction === "add" ? value : -value;
              const balance = await actions.adjustBalance(player.userId, signed, note);
              toast({ variant: "success", title: `${signed > 0 ? "+" : ""}${formatGC(signed)} GC for ${player.username}`, description: `New balance ${formatGC(balance)} GC` });
            });
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            {(["add", "remove"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirection(d)}
                className={cn(
                  "rounded-lg border py-2 text-sm font-semibold",
                  direction === d
                    ? d === "add"
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                      : "border-rose-500 bg-rose-500/15 text-rose-300"
                    : "border-line-strong text-zinc-400",
                )}
              >
                {d === "add" ? "Add coins" : "Remove coins"}
              </button>
            ))}
          </div>
          <Field label="Amount (GC)">
            <Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 9))} inputMode="numeric" required className="font-mono" autoFocus />
          </Field>
          <Field label="Note (shown in the ledger)">
            <Input value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} placeholder="Tournament prize" />
          </Field>
          <p className="text-xs text-zinc-400">
            Balance after:{" "}
            <span className="font-mono text-zinc-100">
              {formatGC(Math.max(0, player.balance + (direction === "add" ? value : -value)))} GC
            </span>
          </p>
          <Button type="submit" className="w-full" disabled={pending || value <= 0 || (direction === "remove" && value > player.balance)}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Coins className="size-4" />}
            Apply
          </Button>
        </form>
      </Dialog>
    );
  }

  if (state.kind === "password") {
    return (
      <Dialog open onClose={close} title={`Reset password · ${player.username}`} description="The player will need this new password to sign in.">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await actions.resetPassword(player.userId, password);
              toast({ variant: "success", title: "Password updated", description: `${player.username} / ${password}` });
            });
          }}
        >
          <Field label="New password">
            <div className="flex gap-1.5">
              <Input value={password} onChange={(e) => setPassword(e.target.value)} minLength={MIN_PASSWORD_LENGTH} required className="font-mono" />
              <Button variant="secondary" size="icon" className="size-11 shrink-0 sm:size-10" onClick={() => setPassword(generatePassword())} aria-label="Generate password">
                <RefreshCw className="size-4" />
              </Button>
            </div>
          </Field>
          <Button type="submit" className="w-full" disabled={pending || password.length < MIN_PASSWORD_LENGTH}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
            Set password
          </Button>
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog open onClose={close} title={`Delete ${player.username}?`} description="This permanently removes the account, wallet, predictions and ledger history. It can't be undone.">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await actions.deleteAccount(player.userId);
            toast({ variant: "info", title: `Deleted ${player.username}` });
          });
        }}
      >
        <Field label={`Type "${player.username}" to confirm`}>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
        </Field>
        <Button type="submit" variant="danger" className="w-full" disabled={pending || confirm !== player.username}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
          Delete account
        </Button>
      </form>
    </Dialog>
  );
}


function PlayerActions({
  player,
  self,
  busy,
  canManageElevated,
  onDialog,
  onEffects,
  onToggle,
  labelled = false,
}: {
  player: AdminPlayer;
  self: boolean;
  busy: string | null;
  /** Caller may act on admin / super admin targets (i.e. is a super admin). */
  canManageElevated: boolean;
  onDialog: (state: DialogState) => void;
  onEffects: (player: AdminPlayer) => void;
  onToggle: (player: AdminPlayer, kind: "disable" | "role") => void;
  /** Show text under each icon (phone card layout). */
  labelled?: boolean;
}) {
  const elevated = player.role !== "player";
  const lockedTarget = elevated && !canManageElevated;
  const actions = [
    {
      key: "coins",
      label: "Coins",
      title: "Adjust Game Coins",
      icon: <Coins className="size-4 text-amber-200" />,
      onClick: () => onDialog({ kind: "coins", player }),
      disabled: false,
    },
    {
      key: "effects",
      label: "Effects",
      title: lockedTarget ? "Super admin only" : "Account effects",
      icon: <Sparkles className="size-4 text-amber-300" />,
      onClick: () => onEffects(player),
      disabled: lockedTarget,
    },
    {
      key: "password",
      label: "Password",
      title: "Reset password",
      icon: <KeyRound className="size-4" />,
      onClick: () => onDialog({ kind: "password", player }),
      disabled: lockedTarget,
    },
    {
      key: "role",
      label: elevated ? "Demote" : "Promote",
      title: !canManageElevated ? "Super admin only" : elevated ? "Make player" : "Make admin",
      icon:
        busy === player.userId + "role" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <ShieldCheck className="size-4 text-sky-300" />
        ),
      onClick: () => onToggle(player, "role"),
      disabled: self || !canManageElevated || busy !== null,
    },
    {
      key: "disable",
      label: player.isDisabled ? "Enable" : "Disable",
      title: player.isDisabled ? "Enable account" : "Disable account",
      icon:
        busy === player.userId + "disable" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : player.isDisabled ? (
          <UserRoundCheck className="size-4 text-emerald-300" />
        ) : (
          <Ban className="size-4 text-amber-300" />
        ),
      onClick: () => onToggle(player, "disable"),
      disabled: self || lockedTarget || busy !== null,
    },
    {
      key: "delete",
      label: "Delete",
      title: "Delete account",
      icon: <Trash2 className="size-4 text-rose-300" />,
      onClick: () => onDialog({ kind: "delete", player }),
      disabled: self || lockedTarget,
    },
  ];

  if (labelled) {
    return (
      <div className="grid grid-cols-3 gap-1.5">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={a.onClick}
            disabled={a.disabled}
            title={a.title}
            className="pressable flex h-14 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-white/[0.03] text-[10px] font-medium text-zinc-400 hover:bg-white/[0.06] disabled:opacity-35"
          >
            {a.icon}
            {a.label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex justify-end gap-1">
      {actions.map((a) => (
        <Button
          key={a.key}
          size="icon"
          variant={a.key === "coins" ? "secondary" : "ghost"}
          className="size-9"
          onClick={a.onClick}
          disabled={a.disabled}
          title={a.title}
          aria-label={a.title}
        >
          {a.icon}
        </Button>
      ))}
    </div>
  );
}

export function AdminPlayers({ data, isSuperAdmin }: { data: AdminData; isSuperAdmin: boolean }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [effectsPlayer, setEffectsPlayer] = useState<AdminPlayer | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? data.players.filter((p) => p.username.includes(q)) : data.players;
  }, [data.players, query]);

  const toggle = async (player: AdminPlayer, kind: "disable" | "role") => {
    setBusy(player.userId + kind);
    try {
      if (kind === "disable") {
        await data.actions.setDisabled(player.userId, !player.isDisabled);
        toast({ variant: "info", title: `${player.username} ${player.isDisabled ? "enabled" : "disabled"}` });
      } else {
        const role: UserRole = player.role === "player" ? "admin" : "player";
        await data.actions.setRole(player.userId, role);
        toast({ variant: "info", title: `${player.username} is now ${role === "admin" ? "an admin" : "a player"}` });
      }
    } catch (error) {
      toast({ variant: "error", title: "Action failed", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const onToggle = (player: AdminPlayer, kind: "disable" | "role") => void toggle(player, kind);

  return (
    <div className="space-y-4">
      <CreateAccountForm actions={data.actions} isSuperAdmin={isSuperAdmin} />

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
          <h3 className="text-sm font-semibold text-white">
            Accounts <span className="ml-1 font-normal text-zinc-500">{data.players.length}</span>
          </h3>
          <div className="relative w-full sm:max-w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search username"
              className="pl-9"
              aria-label="Search accounts"
            />
          </div>
        </div>

        {rows.length === 0 ? <p className="px-4 py-10 text-center text-sm text-zinc-500">No accounts match.</p> : null}

        <ul className="divide-y divide-line md:hidden">
          {rows.map((p) => {
            const self = p.userId === user?.id;
            return (
              <li key={p.userId} className={cn("space-y-3 p-4", p.isDisabled && "opacity-60")}>
                <div className="flex items-center gap-3">
                  <Avatar name={p.username} className="size-10 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-zinc-100">
                      <span className="truncate">{p.username}</span>
                      {self ? <span className="text-[10px] font-semibold uppercase text-emerald-300">You</span> : null}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge tone={roleTone(p.role)}>{ROLE_LABEL[p.role]}</Badge>
                      {p.isDisabled ? <Badge tone="rose">disabled</Badge> : null}
                      {p.heldBalance > 0 ? <Badge tone="amber">held {formatGC(p.heldBalance)}</Badge> : null}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="flex items-center justify-end gap-1 font-mono text-sm font-semibold tabular-nums text-amber-100">
                      <CoinIcon className="size-3.5 text-[5px]" />
                      {formatGC(p.balance)}
                    </p>
                    <p className="mt-0.5 text-[11px] tabular-nums text-zinc-500">
                      {p.wins}W-{p.losses}L · {formatGC(p.inPlay)} in play
                    </p>
                  </div>
                </div>
                <PlayerActions
                  player={p}
                  self={self}
                  busy={busy}
                  canManageElevated={isSuperAdmin}
                  onDialog={setDialog}
                  onEffects={setEffectsPlayer}
                  onToggle={onToggle}
                  labelled
                />
              </li>
            );
          })}
        </ul>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] font-medium text-zinc-500">
                <th className="px-4 py-3 font-medium">Account</th>
                <th className="px-4 py-3 text-right font-medium">Balance</th>
                <th className="px-4 py-3 text-right font-medium">In play</th>
                <th className="px-4 py-3 text-right font-medium">Record</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {rows.map((p) => {
                const self = p.userId === user?.id;
                return (
                  <tr key={p.userId} className={cn("hover:bg-white/[0.02]", p.isDisabled && "opacity-60")}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={p.username} />
                        <div>
                          <p className="font-semibold text-zinc-100">
                            {p.username}
                            {self ? <span className="ml-1.5 text-[10px] font-semibold uppercase text-emerald-300">You</span> : null}
                          </p>
                          <p className="text-[11px] text-zinc-500">Joined {new Date(p.createdAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-100">
                        <CoinIcon className="size-3.5 text-[5px]" />
                        {formatGC(p.balance)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-zinc-300">
                      {formatGC(p.inPlay)}
                      <span className="text-[11px] text-zinc-500"> ({p.pendingPredictions})</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-zinc-400">
                      {p.wins}W-{p.losses}L
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={roleTone(p.role)}>{ROLE_LABEL[p.role]}</Badge>
                        {p.isDisabled ? <Badge tone="rose">disabled</Badge> : null}
                        {p.heldBalance > 0 ? <Badge tone="amber">held {formatGC(p.heldBalance)}</Badge> : null}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <PlayerActions
                        player={p}
                        self={self}
                        busy={busy}
                        canManageElevated={isSuperAdmin}
                        onDialog={setDialog}
                        onEffects={setEffectsPlayer}
                        onToggle={onToggle}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <PlayerDialogs state={dialog} onClose={() => setDialog(null)} actions={data.actions} />
      <AdminEffectsDialog player={effectsPlayer} onClose={() => setEffectsPlayer(null)} actions={data.actions} />
    </div>
  );
}
