// Generator v2: 24 Türchen + Geheimlevel 25, je mit Ruß-Variante → levels.json
// Ablauf je Kandidat: gesperrte Felder → Hamiltonpfad auf Knotengraph (Brücke = 2 Knoten,
// Tunnel = Pflichtkante; Warnsdorff + Backbite) → Eis/Einbahn auf geraden Stücken →
// Zäune → Zahlen bis eindeutig, dann minimieren.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { countSolutions } from "./solver.mjs";
import { dirOf } from "../src/rules.js";

export const STAGES = [
  { from: 1, to: 2, n: 5, walls: [0, 1], blocked: [0, 0], tunnels: [0, 0], ice: [0, 0], oneway: [0, 0], bridges: [0, 0] },
  { from: 3, to: 4, n: 6, walls: [1, 3], blocked: [0, 0], tunnels: [0, 0], ice: [0, 0], oneway: [0, 0], bridges: [0, 0] },
  { from: 5, to: 8, n: 6, walls: [1, 3], blocked: [1, 2], tunnels: [0, 0], ice: [0, 0], oneway: [0, 0], bridges: [0, 0] },
  { from: 9, to: 12, n: 7, walls: [2, 3], blocked: [0, 1], tunnels: [1, 1], ice: [0, 0], oneway: [0, 0], bridges: [0, 0] },
  { from: 13, to: 16, n: 7, walls: [2, 4], blocked: [0, 1], tunnels: [0, 1], ice: [1, 3], oneway: [1, 2], bridges: [0, 0] },
  { from: 17, to: 20, n: 8, walls: [3, 5], blocked: [0, 1], tunnels: [0, 1], ice: [0, 2], oneway: [0, 1], bridges: [1, 1] },
  { from: 21, to: 24, n: 8, walls: [4, 6], blocked: [1, 1], tunnels: [1, 1], ice: [1, 2], oneway: [1, 1], bridges: [1, 1] },
  { from: 25, to: 25, n: 8, walls: [5, 7], blocked: [2, 2], tunnels: [1, 1], ice: [2, 2], oneway: [2, 2], bridges: [1, 1] },
];
export const stageOf = (door) => STAGES.find((s) => door >= s.from && door <= s.to);

// --- Zufall ---------------------------------------------------------------
export function hash(...xs) {
  let h = 2166136261 >>> 0;
  for (const x of xs) { h ^= x; h = Math.imul(h, 16777619) >>> 0; h ^= h >>> 13; }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  return f;
}

// --- Knotengraph -------------------------------------------------------------
// Knoten c = Feld c (bei Brücke: waagerechter Teil), N + c = senkrechter Brückenteil
function buildGraph(n, blocked, bridges, tunnels) {
  const N = n * n, adj = Array.from({ length: 2 * N }, () => []);
  const node = (c, ax) => (bridges.has(c) && ax === "V" ? N + c : c);
  for (let c = 0; c < N; c++) {
    if (blocked.has(c)) continue;
    const r = Math.floor(c / n), k = c % n;
    if (k < n - 1 && !blocked.has(c + 1)) { const a = node(c, "H"), b = node(c + 1, "H"); adj[a].push(b); adj[b].push(a); }
    if (r < n - 1 && !blocked.has(c + n)) { const a = node(c, "V"), b = node(c + n, "V"); adj[a].push(b); adj[b].push(a); }
  }
  for (const [a, b] of tunnels) { adj[a].push(b); adj[b].push(a); }
  const nodes = [];
  for (let c = 0; c < N; c++) if (!blocked.has(c)) { nodes.push(c); if (bridges.has(c)) nodes.push(N + c); }
  return { N, adj, nodes };
}

// Warnsdorff-Tiefensuche mit Pflicht-Tunnelkante, begrenztes Zurückgehen
function initialPath(g, R, forced, budget = 4000) {
  const total = g.nodes.length;
  for (let tries = 0; tries < 12; tries++) {
    const start = R.pick(g.nodes);
    const used = new Uint8Array(g.adj.length);
    const path = [start];
    used[start] = 1;
    let steps = 0;
    const free = (v) => g.adj[v].reduce((s, w) => s + (used[w] ? 0 : 1), 0);
    const go = () => {
      if (path.length === total) return true;
      if (++steps > budget) return false;
      const v = path[path.length - 1];
      let cand;
      if (forced.has(v) && !used[forced.get(v)]) cand = [forced.get(v)];
      else cand = R.shuffle(g.adj[v].filter((w) => !used[w])).sort((a, b) => free(a) - free(b));
      for (const w of cand) {
        // Tunnelende nur betreten, wenn der Partner direkt folgen kann
        if (forced.has(w) && forced.get(w) !== v && used[forced.get(w)]) continue;
        if (forced.has(v) && forced.get(v) !== w && path[path.length - 2] !== forced.get(v)) continue;
        used[w] = 1; path.push(w);
        if (go()) return true;
        path.pop(); used[w] = 0;
        if (steps > budget) return false;
      }
      return false;
    };
    if (go()) return path;
  }
  return null;
}

function backbite(g, R, path, moves, forbidCut) {
  const pos = new Int32Array(g.adj.length).fill(-1);
  path.forEach((v, i) => (pos[v] = i));
  const L = path.length;
  for (let m = 0; m < moves; m++) {
    const front = R() < 0.5;
    const e = front ? path[0] : path[L - 1];
    const v = R.pick(g.adj[e]);
    const j = pos[v];
    if (front) {
      if (j <= 1) continue;
      if (forbidCut(path[j - 1], path[j])) continue;
      rev(path, 0, j - 1);
      for (let i = 0; i < j; i++) pos[path[i]] = i;
    } else {
      if (j >= L - 2) continue;
      if (forbidCut(path[j], path[j + 1])) continue;
      rev(path, j + 1, L - 1);
      for (let i = j + 1; i < L; i++) pos[path[i]] = i;
    }
  }
  return path;
}
function rev(a, i, j) { while (i < j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }

// --- Kandidat ----------------------------------------------------------------
export function makeCandidate(door, seed, limitNodes = 2e5) {
  const st = stageOf(door), n = st.n, N = n * n, R = rng(seed);
  const rc = (c) => [Math.floor(c / n), c % n];
  const cnt = (k) => R.int(st[k][0], st[k][1]);

  for (let attempt = 0; attempt < 40; attempt++) {
    const blocked = new Set(), bridges = new Set(), tunnels = [];
    const nB = cnt("blocked"), nBr = cnt("bridges"), nT = cnt("tunnels");
    while (blocked.size < nB) blocked.add(R.int(0, N - 1));
    const taken = new Set(blocked);
    const near = (c) => { const [r, k] = rc(c); return [[r - 1, k], [r + 1, k], [r, k - 1], [r, k + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n).map(([a, b]) => a * n + b); };
    for (let i = 0; i < nBr; i++) {
      for (let t = 0; t < 50; t++) {
        const c = R.int(0, N - 1), [r, k] = rc(c);
        if (r < 1 || k < 1 || r > n - 2 || k > n - 2 || taken.has(c) || near(c).some((d) => taken.has(d))) continue;
        bridges.add(c); taken.add(c); near(c).forEach((d) => taken.add(d)); break;
      }
    }
    for (let i = 0; i < nT; i++) {
      for (let t = 0; t < 100; t++) {
        const a = R.int(0, N - 1), b = R.int(0, N - 1);
        const [ra, ka] = rc(a), [rb, kb] = rc(b);
        if (a === b || taken.has(a) || taken.has(b) || Math.abs(ra - rb) + Math.abs(ka - kb) < Math.ceil(n * 0.75)) continue;
        tunnels.push([a, b]); taken.add(a); taken.add(b); break;
      }
    }
    if (bridges.size < nBr || tunnels.length < nT) continue;

    const g = buildGraph(n, blocked, bridges, tunnels);
    const forced = new Map();
    for (const [a, b] of tunnels) { forced.set(a, b); forced.set(b, a); }
    let p = initialPath(g, R, forced);
    if (!p) continue;
    const isTunnelEdge = (x, y) => forced.get(x) === y;
    backbite(g, R, p, 30 * g.nodes.length, isTunnelEdge);
    // Endpunkte dürfen keine Elemente sein
    const special = (v) => v >= N || bridges.has(v) || forced.has(v);
    for (let k = 0; k < 400 && (special(p[0]) || special(p[p.length - 1])); k++) backbite(g, R, p, 5, isTunnelEdge);
    if (special(p[0]) || special(p[p.length - 1])) continue;
    const sol = p.map((v) => (v >= N ? v - N : v));

    // Eis / Einbahn auf geraden Innenstücken
    const elem = new Set([...blocked, ...bridges, ...tunnels.flat()]);
    const straight = [];
    for (let i = 1; i < sol.length - 1; i++) {
      const c = sol[i];
      if (elem.has(c)) continue;
      const d1 = dirOf(n, sol[i - 1], c), d2 = dirOf(n, c, sol[i + 1]);
      if (d1 && d1 === d2) straight.push([c, d1]);
    }
    R.shuffle(straight);
    const ice = [], oneway = [];
    const nI = cnt("ice"), nO = cnt("oneway");
    for (const [c, d] of straight) {
      if (ice.length < nI) { ice.push(c); elem.add(c); }
      else if (oneway.length < nO) { oneway.push([c, d]); elem.add(c); }
    }
    if (ice.length < nI || oneway.length < nO) continue;

    // Zäune zwischen Nachbarn, die im Pfad nicht aufeinander folgen
    const cons = new Set();
    for (let i = 1; i < sol.length; i++) cons.add(Math.min(sol[i - 1], sol[i]) + "," + Math.max(sol[i - 1], sol[i]));
    const wallCand = [];
    for (let c = 0; c < N; c++) for (const d of [c + 1, c + n]) {
      if ((d === c + 1 && c % n === n - 1) || d >= N || blocked.has(c) || blocked.has(d)) continue;
      if (!cons.has(c + "," + d)) wallCand.push([c, d]);
    }
    const walls = R.shuffle(wallCand).slice(0, cnt("walls"));

    const level = { n, sol, h: [0, sol.length - 1], walls, blocked: [...blocked].sort((a, b) => a - b),
      tunnels, bridges: [...bridges], ice, oneway };
    const res = placeNumbers(level, elem, R, limitNodes);
    if (res) return res;
  }
  return null;
}

// Zahlen einfügen, bis die Lösung eindeutig ist; danach überflüssige entfernen
function placeNumbers(level, elem, R, limitNodes) {
  const sol = level.sol, L = sol.length;
  const allowed = (i) => !elem.has(sol[i]);
  const hs = new Set(level.h);
  const set = () => (level.h = [...hs].sort((a, b) => a - b));
  // Startzahlen: etwa alle gap Schritte (erleichtert dem Löser die Arbeit)
  const gap = 3 + Math.floor(R() * 3);
  for (let i = gap; i < L - 2; i += gap) {
    let j = i;
    while (j < L - 1 && !allowed(j)) j++;
    if (j < L - 1) hs.add(j);
  }
  const firstPos = (p) => { const m = new Map(); p.forEach((c, i) => { if (!m.has(c)) m.set(c, i); }); return m; };

  for (let guard = 0; guard < L; guard++) {
    set();
    const r = countSolutions(level, limitNodes);
    if (r.count === 1 && !r.aborted) break;
    let pick = -1;
    if (r.alt) {
      const pa = firstPos(r.alt);
      let dev = 0;
      while (dev < L && r.alt[dev] === sol[dev]) dev++;
      // Feld, dessen Reihenfolge in der Alternative aus seinem Zahlen-Intervall fällt
      const hl = level.h;
      for (let i = dev; i < L && pick < 0; i++) {
        if (hs.has(i) || !allowed(i)) continue;
        const lo = hl.filter((x) => x < i).pop(), hi = hl.find((x) => x > i);
        const pc = pa.get(sol[i]);
        if (pc < pa.get(sol[lo]) || pc > pa.get(sol[hi])) pick = i;
      }
      for (let i = dev; i < L && pick < 0; i++) if (!hs.has(i) && allowed(i)) pick = i;
      for (let i = dev; i >= 1 && pick < 0; i--) if (!hs.has(i) && allowed(i)) pick = i;
    } else {
      // abgebrochen: größte Lücke teilen
      let best = 0;
      const hl = level.h;
      for (let k = 1; k < hl.length; k++) {
        const g = hl[k] - hl[k - 1];
        if (g > best) {
          for (let d = 0; d < g; d++) {
            const i = hl[k - 1] + Math.floor(g / 2) + (d % 2 ? -1 : 1) * Math.ceil(d / 2);
            if (i > hl[k - 1] && i < hl[k] && allowed(i)) { best = g; pick = i; break; }
          }
        }
      }
    }
    if (pick < 0) return null;
    hs.add(pick);
  }
  set();
  let fin = countSolutions(level, limitNodes);
  if (fin.count !== 1 || fin.aborted) return null;
  // minimieren
  for (const i of R.shuffle(level.h.slice(1, -1))) {
    hs.delete(i); set();
    const r = countSolutions(level, limitNodes);
    if (r.count === 1 && !r.aborted) fin = r;
    else { hs.add(i); set(); }
  }
  set();
  return { level, nodes: fin.nodes };
}

// --- Türchen -----------------------------------------------------------------
// Kandidaten eines Türchens, nach Löser-Knoten sortiert (leicht → schwer)
export function poolFor(door, { candidates = 40, limitNodes = 2e5 } = {}) {
  const pool = [];
  for (let k = 0; pool.length < candidates && k < candidates * 4; k++) {
    const c = makeCandidate(door, hash(door, k), limitNodes);
    if (c) pool.push(c);
  }
  if (pool.length < 2) throw new Error(`Türchen ${door}: zu wenige Kandidaten`);
  return pool.sort((a, b) => a.nodes - b.nodes || JSON.stringify(a.level).localeCompare(JSON.stringify(b.level)));
}
// Auswahl in einem Pool: bis 16 ein Quantil, das innerhalb der Stufe steigt; ab 17 die schwersten
function baseIndex(door, C) {
  if (door >= 17) return C - 2;
  const st = stageOf(door), span = st.to - st.from, j = door - st.from;
  return Math.round((0.3 + (span ? 0.5 * j / span : 0.25)) * (C - 2));
}
const take = (P, idx) => ({ level: P[idx].level, nodes: P[idx].nodes, soot: P[P.length - 1].level, sootNodes: P[P.length - 1].nodes });

// Kurve über alle Türchen (pools[1..25]): je Stufe steigend nach Knoten, Türchen 24 schwerer als alles ab 17,
// Ruß = schwerster Kandidat des eigenen Pools (wandert beim Sortieren mit seinem Level)
export function arrange(pools) {
  const pick = [];
  for (let d = 1; d <= 25; d++) pick[d] = take(pools[d], baseIndex(d, pools[d].length));
  const sortStage = (from, to) => {
    const xs = pick.slice(from, to + 1).sort((a, b) => a.nodes - b.nodes);
    xs.forEach((x, i) => (pick[from + i] = x));
  };
  sortStage(21, 24);
  // 17–20: schwerster Kandidat, der unter dem Finale bleibt; geht das nicht, wird das Finale der schwerste Kandidat
  const fit = (cap) => [17, 18, 19, 20].every((d) => pools[d][0].nodes <= cap);
  if (!fit(pick[24].nodes)) {
    const best = [21, 22, 23, 24].map((d) => pools[d]).map((P) => take(P, P.length - 1)).sort((a, b) => b.nodes - a.nodes)[0];
    if (best.nodes > pick[24].nodes) { pick[24] = best; sortStage(21, 24); }
  }
  const cap = pick[24].nodes;
  for (let d = 17; d <= 20; d++) {
    const P = pools[d];
    let idx = 0;
    for (let i = P.length - 2; i >= 0; i--) if (P[i].nodes <= cap) { idx = i; break; }
    pick[d] = take(P, idx);
  }
  for (const st of STAGES) sortStage(st.from, st.to);
  return pick.slice(1);
}

// einzelnes Türchen (ohne Kurve über alle Türchen) – für Tests
export function generateDoor(door, opts = {}) {
  const P = poolFor(door, opts);
  return take(P, baseIndex(door, P.length));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = { levels: [], soot: [], meta: { nodes: [], sootNodes: [] } };
  const t0 = Date.now();
  const pools = [];
  for (let d = 1; d <= 25; d++) {
    pools[d] = poolFor(d);
    console.log(`Türchen ${d}: ${pools[d].length} Kandidaten (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
  arrange(pools).forEach((r, i) => {
    out.levels.push(r.level); out.soot.push(r.soot);
    out.meta.nodes.push(r.nodes); out.meta.sootNodes.push(r.sootNodes);
    console.log(`Türchen ${i + 1}: n=${r.level.n} Zahlen=${r.level.h.length} Knoten=${r.nodes} Ruß=${r.sootNodes}`);
  });
  writeFileSync(new URL("../levels.json", import.meta.url), JSON.stringify(out));
  console.log("levels.json geschrieben");
}
