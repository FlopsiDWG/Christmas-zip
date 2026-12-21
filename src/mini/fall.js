// Kamin-Sturz: der Weihnachtsmann fällt durch den Schacht – Comic-Zeichnung auf 2D-Canvas
import { createFall, FALL } from "./fallsim.js";
import { runMini } from "./overlay.js";

const INK = "#1d1210";
function blob(ctx, x, y, r, fill, line = 3) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = line; ctx.strokeStyle = INK; ctx.stroke(); }

function santa(ctx, x, y, s, t, hurt) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 7) * 0.18);
  if (hurt) ctx.globalAlpha = 0.45 + 0.45 * Math.sin(t * 40);
  const arm = Math.sin(t * 16) * 0.4;
  for (const sx of [-1, 1]) { // Arme rudern nach oben
    ctx.save(); ctx.rotate(sx * (2.4 + arm * sx)); ctx.fillStyle = "#d8262f"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-s * 0.13, 0, s * 0.26, s * 0.78, s * 0.12); ctx.fill(); ctx.stroke();
    blob(ctx, 0, s * 0.82, s * 0.15, "#f4f0e6"); ctx.restore();
  }
  for (const sx of [-1, 1]) { ctx.fillStyle = "#2b2220"; ctx.beginPath(); ctx.ellipse(sx * s * 0.3, -s * 0.78 + Math.sin(t * 13 + sx) * 3, s * 0.18, s * 0.26, 0, 0, 7); ctx.fill(); ctx.stroke(); }
  blob(ctx, 0, 0, s * 0.62, "#d8262f");
  ctx.fillStyle = "#2b2220"; ctx.fillRect(-s * 0.6, -s * 0.12, s * 1.2, s * 0.2); ctx.fillStyle = "#ffcf3a"; ctx.fillRect(-s * 0.12, -s * 0.12, s * 0.24, s * 0.2);
  blob(ctx, 0, s * 0.62, s * 0.4, "#f7e1c8"); // Gesicht schaut nach unten
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(0, s * 0.92, s * 0.38, s * 0.3, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * s * 0.14, s * 0.6, s * 0.07, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.ellipse(0, s * 0.78, s * 0.09, s * 0.12, 0, 0, 7); ctx.fill(); // „Oh!“-Mund
  ctx.restore();
}

// 1 Einheit = Schachtbreite; schmaler Schacht = weiter herausgezoomt. Der Weihnachtsmann fällt bei 20 % der Höhe,
// darunter sind immer die nächsten zwei Simse zu sehen (Abstand FALL.gap = 1,6).
export const FALL_AT = 0.2;
export function shaft(W, H) { const sw = Math.min(W * 0.6, H * 0.3); return { sw, ox: (W - sw) / 2 }; }

function draw(ctx, W, H, sim, t) {
  const { sw, ox } = shaft(W, H), sc = sw;
  const camY = sim.y - (H * FALL_AT) / sc;
  const Y = (y) => (y - camY) * sc, X = (x) => ox + x * sc;
  // Hintergrund: Ziegel mit Ruß
  ctx.fillStyle = "#140b0a"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#3a1f18"; ctx.fillRect(ox, 0, sw, H);
  const bh = sc * 0.09, bw = sc * 0.2, off = (camY * sc) % (bh * 2);
  ctx.strokeStyle = "#24120e"; ctx.lineWidth = 2;
  for (let r = -2; r < H / bh + 2; r++) {
    const yy = r * bh - off + ((camY * sc) % (bh * 2) > bh ? 0 : 0);
    ctx.beginPath(); ctx.moveTo(ox, yy); ctx.lineTo(ox + sw, yy); ctx.stroke();
    for (let c = 0; c < 6; c++) { const xx = ox + c * bw + ((r & 1) ? bw / 2 : 0); ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + bh); ctx.stroke(); }
  }
  const sh = ctx.createLinearGradient(ox, 0, ox + sw, 0);
  sh.addColorStop(0, "rgba(0,0,0,.65)"); sh.addColorStop(0.2, "rgba(0,0,0,0)"); sh.addColorStop(0.8, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.65)");
  ctx.fillStyle = sh; ctx.fillRect(ox, 0, sw, H);
  // Kaminfeuer-Schein am Ende
  const endY = Y(sim.depth);
  if (endY < H + 200) { const g = ctx.createRadialGradient(W / 2, endY + 60, 10, W / 2, endY + 60, sw); g.addColorStop(0, "rgba(255,170,60,.95)"); g.addColorStop(1, "rgba(255,90,20,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  // Reihen
  for (const r of sim.rows) {
    const yy = Y(r.y); if (yy < -80 || yy > H + 80) continue;
    const x0 = X(r.ledge[0]), x1 = X(r.ledge[1]), th = FALL.thick * sc;
    ctx.fillStyle = "#8a4a32"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x0 - 4, yy - th / 2, x1 - x0 + 8, th, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1b1312"; ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, yy - th / 2, (x1 - x0) / 2.2, th * 0.28, 0, Math.PI, 0); ctx.fill(); // Ruß obendrauf
    if (r.lump) { // Rußklumpen mit Augen
      const lx = X(r.lump.x), lr = r.lump.r * sc;
      ctx.fillStyle = "#111"; ctx.beginPath();
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, rr = lr * (1 + 0.18 * Math.sin(k * 3 + t * 6)); ctx.lineTo(lx + Math.cos(a) * rr, yy + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = "#fff"; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(lx + sx * lr * 0.35, yy - lr * 0.15, lr * 0.2, 0, 7); ctx.fill(); }
      ctx.fillStyle = "#000"; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(lx + sx * lr * 0.35, yy - lr * 0.08, lr * 0.09, 0, 7); ctx.fill(); }
    }
    if (r.cookie && !r.cookie.got) {
      const cx = X(r.cookie.x), cy = Y(r.cookie.y) + Math.sin(t * 4 + r.y) * 4, cr = sc * 0.04;
      blob(ctx, cx, cy, cr, "#d99a4e", 2.5);
      ctx.fillStyle = "#4a2a14"; for (const [a, b] of [[-0.3, -0.2], [0.35, 0.1], [-0.05, 0.4]]) { ctx.beginPath(); ctx.arc(cx + a * cr, cy + b * cr, cr * 0.16, 0, 7); ctx.fill(); }
    }
  }
  // Funken steigen auf
  ctx.fillStyle = "#ffb347";
  for (let i = 0; i < 26; i++) { const px = ox + ((i * 97.3) % sw), py = H - (((t * 120 + i * 53) % (H + 40))); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(i + t * 5); ctx.fillRect(px, py, 3, 3); }
  ctx.globalAlpha = 1;
  santa(ctx, X(sim.x), Y(sim.y), sc * FALL.R * 1.7, t, sim.inv > 0);
  // Fortschritt rechts
  const p = Math.min(1, sim.y / sim.depth);
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(W - 14, 70, 6, H - 140);
  ctx.fillStyle = "#ffd23f"; ctx.fillRect(W - 14, 70, 6, (H - 140) * p);
}

export function playFall(seed, mode = "easy") {
  const sim = createFall(seed, mode), hard = sim.mode === "hard";
  return runMini({
    title: hard ? "🔥 Kamin-Sturz – SCHWER!" : "🔥 Kamin-Sturz!",
    hint: hard
      ? "Der Weihnachtsmann saust durch einen engen, rußigen Schacht – schneller, mit Rußklumpen überall. Halte den Finger links oder rechts. <b>Nur ein Herz!</b> Jeder 🍪 ist ein Bonusstern."
      : "Der Weihnachtsmann rutscht durch den Kamin. Halte den Finger links oder rechts, weiche Vorsprüngen und Rußklumpen aus und sammle Kekse – jeder 🍪 ist ein Bonusstern. Drei Treffer, dann ist Schluss!",
    sim, draw,
    control: (inp) => { const { sw, ox } = shaft(innerWidth, innerHeight); return (inp.x * innerWidth - ox) / sw; },
    hud: (s) => `<span>${"❤️".repeat(Math.max(0, s.hearts))}${"🖤".repeat(s.maxHearts - Math.max(0, s.hearts))}</span><span>🍪 ${s.cookies}</span>`,
  });
}
