// Browser: der aktive Kamin ist auf dem Handy deutlich zu sehen (genug kräftig orange Glut im Dorf)
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";
import { kaminPlan } from "../../src/secrets.js";

async function orangeAt(page, on) {
  await page.evaluate((v) => window.__kaminLook(v), on);
  const counts = [];
  for (let i = 0; i < 6; i++) { // über einige Augenblicke (Flackern, Sprechblase)
    await page.waitForTimeout(500);
    const b64 = (await page.screenshot({ clip: { x: 0, y: 60, width: 390, height: 260 } })).toString("base64");
    counts.push(await page.evaluate(async (b64) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 210 && d[i + 1] > 70 && d[i + 1] < 190 && d[i + 2] < 110) n++;
      return n;
    }, b64));
  }
  return Math.min(...counts);
}

test("Kamin: aktive Glut ist im Dorf auf dem Handy klar erkennbar", async () => {
  const { browser, page, errors } = await openGame({ lowfx: false });
  try {
    await page.route(/supabase\.co/, (r) => r.abort("internetdisconnected"));
    const seed = await page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")).seed);
    const door = kaminPlan(seed)[0];
    await page.evaluate((d) => window.__game.start(d), door);
    await page.evaluate(() => { window.__kaminLook = (on) => window.__game.setKamin(on); });
    const off = await orangeAt(page, false), on = await orangeAt(page, true);
    assert.ok(on - off >= 250, `aktiver Kamin zu unauffällig: ${on - off} orange Pixel mehr als inaktiv (aus ${off}, an ${on})`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
