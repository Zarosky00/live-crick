"use client";

import { useState } from "react";
import { FlaskConical, Pause, Play, RotateCcw, StepForward } from "lucide-react";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useMockAdmin } from "@/hooks/useMockAdmin";
import { useToast } from "@/hooks/useToast";
import { USE_MOCK_DATA } from "@/lib/config";
import { matchLabel } from "@/lib/teams";
import { errorMessage, formatGC } from "@/lib/utils";
import type { WinningChoice } from "@/lib/mock/engine";
import type { PredictionMarket } from "@/types/cricket";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";

function DevTools() {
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
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Dev tools"
        title="Dev tools"
        className="pressable fixed bottom-[calc(var(--tabbar-h)+0.75rem)] left-3 z-30 flex size-10 items-center justify-center gap-2 rounded-full bg-panel-2/90 text-xs font-medium text-zinc-400 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.9)] ring-1 ring-inset ring-white/10 backdrop-blur-xl hover:text-white lg:bottom-5 lg:left-5 lg:w-auto lg:px-3.5"
      >
        <FlaskConical className="size-4" aria-hidden />
        <span className="hidden lg:inline">Dev tools</span>
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Simulate & settle"
        eyebrow="Demo only"
        icon={<FlaskConical className="size-4 text-zinc-400" />}
        size="lg"
      >
        <div className="space-y-5 pt-1">
          <div className="grid grid-cols-3 gap-2">
            <Button size="sm" variant="secondary" onClick={() => admin.setPaused(!admin.paused)}>
              {admin.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              {admin.paused ? "Resume" : "Pause"}
            </Button>
            <Button size="sm" variant="secondary" onClick={admin.playNextBall}>
              <StepForward className="size-3.5" /> Next ball
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                admin.reset();
                toast({ variant: "info", title: "Demo reset", description: "Wallet, slip history and matches restored." });
              }}
            >
              <RotateCcw className="size-3.5" /> Reset
            </Button>
          </div>

          {unsettled.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">No open or locked markets.</p>
          ) : (
            unsettled.map(({ match, markets }) => (
              <section key={match.id}>
                <h4 className="eyebrow mb-2">
                  {matchLabel(match.teamA, match.teamB)} · {match.status}
                </h4>
                <ul className="space-y-2">
                  {markets.map((market) => (
                    <li key={market.id} className="well p-3">
                      <p className="text-[13px] text-zinc-200">
                        {market.innings ? <span className="text-zinc-500">Inns {market.innings} · </span> : null}
                        {market.question}
                        <span className="ml-1.5 text-[10px] uppercase text-zinc-500">{market.status}</span>
                      </p>
                      <div className="mt-2.5 grid grid-cols-[1fr_1fr_auto] gap-2">
                        <button
                          type="button"
                          onClick={() => settle(market, "A")}
                          className="pressable h-9 truncate rounded-xl bg-white/[0.06] px-2 text-xs font-semibold text-zinc-100 hover:bg-white/10"
                        >
                          {market.options[0].label} wins
                        </button>
                        <button
                          type="button"
                          onClick={() => settle(market, "B")}
                          className="pressable h-9 truncate rounded-xl bg-white/[0.06] px-2 text-xs font-semibold text-zinc-100 hover:bg-white/10"
                        >
                          {market.options[1].label} wins
                        </button>
                        <button
                          type="button"
                          onClick={() => settle(market, "VOID")}
                          className="pressable h-9 rounded-xl bg-white/5 px-3 text-xs font-semibold text-zinc-300 hover:bg-white/10"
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
      </Sheet>
    </>
  );
}

/** Dev-only control panel, rendered only when NEXT_PUBLIC_USE_MOCK_DATA=true. */
export function AdminSettlementBar() {
  if (!USE_MOCK_DATA) return null;
  return <DevTools />;
}
