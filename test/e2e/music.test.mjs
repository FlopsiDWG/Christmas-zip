// Browser: Musik läuft im Level in Dauerschleife und pausiert im Hintergrund
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

test("Musik: an im Level, aus im Hintergrund, wieder an beim Zurückkommen, aus im Menü", async () => {
  const { browser, page, errors } = await openGame({});
  try {
    await page.click(".door", { force: true }); // echter Tipp; Türchen 1 pulsiert (Audio braucht eine Geste)
    await page.waitForFunction(() => window.__game.music().on);
    const hide = (h) => page.evaluate((x) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => x });
      document.dispatchEvent(new Event("visibilitychange"));
    }, h);
    await hide(true);
    assert.equal((await page.evaluate(() => window.__game.music())).on, false);
    await hide(false);
    assert.equal((await page.evaluate(() => window.__game.music())).on, true);
    await page.click("#bBack");
    assert.equal((await page.evaluate(() => window.__game.music())).on, false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
