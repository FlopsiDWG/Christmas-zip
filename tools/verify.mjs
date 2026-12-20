// Abnahme v2: prüft levels.json unabhängig vom Spiel-Regelmodul (eigene Regelauslegung nach Spec).
//   node tools/verify.mjs [levels.json]
// - gespeicherte Lösung gültig (Nachbarschritte ohne Zaun, Tunnel springt, Brücke 2× gerade
//   je Achse, Eis gerade, Einbahn in Pfeilrichtung, Zahlen 1..K in Reihenfolge)
// - genau eine Lösung (Tiefensuche bis 2)
// - keine Elemente auf Start/Ziel, keine Zahlen auf Brücke/Tunnel/gesperrt
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const NODE_LIMIT = 50_000_000;
const MOVES = { R: [0, 1], L: [0, -1], D: [1, 0], U: [-1, 0] };

function setup(L) {
  const n = L.n, NN = n * n;
  const kind = new Array(NN).fill("");
  for (const c of L.blocked) kind[c] = "x";
  for (const c of L.bridges) kind[c] = "b";
  for (const c of L.ice) kind[c] = "i";
  const arrow = {};
  for (const [c, d] of L.oneway) { kind[c] = "o"; arrow[c] = d; }
  const jump = {};
  for (const [a, b] of L.tunnels) { kind[a] = kind[b] = "t"; jump[a] = b; jump[b] = a; }
  const fence = new Set(L.walls.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
  const number = {};
  L.h.forEach((i, k) => (number[L.sol[i]] = k + 1));
  const K = L.h.length;
  // erlaubte Bewegung aus Feld c in Richtung d → Zielfeld oder -1
  const go = (c, d) => {
    const r = Math.floor(c / n) + MOVES[d][0], k = (c % n) + MOVES[d][1];
    if (r < 0 || k < 0 || r >= n || k >= n) return -1;
    const t = r * n + k;
    if (kind[t] === "x" || fence.has(`${Math.min(c, t)}-${Math.max(c, t)}`)) return -1;
    return t;
  };
  const want = (c) => (kind[c] === "x" ? 0 : kind[c] === "b" ? 2 : 1);
  let total = 0;
  for (let c = 0; c < NN; c++) total += want(c);
  // Nachbarlisten (Gitter ohne Zaun) und Erreichbarkeits-Listen (+ Tunnel)
  const adj = [], link = [];
  for (let c = 0; c < NN; c++) {
    const a = "RLDU".split("").map((d) => go(c, d)).filter((t) => t >= 0);
    adj.push(a);
    link.push(jump[c] !== undefined ? a.concat(jump[c]) : a);
  }
  return { n, NN, kind, arrow, jump, number, K, go, want, total, adj, link };
}

const axisOf = (d) => (d === "L" || d === "R" ? "h" : "v");

// Zustand und Schritt-Logik, eigenständig
function step(S, st, d) {
  const { kind, arrow, jump, number, K } = S;
  const c = st.at;
  if (number[c] === K) return null;
  if (st.inDir && (kind[c] === "b" || kind[c] === "i") && st.inDir !== d) return null;
  if (kind[c] === "o" && arrow[c] !== d) return null;
  const t = S.go(c, d);
  if (t < 0) return null;
  if (st.cnt[t] >= S.want(t)) return null;
  if (kind[t] === "b" && st.axes[t] === axisOf(d)) return null;
  if (kind[t] === "o" && arrow[t] !== d) return null;
  if (number[t]) {
    if (number[t] !== st.next) return null;
    if (number[t] === K && st.visited + 1 !== S.total) return null;
  }
  if (kind[t] === "t" && st.cnt[jump[t]]) return null;
  return t;
}

function search(L, S, limit) {
  const start = L.sol[L.h[0]];
  const st = { at: start, inDir: null, cnt: new Uint8Array(S.NN), axes: {}, next: 2, visited: 1 };
  st.cnt[start] = 1;
  if (S.number[start] !== 1) return { count: 0, nodes: 0, aborted: false };
  let count = 0, nodes = 0, aborted = false;
  const seen = new Int32Array(S.NN), q = new Int32Array(S.NN);
  let mark = 0;
  const endCell = L.sol[L.h[L.h.length - 1]];
  const reachableOk = () => {
    // Engpass: jedes offene Feld braucht genug offene Nachbarn (Kopf zählt mit)
    for (let c = 0; c < S.NN; c++) {
      if (st.cnt[c] >= S.want(c) || c === st.at) continue;
      let free = 0;
      for (const t of S.adj[c]) if (t === st.at || st.cnt[t] < S.want(t)) free++;
      if (free < (c === endCell || S.kind[c] === "t" ? 1 : 2)) return false;
    }
    // alle noch offenen Besuche erreichbar (Breitensuche über freie Felder + Tunnel)
    mark++;
    let qn = 0;
    q[qn++] = st.at; seen[st.at] = mark;
    let open = S.want(st.at) - st.cnt[st.at];
    while (qn) {
      const c = q[--qn];
      for (const t of S.link[c]) if (seen[t] !== mark && st.cnt[t] < S.want(t)) { seen[t] = mark; open += S.want(t) - st.cnt[t]; q[qn++] = t; }
    }
    return open === S.total - st.visited;
  };
  const rec = () => {
    if (count >= 2 || aborted) return;
    if (++nodes > limit) { aborted = true; return; }
    if (st.visited === S.total) { if (S.number[st.at] === S.K) count++; return; }
    if (!reachableOk()) return;
    for (const d of "RLDU") {
      const t = step(S, st, d);
      if (t === null) continue;
      const saved = { at: st.at, inDir: st.inDir, next: st.next, visited: st.visited, ax: st.axes[t] };
      st.cnt[t]++; st.visited++;
      if (S.kind[t] === "b" && !st.axes[t]) st.axes[t] = axisOf(d);
      if (S.number[t]) st.next++;
      let jumpedTo = -1;
      if (S.kind[t] === "t") { jumpedTo = S.jump[t]; st.cnt[jumpedTo]++; st.visited++; st.at = jumpedTo; st.inDir = null; }
      else { st.at = t; st.inDir = d; }
      rec();
      if (jumpedTo >= 0) st.cnt[jumpedTo]--;
      st.cnt[t]--;
      st.at = saved.at; st.inDir = saved.inDir; st.next = saved.next; st.visited = saved.visited;
      if (saved.ax === undefined) delete st.axes[t]; else st.axes[t] = saved.ax;
      if (count >= 2 || aborted) return;
    }
  };
  rec();
  return { count, nodes, aborted };
}

// gespeicherte Lösung Schritt für Schritt nachspielen
function replay(L, S) {
  const s = L.sol;
  if (s.length !== S.total) return "Lösungslänge passt nicht zu den Feldern";
  if (L.h[0] !== 0 || L.h[L.h.length - 1] !== s.length - 1) return "Start/Ziel ohne Zahl";
  const st = { at: s[0], inDir: null, cnt: new Uint8Array(S.NN), axes: {}, next: 2, visited: 1 };
  st.cnt[s[0]] = 1;
  for (let i = 1; i < s.length; i++) {
    const d = Object.keys(MOVES).find((k) => S.go(st.at, k) === s[i]);
    if (!d) return `Schritt ${i} kein Nachbar`;
    const t = step(S, st, d);
    if (t !== s[i]) return `Schritt ${i} regelwidrig`;
    st.cnt[t]++; st.visited++;
    if (S.kind[t] === "b" && !st.axes[t]) st.axes[t] = axisOf(d);
    if (S.number[t]) st.next++;
    if (S.kind[t] === "t") {
      if (s[i + 1] !== S.jump[t]) return `Tunnel bei Schritt ${i} springt nicht`;
      i++; st.cnt[s[i]]++; st.visited++; st.at = s[i]; st.inDir = null;
    } else { st.at = t; st.inDir = d; }
  }
  return S.number[st.at] === S.K ? null : "Ende ist nicht die letzte Zahl";
}

export function checkLevel(L, limit = NODE_LIMIT) {
  const errors = [];
  const S = setup(L);
  if (L.n > 8) errors.push("Brett größer als 8×8");
  const ends = [L.sol[0], L.sol[L.sol.length - 1]];
  if (ends.some((c) => S.kind[c])) errors.push("Element auf Start/Ziel");
  for (const i of L.h) if ("xbt".includes(S.kind[L.sol[i]]) && S.kind[L.sol[i]]) errors.push(`Zahl auf Element (Feld ${L.sol[i]})`);
  const bad = replay(L, S);
  if (bad) errors.push("Lösung ungültig: " + bad);
  const r = search(L, S, limit);
  if (r.aborted) errors.push("Suche abgebrochen");
  else if (r.count !== 1) errors.push(`nicht eindeutig (${r.count} Lösungen)`);
  return { errors, nodes: r.nodes };
}

function main() {
  const file = process.argv[2] || new URL("../levels.json", import.meta.url).pathname;
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  let fails = 0;
  const all = [...data.levels.map((L, i) => [`${i + 1}`, L]), ...data.soot.map((L, i) => [`${i + 1}R`, L])];
  console.log("Türchen | n | Zahlen | Elemente (Z/G/T/B/E/A) | Knoten");
  for (const [name, L] of all) {
    const r = checkLevel(L);
    const el = [L.walls, L.blocked, L.tunnels, L.bridges, L.ice, L.oneway].map((a) => a.length).join("/");
    console.log(`${name.padStart(4)} | ${L.n} | ${String(L.h.length).padStart(2)} | ${el} | ${r.nodes}${r.errors.length ? "  FEHLER: " + r.errors.join("; ") : ""}`);
    if (r.errors.length) fails++;
  }
  if (fails) { console.log(`${fails} Level fehlerhaft`); process.exit(1); }
  console.log(`Alle ${all.length} Level eindeutig und gültig`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
