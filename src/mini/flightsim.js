// Rudolphs Nachtflug – reine Simulation. y in [0,1] von oben nach unten, x in gleichen Einheiten.
import { rng } from "./fallsim.js";
import { STAKES } from "../secrets.js";

export const FLIGHT = { g: 2.6, flap: -0.62, maxFall: 1.4, vx: 0.42, spacing: 0.62, w: 0.13, r: 0.032, X: 0.17, autoStart: 1.0 };
const GAP = { 1: 0.30, 2: 0.27, 3: 0.25 };

// Mitte der Lücke zur Zeit t (3★: Eiszapfen wackeln)
export function gapAt(o, t) { return o.gy + (o.wob ? o.wob * Math.sin(1.4 * t + o.ph) : 0); }

export function createFlight(seed, stake) {
  const C = FLIGHT, st = STAKES[stake], rnd = rng(seed ^ 0x52554431);
  const obs = [];
  let gy = 0.5;
  for (let i = 0; i < st.obstacles; i++) {
    gy = Math.max(0.3, Math.min(0.7, gy + (rnd() - 0.5) * 0.5));
    const wob = st.icicles ? 0.05 : 0;
    // in der Wackelzone bleiben
    obs.push({ x: C.X + 0.9 + i * C.spacing, w: C.w, gy: Math.max(0.3 + wob, Math.min(0.7 - wob, gy)), gh: GAP[stake], wob, ph: rnd() * 6.28, ice: st.icicles });
  }
  // Schneeflocken zum Einsammeln: zwischen zwei Schornsteinen, auf dem Weg von einer Lücke zur nächsten (etwas versetzt)
  const flakes = [];
  for (let i = 0; i + 1 < obs.length; i++) {
    if (rnd() > 0.7) continue;
    const a = obs[i], b = obs[i + 1], y = (a.gy + b.gy) / 2 + (rnd() - 0.5) * 0.16;
    flakes.push({ x: (a.x + a.w + b.x) / 2, y: Math.max(0.22, Math.min(0.78, y)), got: false });
  }
  const sim = {
    flakes, got: 0, obs, X: C.X, r: C.r, y: 0.45, vy: 0, t: 0, passed: 0, status: "run", started: false, flaps: 0, scroll: 0,
    step(dt, flap) {
      if (sim.status !== "run") return sim;
      if (flap) { sim.vy = C.flap; sim.started = true; sim.flaps++; }
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let k = 0; k < n && sim.status === "run"; k++) tick(h);
      return sim;
    },
  };
  function tick(h) {
    sim.t += h;
    if (!sim.started && sim.t > C.autoStart) sim.started = true;
    if (!sim.started) return;
    sim.vy = Math.min(C.maxFall, sim.vy + C.g * h);
    sim.y += sim.vy * h;
    sim.scroll += C.vx * h;
    for (const o of obs) o.x -= C.vx * h;
    for (const f of flakes) { f.x -= C.vx * h; if (!f.got && Math.hypot(f.x - C.X, f.y - sim.y) < C.r + 0.035) { f.got = true; sim.got++; } }
    if (sim.y - C.r < 0 || sim.y + C.r > 1) { sim.status = "lost"; return; }
    sim.passed = 0;
    for (const o of obs) {
      if (o.x + o.w < C.X - C.r) { sim.passed++; continue; }
      if (o.x > C.X + C.r) continue;
      const c = gapAt(o, sim.t), top = c - o.gh / 2, bot = c + o.gh / 2;
      // Kreis gegen die beiden Rechtecke (oben 0..top, unten bot..1)
      const cx = Math.max(o.x, Math.min(o.x + o.w, C.X));
      for (const [y0, y1] of [[0, top], [bot, 1]]) {
        const cy = Math.max(y0, Math.min(y1, sim.y));
        if (Math.hypot(cx - C.X, cy - sim.y) < C.r) { sim.status = "lost"; return; }
      }
    }
    if (sim.passed === obs.length) sim.status = "won";
  }
  return sim;
}
