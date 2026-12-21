import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createHoops, hoopStars, HOOP, HOOP_MS, hoopPoints, idealSpeed, idealPull, pullToVel, previewPath,
  simulateShot, newBall, launch, stepBall, santaRate, RISK_BOOST,
} from "../src/mini/hoopsim.js";

// einen eigenen Wurf (Zugweg in Bildschirmhöhen) ausführen und auswerten
function shoot(pull, mode = "free", seed = 1) {
  const s = createHoops(seed);
  s.step(1 / 60, { ...pull, mode });
  for (let i = 0; i < 600 && s.phase !== "pause"; i++) s.step(1 / 60, null);
  return s.last;
}
const scaled = (mode, k, deg) => idealPull(mode, deg, k);
// ganzes Duell mit festem eigenem Wurf
function play(seed, shot) {
  const s = createHoops(seed);
  for (let i = 0; i < 60000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? shot : null);
  return s;
}

test("Idealer Wurf ist ein Korb – beim Freiwurf und beim Dreier, und er braucht dafür einen normalen Zugweg", () => {
  assert.ok(idealSpeed("free") > 6 && idealSpeed("free") < 8);
  assert.ok(idealSpeed("three") > idealSpeed("free"), "Dreier braucht mehr Kraft");
  for (const mode of ["free", "three"]) {
    const p = idealPull(mode), len = Math.hypot(p.dx, p.dy);
    assert.ok(len > 0.25 && len < HOOP.maxPull, `${mode}: Zugweg ${len.toFixed(2)}`);
    assert.deepEqual(shoot(p, mode), { who: "you", scored: true, mode, pts: HOOP.spots[mode].pts, swish: true, bank: false });
  }
});
test("Viele Winkel führen zum Ziel; Freiwurf verzeiht gut ±2 % Kraft, der Dreier nur ±1 %", () => {
  for (const deg of [50, 56, 62]) for (const k of [1, 1.01]) assert.equal(simulateShot("three", pullToVel(scaled("three", k, deg))).scored, true, `Dreier ${deg}° ${k}`);
  for (const deg of [50, 56, 62]) for (const k of [0.99, 1, 1.025]) assert.equal(simulateShot("free", pullToVel(scaled("free", k, deg))).scored, true, `Freiwurf ${deg}° ${k}`);
  for (const k of [0.97, 0.98]) assert.equal(simulateShot("three", pullToVel(scaled("three", k))).scored, false, `Dreier ${k}`);
});
test("Zu kurz, zu flach, zu hoch oder rückwärts ist daneben", () => {
  for (const mode of ["free", "three"]) {
    for (const k of [0.85, 0.93]) assert.equal(simulateShot(mode, pullToVel(scaled(mode, k))).scored, false, `${mode} kurz ${k}`);
    assert.equal(simulateShot(mode, pullToVel(scaled(mode, 1, 30))).scored, false, `${mode} flach`);
    assert.equal(simulateShot(mode, pullToVel({ dx: 0.05, dy: 0.45 })).scored, false, `${mode} senkrecht`);
    assert.equal(simulateShot(mode, pullToVel({ dx: -0.2, dy: 0.2 })).scored, false, `${mode} rückwärts`);
  }
});
test("Zu viel Kraft prallt vom Brett ab – leicht zu viel kann übers Brett reingehen", () => {
  let bank = 0;
  for (let k = 1.02; k <= 1.08; k += 0.005) { const r = simulateShot("free", pullToVel(scaled("free", k))); if (r.bank) bank++; }
  assert.ok(bank >= 1, "mindestens ein Brettwurf");
  const r = simulateShot("free", pullToVel(scaled("free", 1.25)));
  assert.equal(r.scored, false); assert.ok(r.ball.board || r.ball.rim, "trifft Brett oder Ring");
});
test("Physik: Ball springt vom Boden, verliert dabei Höhe; Rückwärtsdrall bremst beim Aufprall", () => {
  const b = newBall("free"); b.x = -3; b.y = 2; let top = 0, bounced = false;
  for (let i = 0; i < 240 * 3; i++) { stepBall(b, 1 / 240, false); if (b.floor) bounced = true; if (bounced && b.vy > 0) top = Math.max(top, b.y); }
  assert.ok(bounced && top > 0.6 && top < 1.5, `Absprunghöhe ${top.toFixed(2)}`);
  const spin = (w) => { const q = newBall("free"); q.x = -3; q.y = 0.5; q.vx = 3; q.vy = -3; q.w = w; for (let i = 0; i < 60 && !q.floor; i++) stepBall(q, 1 / 240, false); for (let i = 0; i < 5; i++) stepBall(q, 1 / 240, false); return q.vx; };
  assert.ok(spin(60) < spin(0), "Rückwärtsdrall bremst");
  assert.ok(spin(0) < 3, "Reibung bremst auch ohne Drall");
});
test("Physik: Ball, der auf den vorderen Ring fällt, springt ab; Ball gegen das Brett prallt zurück", () => {
  const b = newBall("free"); b.x = -HOOP.rim.r - 0.02; b.y = 3.6; b.vy = 0;
  for (let i = 0; i < 240; i++) stepBall(b, 1 / 240);
  assert.ok(b.rim > 0, "Ring getroffen"); assert.equal(b.scored, false);
  const c = newBall("free"); c.x = 0; c.y = 3.4; c.vx = 5; c.vy = 0;
  for (let i = 0; i < 120; i++) stepBall(c, 1 / 240, false);
  assert.ok(c.board && c.vx < 0, "Brett wirft zurück");
});
test("Korb zählt nur von oben durch den Ring, nicht von unten", () => {
  const b = newBall("free"); b.x = 0; b.y = 2.4; b.vy = 4.5;
  for (let i = 0; i < 240; i++) stepBall(b, 1 / 240);
  assert.equal(b.scored, false);
});
test("Vorschau: zeigt den Anfang der Bahn, beim Dreier kürzer", () => {
  const f = previewPath("free", idealPull("free")), t = previewPath("three", idealPull("three"));
  assert.equal(f.length, 9);
  const h = (m, path) => path.at(-1).x - (HOOP.spots[m].x + HOOP.release.dx);
  assert.ok(h("free", f) < -HOOP.spots.free.x * 0.75, "Freiwurf: nicht bis zum Korb");
  assert.ok(h("three", t) / -HOOP.spots.three.x < h("free", f) / -HOOP.spots.free.x, "Dreier zeigt weniger");
});
test("Ein winziges Antippen ist kein Wurf; der Zug ist auf maxPull begrenzt", () => {
  const s = createHoops(1); s.step(1 / 60, { dx: 0.02, dy: 0.02 });
  assert.equal(s.phase, "aim"); assert.equal(s.shotsYou, 0);
  const v = pullToVel({ dx: 3, dy: 4 });
  assert.ok(Math.abs(Math.hypot(v.x, v.y) - HOOP.maxPull * HOOP.gain) < 1e-9);
});
test("Wurfart wählen: der Ball steht weiter weg; wählen geht nur vor dem eigenen Wurf, die Wahl bleibt", () => {
  const s = createHoops(3);
  assert.equal(s.mode, "free"); assert.ok(s.ball.x > -4.2 && s.ball.x < -3.5);
  assert.equal(s.choose("three"), true); assert.ok(s.ball.x < -6);
  s.step(1 / 60, s.idealShot());
  assert.equal(s.choose("free"), false, "nicht während des Flugs");
  for (let i = 0; i < 6000 && !(s.turn === "you" && s.phase === "aim" && s.shotsSanta === 1); i++) s.step(1 / 60, null);
  assert.equal(s.mode, "three", "deine letzte Wahl bleibt");
  assert.equal(s.you, 3);
});
test("Ganzes Duell: abwechselnd je 10 Würfe; Santa wirft mit derselben Physik und seinen Quoten", () => {
  let free = 0, freeHit = 0, three = 0, threeHit = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = createHoops(seed);
    for (let i = 0; i < 60000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? s.idealShot() : null);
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
  assert.ok(freeHit / free > 0.48 && freeHit / free < 0.72, `Freiwurf-Quote ${(freeHit / free).toFixed(2)}`);
  assert.ok(threeHit / three > 0.23 && threeHit / three < 0.47, `Dreier-Quote ${(threeHit / three).toFixed(2)}`);
});
test("Risiko-Variante: Santa trifft 20 % öfter (geheim)", () => {
  assert.equal(RISK_BOOST, 1.2);
  assert.ok(Math.abs(santaRate("free", RISK_BOOST) - HOOP.spots.free.santa * 1.2) < 1e-9);
  assert.ok(Math.abs(santaRate("three", RISK_BOOST) - HOOP.spots.three.santa * 1.2) < 1e-9);
  assert.equal(santaRate("free"), HOOP.spots.free.santa);
  let hit = [0, 0], n = [0, 0];
  for (const [k, opts] of [[0, {}], [1, { boost: RISK_BOOST }]]) for (let seed = 1; seed <= 60; seed++) {
    const s = createHoops(seed, opts);
    for (let i = 0; i < 60000 && s.status === "run"; i++) s.step(1 / 60, s.turn === "you" && s.phase === "aim" ? s.idealShot() : null);
    for (const l of s.log) if (l.who === "santa") { n[k]++; hit[k] += l.scored; }
  }
  const q = hit.map((h, k) => h / n[k]);
  assert.ok(q[1] / q[0] > 1.08 && q[1] / q[0] < 1.35, `Quote normal ${q[0].toFixed(2)} vs Risiko ${q[1].toFixed(2)}`);
});
test("Lauter perfekte Dreier: 30 Punkte", () => {
  assert.equal(play(5, { ...idealPull("three"), mode: "three" }).you, 30);
});
test("Sterne nach Punkten: 1★ ab 3, 2★ ab 6, 3★ ab 9, 4★ wer Santa schlägt", () => {
  assert.equal(hoopStars(2, 0), 0);
  assert.equal(hoopStars(3, 12), 1); assert.equal(hoopStars(6, 12), 2); assert.equal(hoopStars(9, 12), 3);
  assert.equal(hoopStars(12, 12), 3, "Gleichstand reicht nicht"); assert.equal(hoopStars(4, 3), 4);
});
test("Ranglisten-Wert: mehr Punkte = kleinere Zahl, über der Server-Mindestzeit für 8×8", () => {
  assert.ok(HOOP_MS(30) < HOOP_MS(3)); assert.ok(HOOP_MS(30) >= 6400); assert.equal(HOOP_MS(30), 30000);
  for (let p = 0; p <= 30; p++) assert.equal(hoopPoints(HOOP_MS(p)), p);
});
test("launch gibt Rückwärtsdrall mit", () => {
  const b = newBall("free"); launch(b, { x: 4, y: 5 });
  assert.ok(b.w > 0);
});
