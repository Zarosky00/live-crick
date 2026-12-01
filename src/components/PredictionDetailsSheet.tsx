"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { useNow } from "@/hooks/useNow";
import { matchHref, navTransition } from "@/lib/navigation";
import { formatDateTime, MARKET_TYPE_LABEL, PREDICTION_LABEL, PREDICTION_TONE, predictionNet, projectedReturn } from "@/lib/predictions";
import { cn, formatGC, formatMultiplier } from "@/lib/utils";
import type { PredictionSlip } from "@/types/cricket";
import { MarketStatusBadge, PoolBar } from "./MarketBits";
import { MatchSummary } from "./MatchSummary";
import { PredictionProgress } from "./PredictionProgress";
import { Badge } from "./ui/badge";
import { Sheet } from "./ui/sheet";

function Figure({ label, value, tone = "text-white" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-zinc-500">{label}</dt>
      <dd className={cn("mt-0.5 truncate font-mono text-[15px] font-semibold tabular-nums", tone)}>{value}</dd>
    </div>
  );
}

/** Everything about one placed prediction, with live market and match context when available. */
export function PredictionDetailsSheet({
  prediction,
  open,
  onClose,
}: {
  prediction: PredictionSlip | undefined;
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { getMarket, getMatch } = useLiveMatches();
  const now = useNow(1000);
  if (!prediction) return null;

  const p = prediction;
  const market = getMarket(p.marketId);
  const match = p.matchId ? getMatch(p.matchId) : undefined;
  const projected = projectedReturn(p, market);
  const net = predictionNet(p);
  const option = market?.options[p.selectedOption === "A" ? 0 : 1];
  const href = match ? matchHref(match.id) : "/";
  const onMatchPage = pathname === href;

  let returnLabel = "Est. return";
  let returnValue = projected !== null ? formatGC(projected) : "–";
  let returnTone = "text-white";
  if (p.status === "won") {
    returnLabel = "Paid";
    returnValue = formatGC(p.payout);
    returnTone = "text-accent";
  } else if (p.status === "lost") {
    returnLabel = "Paid";
    returnValue = "0";
    returnTone = "text-zinc-500";
  } else if (p.status === "refunded") {
    returnLabel = "Refunded";
    returnValue = formatGC(p.payout);
    returnTone = "text-zinc-300";
  }

  const odds =
    p.status === "pending"
      ? formatMultiplier(option?.multiplier ?? null)
      : p.status === "won" && p.stake > 0
        ? formatMultiplier(p.payout / p.stake)
        : "–";

  const netValue =
    p.status === "pending"
      ? projected !== null
        ? `+${formatGC(projected - p.stake)}`
        : "–"
      : `${net > 0 ? "+" : ""}${formatGC(net)}`;
  const netTone =
    p.status === "pending" ? "text-zinc-300" : net > 0 ? "text-accent" : net < 0 ? "text-negative" : "text-zinc-300";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={p.question}
      eyebrow={`${p.matchLabel} · ${formatDateTime(p.createdAt)}`}
      size="md"
      footer={
        onMatchPage ? undefined : (
          <Link
            href={href}
            transitionTypes={navTransition(pathname, href)}
            onClick={onClose}
            className="pressable flex h-12 w-full items-center justify-center rounded-2xl bg-white/[0.06] text-[15px] font-semibold text-white ring-1 ring-inset ring-white/10 hover:bg-white/10"
          >
            {match ? "Open match" : "Live matches"}
          </Link>
        )
      }
    >
      <div className="space-y-5 pt-1">
        <section className="well p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-500">Your pick</p>
              <p className="mt-0.5 truncate text-xl font-semibold tracking-tight text-white">{p.optionLabel}</p>
            </div>
            <Badge tone={PREDICTION_TONE[p.status]}>{PREDICTION_LABEL[p.status]}</Badge>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3.5 min-[360px]:grid-cols-4">
            <Figure label="Stake" value={formatGC(p.stake)} />
            <Figure label={returnLabel} value={returnValue} tone={returnTone} />
            <Figure label="Odds" value={odds} tone="text-zinc-300" />
            <Figure label="Net" value={netValue} tone={netTone} />
          </dl>
          <PredictionProgress prediction={p} market={market} now={now} detailed className="mt-4 border-t border-line pt-4" />
        </section>

        {market ? (
          <section>
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <h3 className="eyebrow">{MARKET_TYPE_LABEL[market.type]}</h3>
              <MarketStatusBadge market={market} now={now} />
            </div>
            <div className="well p-4">
              <div className="grid grid-cols-2 gap-3">
                {market.options.map((o) => (
                  <div key={o.key} className={cn("min-w-0", o.key === "B" && "text-right")}>
                    <p className={cn("truncate text-xs", o.key === p.selectedOption ? "text-white" : "text-zinc-500")}>{o.label}</p>
                    <p
                      className={cn(
                        "mt-0.5 font-mono text-base font-semibold tabular-nums",
                        o.key === p.selectedOption ? "text-white" : "text-zinc-400",
                      )}
                    >
                      {formatMultiplier(o.multiplier)}
                    </p>
                  </div>
                ))}
              </div>
              <PoolBar market={market} highlight={p.selectedOption} labels className="mt-3" />
            </div>
          </section>
        ) : null}

        {match ? <MatchSummary match={match} onNavigate={onClose} /> : null}
      </div>
    </Sheet>
  );
}
