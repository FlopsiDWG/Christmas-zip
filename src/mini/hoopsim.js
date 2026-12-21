// Basketball-Duell gegen Santa – reine Simulation (ohne DOM), in Node testbar.
// Welt in Metern: x seitlich, y Höhe, z Tiefe (vom Werfer zum Korb). Abwechselnd je SHOTS Würfe.
// Vor jedem Wurf wählt man: Freiwurf (1 Punkt, von der Freiwurflinie) oder Dreier (3 Punkte, 6,75 m, schwerer).
import { rng } from "./fallsim.js";

export const HOOP = {
  g: 9.81, hand: { x: 0, y: 1.2, z: 0 }, rim: { x: 0, y: 3.05, z: 4.2 }, rimR: 0.26, ballR: 0.11,
  angle: 64 * Math.PI / 180, board: { z: 4.2 + 0.26 + 0.14, w: 0.9, y0: 2.95, y1: 3.5 },
  shots: 10, flyMax: 3.2, bounce: 0.55, pause: 0.7, minSwipe: 0.06,
  // Wurfpositionen: z der Hand, Abwurfwinkel, Punkte, Empfindlichkeit des Wischens, Santas Trefferquote
  spots: {
    free: { z: 0, angle: 64 * Math.PI / 180, pts: 1, gain: 0.5, side: 1.6, santa: 0.6 },
    three: { z: 4.2 - 6.75, angle: 55 * Math.PI / 180, pts: 3, gain: 0.7, bias: 0.002, side: 2.2, santa: 0.35 },
  },
  santaThree: 0.5, // so oft wählt Santa den Dreier
};
export const MODES = ["free", "three"];
// Punkte → Sterne: 1★ ab 3, 2★ ab 6, 3★ ab 9, 4★ wer Santa schlägt (mindestens 3 Punkte)
export function hoopStars(you, santa) {
  if (you < 3) return 0;
  if (you > santa) return 4;
  return you >= 9 ? 3 : you >= 6 ? 2 : 1;
}
// Ergebnis für die Rangliste (Level 25): mehr Punkte = kleinere „Zeit“, damit „Bestzeit = Minimum“ gilt (0–30 Punkte)
export const MAX_POINTS = 30;
export const HOOP_MS = (pts) => 60000 - Math.max(0, Math.min(MAX_POINTS, pts)) * 1000;
export const hoopPoints = (ms) => Math.max(0, Math.min(MAX_POINTS, Math.round((60000 - ms) / 1000)));

// Abwurfgeschwindigkeit, die beim festen Winkel genau durch die Ringmitte fällt
export function idealSpeed(mode = "free") {
  const C = HOOP, S = C.spots[mode], d = C.rim.z - S.z, h = C.rim.y - C.hand.y, c = Math.cos(S.angle);
  return Math.sqrt((C.g * d * d) / (2 * c * c * (d * Math.tan(S.angle) - h)));
}
// Wischen (Bruchteile der Bildschirmhöhe/-breite) → Geschwindigkeit. Ein Drittel der Höhe ist der ideale Wurf;
// beim Freiwurf ändern 10 % Abweichung die Kraft nur um 5 %. Beim Dreier ist der Weg länger, Fehler wirken stärker.
export function swipeToVel(up, side, mode = "free") {
  const S = HOOP.spots[mode], v = idealSpeed(mode) * (1 + S.gain * (up - 0.33) + (S.bias || 0)), a = S.angle;
  return { x: side * S.side, y: v * Math.sin(a), z: v * Math.cos(a) };
}

export function createHoops(seed) {
  const C = HOOP, rnd = rng((seed ^ 0x484f4f50) >>> 0);
  const ball = () => ({ x: C.hand.x, y: C.hand.y, z: C.spots[sim.mode].z, vx: 0, vy: 0, vz: 0 });
  const sim = {
    status: "run", turn: "you", phase: "aim", mode: "free", t: 0, phaseT: 0,
    you: 0, santa: 0, shotsYou: 0, shotsSanta: 0, last: null, ball: null, log: [],
    stars: () => hoopStars(sim.you, sim.santa),
    // Wurfart wählen: nur vor dem eigenen Wurf
    choose(mode) {
      if (sim.turn !== "you" || sim.phase !== "aim" || !C.spots[mode]) return false;
      sim.mode = mode; sim.ball = ball(); return true;
    },
    // eine Eingabe je Schritt: { up, side, mode? } beim Loslassen, sonst null
    step(dt, shot) {
      if (sim.status !== "run") return sim;
      if (sim.phase === "aim" && sim.turn === "you" && shot && shot.up >= C.minSwipe) {
        if (shot.mode) sim.choose(shot.mode);
        throwBall(swipeToVel(shot.up, shot.side, sim.mode));
      }
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let k = 0; k < n && sim.status === "run"; k++) tick(h);
      return sim;
    },
    throwBall: (v) => throwBall(v),
  };
  sim.ball = ball();
  function throwBall(v) {
    sim.ball = ball(); sim.ball.vx = v.x; sim.ball.vy = v.y; sim.ball.vz = v.z;
    sim.phase = "fly"; sim.phaseT = 0; sim.scored = false; sim.rimHit = false;
    if (sim.turn === "you") sim.shotsYou++; else sim.shotsSanta++;
  }
  // Santa wirft: entscheidet mit fester Quote je Wurfart, ob er zielt oder daneben wirft – die Physik entscheidet am Ende
  function santaShot() {
    const hit = rnd() < C.spots[sim.mode].santa;
    // daneben: zu kurz oder deutlich seitlich (nie zu kräftig, das könnte übers Brett doch noch reinfallen)
    const short = rnd() < 0.5, aim = 0.335;
    const up = hit ? aim + (rnd() - 0.5) * 0.01 : short ? aim - 0.08 - rnd() * 0.07 : aim + (rnd() - 0.5) * 0.02;
    const side = hit || short ? (rnd() - 0.5) * 0.01 : (rnd() < 0.5 ? -1 : 1) * (0.14 + rnd() * 0.08);
    throwBall(swipeToVel(up, side, sim.mode));
  }
  function endShot() {
    const who = sim.turn, pts = sim.scored ? C.spots[sim.mode].pts : 0;
    if (who === "you") sim.you += pts; else sim.santa += pts;
    sim.last = { who, scored: sim.scored, mode: sim.mode, pts };
    sim.log.push(sim.last);
    sim.phase = "pause"; sim.phaseT = 0;
  }
  function nextTurn() {
    if (sim.shotsYou >= C.shots && sim.shotsSanta >= C.shots) { sim.status = sim.stars() > 0 ? "won" : "lost"; return; }
    sim.turn = sim.turn === "you" ? "santa" : "you";
    // Santa mischt zufällig; du behältst deine letzte Wahl
    if (sim.turn === "santa") { sim.santaWait = 0.6; sim.yourMode = sim.mode; sim.mode = rnd() < C.santaThree ? "three" : "free"; }
    else sim.mode = sim.yourMode || "free";
    sim.ball = ball(); sim.phase = "aim"; sim.phaseT = 0;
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
    if (b.z + C.ballR > B.z && pz + C.ballR <= B.z + 1e-9 && b.vz > 0 && b.y > B.y0 && b.y < B.y1 && Math.abs(b.x) < B.w / 2) { b.z = B.z - C.ballR; b.vz *= -C.bounce; }
    // Korb: Mittelpunkt fällt durch die Ringebene, innerhalb des Rings
    if (!sim.scored && py >= C.rim.y && b.y < C.rim.y && b.vy < 0 && Math.hypot(dx, dz) < C.rimR - C.ballR * 0.35) sim.scored = true;
    if (b.y < C.ballR || sim.phaseT > C.flyMax || (sim.scored && b.y < C.rim.y - 0.6)) endShot();
  }
  return sim;
}
