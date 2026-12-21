-- Rangliste: Gesamtzeit, Symbole (🦌 Nachtflug, ✨ Geheimlevel) und Santa Claus auf Platz 1

-- Santa Claus: fiktiver Spieler auf Platz 1 mit dem schnellstmöglichen Weg.
-- Türchen 1–24 per Rudolphs Nachtflug (1000 ms), Geheimlevel in der Mindestzeit (8×8 → 6400 ms).
-- Sterne: das Maximum, das ein Spieler erreichen kann (Sturm auf 4, 6, …, 22 und im Geheimlevel → 4 Sterne).
-- Ohne Geheimnis und Code: niemand kann sich als Santa anmelden, ihn umbenennen oder löschen.
alter table public.wp_players add column if not exists npc boolean not null default false;
-- Heißt schon ein echter Spieler so, bekommt Santa einen Ausweichnamen (der echte Spieler bleibt unberührt).
do $$
declare santa uuid := '5a47a000-c1a0-4500-8000-000000002412';
        nm text := case when exists (select 1 from public.wp_players where lower(name) = 'santa claus' and id <> santa)
                        then 'Echter Santa Claus' else 'Santa Claus' end;
begin
  insert into public.wp_players (id, name, npc) values (santa, nm, true)
    on conflict (id) do update set name = excluded.name, npc = true;
end $$;
insert into public.wp_scores (player_id, level, best_ms, stars)
  select '5a47a000-c1a0-4500-8000-000000002412', l,
         case when l = 25 then 6400 else 1000 end,
         case when l = 25 or (l between 4 and 22 and l % 2 = 0) then 4 else 3 end
  from generate_series(1, 25) l
  on conflict (player_id, level) do update set best_ms = excluded.best_ms, stars = excluded.stars;

-- Gesamtrangliste: meiste Sterne, dann meiste Level, dann geringste Gesamtzeit.
-- Santa Claus (npc) steht immer ganz oben. fly = per Rudolphs Nachtflug geschaffte Türchen (genau 1000 ms),
-- secret = Geheimlevel gelöst. Das Spiel zeigt dafür nur Symbole, ohne Erklärung.
create or replace function public.wp_leaderboard(p_limit int default 50, p_id uuid default null) returns json
language sql stable security definer set search_path = public, pg_temp
as $$
  with agg as (
    select p.id, p.name, p.npc, coalesce(sum(s.stars), 0)::int as stars, count(s.level)::int as solved,
           coalesce(sum(s.best_ms), 0)::bigint as total_ms,
           count(*) filter (where s.best_ms = 1000 and s.level <= 24)::int as fly,
           bool_or(s.level = 25) as secret
    from wp_players p join wp_scores s on s.player_id = p.id
    group by p.id, p.name, p.npc
  ), ranked as (
    select *, rank() over (order by npc desc, stars desc, solved desc, total_ms asc) as rnk from agg
  )
  select json_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select json_agg(json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved,
                       'ms', total_ms, 'fly', fly, 'secret', secret, 'npc', npc, 'me', id = p_id) order by rnk, name)
                     from (select * from ranked order by rnk, name limit least(greatest(coalesce(p_limit, 50), 1), 100)) t), '[]'::json),
    'me', (select json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved,
                                    'ms', total_ms, 'fly', fly, 'secret', secret) from ranked where id = p_id)
  )
$$;

-- Bestzeiten eines Levels (bei gleicher Zeit steht Santa Claus vorne)
create or replace function public.wp_level_top(p_level int, p_id uuid default null) returns json
language sql stable security definer set search_path = public, pg_temp
as $$
  with ranked as (
    select s.player_id, p.name, p.npc, s.best_ms, s.stars, rank() over (order by s.best_ms asc) as rnk
    from wp_scores s join wp_players p on p.id = s.player_id
    where s.level = p_level
  )
  select json_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select json_agg(json_build_object('rank', rnk, 'name', name, 'ms', best_ms, 'stars', stars, 'me', player_id = p_id) order by rnk, npc desc, name)
                     from (select * from ranked order by rnk, npc desc, name limit 10) t), '[]'::json),
    'me', (select json_build_object('rank', rnk, 'ms', best_ms) from ranked where player_id = p_id)
  )
$$;

