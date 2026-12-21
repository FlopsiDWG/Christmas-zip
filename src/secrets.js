// Geheimnisse und Abkürzungen – reine Fortschritts-Logik (ohne DOM, in Node testbar).
// S ist der Spielstand: { solved, skipped, soot, kamin, starAdj, streak, … }
import { mix } from "./rules.js";

export const DOORS = 24;

/* ---------- Kamin → Kamin-Sturz ---------- */
// höchstens 3 Türchen in 5..20, je Spieler fest
export function kaminPlan(seed) {
  const out = [];
  for (let k = 0; out.length < 3 && k < 40; k++) {
    const d = 5 + Math.floor(mix((seed >>> 0) ^ 0x6b616d, 100 + k) * 16);
    if (!out.includes(d)) out.push(d);
  }
  return out.sort((a, b) => a - b);
}
// glüht nur im geplanten Türchen, solange es ungelöst ist und der Kamin dort nicht benutzt wurde
export function kaminActive(S, seed, door) {
  return kaminPlan(seed).includes(door) && !S.solved[door] && !(S.kamin && S.kamin[door]);
}

// die nächsten `count` ungelösten Türchen ab `from` als übersprungen markieren
export function skipFrom(S, from, count) {
  S.skipped = S.skipped || {};
  const out = [];
  for (let d = from; d <= DOORS && out.length < count; d++) {
    if (S.solved[d]) continue;
    S.skipped[d] = true; out.push(d);
  }
  return out;
}
export function isSoot(S, door) { return !!(S.soot && S.soot[door]) && !S.solved[door]; }
function makeSoot(S, door) { S.soot = S.soot || {}; S.soot[door] = true; }

// Kamin in zwei Stufen. Geschafft: das aktuelle und das nächste ungelöste Türchen gelten als gelöst
// (volle Sterne, 0:01), die Kekse werden Bonussterne. Schwer geschafft: danach ein Gratis-Rentierflug.
// Verloren (beide Stufen): Ruß-Level.
export const KAMIN_SOLVE = 2;
export function applyKamin(S, door, won, { mode = "easy", cookies = 0, maxStars = () => 3 } = {}) {
  S.kamin = S.kamin || {};
  S.kamin[door] = won ? "won" : "lost";
  if (won) { addBonus(S, cookies); return { solved: solveFrom(S, door, KAMIN_SOLVE, maxStars), bonusFlight: mode === "hard" }; }
  makeSoot(S, door);
  return { solved: [], bonusFlight: false };
}

/* ---------- Bonussterne (🍪 Kekse im Kamin, ❄ Schneeflocken beim Rentierflug) ---------- */
// 1 Keks / 1 Schneeflocke = 1 Bonusstern, gutgeschrieben nur bei geschafftem Lauf. Am Ende, vor dem Basketball-Duell,
// werden sie zu Sekunden Zeitgutschrift (siehe settleHoops).
export function addBonus(S, n) { S.bonus = Math.max(0, (S.bonus | 0) + Math.max(0, n | 0)); return S.bonus; }

// höchstes erledigtes Türchen (gelöst oder übersprungen) – fürs Freischalten
export function doneMax(S) {
  let m = 0;
  for (const k in S.solved) if (+k <= DOORS) m = Math.max(m, +k);
  for (const k in S.skipped || {}) if (S.skipped[k] && +k <= DOORS) m = Math.max(m, +k);
  return m;
}

/* ---------- Rudolphs Nachtflug ---------- */
export const STAKES = {
  1: { obstacles: 12, skip: 1, back: false, icicles: false },
  2: { obstacles: 20, skip: 1, back: true, icicles: false },
  3: { obstacles: 25, skip: 2, back: true, icicles: true },
};
export function starBank(S) {
  let t = S.starAdj || 0;
  for (const k in S.solved) t += S.solved[k].s || 0;
  return t;
}
export function canStake(S, k) { return !!STAKES[k] && starBank(S) >= k; }

// Zeit, die ein per Nachtflug geschafftes Türchen bekommt
export const FLIGHT_MS = 1000;
// die nächsten `count` ungelösten Türchen ab `from` gelten als gelöst: volle Sterne, 1 Sekunde
export function solveFrom(S, from, count, maxStars) {
  const out = [];
  for (let d = from; d <= DOORS && out.length < count; d++) {
    if (S.solved[d]) continue;
    S.solved[d] = { t: FLIGHT_MS, s: maxStars(d), fly: true };
    if (S.skipped) delete S.skipped[d];
    out.push(d);
  }
  return out;
}

// Einsatz wird beim Start abgezogen; bei Sieg mit „zurück“ wieder gutgeschrieben.
// Gewonnen: Türchen gelten als gelöst mit vollen Sternen (maxStars je Türchen) und 1 Sekunde.
export function applyFlight(S, door, stake, won, maxStars = () => 3, flakes = 0) {
  const st = STAKES[stake];
  S.streak = 0;
  S.starAdj = (S.starAdj || 0) - stake;
  if (won) {
    if (st.back) S.starAdj += stake;
    addBonus(S, flakes);
    return { solved: solveFrom(S, door, st.skip, maxStars) };
  }
  makeSoot(S, door);
  return { solved: [] };
}

// Bonusflug nach dem schweren Kamin: kein Einsatz, 20 Schornsteine (wie 2★). Geschafft: die nächsten 2 ungelösten
// Türchen (volle Sterne, 0:01) und die Schneeflocken als Bonussterne. Absturz: keine Strafe.
export const BONUS_FLIGHT = { stake: 2, solve: 2 };
export function applyBonusFlight(S, door, won, maxStars = () => 3, flakes = 0) {
  if (!won) return { solved: [] };
  addBonus(S, flakes);
  return { solved: solveFrom(S, door, BONUS_FLIGHT.solve, maxStars) };
}

// Rudolph will fliegen, sobald 3 Türchen in Folge geschafft sind (seit dem letzten Flug)
export const FLIGHT_STREAK = 3;
export function noteWin(S) { S.streak = (S.streak || 0) + 1; }
export function flightReady(S) { return (S.streak || 0) >= FLIGHT_STREAK; }

/* ---------- Geheimlevel 25 ---------- */
export function secretReady(S) {
  for (let d = 1; d <= DOORS; d++) if (!S.solved[d]) return false;
  return true;
}

/* ---------- Türchen 25: Zeitgutschrift ---------- */
// Vor dem Duell wählt man: „sicher“ = die Bonussterne werden sofort 1:1 zu Sekunden Gutschrift, gespielt wird nur um
// Sterne. „risiko“ = die Bonussterne sind der Einsatz; wer Santa schlägt, bekommt Bonussterne + geworfene Punkte als
// Sekunden, wer verliert, nichts. (Santa trifft beim Risiko heimlich 20 % öfter, siehe hoopsim.js.)
// S.credit = gesamte Gutschrift in Sekunden; S.creditPts = beste Punkte aus einem Risiko-Sieg (zählen nur einmal).
export const CREDIT_MAX = 600; // Server-Grenze
export const credit = (S) => Math.min(CREDIT_MAX, S.credit | 0);
export function settleHoops(S, variant, beatSanta, points) {
  const pool = S.bonus | 0;
  S.bonus = 0;
  let add = 0;
  if (variant === "safe") add = pool;
  else if (beatSanta) {
    const best = S.creditPts | 0, pts = Math.max(0, points | 0);
    add = pool + Math.max(0, pts - best);
    S.creditPts = Math.max(best, pts);
  }
  S.credit = Math.min(CREDIT_MAX, (S.credit | 0) + add);
  return { pool, add, credit: S.credit, lost: variant !== "safe" && !beatSanta ? pool : 0 };
}
