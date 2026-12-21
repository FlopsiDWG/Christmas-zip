-- Weihnachtspfad: globale Rangliste für Supabase
-- Einmal komplett im Supabase-Dashboard unter "SQL Editor" ausführen (kann gefahrlos erneut ausgeführt werden).
--
-- Sicherheitsmodell:
--  * Die Tabellen sind für den öffentlichen Schlüssel (anon / publishable) komplett gesperrt (RLS ohne Policies,
--    keine Rechte). Zugriff gibt es nur über die Funktionen unten (SECURITY DEFINER).
--  * Jeder Spieler bekommt beim Registrieren ein zufälliges Geheimnis, das nur in seinem Browser liegt.
--    Gespeichert wird nur dessen SHA-256-Hash. Ohne Geheimnis kann niemand fremde Ergebnisse ändern.
--  * Ergebnisse werden auf Plausibilität geprüft (Levelnummer, Sterne, Mindestzeit je Gittergröße).
--  * Gespeichert werden nur Spitzname, gelöste Level, Bestzeit, Sterne und die Zeitgutschrift (Sekunden).

create table if not exists public.wp_players (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 20),
  created_at timestamptz not null default now()
);
create unique index if not exists wp_players_name_ci on public.wp_players (lower(name));
-- Zeitgutschrift in Sekunden aus Bonussternen (🍪 im Kamin, ❄ beim Rentierflug), eingelöst beim Basketball-Duell.
-- Wird von der Gesamtzeit abgezogen. Höchstens 600 s.
alter table public.wp_players add column if not exists bonus_s int not null default 0;
alter table public.wp_players drop constraint if exists wp_players_bonus_s_check;
alter table public.wp_players add constraint wp_players_bonus_s_check check (bonus_s between 0 and 600);

create table if not exists public.wp_secrets (
  player_id uuid primary key references public.wp_players (id) on delete cascade,
  secret_hash text not null
);

-- Wiederherstellung: Code (nur als Hash) und weitere Anmeldungen (z. B. nach gelöschten Browserdaten, zweites Gerät)
alter table public.wp_secrets add column if not exists code_hash text;
create table if not exists public.wp_logins (
  player_id uuid not null references public.wp_players (id) on delete cascade,
  secret_hash text not null,
  created_at timestamptz not null default now(),
  primary key (player_id, secret_hash)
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

-- Santa Claus: fiktiver Spieler mit dem schnellsten Weg, den die Spielregeln erlauben, aber knapp schlagbar.
-- Rudolphs Nachtflug gibt es erst nach 3 selbst gelösten Türchen in Folge und er löst höchstens die nächsten 2
-- (0:01). Bester Weg: 3 lösen, 2 fliegen, … → geflogen: 4, 5, 9, 10, 14, 15, 19, 20, 24 (1000 ms).
-- Alle anderen Türchen in Rekordzeit: 120 ms pro Feld (n² · 120 ms, etwas schneller als die besten echten Spieler).
-- Geheimlevel 25 ist das Basketball-Duell: Santa holt 12 Punkte (48000 ms, siehe weiter unten), 3 ★.
-- Sterne: überall 3 (75 ★), ohne Sturm-Bonus. Wer alles schafft und Sturm-Sterne holt oder Santa im Duell schlägt, überholt ihn.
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
         case when l in (4, 5, 9, 10, 14, 15, 19, 20, 24) then 1000
              when l = 25 then 48000
              else (case when l <= 2 then 5 when l <= 8 then 6 when l <= 16 then 7 else 8 end) ^ 2 * 120 end,
         3
  from generate_series(1, 25) l
  on conflict (player_id, level) do update set best_ms = excluded.best_ms, stars = excluded.stars;

alter table public.wp_players enable row level security;
alter table public.wp_secrets enable row level security;
alter table public.wp_scores enable row level security;
alter table public.wp_logins enable row level security;
revoke all on table public.wp_players, public.wp_secrets, public.wp_scores, public.wp_logins from anon, authenticated, public;

-- ---------- Hilfsfunktionen (nicht öffentlich) ----------
create or replace function public.wp_hash(p_secret text) returns text
language sql immutable set search_path = public, pg_temp
as $$ select encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex') $$;

create or replace function public.wp_auth(p_id uuid, p_secret text) returns void
language plpgsql set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from wp_secrets where player_id = p_id and secret_hash = wp_hash(p_secret))
     and not exists (select 1 from wp_logins where player_id = p_id and secret_hash = wp_hash(p_secret)) then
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

-- Neustart: alle eigenen Ergebnisse löschen, Spitzname, Konto und Wiederherstellungs-Code bleiben (Santa nicht)
create or replace function public.wp_reset(p_id uuid, p_secret text) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform wp_auth(p_id, p_secret);
  if exists (select 1 from wp_players where id = p_id and npc) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  delete from wp_scores where player_id = p_id;
  update wp_players set bonus_s = 0 where id = p_id;
  return json_build_object('reset', true);
end $$;

-- Ergebnisse hochladen (Stapel): p_scores = [{"l":12,"t":34567,"s":3}, ...]
-- Sondereintrag {"l":0,"b":42}: Zeitgutschrift in Sekunden (steigt nur, höchstens 600).
create or replace function public.wp_submit(p_id uuid, p_secret text, p_scores json) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
declare r json; lvl int; ms int; st int; bs int; ok int := 0; bad int := 0;
begin
  perform wp_auth(p_id, p_secret);
  if json_typeof(p_scores) <> 'array' or json_array_length(p_scores) > 26 then -- 25 Level + Gutschrift
    raise exception 'bad_payload' using errcode = '22023';
  end if;
  for r in select * from json_array_elements(p_scores) loop
    begin
      lvl := (r ->> 'l')::int; ms := (r ->> 't')::int; st := (r ->> 's')::int; bs := (r ->> 'b')::int;
    exception when others then
      bad := bad + 1; continue;
    end;
    if lvl = 0 then
      if bs is null or bs < 0 or bs > 600 or exists (select 1 from wp_players where id = p_id and npc) then
        bad := bad + 1; continue;
      end if;
      update wp_players set bonus_s = greatest(bonus_s, bs) where id = p_id;
      ok := ok + 1; continue;
    end if;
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

-- Wiederherstellungs-Code: 12 Zeichen (ohne 0/O/1/I), ~60 Bit; nur der Hash wird gespeichert.
-- Jeder Aufruf erzeugt einen neuen Code, der alte gilt dann nicht mehr.
create or replace function public.wp_code_norm(p_code text) returns text
language sql immutable set search_path = public, pg_temp
as $$ select regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g') $$;

create or replace function public.wp_code(p_id uuid, p_secret text) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
declare abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; u bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  c text := ''; i int;
begin
  perform wp_auth(p_id, p_secret);
  -- zufällige Bytes der UUID (ohne die Versions-/Varianten-Bytes 6 und 8), ohne pgcrypto
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14] loop c := c || substr(abc, (get_byte(u, i) % 32) + 1, 1); end loop;
  update wp_secrets set code_hash = wp_hash(c) where player_id = p_id;
  return json_build_object('code', substr(c, 1, 4) || '-' || substr(c, 5, 4) || '-' || substr(c, 9, 4));
end $$;

-- Konto mit Spitzname + Code zurückholen: neue Anmeldung für dieses Gerät, dazu alle Ergebnisse
create or replace function public.wp_restore(p_name text, p_code text) returns json
language plpgsql security definer set search_path = public, pg_temp
as $$
declare pid uuid; pname text; sec text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select p.id, p.name into pid, pname from wp_players p join wp_secrets s on s.player_id = p.id
   where lower(p.name) = lower(btrim(coalesce(p_name, ''))) and s.code_hash is not null
     and s.code_hash = wp_hash(wp_code_norm(p_code));
  if pid is null then
    perform pg_sleep(0.5); -- Raten bremsen
    raise exception 'bad_code' using errcode = '28000';
  end if;
  insert into wp_logins (player_id, secret_hash) values (pid, wp_hash(sec));
  return json_build_object('id', pid, 'secret', sec, 'name', pname,
    'bonus', (select bonus_s from wp_players where id = pid),
    'scores', coalesce((select json_agg(json_build_object('l', level, 't', best_ms, 's', stars) order by level)
                        from wp_scores where player_id = pid), '[]'::json));
end $$;

-- Geheimlevel 25 = Basketball-Duell: gespeichert wird 60000 − 1000 · Punkte (0–30; Freiwurf 1, Dreier 3), damit „kleiner = besser“ gilt.
-- Ältere Einträge aus dem früheren Rätsel zählen als 0 Punkte (Sterne bleiben); erneut ausführen ändert nichts.
update public.wp_scores set best_ms = 60000
 where level = 25 and not (best_ms between 30000 and 60000 and best_ms % 1000 = 0);

-- Gesamtrangliste: meiste Sterne, dann meiste Level, dann geringste Gesamtzeit (nur Türchen 1–24; Level 25 hat keine Zeit)
-- abzüglich der Zeitgutschrift (bonus_s, nie unter 0).
-- Santa Claus (npc) steht nur bei Gleichstand vorne. fly = per Rudolphs Nachtflug geschaffte Türchen (genau 1000 ms),
-- secret = Geheimlevel gelöst. Das Spiel zeigt dafür nur Symbole, ohne Erklärung.
create or replace function public.wp_leaderboard(p_limit int default 50, p_id uuid default null) returns json
language sql stable security definer set search_path = public, pg_temp
as $$
  with agg as (
    select p.id, p.name, p.npc, coalesce(sum(s.stars), 0)::int as stars, count(s.level)::int as solved,
           greatest(0, coalesce(sum(s.best_ms) filter (where s.level <= 24), 0) - p.bonus_s * 1000)::bigint as total_ms,
           p.bonus_s as bonus,
           count(*) filter (where s.best_ms = 1000 and s.level <= 24)::int as fly,
           bool_or(s.level = 25) as secret
    from wp_players p join wp_scores s on s.player_id = p.id
    group by p.id, p.name, p.npc, p.bonus_s
  ), ranked as (
    select *, rank() over (order by stars desc, solved desc, total_ms asc) as rnk from agg
  )
  select json_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select json_agg(json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved,
                       'ms', total_ms, 'bonus', bonus, 'fly', fly, 'secret', secret, 'npc', npc, 'me', id = p_id) order by rnk, npc desc, name)
                     from (select * from ranked order by rnk, npc desc, name limit least(greatest(coalesce(p_limit, 50), 1), 100)) t), '[]'::json),
    'me', (select json_build_object('rank', rnk, 'name', name, 'stars', stars, 'solved', solved,
                                    'ms', total_ms, 'bonus', bonus, 'fly', fly, 'secret', secret) from ranked where id = p_id)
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

-- Supabase Auth wird nicht gebraucht (Spieler haben nur Spitznamen, keine E-Mail): neue Auth-Konten sind gesperrt.
-- Zusätzlich im Dashboard unter Authentication → Sign In / Providers „Allow new users to sign up“ ausschalten.
create or replace function public.wp_block_auth_signup() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  raise exception 'signups_disabled' using errcode = '42501';
end $$;
revoke all on function public.wp_block_auth_signup() from public, anon, authenticated;
do $$
begin
  if to_regclass('auth.users') is not null then -- nur auf Supabase (lokale Test-Datenbank hat kein auth-Schema)
    drop trigger if exists wp_block_signup on auth.users;
    create trigger wp_block_signup before insert on auth.users for each row execute function public.wp_block_auth_signup();
  end if;
end $$;

-- Rechte: nur die öffentlichen Funktionen sind aufrufbar
revoke all on function public.wp_hash(text), public.wp_auth(uuid, text), public.wp_clean_name(text), public.wp_level_n(int),
  public.wp_code_norm(text) from public, anon, authenticated;
revoke all on function public.wp_register(text), public.wp_rename(uuid, text, text), public.wp_delete(uuid, text),
  public.wp_submit(uuid, text, json), public.wp_leaderboard(int, uuid), public.wp_level_top(int, uuid),
  public.wp_code(uuid, text), public.wp_restore(text, text), public.wp_reset(uuid, text) from public;
grant execute on function public.wp_register(text), public.wp_rename(uuid, text, text), public.wp_delete(uuid, text),
  public.wp_submit(uuid, text, json), public.wp_leaderboard(int, uuid), public.wp_level_top(int, uuid),
  public.wp_code(uuid, text), public.wp_restore(text, text), public.wp_reset(uuid, text) to anon, authenticated;
