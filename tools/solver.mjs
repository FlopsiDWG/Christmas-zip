// Löser für Level v2 – Tiefensuche über die gemeinsamen Regeln (src/rules.js).
// Zählt Lösungen bis 2, mit Knotenlimit, Zusammenhangs- und Gradprüfung.
import { makeBoard, canStep } from "../src/rules.js";

export function countSolutions(level, limitNodes = 2e6) {
  const b = makeBoard(level);
  const n = b.n, N = n * n;
  const start = level.sol[level.h[0]];
  const end = level.sol[level.h[level.h.length - 1]];

  // Restbesuche je Feld
  const rem = new Int8Array(N);
  for (let c = 0; c < N; c++) rem[c] = b.blocked.has(c) ? 0 : b.bridges.has(c) ? 2 : 1;
  // Nachbarn ohne Zaun
  const nb = [];
  for (let c = 0; c < N; c++) {
    const r = Math.floor(c / n), k = c % n, l = [];
    for (const d of [r > 0 ? c - n : -1, r < n - 1 ? c + n : -1, k > 0 ? c - 1 : -1, k < n - 1 ? c + 1 : -1])
      if (d >= 0 && !b.blocked.has(d) && !b.walls.has(b.key(c, d))) l.push(d);
    nb.push(l);
  }
  let left = 0;
  for (let c = 0; c < N; c++) left += rem[c];

  const path = [start];
  rem[start]--; left--;
  let count = 0, nodes = 0, aborted = false, first = null, alt = null;
  const mark = new Int32Array(N);
  let stamp = 0;
  const stack = new Int32Array(N);

  function degOk(c, head) {
    if (rem[c] <= 0) return true;
    let deg = 0;
    for (const d of nb[c]) if (rem[d] > 0 || d === head) deg++;
    return deg >= (c === end || b.partner.has(c) ? 1 : 2);
  }

  // check: Felder, deren Grad sich geändert haben kann (Nachbarn der verlassenen Felder);
  // null = alle prüfen
  function feasible(head, check) {
    if (left === 0) return true;
    if (check === null) {
      for (let c = 0; c < N; c++) if (!degOk(c, head)) return false;
    } else {
      for (const x of check) for (const c of nb[x]) if (!degOk(c, head)) return false;
    }
    // Zusammenhang ab Kopf
    stamp++;
    let sp = 0, seen = rem[head];
    stack[sp++] = head; mark[head] = stamp;
    while (sp) {
      const c = stack[--sp];
      const l = nb[c];
      for (let i = 0; i < l.length; i++) {
        const d = l[i];
        if (mark[d] !== stamp && rem[d] > 0) { mark[d] = stamp; seen += rem[d]; stack[sp++] = d; }
      }
      const t = b.partner.get(c);
      if (t !== undefined && mark[t] !== stamp && rem[t] > 0) { mark[t] = stamp; seen += rem[t]; stack[sp++] = t; }
    }
    return seen === left;
  }

  function dfs() {
    if (aborted || count >= 2) return;
    if (++nodes > limitNodes) { aborted = true; return; }
    const head = path[path.length - 1];
    if (left === 0) {
      if (head === end) {
        count++;
        if (!first) first = path.slice();
        else alt = path.slice();
      }
      return;
    }
    if (head === end) return;
    for (const to of nb[head]) {
      if (canStep(b, path, to) !== null) continue;
      // wie applyStep, aber veränderlich (schneller)
      path.push(to); rem[to]--; left--;
      let jumped = false;
      if (b.partner.has(to)) { const p = b.partner.get(to); path.push(p); rem[p]--; left--; jumped = true; }
      if (feasible(path[path.length - 1], jumped ? [head, to] : [head])) dfs();
      if (jumped) { const p = path.pop(); rem[p]++; left++; }
      path.pop(); rem[to]++; left++;
      if (aborted || count >= 2) return;
    }
  }

  if (feasible(start, null)) dfs();
  const res = { count, nodes, aborted };
  if (count >= 1) {
    const s = level.sol.join();
    const other = [first, alt].find((p) => p && p.join() !== s);
    if (other) res.alt = other;
  }
  return res;
}
