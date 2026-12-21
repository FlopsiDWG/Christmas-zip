// Browser: Tipp-Wichtel ruft den Namen, gibt beim Antippen einen Tipp, höchstens einmal je Versuch
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

const solved = (o) => Object.fromEntries(Object.entries(o).map(([d, s]) => [d, { t: 30000, s }]));
const init = (state) => `(() => {
  if (localStorage.getItem("__seeded")) return;
  localStorage.clear(); localStorage.setItem("__seeded", "1");
  localStorage.setItem("weihnachtspfad_v2", ${JSON.stringify(JSON.stringify(state))});
})()`;
const player = { id: "00000000-0000-4000-8000-000000000000", secret: "test", name: "Pati" };
const elf = (page) => page.evaluate(() => { const e = window.__engine.world.tipElf; return { shown: e.shown, calling: e.calling, name: e.name }; });
const come = (page) => page.waitForFunction(() => { const e = window.__engine.world.tipElf; return e.calling && e.root.scale.x > 2.3; });
// echter Tipp auf den Bildschirm: prüft auch, dass nichts darüberliegt
async function tapElf(page, part = "hit") {
  const p = await page.evaluate((part) => {
    const E = window.__engine, v = new E.THREE.Vector3(); E.world.tipElf[part].getWorldPosition(v); v.project(E.camera);
    const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
    return { x, y, top: (document.elementFromPoint(x, y) || {}).id };
  }, part);
  assert.equal(p.top, "gl", "der Wichtel ist nicht verdeckt");
  await page.touchscreen.tap(p.x, p.y);
}
const toastText = (page) => page.evaluate(() => { const t = document.getElementById("toast"); return t.classList.contains("on") ? t.textContent : ""; });

test("Menü: Wichtel ruft den Namen, Antippen nennt das vergessene Türchen, danach Ruhe", async () => {
  const { browser, page, errors } = await openGame({ init: init({ player, seed: 77, solved: solved({ 1: 3, 2: 3, 4: 1, 5: 2 }) }) });
  try {
    await come(page);
    assert.equal((await elf(page)).name, "Pati");
    assert.equal(await toastText(page), "", "ohne Antippen kein Tipp");
    await tapElf(page, "bub"); // auch die Sprechblase zählt
    assert.match(await toastText(page), /Pati.*Türchen 3 wartet/);
    await page.waitForFunction(() => !window.__engine.world.tipElf.root.visible, null, { timeout: 15000 });
    await page.waitForTimeout(700);
    assert.equal((await elf(page)).shown, false, "im selben Spielstart kein zweiter");
    await page.reload(); await page.waitForFunction(() => window.__ready === true);
    await come(page); await tapElf(page);
    assert.match(await toastText(page), /Türchen 4/, "beim nächsten Start der nächste Tipp");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Menü: kein Wichtel, wenn alles läuft", async () => {
  const { browser, page } = await openGame({ init: init({ player, seed: 77, solved: solved({ 1: 3, 2: 3 }) }) });
  try { await page.waitForTimeout(900); assert.equal((await elf(page)).shown, false); } finally { await browser.close(); }
});

test("Level: erst wenn es hakt, einmal je Versuch, ohne Sternabzug; auch auf kleinem Handy antippbar", async () => {
  const { browser, page, errors } = await openGame({ init: init({ player, seed: 77, solved: {} }) });
  try {
    for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
      await page.setViewportSize(vp);
      await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
      await page.waitForTimeout(700);
      assert.equal((await elf(page)).shown, false, "am Anfang kein Wichtel");
      await page.evaluate(() => { window.__game.stuck(); });
      await come(page);
      await tapElf(page);
      assert.match(await toastText(page), /Pati.*Ecken/);
      assert.equal(await page.evaluate(() => window.__game.tipUsed()), false, "kostet keinen Stern");
      await page.waitForFunction(() => !window.__engine.world.tipElf.root.visible, null, { timeout: 15000 });
      await page.waitForTimeout(700);
      assert.equal((await elf(page)).shown, false, "höchstens einmal je Versuch");
    }
    // neuer Versuch: wieder möglich; zurück ins Menü: weg
    await page.evaluate(() => { window.__game.start(1); window.__game.stuck(); });
    await come(page);
    await page.click("#bBack");
    await page.waitForFunction(() => !window.__engine.world.tipElf.shown);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
