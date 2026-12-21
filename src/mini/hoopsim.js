// Basketball-Duell gegen Santa – reine Simulation (ohne DOM), in Node testbar.
// Welt in Metern: x seitlich, y Höhe, z Tiefe (vom Werfer zum Korb). Abwechselnd je SHOTS Würfe.
import { rng } from "./fallsim.js";

export const HOOP = {
  g: 9.81, hand: { x: 0, y: 1.2, z: 0 }, rim: { x: 0, y: 3.05, z: 4.2 }, rimR: 0.26, ballR: 0.11,
  angle: 64 * Math.PI / 180, board: { z: 4.2 + 0.26 + 0.14, w: 0.9, y0: 2.95, y1: 3.65 },
  shots: 10, santaRate: 0.55, flyMax: 2.6, pause: 0.7, minSwipe: 0.06,
};
// Treffer → Sterne: 1★ ab 3, 2★ ab 5, 3★ ab 7, 4★ wer Santa schlägt (mindestens 3 Treffer)
export function hoopStars(you, santa) {
  if (you < 3) return 0;
  if (you > santa) return 4;
  return you >= 7 ? 3 : you >= 5 ? 2 : 1;
}
// Ergebnis für die Rangliste (Level 25): mehr Treffer = kleinere „Zeit“, damit „Bestzeit = Minimum“ gilt
export const HOOP_MS = (hits) => 60000 - Math.max(0, Math.min(HOOP.shots, hits)) * 1000;
export const hoopHits = (ms) => Math.max(0, Math.min(HOOP.shots, Math.round((60000 - ms) / 1000)));

// Abwurfgeschwindigkeit, die beim festen Winkel genau durch die Ringmitte fällt
export function idealSpeed() {
  const C = HOOP, d = C.rim.z - C.hand.z, h = C.rim.y - C.hand.y, c = Math.cos(C.angle);
  return Math.sqrt((C.g * d * d) / (2 * c * c * (d * Math.tan(C.angle) - h)));
}
// Wischen (Bruchteile der Bildschirmhöhe/-breite) → Geschwindigkeit. Wenig empfindlich: ein Drittel
// der Höhe ist der ideale Wurf, 10 % Abweichung ändern die Kraft nur um 5 %.
export function swipeToVel(up, side) {
  const v = idealSpeed() * (1 + 0.5 * (up - 0.33)), a = HOOP.angle;
  return { x: side * 1.6, y: v * Math.sin(a), z: v * Math.cos(a) };
}

export function createHoops(seed) {
  const C = HOOP, rnd = rng((seed ^ 0x484f4f50) >>> 0);
  const ball = () => ({ x: C.hand.x, y: C.hand.y, z: C.hand.z, vx: 0, vy: 0, vz: 0 });
  const sim = {
    status: "run", turn: "you", phase: "aim", t: 0, phaseT: 0,
    you: 0, santa: 0, shotsYou: 0, shotsSanta: 0, last: null, ball: ball(), log: [],
    stars: () => hoopStars(sim.you, sim.santa),
    // eine Eingabe je Schritt: { up, side } beim Loslassen, sonst null
    step(dt, shot) {
      if (sim.status !== "run") return sim;
      if (sim.phase === "aim" && sim.turn === "you" && shot && shot.up >= C.minSwipe) throwBall(swipeToVel(shot.up, shot.side));
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let k = 0; k < n && sim.status === "run"; k++) tick(h);
      return sim;
    },
    throwBall: (v) => throwBall(v),
  };
  function throwBall(v) {
    sim.ball = ball(); sim.ball.vx = v.x; sim.ball.vy = v.y; sim.ball.vz = v.z;
    sim.phase = "fly"; sim.phaseT = 0; sim.scored = false; sim.rimHit = false;
    if (sim.turn === "you") sim.shotsYou++; else sim.shotsSanta++;
  }
  // Santa wirft: entscheidet mit fester Quote, ob er zielt oder daneben wirft – die Physik entscheidet am Ende
  function santaShot() {
    const hit = rnd() < C.santaRate;
    const up = hit ? 0.33 + (rnd() - 0.5) * 0.02 : 0.33 + (rnd() < 0.5 ? -1 : 1) * (0.07 + rnd() * 0.08);
    const side = hit ? (rnd() - 0.5) * 0.02 : (rnd() - 0.5) * 0.3;
    throwBall(swipeToVel(up, side));
  }
  function endShot() {
    const who = sim.turn;
    if (sim.scored) { if (who === "you") sim.you++; else sim.santa++; }
    sim.last = { who, scored: sim.scored };
    sim.log.push(sim.last);
    sim.phase = "pause"; sim.phaseT = 0;
  }
  function nextTurn() {
    if (sim.shotsYou >= C.shots && sim.shotsSanta >= C.shots) { sim.status = sim.stars() > 0 ? "won" : "lost"; return; }
    sim.turn = sim.turn === "you" ? "santa" : "you";
    sim.ball = ball(); sim.phase = "aim"; sim.phaseT = 0;
    if (sim.turn === "santa") sim.santaWait = 0.6;
  }
  function tick(h) {
    sim.t += h; sim.phaseT += h;
    if (sim.phase === "pause") { if (sim.phaseT >= C.pause) nextTurn(); return; }
    if (sim.phase === "aim") { if (sim.turn === "santa" && sim.phaseT >= (sim.santaWait || 0)) santaShot(); return; }
    const b = sim.ball, py = b.y, pz = b.z;
    b.vy -= C.g * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    // Ring: Abstand des Ballmittelpunkts zum Ringkreis (Torus mit dünnem Rohr)
    const dx = b.x - C.rim.x, dz = b.z - C.rim.z, rr = Math.hypot(dx, dz) || 1e-6;
    const qx = C.rim.x + dx / rr * C.rimR, qz = C.rim.z + dz / rr * C.rimR;
    const nx = b.x - qx, ny = b.y - C.rim.y, nz = b.z - qz, d = Math.hypot(nx, ny, nz);
    if (d < C.ballR + 0.01 && d > 1e-6) {
      const ux = nx / d, uy = ny / d, uz = nz / d, vn = b.vx * ux + b.vy * uy + b.vz * uz;
      if (vn < 0) { b.vx -= 1.55 * vn * ux; b.vy -= 1.55 * vn * uy; b.vz -= 1.55 * vn * uz; sim.rimHit = true; }
      const push = C.ballR + 0.01 - d; b.x += ux * push; b.y += uy * push; b.z += uz * push;
    }
    // Brett
    const B = C.board;
    if (b.z + C.ballR > B.z && pz + C.ballR <= B.z + 1e-9 && b.vz > 0 && b.y > B.y0 && b.y < B.y1 && Math.abs(b.x) < B.w / 2) { b.z = B.z - C.ballR; b.vz *= -0.55; }
    // Korb: Mittelpunkt fällt durch die Ringebene, innerhalb des Rings
    if (!sim.scored && py >= C.rim.y && b.y < C.rim.y && b.vy < 0 && Math.hypot(dx, dz) < C.rimR - C.ballR * 0.35) sim.scored = true;
    if (b.y < C.ballR || sim.phaseT > C.flyMax || (sim.scored && b.y < C.rim.y - 0.6)) endShot();
  }
  return sim;
}
