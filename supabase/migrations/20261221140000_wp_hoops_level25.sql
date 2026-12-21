-- Geheimlevel 25 wird zum Basketball-Duell gegen Santa: gespeichert wird 60000 − 1000 · Punkte (0–30; Freiwurf 1, Dreier 3).
-- Alte Rätsel-Ergebnisse zählen als 0 Punkte (Sterne bleiben). Level 25 zählt nicht mehr zur Gesamtzeit.
-- Santa holt 12 Punkte (48000 ms), 3 ★.
update public.wp_scores set best_ms = 60000
 where level = 25 and not (best_ms between 30000 and 60000 and best_ms % 1000 = 0);
update public.wp_scores set best_ms = 48000, stars = 3
 where player_id = '5a47a000-c1a0-4500-8000-000000002412' and level = 25;

create or replace function public.wp_submit(p_id uuid, p_secret text, p_scores json) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
declare r json; lvl int; ms int; st int; ok int := 0; bad int := 0;
begin
  perform wp_auth(p_id, p_secret);
  if json_typeof(p_scores) <> 'array' or json_array_length(p_scores) > 25 then
    raise exception 'bad_payload' using errcode = '22023';
  end if;
  for r in select * from json_array_elements(p_scores) loop
    begin
      lvl := (r ->> 'l')::int; ms := (r ->> 't')::int; st := (r ->> 's')::int;
    exception when others then
      bad := bad + 1; continue;
    end;
    -- Mindestzeit: 100 ms pro Feld, Höchstzeit 24 h; genau 1000 ms = per Rudolphs Nachtflug geschafft (Türchen 1–24).
    -- Level 25 (Basketball-Duell): nur 60000 − 1000 · Punkte, 0–30 Punkte (Freiwurf 1, Dreier 3)
    if lvl is null or lvl < 1 or lvl > 25 or st is null or st < 1 or st > 4
       or ms is null or ms > 86400000
       or (lvl <= 24 and ms < wp_level_n(lvl) * wp_level_n(lvl) * 100 and ms <> 1000)
       or (lvl = 25 and not (ms between 30000 and 60000 and ms % 1000 = 0)) then
      bad := bad + 1; continue;
    end if;
    insert into wp_scores (player_id, level, best_ms, stars) values (p_id, lvl, ms, st)
    on conflict (player_id, level) do update
      set best_ms = least(wp_scores.best_ms, excluded.best_ms),
          stars = greatest(wp_scores.stars, excluded.stars),
          updated_at = now();
    ok := ok + 1;
  end loop;
  return json_build_object('accepted', ok, 'rejected', bad);
end $$;

create or replace function public.wp_leaderboard(p_limit int default 50, p_id uuid default null) returns json
language sql stable security definer set search_path = public, pg_temp
as $$
  with agg as (
    select p.id, p.name, p.npc, coalesce(sum(s.stars), 0)::int as stars, count(s.level)::int as solved,
           coalesce(sum(s.best_ms) filter (where s.level <= 24), 0)::bigint as total_ms,
           count(*) filter (where s.best_ms = 1000 and s.level <= 24)::int as fly,
           bool_or(s.level = 25) as secret
    from wp_players p join wp_scores s on s.player_id = p.id
    group by p.id, p.name, p.npc
  ), ranked as (
    select *, rank() over (order by stars desc, solved desc, total_ms asc) as rnk from agg
  )
  select json_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select json_agg(json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved,
                       'ms', total_ms, 'fly', fly, 'secret', secret, 'npc', npc, 'me', id = p_id) order by rnk, npc desc, name)
                     from (select * from ranked order by rnk, npc desc, name limit least(greatest(coalesce(p_limit, 50), 1), 100)) t), '[]'::json),
    'me', (select json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved,
                                    'ms', total_ms, 'fly', fly, 'secret', secret) from ranked where id = p_id)
  )
$$;
