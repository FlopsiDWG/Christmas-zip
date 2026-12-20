// Ende-zu-Ende-Test der Rangliste ohne echtes Supabase:
// Playwright fängt die Aufrufe an https://wp-test.supabase.co/rest/v1/rpc/* ab und führt sie
// in einer lokalen PostgreSQL-Datenbank mit supabase/schema.sql als Rolle "anon" aus.
//
//   PGURL=postgres://postgres:pw@127.0.0.1/wp node tools/leaderboard-test.mjs
// (benötigt die npm-Pakete "playwright" und "pg"; die DB muss schema.sql bereits enthalten)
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

const browser = await chromium.launch();
async function player() {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'file://' }).catch(() => {});
  await ctx.route(URL_ + '/**', handle);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'JS-Fehler: ' + e));
  await page.goto('file://' + html);
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp };
}
async function solve({ page, cdp }, level) {
  await page.evaluate((l) => startLevel(l), level);
  await page.waitForTimeout(200);
  const pts = await page.evaluate(() => {
    const r = document.getElementById('board').getBoundingClientRect(), n = G.L.n;
    return G.L.sol.map((c) => ({ x: r.left + ((c % n) + 0.5) * r.width / n, y: r.top + (Math.floor(c / n) + 0.5) * r.height / n }));
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
  for (const p of pts.slice(1)) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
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
check((await B.page.evaluate(() => Object.keys(S.pending).length)) === 1, 'Offline: Ergebnis wird zwischengespeichert');
offline = false;
await B.page.reload();
await B.page.waitForFunction(() => Object.keys(S.pending).length === 0, null, { timeout: 15000 });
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

// Teilen (Fallback: in Zwischenablage kopieren)
await B.page.click('#rBack');
await B.page.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined }); } catch (e) {} });
await B.page.click('#bShare');
await B.page.waitForSelector('#toast.on');
check((await text(B.page, '#toast')).length > 0, 'Einladen zeigt Rückmeldung: ' + (await text(B.page, '#toast')));

await browser.close();
await db.end();
process.exit(ok ? 0 : 1);
