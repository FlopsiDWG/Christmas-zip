// Abnahme: prüft alle Level in levels.json erneut (unabhängiger Solver ohne Bitmasken)
// - gespeicherte Lösung: Hamiltonpfad, nur Nachbarschritte, keine Wand, Zahlen 1..K in Reihenfolge
// - Eindeutigkeit: DFS zählt bis 2 Lösungen
// und gibt eine Statistik je Stufe aus.
//
//   node tools/verify.mjs [levels.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2] || path.join(root, 'levels.json');
const levels = JSON.parse(fs.readFileSync(file, 'utf8'));
const NODE_LIMIT = 50_000_000;

function decode([n, start, moves, hints, walls]) {
  const p = [start];
  const D = { R: 1, L: -1, D: n, U: -n };
  for (const m of moves) p.push(p[p.length - 1] + D[m]);
  const wall = new Set(walls.map((w) => `${w >> 1}|${(w >> 1) + (w & 1 ? n : 1)}`));
  return { n, p, hints, wall };
}

function neighbors(n, wall) {
  const nb = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, l = [];
    const add = (j) => { const a = Math.min(i, j), b = Math.max(i, j); if (!wall.has(`${a}|${b}`)) l.push(j); };
    if (c < n - 1) add(i + 1);
    if (c > 0) add(i - 1);
    if (r < n - 1) add(i + n);
    if (r > 0) add(i - n);
    nb.push(l);
  }
  return nb;
}

function validate({ n, p, hints, wall }, nb, num, K) {
  const NN = n * n;
  if (p.length !== NN) return 'Pfadlänge falsch';
  if (new Set(p).size !== NN || p.some((x) => x < 0 || x >= NN)) return 'kein Hamiltonpfad';
  for (let i = 1; i < NN; i++) if (!nb[p[i - 1]].includes(p[i])) return `Schritt ${i} ungültig/Wand`;
  if (num[p[0]] !== 1) return 'Start ist nicht 1';
  if (num[p[NN - 1]] !== K) return 'Ende ist nicht K';
  let next = 1;
  for (const x of p) if (num[x]) { if (num[x] !== next) return 'Zahlenreihenfolge'; next++; }
  if (hints[0] !== 0 || hints[hints.length - 1] !== NN - 1) return 'Start/Ende nicht nummeriert';
  if (wall.size && [...wall].some((k) => { const [a, b] = k.split('|').map(Number); return Math.abs(p.indexOf(a) - p.indexOf(b)) === 1; }))
    return 'Wand auf Lösungsweg';
  return null;
}

function countSolutions(n, nb, num, K, start, end) {
  const NN = n * n;
  const vis = new Uint8Array(NN);
  const seen = new Uint8Array(NN);
  const queue = new Int32Array(NN);
  let nodes = 0, sols = 0, aborted = false;

  function freeDeg(x) {
    let d = 0;
    for (const y of nb[x]) if (!vis[y]) d++;
    return d;
  }
  function ok(head, free) {
    // jedes freie Feld (außer Ziel) braucht >= 2 Nachbarn aus frei ∪ {Kopf}
    for (let x = 0; x < NN; x++) {
      if (vis[x]) continue;
      let d = 0;
      for (const y of nb[x]) if (!vis[y] || y === head) d++;
      if (x === end ? d < 1 : d < 2) return false;
    }
    // Zusammenhang
    seen.fill(0);
    let qh = 0, qt = 0, cnt = 0;
    for (const y of nb[head]) if (!vis[y]) { seen[y] = 1; queue[qt++] = y; }
    while (qh < qt) {
      const x = queue[qh++]; cnt++;
      for (const y of nb[x]) if (!vis[y] && !seen[y]) { seen[y] = 1; queue[qt++] = y; }
    }
    return cnt === free;
  }
  function dfs(head, free, next) {
    if (aborted || sols >= 2) return;
    if (++nodes > NODE_LIMIT) { aborted = true; return; }
    if (free === 0) { sols++; return; }
    if (!ok(head, free)) return;
    for (const x of nb[head]) {
      if (vis[x]) continue;
      if (x === end && free > 1) continue;
      if (num[x] && num[x] !== next) continue;
      vis[x] = 1;
      dfs(x, free - 1, num[x] ? next + 1 : next);
      vis[x] = 0;
      if (aborted || sols >= 2) return;
    }
  }
  vis[start] = 1;
  dfs(start, NN - 1, 2);
  return { sols, nodes, aborted, freeDeg };
}

const SEGS = [[1, 30], [31, 99], [100, 150], [151, 249], [250, 350], [351, 450], [451, 550], [551, 650], [651, 780], [781, 920], [921, 1000]];
const stats = SEGS.map(() => ({ n: 0, cnt: 0, nums: 0, walls: 0, nodes: 0, maxNodes: 0, minNums: 99, maxNums: 0 }));
let errors = 0;
const t0 = Date.now();
if (levels.length !== 1000) { console.error(`Erwartet 1000 Level, gefunden ${levels.length}`); errors++; }
levels.forEach((raw, idx) => {
  const L = decode(raw);
  const { n, p, hints } = L;
  const nb = neighbors(n, L.wall);
  const num = new Int32Array(n * n);
  hints.forEach((h, k) => { num[p[h]] = k + 1; });
  const K = hints.length;
  const err = validate(L, nb, num, K);
  if (err) { console.error(`Level ${idx + 1}: ${err}`); errors++; return; }
  const r = countSolutions(n, nb, num, K, p[0], p[p.length - 1]);
  if (r.aborted) { console.error(`Level ${idx + 1}: Knotenlimit erreicht`); errors++; return; }
  if (r.sols !== 1) { console.error(`Level ${idx + 1}: ${r.sols} Lösungen`); errors++; return; }
  const s = stats[SEGS.findIndex(([a, b]) => idx + 1 >= a && idx + 1 <= b)];
  s.n = n; s.cnt++; s.nums += K; s.walls += raw[4].length; s.nodes += r.nodes;
  s.maxNodes = Math.max(s.maxNodes, r.nodes); s.minNums = Math.min(s.minNums, K); s.maxNums = Math.max(s.maxNums, K);
});

console.log('Level      Gitter  Anzahl  Ø Zahlen (min–max)  Ø Wände  Ø Knoten  max Knoten');
SEGS.forEach(([a, b], i) => {
  const s = stats[i];
  if (!s.cnt) return;
  console.log(
    `${String(a).padStart(4)}–${String(b).padEnd(4)}  ${s.n}x${s.n}    ${String(s.cnt).padStart(5)}   ` +
      `${(s.nums / s.cnt).toFixed(1).padStart(6)} (${s.minNums}–${s.maxNums})`.padEnd(20) +
      `${(s.walls / s.cnt).toFixed(1).padStart(7)}  ${(s.nodes / s.cnt).toFixed(0).padStart(8)}  ${String(s.maxNodes).padStart(10)}`,
  );
});
console.log(`\n${levels.length - errors} von ${levels.length} Leveln eindeutig und gültig (${((Date.now() - t0) / 1000).toFixed(1)} s).`);
process.exit(errors ? 1 : 0);
