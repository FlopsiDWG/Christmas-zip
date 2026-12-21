import { test } from "node:test";
import assert from "node:assert/strict";
import { createHoops, hoopStars, HOOP, HOOP_MS, hoopPoints, idealSpeed, MAX_POINTS } from "../src/mini/hoopsim.js";

// einen eigenen Wurf ausführen und auswerten
function shoot(up, side, mode = "free", seed = 1) {
  const s = createHoops(seed);
  s.step(1 / 60, { up, side, mode });
  for (let i = 0; i < 600 && s.phase !== "pause"; i++) s.step(1 / 60, null);
  return s.last;
}
// ganzes Duell mit festem eigenem Wurf
function play(seed, shot) {
  const s = createHoops(seed);
  for (let i = 0; i < 40000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? shot : null);
  return s;
}

test("Idealer Wurf (ein Drittel der Höhe, gerade) ist ein Korb – beim Freiwurf und beim Dreier", () => {
  assert.ok(idealSpeed("free") > 7 && idealSpeed("free") < 9);
  assert.ok(idealSpeed("three") > idealSpeed("free"), "Dreier braucht mehr Kraft");
  assert.deepEqual(shoot(0.335, 0, "free"), { who: "you", scored: true, mode: "free", pts: 1 });
  assert.deepEqual(shoot(0.335, 0, "three"), { who: "you", scored: true, mode: "three", pts: 3 });
});
test("Freiwurf verzeiht etwas: ±3 % der Höhe und leicht seitlich treffen noch", () => {
  for (const [u, s] of [[0.32, 0], [0.365, 0], [0.335, 0.08], [0.335, -0.08]]) assert.equal(shoot(u, s).scored, true, `${u}/${s}`);
});
test("Dreier ist schwerer: dieselben Abweichungen gehen daneben", () => {
  for (const [u, s] of [[0.315, 0], [0.36, 0], [0.335, 0.08], [0.335, -0.08]]) assert.equal(shoot(u, s, "three").scored, false, `${u}/${s}`);
});
test("Zu kurz, zu weit oder zu weit seitlich ist daneben", () => {
  for (const mode of ["free", "three"]) for (const [u, s] of [[0.15, 0], [0.6, 0], [0.33, 0.25], [0.33, -0.25]]) assert.equal(shoot(u, s, mode).scored, false, `${mode} ${u}/${s}`);
});
test("Ein winziges Antippen ist kein Wurf", () => {
  const s = createHoops(1); s.step(1 / 60, { up: 0.02, side: 0 });
  assert.equal(s.phase, "aim"); assert.equal(s.shotsYou, 0);
});
test("Wurfart wählen: der Ball steht weiter weg; wählen geht nur vor dem eigenen Wurf, die Wahl bleibt", () => {
  const s = createHoops(3);
  assert.equal(s.mode, "free"); assert.equal(s.ball.z, 0);
  assert.equal(s.choose("three"), true); assert.ok(s.ball.z < -2.5);
  s.step(1 / 60, { up: 0.335, side: 0 });
  assert.equal(s.choose("free"), false, "nicht während des Flugs");
  // bis Santa geworfen hat und du wieder dran bist
  for (let i = 0; i < 4000 && !(s.turn === "you" && s.phase === "aim" && s.shotsSanta === 1); i++) s.step(1 / 60, null);
  assert.equal(s.mode, "three", "deine letzte Wahl bleibt");
  assert.equal(s.you, 3);
});
test("Ganzes Duell: abwechselnd je 10 Würfe; Santa mischt Freiwürfe und Dreier mit seinen Quoten", () => {
  let free = 0, freeHit = 0, three = 0, threeHit = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = play(seed, { up: 0.335, side: 0 });
    assert.notEqual(s.status, "run", "Spiel endet");
    assert.equal(s.shotsYou, HOOP.shots); assert.equal(s.shotsSanta, HOOP.shots);
    assert.deepEqual(s.log.map((l) => l.who), Array.from({ length: 20 }, (_, i) => (i % 2 ? "santa" : "you")));
    assert.equal(s.you, 10, "perfekte Freiwürfe treffen immer");
    let pts = 0;
    for (const l of s.log) if (l.who === "santa") {
      pts += l.pts;
      if (l.mode === "three") { three++; threeHit += l.scored; } else { free++; freeHit += l.scored; }
    }
    assert.equal(s.santa, pts);
  }
  const share = three / (three + free);
  assert.ok(share > 0.4 && share < 0.6, `Dreier-Anteil ${share.toFixed(2)}`);
  assert.ok(freeHit / free > 0.5 && freeHit / free < 0.72, `Freiwurf-Quote ${(freeHit / free).toFixed(2)}`);
  assert.ok(threeHit / three > 0.25 && threeHit / three < 0.47, `Dreier-Quote ${(threeHit / three).toFixed(2)}`);
});
test("Lauter perfekte Dreier: 30 Punkte", () => {
  assert.equal(play(5, { up: 0.335, side: 0, mode: "three" }).you, 30);
});
test("Sterne nach Punkten: 1★ ab 3, 2★ ab 6, 3★ ab 9, 4★ wer Santa schlägt", () => {
  assert.equal(hoopStars(2, 0), 0);
  assert.equal(hoopStars(3, 12), 1); assert.equal(hoopStars(6, 12), 2); assert.equal(hoopStars(9, 12), 3);
  assert.equal(hoopStars(12, 12), 3, "Gleichstand reicht nicht"); assert.equal(hoopStars(4, 3), 4);
});
test("Ranglisten-Wert: mehr Punkte = kleinere Zahl, über der Server-Mindestzeit für 8×8", () => {
  assert.ok(HOOP_MS(30) < HOOP_MS(3)); assert.ok(HOOP_MS(MAX_POINTS) >= 6400); assert.equal(HOOP_MS(30), 30000);
  for (let p = 0; p <= 30; p++) assert.equal(hoopPoints(HOOP_MS(p)), p);
});
