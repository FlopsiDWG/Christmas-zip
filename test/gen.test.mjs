// Tests für Löser und Generator
import test from "node:test";
import assert from "node:assert/strict";
import { countSolutions } from "../tools/solver.mjs";
import { generateDoor, STAGES } from "../tools/gen-levels.mjs";
import { makeBoard, canStep, applyStep, isWon } from "../src/rules.js";

const base = { n: 4, walls: [], blocked: [], tunnels: [], bridges: [], ice: [], oneway: [] };

test("solver: offenes 3×3 ohne Hinweise ist mehrdeutig", () => {
  const L = { ...base, n: 3, sol: [0,1,2,5,4,3,6,7,8], h: [0,8] };
  const r = countSolutions(L, 1e6);
  assert.equal(r.count, 2);
  assert.ok(r.alt && r.alt.join() !== L.sol.join());
});

test("solver: Zäune machen 3×3 eindeutig", () => {
  const L = { ...base, n: 3, sol: [0,1,2,5,4,3,6,7,8], h: [0,8], walls: [[0,3],[1,4],[4,7],[5,8]] };
  assert.equal(countSolutions(L, 1e6).count, 1);
});

test("solver: Tunnel und Brücke werden gelöst", () => {
  const T = { ...base, sol: [0,1,2,3,12,13,14,15,11,10,9,8,4,5,6,7], h: [0,15], tunnels: [[3,12]] };
  assert.ok(countSolutions(T, 1e6).count >= 1);
  const B = { ...base, sol: [0,1,5,9,13,12,8,4,5,6,2,3,7,11,10,14,15], h: [0,16], bridges: [5] };
  assert.ok(countSolutions(B, 1e6).count >= 1);
});

function solves(L) {
  const b = makeBoard(L);
  let p = [L.sol[0]];
  for (let i = 1; i < L.sol.length; i++) {
    if (p.length > i) continue;
    if (canStep(b, p, L.sol[i]) !== null) return false;
    p = applyStep(b, p, L.sol[i]);
  }
  return isWon(b, p) && p.join() === L.sol.join();
}

function stageOf(door) { return STAGES.find((s) => door >= s.from && door <= s.to); }
const inRange = (v, [lo, hi]) => v >= lo && v <= hi;

for (const door of [1, 9, 13, 17]) {
  test(`Türchen ${door}: eindeutig, Elemente laut Tabelle, Ruß schwerer`, () => {
    const opts = { candidates: 4, limitNodes: 3e5 };
    const r = generateDoor(door, opts);
    const st = stageOf(door);
    for (const L of [r.level, r.soot]) {
      assert.equal(L.n, st.n);
      assert.ok(solves(L), "Lösung gültig");
      assert.equal(countSolutions(L, 5e6).count, 1, "genau eine Lösung");
      assert.ok(inRange(L.walls.length, st.walls), `Zäune ${L.walls.length}`);
      assert.ok(inRange(L.blocked.length, st.blocked));
      assert.ok(inRange(L.tunnels.length, st.tunnels));
      assert.ok(inRange(L.ice.length, st.ice));
      assert.ok(inRange(L.oneway.length, st.oneway));
      assert.ok(inRange(L.bridges.length, st.bridges));
      // keine Zahlen auf Brücke/Tunnel/gesperrt
      const bad = new Set([...L.bridges, ...L.tunnels.flat(), ...L.blocked]);
      for (const i of L.h) assert.ok(!bad.has(L.sol[i]));
    }
    assert.ok(r.sootNodes >= r.nodes, `Ruß ${r.sootNodes} ≥ ${r.nodes}`);
    // deterministisch
    assert.equal(JSON.stringify(generateDoor(door, opts)), JSON.stringify(r));
  });
}
