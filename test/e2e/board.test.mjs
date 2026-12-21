// Browser: 3D-Brett mit echter Touch-Eingabe
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

// Kamera ruhig stellen, damit Bildschirmpositionen stabil sind
const calm = () => { localStorage.clear(); };

async function touch(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 1 })) });
  return {
    // Finger auf erstem Punkt aufsetzen, über alle Punkte ziehen (mit Zwischenpunkten), loslassen
    async drag(points, steps = 2) {
      await send("touchStart", [points[0]]);
      for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1], [x1, y1] = points[i];
        for (let k = 1; k <= steps; k++) await send("touchMove", [[x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps]]);
      }
      await send("touchEnd", []);
    },
    async moveOnly(points) { for (const p of points) await send("touchMove", [p]); },
    async down(p) { await send("touchStart", [p]); },
    async up() { await send("touchEnd", []); },
  };
}
const centers = (page, cells) => page.evaluate((cs) => cs.map((c) => { const p = window.__game.cellCenter(c); return [p.x, p.y]; }), cells);
const state = (page) => page.evaluate(() => window.__game.state());

test("Türchen 1 per Touch-Drag lösen → Sieg-Dialog", async () => {
  const { browser, page, errors } = await openGame({ init: calm });
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
    await page.waitForTimeout(300);
    const sol = await page.evaluate(() => window.__game.level().sol);
    const t = await touch(page);
    await t.drag(await centers(page, sol));
    const st = await state(page);
    assert.deepEqual(st.path, sol);
    await page.waitForSelector("#win.on", { timeout: 4000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Raycast trifft jedes Feld, auch die hinterste Reihe", async () => {
  const { browser, page } = await openGame({ init: calm });
  try {
    for (const door of [1, 17]) {
      await page.evaluate((d) => { window.__setPar(0, 0); window.__game.start(d); }, door);
      await page.waitForTimeout(200);
      const n = await page.evaluate(() => window.__game.level().n);
      const all = [...Array(n * n).keys()];
      const pts = await centers(page, all);
      const hits = await page.evaluate((ps) => ps.map(([x, y]) => window.__cellAt(x, y)), pts);
      assert.deepEqual(hits, all, `Türchen ${door}`);
      // knapp innerhalb der hinteren Kante der obersten Reihe
      const [[x0, y0]] = await centers(page, [0]);
      const [[x1, y1]] = await centers(page, [n]);
      assert.equal(await page.evaluate(([x, y]) => window.__cellAt(x, y), [x0, y0 - (y1 - y0) * 0.4]), 0);
    }
  } finally { await browser.close(); }
});

// 4×4, Tunnel 1↔14: von 0 aus nach rechts wischen
const TUN = { n: 4, sol: [0,4,8,12,13,9,5,1,14,15,11,10,6,2,3,7], h: [0,15], walls: [], blocked: [], tunnels: [[1,14]], bridges: [], ice: [], oneway: [] };
// 4×4, Brücke auf 5 (rules-Test B)
const BR = { n: 4, sol: [0,1,5,9,13,12,8,4,5,6,2,3,7,11,10,14,15], h: [0,16], walls: [], blocked: [], tunnels: [], bridges: [5], ice: [], oneway: [] };

test("schneller Wischer über Tunnelende: genau +2", async () => {
  const { browser, page } = await openGame({ init: calm });
  try {
    await page.evaluate((L) => { window.__setPar(0, 0); window.__game.startCustom(L); }, TUN);
    await page.waitForTimeout(200);
    const t = await touch(page);
    const [a, b, c] = await centers(page, [0, 1, 3]);
    await t.down(a);
    await t.moveOnly([c]);          // ein großer Sprung über das Tunnelende hinweg
    assert.deepEqual((await state(page)).path, [0, 1, 14]);
    await t.moveOnly([b, b, c]);    // Finger bleibt über dem Eingang / weiter
    await t.up();
    assert.deepEqual((await state(page)).path, [0, 1, 14]);
  } finally { await browser.close(); }
});

test("Rückwärtsziehen über Brücke und Tunnel stellt den Pfad exakt her", async () => {
  const { browser, page } = await openGame({ init: calm });
  try {
    for (const L of [BR, TUN]) {
      await page.evaluate((lv) => { window.__setPar(0, 0); window.__game.startCustom(lv); }, L);
      await page.waitForTimeout(200);
      const t = await touch(page);
      const isJump = (i) => i > 0 && L.tunnels.some(([x, y]) => (L.sol[i - 1] === x && L.sol[i] === y) || (L.sol[i - 1] === y && L.sol[i] === x));
      // vorwärts: je Tunnelsprung ein neuer Wisch (der Sprung beendet den Wisch)
      const sol = L.sol.slice(0, -1), segs = [[]];
      sol.forEach((c, i) => { if (isJump(i)) segs.push([]); segs[segs.length - 1].push(c); });
      for (const seg of segs) {
        const pts = await centers(page, seg);
        await t.down(pts[0]); await t.moveOnly(pts.slice(1)); await t.up();
      }
      assert.deepEqual((await state(page)).path, sol, "vorwärts");
      // zurück in einem Wisch, Feld für Feld; Tunneleingänge überspringen (dort endet der Pfad nie)
      const entr = new Set(L.tunnels.flat());
      const back = sol.slice(0, -1).map((c, i) => [c, i]).reverse().filter(([c, i]) => !(entr.has(c) && isJump(i + 1)));
      const [start] = await centers(page, [sol[sol.length - 1]]);
      await t.down(start);
      for (const [c, i] of back) {
        const [pt] = await centers(page, [c]);
        await t.moveOnly([pt]);
        assert.deepEqual((await state(page)).path, L.sol.slice(0, i + 1), `zurück bis Index ${i}`);
      }
      await t.up();
    }
  } finally { await browser.close(); }
});

test("schneller Wischer auf die Brücke (zweite Überquerung) geht vorwärts statt abzuschneiden", async () => {
  const { browser, page } = await openGame({ init: calm });
  try {
    await page.evaluate((L) => { window.__setPar(0, 0); window.__game.startCustom(L); }, BR);
    await page.waitForTimeout(200);
    const t = await touch(page);
    const pts = await centers(page, [0, 1, 5, 9, 13, 12, 8, 5]);
    await t.down(pts[0]); await t.moveOnly(pts.slice(1, 7));
    assert.deepEqual((await state(page)).path, [0, 1, 5, 9, 13, 12, 8]);
    await t.moveOnly([pts[7]]); // von 8 in einem Sprung auf die Brücke 5 (über 4)
    await t.up();
    assert.deepEqual((await state(page)).path, [0, 1, 5, 9, 13, 12, 8, 4, 5]);
  } finally { await browser.close(); }
});

// 4×4-Schlange ohne Elemente
const SN = { n: 4, sol: [0,1,2,3,7,6,5,4,8,9,10,11,15,14,13,12], h: [0,15], walls: [], blocked: [], tunnels: [], bridges: [], ice: [], oneway: [] };

test("Finger rutscht beim Ziehen auf ein altes Feld: kein großer Rücksprung", async () => {
  const { browser, page } = await openGame({ init: calm });
  try {
    await page.evaluate((L) => { window.__setPar(0, 0); window.__game.startCustom(L); }, SN);
    await page.waitForTimeout(200);
    const t = await touch(page);
    const pts = await centers(page, [0, 1, 2, 3, 7, 6, 5]);
    const [p1, p6] = await centers(page, [1, 6]);
    await t.down(pts[0]); await t.moveOnly(pts.slice(1));
    assert.deepEqual((await state(page)).path, [0, 1, 2, 3, 7, 6, 5]);
    await t.moveOnly([p1]); // Feld 1 liegt direkt über 5, ist aber 5 Schritte zurück
    assert.deepEqual((await state(page)).path, [0, 1, 2, 3, 7, 6, 5], "nichts abgeschnitten");
    await t.moveOnly([p6]); // ein Schritt zurück geht weiterhin
    assert.deepEqual((await state(page)).path, [0, 1, 2, 3, 7, 6]);
    await t.up();
  } finally { await browser.close(); }
});

test("Antippen eines alten Feldes: erst beim zweiten Tippen zurück", async () => {
  const { browser, page } = await openGame({ init: calm });
  try {
    await page.evaluate((L) => { window.__setPar(0, 0); window.__game.startCustom(L); }, SN);
    await page.waitForTimeout(200);
    const t = await touch(page);
    const pts = await centers(page, [0, 1, 2, 3, 7, 6]);
    await t.down(pts[0]); await t.moveOnly(pts.slice(1)); await t.up();
    const [p2, p7] = await centers(page, [2, 7]);
    await t.down(p2); await t.up();
    assert.deepEqual((await state(page)).path, [0, 1, 2, 3, 7, 6], "erster Tipp: nur Hinweis");
    assert.match(await page.textContent("#msg"), /Nochmal tippen/);
    await t.down(p2); await t.up();
    assert.deepEqual((await state(page)).path, [0, 1, 2], "zweiter Tipp: zurück");
    // direkt vorheriges Feld: sofort
    await t.down(pts[3]); await t.moveOnly([p7]); await t.up();
    const [p3] = await centers(page, [3]);
    await t.down(p3); await t.up();
    assert.deepEqual((await state(page)).path, [0, 1, 2, 3]);
  } finally { await browser.close(); }
});

test("Knöpfe im Level: Neustart setzt den Weg auf Feld 1 zurück, Rückgängig holt ihn wieder; keine doppelten IDs", async () => {
  const { browser, page, errors } = await openGame({ init: calm });
  try {
    assert.deepEqual(await page.evaluate(() => {
      const seen = {}, dup = [];
      for (const e of document.querySelectorAll("[id]")) { if (seen[e.id]) dup.push(e.id); seen[e.id] = 1; }
      return dup;
    }), [], "jede ID nur einmal");
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
    await page.waitForTimeout(300);
    const sol = await page.evaluate(() => window.__game.level().sol);
    const t = await touch(page);
    await t.drag(await centers(page, sol.slice(0, 6)));
    assert.deepEqual((await state(page)).path, sol.slice(0, 6));
    await page.click("#bRestart");
    assert.deepEqual((await state(page)).path, [sol[0]], "zurück auf Feld 1");
    assert.match(await page.textContent("#msg"), /Neustart/);
    await page.click("#bUndo");
    assert.deepEqual((await state(page)).path, sol.slice(0, 6), "Rückgängig holt den Weg zurück");
    assert.equal(await page.isVisible("#bNewRun"), false, "Menü-Knopf ist im Level nicht zu sehen");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
