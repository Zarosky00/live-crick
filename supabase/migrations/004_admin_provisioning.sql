-- =============================================================================
-- PitchCall · 004_admin_provisioning.sql
-- Auth writes app_metadata after the auth.users insert trigger runs, so the
-- trigger cannot see role / starting balance. Admin-created accounts are now
-- flagged in user_metadata, start at 0 GC, and are finished by
-- admin_provision_account (service_role only), which sets username, role and
-- the starting Game Coins in one transaction with a ledger entry.
-- =============================================================================

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_username text;
  v_provisioned boolean := coalesce(new.raw_user_meta_data ->> 'admin_provisioned', '') = 'true';
  v_balance bigint;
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

  -- Admin-provisioned accounts get their balance from admin_provision_account.
  v_balance := case when v_provisioned then 0 else 1000 end;

  insert into public.profiles (id, username, avatar_url)
  values (new.id, v_username, new.raw_user_meta_data ->> 'avatar_url');

  insert into public.wallets (user_id, balance) values (new.id, v_balance);

  if v_balance > 0 then
    insert into public.coin_transactions (user_id, type, amount, balance_after, note)
    values (new.id, 'signup_bonus', v_balance, v_balance, 'Starting Game Coins');
  end if;

  return new;
end;
$$;
revoke execute on function private.handle_new_user() from public, anon, authenticated;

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
  if p_role not in ('player', 'admin') then
    raise exception 'Role must be player or admin' using errcode = '22023';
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

-- Service-role-only toggles used by admin server actions.
create or replace function public.admin_set_account_flags(p_user_id uuid, p_is_disabled boolean, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_role is not null and p_role not in ('player', 'admin') then
    raise exception 'Role must be player or admin' using errcode = '22023';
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
