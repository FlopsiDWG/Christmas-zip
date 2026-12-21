import { test } from "node:test";
import assert from "node:assert/strict";
import { createHoops, hoopStars, HOOP, HOOP_MS, hoopHits, idealSpeed, swipeToVel } from "../src/mini/hoopsim.js";

// einen eigenen Wurf ausführen und auswerten
function shoot(up, side, seed = 1) {
  const s = createHoops(seed);
  s.step(1 / 60, { up, side });
  for (let i = 0; i < 400 && s.phase !== "pause"; i++) s.step(1 / 60, null);
  return s.last;
}

test("Idealer Wurf (ein Drittel der Höhe, gerade) ist ein Korb", () => {
  assert.ok(idealSpeed() > 7 && idealSpeed() < 9);
  assert.equal(shoot(0.33, 0).scored, true);
});
test("Etwas Spielraum: ±3 % der Höhe und leicht seitlich treffen noch", () => {
  for (const [u, s] of [[0.30, 0], [0.36, 0], [0.33, 0.03], [0.33, -0.03]]) assert.equal(shoot(u, s).scored, true, `${u}/${s}`);
});
test("Zu kurz, zu weit oder zu weit seitlich ist daneben", () => {
  for (const [u, s] of [[0.15, 0], [0.6, 0], [0.33, 0.25], [0.33, -0.25]]) assert.equal(shoot(u, s).scored, false, `${u}/${s}`);
});
test("Ein winziges Antippen ist kein Wurf", () => {
  const s = createHoops(1); s.step(1 / 60, { up: 0.02, side: 0 });
  assert.equal(s.phase, "aim"); assert.equal(s.shotsYou, 0);
});
test("Ganzes Duell: abwechselnd je 10 Würfe, dann Ende; Santa trifft etwa mit seiner Quote", () => {
  let santaHits = 0, games = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = createHoops(seed);
    for (let i = 0; i < 20000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? { up: 0.33, side: 0 } : null);
    assert.notEqual(s.status, "run", "Spiel endet");
    assert.equal(s.shotsYou, HOOP.shots); assert.equal(s.shotsSanta, HOOP.shots);
    assert.deepEqual(s.log.map((l) => l.who), Array.from({ length: 20 }, (_, i) => (i % 2 ? "santa" : "you")));
    assert.equal(s.you, 10, "perfekte Würfe treffen immer");
    santaHits += s.santa; games++;
  }
  const rate = santaHits / (games * HOOP.shots);
  assert.ok(rate > 0.4 && rate < 0.7, `Santa-Quote ${rate.toFixed(2)}`);
});
test("Sterne: 1★ ab 3, 2★ ab 5, 3★ ab 7, 4★ wer Santa schlägt", () => {
  assert.equal(hoopStars(2, 0), 0);
  assert.equal(hoopStars(3, 8), 1); assert.equal(hoopStars(5, 8), 2); assert.equal(hoopStars(7, 8), 3);
  assert.equal(hoopStars(8, 8), 3, "Gleichstand reicht nicht"); assert.equal(hoopStars(4, 3), 4);
});
test("Ranglisten-Wert: mehr Treffer = kleinere Zahl, über der Server-Mindestzeit für 8×8", () => {
  assert.ok(HOOP_MS(10) < HOOP_MS(3)); assert.ok(HOOP_MS(10) >= 6400);
  for (let h = 0; h <= 10; h++) assert.equal(hoopHits(HOOP_MS(h)), h);
});
