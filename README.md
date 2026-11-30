# PitchCall · Live Cricket Predictions

A free-to-play social prediction web app. Players use virtual **Game Coins (GC)** to call live cricket outcomes: match winner plus over-by-over markets (runs, wicket, boundary). Game Coins have no cash value and can never be bought, deposited, withdrawn or redeemed.

Stack: Next.js 16 (App Router, Cache Components), TypeScript strict, Tailwind CSS v4, lucide-react, Supabase (`@supabase/ssr`, Postgres RPCs, Realtime, pg_cron).

## Data modes

| `NEXT_PUBLIC_USE_MOCK_DATA` | Behaviour |
| --- | --- |
| `true` (default) | Fully local. A client-side engine (`src/lib/mock`) plays a ball every 3 s, opens/locks/settles markets and keeps the demo wallet in `localStorage`. A **Simulate Match & Settle Market** dev panel lets you resolve any market by hand. |
| `false` | Hooks read Supabase tables, call RPCs and subscribe to Realtime. A pg_cron job in the database plays a ball every 10 s, so the hosted site stays live on its own. |

UI components never touch a backend directly; they use `useLiveMatches`, `useWallet`, `usePredictions`, `useLeaderboard` and friends in `src/hooks`.

## Run locally

```bash
cp .env.example .env.local   # fill in Supabase values if using live mode
npm install
npm run dev
```

## Database

- `supabase/migrations/001_init.sql`: schema, RLS, grants, `place_prediction`, `claim_daily_coins`, `settle_market` (service_role only), `public_leaderboard` view, Realtime publication.
- `supabase/migrations/002_live_simulator.sql`: server-side match engine (private schema) and pg_cron schedules.
- `supabase/seed.sql`: initial slate (AUS vs ENG T20, NZ vs SA ODI, WI vs SL settled, IND vs PAK upcoming).

Security model: clients can only `SELECT` their own wallet, predictions and ledger rows, and have no `INSERT`/`UPDATE`/`DELETE` on wallets, predictions, coin_transactions or markets. Every balance change runs inside a `SECURITY DEFINER` function that locks the wallet row and writes the append-only ledger.

Payouts are parimutuel: `floor(stake / winning_pool × total_pool × 0.95)`. Pools with an empty side, ties and abandoned overs are refunded.

## Geo gating

Set `ENABLE_GEO_BLOCK=true` and `GEO_BLOCKED_COUNTRIES=XX,YY` (ISO codes). `src/proxy.ts` rewrites matching visitors (by `x-vercel-ip-country`) to `/geo-blocked`.
