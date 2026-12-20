// Browser: Kamin glüht nur im geplanten Türchen; Antippen → Kamin-Sturz; Sieg +2, Niederlage Ruß-Level
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";
import { kaminPlan } from "../../src/secrets.js";

const SEED = 4242, D = kaminPlan(SEED)[0];
// als Text, weil addInitScript eine Funktion ohne ihre Closure überträgt
const init = (d) => `(() => {
  if (localStorage.getItem("__seeded")) return;
  localStorage.clear(); localStorage.setItem("__seeded", "1");
  const solved = {}; for (let i = 1; i < ${d}; i++) solved[i] = { t: 1000, s: 3 };
  localStorage.setItem("weihnachtspfad_v2", JSON.stringify({ solved, seed: ${SEED} }));
})()`;
// Kamin-Schornstein auf dem Bildschirm antippen (wie ein Finger)
async function tapKamin(page) {
  await page.evaluate(() => {
    const E = window.__engine, v = new E.THREE.Vector3();
    E.world.kamin.ember.getWorldPosition(v); v.y -= 0.15; v.project(E.camera);
    const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, cv = document.getElementById("gl");
    cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, pointerId: 3, bubbles: true, pointerType: "touch" }));
    cv.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, pointerId: 3, bubbles: true, pointerType: "touch" }));
  });
}

test("Kamin: nur im geplanten Türchen aktiv; gewonnen → zwei Türchen übersprungen", async () => {
  const { browser, page, errors } = await openGame({ init: init(D) });
  try {
    await page.evaluate((d) => { window.__setPar(0, 0); window.__game.start(d - 1 || 1); }, D);
    assert.equal(await page.evaluate(() => window.__game.kaminOn()), false, "Vorgänger-Türchen ohne Kamin");
    await page.evaluate((d) => window.__game.start(d), D);
    assert.equal(await page.evaluate(() => window.__game.kaminOn()), true);
    await page.waitForTimeout(400);
    await tapKamin(page);
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button"); // Los!
    await page.evaluate(() => window.__mini.finish(true));
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button"); // zum Kalender
    await page.waitForSelector("#mini", { state: "detached" });
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")));
    assert.ok(st.skipped[D] && st.skipped[D + 1], "zwei Türchen übersprungen");
    assert.equal(await page.isVisible("#menu"), true);
    const cls = await page.$$eval(".door", (ds) => ds.map((d) => d.className));
    assert.match(cls[D - 1], /skipped/);
    assert.doesNotMatch(cls[D + 2], /locked/, "danach freigeschaltet");
    await page.evaluate((d) => window.__game.start(d), D);
    assert.equal(await page.evaluate(() => window.__game.kaminOn()), false, "Kamin verbraucht");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Kamin verloren → Ruß-Level fürs Türchen, kein Kamin mehr", async () => {
  const { browser, page, errors } = await openGame({ init: init(D) });
  try {
    await page.evaluate((d) => { window.__setPar(0, 0); window.__game.start(d); }, D);
    await page.waitForTimeout(400);
    await tapKamin(page);
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button");
    await page.evaluate(() => window.__mini.finish(false));
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button"); // Ruß-Level spielen
    await page.waitForSelector("#mini", { state: "detached" });
    assert.match(await page.textContent("#gTitle"), /Ruß/);
    assert.equal(await page.evaluate(() => window.__game.mode()), "soot");
    assert.equal(await page.evaluate(() => window.__game.kaminOn()), false);
    // auch nach Neuladen bleibt es das Ruß-Level
    await page.reload(); await page.waitForFunction(() => window.__ready === true);
    await page.evaluate((d) => window.__game.start(d), D);
    assert.equal(await page.evaluate(() => window.__game.mode()), "soot");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
