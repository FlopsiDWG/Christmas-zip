import { test } from "node:test";
import assert from "node:assert/strict";
import { createFlight, gapAt } from "../src/mini/flightsim.js";

// Autopilot: hält Rudolph knapp unter der Mitte der nächsten Lücke
function pilot(sim) {
  const o = sim.obs.find((q) => q.x + q.w > sim.X - sim.r);
  const c = o ? gapAt(o, sim.t) : 0.5;
  return sim.y > c + 0.03 && sim.vy > -0.2;
}
function run(sim, flapFn, maxT = 200) {
  for (let t = 0; t < maxT && sim.status === "run"; t += 1 / 60) sim.step(1 / 60, flapFn(sim));
  return sim;
}

for (const stake of [1, 2, 3]) {
  test(`Nachtflug ${stake}★: mit perfektem Timing gewinnbar`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = run(createFlight(seed, stake), pilot);
      assert.equal(s.status, "won", `Seed ${seed}: ${s.status} bei ${s.passed}/${s.obs.length}`);
    }
  });
}

test("Nachtflug: Anzahl Schornsteine je Einsatz 12/20/25", () => {
  assert.deepEqual([1, 2, 3].map((k) => createFlight(9, k).obs.length), [12, 20, 25]);
});

test("Nachtflug: Nichtstun stürzt ab, Dauerflattern stößt oben an", () => {
  assert.equal(run(createFlight(3, 1), () => false).status, "lost");
  assert.equal(run(createFlight(3, 1), () => true).status, "lost");
});

test("Nachtflug 3★: Eiszapfen-Lücken wackeln, 1★ steht still", () => {
  const a = createFlight(4, 3).obs[0], b = createFlight(4, 1).obs[0];
  assert.ok(Math.abs(gapAt(a, 0) - gapAt(a, 1.1)) > 0.01);
  assert.equal(gapAt(b, 0), gapAt(b, 1.1));
  assert.ok(createFlight(4, 3).obs[0].gh < createFlight(4, 1).obs[0].gh, "engere Lücken");
});

test("Nachtflug: deterministisch je Seed", () => {
  assert.deepEqual(createFlight(7, 2).obs, createFlight(7, 2).obs);
});

test("Nachtflug: Schneeflocken zwischen den Schornsteinen, einsammelbar", () => {
  let got = 0, total = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = run(createFlight(seed, 2), pilot);
    assert.ok(s.flakes.length > 0, "Schneeflocken vorhanden");
    for (const f of s.flakes) assert.ok(f.y >= 0.22 && f.y <= 0.78);
    got += s.got; total += s.flakes.length;
  }
  assert.ok(got > 0 && got <= total, `${got}/${total}`);
});
