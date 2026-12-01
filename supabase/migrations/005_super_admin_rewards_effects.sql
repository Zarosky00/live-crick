-- =============================================================================
-- PitchCall · 005_super_admin_rewards_effects.sql
--   * Super admin role: all admin powers plus control over admin accounts and
--     role assignment. The original (oldest) admin is promoted automatically.
--   * Daily reward controls: amount lowered to 50 GC, a global pause switch, and
--     admin RPCs to grant to one / grant all / claw back all.
--   * Per-account effects (admin-controlled, reversible, in-app only):
--       - throttle  : artificial client latency (lag_ms)
--       - block_rewards : the account cannot claim daily rewards
--       - hold_winnings : bet winnings are parked in wallets.held_balance until
--                         an admin releases them
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Roles: add super_admin and promote the original admin
-- -----------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('player', 'admin', 'super_admin'));

update public.profiles
   set role = 'super_admin'
 where id = (select id from public.profiles where role = 'admin' order by created_at asc limit 1)
   and not exists (select 1 from public.profiles where role = 'super_admin');

-- Admin checks: a super admin is also an admin everywhere.
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.role in ('admin', 'super_admin') and not p.is_disabled
  );
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.role = 'super_admin' and not p.is_disabled
  );
$$;

create or replace function private.require_super_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_super_admin() then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Schema: held winnings, global daily switch, per-account effects
-- -----------------------------------------------------------------------------
alter table public.wallets
  add column if not exists held_balance bigint not null default 0 check (held_balance >= 0);

alter table private.app_settings
  add column if not exists daily_claim_enabled boolean not null default true;

create table if not exists public.player_effects (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lag_ms int not null default 0 check (lag_ms between 0 and 60000),
  block_rewards boolean not null default false,
  hold_winnings boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
comment on table public.player_effects is 'Admin-controlled, reversible account effects. Only the owner and admins can read a row.';

alter table public.player_effects enable row level security;
revoke all on public.player_effects from anon, authenticated;
grant select on public.player_effects to authenticated;
grant select, insert, update, delete on public.player_effects to service_role;

drop policy if exists "Players read own effects, admins read all" on public.player_effects;
create policy "Players read own effects, admins read all"
  on public.player_effects for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

alter publication supabase_realtime add table public.player_effects;

-- -----------------------------------------------------------------------------
-- Daily claim: 50 GC, blocked when paused globally or for the account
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
  v_amount constant bigint := 50;
begin
  if v_user_id is null then
    raise exception 'Sign in to claim daily Game Coins' using errcode = '28000';
  end if;
  perform private.require_active_player();

  if not (select daily_claim_enabled from private.app_settings where id) then
    raise exception 'Daily rewards are paused right now. Check back later.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.player_effects e where e.user_id = v_user_id and e.block_rewards) then
    raise exception 'Daily rewards are temporarily unavailable for this account.' using errcode = 'P0001';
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
     set balance = balance + v_amount, last_daily_claim_at = v_now, updated_at = v_now
   where user_id = v_user_id
  returning balance into v_balance;

  insert into public.coin_transactions (user_id, type, amount, balance_after)
  values (v_user_id, 'daily_claim', v_amount, v_balance);

  return jsonb_build_object('balance', v_balance, 'claimed_at', v_now, 'next_claim_at', v_now + interval '24 hours');
end;
$$;
revoke execute on function public.claim_daily_coins() from public, anon;
grant execute on function public.claim_daily_coins() to authenticated;

-- -----------------------------------------------------------------------------
-- settle_market: winners with hold_winnings get parked in held_balance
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
  v_hold boolean;
  v_winners int := 0;
  v_losers int := 0;
  v_refunds int := 0;
  v_held int := 0;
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

      -- Scalar subquery always assigns (false when the account has no effects row),
      -- so a previous iteration's value can never leak onto this prediction.
      v_hold := coalesce((select e.hold_winnings from public.player_effects e where e.user_id = v_prediction.user_id), false);

      if v_hold and v_payout > 0 then
        -- Winnings parked: the wallet balance does not move, so no ledger row.
        update public.wallets
           set held_balance = held_balance + v_payout, updated_at = now()
         where user_id = v_prediction.user_id;

        update public.predictions
           set status = 'won', payout = v_payout, settled_at = now()
         where id = v_prediction.id;

        v_winners := v_winners + 1;
        v_held := v_held + 1;
      else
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
      end if;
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
    'held', v_held,
    'paid_out', v_paid
  );
end;
$$;
revoke execute on function public.settle_market(uuid, text) from public, anon, authenticated;
grant execute on function public.settle_market(uuid, text) to service_role;

-- -----------------------------------------------------------------------------
-- Admin RPC: per-account effects
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_player_effects(
  p_user_id uuid,
  p_lag_ms int,
  p_block_rewards boolean,
  p_hold_winnings boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lag int := coalesce(p_lag_ms, 0);
begin
  perform private.require_admin();
  if v_lag < 0 or v_lag > 60000 then
    raise exception 'Throttle must be between 0 and 60000 ms' using errcode = '22023';
  end if;
  -- Only a super admin may apply effects to an admin or super admin account.
  if exists (select 1 from public.profiles p where p.id = p_user_id and p.role in ('admin', 'super_admin'))
     and not private.is_super_admin() then
    raise exception 'Only a super admin can apply effects to admin accounts' using errcode = '42501';
  end if;

  insert into public.player_effects (user_id, lag_ms, block_rewards, hold_winnings, updated_at, updated_by)
  values (p_user_id, v_lag, coalesce(p_block_rewards, false), coalesce(p_hold_winnings, false), now(), auth.uid())
  on conflict (user_id) do update
    set lag_ms = excluded.lag_ms,
        block_rewards = excluded.block_rewards,
        hold_winnings = excluded.hold_winnings,
        updated_at = now(),
        updated_by = auth.uid();
end;
$$;
revoke execute on function public.admin_set_player_effects(uuid, int, boolean, boolean) from public, anon;
grant execute on function public.admin_set_player_effects(uuid, int, boolean, boolean) to authenticated;

create or replace function public.admin_release_winnings(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_held bigint;
  v_balance bigint;
begin
  perform private.require_admin();
  select held_balance into v_held from public.wallets where user_id = p_user_id for update;
  if not found then
    raise exception 'Wallet not found' using errcode = 'P0002';
  end if;
  if coalesce(v_held, 0) <= 0 then
    select balance into v_balance from public.wallets where user_id = p_user_id;
    return jsonb_build_object('released', 0, 'balance', v_balance);
  end if;

  update public.wallets
     set balance = balance + v_held, held_balance = 0, updated_at = now()
   where user_id = p_user_id
  returning balance into v_balance;

  insert into public.coin_transactions (user_id, type, amount, balance_after, note, created_by)
  values (p_user_id, 'bet_win', v_held, v_balance, 'Held winnings released', auth.uid());

  return jsonb_build_object('released', v_held, 'balance', v_balance);
end;
$$;
revoke execute on function public.admin_release_winnings(uuid) from public, anon;
grant execute on function public.admin_release_winnings(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Admin RPC: daily reward controls
--   actions: 'hold' | 'resume' | 'give_all' | 'remove_all' | 'give_one'
-- -----------------------------------------------------------------------------
create or replace function public.admin_daily_rewards(
  p_action text,
  p_user_id uuid default null,
  p_amount bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount bigint := coalesce(p_amount, 50);
  v_rec record;
  v_balance bigint;
  v_delta bigint;
  v_count int := 0;
  v_enabled boolean;
begin
  perform private.require_admin();
  if p_action not in ('hold', 'resume', 'give_all', 'remove_all', 'give_one') then
    raise exception 'Unknown reward action' using errcode = '22023';
  end if;
  if v_amount < 0 or v_amount > 100000000 then
    raise exception 'Amount must be between 0 and 100,000,000 GC' using errcode = '22023';
  end if;

  if p_action = 'hold' then
    update private.app_settings set daily_claim_enabled = false, updated_at = now() where id;
  elsif p_action = 'resume' then
    update private.app_settings set daily_claim_enabled = true, updated_at = now() where id;
  elsif p_action = 'give_one' then
    if p_user_id is null then
      raise exception 'Pick an account to reward' using errcode = '22023';
    end if;
    if v_amount > 0 then
      update public.wallets set balance = balance + v_amount, updated_at = now()
       where user_id = p_user_id
      returning balance into v_balance;
      if not found then
        raise exception 'Wallet not found' using errcode = 'P0002';
      end if;
      insert into public.coin_transactions (user_id, type, amount, balance_after, note, created_by)
      values (p_user_id, 'daily_claim', v_amount, v_balance, 'Reward granted by admin', auth.uid());
      v_count := 1;
    end if;
  elsif p_action in ('give_all', 'remove_all') and v_amount > 0 then
    for v_rec in
      select w.user_id, w.balance
        from public.wallets w
        join public.profiles p on p.id = w.user_id
       where p.role = 'player'
         for update
    loop
      if p_action = 'give_all' then
        v_delta := v_amount;
      else
        v_delta := -least(v_rec.balance, v_amount);
      end if;
      continue when v_delta = 0;

      update public.wallets set balance = balance + v_delta, updated_at = now()
       where user_id = v_rec.user_id
      returning balance into v_balance;

      insert into public.coin_transactions (user_id, type, amount, balance_after, note, created_by)
      values (
        v_rec.user_id,
        case when v_delta > 0 then 'daily_claim' else 'admin_adjustment' end::public.coin_transaction_type,
        v_delta,
        v_balance,
        case when v_delta > 0 then 'Reward granted to all players' else 'Reward removed from all players' end,
        auth.uid()
      );
      v_count := v_count + 1;
    end loop;
  end if;

  select daily_claim_enabled into v_enabled from private.app_settings where id;
  return jsonb_build_object('action', p_action, 'affected', v_count, 'daily_claim_enabled', v_enabled);
end;
$$;
revoke execute on function public.admin_daily_rewards(text, uuid, bigint) from public, anon;
grant execute on function public.admin_daily_rewards(text, uuid, bigint) to authenticated;

-- -----------------------------------------------------------------------------
-- Admin reads: expose effects + held balance + daily switch + prediction owner
-- -----------------------------------------------------------------------------
create or replace function public.admin_list_players()
returns table (
  user_id uuid,
  username text,
  role text,
  is_disabled boolean,
  balance bigint,
  held_balance bigint,
  last_daily_claim_at timestamptz,
  total_predictions bigint,
  pending_predictions bigint,
  wins bigint,
  losses bigint,
  in_play bigint,
  lag_ms int,
  block_rewards boolean,
  hold_winnings boolean,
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
         coalesce(w.held_balance, 0),
         w.last_daily_claim_at,
         count(p.id),
         count(p.id) filter (where p.status = 'pending'),
         count(p.id) filter (where p.status = 'won'),
         count(p.id) filter (where p.status = 'lost'),
         coalesce(sum(p.stake) filter (where p.status = 'pending'), 0)::bigint,
         coalesce(e.lag_ms, 0),
         coalesce(e.block_rewards, false),
         coalesce(e.hold_winnings, false),
         pr.created_at
    from public.profiles pr
    left join public.wallets w on w.user_id = pr.id
    left join public.player_effects e on e.user_id = pr.id
    left join public.predictions p on p.user_id = pr.id
   group by pr.id, w.balance, w.held_balance, w.last_daily_claim_at, e.lag_ms, e.block_rewards, e.hold_winnings
   order by pr.role desc, coalesce(w.balance, 0) desc;
end;
$$;

create or replace function public.admin_recent_predictions(p_limit int default 50)
returns table (
  id uuid,
  created_at timestamptz,
  user_id uuid,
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
  select p.id, p.created_at, p.user_id, pr.username,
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
    'daily_claim_enabled', v_settings.daily_claim_enabled,
    'last_sync_at', v_settings.last_sync_at,
    'last_sync_status', v_settings.last_sync_status,
    'last_sync_message', v_settings.last_sync_message,
    'api_hits_today', v_settings.api_hits_today,
    'api_hits_limit', v_settings.api_hits_limit,
    'has_api_key', exists (select 1 from vault.secrets where name = 'cricapi_key')
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Role / account guards: only a super admin may touch admin accounts or assign
-- the admin / super_admin role. Regular admins manage players only.
-- -----------------------------------------------------------------------------
-- Service-role only: called by the admin server actions after they verify the
-- caller's role (including the super-admin-only rules for elevated accounts).
create or replace function public.admin_set_account_flags(p_user_id uuid, p_is_disabled boolean, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_role is not null and p_role not in ('player', 'admin', 'super_admin') then
    raise exception 'Role must be player, admin or super_admin' using errcode = '22023';
  end if;
  update public.profiles
     set is_disabled = coalesce(p_is_disabled, is_disabled),
         role = coalesce(p_role, role)
   where id = p_user_id;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.admin_set_account_flags(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_set_account_flags(uuid, boolean, text) to service_role;

-- Allow provisioning a super_admin (server action gates who may do this).
create or replace function public.admin_provision_account(
  p_user_id uuid,
  p_username text,
  p_role text,
  p_starting_balance bigint,
  p_created_by uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
  v_balance bigint;
  v_diff bigint;
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'Username must be 3–20 lowercase letters, numbers or underscores' using errcode = '22023';
  end if;
  if p_role not in ('player', 'admin', 'super_admin') then
    raise exception 'Role must be player, admin or super_admin' using errcode = '22023';
  end if;
  if p_starting_balance is null or p_starting_balance < 0 or p_starting_balance > 100000000 then
    raise exception 'Starting balance must be between 0 and 100,000,000 GC' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where username = v_username and id <> p_user_id) then
    raise exception 'Username "%" is already taken', v_username using errcode = '23505';
  end if;

  update public.profiles set username = v_username, role = p_role where id = p_user_id;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  select balance into v_balance from public.wallets where user_id = p_user_id for update;
  v_diff := p_starting_balance - v_balance;
  if v_diff <> 0 then
    update public.wallets set balance = p_starting_balance, updated_at = now() where user_id = p_user_id;
    insert into public.coin_transactions (user_id, type, amount, balance_after, note, created_by)
    values (p_user_id, case when v_balance = 0 then 'signup_bonus' else 'admin_adjustment' end::public.coin_transaction_type,
            v_diff, p_starting_balance, 'Starting Game Coins set by admin', p_created_by);
  end if;

  return jsonb_build_object('user_id', p_user_id, 'username', v_username, 'role', p_role, 'balance', p_starting_balance);
end;
$$;
revoke execute on function public.admin_provision_account(uuid, text, text, bigint, uuid) from public, anon, authenticated;
grant execute on function public.admin_provision_account(uuid, text, text, bigint, uuid) to service_role;
