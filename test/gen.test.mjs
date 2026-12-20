// Tests für Löser und Generator
import test from "node:test";
import assert from "node:assert/strict";
import { countSolutions } from "../tools/solver.mjs";
import { generateDoor, STAGES, arrange } from "../tools/gen-levels.mjs";
import { readFileSync } from "node:fs";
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

// Schwierigkeitskurve: je Stufe steigend, 24 schwerer als alle Türchen ab 17, Ruß ≥ Level
function checkCurve(nodes, sootNodes) {
  for (const st of STAGES) for (let d = st.from + 1; d <= st.to; d++)
    assert.ok(nodes[d - 1] >= nodes[d - 2], `Stufe ${st.from}–${st.to}: Türchen ${d} (${nodes[d - 1]}) < ${d - 1} (${nodes[d - 2]})`);
  for (let d = 17; d < 24; d++) assert.ok(nodes[23] >= nodes[d - 1], `24 (${nodes[23]}) leichter als ${d} (${nodes[d - 1]})`);
  for (let d = 1; d <= 25; d++) assert.ok(sootNodes[d - 1] >= nodes[d - 1], `Ruß ${d}`);
}
test("arrange: Kurve aus zufälligen Kandidaten-Pools", () => {
  let x = 7; const rnd = () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let trial = 0; trial < 30; trial++) {
    const pools = [];
    for (let d = 1; d <= 25; d++) pools[d] = [...Array(5 + Math.floor(rnd() * 30))].map((_, k) => ({ level: { d, k }, nodes: Math.floor(rnd() * 2e5) })).sort((a, b) => a.nodes - b.nodes);
    const r = arrange(pools);
    checkCurve(r.map((q) => q.nodes), r.map((q) => q.sootNodes));
    for (let d = 1; d <= 25; d++) assert.equal(stageOf(r[d - 1].level.d), stageOf(d), `Türchen ${d}: Level aus derselben Stufe`);
  }
});
test("levels.json folgt der Kurve", () => {
  const J = JSON.parse(readFileSync(new URL("../levels.json", import.meta.url)));
  checkCurve(J.meta.nodes, J.meta.sootNodes);
});
