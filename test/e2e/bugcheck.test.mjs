// Browser: Fehler aus dem Bug-Check (Duell-Rekord nach Restore, doppelte Rangliste, Kontowechsel, Tipp-Meldung, abgebrochener Zug)
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

const PLAYER = { id: "00000000-0000-4000-8000-000000000000", secret: "test", name: "Testwichtel", code: "ABCD-EFGH-JKLM" };
const seed = (state, extra = "") => `(() => { if (localStorage.getItem("__s")) return; localStorage.setItem("__s", "1");
  localStorage.setItem("weihnachtspfad_v2", ${JSON.stringify(JSON.stringify(state))}); ${extra} })()`;
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")));
const ready = (page) => page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
const rpc = (page, answer) => page.route(/supabase\.co\/rest\/v1\/rpc\//, async (r) => {
  const res = await answer(r.request().url().split("/rpc/")[1]);
  await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(res) });
});
const row = (name) => ({ rank: 1, name, stars: 3, solved: 1, ms: 9000 });

test("Konto zurückgeholt: der Duell-Rekord (Türchen 25) übersteht das Neuladen", async () => {
  const { browser, page } = await openGame({ player: false });
  try {
    await rpc(page, (fn) => fn === "wp_restore" ? { id: PLAYER.id, secret: "neu", name: "Rudi", bonus: 0, scores: [{ l: 25, t: 45000, s: 4 }] }
      : fn === "wp_leaderboard" ? { players: 0, top: [], me: null } : { accepted: 1, rejected: 0 });
    await page.click("#bRank", { force: true });
    await page.click("#rHave");
    await page.fill("#rRName", "Rudi"); await page.fill("#rRCode", "ABCD-EFGH-JKLM");
    await page.click("#rRSubmit");
    await page.waitForSelector("#rMe:not([hidden])");
    await page.reload(); await ready(page);
    const rec = (await save(page)).solved[25];
    assert.equal(rec.t, 45000, "15 Punkte bleiben 15 Punkte"); assert.equal(rec.s, 4);
  } finally { await browser.close(); }
});

test("Konto mit 24 Türchen zurückgeholt: im Menü pulsiert sofort der Baum", async () => {
  const { browser, page } = await openGame({ player: false });
  try {
    const scores = [...Array(24)].map((_, i) => ({ l: i + 1, t: 9000, s: 3 }));
    await rpc(page, (fn) => fn === "wp_restore" ? { id: PLAYER.id, secret: "neu", name: "Rudi", bonus: 0, scores }
      : fn === "wp_leaderboard" ? { players: 0, top: [], me: null } : { accepted: 1, rejected: 0 });
    await page.click("#bRank", { force: true });
    await page.click("#rHave");
    await page.fill("#rRName", "Rudi"); await page.fill("#rRCode", "ABCD-EFGH-JKLM");
    await page.click("#rRSubmit");
    await page.waitForSelector("#rMe:not([hidden])");
    await page.click("#rBack");
    await page.waitForSelector("#menu.on");
    assert.equal(await page.evaluate(() => window.__game.treePulse()), true);
  } finally { await browser.close(); }
});

test("Rangliste zweimal schnell neu geladen: keine doppelten Zeilen", async () => {
  const { browser, page } = await openGame({ init: seed({ player: PLAYER, solved: {}, seed: 77 }) });
  try {
    let n = 0;
    await rpc(page, async (fn) => {
      if (fn !== "wp_leaderboard") return { accepted: 0, rejected: 0 };
      n++; await new Promise((r) => setTimeout(r, 400));
      return { players: 2, top: [row("Rudi"), { ...row("Emma"), rank: 2 }], me: null };
    });
    await page.click("#bRank", { force: true });
    await page.waitForFunction(() => document.querySelectorAll("#rList li").length === 2);
    const before = n;
    await page.evaluate(() => { const b = document.getElementById("rReload"); b.click(); b.click(); });
    while (n < before + 2) await page.waitForTimeout(50);
    await page.waitForTimeout(900);
    assert.equal(await page.locator("#rList li").count(), 2);
  } finally { await browser.close(); }
});

test("Ohne Anmeldung zu einem gespeicherten Konto wechseln: Rückfrage, bevor der Fortschritt verloren geht", async () => {
  const other = { player: { ...PLAYER, id: "22222222-2222-4222-8222-222222222222", name: "Emma" }, solved: {}, seed: 5 };
  const init = seed({ player: null, solved: { 1: { t: 9000, s: 3 }, 2: { t: 9000, s: 3 } }, seed: 77 }, `localStorage.setItem("weihnachtspfad_accounts", ${JSON.stringify(JSON.stringify({ [other.player.id]: other }))});`);
  const { browser, page } = await openGame({ player: false, init });
  try {
    await page.click("#bRank", { force: true });
    await page.click("#rSwitch2");
    const asked = [];
    page.once("dialog", (d) => { asked.push(d.message()); d.dismiss(); });
    await page.click("#rAccList .acc");
    await page.waitForTimeout(1500);
    assert.equal(asked.length, 1, "es wird gefragt");
    assert.equal(Object.keys((await save(page)).solved).length, 2, "abgelehnt: nichts verloren");
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForEvent("load"), page.click("#rAccList .acc")]);
    assert.equal((await save(page)).player.name, "Emma");
  } finally { await browser.close(); }
});

test("Tipp nach falschem Abbiegen: sagt, dass etwas zurückgenommen wurde", async () => {
  const { browser, page } = await openGame({ init: seed({ player: PLAYER, solved: {}, seed: 77 }) });
  try {
    await page.evaluate(() => window.__setPar(0, 0)); // 3×3-Schlange, falscher erster Schritt nach unten
    await page.evaluate(() => window.__game.startCustom({ n: 3, sol: [0, 1, 2, 5, 4, 3, 6, 7, 8], h: [0, 8], walls: [], blocked: [], tunnels: [], bridges: [], ice: [], oneway: [] }));
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const cv = document.getElementById("gl"), ev = (t, c) => { const p = window.__game.cellCenter(c); cv.dispatchEvent(new PointerEvent(t, { clientX: p.x, clientY: p.y, pointerId: 1, bubbles: true, pointerType: "touch" })); };
      ev("pointerdown", 0); ev("pointermove", 3); ev("pointerup", 3);
    });
    assert.deepEqual((await page.evaluate(() => window.__game.state())).path, [0, 3]);
    await page.click("#bTip");
    assert.deepEqual((await page.evaluate(() => window.__game.state())).path, [0]);
    assert.match(await page.textContent("#msg"), /falsch/);
  } finally { await browser.close(); }
});

test("Basketball: bricht das System den Zug ab (pointercancel), wird nicht geworfen", async () => {
  const { browser, page } = await openGame({ init: seed({ player: PLAYER, solved: {}, seed: 77, secret: true }) });
  try {
    await page.evaluate(() => window.__game.start(25));
    await page.click("#mini .card button");
    await page.waitForFunction(() => window.__mini.sim);
    const shots = await page.evaluate(async () => {
      const m = document.getElementById("mini"), ev = (t, x, y) => m.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 3, bubbles: true, pointerType: "touch" }));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      ev("pointerdown", 200, 300); await wait(150); ev("pointermove", 100, 480); await wait(150); ev("pointercancel", 0, 0); await wait(500);
      return window.__mini.sim.shotsYou;
    });
    assert.equal(shots, 0);
  } finally { await browser.close(); }
});

test("Level oft neu gestartet: der Grafikspeicher (Texturen) wächst nicht", async () => {
  const { browser, page, errors } = await openGame({});
  try {
    const n = await page.evaluate(async () => {
      const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const out = [];
      for (let i = 0; i < 9; i++) { window.__game.start(17); await frames(); out.push(window.__engine.renderer.info.memory.textures); }
      return out;
    });
    assert.ok(n[8] - n[1] <= 6, n.join(" ")); // vorher: +11 je Start
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Rudolph ist überall antippbar, auch zwischen Beinen und Hals", async () => {
  const { browser, page } = await openGame({ init: seed({ player: PLAYER, solved: { 1: { t: 9000, s: 3 } }, seed: 77, streak: 3 }) });
  try {
    const r = await page.evaluate(async () => {
      window.__setPar(0, 0); window.__game.start(1);
      const { THREE: T, world: W, scene, camera } = window.__engine, ray = new T.Raycaster(), v = new T.Vector3();
      let hit = 0; const N = 40;
      for (let i = 0; i < N; i++) {
        await new Promise((res) => requestAnimationFrame(res));
        new T.Box3().setFromObject(W.rud.root).getCenter(v).project(camera);
        ray.setFromCamera(new T.Vector2(v.x, v.y), camera);
        if (ray.intersectObject(W.rud.root, true).some((h) => h.object.type === "Mesh")) hit++;
      }
      return hit / N;
    });
    assert.equal(r, 1);
  } finally { await browser.close(); }
});
