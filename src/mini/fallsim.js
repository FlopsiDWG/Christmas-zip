// Kamin-Sturz – reine Simulation (ohne DOM). Koordinaten: x in [0,1] (Schachtbreite), y wächst nach unten.
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const FALL = { R: 0.055, speed: 2.0, steer: 2.2, rows: 32, gap: 1.6, thick: 0.14, hearts: 3, inv: 1.0, lumpR: 0.06 };
// Stufen: leicht = ohne Rußklumpen; schwer = schneller, enger, ab und zu ein Rußklumpen, ein einziger Treffer genügt.
// Schwer ist mit perfekter Steuerung immer lösbar (Test) und bleibt eine echte Herausforderung.
export const FALL_MODES = {
  easy: { ...FALL, width: [0.56, 0.66], lump: 0, lumpFrom: 4, swap: 0.75 },
  hard: { ...FALL, speed: 2.72, gap: 1.52, rows: 40, hearts: 1, width: [0.62, 0.7], lump: 0.3, lumpFrom: 5, swap: 0.95 },
};

// freie Bereiche einer Reihe (für Santa mit Radius R erreichbar)
export function freeSpans(row, R) {
  const block = [row.ledge.slice()];
  if (row.lump) block.push([row.lump.x - row.lump.r, row.lump.x + row.lump.r]);
  block.sort((a, b) => a[0] - b[0]);
  const out = []; let x = 0;
  for (const [a, b] of block) { if (a - R > x + R) out.push([x + R, a - R]); x = Math.max(x, b); }
  if (1 - R > x + R) out.push([x + R, 1 - R]);
  return out;
}

export function createFall(seed, mode = "easy") {
  const C = FALL_MODES[mode] || FALL_MODES.easy, rnd = rng(seed);
  const rows = [];
  let side = rnd() < 0.5 ? 0 : 1;
  for (let i = 0; i < C.rows; i++) {
    if (i > 0 && rnd() < C.swap) side = 1 - side;
    const w = C.width[0] + rnd() * (C.width[1] - C.width[0]);
    const ledge = side === 0 ? [0, w] : [1 - w, 1];
    const gap = side === 0 ? [w, 1] : [0, 1 - w];
    const y = 3 + i * C.gap;
    let lump = null;
    if (i >= C.lumpFrom && gap[1] - gap[0] >= 0.3 && rnd() < C.lump) {
      const r = C.lumpR, atLedge = rnd() < 0.5;
      const x = (side === 0) === atLedge ? gap[0] + r + 0.02 : gap[1] - r - 0.02;
      lump = { x, r };
    }
    const row = { y, ledge, lump, cookie: null };
    if (rnd() < 0.55) {
      const sp = freeSpans(row, C.R).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
      row.cookie = { x: (sp[0] + sp[1]) / 2, y: y - C.gap / 2, got: false };
    }
    rows.push(row);
  }
  const depth = 3 + C.rows * C.gap + 1;
  const sim = {
    mode: C === FALL_MODES.hard ? "hard" : "easy", maxHearts: C.hearts, R: C.R, rows, depth, x: 0.5, y: 0, hearts: C.hearts, cookies: 0, inv: 0, status: "run", t: 0, hitAt: -9,
    step(dt, targetX) {
      if (sim.status !== "run") return sim;
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let k = 0; k < n && sim.status === "run"; k++) tick(h, targetX);
      return sim;
    },
  };
  function tick(h, tx) {
    sim.t += h;
    sim.y += C.speed * h;
    const d = Math.max(-C.steer * h, Math.min(C.steer * h, tx - sim.x));
    sim.x = Math.max(C.R, Math.min(1 - C.R, sim.x + d));
    sim.inv = Math.max(0, sim.inv - h);
    for (const r of rows) {
      if (Math.abs(r.y - sim.y) > 1) continue;
      if (r.cookie && !r.cookie.got && Math.hypot(r.cookie.x - sim.x, r.cookie.y - sim.y) < C.R + 0.05) { r.cookie.got = true; sim.cookies++; }
      if (sim.inv > 0) continue;
      const cx = Math.max(r.ledge[0], Math.min(r.ledge[1], sim.x)), cy = Math.max(r.y - C.thick / 2, Math.min(r.y + C.thick / 2, sim.y));
      const hitL = Math.hypot(cx - sim.x, cy - sim.y) < C.R;
      const hitS = r.lump && Math.hypot(r.lump.x - sim.x, r.y - sim.y) < C.R + r.lump.r;
      if (hitL || hitS) {
        sim.hearts--; sim.inv = C.inv; sim.hitAt = sim.t;
        if (sim.hearts <= 0) { sim.status = "lost"; return; }
      }
    }
    if (sim.y >= depth) sim.status = "won";
  }
  return sim;
}
