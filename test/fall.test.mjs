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
  assert.ok(s.rows.some((r) => r.lump), "Rußklumpen kommen vor");
});
