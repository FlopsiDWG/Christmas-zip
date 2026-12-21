// Spiel: Kalender, Zustand, Eingabe auf dem 3D-Brett, Sterne, Speicher, Ton, Rangliste
import * as THREE from "three";
import { engine } from "./engine.js";
import { makeBoard, canStep, applyStep, cutTo, isWon, dirOf, stormPlan } from "./rules.js";
import { createStorm } from "./scene/storm.js";
import { doneMax, starBank, isSoot } from "./secrets.js";
import { createBoard3D, LOOK_NAMES, LOOKS } from "./scene/board3d.js";

const { LEVELS: DATA, LB } = window.WP;
const DOORS = 24, SECRET = 25;
const $ = (id) => document.getElementById(id);
const toast = (t, ms) => engine.toast(t, ms);

/* ================= Speicher ================= */
const store = (() => {
  const KEY = "weihnachtspfad_v2";
  let data = { solved: {}, settings: { sound: true, music: true }, player: null, pending: {}, seed: 0, secret: false };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && typeof d === "object") {
        data.solved = d.solved && typeof d.solved === "object" ? d.solved : {};
        data.settings = Object.assign(data.settings, d.settings || {});
        const p = d.player;
        data.player = p && typeof p.id === "string" && typeof p.secret === "string" && typeof p.name === "string" ? p : null;
        data.pending = d.pending && typeof d.pending === "object" ? d.pending : {};
        data.seed = d.seed >>> 0;
        data.secret = !!d.secret;
        for (const k of Object.keys(d)) if (!(k in data)) data[k] = d[k];
      }
    }
  } catch (e) { /* privater Modus o.ä. */ }
  if (!data.seed) data.seed = (Math.random() * 4294967295) >>> 0 || 1;
  return { data, save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} } };
})();
const S = store.data;
store.save();
for (const k of ["skipped", "soot", "kamin"]) if (!S[k] || typeof S[k] !== "object") S[k] = {};
S.starAdj = S.starAdj | 0; S.streak = S.streak | 0;
// Türchen 25 war früher ein Rätsel, jetzt das Basketball-Duell: Sterne bleiben, die alte Zeit zählt als 0 Punkte
if (S.solved[25] && !S.solved[25].hoop) { S.solved[25] = { t: 60000, s: S.solved[25].s, hoop: true }; store.save(); }
// Übersprungene Türchen (Kamin/Nachtflug) zählen fürs Freischalten
function isUnlocked(i) { return i === SECRET ? S.secret : (i <= doneMax(S) + 2 || !!S.solved[i] || !!S.skipped[i]); }
function totalStars() { return starBank(S); }
function solvedCount() { return Object.keys(S.solved).filter((k) => +k <= DOORS).length; }
const levelOf = (i) => DATA.levels[i - 1];

/* ================= Audio (WebAudio, alles synthetisch) ================= */
const Audio_ = (() => {
  let ctx = null, master = null, musicBus = null, musicNodes = [];
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  // Glocke: Sinus + inharmonische Teiltöne, exponentiell abklingend
  function bell(freq, t, dur = 1.2, vol = 0.18, dest) {
    const out = dest || master;
    const partials = [[1, 1], [2.01, 0.45], [2.76, 0.28], [5.4, 0.12]];
    for (const [m, a] of partials) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = freq * m;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * a, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / m ** 0.5);
      o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
      if (dest === musicBus) musicNodes.push(o);
    }
  }
  // Schellen (Schlittenglöckchen): kurze, hochgefilterte Rauschbursts + hohe Töne
  let noiseBuf = null;
  function jingle(t, vol = 0.12, dest) {
    const out = dest || master;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    for (let k = 0; k < 3; k++) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = "highpass"; f.frequency.value = 6000 + Math.random() * 2500;
      g.gain.value = vol * (1 - k * 0.25);
      s.connect(f).connect(g).connect(out);
      const tt = t + k * 0.035 + Math.random() * 0.01;
      s.start(tt); s.stop(tt + 0.25);
      if (dest === musicBus) musicNodes.push(s);
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = "triangle"; o.frequency.value = 3200 + Math.random() * 1800;
      og.gain.setValueAtTime(vol * 0.35, tt); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12);
      o.connect(og).connect(out); o.start(tt); o.stop(tt + 0.14);
      if (dest === musicBus) musicNodes.push(o);
    }
  }
  const NOTE = (name) => {
    const m = /^([A-G])(#|b)?(\d)$/.exec(name);
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
    return 440 * Math.pow(2, (base + (+m[3] + 1) * 12 - 69) / 12);
  };
  // gemeinfreie Weihnachtsmelodien: [Ton, Dauer in Schlägen]
  const SONGS = [
    { name: "Jingle Bells", bpm: 200, mel: "E5 1,E5 1,E5 2,E5 1,E5 1,E5 2,E5 1,G5 1,C5 1.5,D5 .5,E5 4,F5 1,F5 1,F5 1.5,F5 .5,F5 1,E5 1,E5 1,E5 .5,E5 .5,E5 1,D5 1,D5 1,E5 1,D5 2,G5 2,E5 1,E5 1,E5 2,E5 1,E5 1,E5 2,E5 1,G5 1,C5 1.5,D5 .5,E5 4,F5 1,F5 1,F5 1.5,F5 .5,F5 1,E5 1,E5 1,E5 .5,E5 .5,G5 1,G5 1,F5 1,D5 1,C5 4",
      bass: "C3 4,C3 4,C3 4,C3 4,F2 4,C3 4,G2 4,G2 4,C3 4,C3 4,C3 4,C3 4,F2 4,C3 4,G2 4,C3 4", bells: true },
    { name: "We Wish You a Merry Christmas", bpm: 150, mel: "G4 1,C5 1,C5 .5,D5 .5,C5 .5,B4 .5,A4 1,A4 1,A4 1,D5 1,D5 .5,E5 .5,D5 .5,C5 .5,B4 1,G4 1,G4 1,E5 1,E5 .5,F5 .5,E5 .5,D5 .5,C5 1,A4 1,G4 .5,G4 .5,A4 1,D5 1,B4 1,C5 3",
      bass: "C3 1,C3 3,F2 3,D3 3,G2 3,E3 3,A2 3,F2 2,G2 3,C3 3", bells: false },
  ];
  const parse = (s) => s.split(",").map((x) => { const [n, d] = x.trim().split(/\s+/); return [NOTE(n), +d]; });
  let songIdx = 0, loopTimer = 0;
  return {
    ensure,
    get ready() { return !!ctx; },
    // läuft, bis stopMusic() aufgerufen wird (Levelende, Menü, Musik aus, App im Hintergrund)
    get musicOn() { return !!musicBus; },
    get songsPlayed() { return songIdx; },
    stopMusic() {
      clearTimeout(loopTimer); loopTimer = 0;
      for (const n of musicNodes) { try { n.stop(); } catch (e) {} }
      musicNodes = [];
      if (musicBus) { try { musicBus.disconnect(); } catch (e) {} musicBus = null; }
    },
    playMusic() {
      if (!S.settings.music || !ensure()) return;
      this.stopMusic();
      musicBus = ctx.createGain(); musicBus.gain.value = 0.45; musicBus.connect(master);
      const song = SONGS[songIdx++ % SONGS.length];
      const beat = 60 / song.bpm;
      let t = ctx.currentTime + 0.08;
      const t0 = t;
      for (const [f, d] of parse(song.mel)) {
        bell(f, t, Math.max(0.5, d * beat * 1.6), 0.13, musicBus);
        t += d * beat;
      }
      const end = t;
      let tb = t0;
      for (const [f, d] of parse(song.bass)) {
        if (tb >= end) break;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "triangle"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, tb); g.gain.exponentialRampToValueAtTime(0.09, tb + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, tb + d * beat * 0.95);
        o.connect(g).connect(musicBus); o.start(tb); o.stop(tb + d * beat);
        musicNodes.push(o);
        tb += d * beat;
      }
      if (song.bells) for (let tt = t0; tt < end - 0.1; tt += beat) jingle(tt, 0.035, musicBus);
      // Dauerschleife: nach kurzer Pause das nächste Lied (abwechselnd)
      loopTimer = setTimeout(() => { loopTimer = 0; if (musicBus) this.playMusic(); }, (end - ctx.currentTime) * 1000 + 1500);
    },
    // Glöckchen beim Anfassen des Weihnachtsmanns
    grab() { if (!S.settings.sound || !ensure()) return; jingle(ctx.currentTime, 0.16); bell(NOTE("A6"), ctx.currentTime, 0.6, 0.06); },
    // kleines Klingeln bei jedem Schritt (gedrosselt)
    _last: 0, _step: 0,
    step() {
      if (!S.settings.sound || !ensure()) return;
      const now = ctx.currentTime;
      if (now - this._last < 0.07) return;
      this._last = now;
      const scale = ["C6", "D6", "E6", "G6", "A6", "C7"];
      bell(NOTE(scale[this._step++ % scale.length]), now, 0.35, 0.05);
      jingle(now, 0.05);
    },
    back() { if (!S.settings.sound || !ensure()) return; bell(NOTE("E5"), ctx.currentTime, 0.25, 0.04); },
    bump() {
      if (!S.settings.sound || !ensure()) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = "square"; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
      g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.15);
    },
    chime() { // Glockenspiel: Jingle Bells
      if (!S.settings.sound || !ensure()) return;
      const t = ctx.currentTime;
      ["E6", "E6", "E6", "E6", "E6", "E6", "E6", "G6", "C6", "D6", "E6"].forEach((n, i) => bell(NOTE(n), t + [0, 1, 2, 4, 5, 6, 8, 9, 10, 11, 12][i] * 0.16, 1.1, 0.1));
    },
    win() {
      if (!S.settings.sound || !ensure()) return;
      const t = ctx.currentTime;
      ["C6", "E6", "G6", "C7", "E7", "G7"].forEach((n, i) => bell(NOTE(n), t + i * 0.09, 1.6, 0.12));
      for (let i = 0; i < 6; i++) jingle(t + i * 0.12, 0.1);
    },
  };
})();

/* ================= Jubel-Burst ================= */
function burst(x, y) {
  const cv = $("fx"), cx = cv.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ["#d62839", "#f4c430", "#ffffff", "#2f8a5a", "#ffe08a"];
  const P = Array.from({ length: 140 }, (_, i) => {
    const a = Math.random() * 6.283, v = 180 + Math.random() * 420;
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 220, r: 3 + Math.random() * 5, c: cols[i % cols.length], flake: i % 3 === 0, rot: Math.random() * 6, vr: (Math.random() - .5) * 10 };
  });
  const t0 = performance.now();
  let last = t0;
  (function fr(t) {
    const dt = Math.min(0.04, (t - last) / 1000); last = t;
    const age = (t - t0) / 1000;
    cx.clearRect(0, 0, innerWidth, innerHeight);
    cx.globalAlpha = Math.max(0, 1 - age / 1.8);
    for (const p of P) {
      p.vy += 520 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
      if (p.flake) {
        cx.strokeStyle = "#fff"; cx.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) { cx.rotate(1.047); cx.beginPath(); cx.moveTo(-p.r * 1.4, 0); cx.lineTo(p.r * 1.4, 0); cx.stroke(); }
      } else { cx.fillStyle = p.c; cx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); }
      cx.restore();
    }
    if (age < 1.8) requestAnimationFrame(fr); else cx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* ================= Menü / Adventskalender ================= */
function renderMenu() {
  const done = solvedCount();
  $("progTxt").textContent = `${done} / ${DOORS}`;
  $("progBar").style.width = (100 * done / DOORS) + "%";
  $("starTxt").textContent = "★ " + totalStars() + (S.bonus ? " · 🌟 " + S.bonus : "") + (S.credit ? " · ⏱ −" + S.credit + " s" : "");
  $("bNewRun").hidden = !Object.keys(S.solved).length && !Object.keys(S.skipped).length; // nur wenn es etwas zu löschen gibt
  const cal = $("cal"); cal.innerHTML = "";
  let cur = 1; while ((S.solved[cur] || S.skipped[cur]) && cur < DOORS) cur++;
  const doors = [...Array(DOORS).keys()].map((i) => i + 1);
  if (S.secret) doors.push(SECRET);
  for (const i of doors) {
    const d = document.createElement("button");
    const sv = S.solved[i], un = isUnlocked(i), sk = !sv && S.skipped[i];
    const max = hooks.maxStars(i);
    d.className = "door" + (sv ? " solved" : "") + (un ? "" : " locked") + (i === cur && !sv ? " cur" : "") + (i === SECRET ? " secret" : "") + (sk ? " skipped" : "") + (isSoot(S, i) ? " soot" : "") + (hooks.doorClass(i) || "");
    d.innerHTML = `${i === SECRET ? "🏀" : i}${sv ? `<span class="st">${"★".repeat(sv.s)}${"☆".repeat(Math.max(0, max - sv.s))}</span>` : sk ? `<span class="st">⏭</span>` : ""}`;
    d.setAttribute("aria-label", `Türchen ${i}${sv ? ", gelöst" : sk ? ", übersprungen" : un ? "" : ", gesperrt"}`);
    d.onclick = () => { if (un) { Audio_.ensure(); play(i); } else shakeEl(d); };
    cal.appendChild(d);
  }
}
function shakeEl(el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); Audio_.bump(); if (navigator.vibrate) try { navigator.vibrate(25); } catch (e) {} }
function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.classList.toggle("on", s.id === id);
  document.querySelector("header").style.display = id === "game" || id === "rank" ? "none" : "";
  engine.calm = id === "game";
  requestAnimationFrame(() => engine.layout());
}

/* ================= Spiel ================= */
export const G = { door: 0, L: null, B: null, board: null, path: [], hist: [], tipUsed: false, elapsed: 0, runStart: 0, running: false, won: false, mode: "normal" };
// Erweiterungen (Sturm, Kamin, Nachtflug …) hängen sich hier ein
export const hooks = {
  maxStars: () => 3, doorClass: () => "", onStart: [], onWin: [], onStep: [], onRender: [], onMenu: [], onSanta: [], starBonus: () => 0, subText: () => "",
  secretGame: null, // Türchen 25: Basketball-Duell statt Rätsel (extras.js)
};

function fmt(ms) { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
function elapsedMs() { return G.elapsed + (G.running ? performance.now() - G.runStart : 0); }
function updateTimer() { $("timer").textContent = fmt(elapsedMs()); }
setInterval(() => { if (G.running) updateTimer(); }, 250);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && G.running) { G.elapsed = elapsedMs(); G.running = false; G.paused = true; }
  else if (!document.hidden && G.paused && !G.won) { G.paused = false; G.running = true; G.runStart = performance.now(); }
  // Musik im Hintergrund anhalten, beim Zurückkommen weiterspielen
  if (document.hidden) { G.musicWasOn = Audio_.musicOn; Audio_.stopMusic(); }
  else if (G.musicWasOn && $("game").classList.contains("on") && !G.won && !engine.hold) { G.musicWasOn = false; Audio_.playMusic(); }
});
function startTimer() { if (!G.running && !G.won) { G.running = true; G.runStart = performance.now(); } }
function msg(t) { $("msg").textContent = t; }

function elementsText(L) {
  const p = [];
  if (L.walls.length) p.push(`${L.walls.length} Zäune`);
  if (L.blocked.length) p.push("Tanne/Fels");
  if (L.tunnels.length) p.push("Tunnel");
  if (L.bridges.length) p.push("Brücke");
  if (L.ice.length) p.push("Glatteis");
  if (L.oneway.length) p.push("Einbahn");
  return p.join(" · ");
}

// Level starten. door: Türchen-Nummer (0 = Testlevel), L: Leveldaten, mode: "normal" | "soot"
export function playLevel(door, L, mode = "normal") {
  if (G.board) G.board.dispose();
  G.door = door; G.L = L; G.mode = mode;
  G.B = makeBoard(L);
  G.path = [L.sol[0]];
  G.hist = []; G.errs = 0; G.tipUsed = false; G.elapsed = 0; G.running = false; G.won = false;
  const look = LOOK_NAMES[Math.floor(Math.random() * LOOK_NAMES.length)];
  G.board = createBoard3D(engine.scene, L, look);
  $("gTitle").textContent = door === SECRET ? "Geheimlevel ★" : door ? `Türchen ${door}${mode === "soot" ? " · Ruß" : ""}` : "Probe";
  const best = S.solved[door];
  const el = elementsText(L);
  $("gSub").innerHTML = `${L.n}×${L.n}${el ? " · " + el : ""}${best ? " · Bestzeit " + fmt(best.t) : ""}${hooks.subText(door, L) || ""}`;
  $("win").classList.remove("on");
  show("game");
  for (const f of hooks.onStart) f(door, L);
  render();
  msg(`Sammle alle 🎁 ein – von 1 bis ${G.B.K}, das Ziel ★ öffnet sich zuletzt!`);
  updateTimer();
  Audio_.playMusic();
}
export function startLevel(i) {
  i = Math.max(1, Math.min(SECRET, i));
  if (i === SECRET && hooks.secretGame) { hooks.secretGame(); return; }
  if (isSoot(S, i)) playLevel(i, DATA.soot[i - 1], "soot");
  else playLevel(i, levelOf(i));
}

const head = () => G.path[G.path.length - 1];
function pushHist() { G.hist.push(G.path.slice()); if (G.hist.length > 2000) G.hist.shift(); }
function render() {
  G.board.setPath(G.path);
  for (const f of hooks.onRender) f(G.path);
  $("bUndo").disabled = G.hist.length === 0;
}
function clearTips() { G.board.showTip([]); }

function setPath(p, sound) {
  G.path = p;
  clearTips();
  if (sound === "step") Audio_.step(); else if (sound === "back") Audio_.back();
  afterChange();
}
function extend(x) { pushHist(); startTimer(); setPath(applyStep(G.B, G.path, x), "step"); for (const f of hooks.onStep) f(G.path); }
function truncateTo(len) {
  const p = cutTo(G.B, G.path, len);
  if (p.length === G.path.length) return;
  pushHist(); setPath(p, "back");
}
function afterChange() {
  render();
  const need = G.B.need, left = need - G.path.length;
  if (isWon(G.B, G.path)) return win();
  if (G.B.num.get(head()) === G.B.K) msg(`Am Ziel – aber ${left} Felder fehlen noch!`);
  else if (left === 1) msg("🎁 Alles eingesammelt – das Ziel ★ ist offen!");
  else { let k = 0; for (const c of G.path) { const v = G.B.num.get(c); if (v > k) k = v; } msg(`Nächste Zahl: ${k + 1} · noch ${left - 1} Felder bis zum Ziel ★`); }
}
let lastBad = -1;
const WHY = {
  wall: "Da ist ein Zaun im Weg!", used: "Dieses Feld ist schon besucht.", end: "Das Ziel ist erreicht – nimm Schritte zurück.",
  early: () => { const k = G.B.need - G.path.length - 1; return `🔒 Das Ziel ★ öffnet sich erst, wenn du alle Geschenke eingesammelt hast – noch ${k} ${k === 1 ? "Feld" : "Felder"}!`; },
  far: "Nur waagerecht oder senkrecht ins Nachbarfeld.", blocked: "Hier steht etwas – das Feld ist gesperrt.",
  ice: "Glatteis! Hier kannst du nicht abbiegen.", oneway: "Die Einbahn zeigt in die andere Richtung!",
  tunnel: "Der Tunnel-Ausgang ist schon besucht.", bridge: "Über die Brücke nur geradeaus – einmal waagerecht, einmal senkrecht.",
};
function reject(why, cell) {
  if (cell === lastBad) return;
  lastBad = cell;
  G.errs++;
  shakeEl($("frame"));
  if (why === "order") { let k = 0; for (const c of G.path) { const v = G.B.num.get(c); if (v > k) k = v; } msg(`Erst die ${k + 1} besuchen!`); }
  else if (WHY[why]) msg(typeof WHY[why] === "function" ? WHY[why]() : WHY[why]);
}
const adjacent = (a, b) => !!dirOf(G.L.n, a, b);

// kürzester Weg aus erlaubten Vorwärtsschritten zum Ziel (höchstens 3 Schritte, ohne Tunnel), sonst null.
// Genommen wird er nur, wenn er so kurz ist wie der direkte Abstand – Umwege bedeuten „zurückziehen“.
function forwardWay(target) {
  let front = [[G.path, []]];
  for (let d = 0; d < 3; d++) {
    const next = [];
    for (const [p, way] of front) {
      const h = p[p.length - 1];
      for (const x of [h - G.L.n, h + G.L.n, h - 1, h + 1]) {
        if (!adjacent(h, x) || canStep(G.B, p, x) !== null || G.B.partner.has(x)) continue;
        const w = way.concat(x);
        if (x === target) return w;
        next.push([applyStep(G.B, p, x), w]);
      }
    }
    front = next;
  }
  return null;
}
/* Zum Zielfeld bewegen – auch bei schnellen Wischern Feld für Feld */
// Beim Ziehen springt man höchstens ein kurzes Stück zurück (Finger rutscht auf ein altes Feld daneben
// → sonst wäre ein großer Teil der Spur weg). Weiter zurück geht's per Doppeltipp oder Rückgängig.
const DRAG_BACK = 3;
function stepToward(target) {
  if (G.won) return;
  const n = G.L.n;
  for (let guard = 0; guard < n * n * 2; guard++) {
    const h = head(), len = G.path.length;
    if (h === target) { lastBad = -1; return; }
    // Finger noch über dem Tunneleingang, durch den wir gerade gekommen sind
    if (len >= 2 && G.B.partner.get(h) === G.path[len - 2] && target === G.path[len - 2]) return;
    if (adjacent(h, target) && canStep(G.B, G.path, target) === null) { extend(target); lastBad = -1; if (G.B.partner.has(target)) drag = null; return; }
    const idx = G.path.lastIndexOf(target);
    // Brücke zum zweiten Mal: erst vorwärts versuchen, nur sonst abschneiden
    if (idx >= 0 && G.B.bridges.has(target) && G.path.indexOf(target) === idx) {
      const way = target !== G.path[len - 2] && forwardWay(target);
      const md = Math.abs(Math.floor(h / n) - Math.floor(target / n)) + Math.abs((h % n) - (target % n));
      if (way && way.length === md) { for (const x of way) extend(x); lastBad = -1; return; }
    }
    if (idx >= 0) {
      if (len - 1 - idx <= DRAG_BACK) { truncateTo(idx + 1); lastBad = -1; }
      return;
    }
    const hr = Math.floor(h / n), hc = h % n, tr = Math.floor(target / n), tc = target % n;
    const dr = tr - hr, dc = tc - hc;
    const opts = [];
    const vert = dr ? h + Math.sign(dr) * n : -1, hor = dc ? h + Math.sign(dc) : -1;
    if (Math.abs(dr) >= Math.abs(dc)) { if (vert >= 0) opts.push(vert); if (hor >= 0) opts.push(hor); }
    else { if (hor >= 0) opts.push(hor); if (vert >= 0) opts.push(vert); }
    let moved = false, why = null;
    for (const x of opts) {
      if (len > 1 && x === G.path[len - 2] && G.B.partner.get(h) !== x) { truncateTo(len - 1); moved = true; break; }
      const r = canStep(G.B, G.path, x);
      if (!r) {
        extend(x); moved = true;
        if (G.B.partner.has(x)) { drag = null; return; } // Tunnelsprung beendet den Wisch
        break;
      }
      why = why || r;
    }
    if (!moved) { reject(why || "far", target); return; }
    if (G.won) return;
  }
}

/* ================= Zeiger-Eingabe auf dem 3D-Brett ================= */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function rayAt(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, engine.camera);
  return ray;
}
function cellAtXY(x, y, strict) { return G.board ? G.board.cellAtRay(rayAt(x, y), strict) : -1; }
window.__cellAt = (x, y) => cellAtXY(x, y, false);
const isIn = (obj, root) => { for (let o = obj; o; o = o.parent) if (o === root) return true; return false; };
// Antippen von Dingen in der Welt (und Hindernissen auf dem Brett)
export const worldTaps = []; // [root, fn] – Erweiterungen
function tapWorld(x, y) {
  const r = rayAt(x, y);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }; // auch ausgeblendete Eltern zählen
  const hit = r.intersectObjects(engine.scene.children, true).find((h) => h.object.type === "Mesh" && shown(h.object));
  if (!hit) return false;
  const o = hit.object, W = engine.world, clock = engine.clock;
  for (const [root, fn] of worldTaps) if (isIn(o, root)) { fn(); return true; }
  if (G.board) for (const [root, text] of G.board.tapInfo) if (isIn(o, root)) { toast(text); return true; }
  if (G.board && isIn(o, G.board.santa.root)) { tapSanta(); return true; }
  if (isIn(o, W.kamin.g)) { W.kamin.bounce = clock; W.kamin.sm.burst = 1.2; return true; }
  if (isIn(o, W.rud.root)) { W.rud.taps++; if (W.rud.taps >= 3) { W.rud.taps = 0; W.rud.flare = clock; } return true; }
  if (isIn(o, W.sno.root)) { W.sno.lift = clock; return true; }
  for (const gf of W.gifts) if (isIn(o, gf.root)) { gf.pop = clock; return true; }
  for (const [root, fn] of W.tapables) if (isIn(o, root)) { fn(); return true; }
  return false;
}
const cv = $("gl");
let drag = null;
const armed = { cell: -1, at: 0 }; // altes Feld, das auf den zweiten Tipp wartet
cv.addEventListener("pointerdown", (ev) => {
  ev.preventDefault();
  Audio_.ensure();
  const inGame = $("game").classList.contains("on") && G.board && !G.won;
  // die Figur ragt über das Feld dahinter: wer sie trifft, meint das Kopf-Feld
  const onSanta = inGame && rayAt(ev.clientX, ev.clientY).intersectObject(G.board.santa.root, true).some((h) => h.object.type === "Mesh" && h.object.visible);
  const c = inGame ? (onSanta ? head() : cellAtXY(ev.clientX, ev.clientY, false)) : -1;
  if (c < 0) { tapWorld(ev.clientX, ev.clientY); return; }
  try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
  drag = { id: ev.pointerId };
  lastBad = -1;
  if (c === head()) { Audio_.grab(); drag.santa = true; return; }
  if (adjacent(head(), c) && canStep(G.B, G.path, c) === null) { Audio_.grab(); stepToward(c); return; }
  const idx = G.path.lastIndexOf(c);
  if (idx >= 0) {
    // ein Schritt zurück sofort, weiter zurück erst beim zweiten Tippen aufs selbe Feld
    const now = performance.now();
    if (idx === G.path.length - 2 || (armed.cell === c && now - armed.at < 1500)) {
      armed.cell = -1; Audio_.grab(); truncateTo(idx + 1); return;
    }
    armed.cell = c; armed.at = now; drag = null;
    G.board.showTip([c]);
    msg("Nochmal tippen, um bis hierher zurückzugehen.");
    return;
  }
  if (adjacent(head(), c)) { stepToward(c); return; }
  drag = null;
  if (!tapWorld(ev.clientX, ev.clientY)) reject("far", c);
});
cv.addEventListener("pointermove", (ev) => {
  if (!drag || drag.id !== ev.pointerId) {
    if (ev.pointerType === "mouse") engine.par.pointer(ev.clientX / innerWidth * 2 - 1, ev.clientY / innerHeight * 2 - 1);
    return;
  }
  ev.preventDefault();
  const c = cellAtXY(ev.clientX, ev.clientY, true);
  if (c >= 0 && c !== head()) { drag.santa = false; stepToward(c); }
});
// Antippen des Weihnachtsmanns (Kopf-Feld ohne Ziehen): er hüpft
function tapSanta() { G.board.santa.jump = engine.clock; for (const f of hooks.onSanta) f(); }
const endDrag = (ev) => {
  if (!drag || drag.id !== ev.pointerId) return;
  const t = drag.santa && ev.type === "pointerup" && G.board && !G.won;
  drag = null;
  if (t) tapSanta();
};
cv.addEventListener("pointerup", endDrag);
cv.addEventListener("pointercancel", endDrag);
cv.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
cv.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });

/* Buttons */
$("bUndo").onclick = () => {
  if (G.won || !G.hist.length) return;
  G.errs++;
  setPath(G.hist.pop(), "back");
};
$("bRestart").onclick = () => {
  if (G.won) return;
  if (G.path.length > 1) { pushHist(); G.errs++; }
  setPath([G.L.sol[0]]);
  msg(`Neustart! Zieh von 1 bis ${G.B.K}.`);
};
$("bTip").onclick = () => {
  if (G.won) return;
  const sol = G.L.sol;
  let k = 0;
  while (k < G.path.length && G.path[k] === sol[k]) k++;
  const wrong = k < G.path.length;
  if (wrong) truncateTo(Math.max(1, k));
  G.tipUsed = true; G.errs++;
  const from = G.path.length;
  G.board.showTip(sol.slice(from, from + 3));
  msg(wrong ? "Hier ging's falsch – ein Stück zurückgenommen. Die nächsten Schritte leuchten golden." : "Tipp: Die nächsten Schritte leuchten golden.");
  startTimer();
};
function nextDoor() { return G.door && G.door < DOORS ? G.door + 1 : 0; }
$("bNextLvl").onclick = () => { const nx = nextDoor(); if (nx && isUnlocked(nx)) play(nx); else shakeEl($("bNextLvl")); };
export function toMenu() { $("win").classList.remove("on"); Audio_.stopMusic(); G.running = false; if (G.board) { G.board.dispose(); G.board = null; } for (const f of hooks.onMenu) f(); show("menu"); renderMenu(); }
$("bBack").onclick = toMenu;
$("wMenu").onclick = toMenu;
$("wNext").onclick = () => { const nx = nextDoor(); if (nx) play(nx); else toMenu(); };

export function computeStars(t) {
  const par = G.L.n * G.L.n * 1300;
  return Math.max(1, 3 - (G.tipUsed ? 1 : 0) - (t > par ? 1 : 0));
}
function win() {
  G.won = true;
  const t = elapsedMs(); G.elapsed = t; G.running = false; updateTimer();
  const base = computeStars(t), bonus = hooks.starBonus(G.door, G);
  const stars = base + bonus;
  const door = G.door;
  const prev = S.solved[door];
  let newBest = false;
  if (door) {
    const rec = { t: prev ? Math.min(prev.t, t) : t, s: prev ? Math.max(prev.s, stars) : stars };
    newBest = !prev || t < prev.t;
    S.solved[door] = rec; store.save();
    queueResult(door);
  }
  msg("Frohe Weihnachten! 🎄");
  Audio_.stopMusic();
  Audio_.win();
  G.board.santa.jump = engine.clock;
  burst(innerWidth / 2, innerHeight * 0.45);
  dispatchEvent(new Event("wp-level-done")); // Update-Prüfung (update.js)
  const extra = hooks.onWin.map((f) => f(door, { t, stars, base, bonus, tip: G.tipUsed })).filter(Boolean);
  const lvl = G.L;
  setTimeout(() => {
    if (G.L !== lvl || !G.won || !$("game").classList.contains("on")) return; // inzwischen anderes Level/Menü
    const max = hooks.maxStars(door) - (G.calm && isStorm(door) ? 1 : 0);
    $("wStars").innerHTML = "★".repeat(stars) + `<span class="e">${"★".repeat(Math.max(0, max - stars))}</span>`;
    $("wTxt").innerHTML = `${door === SECRET ? "Das Geheimlevel" : door ? "Türchen " + door : "Probe"} in <b>${fmt(t)}</b> gelöst${newBest && prev ? " – neue Bestzeit!" : "!"}${G.tipUsed ? "<br><small>(mit Tipp)</small>" : ""}${bonus ? "<br><small>❄ Sturm-Bonus!</small>" : ""}${G.calm && isStorm(door) ? "<br><small>🚂 Sturm vertrieben</small>" : ""}${extra.map((x) => "<br><small>" + x + "</small>").join("")}`;
    $("wNext").style.display = nextDoor() ? "" : "none";
    $("win").classList.add("on");
    if (door) showLevelRank(door);
  }, 900);
}

/* ================= Rangliste & Teilen ================= */
const Net = {
  on: !!(LB && LB.url && LB.key),
  async rpc(fn, args) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 10000);
    const headers = { apikey: LB.key, "Content-Type": "application/json" };
    if (LB.key.startsWith("eyJ")) headers.Authorization = "Bearer " + LB.key; // alter anon-JWT
    try {
      const r = await fetch(LB.url.replace(/\/+$/, "") + "/rest/v1/rpc/" + fn, { method: "POST", headers, body: JSON.stringify(args || {}), signal: ctl.signal });
      const txt = await r.text();
      let body = null;
      try { body = txt ? JSON.parse(txt) : null; } catch (e) {}
      if (!r.ok) { const err = new Error((body && body.message) || "http_" + r.status); err.status = r.status; throw err; }
      return body;
    } catch (e) {
      if (e.name === "AbortError" || e instanceof TypeError) { const err = new Error("offline"); err.offline = true; throw err; }
      throw e;
    } finally { clearTimeout(timer); }
  },
};
const ERR = {
  name_taken: "Dieser Name ist schon vergeben.",
  bad_code: "Spitzname oder Code stimmt nicht.",
  name_length: "Der Name braucht 2 bis 20 Zeichen.",
  name_chars: "Bitte nur Buchstaben, Zahlen, Leerzeichen und . _ -",
  unauthorized: "Deine Anmeldung ist nicht mehr gültig – bitte neu eintragen.",
  offline: "Keine Verbindung – deine Ergebnisse werden später nachgereicht.",
};
const errText = (e) => ERR[e && e.message] || "Da ging etwas schief – bitte später noch einmal.";

let flushing = null;
function queueResult(id) {
  if (!Net.on) return;
  if (S.credit) S.pending.b = { b: Math.min(600, S.credit | 0) }; // Zeitgutschrift reist mit jedem Ergebnis mit
  if (S.solved[id]) S.pending[id] = Object.assign({}, S.solved[id]);
  store.save();
}
function flush(check) {
  if (!Net.on || !S.player) return Promise.resolve(false);
  if (flushing) return flushing;
  const keys = Object.keys(S.pending);
  if (!keys.length && !check) return Promise.resolve(true); // check: Anmeldung auch ohne neue Ergebnisse prüfen
  const snap = keys.map((k) => S.pending[k]);
  const scores = keys.map((k, i) => (k === "b" ? { l: 0, b: snap[i].b } : { l: +k, t: Math.max(1, Math.round(snap[i].t)), s: snap[i].s }));
  flushing = Net.rpc("wp_submit", { p_id: S.player.id, p_secret: S.player.secret, p_scores: scores })
    .then(() => { keys.forEach((k, i) => { if (S.pending[k] === snap[i]) delete S.pending[k]; }); store.save(); return true; })
    .catch((e) => { if (e.message === "unauthorized") { S.player = null; store.save(); } return false; })
    .finally(() => { flushing = null; });
  return flushing;
}
addEventListener("online", () => flush());

function li(cls, cells) {
  const el = document.createElement("li");
  if (cls) el.className = cls;
  for (const [c, t, html] of cells) { const sp = document.createElement("span"); sp.className = c; if (html) sp.innerHTML = html; else sp.textContent = t; el.appendChild(sp); }
  return el;
}
// Gesamtzeit: m:ss, ab einer Stunde h:mm:ss
function fmtTotal(ms) {
  const s = Math.floor((ms || 0) / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
// Zeile der Gesamtrangliste. 🦌 = Türchen per Nachtflug, ✨ = Geheimlevel – bewusst ohne Erklärung.
function rankRow(r, cls) {
  const el = li([cls, r.npc ? "npc" : ""].filter(Boolean).join(" "), [["rk", r.rank]]);
  const nm = document.createElement("span"); nm.className = "nm";
  const n = document.createElement("span"); n.className = "n"; n.textContent = (r.npc ? "🎅 " : "") + r.name; nm.appendChild(n);
  const marks = (r.fly ? "🦌" : "") + (r.secret ? "✨" : "");
  if (marks) { const m = document.createElement("span"); m.className = "mk"; m.textContent = marks; nm.appendChild(m); }
  const sc = document.createElement("span"); sc.className = "sc";
  sc.innerHTML = `<b>★ ${r.stars | 0}</b> · ${r.solved | 0} Türchen<small>⏱ ${fmtTotal(r.ms)}</small>`;
  el.append(nm, sc);
  return el;
}
let rankReq = 0;
async function loadRanking() {
  const req = ++rankReq; // nur die neueste Anfrage füllt die Liste
  const list = $("rList"); list.innerHTML = ""; $("rMsg").textContent = "Rangliste wird geladen …";
  try {
    const d = await Net.rpc("wp_leaderboard", { p_limit: 50, p_id: S.player ? S.player.id : null });
    if (req !== rankReq) return;
    $("rSub").textContent = `${d.players} Spieler · Sterne, Türchen, Zeit`;
    if (!d.top.length) { $("rMsg").textContent = "Noch niemand eingetragen – sei die oder der Erste!"; return; }
    for (const r of d.top) list.appendChild(rankRow(r, r.me ? "me" : ""));
    if (d.me && !d.top.some((r) => r.me)) {
      list.appendChild(li("gap", [["", "⋯"]]));
      list.appendChild(rankRow(d.me, "me"));
    }
    $("rMsg").textContent = "";
  } catch (e) { if (req === rankReq) $("rMsg").textContent = errText(e); }
}
let joinMode = "join";
// Pflicht-Anmeldung: ohne Spitznamen führt ein Türchen erst zur Anmeldung, danach startet genau dieses Türchen
let gateDoor = 0;
function play(i) {
  if (Net.on && !S.player) { gateDoor = i; openRanking(); return; }
  startLevel(i);
}
function renderRankHead() {
  const joined = !!S.player;
  $("rMe").hidden = !joined || joinMode === "rename";
  $("rJoin").hidden = (joined && joinMode !== "rename") || joinMode === "restore";
  $("rRestore").hidden = joinMode !== "restore";
  $("rHave").hidden = joined;
  $("rGo").hidden = !joined || !gateDoor;
  if (gateDoor) $("rGo").textContent = `Los geht's: Türchen ${gateDoor}`;
  $("rCode").textContent = joined && S.player.code ? S.player.code : "wird geladen …";
  $("rCodeBox").classList.toggle("fresh", !!codeFresh);
  $("rCancel").hidden = joinMode !== "rename";
  $("rSwitchBox").hidden = true;
  $("rSwitch2").hidden = joined || !Object.keys(savedAccounts()).length;
  $("rSubmit").textContent = joinMode === "rename" ? "Speichern" : "Mitmachen";
  $("rJoinTxt").textContent = joinMode === "rename" ? "Neuer Spitzname:" : gateDoor ? "Bevor es losgeht: Melde dich mit einem Spitznamen an – dann siehst du nach jedem Türchen, wie schnell die anderen waren." : "Trag dich mit einem Spitznamen ein und miss dich mit deinen Freunden!";
  if (joined) $("rMyName").textContent = S.player.name;
  $("rErr").textContent = "";
  $("rLeave").textContent = "Austreten"; leaveArmed = 0;
}
async function openRanking() {
  Audio_.stopMusic(); G.running = false;
  joinMode = "join"; renderRankHead(); show("rank");
  const had = !!S.player;
  await flush(true);
  if (had && !S.player) { renderRankHead(); $("rErr").textContent = ERR.unauthorized; } // Anmeldung ungültig (z. B. Rangliste zurückgesetzt)
  ensureCode();
  loadRanking();
}
// Wiederherstellungs-Code: einmal vom Server holen und auf dem Gerät merken
let codeFresh = false;
async function ensureCode() {
  if (!Net.on || !S.player || S.player.code) return;
  try {
    const r = await Net.rpc("wp_code", { p_id: S.player.id, p_secret: S.player.secret });
    if (S.player && r && r.code) { S.player.code = r.code; store.save(); codeFresh = true; }
  } catch (e) { /* später erneut */ }
  if ($("rank").classList.contains("on")) renderRankHead();
}
$("rCopy").onclick = async () => {
  if (!S.player || !S.player.code) return;
  const txt = `Weihnachtspfad – Spitzname: ${S.player.name} · Code: ${S.player.code}`;
  try { await navigator.clipboard.writeText(txt); toast("Code kopiert – leg ihn gut ab!"); }
  catch (e) { toast(txt, 6000); }
};
$("rGo").onclick = () => { const d = gateDoor; gateDoor = 0; codeFresh = false; renderRankHead(); startLevel(d); };
$("rHave").onclick = () => { joinMode = "restore"; renderRankHead(); $("rRName").value = $("rName").value.trim(); $("rRErr").textContent = ""; ($("rRName").value ? $("rRCode") : $("rRName")).focus(); };
$("rRCancel").onclick = () => { joinMode = "join"; renderRankHead(); };
// Ergebnisse vom Server mit dem Gerät zusammenführen (beste Zeit, meiste Sterne)
export function mergeScores(scores, bonus) {
  if (bonus > (S.credit | 0)) S.credit = bonus;
  for (const r of scores || []) {
    const d = r.l | 0; if (d < 1 || d > SECRET) continue;
    const cur = S.solved[d];
    S.solved[d] = cur ? { t: Math.min(cur.t, r.t), s: Math.max(cur.s, r.s) } : { t: r.t, s: r.s };
    if (d === SECRET) S.solved[d].hoop = true; // vom Server kommen nur Duell-Werte
    if (r.s >= 4 && d <= DOORS) S.storm[d] = true; // 4 Sterne gibt's nur im Sturm
    if (S.skipped) delete S.skipped[d];
  }
  if (S.solved[SECRET]) S.secret = true;
}
$("rRForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("rRErr").textContent = ""; $("rRSubmit").disabled = true;
  try {
    const r = await Net.rpc("wp_restore", { p_name: $("rRName").value.trim(), p_code: $("rRCode").value });
    const code = $("rRCode").value.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");
    S.player = { id: r.id, secret: r.secret, name: r.name, code };
    mergeScores(r.scores, r.bonus | 0);
    for (const k in S.solved) S.pending[k] = Object.assign({}, S.solved[k]); // Fortschritt dieses Geräts nachreichen
    if (S.credit) S.pending.b = { b: Math.min(600, S.credit) };
    store.save();
    toast(`Willkommen zurück, ${r.name}!`);
    $("rRCode").value = "";
    joinMode = "join"; renderRankHead(); flush().then(loadRanking);
  } catch (e) { $("rRErr").textContent = errText(e); }
  finally { $("rRSubmit").disabled = false; }
});
let leaveArmed = 0;
$("rForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const name = $("rName").value.trim();
  $("rErr").textContent = ""; $("rSubmit").disabled = true;
  try {
    if (joinMode === "rename" && S.player) {
      const r = await Net.rpc("wp_rename", { p_id: S.player.id, p_secret: S.player.secret, p_name: name });
      S.player.name = r.name; store.save(); toast("Name geändert");
    } else {
      const r = await Net.rpc("wp_register", { p_name: name });
      S.player = { id: r.id, secret: r.secret, name: r.name };
      for (const k in S.solved) S.pending[k] = Object.assign({}, S.solved[k]); // bisherigen Fortschritt übernehmen
      if (S.credit) S.pending.b = { b: Math.min(600, S.credit) };
      store.save(); toast(`Willkommen, ${r.name}!`);
      await flush();
      await ensureCode(); // Code zeigen, bevor es losgeht (Knopf „Los geht's“)
    }
    joinMode = "join"; $("rName").value = ""; renderRankHead(); loadRanking();
  } catch (e) {
    if (e.message === "unauthorized") { S.player = null; store.save(); joinMode = "join"; renderRankHead(); }
    $("rErr").textContent = (e.offline && joinMode === "join" ? "Keine Verbindung – gespielt wird nur mit Spitznamen. Bitte versuch es gleich noch einmal." : errText(e)) + (e.message === "name_taken" && joinMode === "join" ? " Ist es deiner? Dann tippe auf „Ich habe schon ein Konto“." : "");
  } finally { $("rSubmit").disabled = false; }
});
$("rRename").onclick = () => { joinMode = "rename"; renderRankHead(); $("rName").value = S.player.name; $("rName").focus(); };
$("rCancel").onclick = () => { joinMode = "join"; renderRankHead(); };
// Konto wechseln: alle Konten dieses Geräts bleiben lokal gespeichert; ein neues Konto startet von vorne
const ACC_KEY = "weihnachtspfad_accounts";
function savedAccounts() { try { const a = JSON.parse(localStorage.getItem(ACC_KEY)); return a && typeof a === "object" ? a : {}; } catch (e) { return {}; } }
function switchAccount(next) {
  const all = savedAccounts();
  if (S.player) all[S.player.id] = JSON.parse(JSON.stringify(S));
  const data = next || { solved: {}, player: null, pending: {}, seed: 0, secret: false };
  data.settings = S.settings;
  if (next && next.player) delete all[next.player.id];
  try {
    localStorage.setItem(ACC_KEY, JSON.stringify(all));
    localStorage.setItem("weihnachtspfad_v2", JSON.stringify(data));
    sessionStorage.setItem("wp_open_rank", "1");
  } catch (e) { toast("Speichern nicht möglich – Konto wechseln geht hier nicht"); return; }
  store.save = () => {}; // bis zum Neuladen nichts mehr überschreiben
  location.reload();
}
$("rSwitch").onclick = () => {
  $("rCurName").textContent = S.player ? S.player.name : "";
  const list = $("rAccList"); list.innerHTML = "";
  for (const a of Object.values(savedAccounts())) {
    if (!a || !a.player) continue;
    const b = document.createElement("button"); b.type = "button"; b.className = "btn acc";
    b.textContent = `Zu „${a.player.name}“ wechseln · ★ ${starBank(a)}`;
    b.onclick = () => {
      // ohne Anmeldung gehört der Fortschritt zu keinem Konto und wäre nach dem Wechsel weg
      const n = S.player ? 0 : solvedCount();
      if (n && !confirm(`Dein jetziger Fortschritt (${n} Türchen) gehört zu keinem Konto und geht beim Wechseln verloren. Trotzdem wechseln?\n\nZum Behalten erst mit einem Spitznamen anmelden.`)) return;
      switchAccount(a);
    };
    list.appendChild(b);
  }
  $("rWarn").hidden = !S.player; $("rNewAcc").hidden = !S.player;
  $("rSwitchBox").hidden = false;
};
$("rSwitch2").onclick = () => $("rSwitch").onclick();
$("rNewAcc").onclick = () => switchAccount(null);
$("rSwitchCancel").onclick = () => { $("rSwitchBox").hidden = true; };
$("rLeave").onclick = async () => {
  if (!leaveArmed) { leaveArmed = 1; $("rLeave").textContent = "Wirklich austreten? Nochmal tippen"; setTimeout(() => { if (leaveArmed) { leaveArmed = 0; $("rLeave").textContent = "Austreten"; } }, 4000); return; }
  leaveArmed = 0;
  try {
    await Net.rpc("wp_delete", { p_id: S.player.id, p_secret: S.player.secret });
    S.player = null; S.pending = {}; store.save(); toast("Du wurdest aus der Rangliste entfernt");
    renderRankHead(); loadRanking();
  } catch (e) { $("rMsg").textContent = errText(e); }
};
// Neu starten: Spitzname und Konto bleiben, alles andere fängt bei Türchen 1 an (auch die Ranglisten-Ergebnisse)
async function restartAll() {
  const lb = Net.on && S.player;
  if (!confirm(`Wirklich ganz von vorne beginnen?\n\nAlle Türchen, Sterne und Bestzeiten${lb ? " – auch in der Rangliste –" : ""} werden gelöscht. ${S.player ? `Dein Spitzname „${S.player.name}“ bleibt.` : ""}`)) return;
  if (lb) {
    try { await Net.rpc("wp_reset", { p_id: S.player.id, p_secret: S.player.secret }); }
    catch (e) { toast(e.offline ? "Neu starten geht nur mit Verbindung – die Rangliste muss mitmachen." : errText(e)); return; }
  }
  const data = { solved: {}, settings: S.settings, player: S.player, pending: {}, seed: 0, secret: false };
  try { localStorage.setItem("weihnachtspfad_v2", JSON.stringify(data)); } catch (e) { toast("Speichern nicht möglich"); return; }
  store.save = () => {}; // bis zum Neuladen nichts mehr überschreiben
  sessionStorage.setItem("wp_restarted", "1");
  location.reload();
}
$("bNewRun").onclick = restartAll;
$("rRestart").onclick = restartAll;
if (sessionStorage.getItem("wp_restarted")) { sessionStorage.removeItem("wp_restarted"); setTimeout(() => toast("🎄 Frische Runde – viel Spaß ab Türchen 1!", 3200), 600); }
$("rBack").onclick = () => { gateDoor = 0; codeFresh = false; toMenu(); };
$("rReload").onclick = () => { flush().then(loadRanking); };
$("bRank").onclick = () => { Audio_.ensure(); openRanking(); };
$("bRank").hidden = !Net.on;
if (!Net.on) $("bRank").style.display = "none";

async function showLevelRank(id) {
  const box = $("wRank");
  box.innerHTML = "";
  if (!Net.on) return;
  if (!S.player) {
    const b = document.createElement("button"); b.className = "lnk"; b.textContent = "🏆 In die Rangliste eintragen";
    b.onclick = () => { $("win").classList.remove("on"); openRanking(); };
    box.appendChild(b); return;
  }
  box.textContent = "Rangliste wird geladen …";
  await flush();
  try {
    const d = await Net.rpc("wp_level_top", { p_level: id, p_id: S.player.id });
    if (G.door !== id) return;
    box.textContent = d.me ? `Platz ${d.me.rank} von ${d.players} in Türchen ${id}` : `${d.players} Spieler haben Türchen ${id} gelöst`;
    const ol = document.createElement("ol");
    for (const r of d.top.slice(0, 5)) {
      const el = document.createElement("li"); if (r.me) el.className = "me";
      const a = document.createElement("span"); a.textContent = `${r.rank}. ${r.name}`;
      const b = document.createElement("span"); b.textContent = fmt(r.ms);
      el.append(a, b); ol.appendChild(el);
    }
    box.appendChild(ol);
  } catch (e) { box.textContent = e.offline ? "Offline – dein Ergebnis wird später übertragen." : errText(e); }
}

$("bShare").onclick = async () => {
  const url = /^https?:/.test(location.protocol) ? location.href.split("#")[0] : "";
  const n = Object.keys(S.solved).length;
  const text = n ? `Ich spiele den Weihnachtspfad-Adventskalender: ${n} Türchen gelöst, ★ ${totalStars()}. Schaffst du mehr? 🎅` : "Spiel mit mir Weihnachtspfad – 24 Türchen voller Pfad-Rätsel! 🎅";
  if (navigator.share) {
    try { await navigator.share(url ? { title: "Weihnachtspfad", text, url } : { title: "Weihnachtspfad", text }); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(url ? `${text} ${url}` : text); toast("Einladung kopiert – jetzt einfügen und senden!"); }
  catch (e) { toast(url ? "Link: " + url : "Teilen wird hier nicht unterstützt"); }
};


/* Einstellungen */
function applySettings() {
  $("bSound").classList.toggle("off", !S.settings.sound);
  $("bMusic").classList.toggle("off", !S.settings.music);
  $("bTilt").classList.toggle("off", engine.par.src !== "tilt");
}
$("bSound").onclick = () => { S.settings.sound = !S.settings.sound; store.save(); applySettings(); if (S.settings.sound) Audio_.grab(); };
$("bMusic").onclick = () => { S.settings.music = !S.settings.music; store.save(); applySettings(); if (!S.settings.music) Audio_.stopMusic(); else if ($("game").classList.contains("on") && !G.won) Audio_.playMusic(); };
$("bTilt").onclick = async () => {
  if (engine.par.src === "tilt") { engine.par.disableTilt(); applySettings(); return; }
  const ok = await engine.par.enableTilt();
  toast(ok ? "📱 Neig dein Handy!" : "Neigung geht hier nicht");
  setTimeout(applySettings, 600);
};

/* ================= Schneesturm-Wetter ================= */
// je Spieler fest: aus dem gespeicherten Seed, beim ersten Anzeigen/Öffnen gespeichert
const storm = createStorm(engine.scene, engine);
const plan = stormPlan(S.seed);
S.storm = S.storm && typeof S.storm === "object" ? S.storm : {};
export function isStorm(door) {
  if (!door) return false;
  if (S.storm[door] === undefined) { S.storm[door] = plan[door]; store.save(); }
  return !!S.storm[door];
}
hooks.maxStars = (door) => (isStorm(door) ? 4 : 3);
// Sturm vertrieben (Geheimnis: Eisenbahn 3× antippen) → kein Bonus-Stern
hooks.starBonus = (door) => (isStorm(door) && !G.calm ? 1 : 0);
hooks.doorClass = (door) => (isStorm(door) ? " storm" : "");
hooks.subText = (door) => (isStorm(door) ? ' <span class="badge">❄ Sturm</span>' : "");
hooks.onStart.push((door, L) => {
  G.calm = false; trainTaps = 0; calmToken++;
  storm.set(isStorm(door), G.board); storm.setPath(G.path, L.n);
  if (isStorm(door)) setTimeout(() => toast("❄️ Schneesturm! Du siehst nur, was direkt um dich ist – dafür gibt's einen Bonus-Stern."), 400);
});
hooks.onRender.push((path) => { if (storm.on) storm.setPath(path, G.L.n); });
hooks.onMenu.push(() => { calmToken++; storm.set(false, null); });
// Geheimnis: im Sturm-Level die Eisenbahn 3× antippen → der Zug pustet den Sturm für 15 s weg.
// Danach kommt er zurück; der Bonus-Stern ist mit dem ersten Zug-Einsatz für dieses Level weg.
export const CALM_MS = 15000;
let trainTaps = 0, trainAt = -9, calmToken = 0;
const stormBack = () => !storm.on && G.calm && !G.won && $("game").classList.contains("on");
function tapTrain() {
  const now = engine.clock;
  engine.world.train.toot = now;
  if (!storm.on || G.won || !$("game").classList.contains("on")) { toast("🚂 Tschu-tschuuu!"); return; }
  trainTaps = now - trainAt < 2 ? trainTaps + 1 : 1; trainAt = now;
  if (trainTaps < 3) { toast("🚂 Tschu-tschuuu!"); return; }
  trainTaps = 0; G.calm = true;
  storm.set(false);
  Audio_.chime();
  toast("🚂💨 Tschu-tschuuu! Der Zug hat den Schneesturm vertrieben – für 15 Sekunden.", 3200);
  const tok = ++calmToken, lvl = G.L;
  const alive = () => tok === calmToken && G.L === lvl && stormBack();
  setTimeout(() => { if (alive()) toast("❄️ Der Schneesturm zieht wieder auf …", 2400); }, CALM_MS - 3000);
  setTimeout(() => {
    if (!alive()) return;
    storm.set(true, G.board); storm.setPath(G.path, G.L.n);
    toast("❄️ Der Schneesturm ist zurück!", 2600);
  }, CALM_MS);
}
for (const part of engine.world.train.parts) worldTaps.push([part, tapTrain]);

/* Test-Zugang (Playwright) */
window.__game = {
  start: (i) => startLevel(i),
  startCustom: (L) => playLevel(0, L),
  state: () => ({ path: G.path.slice(), won: G.won, door: G.door }),
  save: () => S,
  gifts: () => ({ left: G.board.giftsLeft(), total: G.board.giftCount, open: G.board.goalOpen(), lock: G.board.lockShown() }),
  level: () => G.L,
  storm: () => storm.k,
  calm: () => !!G.calm,
  mode: () => G.mode,
  tipUsed: () => G.tipUsed,
  stuck: () => { G.elapsed = G.L.n * G.L.n * 1300; }, // als wäre die Richtzeit vorbei
  pending: () => Object.keys(S.pending).length,
  music: () => ({ on: Audio_.musicOn, songs: Audio_.songsPlayed }),
  maxStars: () => hooks.maxStars(G.door),
  cellCenter(c) {
    const v = G.board.cellWorld(c).clone().project(engine.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  },
};

export { S, store, Audio_, toast, msg, show, renderMenu, isUnlocked, fmt, DATA, DOORS, SECRET, shakeEl, queueResult, elapsedMs };
applySettings();
renderMenu();
try { if (sessionStorage.getItem("wp_open_rank")) { sessionStorage.removeItem("wp_open_rank"); if (Net.on) openRanking(); } } catch (e) {}
flush();
