-- Weihnachtspfad: globale Rangliste für Supabase
-- Einmal komplett im Supabase-Dashboard unter "SQL Editor" ausführen (kann gefahrlos erneut ausgeführt werden).
--
-- Sicherheitsmodell:
--  * Die Tabellen sind für den öffentlichen Schlüssel (anon / publishable) komplett gesperrt (RLS ohne Policies,
--    keine Rechte). Zugriff gibt es nur über die Funktionen unten (SECURITY DEFINER).
--  * Jeder Spieler bekommt beim Registrieren ein zufälliges Geheimnis, das nur in seinem Browser liegt.
--    Gespeichert wird nur dessen SHA-256-Hash. Ohne Geheimnis kann niemand fremde Ergebnisse ändern.
--  * Ergebnisse werden auf Plausibilität geprüft (Levelnummer, Sterne, Mindestzeit je Gittergröße).
--  * Gespeichert werden nur Spitzname, gelöste Level, Bestzeit und Sterne.

create table if not exists public.wp_players (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 20),
  created_at timestamptz not null default now()
);
create unique index if not exists wp_players_name_ci on public.wp_players (lower(name));

create table if not exists public.wp_secrets (
  player_id uuid primary key references public.wp_players (id) on delete cascade,
  secret_hash text not null
);

create table if not exists public.wp_scores (
  player_id uuid not null references public.wp_players (id) on delete cascade,
  level int not null check (level between 1 and 25),
  best_ms int not null check (best_ms > 0),
  stars smallint not null check (stars between 1 and 4),
  updated_at timestamptz not null default now(),
  primary key (player_id, level)
);

-- Umstellung vom alten Spiel (1000 Level, 3 Sterne) auf den Adventskalender (24 + Geheimlevel, Sturm-Bonusstern).
-- Alte Ergebnisse über Level 25 gehören zu anderen Rätseln und werden entfernt; die Grenzen werden neu gesetzt.
delete from public.wp_scores where level > 25;
alter table public.wp_scores drop constraint if exists wp_scores_level_check;
alter table public.wp_scores drop constraint if exists wp_scores_stars_check;
alter table public.wp_scores add constraint wp_scores_level_check check (level between 1 and 25);
alter table public.wp_scores add constraint wp_scores_stars_check check (stars between 1 and 4);
create index if not exists wp_scores_level_ms on public.wp_scores (level, best_ms);

alter table public.wp_players enable row level security;
alter table public.wp_secrets enable row level security;
alter table public.wp_scores enable row level security;
revoke all on table public.wp_players, public.wp_secrets, public.wp_scores from anon, authenticated, public;

-- ---------- Hilfsfunktionen (nicht öffentlich) ----------
create or replace function public.wp_hash(p_secret text) returns text
language sql immutable set search_path = public, pg_temp
as $$ select encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex') $$;

create or replace function public.wp_auth(p_id uuid, p_secret text) returns void
language plpgsql set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from wp_secrets where player_id = p_id and secret_hash = wp_hash(p_secret)) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
end $$;

create or replace function public.wp_clean_name(p_name text) returns text
language plpgsql immutable set search_path = public, pg_temp
as $$
declare n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if char_length(n) < 2 or char_length(n) > 20 then
    raise exception 'name_length' using errcode = '22023';
  end if;
  if n !~ '^[[:alnum:] ._\-]+$' then
    raise exception 'name_chars' using errcode = '22023';
  end if;
  return n;
end $$;

-- Gittergröße je Level (muss zur Schwierigkeitskurve des Spiels passen)
create or replace function public.wp_level_n(p_level int) returns int
language sql immutable set search_path = public, pg_temp
as $$ select case when p_level <= 2 then 5 when p_level <= 8 then 6 when p_level <= 16 then 7 else 8 end $$;

-- ---------- Öffentliche Funktionen (RPC) ----------

-- Registrieren: liefert id + Geheimnis (nur dieses eine Mal im Klartext)
create or replace function public.wp_register(p_name text) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
declare n text := wp_clean_name(p_name); pid uuid; sec text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if exists (select 1 from wp_players where lower(name) = lower(n)) then
    raise exception 'name_taken' using errcode = '23505';
  end if;
  insert into wp_players (name) values (n) returning id into pid;
  insert into wp_secrets (player_id, secret_hash) values (pid, wp_hash(sec));
  return json_build_object('id', pid, 'secret', sec, 'name', n);
end $$;

create or replace function public.wp_rename(p_id uuid, p_secret text, p_name text) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
declare n text := wp_clean_name(p_name);
begin
  perform wp_auth(p_id, p_secret);
  if exists (select 1 from wp_players where lower(name) = lower(n) and id <> p_id) then
    raise exception 'name_taken' using errcode = '23505';
  end if;
  update wp_players set name = n where id = p_id;
  return json_build_object('name', n);
end $$;

-- Eigenes Konto samt Ergebnissen löschen
create or replace function public.wp_delete(p_id uuid, p_secret text) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform wp_auth(p_id, p_secret);
  delete from wp_players where id = p_id;
  return json_build_object('deleted', true);
end $$;

-- Ergebnisse hochladen (Stapel): p_scores = [{"l":12,"t":34567,"s":3}, ...]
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
    -- Mindestzeit: 100 ms pro Feld, Höchstzeit 24 h; genau 1000 ms = per Rudolphs Nachtflug geschafft (Türchen 1–24)
    if lvl is null or lvl < 1 or lvl > 25 or st is null or st < 1 or st > 4
       or ms is null or ms > 86400000
       or (ms < wp_level_n(lvl) * wp_level_n(lvl) * 100 and not (ms = 1000 and lvl <= 24)) then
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

-- Gesamtrangliste: meiste Sterne, dann meiste Level, dann geringste Gesamtzeit
create or replace function public.wp_leaderboard(p_limit int default 50, p_id uuid default null) returns json
language sql stable security definer set search_path = public, pg_temp
as $$
  with agg as (
    select p.id, p.name, coalesce(sum(s.stars), 0)::int as stars, count(s.level)::int as solved,
           coalesce(sum(s.best_ms), 0)::bigint as total_ms
    from wp_players p join wp_scores s on s.player_id = p.id
    group by p.id, p.name
  ), ranked as (
    select *, rank() over (order by stars desc, solved desc, total_ms asc) as rnk from agg
  )
  select json_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select json_agg(json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved, 'me', id = p_id) order by rnk, name)
                     from (select * from ranked order by rnk, name limit least(greatest(coalesce(p_limit, 50), 1), 100)) t), '[]'::json),
    'me', (select json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved) from ranked where id = p_id)
  )
$$;

-- Bestzeiten eines Levels
create or replace function public.wp_level_top(p_level int, p_id uuid default null) returns json
language sql stable security definer set search_path = public, pg_temp
as $$
  with ranked as (
    select s.player_id, p.name, s.best_ms, s.stars, rank() over (order by s.best_ms asc) as rnk
    from wp_scores s join wp_players p on p.id = s.player_id
    where s.level = p_level
  )
  select json_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select json_agg(json_build_object('rank', rnk, 'name', name, 'ms', best_ms, 'stars', stars, 'me', player_id = p_id) order by rnk, name)
                     from (select * from ranked order by rnk, name limit 10) t), '[]'::json),
    'me', (select json_build_object('rank', rnk, 'ms', best_ms) from ranked where player_id = p_id)
  )
$$;

-- Rechte: nur die öffentlichen Funktionen sind aufrufbar
revoke all on function public.wp_hash(text), public.wp_auth(uuid, text), public.wp_clean_name(text), public.wp_level_n(int) from public, anon, authenticated;
revoke all on function public.wp_register(text), public.wp_rename(uuid, text, text), public.wp_delete(uuid, text),
  public.wp_submit(uuid, text, json), public.wp_leaderboard(int, uuid), public.wp_level_top(int, uuid) from public;
grant execute on function public.wp_register(text), public.wp_rename(uuid, text, text), public.wp_delete(uuid, text),
  public.wp_submit(uuid, text, json), public.wp_leaderboard(int, uuid), public.wp_level_top(int, uuid) to anon, authenticated;
