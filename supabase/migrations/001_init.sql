-- =============================================================================
-- PitchCall · 001_init.sql
-- Free-to-play social cricket prediction game played with virtual Game Coins (GC).
-- Game Coins have no cash value: there are no deposits, withdrawals or redemptions.
--
-- Security model
--   * Clients can only READ their own wallet, predictions and ledger rows.
--   * Clients have ZERO direct INSERT / UPDATE / DELETE on wallets, predictions,
--     coin_transactions and markets. Every balance change goes through an atomic
--     SECURITY DEFINER function that also writes the append-only ledger.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.match_status as enum ('upcoming', 'live', 'completed');
create type public.market_type as enum ('match_winner', 'over_runs', 'over_wicket', 'over_boundary');
create type public.market_status as enum ('open', 'locked', 'settled', 'void');
create type public.prediction_status as enum ('pending', 'won', 'lost', 'refunded');
create type public.coin_transaction_type as enum ('signup_bonus', 'daily_claim', 'bet_stake', 'bet_win', 'bet_refund');

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 32),
  avatar_url text,
  created_at timestamptz not null default now()
);
comment on table public.profiles is 'Public player profile shown on the leaderboard.';

create table public.wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  last_daily_claim_at timestamptz,
  updated_at timestamptz not null default now()
);
comment on table public.wallets is 'Game Coins balance per player. Mutated only by SECURITY DEFINER functions.';

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  external_match_id text unique,
  series_name text not null,
  team_a text not null,
  team_b text not null,
  format text not null check (format in ('T20', 'ODI')),
  status public.match_status not null default 'upcoming',
  score_json jsonb not null default '{}'::jsonb,
  starts_at timestamptz not null,
  updated_at timestamptz not null default now(),
  check (team_a <> team_b)
);
create index matches_status_starts_at_idx on public.matches (status, starts_at);

create table public.markets (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  question text not null,
  market_type public.market_type not null,
  option_a_label text not null,
  option_b_label text not null,
  pool_a bigint not null default 0 check (pool_a >= 0),
  pool_b bigint not null default 0 check (pool_b >= 0),
  status public.market_status not null default 'open',
  winning_option text check (winning_option in ('A', 'B')),
  innings smallint check (innings in (1, 2)),
  over_number smallint check (over_number > 0),
  threshold smallint,
  locks_at timestamptz not null,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
create index markets_match_id_status_idx on public.markets (match_id, status);
create index markets_status_idx on public.markets (status) where status in ('open', 'locked');
create unique index markets_over_unique_idx
  on public.markets (match_id, market_type, innings, over_number)
  where over_number is not null;

create table public.predictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  market_id uuid not null references public.markets (id) on delete cascade,
  selected_option text not null check (selected_option in ('A', 'B')),
  stake bigint not null check (stake > 0),
  payout bigint not null default 0 check (payout >= 0),
  status public.prediction_status not null default 'pending',
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index predictions_user_id_created_at_idx on public.predictions (user_id, created_at desc);
create index predictions_market_id_status_idx on public.predictions (market_id, status);

create table public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type public.coin_transaction_type not null,
  amount bigint not null,
  balance_after bigint not null check (balance_after >= 0),
  reference_id uuid,
  created_at timestamptz not null default now()
);
comment on table public.coin_transactions is 'Append-only Game Coins ledger. Signed amounts: stakes are negative.';
create index coin_transactions_user_id_created_at_idx on public.coin_transactions (user_id, created_at desc);

-- Append-only guard: rows can never be edited, and only removed when the owning
-- auth user is deleted (ON DELETE CASCADE).
create or replace function private.guard_coin_ledger()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'coin_transactions is append-only';
  end if;
  if exists (select 1 from auth.users u where u.id = old.user_id) then
    raise exception 'coin_transactions is append-only';
  end if;
  return old;
end;
$$;

create trigger coin_transactions_append_only
  before update or delete on public.coin_transactions
  for each row execute function private.guard_coin_ledger();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.matches enable row level security;
alter table public.markets enable row level security;
alter table public.predictions enable row level security;
alter table public.coin_transactions enable row level security;

-- Belt and braces: strip write privileges from API roles entirely, then grant
-- only what the app needs. RLS below still filters which rows are visible.
revoke insert, update, delete, truncate on public.wallets, public.predictions,
  public.coin_transactions, public.markets, public.matches from anon, authenticated;
revoke insert, update, delete, truncate on public.profiles from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant select on public.matches, public.markets, public.profiles to anon, authenticated;
grant select on public.wallets, public.predictions, public.coin_transactions to authenticated;
grant update (username, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles, public.wallets, public.matches,
  public.markets, public.predictions, public.coin_transactions to service_role;

create policy "Profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "Players can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Players can read their own wallet"
  on public.wallets for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Players can read their own predictions"
  on public.predictions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Players can read their own ledger"
  on public.coin_transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Matches are publicly readable"
  on public.matches for select
  to anon, authenticated
  using (true);

create policy "Markets are publicly readable"
  on public.markets for select
  to anon, authenticated
  using (true);

-- -----------------------------------------------------------------------------
-- New player bootstrap: profile + wallet with 1000 starter Game Coins
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_username text;
begin
  v_base := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''), '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(v_base) < 3 then
    v_base := case when new.is_anonymous then 'guest' else 'player' end;
  end if;
  v_base := left(v_base, 20);
  v_username := v_base;

  if v_base in ('guest', 'player')
     or exists (select 1 from public.profiles p where p.username = v_username) then
    v_username := v_base || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  insert into public.profiles (id, username, avatar_url)
  values (new.id, v_username, new.raw_user_meta_data ->> 'avatar_url');

  insert into public.wallets (user_id, balance) values (new.id, 1000);

  insert into public.coin_transactions (user_id, type, amount, balance_after)
  values (new.id, 'signup_bonus', 1000, 1000);

  return new;
end;
$$;
revoke execute on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- RPC: place_prediction
-- -----------------------------------------------------------------------------
create or replace function public.place_prediction(p_market_id uuid, p_option text, p_stake bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_market public.markets%rowtype;
  v_balance bigint;
  v_prediction_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to place a prediction' using errcode = '28000';
  end if;
  if p_option is null or p_option not in ('A', 'B') then
    raise exception 'Invalid option' using errcode = '22023';
  end if;
  if p_stake is null or p_stake <= 0 then
    raise exception 'Stake must be greater than zero' using errcode = '22023';
  end if;
  if p_stake > 1000000 then
    raise exception 'Stake exceeds the 1,000,000 GC limit' using errcode = '22023';
  end if;

  -- Lock order everywhere: market row first, then wallet rows.
  select * into v_market from public.markets m where m.id = p_market_id for update;
  if not found then
    raise exception 'Market not found' using errcode = 'P0002';
  end if;
  if v_market.status <> 'open' or now() >= v_market.locks_at then
    raise exception 'Market is locked' using errcode = 'P0001';
  end if;

  select w.balance into v_balance from public.wallets w where w.user_id = v_user_id for update;
  if not found then
    raise exception 'Wallet not found' using errcode = 'P0002';
  end if;
  if v_balance < p_stake then
    raise exception 'Insufficient Game Coins' using errcode = 'P0001';
  end if;

  update public.wallets
     set balance = balance - p_stake, updated_at = now()
   where user_id = v_user_id
  returning balance into v_balance;

  update public.markets
     set pool_a = pool_a + case when p_option = 'A' then p_stake else 0 end,
         pool_b = pool_b + case when p_option = 'B' then p_stake else 0 end
   where id = p_market_id;

  insert into public.predictions (user_id, market_id, selected_option, stake)
  values (v_user_id, p_market_id, p_option, p_stake)
  returning id into v_prediction_id;

  insert into public.coin_transactions (user_id, type, amount, balance_after, reference_id)
  values (v_user_id, 'bet_stake', -p_stake, v_balance, v_prediction_id);

  return jsonb_build_object('prediction_id', v_prediction_id, 'balance', v_balance);
end;
$$;
revoke execute on function public.place_prediction(uuid, text, bigint) from public, anon;
grant execute on function public.place_prediction(uuid, text, bigint) to authenticated;

-- -----------------------------------------------------------------------------
-- RPC: claim_daily_coins (+500 GC every 24 hours)
-- -----------------------------------------------------------------------------
create or replace function public.claim_daily_coins()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_last timestamptz;
  v_balance bigint;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Sign in to claim daily Game Coins' using errcode = '28000';
  end if;

  select w.last_daily_claim_at into v_last
    from public.wallets w
   where w.user_id = v_user_id
     for update;
  if not found then
    raise exception 'Wallet not found' using errcode = 'P0002';
  end if;

  if v_last is not null and v_last + interval '24 hours' > v_now then
    raise exception 'Daily Game Coins already claimed'
      using errcode = 'P0001',
            hint = to_char((v_last + interval '24 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  end if;

  update public.wallets
     set balance = balance + 500, last_daily_claim_at = v_now, updated_at = v_now
   where user_id = v_user_id
  returning balance into v_balance;

  insert into public.coin_transactions (user_id, type, amount, balance_after)
  values (v_user_id, 'daily_claim', 500, v_balance);

  return jsonb_build_object(
    'balance', v_balance,
    'claimed_at', v_now,
    'next_claim_at', v_now + interval '24 hours'
  );
end;
$$;
revoke execute on function public.claim_daily_coins() from public, anon;
grant execute on function public.claim_daily_coins() to authenticated;

-- -----------------------------------------------------------------------------
-- RPC: settle_market (service_role only)
--   payout = floor((stake / winning_pool) * total_pool * 0.95)
--   p_winning_option: 'A' | 'B' | 'VOID'. If either side has an empty pool, or the
--   market is voided, every pending stake is refunded.
-- -----------------------------------------------------------------------------
create or replace function public.settle_market(p_market_id uuid, p_winning_option text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_market public.markets%rowtype;
  v_total bigint;
  v_winning_pool bigint;
  v_refund boolean;
  v_prediction record;
  v_payout bigint;
  v_balance bigint;
  v_winners int := 0;
  v_losers int := 0;
  v_refunds int := 0;
  v_paid bigint := 0;
begin
  if p_winning_option is null or p_winning_option not in ('A', 'B', 'VOID') then
    raise exception 'Winning option must be A, B or VOID' using errcode = '22023';
  end if;

  select * into v_market from public.markets m where m.id = p_market_id for update;
  if not found then
    raise exception 'Market not found' using errcode = 'P0002';
  end if;
  if v_market.status in ('settled', 'void') then
    raise exception 'Market already settled' using errcode = 'P0001';
  end if;

  v_total := v_market.pool_a + v_market.pool_b;
  v_winning_pool := case p_winning_option
                      when 'A' then v_market.pool_a
                      when 'B' then v_market.pool_b
                      else 0
                    end;
  v_refund := p_winning_option = 'VOID' or v_winning_pool = 0 or v_winning_pool = v_total;

  for v_prediction in
    select p.id, p.user_id, p.selected_option, p.stake
      from public.predictions p
     where p.market_id = p_market_id and p.status = 'pending'
     order by p.user_id, p.id
       for update
  loop
    if v_refund then
      update public.wallets
         set balance = balance + v_prediction.stake, updated_at = now()
       where user_id = v_prediction.user_id
      returning balance into v_balance;

      update public.predictions
         set status = 'refunded', payout = v_prediction.stake, settled_at = now()
       where id = v_prediction.id;

      insert into public.coin_transactions (user_id, type, amount, balance_after, reference_id)
      values (v_prediction.user_id, 'bet_refund', v_prediction.stake, v_balance, v_prediction.id);

      v_refunds := v_refunds + 1;
      v_paid := v_paid + v_prediction.stake;
    elsif v_prediction.selected_option = p_winning_option then
      v_payout := floor((v_prediction.stake::numeric / v_winning_pool) * v_total * 0.95)::bigint;

      update public.wallets
         set balance = balance + v_payout, updated_at = now()
       where user_id = v_prediction.user_id
      returning balance into v_balance;

      update public.predictions
         set status = 'won', payout = v_payout, settled_at = now()
       where id = v_prediction.id;

      if v_payout > 0 then
        insert into public.coin_transactions (user_id, type, amount, balance_after, reference_id)
        values (v_prediction.user_id, 'bet_win', v_payout, v_balance, v_prediction.id);
      end if;

      v_winners := v_winners + 1;
      v_paid := v_paid + v_payout;
    else
      update public.predictions
         set status = 'lost', payout = 0, settled_at = now()
       where id = v_prediction.id;
      v_losers := v_losers + 1;
    end if;
  end loop;

  update public.markets
     set status = case when v_refund then 'void'::public.market_status else 'settled'::public.market_status end,
         winning_option = case when p_winning_option = 'VOID' then null else p_winning_option end,
         settled_at = now()
   where id = p_market_id;

  return jsonb_build_object(
    'market_id', p_market_id,
    'status', case when v_refund then 'void' else 'settled' end,
    'winners', v_winners,
    'losers', v_losers,
    'refunds', v_refunds,
    'paid_out', v_paid
  );
end;
$$;
revoke execute on function public.settle_market(uuid, text) from public, anon, authenticated;
grant execute on function public.settle_market(uuid, text) to service_role;

-- -----------------------------------------------------------------------------
-- Public leaderboard (safe projection: no emails, no ledger detail)
-- -----------------------------------------------------------------------------
create or replace function private.public_leaderboard_rows()
returns table (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  balance bigint,
  total_predictions bigint,
  wins bigint,
  losses bigint,
  win_rate numeric,
  current_streak bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with settled as (
    select p.user_id,
           p.status,
           row_number() over (partition by p.user_id order by p.settled_at desc nulls last, p.created_at desc) as rn
      from public.predictions p
     where p.status in ('won', 'lost')
  ),
  stats as (
    select s.user_id,
           count(*) filter (where s.status = 'won') as wins,
           count(*) filter (where s.status = 'lost') as losses,
           coalesce(min(s.rn) filter (where s.status = 'lost') - 1, count(*)) as current_streak
      from settled s
     group by s.user_id
  ),
  totals as (
    select p.user_id, count(*) as total_predictions
      from public.predictions p
     group by p.user_id
  )
  select rank() over (order by w.balance desc, pr.created_at asc) as rank,
         w.user_id,
         pr.username,
         pr.avatar_url,
         w.balance,
         coalesce(t.total_predictions, 0) as total_predictions,
         coalesce(st.wins, 0) as wins,
         coalesce(st.losses, 0) as losses,
         case when coalesce(st.wins, 0) + coalesce(st.losses, 0) = 0 then 0
              else round(st.wins::numeric * 100 / (st.wins + st.losses), 1)
         end as win_rate,
         coalesce(st.current_streak, 0) as current_streak
    from public.wallets w
    join public.profiles pr on pr.id = w.user_id
    left join stats st on st.user_id = w.user_id
    left join totals t on t.user_id = w.user_id
   order by w.balance desc, pr.created_at asc
   limit 100;
$$;
revoke execute on function private.public_leaderboard_rows() from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.public_leaderboard_rows() to anon, authenticated;

create view public.public_leaderboard
with (security_invoker = true)
as select * from private.public_leaderboard_rows();

revoke all on public.public_leaderboard from anon, authenticated;
grant select on public.public_leaderboard to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Realtime
-- -----------------------------------------------------------------------------
-- matches + markets drive the live feed; wallets + predictions are filtered by
-- RLS so each player only receives their own balance and slip updates.
alter publication supabase_realtime add table public.matches, public.markets, public.wallets, public.predictions;
