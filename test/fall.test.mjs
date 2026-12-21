import { test } from "node:test";
import assert from "node:assert/strict";
import { createFall, freeSpans } from "../src/mini/fallsim.js";

// Autopilot: steuert zur Mitte der breitesten Lücke der nächsten Reihe
function pilot(sim) {
  const row = sim.rows.find((r) => r.y > sim.y - 0.15);
  if (!row) return 0.5;
  const sp = freeSpans(row, sim.R).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
  return (sp[0] + sp[1]) / 2;
}
function run(sim, ctl, maxT = 120) {
  for (let t = 0; t < maxT && sim.status === "run"; t += 1 / 30) sim.step(1 / 30, ctl(sim));
  return sim;
}

test("Kamin-Sturz: mit Steuerung zur Lücke gewinnbar (viele Seeds)", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = run(createFall(seed), pilot);
    assert.equal(s.status, "won", `Seed ${seed}: ${s.status}, Herzen ${s.hearts}`);
  }
});

test("Kamin-Sturz: stur in der Mitte bleiben verliert", () => {
  let lost = 0;
  for (let seed = 1; seed <= 30; seed++) if (run(createFall(seed), () => 0.5).status === "lost") lost++;
  assert.ok(lost >= 28, `nur ${lost}/30 verloren`);
});

test("Kamin-Sturz: deterministisch, dauert 15–30 s, Kekse einsammelbar", () => {
  const a = createFall(5), b = createFall(5);
  assert.deepEqual(a.rows, b.rows);
  let t = 0; const s = createFall(5);
  while (s.status === "run" && t < 120) { s.step(1 / 30, pilot(s)); t += 1 / 30; }
  assert.ok(t > 15 && t < 30, `Dauer ${t.toFixed(1)} s`);
  assert.ok(s.cookies > 0, "Kekse");
  assert.ok(!s.rows.some((r) => r.lump), "leicht: keine Rußklumpen");
});

test("Kamin-Sturz schwer: 1 Herz, schneller, mehr Reihen – mit perfekter Steuerung trotzdem schaffbar", () => {
  const e = createFall(3), h = createFall(3, "hard");
  assert.equal(e.mode, "easy"); assert.equal(h.mode, "hard");
  assert.equal(h.maxHearts, 1); assert.equal(e.maxHearts, 3);
  assert.ok(h.rows.length > e.rows.length);
  const lumps = (k) => Array.from({ length: 50 }, (_, i) => createFall(i + 1, k).rows.filter((r) => r.lump).length);
  assert.equal(Math.max(...lumps("easy")), 0, "leicht ohne Ruß");
  const hl = lumps("hard"), avg = hl.reduce((a, b) => a + b, 0) / hl.length;
  assert.ok(avg > 3 && avg < 15, `schwer: nur ein paar Rußklumpen (${avg.toFixed(1)} je Lauf)`);
  for (let seed = 1; seed <= 40; seed++) {
    const s = run(createFall(seed, "hard"), pilot);
    assert.equal(s.status, "won", `Seed ${seed}: ${s.status}`);
  }
});

test("Kamin-Sturz: mit menschlicher Reaktionszeit schwer, aber machbar; leicht fast immer", () => {
  // Pilot mit 4 Bildern (≈ 130 ms) Verzögerung und etwas Zittern
  const human = (seed) => { const q = []; let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    return (sim) => { q.push(pilot(sim) + (rnd() - 0.5) * 0.03); return q.length > 4 ? q.shift() : 0.5; }; };
  let hard = 0, easy = 0;
  for (let seed = 1; seed <= 400; seed++) {
    hard += run(createFall(seed, "hard"), human(seed + 7), 200).status === "won";
    if (seed <= 100) easy += run(createFall(seed, "easy"), human(seed + 7), 200).status === "won";
  }
  assert.ok(hard >= 120 && hard <= 340, `schwer ${hard}/400`);
  assert.ok(easy >= 95, `leicht ${easy}/100`);
});
