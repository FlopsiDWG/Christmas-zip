// Browser: 3 geschaffte Türchen → Rudolphs Nase blinkt; 3× tippen → Einsatz → Nachtflug
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

const init = (state) => `(() => {
  if (localStorage.getItem("__seeded")) return;
  localStorage.clear(); localStorage.setItem("__seeded", "1");
  localStorage.setItem("weihnachtspfad_v2", ${JSON.stringify(JSON.stringify(state))});
})()`;
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")));
async function tapRudolph(page, times) {
  for (let i = 0; i < times; i++) {
    await page.evaluate(() => {
      const E = window.__engine, v = new E.THREE.Vector3();
      new E.THREE.Box3().setFromObject(E.world.rud.root).getCenter(v); v.project(E.camera);
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, cv = document.getElementById("gl");
      cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, pointerId: 4, bubbles: true, pointerType: "touch" }));
      cv.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, pointerId: 4, bubbles: true, pointerType: "touch" }));
    });
    await page.waitForTimeout(80);
  }
}
// Level fehlerfrei per Finger lösen
const solve = () => {
  const L = window.__game.level(), cv = document.getElementById("gl");
  const ev = (type, c) => { const p = window.__game.cellCenter(c); cv.dispatchEvent(new PointerEvent(type, { clientX: p.x, clientY: p.y, pointerId: 1, bubbles: true, pointerType: "touch" })); };
  const jump = (a, b) => L.tunnels.some(([p, q]) => (a === p && b === q) || (a === q && b === p));
  ev("pointerdown", L.sol[0]);
  for (let i = 1; i < L.sol.length; i++) {
    if (jump(L.sol[i - 1], L.sol[i])) { ev("pointerup", L.sol[i]); ev("pointerdown", L.sol[i]); continue; }
    ev("pointermove", L.sol[i]);
  }
  ev("pointerup", L.sol[L.sol.length - 1]);
};

test("Nach 3 geschafften Türchen will Rudolph fliegen (auch mit Tipp)", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: {}, seed: 77, streak: 1 }) });
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
    assert.equal(await page.evaluate(() => window.__game.noseReady()), false);
    await page.click("#bTip");
    await page.evaluate(solve);
    await page.waitForFunction(() => window.__game.state().won);
    assert.equal((await save(page)).streak, 2, "Tipp zählt trotzdem als geschafft");
    await page.evaluate(() => window.__game.start(2));
    assert.equal(await page.evaluate(() => window.__game.noseReady()), false);
    await page.evaluate(solve);
    await page.waitForFunction(() => window.__game.state().won);
    assert.equal((await save(page)).streak, 3);
    await page.evaluate(() => window.__game.start(3));
    assert.equal(await page.evaluate(() => window.__game.noseReady()), true, "Nase blinkt im nächsten Level");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Nase 3× tippen → Einsatz (nur mit genug Sternen) → Sieg 2★: Türchen gelöst mit vollen Sternen und 1 s", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: { 1: { t: 1000, s: 2 } }, seed: 77, streak: 3 }) });
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(2); });
    await page.waitForTimeout(300);
    await tapRudolph(page, 3);
    await page.waitForSelector("#mini .card button");
    const dis = await page.$$eval("#mini .card button", (bs) => bs.map((b) => [b.textContent, b.disabled]));
    assert.equal(dis.length, 4);
    assert.deepEqual(dis.slice(0, 3).map((d) => d[1]), [false, false, true], "3★ gesperrt bei 2 Sternen");
    await page.click("#mini .card button >> nth=1"); // 2★
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button"); // Los!
    await page.evaluate(() => window.__mini.finish(true));
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button");
    await page.waitForSelector("#mini", { state: "detached" });
    const st = await save(page);
    assert.equal(st.solved[2].t, 1000, "Türchen 2 in 1 Sekunde");
    assert.equal(st.solved[2].s, await page.evaluate(() => window.__game.maxStars()), "volle Sterne");
    assert.equal(st.streak, 0);
    assert.equal(st.starAdj, 0, "Einsatz zurück");
    assert.equal(await page.textContent("#starTxt"), `★ ${2 + st.solved[2].s}`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Nachtflug verloren: Einsatz weg, Ruß-Level", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: { 1: { t: 1000, s: 3 } }, seed: 77, streak: 4 }) });
  try {
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(2); });
    await page.waitForTimeout(300);
    await tapRudolph(page, 3);
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button >> nth=0"); // 1★
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button");
    await page.evaluate(() => window.__mini.finish(false));
    await page.waitForSelector("#mini .card button");
    await page.click("#mini .card button");
    await page.waitForSelector("#mini", { state: "detached" });
    const st = await save(page);
    assert.equal(st.starAdj, -1);
    assert.equal(await page.evaluate(() => window.__game.mode()), "soot");
    assert.equal(await page.evaluate(() => window.__game.noseReady()), false, "Serie verbraucht");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Will Rudolph fliegen, büxt er einmal kurz aus und steht dann still; ein Tipp genügt, auch danach", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: { 1: { t: 1000, s: 2 } }, seed: 77, streak: 3 }) });
  try {
    const pos = () => page.evaluate(() => { const r = window.__engine.world.rud; return { x: r.root.position.x, elf: r.chaser.root.visible }; });
    await page.evaluate(() => { window.__setPar(0, 0); window.__game.start(1); });
    await page.waitForTimeout(600);
    const a = await pos(); await page.waitForTimeout(500); const b = await pos();
    assert.ok(Math.abs(a.x - b.x) > 0.3, `Rudolph läuft (${a.x.toFixed(2)} → ${b.x.toFixed(2)})`);
    assert.equal(b.elf, true, "Wichtel rennt hinterher");
    // einmal hin und zurück, dann Ruhe an seinem Platz – fliegen will er weiterhin
    await page.waitForFunction(() => { const r = window.__engine.world.rud; return !r.run && !r.chaser.root.visible && r.root.scale.x < 1.12; }, null, { timeout: 40000 });
    const e = await pos(); await page.waitForTimeout(800); const f = await pos();
    assert.equal(e.x, f.x, "steht still"); assert.equal(f.elf, false, "kein Wichtel mehr");
    assert.equal(await page.evaluate(() => window.__game.noseReady()), true);
    // Tipp-Wichtel da: Rudolph ist ganz ruhig
    await page.evaluate(() => window.__game.stuck());
    await page.waitForFunction(() => window.__engine.world.tipElf.shown && window.__engine.world.rud.quiet);
    // nächstes Level: wieder einmal
    await page.evaluate(() => window.__game.start(1));
    await page.waitForFunction(() => window.__engine.world.rud.run);
    await page.waitForFunction(() => !window.__engine.world.rud.run, null, { timeout: 40000 });
    await tapRudolph(page, 1);
    await page.waitForSelector("#mini .card:has-text('Nachtflug')");
    await page.click("#mini .card button.alt"); // Lieber nicht
    await page.waitForSelector("#mini", { state: "detached" });
    // ohne Flugbereitschaft: Rudolph steht still an seinem Platz, kein Wichtel
    await page.evaluate(() => { window.__game.save().streak = 0; window.__game.start(1); });
    await page.waitForTimeout(400);
    const c = await pos(); await page.waitForTimeout(400); const d = await pos();
    assert.equal(c.x, d.x); assert.equal(d.elf, false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
