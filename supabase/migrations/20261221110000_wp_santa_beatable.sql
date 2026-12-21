-- Santa Claus knapp schlagbar: überall 3 Sterne (75 ★) und kein fester Platz 1 mehr
update public.wp_scores set stars = 3 where player_id = '5a47a000-c1a0-4500-8000-000000002412';

-- Gesamtrangliste: meiste Sterne, dann meiste Level, dann geringste Gesamtzeit.
-- Santa Claus (npc) steht nur bei Gleichstand vorne. fly = per Rudolphs Nachtflug geschaffte Türchen (genau 1000 ms),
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

