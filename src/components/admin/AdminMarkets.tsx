"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Ban, Loader2, Lock, LockOpen, Plus } from "lucide-react";
import type { AdminData } from "@/hooks/useAdmin";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useToast } from "@/hooks/useToast";
import { matchLabel } from "@/lib/teams";
import { cn, errorMessage, formatGC, formatMultiplier } from "@/lib/utils";
import type { Match, MarketOptionKey, PredictionMarket } from "@/types/cricket";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Field, Input, Select } from "../ui/input";

function label(match: Match): string {
  return matchLabel(match.teamA, match.teamB, match.score?.shortA, match.score?.shortB);
}

function CreateMarketForm({ matches, actions }: { matches: Match[]; actions: AdminData["actions"] }) {
  const { toast } = useToast();
  const [matchId, setMatchId] = useState("");
  const [question, setQuestion] = useState("");
  const [optionA, setOptionA] = useState("Yes");
  const [optionB, setOptionB] = useState("No");
  const [minutes, setMinutes] = useState("30");
  const [liquidity, setLiquidity] = useState("1000");
  const [pending, setPending] = useState(false);

  const selected = matchId || matches[0]?.id || "";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    try {
      await actions.createMarket({
        matchId: selected,
        question,
        optionA,
        optionB,
        locksAt: new Date(Date.now() + (Number(minutes) || 30) * 60_000).toISOString(),
        houseLiquidity: Number(liquidity) || 0,
      });
      toast({ variant: "success", title: "Market created", description: question });
      setQuestion("");
    } catch (error) {
      toast({ variant: "error", title: "Could not create market", description: errorMessage(error) });
    } finally {
      setPending(false);
    }
  };

  if (matches.length === 0) return null;

  return (
    <section className="card p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Plus className="size-4 text-emerald-300" /> Create a custom market
      </h3>
      <form onSubmit={submit} className="mt-3 grid gap-3 md:grid-cols-6 md:items-end">
        <div className="md:col-span-2">
          <Field label="Match">
            <Select value={selected} onChange={(e) => setMatchId(e.target.value)}>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {label(m)} · {m.source === "cricapi" ? "real" : "practice"} · {m.status}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="md:col-span-4">
          <Field label="Question">
            <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Will Kohli score a fifty?" required minLength={5} maxLength={140} />
          </Field>
        </div>
        <Field label="Option A">
          <Input value={optionA} onChange={(e) => setOptionA(e.target.value)} required maxLength={40} />
        </Field>
        <Field label="Option B">
          <Input value={optionB} onChange={(e) => setOptionB(e.target.value)} required maxLength={40} />
        </Field>
        <Field label="Locks in (minutes)">
          <Input value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))} inputMode="numeric" required />
        </Field>
        <Field label="House liquidity (GC)" hint="Split evenly across both sides">
          <Input value={liquidity} onChange={(e) => setLiquidity(e.target.value.replace(/[^0-9]/g, "").slice(0, 7))} inputMode="numeric" />
        </Field>
        <div className="md:col-span-2">
          <Button type="submit" className="h-11 w-full sm:h-10" disabled={pending || question.trim().length < 5}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Create market
          </Button>
        </div>
      </form>
    </section>
  );
}

function MarketRow({ market, actions }: { market: PredictionMarket; actions: AdminData["actions"] }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [a, b] = market.options;

  const run = async (key: string, fn: () => Promise<void>, success: string) => {
    setBusy(key);
    try {
      await fn();
      toast({ variant: "success", title: success, description: market.question });
    } catch (error) {
      toast({ variant: "error", title: "Action failed", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const settle = (winning: MarketOptionKey | "VOID") =>
    run(winning, () => actions.settleMarket(market.id, winning), winning === "VOID" ? "Market voided, stakes refunded" : "Market settled, winners paid");

  return (
    <li className="well p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-200">
            {market.innings && market.overNumber ? <span className="text-zinc-500">Inns {market.innings} · </span> : null}
            {market.question}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-zinc-500">
            {a.label} {formatGC(a.pool)} ({formatMultiplier(a.multiplier)}) · {b.label} {formatGC(b.pool)} ({formatMultiplier(b.multiplier)}) · pool{" "}
            {formatGC(market.totalPool)} GC
          </p>
        </div>
        <Badge tone={market.status === "open" ? "emerald" : "amber"}>{market.status}</Badge>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void settle("A")} className="text-emerald-300">
          {busy === "A" ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {a.label} wins
        </Button>
        <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void settle("B")} className="text-amber-300">
          {busy === "B" ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {b.label} wins
        </Button>
        <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void settle("VOID")}>
          {busy === "VOID" ? <Loader2 className="size-3.5 animate-spin" /> : <Ban className="size-3.5" />}
          Void
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          onClick={() =>
            void run(
              "lock",
              () => actions.setMarketStatus(market.id, market.status === "open" ? "locked" : "open"),
              market.status === "open" ? "Market locked" : "Market reopened",
            )
          }
        >
          {busy === "lock" ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : market.status === "open" ? (
            <Lock className="size-3.5" />
          ) : (
            <LockOpen className="size-3.5" />
          )}
          {market.status === "open" ? "Lock" : "Reopen"}
        </Button>
      </div>
    </li>
  );
}

export function AdminMarkets({ data }: { data: AdminData }) {
  const { matches, marketsByMatch } = useLiveMatches();
  const { toast } = useToast();
  const [source, setSource] = useState<"all" | "cricapi" | "simulated">("all");

  const active = useMemo(
    () =>
      matches
        .filter((m) => m.status !== "completed" && (source === "all" || m.source === source))
        .sort((x, y) => (x.source === y.source ? x.startsAt.localeCompare(y.startsAt) : x.source === "cricapi" ? -1 : 1)),
    [matches, source],
  );

  return (
    <div className="space-y-4">
      <CreateMarketForm matches={active} actions={data.actions} />

      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {(["all", "cricapi", "simulated"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSource(s)}
            className={cn(
              "pressable h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold",
              source === s ? "border-line-strong bg-white/10 text-white" : "border-line text-zinc-400 hover:text-zinc-200",
            )}
          >
            {s === "all" ? "All matches" : s === "cricapi" ? "Real matches" : "Practice"}
          </button>
        ))}
      </div>

      {active.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong py-12 text-center text-sm text-zinc-500">No active matches.</p>
      ) : (
        active.map((match) => {
          const markets = (marketsByMatch.get(match.id) ?? []).filter((m) => m.status === "open" || m.status === "locked");
          return (
            <section key={match.id} className="card p-4 sm:p-5">
              <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    {label(match)}
                    <Badge tone={match.source === "cricapi" ? "sky" : "slate"}>{match.source === "cricapi" ? "Real" : "Practice"}</Badge>
                    <Badge tone={match.status === "live" ? "rose" : "slate"}>{match.status}</Badge>
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {match.seriesName}
                    {match.score?.statusText ? ` · ${match.score.statusText}` : ""}
                  </p>
                </div>
                {markets.length > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        const n = await data.actions.voidMatch(match.id);
                        toast({ variant: "info", title: `Voided ${n} market${n === 1 ? "" : "s"}`, description: "All open stakes refunded." });
                      } catch (error) {
                        toast({ variant: "error", title: "Could not void", description: errorMessage(error) });
                      }
                    }}
                  >
                    <Ban className="size-3.5" /> Void all markets
                  </Button>
                ) : null}
              </header>
              {markets.length === 0 ? (
                <p className="text-xs text-zinc-500">No open or locked markets.</p>
              ) : (
                <ul className="grid gap-2 lg:grid-cols-2">
                  {markets.map((m) => (
                    <MarketRow key={m.id} market={m} actions={data.actions} />
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
