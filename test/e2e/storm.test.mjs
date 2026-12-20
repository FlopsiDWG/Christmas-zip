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
