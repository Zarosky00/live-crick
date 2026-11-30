"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Ban, Coins, KeyRound, Loader2, RefreshCw, Search, ShieldCheck, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import type { AdminData } from "@/hooks/useAdmin";
import { useToast } from "@/hooks/useToast";
import { MAX_STARTING_BALANCE, MIN_PASSWORD_LENGTH, normalizeUsername } from "@/lib/accounts";
import { STARTER_BALANCE } from "@/lib/config";
import { cn, errorMessage, formatGC } from "@/lib/utils";
import type { AdminPlayer, UserRole } from "@/types/cricket";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { CoinIcon } from "../ui/coin";
import { Dialog } from "../ui/dialog";
import { Field, Input, Select } from "../ui/input";

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function CreateAccountForm({ actions }: { actions: AdminData["actions"] }) {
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
    <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
      <h3 className="flex items-center gap-2 text-sm font-bold text-white">
        <UserPlus className="size-4 text-emerald-300" /> Create account
      </h3>
      <p className="mt-1 text-xs text-slate-400">Players can&apos;t sign up themselves. Share the username and password with them.</p>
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
            <Button variant="secondary" size="icon" className="h-10 shrink-0" onClick={() => setPassword(generatePassword())} aria-label="Generate password">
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
          <Select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            <option value="player">Player</option>
            <option value="admin">Admin</option>
          </Select>
        </Field>
        <Button type="submit" className="h-10" disabled={pending || username.length < 3 || Number(balance) > MAX_STARTING_BALANCE}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
          Create
        </Button>
      </form>
      {created ? (
        <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm">
          <p className="font-semibold text-emerald-300">Share these login details</p>
          <div className="mt-2 grid gap-1 font-mono text-slate-200 sm:grid-cols-3">
            <span>
              <span className="text-slate-500">username </span>
              {created.username}
            </span>
            <span>
              <span className="text-slate-500">password </span>
              {created.password}
            </span>
            <span>
              <span className="text-slate-500">balance </span>
              {formatGC(created.balance)} GC
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">The password isn&apos;t shown again after you leave this page.</p>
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
                    : "border-slate-700 text-slate-400",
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
          <p className="text-xs text-slate-400">
            Balance after:{" "}
            <span className="font-mono text-slate-100">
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
              <Button variant="secondary" size="icon" className="h-10 shrink-0" onClick={() => setPassword(generatePassword())} aria-label="Generate password">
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

export function AdminPlayers({ data }: { data: AdminData }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<DialogState>(null);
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
        const role: UserRole = player.role === "admin" ? "player" : "admin";
        await data.actions.setRole(player.userId, role);
        toast({ variant: "info", title: `${player.username} is now ${role === "admin" ? "an admin" : "a player"}` });
      }
    } catch (error) {
      toast({ variant: "error", title: "Action failed", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <CreateAccountForm actions={data.actions} />

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-panel/80">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <h3 className="text-sm font-bold text-white">
            Accounts <span className="ml-1 text-slate-500">{data.players.length}</span>
          </h3>
          <div className="relative w-full max-w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search username" className="h-9 pl-8" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-2.5">Account</th>
                <th className="px-4 py-2.5 text-right">Balance</th>
                <th className="px-4 py-2.5 text-right">In play</th>
                <th className="px-4 py-2.5 text-right">Record</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {rows.map((p) => {
                const self = p.userId === user?.id;
                return (
                  <tr key={p.userId} className={cn("hover:bg-slate-900/50", p.isDisabled && "opacity-60")}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-100">
                        {p.username}
                        {self ? <span className="ml-1.5 text-[10px] font-bold uppercase text-emerald-300">You</span> : null}
                      </p>
                      <p className="text-[11px] text-slate-500">Joined {new Date(p.createdAt).toLocaleDateString()}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-200">
                        <CoinIcon className="size-3.5 text-[5px]" />
                        {formatGC(p.balance)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-300">
                      {formatGC(p.inPlay)}
                      <span className="text-[11px] text-slate-500"> ({p.pendingPredictions})</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-400">
                      {p.wins}W-{p.losses}L
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1">
                        <Badge tone={p.role === "admin" ? "sky" : "slate"}>{p.role}</Badge>
                        {p.isDisabled ? <Badge tone="rose">disabled</Badge> : null}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "coins", player: p })} title="Adjust Game Coins">
                          <Coins className="size-3.5" /> GC
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "password", player: p })} title="Reset password" aria-label="Reset password">
                          <KeyRound className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={self || busy !== null}
                          onClick={() => void toggle(p, "role")}
                          title={p.role === "admin" ? "Make player" : "Make admin"}
                          aria-label={p.role === "admin" ? "Make player" : "Make admin"}
                        >
                          {busy === p.userId + "role" ? <Loader2 className="size-3.5 animate-spin" /> : <ShieldCheck className="size-3.5" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={self || busy !== null}
                          onClick={() => void toggle(p, "disable")}
                          title={p.isDisabled ? "Enable account" : "Disable account"}
                          aria-label={p.isDisabled ? "Enable account" : "Disable account"}
                        >
                          {busy === p.userId + "disable" ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : p.isDisabled ? (
                            <UserRoundCheck className="size-3.5 text-emerald-300" />
                          ) : (
                            <Ban className="size-3.5 text-amber-300" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={self}
                          onClick={() => setDialog({ kind: "delete", player: p })}
                          title="Delete account"
                          aria-label="Delete account"
                        >
                          <Trash2 className="size-3.5 text-rose-300" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No accounts match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <PlayerDialogs state={dialog} onClose={() => setDialog(null)} actions={data.actions} />
    </div>
  );
}
