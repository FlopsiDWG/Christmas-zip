// Rudolphs Nachtflug: flatternd durch die Schornsteine – Comic-Zeichnung auf 2D-Canvas
import { createFlight, gapAt, FLIGHT } from "./flightsim.js";
import { runMini } from "./overlay.js";

const INK = "#0c0a18";
const stars = [...Array(90)].map((_, i) => [((i * 7919) % 1000) / 1000, ((i * 104729) % 1000) / 1000 * 0.75, 0.6 + (i % 3) * 0.5]);

function rudolph(ctx, x, y, s, t, vy, dead) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(dead ? 0.9 : Math.max(-0.5, Math.min(0.7, vy * 0.6)));
  const leg = Math.sin(t * 18) * 0.5;
  ctx.lineWidth = 3; ctx.strokeStyle = INK;
  for (const [lx, ph] of [[-0.5, 0], [-0.25, 1], [0.35, 2], [0.6, 3]]) { // Beine galoppieren
    ctx.save(); ctx.translate(lx * s, s * 0.35); ctx.rotate(Math.sin(t * 18 + ph) * 0.6);
    ctx.fillStyle = "#5b3418"; ctx.beginPath(); ctx.roundRect(-s * 0.08, 0, s * 0.16, s * 0.55, s * 0.06); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  ctx.fillStyle = "#8b5a2b"; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.85, s * 0.48, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#e9cfa5"; ctx.beginPath(); ctx.ellipse(s * 0.1, s * 0.15, s * 0.5, s * 0.25, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(-s * 0.88, -s * 0.12 + leg * 3, s * 0.16, s * 0.12, 0, 0, 7); ctx.fill(); ctx.stroke(); // Schwänzchen
  // Kopf
  ctx.save(); ctx.translate(s * 0.82, -s * 0.48);
  ctx.strokeStyle = "#6b4423"; ctx.lineWidth = s * 0.09; ctx.lineCap = "round";
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-s * 0.1 * k, -s * 0.3); ctx.lineTo(-s * 0.25 + k * s * 0.15, -s * 0.85); ctx.lineTo(-s * 0.45 + k * s * 0.1, -s * 1.0); ctx.moveTo(-s * 0.2 + k * s * 0.13, -s * 0.65); ctx.lineTo(s * 0.08 + k * s * 0.1, -s * 0.85); ctx.stroke(); }
  ctx.lineWidth = 3; ctx.strokeStyle = INK;
  ctx.fillStyle = "#8b5a2b"; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.42, s * 0.36, 0.2, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#e9cfa5"; ctx.beginPath(); ctx.ellipse(s * 0.3, s * 0.12, s * 0.26, s * 0.2, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s * 0.08, -s * 0.12, s * 0.12, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(s * 0.12, -s * 0.12, s * 0.06, 0, 7); ctx.fill();
  const ng = ctx.createRadialGradient(s * 0.55, s * 0.08, 1, s * 0.55, s * 0.08, s * (0.9 + 0.2 * Math.sin(t * 9)));
  ng.addColorStop(0, "rgba(255,60,70,.85)"); ng.addColorStop(1, "rgba(255,40,60,0)");
  ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(s * 0.55, s * 0.08, s * 1.1, 0, 7); ctx.fill();
  ctx.fillStyle = "#ff2a3a"; ctx.beginPath(); ctx.arc(s * 0.55, s * 0.08, s * 0.14, 0, 7); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function chimney(ctx, x, w, top, H) { // H: unterer Bildschirmrand (in Spielfeld-Koordinaten)
  ctx.fillStyle = "#a3402f"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillRect(x, top, w, H - top); ctx.strokeRect(x, top, w, H - top + 5);
  ctx.strokeStyle = "rgba(40,10,8,.55)"; ctx.lineWidth = 2;
  for (let yy = top + 14, r = 0; yy < H; yy += 14, r++) {
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
    for (let xx = x + (r & 1 ? w / 4 : w / 2); xx < x + w; xx += w / 2) { ctx.beginPath(); ctx.moveTo(xx, yy - 14); ctx.lineTo(xx, yy); ctx.stroke(); }
  }
  ctx.fillStyle = "#7a2c20"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x - 6, top - 4, w + 12, 18, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(x + w / 2, top - 4, w / 2 + 8, 9, 0, Math.PI, 0); ctx.fill(); ctx.stroke(); // Schneehaube
}
function upper(ctx, x, w, bot, ice, t, y0 = -10) { // y0: oberer Bildschirmrand
  if (ice) { // Eiszapfen an einem Eisbalken
    ctx.fillStyle = "#cfefff"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillRect(x - 4, y0, w + 8, bot - 18 - y0); ctx.strokeRect(x - 4, y0, w + 8, bot - 18 - y0);
    for (let k = 0; k < 4; k++) {
      const ix = x - 4 + k * (w + 8) / 4, len = 18 + ((k * 7) % 3) * 6 + Math.sin(t * 6 + k) * 2;
      ctx.fillStyle = k % 2 ? "#a8dcff" : "#e6f7ff"; ctx.beginPath(); ctx.moveTo(ix, bot - 18); ctx.lineTo(ix + (w + 8) / 4, bot - 18); ctx.lineTo(ix + (w + 8) / 8, bot - 18 + len); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else { // dunkle Sturmwolke
    ctx.fillStyle = "#3b4466"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillRect(x, y0, w, bot - 14 - y0);
    ctx.beginPath();
    for (let k = 0; k <= 3; k++) ctx.arc(x + k * w / 3, bot - 14, w / 4.2, 0, Math.PI);
    ctx.fill(); ctx.strokeRect(x, y0, w, bot - 4 - y0);
  }
}

// Sichtbare Breite in Welteinheiten: hochkant wird herausgezoomt, damit der nächste Schornstein früh zu sehen ist
// (Abstand FLIGHT.spacing = 0,62). Das Spielfeld (y 0..1) steht dann mittig, darüber Himmel, darunter Dächer.
export const VIEW = 1.0;
export function flightView(W, H) { const sc = Math.min(H, W / VIEW); return { sc, oy: (H - sc) / 2 }; }

function draw(ctx, W, H, sim, t) {
  const { sc, oy } = flightView(W, H), X = (x) => x * sc, Y = (y) => oy + y * sc, bottom = oy + sc;
  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#070b26"); sky.addColorStop(0.7, "#1b2a5e"); sky.addColorStop(1, "#33467e");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  for (const [sx, sy, sz] of stars) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + sx * 40); ctx.fillStyle = "#fff8d8"; ctx.fillRect(((sx * W * 1.6 - sim.scroll * sc * 0.05) % W + W) % W, sy * H, sz, sz); }
  ctx.globalAlpha = 1;
  const mx = W * 0.78, my = oy + sc * 0.14;
  const mg = ctx.createRadialGradient(mx, my, 5, mx, my, sc * 0.12); mg.addColorStop(0, "rgba(255,244,200,.5)"); mg.addColorStop(1, "rgba(255,244,200,0)");
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff4c9"; ctx.beginPath(); ctx.arc(mx, my, sc * 0.045, 0, 7); ctx.fill();
  // ferne Dächer (Parallax) am unteren Rand des Spielfelds, darunter verschneite Dächer bis zum Bildschirmrand
  ctx.fillStyle = "#18214a";
  const off = (sim.scroll * sc * 0.3) % 120;
  for (let x = -off - 120; x < W + 120; x += 120) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x, Y(0.86)); ctx.lineTo(x + 60, Y(0.8)); ctx.lineTo(x + 120, Y(0.86)); ctx.lineTo(x + 120, H); ctx.fill(); ctx.fillStyle = "#ffd977"; ctx.fillRect(x + 50, Y(0.88), 12, 14); ctx.fillStyle = "#18214a"; }
  if (H - bottom > 4) {
    const off2 = (sim.scroll * sc) % 90;
    ctx.fillStyle = "#0e1534"; ctx.fillRect(0, bottom, W, H - bottom);
    ctx.fillStyle = "#eef4ff"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (let x = -off2 - 90; x < W + 90; x += 90) { ctx.beginPath(); ctx.moveTo(x, bottom + 26); ctx.lineTo(x + 45, bottom + 4); ctx.lineTo(x + 90, bottom + 26); ctx.lineTo(x + 90, bottom + 36); ctx.lineTo(x, bottom + 36); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  if (oy > 4) { // Wolkendecke: hier oben ist Schluss
    const off3 = (sim.scroll * sc * 0.6) % 70;
    ctx.fillStyle = "#2c3558"; ctx.fillRect(0, 0, W, oy - 10);
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = -off3 - 70; x < W + 70; x += 70) ctx.arc(x + 35, oy - 12, 30, 0, Math.PI);
    ctx.fill(); ctx.stroke();
  }
  ctx.save(); ctx.translate(0, oy);
  for (const o of sim.obs) {
    const x = X(o.x); if (x > W + 50 || x + X(o.w) < -50) continue;
    const c = gapAt(o, sim.t);
    upper(ctx, x, X(o.w), c * sc - o.gh / 2 * sc + 14, o.ice, t, -oy - 10);
    chimney(ctx, x, X(o.w), (c + o.gh / 2) * sc, H - oy);
    ctx.fillStyle = "rgba(220,220,235,.35)"; // Rauch
    for (let k = 0; k < 3; k++) { const p = (t * 0.7 + k / 3) % 1; ctx.beginPath(); ctx.arc(x + X(o.w) / 2 + p * 20, (c + o.gh / 2) * sc - 10 - p * 40, 6 + p * 12, 0, 7); ctx.fill(); }
  }
  // Bonus-Schneeflocken (einsammeln = Bonusstern)
  for (const f of sim.flakes) {
    if (f.got) continue;
    const x = X(f.x), y = f.y * sc + Math.sin(t * 3 + f.x * 9) * 4; if (x < -30 || x > W + 30) continue;
    const r = sc * 0.03;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 1.5);
    ctx.shadowColor = "#bfe6ff"; ctx.shadowBlur = 12;
    ctx.strokeStyle = "#e8f6ff"; ctx.lineWidth = Math.max(2, r * 0.22); ctx.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r);
      ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.28, -r * 0.8); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.28, -r * 0.8); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  // Schneeflocken
  ctx.fillStyle = "rgba(255,255,255,.8)";
  for (let i = 0; i < 40; i++) { const fx = ((i * 131 - t * 60 - sim.scroll * sc) % W + W) % W, fy = ((i * 97 + t * 50) % H); ctx.fillRect(fx, fy, 2.5, 2.5); }
  rudolph(ctx, X(FLIGHT.X), Y(sim.y), sc * FLIGHT.r * 1.25, t, sim.vy, sim.status === "lost");
  if (!sim.started) { ctx.fillStyle = "#fff"; ctx.font = "900 22px system-ui"; ctx.textAlign = "center"; ctx.fillText("Tippen = flattern!", W / 2, Y(0.62)); }
}

// free: Bonusflug nach dem schweren Kamin – ohne Einsatz
export function playFlight(seed, stake, free = false) {
  const sim = createFlight(seed, stake);
  let seen = 0;
  return runMini({
    title: free ? "🦌 Bonusflug mit Rudolph!" : `🦌 Nachtflug · Einsatz ${"★".repeat(stake)}`,
    hint: `Tippe, damit Rudolph flattert. Durch ${sim.obs.length} Schornsteine – nichts berühren, nicht zu hoch, nicht zu tief! Sammle ❄ – jede Schneeflocke ist ein Bonusstern, wenn du ankommst.${stake === 3 ? " Achtung: die Eiszapfen wackeln." : ""}${free ? " Kein Einsatz: Absturz kostet nichts." : ""}`,
    sim, draw,
    control: (inp) => { const f = inp.taps > seen; seen = inp.taps; return f; },
    hud: (s) => `<span>🏠 ${s.passed} / ${s.obs.length}</span><span>❄ ${s.got}</span><span>${free ? "🎁" : "★".repeat(stake)}</span>`,
  });
}
