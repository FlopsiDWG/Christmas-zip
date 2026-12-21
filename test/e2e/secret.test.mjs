// Browser: Geheimlevel über den pulsierenden Baumstern; Easter Eggs
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

const init = (state, extra = "") => `(() => {
  ${extra}
  if (localStorage.getItem("__seeded")) return;
  localStorage.clear(); localStorage.setItem("__seeded", "1");
  localStorage.setItem("weihnachtspfad_v2", ${JSON.stringify(JSON.stringify({ player: { id: "00000000-0000-4000-8000-000000000000", secret: "test", name: "Testwichtel" }, ...state }))});
})()`;
const all = (n) => { const s = {}; for (let i = 1; i <= n; i++) s[i] = { t: 1000, s: 2 }; return s; };
// Weltobjekt antippen wie ein Finger (Mitte seiner Hülle oder ein Punkt)
const tapAt = (page, which, times) => page.evaluate(([w, k]) => {
  const E = window.__engine, v = new E.THREE.Vector3();
  if (w === "star") E.world.bigTree.star.getWorldPosition(v);
  else if (w === "boardTree") E.world.boardTree.hit.getWorldPosition(v);
  else new E.THREE.Box3().setFromObject(window.__game.santa()).getCenter(v);
  v.project(E.camera);
  const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, cv = document.getElementById("gl");
  for (let i = 0; i < k; i++) {
    cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, pointerId: 5, bubbles: true, pointerType: "touch" }));
    cv.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, pointerId: 5, bubbles: true, pointerType: "touch" }));
  }
}, [which, times]);

test("Alle 24 gelöst → Baumstern pulsiert; 3× tippen öffnet Türchen 25 (Basketball-Duell)", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: all(24), seed: 5 }) });
  try {
    assert.equal(await page.$$eval(".door", (d) => d.length), 24);
    assert.equal(await page.evaluate(() => window.__game.treePulse()), true);
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(24); });
    await page.waitForTimeout(300);
    await tapAt(page, "star", 2);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")).secret), false, "2× reicht nicht");
    await tapAt(page, "star", 1);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")).secret), true);
    assert.equal(await page.evaluate(() => window.__game.treePulse()), false);
    await page.click("#bBack");
    assert.equal(await page.$$eval(".door.secret", (d) => d.length), 1);
    assert.equal((await page.textContent(".door.secret")).trim(), "🏀");
    await page.click(".door.secret");
    await page.waitForSelector("#mini .card");
    assert.match(await page.textContent("#mini .card h2"), /Korbwurf gegen Santa/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Im Menü steht der Freischalt-Baum mitten auf dem leeren Brett; 3× tippen öffnet Türchen 25, im Level ist er weg", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: all(24), seed: 5 }) });
  try {
    await page.waitForFunction(() => window.__engine.world.boardTree.visible);
    // auf dem Bildschirm: Mitte des Bretts, nicht unter Menü-Texten oder Knöpfen
    const at = await page.evaluate(() => {
      const E = window.__engine, v = new E.THREE.Vector3(); E.world.boardTree.hit.getWorldPosition(v); v.project(E.camera);
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
      return { x, y, top: document.elementFromPoint(x, y).id };
    });
    assert.equal(at.top, "gl", "der Baum ist nicht verdeckt");
    assert.ok(Math.abs(at.x - 195) < 60, `waagerecht mittig (${Math.round(at.x)})`);
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(24); });
    await page.waitForFunction(() => !window.__engine.world.boardTree.visible);
    await page.click("#bBack");
    await page.waitForFunction(() => window.__engine.world.boardTree.visible);
    await tapAt(page, "boardTree", 3);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")).secret), true);
    await page.waitForFunction(() => !window.__engine.world.boardTree.visible);
    assert.equal(await page.$$eval(".door.secret", (d) => d.length), 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Übersprungenes zählt nicht: kein Puls, Stern-Tippen tut nichts", async () => {
  const solved = all(23);
  const { browser, page, errors } = await openGame({ init: init({ solved, skipped: { 24: true }, seed: 5 }) });
  try {
    assert.equal(await page.evaluate(() => window.__game.treePulse()), false);
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(23); });
    await tapAt(page, "star", 3);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")).secret), false);
    assert.equal(await page.evaluate(() => window.__engine.world.boardTree.visible), false, "kein Baum auf dem Brett");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Weihnachtsmann 10× antippen: er tanzt", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: {}, seed: 5 }) });
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
    await page.waitForTimeout(300);
    await tapAt(page, "santa", 9);
    assert.equal(await page.evaluate(() => window.__game.dancing()), false);
    await tapAt(page, "santa", 1);
    assert.equal(await page.evaluate(() => window.__game.dancing()), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("24.12.: Festmodus mit Gruß; normaler Tag ohne", async () => {
  for (const [day, fest] of [["2026-12-24", true], ["2026-12-06", true], ["2026-12-13", false]]) {
    const { browser, page, errors } = await openGame({ init: init({ solved: {}, seed: 5 }, `window.__today = "${day}";`) });
    try {
      assert.equal(await page.evaluate(() => !!window.__engine.world.fest), fest, day);
      if (fest) await page.waitForFunction(() => /Nikolaus|Weihnacht/.test(document.getElementById("toast").textContent));
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  }
});

test("Tipp auf Kopf/Oberkörper des Weihnachtsmanns zählt als Tipp auf ihn, nicht aufs Feld dahinter", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: {}, seed: 5 }) });
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
    await page.waitForTimeout(300);
    const before = (await page.evaluate(() => window.__game.state())).path;
    await page.evaluate(() => {
      const E = window.__engine, b = new E.THREE.Box3().setFromObject(window.__game.santa()), v = new E.THREE.Vector3();
      b.getCenter(v); v.y = b.min.y + (b.max.y - b.min.y) * 0.8; v.project(E.camera);
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, cv = document.getElementById("gl");
      for (let i = 0; i < 10; i++) {
        cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, pointerId: 6, bubbles: true, pointerType: "touch" }));
        cv.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, pointerId: 6, bubbles: true, pointerType: "touch" }));
      }
    });
    assert.deepEqual((await page.evaluate(() => window.__game.state())).path, before, "Pfad unverändert");
    assert.equal(await page.evaluate(() => window.__game.dancing()), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
