-- =============================================================================
-- PitchCall · 003_admin_and_real_data.sql
--   * Admin-issued accounts only (public sign-up disabled in Auth settings).
--   * Player roles, account disabling, custom starting Game Coins.
--   * Admin RLS read access + admin RPCs (balance adjustments, market control).
--   * Real cricket data from CricketData.org (api.cricapi.com) via pg_net,
--     with the API key stored in Supabase Vault.
-- =============================================================================

create extension if not exists pg_net with schema extensions;

-- -----------------------------------------------------------------------------
-- Enum / column changes
-- -----------------------------------------------------------------------------
alter type public.coin_transaction_type add value if not exists 'admin_adjustment';
alter type public.market_type add value if not exists 'innings_total';
alter type public.market_type add value if not exists 'custom';

alter table public.profiles
  add column if not exists role text not null default 'player' check (role in ('player', 'admin')),
  add column if not exists is_disabled boolean not null default false;

alter table public.coin_transactions
  add column if not exists note text check (char_length(note) <= 200),
  add column if not exists created_by uuid references auth.users (id) on delete set null;

alter table public.matches drop constraint if exists matches_format_check;
alter table public.matches
  add constraint matches_format_check check (format in ('T20', 'ODI', 'TEST', 'T10', 'OTHER'));
alter table public.matches
  add column if not exists source text not null default 'simulated' check (source in ('simulated', 'cricapi', 'manual')),
  add column if not exists venue text;
create index if not exists matches_source_status_idx on public.matches (source, status);

-- -----------------------------------------------------------------------------
-- App settings (single row, private)
-- -----------------------------------------------------------------------------
create table if not exists private.app_settings (
  id boolean primary key default true check (id),
  sim_enabled boolean not null default true,
  real_data_enabled boolean not null default true,
  sync_interval_minutes int not null default 15 check (sync_interval_minutes between 1 and 1440),
  last_sync_at timestamptz,
  last_sync_status text,
  last_sync_message text,
  api_hits_today int,
  api_hits_limit int,
  pending_request_id bigint,
  updated_at timestamptz not null default now()
);
alter table private.app_settings enable row level security;
insert into private.app_settings (id) values (true) on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Admin check
-- -----------------------------------------------------------------------------
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.role = 'admin' and not p.is_disabled
  );
$$;

create or replace function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- New user bootstrap: username, role and starting balance come from
-- app_metadata, which only the service role (admin server actions) can set.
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
  v_role text;
  v_balance bigint;
begin
  v_base := lower(regexp_replace(
    coalesce(new.raw_app_meta_data ->> 'username', new.raw_user_meta_data ->> 'username', ''),
    '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(v_base) < 3 then
    v_base := case when new.is_anonymous then 'guest' else 'player' end;
  end if;
  v_base := left(v_base, 20);
  v_username := v_base;
  if v_base in ('guest', 'player')
     or exists (select 1 from public.profiles p where p.username = v_username) then
    v_username := v_base || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  v_role := case when new.raw_app_meta_data ->> 'role' = 'admin' then 'admin' else 'player' end;

  begin
    v_balance := coalesce(nullif(new.raw_app_meta_data ->> 'starting_balance', '')::bigint, 1000);
  exception when others then
    v_balance := 1000;
  end;
  v_balance := least(greatest(v_balance, 0), 100000000);

  insert into public.profiles (id, username, avatar_url, role)
  values (new.id, v_username, new.raw_user_meta_data ->> 'avatar_url', v_role);

  insert into public.wallets (user_id, balance) values (new.id, v_balance);

  if v_balance > 0 then
    insert into public.coin_transactions (user_id, type, amount, balance_after, note)
    values (new.id, 'signup_bonus', v_balance, v_balance, 'Starting Game Coins');
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Disabled accounts cannot play
-- -----------------------------------------------------------------------------
create or replace function private.require_active_player()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_disabled) then
    raise exception 'This account has been disabled' using errcode = '42501';
  end if;
end;
$$;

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
  perform private.require_active_player();
  if p_option is null or p_option not in ('A', 'B') then
    raise exception 'Invalid option' using errcode = '22023';
  end if;
  if p_stake is null or p_stake <= 0 then
    raise exception 'Stake must be greater than zero' using errcode = '22023';
  end if;
  if p_stake > 1000000 then
    raise exception 'Stake exceeds the 1,000,000 GC limit' using errcode = '22023';
  end if;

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
  perform private.require_active_player();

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

  return jsonb_build_object('balance', v_balance, 'claimed_at', v_now, 'next_claim_at', v_now + interval '24 hours');
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS: players read their own rows, admins read everything
-- -----------------------------------------------------------------------------
drop policy if exists "Players can read their own wallet" on public.wallets;
drop policy if exists "Players can read their own predictions" on public.predictions;
drop policy if exists "Players can read their own ledger" on public.coin_transactions;
drop policy if exists "Players read own wallet, admins read all" on public.wallets;
drop policy if exists "Players read own predictions, admins read all" on public.predictions;
drop policy if exists "Players read own ledger, admins read all" on public.coin_transactions;

create policy "Players read own wallet, admins read all"
  on public.wallets for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy "Players read own predictions, admins read all"
  on public.predictions for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy "Players read own ledger, admins read all"
  on public.coin_transactions for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

-- Profile edits: username/avatar only, never role or is_disabled.
revoke update on public.profiles from authenticated;
grant update (username, avatar_url) on public.profiles to authenticated;

-- Leaderboard: players only, disabled accounts hidden.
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
   where pr.role = 'player' and not pr.is_disabled
   order by w.balance desc, pr.created_at asc
   limit 100;
$$;

-- -----------------------------------------------------------------------------
-- Admin RPCs
-- -----------------------------------------------------------------------------
create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'players', (select count(*) from public.profiles where role = 'player'),
    'admins', (select count(*) from public.profiles where role = 'admin'),
    'disabled', (select count(*) from public.profiles where is_disabled),
    'coins_in_wallets', (select coalesce(sum(balance), 0) from public.wallets),
    'coins_in_play', (select coalesce(sum(stake), 0) from public.predictions where status = 'pending'),
    'pending_predictions', (select count(*) from public.predictions where status = 'pending'),
    'predictions_24h', (select count(*) from public.predictions where created_at > now() - interval '24 hours'),
    'staked_24h', (select coalesce(sum(stake), 0) from public.predictions where created_at > now() - interval '24 hours'),
    'paid_out_24h', (select coalesce(sum(amount), 0) from public.coin_transactions
                       where type in ('bet_win', 'bet_refund') and created_at > now() - interval '24 hours'),
    'open_markets', (select count(*) from public.markets where status = 'open'),
    'locked_markets', (select count(*) from public.markets where status = 'locked'),
    'live_real', (select count(*) from public.matches where source = 'cricapi' and status = 'live'),
    'live_practice', (select count(*) from public.matches where source = 'simulated' and status = 'live'),
    'upcoming', (select count(*) from public.matches where status = 'upcoming')
  );
end;
$$;

create or replace function public.admin_list_players()
returns table (
  user_id uuid,
  username text,
  role text,
  is_disabled boolean,
  balance bigint,
  last_daily_claim_at timestamptz,
  total_predictions bigint,
  pending_predictions bigint,
  wins bigint,
  losses bigint,
  in_play bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select pr.id,
         pr.username,
         pr.role,
         pr.is_disabled,
         coalesce(w.balance, 0),
         w.last_daily_claim_at,
         count(p.id),
         count(p.id) filter (where p.status = 'pending'),
         count(p.id) filter (where p.status = 'won'),
         count(p.id) filter (where p.status = 'lost'),
         coalesce(sum(p.stake) filter (where p.status = 'pending'), 0)::bigint,
         pr.created_at
    from public.profiles pr
    left join public.wallets w on w.user_id = pr.id
    left join public.predictions p on p.user_id = pr.id
   group by pr.id, w.balance, w.last_daily_claim_at
   order by pr.role desc, coalesce(w.balance, 0) desc;
end;
$$;

create or replace function public.admin_recent_predictions(p_limit int default 50)
returns table (
  id uuid,
  created_at timestamptz,
  username text,
  match_label text,
  question text,
  option_label text,
  stake bigint,
  payout bigint,
  status public.prediction_status
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select p.id, p.created_at, pr.username,
         m.team_a || ' vs ' || m.team_b,
         mk.question,
         case when p.selected_option = 'A' then mk.option_a_label else mk.option_b_label end,
         p.stake, p.payout, p.status
    from public.predictions p
    join public.profiles pr on pr.id = p.user_id
    join public.markets mk on mk.id = p.market_id
    join public.matches m on m.id = mk.match_id
   order by p.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 500);
end;
$$;

create or replace function public.admin_recent_transactions(p_limit int default 50)
returns table (
  id uuid,
  created_at timestamptz,
  username text,
  type public.coin_transaction_type,
  amount bigint,
  balance_after bigint,
  note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select t.id, t.created_at, pr.username, t.type, t.amount, t.balance_after, t.note
    from public.coin_transactions t
    join public.profiles pr on pr.id = t.user_id
   order by t.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 500);
end;
$$;

create or replace function public.admin_adjust_balance(p_user_id uuid, p_amount bigint, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance bigint;
begin
  perform private.require_admin();
  if p_amount is null or p_amount = 0 then
    raise exception 'Amount must be non-zero' using errcode = '22023';
  end if;
  if abs(p_amount) > 100000000 then
    raise exception 'Adjustment exceeds 100,000,000 GC' using errcode = '22023';
  end if;

  select balance into v_balance from public.wallets where user_id = p_user_id for update;
  if not found then
    raise exception 'Wallet not found' using errcode = 'P0002';
  end if;
  if v_balance + p_amount < 0 then
    raise exception 'Balance cannot go below zero (current %)', v_balance using errcode = 'P0001';
  end if;

  update public.wallets set balance = balance + p_amount, updated_at = now()
   where user_id = p_user_id
  returning balance into v_balance;

  insert into public.coin_transactions (user_id, type, amount, balance_after, note, created_by)
  values (p_user_id, 'admin_adjustment', p_amount, v_balance, left(nullif(trim(p_note), ''), 200), auth.uid());

  return jsonb_build_object('balance', v_balance);
end;
$$;

create or replace function public.admin_settle_market(p_market_id uuid, p_winning_option text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return public.settle_market(p_market_id, p_winning_option);
end;
$$;

create or replace function public.admin_set_market_status(p_market_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.market_status;
begin
  perform private.require_admin();
  if p_status not in ('open', 'locked') then
    raise exception 'Status must be open or locked' using errcode = '22023';
  end if;
  select status into v_status from public.markets where id = p_market_id for update;
  if not found then
    raise exception 'Market not found' using errcode = 'P0002';
  end if;
  if v_status in ('settled', 'void') then
    raise exception 'Market is already settled' using errcode = 'P0001';
  end if;
  update public.markets
     set status = p_status::public.market_status,
         locks_at = case when p_status = 'open' and locks_at <= now() then now() + interval '1 hour' else locks_at end
   where id = p_market_id;
end;
$$;

create or replace function public.admin_create_market(
  p_match_id uuid,
  p_question text,
  p_option_a text,
  p_option_b text,
  p_locks_at timestamptz,
  p_house_liquidity bigint default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_half bigint := greatest(coalesce(p_house_liquidity, 0), 0) / 2;
begin
  perform private.require_admin();
  if not exists (select 1 from public.matches where id = p_match_id) then
    raise exception 'Match not found' using errcode = 'P0002';
  end if;
  if char_length(trim(coalesce(p_question, ''))) < 5 then
    raise exception 'Question is too short' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_option_a, ''))) = 0 or char_length(trim(coalesce(p_option_b, ''))) = 0 then
    raise exception 'Both options need a label' using errcode = '22023';
  end if;
  if p_locks_at is null or p_locks_at <= now() then
    raise exception 'Lock time must be in the future' using errcode = '22023';
  end if;
  if v_half > 1000000 then
    raise exception 'House liquidity is capped at 2,000,000 GC' using errcode = '22023';
  end if;

  insert into public.markets (match_id, question, market_type, option_a_label, option_b_label, pool_a, pool_b, locks_at)
  values (p_match_id, left(trim(p_question), 140), 'custom', left(trim(p_option_a), 40), left(trim(p_option_b), 40), v_half, v_half, p_locks_at)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_void_match(p_match_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count int := 0;
begin
  perform private.require_admin();
  for v_id in
    select id from public.markets where match_id = p_match_id and status in ('open', 'locked')
  loop
    perform public.settle_market(v_id, 'VOID');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Close every running practice match (refunding open stakes).
create or replace function private.sim_close_practice()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_match uuid;
  v_market uuid;
begin
  for v_match in
    select id from public.matches where source = 'simulated' and status in ('upcoming', 'live')
  loop
    for v_market in
      select id from public.markets where match_id = v_match and status in ('open', 'locked')
    loop
      perform public.settle_market(v_market, 'VOID');
    end loop;
    update public.matches
       set status = 'completed',
           score_json = score_json || jsonb_build_object('result', 'Practice match closed by admin'),
           updated_at = now()
     where id = v_match;
  end loop;
end;
$$;

create or replace function public.admin_get_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings private.app_settings%rowtype;
begin
  perform private.require_admin();
  select * into v_settings from private.app_settings where id;
  return jsonb_build_object(
    'sim_enabled', v_settings.sim_enabled,
    'real_data_enabled', v_settings.real_data_enabled,
    'sync_interval_minutes', v_settings.sync_interval_minutes,
    'last_sync_at', v_settings.last_sync_at,
    'last_sync_status', v_settings.last_sync_status,
    'last_sync_message', v_settings.last_sync_message,
    'api_hits_today', v_settings.api_hits_today,
    'api_hits_limit', v_settings.api_hits_limit,
    'has_api_key', exists (select 1 from vault.secrets where name = 'cricapi_key')
  );
end;
$$;

create or replace function public.admin_update_settings(
  p_sim_enabled boolean,
  p_real_data_enabled boolean,
  p_sync_interval_minutes int
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was_sim boolean;
begin
  perform private.require_admin();
  if p_sync_interval_minutes is null or p_sync_interval_minutes not between 1 and 1440 then
    raise exception 'Sync interval must be 1–1440 minutes' using errcode = '22023';
  end if;
  select sim_enabled into v_was_sim from private.app_settings where id for update;
  update private.app_settings
     set sim_enabled = coalesce(p_sim_enabled, sim_enabled),
         real_data_enabled = coalesce(p_real_data_enabled, real_data_enabled),
         sync_interval_minutes = p_sync_interval_minutes,
         updated_at = now()
   where id;
  if v_was_sim and p_sim_enabled is false then
    perform private.sim_close_practice();
  end if;
  return public.admin_get_settings();
end;
$$;

create or replace function public.admin_set_cricket_api_key(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_key text := trim(coalesce(p_key, ''));
begin
  perform private.require_admin();
  if v_key !~ '^[A-Za-z0-9-]{20,80}$' then
    raise exception 'That does not look like a CricketData.org API key' using errcode = '22023';
  end if;
  select id into v_id from vault.secrets where name = 'cricapi_key';
  if v_id is null then
    perform vault.create_secret(v_key, 'cricapi_key', 'CricketData.org API key for live match sync');
  else
    perform vault.update_secret(v_id, v_key);
  end if;
  update private.app_settings set last_sync_status = 'key_saved', last_sync_message = 'API key saved', updated_at = now() where id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Real cricket data (CricketData.org currentMatches)
-- -----------------------------------------------------------------------------
create or replace function private.cricapi_overs_to_balls(p_overs numeric)
returns int
language sql
immutable
set search_path = ''
as $$
  select (floor(coalesce(p_overs, 0)) * 6 + round((coalesce(p_overs, 0) - floor(coalesce(p_overs, 0))) * 10))::int;
$$;

-- Which side ('A'/'B') a free-text innings label or result refers to.
-- Longer team name is checked first so "India A" never matches "India".
create or replace function private.cricapi_side(p_text text, p_team_a text, p_team_b text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_text is null then null
    when char_length(p_team_a) >= char_length(p_team_b) then
      case when strpos(lower(p_text), lower(p_team_a)) > 0 then 'A'
           when strpos(lower(p_text), lower(p_team_b)) > 0 then 'B' end
    else
      case when strpos(lower(p_text), lower(p_team_b)) > 0 then 'B'
           when strpos(lower(p_text), lower(p_team_a)) > 0 then 'A' end
  end;
$$;

create or replace function private.cricapi_winner(p_status text, p_team_a text, p_team_b text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(coalesce(p_status, ''));
  v_first text;
  v_second text;
  v_first_side text;
  v_second_side text;
begin
  if char_length(p_team_a) >= char_length(p_team_b) then
    v_first := lower(p_team_a); v_first_side := 'A'; v_second := lower(p_team_b); v_second_side := 'B';
  else
    v_first := lower(p_team_b); v_first_side := 'B'; v_second := lower(p_team_a); v_second_side := 'A';
  end if;
  if strpos(v, v_first || ' won') = 1 then return v_first_side; end if;
  if strpos(v, v_second || ' won') = 1 then return v_second_side; end if;
  if v ~ '(tied|no result|abandon|draw|cancel|called off)' then return 'VOID'; end if;
  return null;
end;
$$;

create or replace function private.cricapi_upsert_match(p_match jsonb)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_ext text := 'cricapi:' || (p_match ->> 'id');
  v_a text := p_match -> 'teams' ->> 0;
  v_b text := p_match -> 'teams' ->> 1;
  v_format text;
  v_max_overs int;
  v_status public.match_status;
  v_starts timestamptz;
  v_raw_time text;
  v_innings jsonb := '[]'::jsonb;
  v_entry jsonb;
  v_side text;
  v_count int;
  v_first jsonb;
  v_first_runs int;
  v_first_balls int;
  v_target int;
  v_winner text;
  v_score jsonb;
  v_existing public.matches%rowtype;
  v_match_id uuid;
  v_seed record;
  v_rate numeric;
  v_threshold int;
  v_market record;
begin
  if p_match ->> 'id' is null or v_a is null or v_b is null or v_a = v_b then
    return;
  end if;

  v_format := case lower(coalesce(p_match ->> 'matchType', ''))
                when 't20' then 'T20' when 'odi' then 'ODI' when 'test' then 'TEST' when 't10' then 'T10'
                else 'OTHER' end;
  v_max_overs := case v_format when 'T20' then 20 when 'ODI' then 50 when 'T10' then 10 else 0 end;
  v_status := case
                when coalesce((p_match ->> 'matchEnded')::boolean, false) then 'completed'
                when coalesce((p_match ->> 'matchStarted')::boolean, false) then 'live'
                else 'upcoming'
              end::public.match_status;

  v_raw_time := p_match ->> 'dateTimeGMT';
  begin
    v_starts := case when v_raw_time ~ '(Z|[+-]\d\d:?\d\d)$' then v_raw_time else v_raw_time || 'Z' end::timestamptz;
  exception when others then
    v_starts := null;
  end;
  if v_starts is null then
    begin
      v_starts := (p_match ->> 'date')::date::timestamptz;
    exception when others then
      v_starts := now();
    end;
  end if;

  if jsonb_typeof(p_match -> 'score') = 'array' then
    for v_entry in select value from jsonb_array_elements(p_match -> 'score') loop
      v_side := private.cricapi_side(v_entry ->> 'inning', v_a, v_b);
      continue when v_side is null;
      v_innings := v_innings || jsonb_build_array(jsonb_build_object(
        'team', v_side,
        'runs', coalesce(nullif(v_entry ->> 'r', '')::int, 0),
        'wickets', coalesce(nullif(v_entry ->> 'w', '')::int, 0),
        'balls', private.cricapi_overs_to_balls(nullif(v_entry ->> 'o', '')::numeric),
        'label', v_entry ->> 'inning'));
    end loop;
  end if;
  v_count := jsonb_array_length(v_innings);
  v_first := v_innings -> 0;
  v_first_runs := coalesce((v_first ->> 'runs')::int, 0);
  v_first_balls := coalesce((v_first ->> 'balls')::int, 0);
  v_target := case when v_count >= 2 and v_max_overs > 0 then v_first_runs + 1 end;
  v_winner := case when v_status = 'completed' then private.cricapi_winner(p_match ->> 'status', v_a, v_b) end;

  v_score := jsonb_build_object(
    'source', 'cricapi',
    'current_innings', least(greatest(v_count, 1), 2),
    'batting_team', coalesce(v_innings -> (v_count - 1) ->> 'team', 'A'),
    'innings', v_innings,
    'target', v_target,
    'max_overs', v_max_overs,
    'striker', null,
    'non_striker', null,
    'bowler', null,
    'recent_balls', '[]'::jsonb,
    'this_over', null,
    'break_until', null,
    'status_text', p_match ->> 'status',
    'short_a', (select t ->> 'shortname' from jsonb_array_elements(coalesce(p_match -> 'teamInfo', '[]'::jsonb)) t
                 where t ->> 'name' = v_a limit 1),
    'short_b', (select t ->> 'shortname' from jsonb_array_elements(coalesce(p_match -> 'teamInfo', '[]'::jsonb)) t
                 where t ->> 'name' = v_b limit 1),
    'result', case when v_status = 'completed' then p_match ->> 'status' end,
    'winner', case when v_winner in ('A', 'B') then v_winner when v_winner = 'VOID' then 'TIE' end,
    'venue', p_match ->> 'venue'
  );

  select * into v_existing from public.matches where external_match_id = v_ext for update;
  if not found then
    -- Only track matches that are upcoming or in play when we first see them.
    if v_status = 'completed' then
      return;
    end if;
    insert into public.matches (external_match_id, series_name, team_a, team_b, format, status, score_json, starts_at, source, venue)
    values (v_ext, left(coalesce(p_match ->> 'name', v_a || ' vs ' || v_b), 160), v_a, v_b, v_format, v_status,
            v_score, v_starts, 'cricapi', p_match ->> 'venue')
    returning id into v_match_id;

    select * into v_seed from private.sim_seed_pool(0.4 + random() * 0.2);
    insert into public.markets (match_id, question, market_type, option_a_label, option_b_label, pool_a, pool_b, locks_at)
    values (v_match_id, 'Who will win the match?', 'match_winner', v_a, v_b,
            v_seed.pool_a * 3, v_seed.pool_b * 3, v_starts + interval '7 days');
  else
    v_match_id := v_existing.id;
    if v_existing.score_json is distinct from v_score or v_existing.status is distinct from v_status then
      update public.matches
         set status = v_status, score_json = v_score, starts_at = v_starts, format = v_format,
             venue = coalesce(p_match ->> 'venue', venue), updated_at = now()
       where id = v_match_id;
    end if;
  end if;

  -- First-innings total market (limited overs): opened early in the innings,
  -- locked at the halfway mark, settled once the second innings appears.
  if v_max_overs > 0 and v_status = 'live' and v_count = 1 and v_first_balls < v_max_overs * 3
     and not exists (select 1 from public.markets where match_id = v_match_id and market_type = 'innings_total') then
    v_rate := case when v_first_balls >= 12 then v_first_runs * 6.0 / v_first_balls
                   else case v_format when 'T20' then 8.2 when 'T10' then 11 else 5.6 end end;
    v_threshold := (round((v_first_runs + v_rate * (v_max_overs * 6 - v_first_balls) / 6.0) / 5) * 5)::int;
    select * into v_seed from private.sim_seed_pool(0.45 + random() * 0.1);
    insert into public.markets (match_id, question, market_type, option_a_label, option_b_label, pool_a, pool_b,
                                innings, threshold, locks_at)
    values (v_match_id,
            format('%s 1st innings: %s or more runs?',
                   case when v_first ->> 'team' = 'A' then v_a else v_b end, v_threshold),
            'innings_total', 'Yes', 'No', v_seed.pool_a, v_seed.pool_b, 1, v_threshold, now() + interval '7 days');
  end if;

  update public.markets
     set status = 'locked'
   where match_id = v_match_id and market_type = 'innings_total' and status = 'open'
     and (v_count >= 2 or v_first_balls >= v_max_overs * 3 or v_status = 'completed');

  for v_market in
    select id, threshold from public.markets
     where match_id = v_match_id and market_type = 'innings_total' and status in ('open', 'locked')
  loop
    if v_count >= 2 then
      perform public.settle_market(v_market.id, case when v_first_runs >= v_market.threshold then 'A' else 'B' end);
    elsif v_status = 'completed' then
      perform public.settle_market(v_market.id, 'VOID');
    end if;
  end loop;

  -- Match winner locks when the chase starts (limited overs) or the third
  -- innings starts (Tests), and settles from the official result text.
  update public.markets
     set status = 'locked'
   where match_id = v_match_id and market_type = 'match_winner' and status = 'open'
     and (v_status = 'completed' or (v_max_overs > 0 and v_count >= 2) or (v_max_overs = 0 and v_count >= 3));

  if v_status = 'completed' and v_winner is not null then
    for v_market in
      select id from public.markets
       where match_id = v_match_id and market_type = 'match_winner' and status in ('open', 'locked')
    loop
      perform public.settle_market(v_market.id, case when v_winner in ('A', 'B') then v_winner else 'VOID' end);
    end loop;
  end if;
end;
$$;

create or replace function private.cricapi_sync_tick(p_force boolean default false)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_settings private.app_settings%rowtype;
  v_status int;
  v_content text;
  v_error text;
  v_found boolean := false;
  v_body jsonb;
  v_item jsonb;
  v_ok int := 0;
  v_failed int := 0;
  v_key text;
  v_request bigint;
begin
  select * into v_settings from private.app_settings where id for update;

  if v_settings.pending_request_id is not null then
    select r.status_code, r.content, r.error_msg, true
      into v_status, v_content, v_error, v_found
      from net._http_response r
     where r.id = v_settings.pending_request_id;

    if coalesce(v_found, false) then
      update private.app_settings set pending_request_id = null where id;
      if v_status = 200 then
        begin
          v_body := v_content::jsonb;
        exception when others then
          v_body := null;
        end;
        if v_body ->> 'status' = 'success' then
          for v_item in select value from jsonb_array_elements(coalesce(v_body -> 'data', '[]'::jsonb)) loop
            begin
              perform private.cricapi_upsert_match(v_item);
              v_ok := v_ok + 1;
            exception when others then
              v_failed := v_failed + 1;
            end;
          end loop;
          update private.app_settings
             set last_sync_status = 'ok',
                 last_sync_message = format('%s matches synced%s', v_ok,
                                            case when v_failed > 0 then format(', %s skipped', v_failed) else '' end),
                 api_hits_today = nullif(v_body -> 'info' ->> 'hitsToday', '')::int,
                 api_hits_limit = nullif(v_body -> 'info' ->> 'hitsLimit', '')::int
           where id;
        else
          update private.app_settings
             set last_sync_status = 'error',
                 last_sync_message = left(coalesce(v_body ->> 'reason', 'Unexpected response from CricketData.org'), 200)
           where id;
        end if;
      else
        update private.app_settings
           set last_sync_status = 'error',
               last_sync_message = left(coalesce(v_error, 'HTTP ' || coalesce(v_status::text, '?')), 200)
         where id;
      end if;
    elsif v_settings.last_sync_at < now() - interval '3 minutes' then
      update private.app_settings
         set pending_request_id = null, last_sync_status = 'error', last_sync_message = 'Request timed out'
       where id;
    else
      return;
    end if;
  end if;

  if not p_force then
    if not v_settings.real_data_enabled then
      return;
    end if;
    if v_settings.last_sync_at is not null
       and v_settings.last_sync_at > now() - make_interval(mins => v_settings.sync_interval_minutes) then
      return;
    end if;
  end if;

  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'cricapi_key' limit 1;
  if coalesce(v_key, '') = '' then
    update private.app_settings
       set last_sync_status = 'no_api_key',
           last_sync_message = 'Add a CricketData.org API key in Admin → Settings'
     where id;
    return;
  end if;

  v_request := net.http_get(
    url := 'https://api.cricapi.com/v1/currentMatches',
    params := jsonb_build_object('apikey', v_key, 'offset', '0'),
    timeout_milliseconds := 20000
  );
  update private.app_settings
     set pending_request_id = v_request, last_sync_at = now(), last_sync_status = 'pending',
         last_sync_message = 'Waiting for CricketData.org'
   where id;
end;
$$;

create or replace function public.admin_trigger_sync()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  perform private.cricapi_sync_tick(true);
end;
$$;

-- Practice simulator respects the admin switch.
create or replace function private.sim_tick()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not coalesce((select sim_enabled from private.app_settings where id), true) then
    return;
  end if;

  for v_id in
    select id from public.matches
     where source = 'simulated' and status = 'upcoming' and starts_at <= now()
     order by starts_at
  loop
    perform private.sim_start_match(v_id);
  end loop;

  update public.markets mk set status = 'locked'
    from public.matches m
   where m.id = mk.match_id and m.source = 'simulated'
     and mk.status = 'open' and mk.locks_at <= now();

  for v_id in select id from public.matches where source = 'simulated' and status = 'live' order by starts_at loop
    perform private.sim_ball(v_id);
  end loop;

  perform private.sim_add_liquidity();
  perform private.sim_spawn_matches();
end;
$$;

-- Liquidity drift only on practice markets.
create or replace function private.sim_add_liquidity()
returns void
language sql
volatile
set search_path = ''
as $$
  update public.markets mk
     set pool_a = mk.pool_a + case when r.pick_a then r.amount else 0 end,
         pool_b = mk.pool_b + case when r.pick_a then 0 else r.amount end
    from (
      select m.id,
             coalesce(random() < m.pool_a::numeric / nullif(m.pool_a + m.pool_b, 0), random() < 0.5) as pick_a,
             (10 + floor(random() * 240))::bigint as amount
        from public.markets m
        join public.matches mt on mt.id = m.match_id
       where m.status = 'open'
         and m.market_type <> 'custom'
         and mt.source = 'simulated'
         and random() < 0.35
    ) r
   where mk.id = r.id;
$$;

-- Practice fixtures only count simulated matches.
create or replace function private.sim_spawn_matches()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_active int;
  v_upcoming int;
  v_a text;
  v_b text;
  v_format text;
  v_series text;
  v_last_start timestamptz;
begin
  select count(*), count(*) filter (where status = 'upcoming')
    into v_active, v_upcoming
    from public.matches where source = 'simulated' and status in ('upcoming', 'live');

  while v_active < 4 or v_upcoming = 0 loop
    select r.team into v_a
      from private.team_rosters r
     where not exists (select 1 from public.matches m
                        where m.source = 'simulated' and m.status in ('upcoming', 'live') and r.team in (m.team_a, m.team_b))
     order by random() limit 1;
    select r.team into v_b
      from private.team_rosters r
     where r.team <> v_a
       and not exists (select 1 from public.matches m
                        where m.source = 'simulated' and m.status in ('upcoming', 'live') and r.team in (m.team_a, m.team_b))
     order by random() limit 1;
    exit when v_a is null or v_b is null;

    v_format := case when random() < 0.7 then 'T20' else 'ODI' end;
    v_series := case when v_format = 'T20'
                     then (array['Global T20 Showdown', 'Champions T20 Cup', 'Summer T20I Series', 'Twilight T20 Trophy'])[1 + floor(random() * 4)::int]
                     else (array['World ODI League', 'Tri-Nations ODI Cup', 'Bilateral ODI Series'])[1 + floor(random() * 3)::int]
                end;
    select max(starts_at) into v_last_start from public.matches where source = 'simulated' and status = 'upcoming';

    perform private.sim_create_match(v_a, v_b, v_format, v_series,
      greatest(now(), coalesce(v_last_start, now())) + make_interval(mins => 6 + floor(random() * 8)::int));
    v_active := v_active + 1;
    v_upcoming := v_upcoming + 1;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.public_leaderboard_rows() to anon, authenticated;
grant execute on function private.is_admin() to authenticated;

do $$
declare
  v_fn text;
begin
  foreach v_fn in array array[
    'public.admin_dashboard()',
    'public.admin_list_players()',
    'public.admin_recent_predictions(int)',
    'public.admin_recent_transactions(int)',
    'public.admin_adjust_balance(uuid, bigint, text)',
    'public.admin_settle_market(uuid, text)',
    'public.admin_set_market_status(uuid, text)',
    'public.admin_create_market(uuid, text, text, text, timestamptz, bigint)',
    'public.admin_void_match(uuid)',
    'public.admin_get_settings()',
    'public.admin_update_settings(boolean, boolean, int)',
    'public.admin_set_cricket_api_key(text)',
    'public.admin_trigger_sync()'
  ] loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;
end;
$$;
revoke execute on function public.place_prediction(uuid, text, bigint) from public, anon;
grant execute on function public.place_prediction(uuid, text, bigint) to authenticated;
revoke execute on function public.claim_daily_coins() from public, anon;
grant execute on function public.claim_daily_coins() to authenticated;

-- Admin panel watches the ledger and profiles live (RLS still applies).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'coin_transactions') then
    alter publication supabase_realtime add table public.coin_transactions;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'profiles') then
    alter publication supabase_realtime add table public.profiles;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Schedules: real-data sync checks every 30 s (API is only called when the
-- configured interval has elapsed, so this does not burn API hits).
-- -----------------------------------------------------------------------------
select cron.schedule('pitchcall-cricket-sync', '30 seconds', 'select private.cricapi_sync_tick()');
