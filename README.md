# PitchCall · Live Cricket Predictions

A free-to-play social prediction web app. Players use virtual **Game Coins (GC)** to call live cricket outcomes: match winner plus over-by-over markets (runs, wicket, boundary). Game Coins have no cash value and can never be bought, deposited, withdrawn or redeemed.

Stack: Next.js 16 (App Router, Cache Components), TypeScript strict, Tailwind CSS v4, lucide-react, Supabase (`@supabase/ssr`, Postgres RPCs, Realtime, pg_cron).

## Data modes

| `NEXT_PUBLIC_USE_MOCK_DATA` | Behaviour |
| --- | --- |
| `true` | Fully local. A client-side engine (`src/lib/mock`) plays a ball every 3 s, opens/locks/settles markets and keeps the demo wallet in `localStorage`. A **Dev tools** panel lets you resolve any market by hand. |
| `false` | Hooks read Supabase tables, call RPCs and subscribe to Realtime. A pg_cron job in the database plays a ball every 10 s, so the hosted site stays live on its own. |
| unset | Supabase when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set, otherwise the local demo. |

Practice (simulated) matches are only shown to players while no real match is live or upcoming. As soon as real fixtures sync, the Live Center shows real matches only; admins still see and manage both under **Admin → Markets**, and can switch practice matches off entirely in **Admin → Settings**.

UI components never touch a backend directly; they use `useLiveMatches`, `useWallet`, `usePredictions`, `useLeaderboard` and friends in `src/hooks`.

## Accounts and admin panel

Public sign-up is disabled. Admins create every account at `/admin` → **Accounts** with a username, password, role and a custom starting Game Coins balance. Players sign in with that username and password (internally mapped to `<username>@players.pitchcall.app`).

The admin panel (`/admin`, admins only) covers:

- **Overview:** players, coins in wallets and in play, 24h volume, live real/practice matches.
- **Accounts:** create, add/remove Game Coins (logged as `admin_adjustment` with a note), reset password, promote/demote admin, disable/enable, delete.
- **Markets:** settle, void, lock/reopen any market, void a whole match, create custom markets on any match.
- **Activity:** live feed of predictions and the full Game Coins ledger.
- **Settings:** real-data and practice-match switches, refresh interval, CricketData.org API key (stored in Supabase Vault), manual sync.

Admin reads use admin-only RPCs and RLS; account changes use server actions that re-verify the caller with `getUser()` and use the service-role key on the server only.

## Real cricket data

Real fixtures come from [CricketData.org](https://cricketdata.org) (`/v1/currentMatches`). A pg_cron job checks every 30 s and calls the API only when the configured interval has passed (default 15 min ≈ 96 calls/day, inside the free 100/day plan). The database creates a match-winner market for each new real match, adds a first-innings total market for limited-overs games, and settles both from the official score and result text. Over-by-over markets stay on practice matches because the free feed doesn't include ball-by-ball data.

## Run locally

```bash
cp .env.example .env.local   # fill in Supabase values if using live mode
npm install
npm run dev
```

## Database

- `supabase/migrations/001_init.sql`: schema, RLS, grants, `place_prediction`, `claim_daily_coins`, `settle_market` (service_role only), `public_leaderboard` view, Realtime publication.
- `supabase/migrations/002_live_simulator.sql`: server-side match engine (private schema) and pg_cron schedules.
- `supabase/migrations/003_admin_and_real_data.sql`: roles, admin RLS and RPCs, CricketData.org sync via pg_net + Vault.
- `supabase/migrations/004_admin_provisioning.sql`: service-role-only account provisioning with custom starting balance.
- `supabase/seed.sql`: initial slate (AUS vs ENG T20, NZ vs SA ODI, WI vs SL settled, IND vs PAK upcoming).

Security model: clients can only `SELECT` their own wallet, predictions and ledger rows, and have no `INSERT`/`UPDATE`/`DELETE` on wallets, predictions, coin_transactions or markets. Every balance change runs inside a `SECURITY DEFINER` function that locks the wallet row and writes the append-only ledger.

Payouts are parimutuel: `floor(stake / winning_pool × total_pool × 0.95)`. Pools with an empty side, ties and abandoned overs are refunded.

## Geo gating

Set `ENABLE_GEO_BLOCK=true` and `GEO_BLOCKED_COUNTRIES=XX,YY` (ISO codes). `src/proxy.ts` rewrites matching visitors (by `x-vercel-ip-country`) to `/geo-blocked`.
