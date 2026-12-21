// Browser: Türchen 25 = Basketball-Duell gegen Santa in Seitenansicht (nach hinten ziehen = Wurf, Ergebnis → Sterne)
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

const init = (state) => `(() => {
  if (localStorage.getItem("__seeded")) return;
  localStorage.clear(); localStorage.setItem("__seeded", "1");
  localStorage.setItem("weihnachtspfad_v2", ${JSON.stringify(JSON.stringify({ player: { id: "00000000-0000-4000-8000-000000000000", secret: "test", name: "Testwichtel" }, ...state }))});
})()`;
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")));
const all = (n) => { const s = {}; for (let i = 1; i <= n; i++) s[i] = { t: 1000, s: 2 }; return s; };
// Rest des Duells mit idealen Würfen durchspielen (direkt über die Simulation)
const finish = () => {
  const s = window.__mini.sim;
  for (let i = 0; i < 40000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? s.idealShot() : null);
  return { you: s.you, santa: s.santa, status: s.status };
};

test("Wurfart wählen, Ziehen und Loslassen wirft (mit Vorschau); ganzes Duell → Sterne für Türchen 25, Nochmal startet neu", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: all(24), seed: 9, secret: true }) });
  try {
    await page.click(".door.secret");
    await page.click("#mini .card button");
    // Wurfart: Knöpfe sichtbar, Dreier wählen und zurück – Tippen auf einen Knopf ist kein Wurf
    await page.waitForSelector("#mini .modes:not(.off)");
    await page.click('#mini .modes button[data-mode="three"]');
    assert.equal(await page.evaluate(() => window.__mini.sim.mode), "three");
    assert.ok(await page.evaluate(() => window.__mini.sim.ball.x < -6));
    await page.waitForSelector('#mini .modes button[data-mode="three"].on'); // die Markierung setzt das nächste Bild
    await page.click('#mini .modes button[data-mode="free"]');
    assert.equal(await page.evaluate(() => window.__mini.sim.shotsYou), 0, "Knopf wirft nicht");
    // echtes Ziehen: nach links unten, so weit wie der ideale Freiwurf; während des Ziehens gibt es eine Vorschau
    const { width: W, height: H } = page.viewportSize();
    const p = await page.evaluate(() => window.__mini.sim.idealShot());
    await page.mouse.move(W * 0.6, H * 0.35); await page.mouse.down();
    await page.mouse.move(W * 0.6 - p.dx * H * 0.5, H * 0.35 + p.dy * H * 0.5, { steps: 4 });
    await page.mouse.move(W * 0.6 - p.dx * H, H * 0.35 + p.dy * H, { steps: 4 });
    await page.waitForFunction(() => !!window.__mini.sim.aim);
    assert.equal(await page.$$eval("#mini .modes.off", (m) => m.length), 1, "beim Zielen keine Knöpfe");
    await page.mouse.up();
    await page.waitForFunction(() => window.__mini.sim.shotsYou === 1);
    assert.equal(await page.evaluate(() => window.__mini.sim.phase !== "aim" || window.__mini.sim.turn === "santa"), true);
    await page.waitForFunction(() => window.__mini.sim.turn === "santa", null, { timeout: 8000 });
    assert.equal(await page.$$eval("#mini .modes.off", (m) => m.length), 1, "während Santa wirft keine Knöpfe");
    const r = await page.evaluate(finish);
    assert.notEqual(r.status, "run");
    await page.waitForSelector("#mini .card");
    assert.match(await page.textContent("#mini .card"), new RegExp(`${r.you}\\s*:\\s*${r.santa}`));
    const rec = (await save(page)).solved[25];
    assert.equal(rec.hoop, true);
    assert.ok(rec.s >= 3, `Sterne ${rec.s}`);
    assert.equal(rec.t, 60000 - r.you * 1000);
    assert.equal(await page.evaluate(() => window.__game.pending()), 1, "Ergebnis wartet auf Übertragung");
    // Nochmal: neues Duell, schlechtes Ergebnis überschreibt die Bestmarke nicht
    await page.click("#mini .card button:not(.alt)");
    await page.click("#mini .card button");
    await page.evaluate(() => { const s = window.__mini.sim; for (let i = 0; i < 40000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? { dx: 0.08, dy: 0.08 } : null); });
    await page.waitForSelector("#mini .card");
    assert.match(await page.textContent("#mini .card"), /mindestens 3 Punkte/);
    assert.deepEqual((await save(page)).solved[25], rec);
    await page.click("#mini .card button.alt");
    assert.equal(await page.$$eval("#mini", (m) => m.length), 0);
    assert.match(await page.textContent(".door.secret"), /★/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Altes Rätsel-Ergebnis für Türchen 25 wird übernommen: Sterne bleiben, zählt als 0 Punkte", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: { ...all(24), 25: { t: 30000, s: 4 } }, seed: 9, secret: true }) });
  try {
    assert.deepEqual((await save(page)).solved[25], { t: 60000, s: 4, hoop: true });
    assert.equal(await page.$$eval(".door.secret .st", (d) => d[0].textContent), "★★★★");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Bonussterne vor dem Duell: Sichern = sofort Gutschrift; Riskieren = Sieg bringt Sterne + Punkte, Niederlage nichts (Santa heimlich besser)", async () => {
  const { browser, page, errors } = await openGame({ init: init({ solved: all(24), seed: 9, secret: true, bonus: 5 }) });
  try {
    assert.match(await page.textContent("#starTxt"), /🌟 5/);
    // Sichern
    await page.click(".door.secret");
    await page.waitForSelector('#mini .card:has-text("Bonussterne")');
    await page.click('#mini .card button:has-text("Sichern")');
    let st = await save(page);
    assert.equal(st.credit, 5); assert.equal(st.bonus, 0);
    assert.equal(st.pending.b.b, 5, "Gutschrift wartet auf Übertragung");
    await page.click('#mini .card button:has-text("Los")');
    await page.evaluate(finish);
    await page.waitForSelector('#mini .card button:has-text("Kalender")');
    assert.match(await page.textContent("#mini .card"), /Zeitgutschrift gesamt: −5 s/);
    // Nochmal mit neuen Bonussternen: Riskieren und verlieren → weg
    await page.evaluate(() => { window.__game.save().bonus = 4; });
    await page.click("#mini .card button:not(.alt)");
    await page.waitForSelector('#mini .card:has-text("4 Bonussterne")');
    await page.click('#mini .card button:has-text("Riskieren")');
    await page.click('#mini .card button:has-text("Los")');
    await page.evaluate(() => { const s = window.__mini.sim; for (let i = 0; i < 40000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? { dx: 0.08, dy: 0.08 } : null); });
    await page.waitForSelector('#mini .card button:has-text("Kalender")');
    assert.match(await page.textContent("#mini .card"), /4 Bonussterne verloren/);
    st = await save(page);
    assert.equal(st.credit, 5); assert.equal(st.bonus, 0);
    // Riskieren und Santa schlagen → Sterne + Punkte
    await page.evaluate(() => { window.__game.save().bonus = 3; });
    await page.click("#mini .card button:not(.alt)");
    await page.click('#mini .card button:has-text("Riskieren")');
    await page.click('#mini .card button:has-text("Los")');
    const r = await page.evaluate(() => { const s = window.__mini.sim; for (let i = 0; i < 40000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? s.idealShot() : null); s.santa = 0; return { you: s.you }; });
    await page.waitForSelector('#mini .card button:has-text("Kalender")');
    assert.match(await page.textContent("#mini .card"), new RegExp(`\\+${3 + r.you} s Zeitgutschrift`));
    st = await save(page);
    assert.equal(st.credit, 5 + 3 + r.you);
    assert.ok(!/20|1\.2|besser/.test(await page.textContent("#mini .card")), "Santa-Bonus bleibt geheim");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
