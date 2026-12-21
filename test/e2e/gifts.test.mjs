// Browser: Geschenke auf allen freien Feldern, Ziel ★ mit Schloss bis alle Felder besucht sind
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

test("Alle Felder: Geschenke einsammeln, Ziel öffnet sich erst zuletzt, früh ins Ziel wird erklärt", async () => {
  const { browser, page, errors } = await openGame();
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
    await page.waitForTimeout(300);
    const g0 = await page.evaluate(() => window.__game.gifts());
    assert.ok(g0.total > 0 && g0.left === g0.total, `Geschenke liegen bereit (${g0.left}/${g0.total})`);
    assert.equal(g0.lock, true, "Schloss über dem Ziel"); assert.equal(g0.open, false);
    assert.match(await page.textContent("#msg"), /Sammle alle 🎁 ein/);
    // Lösung bis kurz vors Ziel gehen
    const ev = (type, c) => page.evaluate(([type, c]) => { const p = window.__game.cellCenter(c), cv = document.getElementById("gl");
      cv.dispatchEvent(new PointerEvent(type, { clientX: p.x, clientY: p.y, pointerId: 1, bubbles: true, pointerType: "touch" })); }, [type, c]);
    const L = await page.evaluate(() => window.__game.level());
    const jump = (a, b) => (L.tunnels || []).some(([p, q]) => (a === p && b === q) || (a === q && b === p));
    await ev("pointerdown", L.sol[0]);
    for (let i = 1; i < L.sol.length - 1; i++) {
      if (jump(L.sol[i - 1], L.sol[i])) { await ev("pointerup", L.sol[i]); await ev("pointerdown", L.sol[i]); continue; }
      await ev("pointermove", L.sol[i]);
    }
    await ev("pointerup", L.sol[L.sol.length - 2]);
    await page.waitForTimeout(400);
    const g1 = await page.evaluate(() => window.__game.gifts());
    assert.equal(g1.left, 0, "alle Geschenke eingesammelt"); assert.equal(g1.open, true); assert.equal(g1.lock, false, "Schloss weg");
    assert.match(await page.textContent("#msg"), /Ziel ★ ist offen/);
    // ein Schritt zurück: Ziel wieder zu, Geschenk wieder da
    await page.click("#bUndo");
    await page.waitForTimeout(400);
    const g2 = await page.evaluate(() => window.__game.gifts());
    assert.equal(g2.open, false); assert.equal(g2.lock, true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Zu früh ins Ziel: eigene Meldung mit fehlenden Feldern statt „Ziel erreicht“", async () => {
  const { browser, page, errors } = await openGame();
  try {
    // eigenes 3×3-Brett: 1 links oben, Ziel 2 direkt rechts daneben
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.startCustom({ n: 3, sol: [0, 3, 6, 7, 8, 5, 4, 2, 1], h: [0, 8], walls: [], blocked: [], tunnels: [], bridges: [], ice: [], oneway: [] }); });
    await page.waitForTimeout(300);
    const ev = (type, c) => page.evaluate(([type, c]) => { const p = window.__game.cellCenter(c), cv = document.getElementById("gl");
      cv.dispatchEvent(new PointerEvent(type, { clientX: p.x, clientY: p.y, pointerId: 1, bubbles: true, pointerType: "touch" })); }, [type, c]);
    await ev("pointerdown", 0); await ev("pointermove", 1); await ev("pointerup", 1);
    await page.waitForTimeout(200);
    const m = await page.textContent("#msg");
    assert.match(m, /öffnet sich erst/); assert.match(m, /noch 7 Felder/);
    assert.doesNotMatch(m, /Ziel ist erreicht/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
