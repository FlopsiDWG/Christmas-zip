// Ende-zu-Ende-Test der Rangliste ohne echtes Supabase:
// Playwright fängt die Aufrufe an https://wp-test.supabase.co/rest/v1/rpc/* ab und führt sie
// in einer lokalen PostgreSQL-Datenbank mit supabase/schema.sql als Rolle "anon" aus.
//
//   PGURL=postgres://postgres:pw@127.0.0.1/wp node tools/leaderboard-test.mjs
// (pg ist devDependency, Playwright vorinstalliert; die DB muss schema.sql und die Rollen anon/authenticated enthalten)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const pg = require('pg');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_ = 'https://wp-test.supabase.co', KEY = 'sb_publishable_testkey123';
const html = path.join(os.tmpdir(), 'weihnachtspfad-lbtest.html');
execFileSync('node', [path.join(root, 'tools/build.mjs'), '--out', html], { env: { ...process.env, LB_URL: URL_, LB_KEY: KEY } });

const db = new pg.Client({ connectionString: process.env.PGURL || 'postgres://postgres:wptest@127.0.0.1/wp' });
await db.connect();
await db.query('truncate wp_players cascade');

let ok = true;
const check = (c, label) => { console.log((c ? '✔ ' : '✘ ') + label); if (!c) ok = false; };
const seenHeaders = [];
let offline = false;

async function handle(route) {
  const req = route.request();
  seenHeaders.push(req.headers());
  if (offline) return route.abort('internetdisconnected');
  const fn = req.url().split('/rpc/')[1];
  if (!/^wp_[a-z_]+$/.test(fn)) return route.fulfill({ status: 404, body: '{}' });
  const args = JSON.parse(req.postData() || '{}');
  const keys = Object.keys(args);
  const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})::text as r`;
  const vals = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
  try {
    await db.query('begin'); await db.query('set local role anon');
    const r = await db.query(sql, vals);
    await db.query('commit');
    return route.fulfill({ status: 200, contentType: 'application/json', body: r.rows[0].r });
  } catch (e) {
    await db.query('rollback');
    const status = e.code === '23505' ? 409 : e.code === '28000' ? 403 : 400;
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code: e.code, message: e.message }) });
  }
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function player() {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'file://' }).catch(() => {});
  await ctx.route(URL_ + '/**', handle);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'JS-Fehler: ' + e));
  await page.addInitScript(() => { window.__lowfx = true; });
  await page.goto('file://' + html);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp };
}
// Level per Finger lösen (3D-Brett: Feldmitten über die Kamera projiziert; Tunnel = neu ansetzen)
async function solve({ page, cdp }, level) {
  await page.evaluate((l) => { window.__setPar(0, 0); window.__game.start(l); }, level);
  await page.waitForTimeout(300);
  const { pts, jumps } = await page.evaluate(() => {
    const L = window.__game.level();
    const jump = (a, b) => L.tunnels.some(([p, q]) => (a === p && b === q) || (a === q && b === p));
    return { pts: L.sol.map((c) => window.__game.cellCenter(c)), jumps: L.sol.map((c, i) => i > 0 && jump(L.sol[i - 1], c)) };
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
  for (let i = 1; i < pts.length; i++) {
    if (jumps[i]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[i]] });
    } else await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pts[i]] });
    await page.waitForTimeout(130); // realistisch langsam (Mindestzeit 100 ms/Feld)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForSelector('#win.on');
}
const text = (page, sel) => page.textContent(sel);

// --- Spieler A: löst erst, tritt dann bei (Fortschritt wird übernommen) ---
const A = await player();
check(await A.page.isVisible('#bRank'), 'Ranglisten-Knopf sichtbar, wenn konfiguriert');
await solve(A, 1);
await A.page.waitForSelector('#wRank .lnk');
check((await text(A.page, '#wRank')).includes('eintragen'), 'Gewonnen-Dialog bietet Eintragen an');
await A.page.click('#wRank .lnk');
await A.page.fill('#rName', 'a');
await A.page.click('#rSubmit');
await A.page.waitForFunction(() => document.getElementById('rErr').textContent.length > 0);
check((await text(A.page, '#rErr')).includes('2 bis 20'), 'Zu kurzer Name wird abgelehnt');
await A.page.fill('#rName', 'Rud<olf');
await A.page.click('#rSubmit');
await A.page.waitForFunction(() => document.getElementById('rErr').textContent.includes('Buchstaben'));
check(true, 'Name mit Sonderzeichen wird abgelehnt');
await A.page.fill('#rName', 'Rudolf');
await A.page.click('#rSubmit');
await A.page.waitForSelector('#rList li.me');
check((await text(A.page, '#rList')).includes('Rudolf'), 'Rudolf steht nach dem Eintragen in der Rangliste (Fortschritt übernommen)');
const h = seenHeaders[seenHeaders.length - 1];
check(h.apikey === KEY && !h.authorization, 'Schlüssel im apikey-Header, kein Authorization-Header');

// --- Spieler B: Name doppelt, dann eintragen, lösen, offline lösen ---
const B = await player();
await B.page.click('#bRank');
await B.page.waitForSelector('#rJoin:not([hidden])');
await B.page.fill('#rName', 'rudolf');
await B.page.click('#rSubmit');
await B.page.waitForFunction(() => document.getElementById('rErr').textContent.includes('vergeben'));
check(true, 'Doppelter Name (Groß/Klein egal) wird abgelehnt');
await B.page.fill('#rName', 'Elfe Emma');
await B.page.click('#rSubmit');
await B.page.waitForSelector('#rMe:not([hidden])');
await solve(B, 1);
await B.page.waitForFunction(() => /Platz \d+ von 2/.test(document.getElementById('wRank').textContent));
if (process.env.SHOTS) await B.page.screenshot({ path: path.join(process.env.SHOTS, 'lb-win.png') });
check(true, 'Gewonnen-Dialog zeigt "Platz x von 2 in Level 1": ' + (await text(B.page, '#wRank')).slice(0, 60));
offline = true;
await B.page.click('#wNext');
await solve(B, 2);
await B.page.waitForFunction(() => document.getElementById('wRank').textContent.includes('Offline'));
check((await B.page.evaluate(() => window.__game.pending())) === 1, 'Offline: Ergebnis wird zwischengespeichert');
offline = false;
await B.page.reload();
await B.page.waitForFunction(() => window.__ready === true && window.__game.pending() === 0, null, { timeout: 15000 });
const lv2 = await db.query("select count(*)::int c from wp_scores s join wp_players p on p.id=s.player_id where p.name='Elfe Emma' and level=2");
check(lv2.rows[0].c === 1, 'Nach dem Neuladen wird das Offline-Ergebnis nachgereicht');
await B.page.click('#bRank');
await B.page.waitForFunction(() => document.querySelectorAll('#rList li').length === 2);
if (process.env.SHOTS) await B.page.screenshot({ path: path.join(process.env.SHOTS, 'lb-rank.png') });
check((await text(B.page, '#rList li.me')).includes('Elfe Emma'), 'Eigene Zeile in der Rangliste hervorgehoben');
check((await text(B.page, '#rList li:first-child')).includes('Elfe Emma'), 'Mehr Sterne/Level = Platz 1');

// Umbenennen
await B.page.click('#rRename');
await B.page.fill('#rName', 'Weihnachtself');
await B.page.click('#rSubmit');
await B.page.waitForFunction(() => document.getElementById('rMyName').textContent === 'Weihnachtself');
check((await db.query("select count(*)::int c from wp_players where name='Weihnachtself'")).rows[0].c === 1, 'Umbenennen funktioniert');

// Austreten (A): zweimal tippen
await A.page.click('#rLeave');
await A.page.click('#rLeave');
await A.page.waitForSelector('#rJoin:not([hidden])');
check((await db.query("select count(*)::int c from wp_players where name='Rudolf'")).rows[0].c === 0, 'Austreten löscht Spieler samt Ergebnissen');

// Rangliste wird zurückgesetzt (alle Spieler gelöscht): neu anmelden lädt den lokalen Fortschritt wieder hoch
const mine = await B.page.evaluate(() => { const s = JSON.parse(localStorage.getItem("weihnachtspfad_v2")); return { n: Object.keys(s.solved).length, stars: Object.values(s.solved).reduce((a, x) => a + x.s, 0) }; });
await db.query('truncate wp_players cascade');
await B.page.click('#rBack');
await B.page.click('#bRank');
await B.page.waitForFunction(() => !document.getElementById('rJoin').hidden, null, { timeout: 8000 }).catch(() => {});
check(!(await B.page.isHidden('#rJoin')), 'Nach dem Zurücksetzen bietet die Rangliste sofort das neue Eintragen an');
await B.page.fill('#rName', 'Elfe Emma');
await B.page.click('#rSubmit');
await B.page.waitForSelector('#rList li.me');
const back = (await db.query("select count(*)::int c, coalesce(sum(stars),0)::int st from wp_scores s join wp_players p on p.id=s.player_id where p.name='Elfe Emma'")).rows[0];
check(back.c === mine.n && back.st === mine.stars, `Neu angemeldet: alle ${mine.n} Ergebnisse / ${mine.stars} Sterne wieder hochgeladen (DB: ${back.c} / ${back.st})`);

// Pflicht-Anmeldung: neuer Spieler tippt ein Türchen → erst Anmelden, dann startet genau dieses Türchen
const C = await player();
await C.page.click('.door', { force: true });
await C.page.waitForSelector('#rank.on');
check((await text(C.page, '#rJoinTxt')).includes('Bevor es losgeht'), 'Ohne Anmeldung führt ein Türchen erst zur Anmeldung');
await C.page.click('#rBack');
await C.page.click('.door', { force: true });
await C.page.waitForSelector('#rank.on');
check(await C.page.isHidden('#game.on'), 'Zurück ins Menü geht, aber ohne Anmeldung startet kein Türchen');
await C.page.fill('#rName', 'Wichtel');
await C.page.click('#rSubmit');
// erst Wiederherstellungs-Code zeigen, dann „Los geht's: Türchen 1“
await C.page.waitForSelector('#rGo:not([hidden])');
check(/[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}/.test(await text(C.page, '#rank')) && (await text(C.page, '#rGo')).includes('Türchen 1'),
  'Nach dem Anmelden: Code sichtbar und „Los geht\'s: Türchen 1“');
check(await C.page.isHidden('#game.on'), 'Ohne Antippen von „Los geht\'s“ startet das Türchen noch nicht');
await C.page.click('#rGo');
await C.page.waitForSelector('#game.on');
check((await C.page.evaluate(() => window.__game.state().door)) === 1, 'Nach „Los geht\'s“ startet das angetippte Türchen');
// nach dem Level: Zeiten der Gegner
await solve(C, 1);
await C.page.waitForFunction(() => document.querySelectorAll('#wRank ol li').length >= 2);
const wr = await text(C.page, '#wRank');
check(wr.includes('Elfe Emma') && wr.includes('Wichtel') && /\d:\d\d/.test(wr), 'Gewonnen-Dialog zeigt die Zeiten der Gegner: ' + wr.replace(/\s+/g, ' ').slice(0, 80));

// Konto wechseln: Warnung „von vorne“, neues Konto startet leer, altes bleibt auf dem Gerät und ist zurückholbar
const nSolved = () => B.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("weihnachtspfad_v2")).solved).length);
const before = await nSolved();
await B.page.click('#rSwitch');
await B.page.waitForSelector('#rSwitchBox:not([hidden])');
check((await text(B.page, '#rSwitchBox')).includes('von vorne'), 'Konto wechseln warnt: neues Konto startet von vorne');
await B.page.click('#rNewAcc');
await B.page.waitForFunction(() => window.__ready === true && document.getElementById('rank').classList.contains('on') && !document.getElementById('rJoin').hidden, null, { timeout: 30000 });
check((await nSolved()) === 0, 'Neues Konto startet ohne gelöste Türchen');
check(await B.page.isVisible('#rSwitch2'), 'Vor dem Anmelden führt ein Link zurück zu gespeicherten Konten');
await B.page.fill('#rName', 'Rentier');
await B.page.click('#rSubmit');
await B.page.waitForSelector('#rMe:not([hidden])');
const cnt = async (n) => (await db.query("select count(*)::int c from wp_scores s join wp_players p on p.id=s.player_id where p.name=$1", [n])).rows[0].c;
check((await cnt('Rentier')) === 0 && (await cnt('Elfe Emma')) === before, `Neues Konto ohne Ergebnisse, altes behält seine ${before}`);
await B.page.click('#rSwitch');
await B.page.waitForSelector('#rSwitchBox button.acc');
await B.page.click('#rSwitchBox button.acc');
await B.page.waitForFunction(() => window.__ready === true && document.getElementById('rMyName').textContent === 'Elfe Emma', null, { timeout: 30000 });
check((await nSolved()) === before, 'Zurückwechseln holt das alte Konto samt Fortschritt');

// Teilen (Fallback: in Zwischenablage kopieren)
await B.page.click('#rBack');
await B.page.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined }); } catch (e) {} });
await B.page.click('#bShare');
await B.page.waitForSelector('#toast.on');
check((await text(B.page, '#toast')).length > 0, 'Einladen zeigt Rückmeldung: ' + (await text(B.page, '#toast')));

await browser.close();
await db.end();
process.exit(ok ? 0 : 1);
