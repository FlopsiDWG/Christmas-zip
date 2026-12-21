// Brett-Regeln v2 – rein, ohne DOM. Gemeinsam genutzt von Spiel, Generator und Tests.
// Feld = Zeile*n + Spalte. Level-Format siehe docs/superpowers/plans/…advent.md (Task 1).

export const DIRS = { R: [0, 1], L: [0, -1], D: [1, 0], U: [-1, 0] };

export function makeBoard(level) {
  const n = level.n;
  const key = (a, b) => (a < b ? a + "," + b : b + "," + a);
  const num = new Map();
  level.h.forEach((i, k) => num.set(level.sol[i], k + 1));
  const partner = new Map();
  for (const [a, b] of level.tunnels || []) { partner.set(a, b); partner.set(b, a); }
  return {
    n,
    level,
    num,
    K: level.h.length,
    need: level.sol.length,
    walls: new Set((level.walls || []).map(([a, b]) => key(a, b))),
    blocked: new Set(level.blocked || []),
    partner,
    bridges: new Set(level.bridges || []),
    ice: new Set(level.ice || []),
    oneway: new Map(level.oneway || []),
    key,
  };
}

// Richtung von a nach b als "R"/"L"/"D"/"U", oder null wenn nicht benachbart
export function dirOf(n, a, b) {
  const dr = Math.floor(b / n) - Math.floor(a / n), dc = (b % n) - (a % n);
  if (dr === 0 && dc === 1) return "R";
  if (dr === 0 && dc === -1) return "L";
  if (dc === 0 && dr === 1) return "D";
  if (dc === 0 && dr === -1) return "U";
  return null;
}
const axis = (d) => (d === "R" || d === "L" ? "H" : "V");

// Richtung, mit der Feld path[i] betreten wurde (null bei Start oder nach Tunnelsprung)
function entryDir(board, path, i) {
  if (i <= 0) return null;
  return dirOf(board.n, path[i - 1], path[i]);
}

function lastNum(board, path) {
  let k = 0;
  for (const c of path) { const v = board.num.get(c); if (v > k) k = v; }
  return k;
}

export function canStep(board, path, to) {
  const cur = path[path.length - 1];
  const d = dirOf(board.n, cur, to);
  if (!d) return "far";
  if (board.walls.has(board.key(cur, to))) return "wall";
  if (board.blocked.has(to)) return "blocked";
  if (board.num.get(cur) === board.K) return "end";

  // Verlassen von cur: gerade hindurch bei Brücke, Eis, Einbahn
  const ein = entryDir(board, path, path.length - 1);
  if (ein && ein !== d) {
    if (board.bridges.has(cur)) return "bridge";
    if (board.ice.has(cur)) return "ice";
  }
  if (board.oneway.has(cur) && board.oneway.get(cur) !== d) return "oneway";

  // Betreten von to
  let seen = 0, firstAt = -1;
  path.forEach((c, i) => { if (c === to) { seen++; if (firstAt < 0) firstAt = i; } });
  if (board.bridges.has(to)) {
    if (seen >= 2) return "used";
    if (seen === 1 && axis(entryDir(board, path, firstAt)) === axis(d)) return "bridge";
  } else if (seen) return "used";
  if (board.oneway.has(to) && board.oneway.get(to) !== d) return "oneway";
  if (board.partner.has(to) && path.includes(board.partner.get(to))) return "tunnel";

  const v = board.num.get(to);
  if (v !== undefined) {
    if (v !== lastNum(board, path) + 1) return "order";
    if (v === board.K && path.length + 1 !== board.need) return "early"; // Ziel erst, wenn alle Felder besucht sind
  }
  return null;
}

export function applyStep(board, path, to) {
  const p = path.concat(to);
  if (board.partner.has(to)) p.push(board.partner.get(to));
  return p;
}

// Pfad auf Länge len kürzen; ein Schnitt mitten im Tunnel nimmt auch den Eingang weg
export function cutTo(board, path, len) {
  if (len >= 2 && len < path.length && board.partner.get(path[len - 1]) === path[len]) len--;
  return path.slice(0, len);
}

export function isWon(board, path) {
  return path.length === board.need && board.num.get(path[path.length - 1]) === board.K;
}

// ---------- Schneesturm-Wetter: je Spieler-Seed fest, rein ----------
export function mix(seed, door) {
  let h = (seed ^ Math.imul(door, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// ab Türchen 4, nie 24, nie zwei hintereinander, Geheimlevel 25 immer.
// p = 1/3 je freiem Türchen ergibt wegen der Sperre nach einem Sturm etwa 25 % Sturm-Türchen.
export function stormFor(door, playerSeed, prevStorm) {
  if (door === 25) return true;
  if (door < 4 || door > 23 || prevStorm) return false;
  return mix(playerSeed >>> 0, door) < 1 / 3;
}
export function stormPlan(playerSeed) {
  const p = [false];
  for (let d = 1; d <= 25; d++) p.push(stormFor(d, playerSeed, !!p[d - 1]));
  return p;
}
