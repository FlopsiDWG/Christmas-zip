// Browser: Update-Hinweis erscheint, wenn version.json eine andere Version meldet – aber nicht mitten im Level
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

const shown = (page) => page.evaluate(() => getComputedStyle(document.getElementById("update")).display !== "none");
// Server-Antwort für version.json festlegen und einen Tab-Wechsel zurück ins Spiel nachstellen
async function serverSays(page, v) {
  await page.unroute("**/version.json");
  await page.route("**/version.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v }) }));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForTimeout(1300);
}

test("gleiche Version: kein Hinweis; neue Version: Hinweis im Menü, ausblendbar", async () => {
  const { browser, page, errors } = await openGame({});
  try {
    const mine = await page.evaluate(() => window.WP.VERSION);
    assert.match(mine, /^[0-9a-f]{12}$/);
    await page.waitForTimeout(800);
    assert.equal(await shown(page), false, "Start mit gleicher version.json: kein Hinweis");
    await serverSays(page, mine);
    assert.equal(await shown(page), false);
    await serverSays(page, "neu000000001");
    assert.equal(await shown(page), true, "neue Version: Hinweis im Menü");
    assert.match(await page.textContent("#update"), /Neue Version/);
    await page.click("#updNo");
    assert.equal(await shown(page), false, "„später“ blendet aus");
    await serverSays(page, "neu000000002");
    assert.equal(await shown(page), true, "eine noch neuere Version meldet sich wieder");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("während eines Levels kein Hinweis, danach im Menü; Neu laden behält den Fortschritt", async () => {
  const { browser, page, errors } = await openGame({});
  try {
    await page.evaluate(() => window.__game.start(1));
    await serverSays(page, "neu000000001");
    assert.equal(await shown(page), false, "mitten im Rätsel wird nicht gestört");
    await page.click("#bBack");
    await page.waitForTimeout(1300);
    assert.equal(await shown(page), true, "zurück im Menü: Hinweis");
    const before = await page.evaluate(() => localStorage.getItem("weihnachtspfad_v2"));
    await Promise.all([page.waitForEvent("load"), page.click("#updGo")]);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    assert.equal(await page.evaluate(() => localStorage.getItem("weihnachtspfad_v2")), before, "Spielstand bleibt");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
