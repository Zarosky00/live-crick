"use client";

import { useState } from "react";
import { ChevronDown, FlaskConical, Pause, Play, RotateCcw, StepForward } from "lucide-react";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useMockAdmin } from "@/hooks/useMockAdmin";
import { useToast } from "@/hooks/useToast";
import { USE_MOCK_DATA } from "@/lib/config";
import { matchLabel } from "@/lib/teams";
import { cn, errorMessage, formatGC } from "@/lib/utils";
import type { WinningChoice } from "@/lib/mock/engine";
import type { PredictionMarket } from "@/types/cricket";
import { Button } from "./ui/button";

function AdminPanel() {
  const { matches, marketsByMatch } = useLiveMatches();
  const admin = useMockAdmin();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);

  const settle = (market: PredictionMarket, winning: WinningChoice) => {
    try {
      const result = admin.settle(market.id, winning);
      toast({
        variant: "success",
        title: result.status === "void" ? "Market voided" : "Market settled",
        description: `${market.question} · ${result.winners} won, ${result.losers} lost, ${result.refunds} refunded · ${formatGC(result.paidOut)} GC paid out`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Settlement failed", description: errorMessage(error) });
    }
  };

  const unsettled = matches
    .map((match) => ({
      match,
      markets: (marketsByMatch.get(match.id) ?? []).filter((m) => m.status === "open" || m.status === "locked"),
    }))
    .filter((g) => g.markets.length > 0);

  return (
    <div className="fixed bottom-20 left-3 z-40 w-[min(26rem,calc(100vw-1.5rem))] lg:bottom-4">
      <div className="overflow-hidden rounded-xl border border-violet-500/40 bg-slate-950/95 shadow-2xl shadow-violet-900/30 backdrop-blur">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wider text-violet-300"
        >
          <FlaskConical className="size-4" aria-hidden />
          Simulate Match &amp; Settle Market
          <span className="ml-1 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] normal-case tracking-normal">dev</span>
          <ChevronDown className={cn("ml-auto size-4 transition-transform", open && "rotate-180")} aria-hidden />
        </button>

        {open ? (
          <div className="border-t border-violet-500/20">
            <div className="flex flex-wrap gap-2 p-3">
              <Button size="sm" variant="secondary" onClick={() => admin.setPaused(!admin.paused)}>
                {admin.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                {admin.paused ? "Resume live feed" : "Pause live feed"}
              </Button>
              <Button size="sm" variant="secondary" onClick={admin.playNextBall}>
                <StepForward className="size-3.5" /> Next ball
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  admin.reset();
                  toast({ variant: "info", title: "Demo reset", description: "Wallet, slip history and matches restored." });
                }}
              >
                <RotateCcw className="size-3.5" /> Reset demo
              </Button>
            </div>

            <div className="max-h-[50vh] space-y-3 overflow-y-auto border-t border-violet-500/20 p-3">
              {unsettled.length === 0 ? (
                <p className="text-xs text-slate-500">No open or locked markets.</p>
              ) : (
                unsettled.map(({ match, markets }) => (
                  <section key={match.id}>
                    <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {matchLabel(match.teamA, match.teamB)} · {match.status}
                    </h4>
                    <ul className="space-y-1.5">
                      {markets.map((market) => (
                        <li key={market.id} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
                          <p className="text-xs text-slate-300">
                            {market.innings ? `Inns ${market.innings} · ` : ""}
                            {market.question}
                            <span className="ml-1 text-[10px] uppercase text-slate-500">({market.status})</span>
                          </p>
                          <div className="mt-1.5 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => settle(market, "A")}
                              className="flex-1 truncate rounded-md bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                            >
                              {market.options[0].label} wins
                            </button>
                            <button
                              type="button"
                              onClick={() => settle(market, "B")}
                              className="flex-1 truncate rounded-md bg-amber-400/15 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-400/25"
                            >
                              {market.options[1].label} wins
                            </button>
                            <button
                              type="button"
                              onClick={() => settle(market, "VOID")}
                              className="rounded-md bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
                            >
                              Void
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Dev-only control panel, rendered only when NEXT_PUBLIC_USE_MOCK_DATA=true. */
export function AdminSettlementBar() {
  if (!USE_MOCK_DATA) return null;
  return <AdminPanel />;
}
