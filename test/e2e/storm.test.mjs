// Browser: Sturm-Wetter fest je Spieler, Neigung ohne Sensor
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

test("Tilt-Knopf ohne DeviceOrientationEvent: kein Fehler, Toast", async () => {
  const { browser, page, errors } = await openGame({ init: () => { delete window.DeviceOrientationEvent; } });
  try {
    await page.click("#bTilt");
    await page.waitForFunction(() => document.getElementById("toast").classList.contains("on"));
    assert.equal(await page.textContent("#toast"), "Neigung geht hier nicht");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Neuladen: gleiche Sturm-Türchen im Kalender", async () => {
  // alles freigeschaltet, damit alle Türchen sichtbar markiert sind
  const init = () => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.clear(); localStorage.setItem("__seeded", "1");
    const solved = {}; for (let i = 1; i <= 24; i++) solved[i] = { t: 1000, s: 3 };
    localStorage.setItem("weihnachtspfad_v2", JSON.stringify({ solved, seed: 4242 }));
  };
  const { browser, page, errors } = await openGame({ init });
  try {
    const marks = () => page.$$eval(".door", (ds) => ds.map((d) => d.classList.contains("storm")));
    const a = await marks();
    assert.equal(a.length, 24);
    assert.ok(a.some(Boolean), "mindestens ein Sturm-Türchen");
    assert.ok(!a[0] && !a[1] && !a[2] && !a[23], "1–3 und 24 ohne Sturm");
    await page.reload();
    await page.waitForFunction(() => window.__ready === true);
    assert.deepEqual(await marks(), a);
    // Sturm-Türchen öffnen → Sturm aktiv, Sieg gibt Bonus-Stern
    const d = a.indexOf(true) + 1;
    await page.evaluate((x) => { window.__setPar(0, 0); window.__game.start(x); }, d);
    await page.waitForFunction(() => window.__game.storm() > 0.9, null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => window.__game.maxStars()), 4);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Sturm nacheinander auf 7×7 und 8×8: Sicht-Maske wächst mit (kein GL-Fehler)", async () => {
  const init = () => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.clear(); localStorage.setItem("__seeded", "1");
    localStorage.setItem("weihnachtspfad_v2", JSON.stringify({ solved: {}, seed: 4242 })); // Sturm u. a. in 10 (7×7) und 22 (8×8)
  };
  const { browser, page, errors } = await openGame({ init });
  const gl = [];
  page.on("console", (m) => { if (/GL_INVALID|WebGL: /.test(m.text())) gl.push(m.text()); });
  try {
    for (const d of [10, 22, 10]) {
      await page.evaluate((x) => { window.__setPar(0, 0); window.__game.start(x); }, d);
      await page.waitForFunction(() => window.__game.storm() > 0.5, null, { timeout: 8000 });
      await page.waitForTimeout(300);
    }
    assert.deepEqual(gl, []);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// Eisenbahn antippen (Mittelpunkt der Lok auf dem Bildschirm)
const tapTrain = (page) => page.evaluate(() => {
  const E = window.__engine, v = new E.THREE.Vector3();
  new E.THREE.Box3().setFromObject(E.world.train.parts[0]).getCenter(v); v.project(E.camera);
  const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, cv = document.getElementById("gl");
  cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, pointerId: 5, bubbles: true, pointerType: "touch" }));
  cv.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, pointerId: 5, bubbles: true, pointerType: "touch" }));
});

test("Geheimnis: im Sturm 3× die Eisenbahn antippen vertreibt den Sturm für 15 s (ohne Bonus-Stern)", async () => {
  const init = () => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.clear(); localStorage.setItem("__seeded", "1");
    localStorage.setItem("weihnachtspfad_v2", JSON.stringify({ solved: {}, seed: 4242 }));
  };
  const { browser, page, errors } = await openGame({ init });
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(10); });
    await page.waitForFunction(() => window.__game.storm() > 0.9, null, { timeout: 8000 });
    // Zug fährt: vor jedem Tipp neu anpeilen
    await tapTrain(page); await page.waitForTimeout(100);
    await tapTrain(page); await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.__game.calm()), false, "zwei Tipps reichen nicht");
    await tapTrain(page);
    assert.equal(await page.evaluate(() => window.__game.calm()), true);
    await page.waitForFunction(() => window.__game.storm() < 0.05, null, { timeout: 8000 });
    // nach 15 s kommt der Sturm zurück, der Bonus-Stern bleibt weg
    const t0 = Date.now();
    await page.waitForFunction(() => window.__game.storm() > 0.9, null, { timeout: 25000 });
    const back = (Date.now() - t0) / 1000;
    assert.ok(back > 9 && back < 20, `Sturm nach ~15 s zurück (${back.toFixed(1)} s)`);
    assert.equal(await page.evaluate(() => window.__game.calm()), true, "Zug benutzt → kein Bonus-Stern mehr");
    // neues Level: Sturm wieder da
    await page.evaluate(() => window.__game.start(10));
    assert.equal(await page.evaluate(() => window.__game.calm()), false);
    await page.waitForFunction(() => window.__game.storm() > 0.9, null, { timeout: 8000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
