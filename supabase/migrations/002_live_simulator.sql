-- =============================================================================
-- PitchCall · 002_live_simulator.sql
-- Server-side live cricket engine for the hosted demo. A pg_cron job plays one
-- ball per live match every 10 seconds, opens/locks/settles over-by-over
-- markets through public.settle_market, adds house liquidity to open pools and
-- keeps a rotation of upcoming matches. Nothing here is reachable by API roles.
-- =============================================================================

create extension if not exists pg_cron with schema pg_catalog;

-- -----------------------------------------------------------------------------
-- Rosters
-- -----------------------------------------------------------------------------
create table private.team_rosters (
  team text primary key,
  short_code text not null unique,
  batters text[] not null check (array_length(batters, 1) = 11),
  bowlers text[] not null check (array_length(bowlers, 1) = 5)
);
alter table private.team_rosters enable row level security;

insert into private.team_rosters (team, short_code, batters, bowlers) values
('Australia', 'AUS',
  array['Travis Head','Mitchell Marsh','Josh Inglis','Glenn Maxwell','Marcus Stoinis','Tim David','Cameron Green','Pat Cummins','Mitchell Starc','Adam Zampa','Josh Hazlewood'],
  array['Mitchell Starc','Pat Cummins','Josh Hazlewood','Adam Zampa','Cameron Green']),
('England', 'ENG',
  array['Phil Salt','Jos Buttler','Ben Duckett','Harry Brook','Liam Livingstone','Jacob Bethell','Sam Curran','Adil Rashid','Jofra Archer','Mark Wood','Reece Topley'],
  array['Jofra Archer','Mark Wood','Adil Rashid','Sam Curran','Reece Topley']),
('New Zealand', 'NZ',
  array['Devon Conway','Rachin Ravindra','Kane Williamson','Daryl Mitchell','Glenn Phillips','Tom Latham','Mitchell Santner','Matt Henry','Lockie Ferguson','Trent Boult','Ish Sodhi'],
  array['Trent Boult','Matt Henry','Lockie Ferguson','Mitchell Santner','Ish Sodhi']),
('South Africa', 'SA',
  array['Quinton de Kock','Aiden Markram','Temba Bavuma','Rassie van der Dussen','Heinrich Klaasen','David Miller','Marco Jansen','Keshav Maharaj','Kagiso Rabada','Anrich Nortje','Tabraiz Shamsi'],
  array['Kagiso Rabada','Anrich Nortje','Marco Jansen','Keshav Maharaj','Tabraiz Shamsi']),
('India', 'IND',
  array['Rohit Sharma','Shubman Gill','Virat Kohli','Suryakumar Yadav','Rishabh Pant','Hardik Pandya','Ravindra Jadeja','Axar Patel','Kuldeep Yadav','Jasprit Bumrah','Mohammed Siraj'],
  array['Jasprit Bumrah','Mohammed Siraj','Hardik Pandya','Kuldeep Yadav','Ravindra Jadeja']),
('Pakistan', 'PAK',
  array['Babar Azam','Mohammad Rizwan','Fakhar Zaman','Saim Ayub','Iftikhar Ahmed','Shadab Khan','Imad Wasim','Shaheen Afridi','Naseem Shah','Haris Rauf','Abrar Ahmed'],
  array['Shaheen Afridi','Naseem Shah','Haris Rauf','Shadab Khan','Abrar Ahmed']),
('West Indies', 'WI',
  array['Brandon King','Shai Hope','Nicholas Pooran','Shimron Hetmyer','Rovman Powell','Andre Russell','Jason Holder','Romario Shepherd','Akeal Hosein','Alzarri Joseph','Gudakesh Motie'],
  array['Alzarri Joseph','Jason Holder','Andre Russell','Akeal Hosein','Gudakesh Motie']),
('Sri Lanka', 'SL',
  array['Pathum Nissanka','Kusal Mendis','Kusal Perera','Charith Asalanka','Dhananjaya de Silva','Kamindu Mendis','Wanindu Hasaranga','Dunith Wellalage','Maheesh Theekshana','Matheesha Pathirana','Dilshan Madushanka'],
  array['Matheesha Pathirana','Dilshan Madushanka','Maheesh Theekshana','Wanindu Hasaranga','Dunith Wellalage']);

-- -----------------------------------------------------------------------------
-- Per-match simulation state (typed, private). score_json is derived from it.
-- -----------------------------------------------------------------------------
create table private.sim_state (
  match_id uuid primary key references public.matches (id) on delete cascade,
  first_batting text not null check (first_batting in ('A', 'B')),
  innings smallint not null default 1 check (innings in (1, 2)),
  runs1 int not null default 0,
  wkts1 int not null default 0,
  balls1 int not null default 0,
  runs2 int not null default 0,
  wkts2 int not null default 0,
  balls2 int not null default 0,
  striker smallint not null default 1,
  non_striker smallint not null default 2,
  next_batter smallint not null default 3,
  bowler smallint not null default 1,
  bat_runs int[] not null default array_fill(0, array[11]),
  bat_balls int[] not null default array_fill(0, array[11]),
  bowl_balls int[] not null default array_fill(0, array[5]),
  bowl_runs int[] not null default array_fill(0, array[5]),
  bowl_wkts int[] not null default array_fill(0, array[5]),
  over_runs int not null default 0,
  over_wkts int not null default 0,
  over_boundaries int not null default 0,
  recent text[] not null default '{}',
  break_until timestamptz,
  result text,
  winner text check (winner in ('A', 'B', 'TIE'))
);
alter table private.sim_state enable row level security;

create or replace function private.sim_tick_seconds()
returns int
language sql
immutable
set search_path = ''
as $$ select 10 $$;

-- -----------------------------------------------------------------------------
-- Market helpers
-- -----------------------------------------------------------------------------
create or replace function private.sim_seed_pool(p_share_a double precision, out pool_a bigint, out pool_b bigint)
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_total double precision := 600 + floor(random() * 2400);
begin
  pool_a := greatest(50, round(v_total * p_share_a))::bigint;
  pool_b := greatest(50, round(v_total * (1 - p_share_a)))::bigint;
end;
$$;

create or replace function private.sim_create_over_markets(
  p_match_id uuid,
  p_format text,
  p_innings int,
  p_over int,
  p_run_rate numeric,
  p_locks_at timestamptz
)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_threshold int;
  v_seed record;
begin
  v_threshold := greatest(
    case when p_format = 'T20' then 6 else 4 end,
    least(14, round(coalesce(p_run_rate, case when p_format = 'T20' then 8 else 5.5 end))::int + (floor(random() * 3))::int - 1)
  );

  select * into v_seed from private.sim_seed_pool(0.42 + random() * 0.16);
  insert into public.markets (match_id, question, market_type, option_a_label, option_b_label, pool_a, pool_b, innings, over_number, threshold, locks_at)
  values (p_match_id, format('Over %s: %s or more runs?', p_over, v_threshold), 'over_runs', 'Yes', 'No',
          v_seed.pool_a, v_seed.pool_b, p_innings, p_over, v_threshold, p_locks_at)
  on conflict do nothing;

  select * into v_seed from private.sim_seed_pool(case when p_format = 'T20' then 0.28 else 0.2 end + random() * 0.12);
  insert into public.markets (match_id, question, market_type, option_a_label, option_b_label, pool_a, pool_b, innings, over_number, locks_at)
  values (p_match_id, format('Wicket in over %s?', p_over), 'over_wicket', 'Yes', 'No',
          v_seed.pool_a, v_seed.pool_b, p_innings, p_over, p_locks_at)
  on conflict do nothing;

  select * into v_seed from private.sim_seed_pool(case when p_format = 'T20' then 0.58 else 0.42 end + random() * 0.14);
  insert into public.markets (match_id, question, market_type, option_a_label, option_b_label, pool_a, pool_b, innings, over_number, locks_at)
  values (p_match_id, format('Boundary in over %s?', p_over), 'over_boundary', 'Yes', 'No',
          v_seed.pool_a, v_seed.pool_b, p_innings, p_over, p_locks_at)
  on conflict do nothing;
end;
$$;

create or replace function private.sim_lock_over(p_match_id uuid, p_innings int, p_over int)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.markets
     set status = 'locked'
   where match_id = p_match_id
     and innings = p_innings
     and over_number = p_over
     and status = 'open';
$$;

create or replace function private.sim_settle_over(
  p_match_id uuid,
  p_innings int,
  p_over int,
  p_runs int,
  p_wickets int,
  p_boundaries int
)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_market record;
  v_winner text;
begin
  for v_market in
    select id, market_type, threshold
      from public.markets
     where match_id = p_match_id
       and innings = p_innings
       and over_number = p_over
       and status in ('open', 'locked')
  loop
    v_winner := case v_market.market_type
                  when 'over_runs' then case when p_runs >= v_market.threshold then 'A' else 'B' end
                  when 'over_wicket' then case when p_wickets > 0 then 'A' else 'B' end
                  when 'over_boundary' then case when p_boundaries > 0 then 'A' else 'B' end
                  else 'VOID'
                end;
    perform public.settle_market(v_market.id, v_winner);
  end loop;
end;
$$;

create or replace function private.sim_void_open_markets(p_match_id uuid, p_innings int)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select id from public.markets
     where match_id = p_match_id
       and status in ('open', 'locked')
       and market_type <> 'match_winner'
       and (p_innings is null or innings = p_innings)
  loop
    perform public.settle_market(v_id, 'VOID');
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- score_json publisher
-- -----------------------------------------------------------------------------
create or replace function private.sim_publish(p_match_id uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
  v_state private.sim_state%rowtype;
  v_batting text;
  v_bowling text;
  v_bat text[];
  v_bowl text[];
  v_balls int;
  v_max_balls int;
  v_innings jsonb;
  v_target int;
begin
  select * into v_match from public.matches where id = p_match_id;
  select * into v_state from private.sim_state where match_id = p_match_id;
  if v_state.match_id is null then
    return;
  end if;

  v_max_balls := case when v_match.format = 'T20' then 120 else 300 end;
  v_batting := case when v_state.innings = 1 then v_state.first_batting
                    else case when v_state.first_batting = 'A' then 'B' else 'A' end end;
  v_bowling := case when v_batting = 'A' then 'B' else 'A' end;

  select batters into v_bat from private.team_rosters
   where team = case when v_batting = 'A' then v_match.team_a else v_match.team_b end;
  select bowlers into v_bowl from private.team_rosters
   where team = case when v_bowling = 'A' then v_match.team_a else v_match.team_b end;

  v_balls := case when v_state.innings = 1 then v_state.balls1 else v_state.balls2 end;

  v_innings := jsonb_build_array(jsonb_build_object(
    'team', v_state.first_batting, 'runs', v_state.runs1, 'wickets', v_state.wkts1, 'balls', v_state.balls1));
  if v_state.innings = 2 then
    v_innings := v_innings || jsonb_build_array(jsonb_build_object(
      'team', v_batting, 'runs', v_state.runs2, 'wickets', v_state.wkts2, 'balls', v_state.balls2));
    v_target := v_state.runs1 + 1;
  end if;

  update public.matches
     set score_json = jsonb_build_object(
           'current_innings', v_state.innings,
           'batting_team', v_batting,
           'innings', v_innings,
           'target', v_target,
           'max_overs', v_max_balls / 6,
           'striker', jsonb_build_object('name', v_bat[v_state.striker], 'runs', coalesce(v_state.bat_runs[v_state.striker], 0), 'balls', coalesce(v_state.bat_balls[v_state.striker], 0)),
           'non_striker', jsonb_build_object('name', v_bat[v_state.non_striker], 'runs', coalesce(v_state.bat_runs[v_state.non_striker], 0), 'balls', coalesce(v_state.bat_balls[v_state.non_striker], 0)),
           'bowler', jsonb_build_object('name', v_bowl[v_state.bowler], 'balls', v_state.bowl_balls[v_state.bowler], 'runs', v_state.bowl_runs[v_state.bowler], 'wickets', v_state.bowl_wkts[v_state.bowler]),
           'recent_balls', to_jsonb(v_state.recent),
           'this_over', jsonb_build_object('number', least(v_balls / 6 + 1, v_max_balls / 6), 'runs', v_state.over_runs, 'wickets', v_state.over_wkts, 'boundaries', v_state.over_boundaries),
           'break_until', v_state.break_until,
           'result', v_state.result,
           'winner', v_state.winner
         ),
         updated_at = now()
   where id = p_match_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- One delivery
-- -----------------------------------------------------------------------------
create or replace function private.sim_ball(p_match_id uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
  st private.sim_state%rowtype;
  v_max_balls int;
  v_roll numeric;
  v_outcome text;
  v_runs int := 0;
  v_legal boolean := true;
  v_wicket boolean := false;
  v_cur_runs int;
  v_cur_wkts int;
  v_cur_balls int;
  v_over_done boolean;
  v_innings_done boolean;
  v_completed_over int;
  v_tmp smallint;
  v_tick interval := make_interval(secs => private.sim_tick_seconds());
  v_winner_market uuid;
  v_win_side text;
  v_team_name text;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found or v_match.status <> 'live' then
    return;
  end if;
  select * into st from private.sim_state where match_id = p_match_id for update;
  if not found then
    return;
  end if;

  v_max_balls := case when v_match.format = 'T20' then 120 else 300 end;

  -- Innings break
  if st.break_until is not null then
    if st.break_until > now() then
      return;
    end if;
    st.break_until := null;
    perform private.sim_lock_over(p_match_id, st.innings, 1);
  end if;

  v_roll := random() * 100;
  if v_match.format = 'T20' then
    v_outcome := case when v_roll < 30 then '0' when v_roll < 63 then '1' when v_roll < 73 then '2'
                      when v_roll < 74 then '3' when v_roll < 86 then '4' when v_roll < 92 then '6'
                      when v_roll < 97 then 'W' else 'Wd' end;
  else
    v_outcome := case when v_roll < 42 then '0' when v_roll < 74 then '1' when v_roll < 82 then '2'
                      when v_roll < 83 then '3' when v_roll < 92 then '4' when v_roll < 94 then '6'
                      when v_roll < 97 then 'W' else 'Wd' end;
  end if;

  if v_outcome = 'Wd' then
    v_runs := 1;
    v_legal := false;
  elsif v_outcome = 'W' then
    v_wicket := true;
  else
    v_runs := v_outcome::int;
  end if;

  -- Bowler figures
  st.bowl_runs[st.bowler] := st.bowl_runs[st.bowler] + v_runs;
  if v_legal then
    st.bowl_balls[st.bowler] := st.bowl_balls[st.bowler] + 1;
    st.bat_balls[st.striker] := st.bat_balls[st.striker] + 1;
    st.bat_runs[st.striker] := st.bat_runs[st.striker] + v_runs;
  end if;
  if v_wicket then
    st.bowl_wkts[st.bowler] := st.bowl_wkts[st.bowler] + 1;
  end if;

  -- Team score
  if st.innings = 1 then
    st.runs1 := st.runs1 + v_runs;
    st.wkts1 := st.wkts1 + case when v_wicket then 1 else 0 end;
    st.balls1 := st.balls1 + case when v_legal then 1 else 0 end;
    v_cur_runs := st.runs1; v_cur_wkts := st.wkts1; v_cur_balls := st.balls1;
  else
    st.runs2 := st.runs2 + v_runs;
    st.wkts2 := st.wkts2 + case when v_wicket then 1 else 0 end;
    st.balls2 := st.balls2 + case when v_legal then 1 else 0 end;
    v_cur_runs := st.runs2; v_cur_wkts := st.wkts2; v_cur_balls := st.balls2;
  end if;

  -- Over tally + recent balls strip
  st.over_runs := st.over_runs + v_runs;
  st.over_wkts := st.over_wkts + case when v_wicket then 1 else 0 end;
  st.over_boundaries := st.over_boundaries + case when v_outcome in ('4', '6') then 1 else 0 end;
  st.recent := st.recent || v_outcome;
  if array_length(st.recent, 1) > 6 then
    st.recent := st.recent[array_length(st.recent, 1) - 5 : array_length(st.recent, 1)];
  end if;

  -- Strike rotation / new batter
  if v_wicket then
    st.striker := st.next_batter;
    st.next_batter := st.next_batter + 1;
  elsif v_legal and v_runs in (1, 3) then
    v_tmp := st.striker; st.striker := st.non_striker; st.non_striker := v_tmp;
  end if;

  v_over_done := v_legal and v_cur_balls % 6 = 0;
  v_innings_done := v_cur_wkts >= 10
                    or v_cur_balls >= v_max_balls
                    or (st.innings = 2 and v_cur_runs > st.runs1);

  if v_over_done then
    v_completed_over := v_cur_balls / 6;
    perform private.sim_settle_over(p_match_id, st.innings, v_completed_over, st.over_runs, st.over_wkts, st.over_boundaries);
    st.over_runs := 0; st.over_wkts := 0; st.over_boundaries := 0;
    v_tmp := st.striker; st.striker := st.non_striker; st.non_striker := v_tmp;
    st.bowler := (st.bowler % 5) + 1;

    if not v_innings_done then
      perform private.sim_lock_over(p_match_id, st.innings, v_completed_over + 1);
      if v_completed_over + 2 <= v_max_balls / 6 then
        perform private.sim_create_over_markets(
          p_match_id, v_match.format, st.innings, v_completed_over + 2,
          v_cur_runs * 6.0 / greatest(v_cur_balls, 1), now() + v_tick * 7);
      end if;
    end if;
  end if;

  -- Lock the match winner market for the last five overs of the chase
  if st.innings = 2 and v_cur_balls >= v_max_balls - 30 then
    update public.markets set status = 'locked'
     where match_id = p_match_id and market_type = 'match_winner' and status = 'open';
  end if;

  if v_innings_done then
    perform private.sim_void_open_markets(p_match_id, st.innings);

    if st.innings = 1 then
      st.innings := 2;
      st.striker := 1; st.non_striker := 2; st.next_batter := 3; st.bowler := 1;
      st.bat_runs := array_fill(0, array[11]); st.bat_balls := array_fill(0, array[11]);
      st.bowl_balls := array_fill(0, array[5]); st.bowl_runs := array_fill(0, array[5]); st.bowl_wkts := array_fill(0, array[5]);
      st.over_runs := 0; st.over_wkts := 0; st.over_boundaries := 0;
      st.recent := '{}';
      st.break_until := now() + v_tick * 6;
      perform private.sim_create_over_markets(p_match_id, v_match.format, 2, 1, (st.runs1 + 1) * 6.0 / v_max_balls, st.break_until);
      perform private.sim_create_over_markets(p_match_id, v_match.format, 2, 2, (st.runs1 + 1) * 6.0 / v_max_balls, st.break_until + v_tick * 7);
    else
      v_win_side := case when st.runs2 > st.runs1 then case when st.first_batting = 'A' then 'B' else 'A' end
                         when st.runs2 < st.runs1 then st.first_batting
                         else 'TIE' end;
      st.winner := v_win_side;
      if v_win_side = 'TIE' then
        st.result := 'Match tied';
      else
        v_team_name := case when v_win_side = 'A' then v_match.team_a else v_match.team_b end;
        st.result := case when v_win_side = st.first_batting
                          then format('%s won by %s runs', v_team_name, st.runs1 - st.runs2)
                          else format('%s won by %s wickets', v_team_name, 10 - st.wkts2) end;
      end if;

      update public.matches set status = 'completed' where id = p_match_id;

      select id into v_winner_market from public.markets
       where match_id = p_match_id and market_type = 'match_winner' and status in ('open', 'locked')
       limit 1;
      if v_winner_market is not null then
        perform public.settle_market(v_winner_market, case when v_win_side = 'TIE' then 'VOID' else v_win_side end);
      end if;
      perform private.sim_void_open_markets(p_match_id, null);
    end if;
  end if;

  update private.sim_state set
    innings = st.innings, runs1 = st.runs1, wkts1 = st.wkts1, balls1 = st.balls1,
    runs2 = st.runs2, wkts2 = st.wkts2, balls2 = st.balls2,
    striker = st.striker, non_striker = st.non_striker, next_batter = st.next_batter, bowler = st.bowler,
    bat_runs = st.bat_runs, bat_balls = st.bat_balls,
    bowl_balls = st.bowl_balls, bowl_runs = st.bowl_runs, bowl_wkts = st.bowl_wkts,
    over_runs = st.over_runs, over_wkts = st.over_wkts, over_boundaries = st.over_boundaries,
    recent = st.recent, break_until = st.break_until, result = st.result, winner = st.winner
  where match_id = p_match_id;

  perform private.sim_publish(p_match_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Match lifecycle
-- -----------------------------------------------------------------------------
create or replace function private.sim_create_match(
  p_team_a text,
  p_team_b text,
  p_format text,
  p_series text,
  p_starts_at timestamptz
)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
  v_seed record;
  v_tick interval := make_interval(secs => private.sim_tick_seconds());
begin
  insert into public.matches (external_match_id, series_name, team_a, team_b, format, status, starts_at, score_json)
  values ('sim-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
          p_series, p_team_a, p_team_b, p_format, 'upcoming', p_starts_at,
          jsonb_build_object('max_overs', case when p_format = 'T20' then 20 else 50 end))
  returning id into v_id;

  select * into v_seed from private.sim_seed_pool(0.35 + random() * 0.3);
  insert into public.markets (match_id, question, market_type, option_a_label, option_b_label, pool_a, pool_b, locks_at)
  values (v_id, 'Who will win the match?', 'match_winner', p_team_a, p_team_b,
          v_seed.pool_a * 3, v_seed.pool_b * 3, p_starts_at + interval '12 hours');

  perform private.sim_create_over_markets(v_id, p_format, 1, 1, null, p_starts_at);
  perform private.sim_create_over_markets(v_id, p_format, 1, 2, null, p_starts_at + v_tick * 7);
  return v_id;
end;
$$;

create or replace function private.sim_start_match(p_match_id uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  update public.matches set status = 'live', updated_at = now()
   where id = p_match_id and status = 'upcoming';
  insert into private.sim_state (match_id, first_batting)
  values (p_match_id, case when random() < 0.5 then 'A' else 'B' end)
  on conflict (match_id) do nothing;
  perform private.sim_lock_over(p_match_id, 1, 1);
  perform private.sim_publish(p_match_id);
end;
$$;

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
    from public.matches where status in ('upcoming', 'live');

  -- Keep up to four fixtures on the board and always at least one upcoming.
  while v_active < 4 or v_upcoming = 0 loop
    select r.team into v_a
      from private.team_rosters r
     where not exists (select 1 from public.matches m
                        where m.status in ('upcoming', 'live') and r.team in (m.team_a, m.team_b))
     order by random() limit 1;
    select r.team into v_b
      from private.team_rosters r
     where r.team <> v_a
       and not exists (select 1 from public.matches m
                        where m.status in ('upcoming', 'live') and r.team in (m.team_a, m.team_b))
     order by random() limit 1;
    exit when v_a is null or v_b is null;

    v_format := case when random() < 0.7 then 'T20' else 'ODI' end;
    v_series := case when v_format = 'T20'
                     then (array['Global T20 Showdown', 'Champions T20 Cup', 'Summer T20I Series', 'Twilight T20 Trophy'])[1 + floor(random() * 4)::int]
                     else (array['World ODI League', 'Tri-Nations ODI Cup', 'Bilateral ODI Series'])[1 + floor(random() * 3)::int]
                end;
    select max(starts_at) into v_last_start from public.matches where status = 'upcoming';

    perform private.sim_create_match(v_a, v_b, v_format, v_series,
      greatest(now(), coalesce(v_last_start, now())) + make_interval(mins => 6 + floor(random() * 8)::int));
    v_active := v_active + 1;
    v_upcoming := v_upcoming + 1;
  end loop;
end;
$$;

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
       where m.status = 'open'
         and random() < 0.35
    ) r
   where mk.id = r.id;
$$;

create or replace function private.sim_tick()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select id from public.matches where status = 'upcoming' and starts_at <= now() order by starts_at
  loop
    perform private.sim_start_match(v_id);
  end loop;

  update public.markets set status = 'locked'
   where status = 'open' and locks_at <= now();

  for v_id in select id from public.matches where status = 'live' order by starts_at loop
    perform private.sim_ball(v_id);
  end loop;

  perform private.sim_add_liquidity();
  perform private.sim_spawn_matches();
end;
$$;

-- Housekeeping: drop finished simulated matches nobody predicted on, and trim
-- pg_cron run history.
create or replace function private.sim_cleanup()
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  delete from public.matches m
   where m.status = 'completed'
     and m.updated_at < now() - interval '12 hours'
     and not exists (
       select 1 from public.markets mk
         join public.predictions p on p.market_id = mk.id
        where mk.match_id = m.id
     );

  delete from public.markets mk
   where mk.status in ('settled', 'void')
     and mk.settled_at < now() - interval '2 hours'
     and mk.market_type <> 'match_winner'
     and not exists (select 1 from public.predictions p where p.market_id = mk.id);

  delete from cron.job_run_details where end_time < now() - interval '1 day';
end;
$$;

-- Fast-forward a match to a given number of legal balls in its current innings
-- (used to seed realistic mid-game state).
create or replace function private.sim_fast_forward(p_match_id uuid, p_innings int, p_balls int)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_state private.sim_state%rowtype;
  v_guard int := 0;
begin
  perform private.sim_start_match(p_match_id);
  loop
    update private.sim_state set break_until = now() - interval '1 second'
     where match_id = p_match_id and break_until is not null;
    select * into v_state from private.sim_state where match_id = p_match_id;
    exit when v_state.result is not null;
    exit when v_state.innings > p_innings
           or (v_state.innings = p_innings
               and (case when p_innings = 1 then v_state.balls1 else v_state.balls2 end) >= p_balls);
    perform private.sim_ball(p_match_id);
    v_guard := v_guard + 1;
    exit when v_guard > 2000;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Lock everything in the private schema down; only the leaderboard reader is
-- callable by API roles.
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;
grant execute on function private.public_leaderboard_rows() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Schedules
-- -----------------------------------------------------------------------------
select cron.schedule('pitchcall-sim-tick', '10 seconds', 'select private.sim_tick()');
select cron.schedule('pitchcall-sim-cleanup', '17 * * * *', 'select private.sim_cleanup()');
