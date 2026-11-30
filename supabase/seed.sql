-- Seeds the live simulator with a realistic mid-game slate:
--   * WI vs SL T20 (settled), AUS vs ENG T20 (live, 1st innings),
--   * NZ vs SA ODI (live, chase underway), IND vs PAK T20 (upcoming).
-- After this, the pg_cron job keeps the slate rotating on its own.
do $$
declare
  v uuid;
begin
  v := private.sim_create_match('West Indies', 'Sri Lanka', 'T20', 'Caribbean T20 Cup', now() - interval '3 hours');
  perform private.sim_fast_forward(v, 2, 999);

  v := private.sim_create_match('Australia', 'England', 'T20', 'Ashes T20I Series', now() - interval '20 minutes');
  perform private.sim_fast_forward(v, 1, 86);

  v := private.sim_create_match('New Zealand', 'South Africa', 'ODI', 'Southern Cross ODI Series', now() - interval '90 minutes');
  perform private.sim_fast_forward(v, 2, 64);

  v := private.sim_create_match('India', 'Pakistan', 'T20', 'Champions T20 Cup', now() + interval '8 minutes');
end $$;
