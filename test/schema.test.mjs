// Rangliste: supabase/schema.sql gegen eine echte PostgreSQL-Datenbank (übersprungen, wenn keine erreichbar ist)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const pg = createRequire(import.meta.url)("pg");
const BASE = process.env.PGURL || "postgres://postgres:wptest@127.0.0.1/postgres";
const SQL = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
const LEVELS = JSON.parse(readFileSync(new URL("../levels.json", import.meta.url), "utf8")).levels;
// alter Stand (1000 Level, 3 Sterne), um die Umstellung zu prüfen
const OLD = `create table public.wp_players (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
create table public.wp_scores (player_id uuid not null references public.wp_players (id) on delete cascade,
  level int not null check (level between 1 and 1000), best_ms int not null check (best_ms > 0),
  stars smallint not null check (stars between 1 and 3), updated_at timestamptz not null default now(), primary key (player_id, level));
insert into wp_players (id, name) values ('00000000-0000-0000-0000-000000000001', 'Alt');
insert into wp_scores values ('00000000-0000-0000-0000-000000000001', 400, 99999, 3, now());`;

async function freshDb(t, old) {
  const admin = new pg.Client({ connectionString: BASE });
  try { await admin.connect(); } catch (e) { t.skip("keine PostgreSQL-Datenbank erreichbar"); return null; }
  const name = "wp_t_" + Math.random().toString(36).slice(2, 10);
  await admin.query(`create database ${name}`);
  for (const r of ["anon", "authenticated"]) await admin.query(`do $$ begin create role ${r} nologin; exception when duplicate_object then null; end $$`);
  const db = new pg.Client({ connectionString: BASE.replace(/\/[^/]*$/, "/" + name) });
  await db.connect();
  if (old) await db.query(OLD);
  await db.query(SQL);
  t.after(async () => { await db.end(); await admin.query(`drop database ${name}`); await admin.end(); });
  return db;
}
const call = async (db, sql, args) => {
  await db.query("begin"); await db.query("set local role anon");
  try { const r = await db.query(sql, args); await db.query("commit"); return r.rows[0].r; } catch (e) { await db.query("rollback"); throw e; }
};

test("wp_level_n passt zu jedem der 25 Level", async (t) => {
  const db = await freshDb(t); if (!db) return;
  for (let i = 1; i <= 25; i++) {
    const { rows } = await db.query("select public.wp_level_n($1) as n", [i]);
    assert.equal(rows[0].n, LEVELS[i - 1].n, `Level ${i}`);
  }
});

test("wp_submit: Level 1–25 und Sterne 1–4 angenommen, sonst abgelehnt", async (t) => {
  const db = await freshDb(t); if (!db) return;
  const reg = JSON.parse(await call(db, "select public.wp_register($1)::text as r", ["Elfe"]));
  const sub = (scores) => call(db, "select public.wp_submit($1, $2, $3)::text as r", [reg.id, reg.secret, JSON.stringify(scores)]).then(JSON.parse);
  assert.deepEqual(await sub([{ l: 25, t: 60000, s: 4 }, { l: 1, t: 5000, s: 3 }]), { accepted: 2, rejected: 0 });
  assert.deepEqual(await sub([{ l: 26, t: 60000, s: 3 }, { l: 3, t: 60000, s: 5 }, { l: 0, t: 60000, s: 1 }]), { accepted: 0, rejected: 3 });
  // Mindestzeit je Gittergröße: 8×8 → 6400 ms
  assert.deepEqual(await sub([{ l: 20, t: 6000, s: 3 }]), { accepted: 0, rejected: 1 });
  // Rudolphs Nachtflug: genau 1000 ms für Türchen 1–24, nicht fürs Geheimlevel (Basketball)
  assert.deepEqual(await sub([{ l: 20, t: 1000, s: 4 }, { l: 21, t: 1001, s: 3 }, { l: 25, t: 1000, s: 4 }]), { accepted: 1, rejected: 2 });
  const lb = JSON.parse(await call(db, "select public.wp_leaderboard(50, $1)::text as r", [reg.id]));
  assert.equal(lb.me.stars, 11);
});

test("Umstellung vom alten Stand: alte Level > 25 verschwinden, neue Grenzen gelten", async (t) => {
  const db = await freshDb(t, true); if (!db) return;
  const { rows } = await db.query("select count(*)::int as c from wp_scores where level > 25");
  assert.equal(rows[0].c, 0);
  await assert.rejects(db.query("insert into wp_scores values ('00000000-0000-0000-0000-000000000001', 30, 99999, 3, now())"));
  await db.query("insert into wp_scores values ('00000000-0000-0000-0000-000000000001', 25, 99999, 4, now())");
  await db.query(SQL); // erneut ausführen bleibt gefahrlos
  // altes Rätsel-Ergebnis im Geheimlevel → 0 Körbe, Sterne bleiben
  const r25 = await db.query("select best_ms, stars from wp_scores where player_id = '00000000-0000-0000-0000-000000000001' and level = 25");
  assert.deepEqual(r25.rows[0], { best_ms: 60000, stars: 4 });
});

test("Geheimlevel 25 = Basketball-Duell: nur 60000 − 1000·Punkte (0–30), zählt nicht zur Gesamtzeit; erneutes Ausführen behält Ergebnisse", async (t) => {
  const db = await freshDb(t); if (!db) return;
  const reg = JSON.parse(await call(db, "select public.wp_register($1)::text as r", ["Korbjäger"]));
  const sub = (scores) => call(db, "select public.wp_submit($1, $2, $3)::text as r", [reg.id, reg.secret, JSON.stringify(scores)]).then(JSON.parse);
  assert.deepEqual(await sub([{ l: 25, t: 29000, s: 4 }, { l: 25, t: 12345, s: 4 }, { l: 25, t: 61000, s: 1 }, { l: 25, t: 52500, s: 3 }]), { accepted: 0, rejected: 4 });
  assert.deepEqual(await sub([{ l: 25, t: 54000, s: 2 }, { l: 1, t: 5000, s: 3 }]), { accepted: 2, rejected: 0 });
  assert.deepEqual(await sub([{ l: 25, t: 37000, s: 4 }]), { accepted: 1, rejected: 0 });
  const lb = JSON.parse(await call(db, "select public.wp_leaderboard(50, $1)::text as r", [reg.id]));
  assert.equal(lb.me.ms, 5000, "nur Türchen 1–24 zählen zur Zeit"); assert.equal(lb.me.stars, 7); assert.equal(lb.me.secret, true);
  await db.query(SQL);
  const { rows } = await db.query("select best_ms from wp_scores where player_id = $1 and level = 25", [reg.id]);
  assert.equal(rows[0].best_ms, 37000);
});

test("Wiederherstellung: Code holen, mit Name + Code zurück, alte Anmeldung bleibt gültig", async (t) => {
  const db = await freshDb(t); if (!db) return;
  const reg = JSON.parse(await call(db, "select public.wp_register($1)::text as r", ["Rentier"]));
  await call(db, "select public.wp_submit($1, $2, $3)::text as r", [reg.id, reg.secret, JSON.stringify([{ l: 1, t: 5000, s: 3 }, { l: 2, t: 1000, s: 3 }])]);
  // ohne Code geht nichts
  await assert.rejects(call(db, "select public.wp_restore($1, $2)::text as r", ["Rentier", ""]), /bad_code/);
  await assert.rejects(call(db, "select public.wp_code($1, $2)::text as r", [reg.id, "falsch"]), /unauthorized/);
  const { code } = JSON.parse(await call(db, "select public.wp_code($1, $2)::text as r", [reg.id, reg.secret]));
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  await assert.rejects(call(db, "select public.wp_restore($1, $2)::text as r", ["Elch", code]), /bad_code/, "falscher Name");
  // Groß/Kleinschreibung und Bindestriche egal
  const back = JSON.parse(await call(db, "select public.wp_restore($1, $2)::text as r", ["rentier", code.toLowerCase().replace(/-/g, " ")]));
  assert.equal(back.id, reg.id); assert.equal(back.name, "Rentier"); assert.notEqual(back.secret, reg.secret);
  assert.deepEqual(back.scores, [{ l: 1, t: 5000, s: 3 }, { l: 2, t: 1000, s: 3 }]);
  // beide Anmeldungen funktionieren
  for (const sec of [reg.secret, back.secret]) {
    assert.deepEqual(JSON.parse(await call(db, "select public.wp_submit($1, $2, $3)::text as r", [reg.id, sec, JSON.stringify([{ l: 3, t: 9000, s: 2 }])])), { accepted: 1, rejected: 0 });
  }
  // neuer Code ersetzt den alten
  const { code: c2 } = JSON.parse(await call(db, "select public.wp_code($1, $2)::text as r", [reg.id, back.secret]));
  await assert.rejects(call(db, "select public.wp_restore($1, $2)::text as r", ["Rentier", code]), /bad_code/);
  assert.equal(JSON.parse(await call(db, "select public.wp_restore($1, $2)::text as r", ["Rentier", c2])).id, reg.id);
  // Austreten löscht auch die Anmeldungen
  await call(db, "select public.wp_delete($1, $2)::text as r", [reg.id, back.secret]);
  const { rows } = await db.query("select count(*)::int as c from wp_logins");
  assert.equal(rows[0].c, 0);
  // Tabellen bleiben für anon gesperrt
  await assert.rejects(call(db, "select count(*) as r from wp_logins", []));
});

const SANTA = "5a47a000-c1a0-4500-8000-000000002412";
test("Santa Claus: schnellster Weg, knapp schlagbar, nicht anmeld- oder löschbar", async (t) => {
  const db = await freshDb(t); if (!db) return;
  const reg = JSON.parse(await call(db, "select public.wp_register($1)::text as r", ["Elfe"]));
  const sub = (scores) => call(db, "select public.wp_submit($1, $2, $3)::text as r", [reg.id, reg.secret, JSON.stringify(scores)]);
  const board = async () => JSON.parse(await call(db, "select public.wp_leaderboard(50, $1)::text as r", [reg.id]));
  // gleich gut wie Santa (gleiche Zeiten, 3 Sterne): gleicher Platz 1, Santa wird zuerst gelistet
  const FLY = [4, 5, 9, 10, 14, 15, 19, 20, 24], N = (l) => (l <= 2 ? 5 : l <= 8 ? 6 : l <= 16 ? 7 : 8);
  // Türchen 25: Basketball-Duell, Santa holt 12 Punkte → 60000 − 12000 ms (zählt nicht zur Gesamtzeit)
  const santaMs = (l) => (l === 25 ? 48000 : FLY.includes(l) ? 1000 : N(l) * N(l) * 120);
  const total = Array.from({ length: 24 }, (_, i) => santaMs(i + 1)).reduce((a, b) => a + b, 0);
  await sub(Array.from({ length: 25 }, (_, i) => ({ l: i + 1, t: santaMs(i + 1), s: 3 })));
  let lb = await board();
  const s = lb.top[0];
  assert.equal(s.name, "Santa Claus"); assert.equal(s.npc, true); assert.equal(s.rank, 1);
  assert.equal(s.solved, 25); assert.equal(s.fly, 9); assert.equal(s.secret, true);
  assert.equal(s.ms, total); assert.equal(total, 94200); assert.equal(s.stars, 75);
  assert.equal(lb.me.rank, 1); assert.equal(lb.top[1].me, true); assert.equal(lb.top[1].npc, false);
  assert.equal(lb.me.fly, 9); assert.equal(lb.me.secret, true); assert.equal(lb.me.ms, total);
  // Türchen 1 ist nicht flugfähig: Santa braucht 5×5 · 120 ms = 3 s
  const t1 = JSON.parse(await call(db, "select public.wp_level_top(1, null)::text as r", []));
  assert.equal(t1.top[0].name, "Santa Claus"); assert.equal(t1.top[0].ms, 3000);
  // ein Sturm-Bonusstern mehr: Santa ist geschlagen
  await sub([{ l: 4, t: 1000, s: 4 }]);
  lb = await board();
  assert.equal(lb.top[0].me, true); assert.equal(lb.me.rank, 1);
  assert.equal(lb.top[1].name, "Santa Claus"); assert.equal(lb.top[1].rank, 2);
  // der Name ist vergeben, ohne Geheimnis/Code kommt niemand an Santas Konto
  await assert.rejects(call(db, "select public.wp_register($1)::text as r", ["santa claus"]));
  await assert.rejects(call(db, "select public.wp_restore($1, $2)::text as r", ["Santa Claus", "AAAA-AAAA-AAAA"]), /bad_code/);
  await assert.rejects(call(db, "select public.wp_delete($1, $2)::text as r", [SANTA, ""]), /unauthorized/);
  // Flug-Türchen: Santa ganz vorne mit 0:01
  const top = JSON.parse(await call(db, "select public.wp_level_top(9, null)::text as r", []));
  assert.equal(top.top[0].name, "Santa Claus"); assert.equal(top.top[0].ms, 1000);
  await db.query(SQL); // erneut ausführen bleibt gefahrlos
  const { rows } = await db.query("select count(*)::int as c from wp_scores where player_id = $1", [SANTA]);
  assert.equal(rows[0].c, 25);
});

test("Santa Claus: heißt schon ein echter Spieler so, bleibt der unberührt", async (t) => {
  const admin = new pg.Client({ connectionString: BASE });
  try { await admin.connect(); } catch (e) { t.skip("keine PostgreSQL-Datenbank erreichbar"); return; }
  const name = "wp_t_" + Math.random().toString(36).slice(2, 10);
  await admin.query(`create database ${name}`);
  const db = new pg.Client({ connectionString: BASE.replace(/\/[^/]*$/, "/" + name) });
  await db.connect();
  t.after(async () => { await db.end(); await admin.query(`drop database ${name}`); await admin.end(); });
  await db.query(`create table public.wp_players (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
    create unique index wp_players_name_ci on public.wp_players (lower(name));
    insert into wp_players (id, name) values ('00000000-0000-0000-0000-000000000002', 'santa claus');`);
  await db.query(SQL);
  const { rows } = await db.query("select id, name, npc from wp_players order by name");
  assert.deepEqual(rows.map((r) => [r.name, r.npc]), [["Echter Santa Claus", true], ["santa claus", false]]);
});

test("Neustart: wp_reset löscht nur die eigenen Ergebnisse; Name, Anmeldung und Code bleiben; Santa nicht", async (t) => {
  const db = await freshDb(t); if (!db) return;
  const reg = JSON.parse(await call(db, "select public.wp_register($1)::text as r", ["Wichtel"]));
  const other = JSON.parse(await call(db, "select public.wp_register($1)::text as r", ["Rudi"]));
  const sub = (p, sc) => call(db, "select public.wp_submit($1, $2, $3)::text as r", [p.id, p.secret, JSON.stringify(sc)]);
  await sub(reg, [{ l: 1, t: 5000, s: 3 }, { l: 2, t: 6000, s: 2 }]); await sub(other, [{ l: 1, t: 4000, s: 3 }]);
  const { code } = JSON.parse(await call(db, "select public.wp_code($1, $2)::text as r", [reg.id, reg.secret]));
  await assert.rejects(call(db, "select public.wp_reset($1, $2)::text as r", [reg.id, "falsch"]), /unauthorized/);
  assert.deepEqual(JSON.parse(await call(db, "select public.wp_reset($1, $2)::text as r", [reg.id, reg.secret])), { reset: true });
  const lb = JSON.parse(await call(db, "select public.wp_leaderboard(50, $1)::text as r", [reg.id]));
  assert.equal(lb.me, null, "ohne Ergebnisse nicht mehr in der Rangliste");
  assert.ok(lb.top.some((r) => r.name === "Rudi"), "andere bleiben");
  // dieselbe Anmeldung spielt weiter, neue (auch schlechtere) Zeiten zählen
  assert.deepEqual(JSON.parse(await sub(reg, [{ l: 1, t: 9000, s: 1 }])), { accepted: 1, rejected: 0 });
  const back = JSON.parse(await call(db, "select public.wp_restore($1, $2)::text as r", ["Wichtel", code]));
  assert.deepEqual(back.scores, [{ l: 1, t: 9000, s: 1 }]);
  await assert.rejects(call(db, "select public.wp_reset($1, $2)::text as r", [SANTA, ""]), /unauthorized/);
});

test("Zeitgutschrift: {l:0,b} steigt nur, höchstens 600 s, wird von der Gesamtzeit abgezogen (nie unter 0); Restore und Reset", async (t) => {
  const db = await freshDb(t); if (!db) return;
  const reg = JSON.parse(await call(db, "select public.wp_register($1)::text as r", ["Kekskrümel"]));
  const sub = (sc) => call(db, "select public.wp_submit($1, $2, $3)::text as r", [reg.id, reg.secret, JSON.stringify(sc)]).then(JSON.parse);
  const me = async () => JSON.parse(await call(db, "select public.wp_leaderboard(50, $1)::text as r", [reg.id])).me;
  assert.deepEqual(await sub([{ l: 1, t: 50000, s: 3 }, { l: 0, b: 12 }]), { accepted: 2, rejected: 0 });
  let m = await me();
  assert.equal(m.ms, 38000); assert.equal(m.solved, 1, "Gutschrift ist kein Level");
  assert.equal("bonus" in m, false, "Rangliste zeigt die Gutschrift nicht");
  const top = JSON.parse(await call(db, "select public.wp_leaderboard(50, $1)::text as r", [reg.id])).top;
  assert.ok(top.every((r) => !("bonus" in r)));
  assert.deepEqual(await sub([{ l: 0, b: 5 }, { l: 0, b: 601 }, { l: 0, b: -1 }, { l: 0 }, { l: 0, b: "x" }]), { accepted: 1, rejected: 4 });
  assert.equal((await me()).ms, 38000, "sinkt nicht");
  await sub([{ l: 0, b: 600 }]);
  m = await me(); assert.equal(m.ms, 0, "nie unter 0");
  const { code } = JSON.parse(await call(db, "select public.wp_code($1, $2)::text as r", [reg.id, reg.secret]));
  assert.equal(JSON.parse(await call(db, "select public.wp_restore($1, $2)::text as r", ["Kekskrümel", code])).bonus, 600);
  await call(db, "select public.wp_reset($1, $2)::text as r", [reg.id, reg.secret]);
  const { rows } = await db.query("select bonus_s from wp_players where id = $1", [reg.id]);
  assert.equal(rows[0].bonus_s, 0, "Neustart setzt die Gutschrift zurück");
  await assert.rejects(call(db, "select public.wp_submit($1, $2, $3)::text as r", [SANTA, "", '[{"l":0,"b":5}]']), /unauthorized/);
  await assert.rejects(db.query("set role anon; select bonus_s from wp_players"), /permission denied/);
  await db.query("reset role");
});

test("Auth-Anmeldungen gesperrt: Trigger auf auth.users (falls vorhanden), Funktion nicht öffentlich aufrufbar", async (t) => {
  const db = await freshDb(t); if (!db) return;
  await db.query(`create schema if not exists auth; create table if not exists auth.users (id uuid primary key, email text)`);
  await db.query(SQL); // erneut ausführen legt den Trigger an
  await assert.rejects(db.query("insert into auth.users values (gen_random_uuid(), 'x@example.org')"), /signups_disabled/);
  const { rows } = await db.query("select has_function_privilege('anon', 'public.wp_block_auth_signup()', 'execute') as a");
  assert.equal(rows[0].a, false);
  await db.query(SQL); // nochmal: bleibt bei genau einem Trigger
  const { rows: tr } = await db.query("select count(*)::int as n from pg_trigger where tgname = 'wp_block_signup'");
  assert.equal(tr[0].n, 1);
  await db.query("drop schema auth cascade");
});
