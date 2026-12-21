// Tests für das Regel-Modul (4×4-Handbretter, Feld = Zeile*4 + Spalte)
import test from "node:test";
import assert from "node:assert/strict";
import { makeBoard, canStep, applyStep, cutTo, isWon } from "../src/rules.js";

const base = { n: 4, walls: [], blocked: [], tunnels: [], bridges: [], ice: [], oneway: [] };
// A: Zaun 1|5, Feld 12 gesperrt, Zahlen 1@0, 2@3, 3@13
const A = { ...base, sol: [0,1,2,3,7,6,5,4,8,9,10,11,15,14,13], h: [0,3,14], walls: [[1,5]], blocked: [12] };
// T: Tunnel 3↔12
const T = { ...base, sol: [0,1,2,3,12,13,14,15,11,10,9,8,4,5,6,7], h: [0,15], tunnels: [[3,12]] };
// B: Brücke auf 5 (zuerst senkrecht, später waagerecht)
const B = { ...base, sol: [0,1,5,9,13,12,8,4,5,6,2,3,7,11,10,14,15], h: [0,16], bridges: [5] };
// I: Eis auf 6, Einbahn 9 nach rechts
const I = { ...base, sol: [0,1,2,3,7,6,5,4,8,9,10,11,15,14,13,12], h: [0,15], ice: [6], oneway: [[9,"R"]] };

test("wall blocks", () => {
  assert.equal(canStep(makeBoard(A), [0,1], 5), "wall");
});

test("blocked cell", () => {
  const b = makeBoard(A);
  assert.equal(canStep(b, [0,1,2,3,7,6,5,4,8], 12), "blocked");
  assert.equal(isWon(b, A.sol), true);
  assert.equal(isWon(b, A.sol.slice(0, -1)), false);
  assert.equal(b.need, 15);
});

test("far step", () => {
  assert.equal(canStep(makeBoard(A), [0], 2), "far");
});

test("tunnel jumps", () => {
  const b = makeBoard(T);
  assert.equal(canStep(b, [0,1,2], 3), null);
  assert.deepEqual(applyStep(b, [0,1,2], 3), [0,1,2,3,12]);
  // auch von der anderen Seite
  assert.deepEqual(applyStep(b, [13], 12), [13,12,3]);
});

test("tunnel backtrack", () => {
  const b = makeBoard(T);
  const p = [0,1,2,3,12,13];
  assert.deepEqual(cutTo(b, p, 3), [0,1,2]);
  // Schnitt zwischen Eingang und Ausgang entfernt beide
  assert.deepEqual(cutTo(b, p, 4), [0,1,2]);
  assert.deepEqual(cutTo(b, p, 5), [0,1,2,3,12]);
});

test("bridge twice straight", () => {
  const b = makeBoard(B);
  assert.equal(canStep(b, [0,1,5], 9), null);
  assert.equal(canStep(b, [0,1,5], 4), "bridge");          // Abbiegen auf der Brücke
  assert.equal(canStep(b, [0,1,5,9,13,12,8], 4), null);
  assert.equal(canStep(b, [0,1,5,9,13,12,8,4], 5), null);   // zweiter Besuch waagerecht
  assert.equal(canStep(b, [0,1,5,9], 5), "bridge");         // zweiter Besuch wieder senkrecht
  assert.equal(canStep(b, [0,1,5,9,13,12,8,4,5,6], 5), "used"); // dritter Besuch
  assert.equal(b.need, 17);
});

test("bridge backtrack keeps first crossing", () => {
  const b = makeBoard(B);
  const p = [0,1,5,9,13,12,8,4,5,6];
  const q = cutTo(b, p, 8);
  assert.deepEqual(q, [0,1,5,9,13,12,8,4]);
  assert.equal(canStep(b, q, 5), null);
});

test("ice straight", () => {
  const b = makeBoard(I);
  assert.equal(canStep(b, [0,1,2,3,7,6], 10), "ice");
  assert.equal(canStep(b, [0,1,2,3,7,6], 5), null);
});

test("oneway", () => {
  const b = makeBoard(I);
  assert.equal(canStep(b, [0,1,2,3,7,11,10], 9), "oneway");   // gegen den Pfeil hinein
  assert.equal(canStep(b, [12,13], 9), "oneway");              // von unten hinein
  assert.equal(canStep(b, [0,4,8,9], 13), "oneway");           // nicht in Pfeilrichtung hinaus
  assert.equal(canStep(b, [0,4,8,9], 10), null);
});

test("order", () => {
  const b = makeBoard(A);
  assert.equal(canStep(b, [0,4,8,9], 13), "order");
  assert.equal(canStep(b, [0,1,2,3,7,11,15,14], 13), "early", "Ziel zu früh: eigener Grund, nicht „Ziel erreicht“");
  assert.equal(canStep(b, A.sol, 9), "end");
});

test("solution valid", () => {
  for (const L of [A, T, B, I]) {
    const b = makeBoard(L);
    let p = [L.sol[0]];
    for (let i = 1; i < L.sol.length; i++) {
      if (p.length > i) continue; // Tunnel-Ausgang schon angehängt
      assert.equal(canStep(b, p, L.sol[i]), null, `Schritt ${i} auf ${L.sol[i]}`);
      p = applyStep(b, p, L.sol[i]);
    }
    assert.deepEqual(p, L.sol);
    assert.equal(isWon(b, p), true);
  }
});
