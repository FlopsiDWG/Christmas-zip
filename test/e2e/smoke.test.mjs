// Browser: Seite lädt, 3D-Welt wird gezeichnet
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

test("lädt ohne pageerror, Canvas nicht leer", async () => {
  const { browser, page, errors } = await openGame();
  try {
    await page.waitForTimeout(500);
    const png = await page.locator("#gl").screenshot();
    // genug unterschiedliche Farben = es wurde wirklich etwas gezeichnet
    const distinct = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, s = new Set();
      for (let i = 0; i < d.length; i += 4 * 97) s.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
      return s.size;
    }, png.toString("base64"));
    assert.ok(distinct > 40, `nur ${distinct} Farben`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
