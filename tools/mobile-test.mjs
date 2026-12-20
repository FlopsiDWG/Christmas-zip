// Mobiler Test: echte Touch-Drags (CDP) im iPhone-Viewport, löst Level 1 und ein 9x9-Level,
// prüft Wackeln bei ungültigem Zug, Rückgängig, kein Scrollen, Speicherung.
//   node tools/mobile-test.mjs [screenshot-ordner]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright'); // vorinstalliert oder per npm i playwright
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv[2] || path.join(root, 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('file://' + path.join(root, 'index.html'));
const cdp = await ctx.newCDPSession(page);
let ok = true;
const check = (cond, label) => { console.log((cond ? '✔ ' : '✘ ') + label); if (!cond) ok = false; };

async function center(cell) {
  return page.evaluate((c) => {
    const r = document.getElementById('board').getBoundingClientRect(), n = G.L.n;
    return { x: r.left + ((c % n) + 0.5) * r.width / n, y: r.top + (Math.floor(c / n) + 0.5) * r.height / n };
  }, cell);
}
async function touchPath(cells) {
  const pts = [];
  for (const c of cells) pts.push(await center(c));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
  for (let i = 1; i < pts.length; i++) {
    // Zwischenpunkte wie ein echter Finger
    for (let s = 1; s <= 3; s++) {
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * s / 3, y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * s / 3;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    }
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

await page.waitForTimeout(400);
await page.screenshot({ path: path.join(shots, '1-menu.png') });
await page.tap('.door >> nth=0', { force: true });
await page.waitForTimeout(300);
const sol = await page.evaluate(() => G.L.sol);
// halber Weg, dann ungültiger Zug (zurück zur Startzahl ist erlaubt = Rücknahme) -> stattdessen Zahl außer Reihenfolge prüfen
await touchPath(sol.slice(0, 6));
await page.waitForTimeout(400);
check((await page.evaluate(() => G.path.length)) === 6, 'Touch-Drag verlängert die Linie (6 Felder)');
await page.screenshot({ path: path.join(shots, '2-game-mid.png') });
await page.tap('#bUndo');
check((await page.evaluate(() => G.path.length)) === 5, 'Rückgängig nimmt einen Schritt zurück');
// Zurückziehen über die eigene Linie nimmt sie zurück
await touchPath([sol[4], sol[3], sol[2]]);
check((await page.evaluate(() => G.path.length)) === 3, 'Zurückziehen nimmt die Linie zurück');
await page.tap('#bTip');
await page.waitForTimeout(200);
check((await page.evaluate(() => G.tipCells.join())) === sol.slice(3, 6).join(), 'Tipp zeigt die nächsten 3 Schritte');
await page.screenshot({ path: path.join(shots, '3-tip.png') });
await touchPath(sol.slice(2));
await page.waitForTimeout(1300);
check(await page.isVisible('#win.on'), 'Level 1 gelöst, Gewonnen-Dialog sichtbar');
check((await page.evaluate(() => window.scrollY)) === 0, 'Seite hat beim Ziehen nicht gescrollt');
await page.screenshot({ path: path.join(shots, '4-win.png') });
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('weihnachtspfad_v1')).solved[1]);
check(saved && saved.s >= 1, 'Fortschritt gespeichert: ' + JSON.stringify(saved));

// 9x9 mit Wänden: ungültiger Zug (falsche Zahlenreihenfolge oder Wand) wackelt
await page.evaluate(() => startLevel(1000));
await page.waitForTimeout(300);
const L = await page.evaluate(() => ({ sol: G.L.sol, n: G.L.n, wl: G.L.wl }));
await touchPath(L.sol.slice(0, 20));
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(shots, '5-level1000.png') });
const bad = await page.evaluate(() => {
  const h = G.path[G.path.length - 1], n = G.L.n;
  for (const x of [h + 1, h - 1, h + n, h - n]) if (x >= 0 && x < n * n && checkMove(x) && checkMove(x) !== 'far') return { x, why: checkMove(x) };
  return null;
});
if (bad) {
  await touchPath([L.sol[19], bad.x]);
  await page.waitForTimeout(50);
  check((await page.evaluate(() => G.path.length)) === 20 && (await page.evaluate(() => document.getElementById('frame').classList.contains('shake'))),
    `Ungültiger Zug (${bad.why}) wird abgelehnt und wackelt`);
}
await touchPath(L.sol.slice(19));
await page.waitForTimeout(1300);
check(await page.isVisible('#win.on'), '9x9-Level 1000 per Touch gelöst');
check(errors.length === 0, 'keine JS-Fehler ' + errors.join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
