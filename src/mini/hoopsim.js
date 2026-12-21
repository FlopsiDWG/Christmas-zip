// Basketball-Duell gegen Santa – reine Simulation (ohne DOM), in Node testbar.
// Seitenansicht wie in klassischen 2D-Korbwurf-Spielen: x waagerecht (zum Korb hin positiv), y Höhe, Meter.
// Ringmitte bei x = 0. Werfen: nach hinten ziehen (Steinschleuder) und loslassen; Richtung = Abwurfwinkel,
// Länge = Kraft. Echte Physik: Schwerkraft, Ballrotation (Rückwärtsdrall), vorderer und hinterer Ring,
// Brett mit Kanten, Boden mit Abprall und Reibung. Abwechselnd je SHOTS Würfe, Freiwurf (1) oder Dreier (3).
import { rng } from "./fallsim.js";

export const HOOP = {
  g: 9.81, ballR: 0.12, inertia: 2 / 3, // Hohlkugel: I = 2/3 · m · r²
  rim: { y: 3.05, r: 0.25, tube: 0.02, e: 0.45, mu: 0.25 }, // Ringhöhe 3,05 m; Ring etwas größer als echt (spielfreundlicher)
  board: { x: 0.4, w: 0.05, y0: 2.9, y1: 3.95, e: 0.75, mu: 0.2 }, // Brett 15 cm hinter dem Ring
  pole: { x: 1.15 }, floor: { e: 0.72, mu: 0.4 }, air: 0.005,
  // Kraft: Zugweg in Bildschirmhöhen × gain = Abwurfgeschwindigkeit (m/s), höchstens maxPull
  gain: 21, maxPull: 0.5, minPull: 0.05, spin: 0.25, // Rückwärtsdrall: ω = spin · v / r (etwa 2–3 Umdrehungen pro Sekunde)
  shots: 10, flyMax: 4.5, pause: 1.1,
  // Wurfpositionen (x der Füße), Abwurfhöhe, wie lange die Vorschau-Punkte die Bahn zeigen, Santas Trefferquote
  spots: {
    free: { x: -4.225, pts: 1, preview: 0.55, angle: 56, santa: 0.6 },
    three: { x: -6.75, pts: 3, preview: 0.34, angle: 54, santa: 0.35 },
  },
  release: { dx: 0.25, y: 2.25 }, // Hand beim Sprungwurf: etwas vor den Füßen, 2,25 m hoch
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

export const handPos = (mode) => ({ x: HOOP.spots[mode].x + HOOP.release.dx, y: HOOP.release.y });

// Zugweg { dx, dy } (Bildschirmhöhen; dx > 0 = zum Korb, dy > 0 = nach oben) → Abwurfgeschwindigkeit
export function pullToVel(pull) {
  const C = HOOP, len = Math.hypot(pull.dx, pull.dy), k = len > C.maxPull ? C.maxPull / len : 1;
  return { x: pull.dx * k * C.gain, y: pull.dy * k * C.gain };
}
// Geschwindigkeit, die beim Winkel (Grad) genau durch die Ringmitte fällt
export function idealSpeed(mode = "free", deg = HOOP.spots[mode].angle) {
  const C = HOOP, h = handPos(mode), d = 0.03 - h.x, dy = C.rim.y - h.y, a = deg * Math.PI / 180, c = Math.cos(a);
  return Math.sqrt((C.g * d * d) / (2 * c * c * (d * Math.tan(a) - dy)));
}
// der ideale Zug für eine Wurfart (für Santa, Tests und die Anleitung)
export function idealPull(mode = "free", deg = HOOP.spots[mode].angle, scale = 1) {
  const v = idealSpeed(mode, deg) * scale / HOOP.gain, a = deg * Math.PI / 180;
  return { dx: v * Math.cos(a), dy: v * Math.sin(a) };
}
// Vorschau: Anfang der Flugbahn (ohne Kollisionen), beim Dreier kürzer
export function previewPath(mode, pull, n = 9) {
  const v = pullToVel(pull), h = handPos(mode), T = HOOP.spots[mode].preview, pts = [];
  for (let i = 1; i <= n; i++) { const t = T * i / n; pts.push({ x: h.x + v.x * t, y: h.y + v.y * t - HOOP.g * t * t / 2 }); }
  return pts;
}

export function newBall(mode) {
  const h = handPos(mode);
  return { x: h.x, y: h.y, vx: 0, vy: 0, w: 0, rot: 0, scored: false, rim: 0, board: false, floor: 0, net: 0, done: false };
}
export function launch(b, v) {
  b.vx = v.x; b.vy = v.y; b.w = HOOP.spin * Math.hypot(v.x, v.y) / HOOP.ballR * Math.sign(v.x || 1);
}

// Stoß gegen einen Punkt/Kontakt mit Normale n: Abprall (e) und Reibung (mu), Reibung ändert den Drall
function bounce(b, nx, ny, e, mu) {
  const R = HOOP.ballR, vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return 0;
  const tx = -ny, ty = nx, jn = -(1 + e) * vn;
  const slip = b.vx * tx + b.vy * ty - b.w * R;
  let p = -slip / (1 + 1 / HOOP.inertia);
  const lim = mu * jn; if (p > lim) p = lim; else if (p < -lim) p = -lim;
  b.vx += jn * nx + p * tx; b.vy += jn * ny + p * ty; b.w -= p * R / (HOOP.inertia * R * R);
  return -vn;
}
// Kreis gegen Punkt (Ringrohr als Kreis mit Radius r)
function hitPoint(b, px, py, r, e, mu) {
  const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy), min = HOOP.ballR + r;
  if (d >= min || d < 1e-9) return 0;
  const nx = dx / d, ny = dy / d;
  b.x = px + nx * min; b.y = py + ny * min;
  return bounce(b, nx, ny, e, mu);
}
// Kreis gegen das Brett (Rechteck): nächster Punkt auf dem Rechteck
function hitBoard(b) {
  const B = HOOP.board, R = HOOP.ballR;
  const cx = Math.max(B.x, Math.min(B.x + B.w, b.x)), cy = Math.max(B.y0, Math.min(B.y1, b.y));
  let dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
  if (d >= R) return 0;
  if (d < 1e-9) { dx = -1; dy = 0; d = 1; b.x = B.x; } // Mittelpunkt im Brett: nach vorn schieben
  const nx = dx / d, ny = dy / d;
  b.x = cx + nx * R; b.y = cy + ny * R;
  return bounce(b, nx, ny, B.e, B.mu);
}

// ein Physik-Schritt (h Sekunden). fly = Wurf läuft noch (Punkte zählen nur dann)
export function stepBall(b, h, fly = true) {
  const C = HOOP, R = C.ballR, py = b.y;
  b.vy -= C.g * h;
  const drag = 1 - C.air * h; b.vx *= drag; b.vy *= drag;
  // im Netz: das Netz bremst den Ball sichtbar ab
  if (b.scored && b.y < C.rim.y && b.y > C.rim.y - 0.45 && Math.abs(b.x) < C.rim.r) { const k = 1 - 6 * h; b.vx *= k; b.vy *= 1 - 2.5 * h; b.net = Math.min(1, b.net + h * 6); }
  else b.net = Math.max(0, b.net - h * 2);
  b.x += b.vx * h; b.y += b.vy * h; b.rot += b.w * h;
  const rim = C.rim;
  for (const px of [-rim.r - rim.tube, rim.r + rim.tube]) if (hitPoint(b, px, rim.y, rim.tube, rim.e, rim.mu) > 0.3 && !b.scored) b.rim++;
  if (hitBoard(b) > 0.3 && !b.scored) b.board = true; // Berührungen nach dem Korb zählen nicht
  // Mast hinter dem Brett
  if (b.x + R > C.pole.x && b.x < C.pole.x + 0.15 && b.vx > 0) { b.x = C.pole.x - R; b.vx *= -0.4; }
  // Boden
  if (b.y < R) { b.y = R; if (bounce(b, 0, 1, C.floor.e, C.floor.mu) > 0.2) b.floor++; else { b.vy = Math.max(0, b.vy); b.vx *= 1 - 1.5 * h; b.w = b.vx / R; } }
  // Korb: Mittelpunkt fällt von oben durch die Ringebene, zwischen vorderem und hinterem Ring
  if (py < rim.y && b.y >= rim.y && Math.abs(b.x) < rim.r + R) b.under = true; // von unten durch den Ring: zählt nie
  if (fly && !b.scored && !b.under && py >= rim.y && b.y < rim.y && b.vy < 0 && Math.abs(b.x) < rim.r) b.scored = true;
  return b;
}
// Ist der Wurf entschieden? (Korb und durchs Netz gefallen, Boden berührt oder zu lange in der Luft)
export const shotOver = (b, t) => (b.scored && b.y < HOOP.rim.y - 0.5) || b.floor > 0 || t > HOOP.flyMax
  || (!b.scored && (b.x < -10 || b.x > HOOP.pole.x + 0.5));

// ganzen Wurf rechnen (ohne Zeichnung): für Santa und Tests
export function simulateShot(mode, v, h = 1 / 240) {
  const b = newBall(mode); launch(b, v);
  let t = 0;
  while (!shotOver(b, t)) { stepBall(b, h); t += h; }
  return { scored: b.scored, swish: b.scored && !b.rim && !b.board, bank: b.scored && b.board, rim: b.rim, ball: b };
}

// opts.boost: Faktor auf Santas Trefferquote (Risiko-Variante: 1.2 – steht bewusst nirgends im Spiel).
export const RISK_BOOST = 1.2;
export const santaRate = (mode, boost = 1) => Math.min(0.95, HOOP.spots[mode].santa * boost);
export function createHoops(seed, { boost = 1 } = {}) {
  const C = HOOP, rnd = rng((seed ^ 0x484f4f50) >>> 0);
  const sim = {
    status: "run", turn: "you", phase: "aim", mode: "free", t: 0, phaseT: 0,
    you: 0, santa: 0, shotsYou: 0, shotsSanta: 0, last: null, ball: null, log: [], aim: null, streak: 0,
    stars: () => hoopStars(sim.you, sim.santa),
    // Wurfart wählen: nur vor dem eigenen Wurf
    choose(mode) {
      if (sim.turn !== "you" || sim.phase !== "aim" || !C.spots[mode]) return false;
      sim.mode = mode; sim.ball = newBall(mode); return true;
    },
    // perfekter Zug für die aktuelle Wurfart (Tests, Vorführung)
    idealShot: () => ({ ...idealPull(sim.mode) }),
    // eine Eingabe je Schritt: { dx, dy, mode? } beim Loslassen, sonst null
    step(dt, shot) {
      if (sim.status !== "run") return sim;
      if (sim.phase === "aim" && sim.turn === "you" && shot && Math.hypot(shot.dx, shot.dy) >= C.minPull) {
        if (shot.mode) sim.choose(shot.mode);
        throwBall(pullToVel(shot));
      }
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let k = 0; k < n && sim.status === "run"; k++) tick(h);
      return sim;
    },
    throwBall: (v) => throwBall(v),
  };
  sim.ball = newBall(sim.mode);
  function throwBall(v) {
    sim.ball = newBall(sim.mode); launch(sim.ball, v);
    sim.phase = "fly"; sim.phaseT = 0; sim.aim = null;
    if (sim.turn === "you") sim.shotsYou++; else sim.shotsSanta++;
  }
  // Santa wirft mit derselben Physik. Er entscheidet mit fester Quote, ob er trifft, und sucht dazu einen leicht
  // verwackelten Wurf, der (laut Physik) trifft bzw. danebengeht – so sieht jeder Wurf anders aus.
  function santaShot() {
    const S = C.spots[sim.mode], want = rnd() < santaRate(sim.mode, boost);
    let v = null;
    for (let i = 0; i < 40 && !v; i++) {
      const deg = S.angle + (rnd() - 0.5) * 8;
      const err = want ? (rnd() - 0.5) * 0.012 : (rnd() < 0.5 ? -1 : 1) * (0.02 + rnd() * 0.05);
      const sp = idealSpeed(sim.mode, deg) * (1 + err), a = deg * Math.PI / 180;
      const cand = { x: sp * Math.cos(a), y: sp * Math.sin(a) };
      if (simulateShot(sim.mode, cand).scored === want) v = cand;
    }
    if (!v) { const p = pullToVel(idealPull(sim.mode, S.angle, want ? 1 : 0.9)); v = p; }
    throwBall(v);
  }
  function endShot() {
    const who = sim.turn, b = sim.ball, pts = b.scored ? C.spots[sim.mode].pts : 0;
    if (who === "you") { sim.you += pts; sim.streak = b.scored ? sim.streak + 1 : 0; } else sim.santa += pts;
    sim.last = { who, scored: b.scored, mode: sim.mode, pts, swish: b.scored && !b.rim && !b.board, bank: b.scored && b.board };
    sim.log.push(sim.last);
    sim.phase = "pause"; sim.phaseT = 0;
  }
  function nextTurn() {
    if (sim.shotsYou >= C.shots && sim.shotsSanta >= C.shots) { sim.status = sim.stars() > 0 ? "won" : "lost"; return; }
    sim.turn = sim.turn === "you" ? "santa" : "you";
    // Santa mischt zufällig; du behältst deine letzte Wahl
    if (sim.turn === "santa") { sim.santaWait = 0.7; sim.yourMode = sim.mode; sim.mode = rnd() < C.santaThree ? "three" : "free"; }
    else sim.mode = sim.yourMode || "free";
    sim.ball = newBall(sim.mode); sim.phase = "aim"; sim.phaseT = 0;
  }
  function tick(h) {
    sim.t += h; sim.phaseT += h;
    if (sim.phase === "pause") { stepBall(sim.ball, h, false); if (sim.phaseT >= C.pause) nextTurn(); return; }
    if (sim.phase === "aim") { if (sim.turn === "santa" && sim.phaseT >= (sim.santaWait || 0)) santaShot(); return; }
    stepBall(sim.ball, h);
    if (shotOver(sim.ball, sim.phaseT)) endShot();
  }
  return sim;
}
