// Tests: zufälliges Schneesturm-Wetter, je Spieler fest
import test from "node:test";
import assert from "node:assert/strict";
import { stormFor, stormPlan } from "../src/rules.js";

test("Türchen 1–3 und 24 nie Sturm, 25 immer", () => {
  for (let seed = 1; seed <= 300; seed++) {
    for (const d of [1, 2, 3, 24]) assert.equal(stormFor(d, seed, false), false);
    assert.equal(stormFor(25, seed, true), true);
    assert.equal(stormFor(25, seed, false), true);
  }
});

test("nie zwei Sturm-Türchen hintereinander (1000 Seeds)", () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const p = stormPlan(seed);
    for (let d = 2; d <= 24; d++) assert.ok(!(p[d] && p[d - 1]), `Seed ${seed}, Türchen ${d}`);
  }
});

test("Anteil Sturm über Türchen 4–23 zwischen 0,18 und 0,32", () => {
  let on = 0, all = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const p = stormPlan(seed);
    for (let d = 4; d <= 23; d++) { all++; if (p[d]) on++; }
  }
  const r = on / all;
  assert.ok(r >= 0.18 && r <= 0.32, `Anteil ${r}`);
});

test("gleicher Seed → gleiches Ergebnis, andere Seeds → andere Pläne", () => {
  assert.deepEqual(stormPlan(12345), stormPlan(12345));
  const set = new Set();
  for (let seed = 1; seed <= 50; seed++) set.add(stormPlan(seed).join());
  assert.ok(set.size > 30);
});
