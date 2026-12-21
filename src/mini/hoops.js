// Basketball-Duell gegen Santa in Seitenansicht: nach hinten ziehen (Steinschleuder), loslassen = Wurf.
// Comic-Zeichnung auf 2D-Canvas, Physik in hoopsim.js
import { createHoops, HOOP, handPos, previewPath } from "./hoopsim.js";
import { runMini, el } from "./overlay.js";

const INK = "#0c0a18";
const flakes = [...Array(70)].map((_, i) => [((i * 7919) % 1000) / 1000, ((i * 104729) % 1000) / 1000, 1.5 + (i % 3)]);
const stars = [...Array(40)].map((_, i) => [((i * 3571) % 1000) / 1000, ((i * 7741) % 1000) / 1000 * 0.45, 1 + (i % 2)]);
const houses = [...Array(9)].map((_, i) => ({ w: 1.6 + ((i * 37) % 10) / 6, h: 2.2 + ((i * 53) % 10) / 4, win: (i * 31) % 4 }));

// Kamera: zeigt Werfer und Korb, Meter → Pixel. spot = Wurfposition (x in Metern); hochkant enger geschnitten
export function hoopView(W, H, spot) {
  const tall = W < H, left = spot - (tall ? 0.75 : 1.3), right = tall ? HOOP.board.x + 0.45 : HOOP.pole.x + 0.5, span = right - left, s = Math.min(W / span, (H * 0.66) / 6);
  const floor = H - Math.max(84, H * 0.13), ox = (W - span * s) / 2 - left * s;
  const P = (x, y) => ({ x: ox + x * s, y: floor - y * s });
  P.s = s; P.floor = floor;
  return P;
}

// Comic-Figur im Profil zum Korb; s = Pixel pro Meter. arm: 0 = unten, 1 = hält den Ball (hand = Bildpunkt), 2 = nachgeworfen
function person(ctx, x, y, s, kind, arm, crouch, t, hand) {
  const santa = kind === "santa", body = santa ? "#d62828" : "#2f9e44", bob = Math.sin(t * 3) * s * 0.01;
  ctx.save(); ctx.translate(x, y); ctx.lineWidth = Math.max(2, s * 0.035); ctx.strokeStyle = INK; ctx.lineJoin = "round";
  const c = crouch * s * 0.18, hip = -s * 0.85 + c, sh = -s * (santa ? 1.42 : 1.48) + c + bob;
  // Beine + Stiefel
  ctx.fillStyle = santa ? "#d62828" : "#e03131";
  for (const k of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(k * s * 0.08, hip); ctx.lineTo(k * s * 0.1 + c * 0.3, -s * 0.42); ctx.lineTo(k * s * 0.08, -s * 0.1);
    ctx.lineWidth = s * 0.13; ctx.strokeStyle = santa ? "#b71c1c" : "#c92a2a"; ctx.stroke();
  }
  ctx.lineWidth = Math.max(2, s * 0.035); ctx.strokeStyle = INK;
  ctx.fillStyle = "#2b1a12"; for (const k of [-1, 1]) { ctx.beginPath(); ctx.roundRect(k * s * 0.08 - s * 0.09, -s * 0.13, s * 0.26, s * 0.13, s * 0.05); ctx.fill(); ctx.stroke(); }
  // Körper
  ctx.fillStyle = body; ctx.beginPath();
  if (santa) ctx.roundRect(-s * 0.3, sh, s * 0.6, hip - sh + s * 0.08, s * 0.24);
  else ctx.roundRect(-s * 0.2, sh, s * 0.4, hip - sh + s * 0.06, s * 0.14);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2b1a12"; ctx.fillRect(santa ? -s * 0.3 : -s * 0.2, hip - s * 0.2, santa ? s * 0.6 : s * 0.4, s * 0.06);
  ctx.fillStyle = "#ffd23f"; ctx.fillRect(-s * 0.05, hip - s * 0.21, s * 0.1, s * 0.08);
  // Kopf
  const hy = sh - s * 0.2;
  ctx.fillStyle = "#f2c9a0"; ctx.beginPath(); ctx.arc(0, hy, s * 0.17, 0, 7); ctx.fill(); ctx.stroke();
  if (!santa) { ctx.beginPath(); ctx.moveTo(-s * 0.15, hy); ctx.lineTo(-s * 0.3, hy - s * 0.1); ctx.lineTo(-s * 0.13, hy + s * 0.05); ctx.fill(); ctx.stroke(); } // Elfenohr
  if (santa) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(s * 0.04, hy + s * 0.08, s * 0.2, s * 0.16, 0, 0, Math.PI); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(s * 0.08, hy - s * 0.03, s * 0.025, 0, 7); ctx.fill();
  // Mütze
  ctx.fillStyle = santa ? "#d62828" : "#2f9e44";
  ctx.beginPath(); ctx.moveTo(-s * 0.18, hy - s * 0.06); ctx.quadraticCurveTo(-s * 0.05, hy - s * 0.5, -s * 0.38, hy - s * 0.42); ctx.lineTo(s * 0.17, hy - s * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-s * 0.39, hy - s * 0.42, s * 0.06, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-s * 0.2, hy - s * 0.14, s * 0.4, s * 0.08, s * 0.04); ctx.fill(); ctx.stroke();
  // Arme: Schulter → Hand, Winkel je nach Pose
  const sy = sh + s * 0.1, len = s * 0.6;
  let ax, ay;
  if (arm === 1 && hand) { ax = hand.x - x; ay = hand.y - y - sy; } // beide Hände am Ball
  else { const a = arm >= 2 ? 0.75 : Math.PI - 0.25 + Math.sin(t * 2) * 0.08; ax = Math.sin(a) * len; ay = -Math.cos(a) * len; } // 0 = nach oben
  ctx.strokeStyle = santa ? "#b71c1c" : "#237032"; ctx.lineWidth = s * 0.11; ctx.lineCap = "round";
  for (const k of arm === 1 ? [-0.06, 0.06] : [0]) {
    ctx.beginPath(); ctx.moveTo(k * s, sy); ctx.lineTo(ax * 0.92 + k * s * 0.5, sy + ay * 0.92); ctx.stroke();
  }
  ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, s * 0.03);
  ctx.beginPath(); ctx.arc(ax, sy + ay, s * 0.06, 0, 7); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function ball(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = "#f07a1c"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 1.25, 0, r * 0.8, -0.9, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 1.25, 0, r * 0.8, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.3, 0, 7); ctx.fill();
  ctx.restore();
}

// Netz: Fäden vom Ring nach unten, der Ball drückt sie zur Seite, nach einem Korb schwingt es
function net(ctx, P, b, t) {
  const R = HOOP.rim, n = 7, depth = 0.45, s = P.s;
  const sway = Math.sin(t * 22) * 0.04 * b.net;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, top = -R.r + 2 * R.r * u, row = [];
    for (let j = 0; j <= 4; j++) {
      const v = j / 4; let x = top * (1 - 0.42 * v) + sway * v, y = R.y - depth * v;
      const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy), push = HOOP.ballR + 0.03;
      if (d < push && d > 1e-6) { x = b.x + dx / d * push; y = b.y + dy / d * push * 0.6 + (y - b.y) * 0.4; }
      row.push(P(x, y));
    }
    pts.push(row);
  }
  ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.lineWidth = Math.max(1, s * 0.018);
  for (const row of pts) { ctx.beginPath(); row.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); }
  for (let j = 1; j <= 4; j++) for (let i = 0; i < n; i++) {
    const a = pts[i][j], c = pts[i + 1][j - 1], d = pts[i][j - 1], e = pts[i + 1][j];
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.moveTo(c.x, c.y); ctx.lineTo(a.x, a.y); ctx.stroke();
  }
}

const anim = { left: null, last: 0, pops: [], lastLog: 0 };
function draw(ctx, W, H, sim, t) {
  const C = HOOP, dt = Math.min(0.05, Math.max(0, t - anim.last)); anim.last = t;
  const want = C.spots[sim.mode].x;
  if (anim.left == null) anim.left = want;
  anim.left += (want - anim.left) * Math.min(1, dt * 5);
  const P = hoopView(W, H, anim.left), s = P.s, F = P.floor;
  // Nachthimmel mit Mond und Sternen
  const sky = ctx.createLinearGradient(0, 0, 0, F); sky.addColorStop(0, "#0a1030"); sky.addColorStop(0.7, "#24366e"); sky.addColorStop(1, "#3c5590");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  for (const [sx, sy, sz] of stars) { ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 2 + sx * 30)})`; ctx.fillRect(sx * W, sy * H, sz, sz); }
  ctx.fillStyle = "#fff6d0"; ctx.beginPath(); ctx.arc(W * 0.82, H * 0.24, Math.min(W, H) * 0.05, 0, 7); ctx.fill();
  ctx.fillStyle = "#24366e"; ctx.beginPath(); ctx.arc(W * 0.82 + Math.min(W, H) * 0.02, H * 0.24 - Math.min(W, H) * 0.012, Math.min(W, H) * 0.045, 0, 7); ctx.fill();
  // Häuser am Horizont (eigener, langsamer Maßstab)
  const hs = s * 0.55;
  let hx = -s * 0.5 - (anim.left + 8) * s * 0.3;
  for (let i = 0; hx < W; i++) {
    const h = houses[i % houses.length], w = h.w * hs, hh = h.h * hs, base = F - s * 0.9;
    ctx.fillStyle = "#1a2550"; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillRect(hx, base - hh, w, hh);
    ctx.beginPath(); ctx.moveTo(hx - w * 0.08, base - hh); ctx.lineTo(hx + w / 2, base - hh - w * 0.45); ctx.lineTo(hx + w * 1.08, base - hh); ctx.closePath();
    ctx.fillStyle = "#eef3ff"; ctx.fill();
    ctx.fillStyle = "#ffd76a";
    for (let k = 0; k < 2; k++) if ((h.win + k + i) % 3) ctx.fillRect(hx + w * (0.2 + k * 0.4), base - hh * 0.65, w * 0.2, hh * 0.22);
    hx += w + hs * 0.6;
  }
  // Schneewall hinter dem Platz mit Lichterkette
  const wallY = F - s * 0.9;
  ctx.fillStyle = "#dfe7f5"; ctx.beginPath(); ctx.moveTo(0, wallY);
  for (let x = 0; x <= W + 40; x += 40) ctx.quadraticCurveTo(x + 20, wallY - 12, x + 40, wallY);
  ctx.lineTo(W, F); ctx.lineTo(0, F); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 16; i++) {
    const lx = (i + 0.5) * W / 16; ctx.fillStyle = ["#ff4d5e", "#ffd23f", "#5be37d", "#62b6ff"][i % 4];
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 4 + i); ctx.beginPath(); ctx.arc(lx, wallY - 4 + Math.sin(i * 1.7) * 3, 4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Platz: Belag, Linien, Markierungen für Freiwurf und Dreier
  ctx.fillStyle = "#4a5a86"; ctx.fillRect(0, F, W, H - F);
  ctx.fillStyle = "#eef3ff"; ctx.fillRect(0, F + s * 0.25, W, H - F);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, F); ctx.lineTo(W, F); ctx.stroke();
  ctx.font = `800 ${Math.max(10, Math.round(s * 0.2))}px system-ui,sans-serif`; ctx.textAlign = "center";
  for (const [m, label] of [["free", "1"], ["three", "3"]]) {
    const p = P(C.spots[m].x, 0), on = sim.mode === m;
    ctx.fillStyle = on ? "#ffd23f" : "rgba(255,255,255,.75)"; ctx.fillRect(p.x - s * 0.03, F, s * 0.06, s * 0.25);
    ctx.fillStyle = on ? "#ffd23f" : "rgba(255,255,255,.8)"; ctx.fillText(label, p.x, F + s * 0.25 + Math.max(12, s * 0.24));
  }
  // Mast, Arm, Brett
  const B = C.board, po = P(C.pole.x, 0), pt = P(C.pole.x, B.y0 + 0.2);
  ctx.fillStyle = "#555c70"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.rect(po.x, pt.y, s * 0.15, po.y - pt.y); ctx.fill(); ctx.stroke();
  const a0 = P(B.x + B.w, B.y0 + 0.35), a1 = P(C.pole.x, B.y0 + 0.2);
  ctx.lineWidth = s * 0.06; ctx.strokeStyle = "#3a4052"; ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
  ctx.fillStyle = "#e8edf7"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  const bt = P(B.x, B.y1), bb = P(B.x + B.w, B.y0);
  ctx.beginPath(); ctx.rect(bt.x, bt.y, bb.x - bt.x, bb.y - bt.y); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#d62828"; const sq = P(B.x - 0.005, C.rim.y + 0.45); ctx.fillRect(sq.x, sq.y, Math.max(2, s * 0.02), s * 0.45);
  // Ring: hintere Hälfte, Ball, Netz, vordere Hälfte
  const b = sim.ball, rl = P(-C.rim.r - C.rim.tube, C.rim.y), rr = P(C.rim.r + C.rim.tube, C.rim.y), rc = P(0, C.rim.y);
  const rh = Math.max(3, s * 0.05), rimW = Math.max(3, s * 0.045);
  ctx.strokeStyle = "#e85d04"; ctx.lineWidth = rimW;
  ctx.beginPath(); ctx.ellipse(rc.x, rc.y, (rr.x - rl.x) / 2, rh, 0, Math.PI, 2 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(rr.x, rr.y); ctx.lineTo(P(B.x, C.rim.y).x, rr.y); ctx.stroke(); // Halterung
  // Ball (mit Schatten auf dem Boden)
  const bp = P(b.x, b.y), sh = P(b.x, 0), br = Math.max(6, C.ballR * s), hgt = Math.max(0, b.y);
  ctx.fillStyle = `rgba(10,15,40,${0.35 / (1 + hgt * 0.4)})`; ctx.beginPath(); ctx.ellipse(sh.x, sh.y + 2, br * (1.2 + hgt * 0.1), br * 0.3, 0, 0, 7); ctx.fill();
  // Werfer: wer dran ist, steht an der Linie; der andere wartet dahinter
  const spot = C.spots[sim.mode].x, shooter = sim.turn === "you" ? "elf" : "santa", waiter = sim.turn === "you" ? "santa" : "elf";
  // der Wartende steht etwas weiter hinten im Bild (kleiner, tiefer im Schnee)
  const wp = P(spot + (W < H ? 1.1 : -0.85), 0.32); ctx.globalAlpha = 0.85; person(ctx, wp.x, wp.y, s * 0.72, waiter, 0, 0, t + 1); ctx.globalAlpha = 1;
  const pull = sim.aim ? Math.min(1, Math.hypot(sim.aim.dx, sim.aim.dy) / C.maxPull) : 0;
  const thrown = sim.phase !== "aim", jump = thrown && sim.phaseT < 0.5 ? Math.sin(Math.min(1, sim.phaseT / 0.5) * Math.PI) * 0.3 : 0;
  const sp = P(spot, jump), hp = P(handPos(sim.mode).x - 0.05, handPos(sim.mode).y - 0.05 - pull * 0.15);
  person(ctx, sp.x, sp.y, s * (shooter === "elf" ? 0.86 : 0.92), shooter, thrown ? (sim.phaseT < 0.7 || sim.phase === "fly" ? 2 : 0) : 1, thrown ? 0 : pull, t, hp);
  if (sim.phase === "aim") ball(ctx, hp.x, hp.y, br, 0);
  else ball(ctx, bp.x, bp.y, br, -b.rot);
  net(ctx, P, sim.phase === "aim" ? { x: 9, y: 9, net: 0 } : b, t);
  ctx.strokeStyle = "#e85d04"; ctx.lineWidth = rimW;
  ctx.beginPath(); ctx.ellipse(rc.x, rc.y, (rr.x - rl.x) / 2, rh, 0, 0, Math.PI); ctx.stroke();
  // Zielen: Vorschau-Punkte und Kraftanzeige
  if (sim.aim && sim.phase === "aim" && sim.turn === "you") {
    const path = previewPath(sim.mode, sim.aim);
    path.forEach((q, i) => {
      const p = P(q.x, q.y); ctx.globalAlpha = 1 - i / (path.length + 1);
      ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, br * 0.5), 0, 7); ctx.fill(); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.arc(hp.x, hp.y, br + 12, -Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = pull > 0.9 ? "#ff4d5e" : "#ffd23f"; ctx.beginPath(); ctx.arc(hp.x, hp.y, br + 12, -Math.PI / 2, -Math.PI / 2 + pull * Math.PI * 2); ctx.stroke();
  }
  // Schnee
  ctx.fillStyle = "rgba(255,255,255,.85)";
  for (const [fx, fy, fz] of flakes) ctx.fillRect((fx * W + Math.sin(t + fy * 9) * 20 + W) % W, (fy * H + t * 35 * fz) % H, fz, fz);
  // Punkte-Popups am Korb
  if (sim.log.length > anim.lastLog) {
    anim.lastLog = sim.log.length; const L = sim.last;
    if (L.scored) anim.pops.push({ t, txt: L.swish ? "Swish!" : L.bank ? "Übers Brett!" : `+${L.pts}`, col: L.who === "you" ? "#ffd23f" : "#ff8a8a" });
  } else if (sim.log.length < anim.lastLog) anim.lastLog = sim.log.length;
  ctx.textAlign = "center"; ctx.lineWidth = 5; ctx.strokeStyle = INK;
  anim.pops = anim.pops.filter((p) => t - p.t < 1.2);
  for (const p of anim.pops) {
    const k = (t - p.t) / 1.2, q = P(0, C.rim.y + 0.7 + k * 0.8);
    ctx.globalAlpha = 1 - k; ctx.font = `900 ${Math.round(24 + 10 * Math.min(1, k * 4))}px system-ui,sans-serif`;
    const px = Math.min(W - ctx.measureText(p.txt).width / 2 - 10, q.x);
    ctx.fillStyle = p.col; ctx.strokeText(p.txt, px, q.y); ctx.fillText(p.txt, px, q.y);
  }
  ctx.globalAlpha = 1;
  // Hinweise
  ctx.font = "900 26px system-ui,sans-serif";
  const say = (txt, y, col) => { ctx.fillStyle = col; ctx.strokeText(txt, W / 2, y); ctx.fillText(txt, W / 2, y); };
  const L = sim.last, kind = sim.mode === "three" ? "Dreier" : "Freiwurf";
  if (sim.phase === "pause" && L) {
    say(L.scored ? (L.who === "you" ? `Korb! +${L.pts}` : `Santa trifft: +${L.pts}`) : (L.who === "you" ? "Daneben!" : "Santa verfehlt!"), H * 0.16, L.scored ? "#ffd23f" : "#fff");
    if (L.who === "you" && L.scored && sim.streak >= 3) { ctx.font = "800 18px system-ui,sans-serif"; say(`🔥 ${sim.streak} in Folge`, H * 0.16 + 28, "#ffb347"); }
  } else if (sim.turn === "santa") say(`Santa wirft: ${kind} …`, H * 0.16, "#fff");
  else if (sim.phase === "aim" && !sim.aim) {
    ctx.font = "800 18px system-ui,sans-serif"; ctx.lineWidth = 4;
    say(sim.shotsYou ? `${kind}: ziehen und loslassen` : "Nach hinten ziehen, loslassen = Wurf!", H * 0.13, "#fff");
    // Hand zeigt die Zugrichtung (nach links unten)
    const hp = P(handPos(sim.mode).x, handPos(sim.mode).y), a = (Math.sin(t * 3) + 1) * 0.5;
    ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 4; ctx.lineCap = "round";
    const ex = hp.x - 26 - a * 34, ey = hp.y + 26 + a * 34;
    ctx.beginPath(); ctx.moveTo(hp.x - 14, hp.y + 14); ctx.lineTo(ex, ey); ctx.moveTo(ex, ey); ctx.lineTo(ex + 14, ey); ctx.moveTo(ex, ey); ctx.lineTo(ex, ey - 14); ctx.stroke();
  }
}

const CSS = `
#mini .modes{position:absolute;left:0;right:0;bottom:max(14px,env(safe-area-inset-bottom));display:flex;gap:10px;justify-content:center;pointer-events:none}
#mini .modes button{pointer-events:auto;font:800 16px/1.15 system-ui,sans-serif;padding:9px 14px;border-radius:14px;border:3px solid #2b1a12;background:#e9e1d2;color:#2b1a12;box-shadow:0 4px 0 #2b1a12;min-width:132px}
#mini .modes button small{display:block;font-weight:600;font-size:12px}
#mini .modes button.on{background:#ffd23f}
#mini .modes.off{visibility:hidden}`;

// Zugweg aus der Eingabe: in Bildschirmhöhen, vom Startpunkt weg nach hinten (links/unten) = Wurf nach vorn/oben
export const pullOf = (inp, W, H) => ({ dx: (inp.x0 - inp.x) * W / H, dy: inp.y - inp.y0 });

export function playHoops(seed, opts = {}) {
  const sim = createHoops(seed, opts);
  let shot = null, bar = null, dragging = false;
  const pick = {};
  anim.left = null; anim.pops = []; anim.lastLog = 0;
  return runMini({
    title: "🏀 Korbwurf gegen Santa",
    hint: `Ihr werft abwechselnd, jeder ${HOOP.shots}-mal. Vor jedem Wurf wählst du: <b>Freiwurf</b> (1 Punkt) oder <b>Dreier</b> (3 Punkte, weiter weg, kürzere Vorschau). Santa mischt beides.<br>Irgendwo antippen, <b>nach hinten ziehen</b> wie eine Steinschleuder und loslassen. Richtung = Winkel, Länge = Kraft. Die Punkte zeigen den Anfang der Flugbahn.<br><small>1★ ab 3 Punkten · 2★ ab 6 · 3★ ab 9 · 4★ wenn du Santa schlägst</small>`,
    sim, draw,
    setup: (L) => {
      const st = el("style"); st.textContent = CSS; L.root.appendChild(st);
      bar = el("div", "modes off");
      for (const [m, label, sub] of [["free", "Freiwurf", "1 Punkt"], ["three", "Dreier", "3 Punkte · schwer"]]) {
        const b = el("button", "", `${label}<small>${sub}</small>`); b.dataset.mode = m;
        // eigener Knopf: kein Wurf, keine Zieh-Erkennung
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("pointerup", (e) => e.stopPropagation());
        b.onclick = (e) => { e.stopPropagation(); sim.choose(m); };
        pick[m] = b; bar.appendChild(b);
      }
      L.root.appendChild(bar);
    },
    onInput: () => { dragging = sim.turn === "you" && sim.phase === "aim"; },
    onRelease: (inp) => { if (dragging) shot = pullOf(inp, innerWidth, innerHeight); dragging = false; sim.aim = null; },
    onCancel: () => { dragging = false; sim.aim = null; },
    control: (inp, s) => {
      if (dragging && inp.down && s.turn === "you" && s.phase === "aim") {
        const p = pullOf(inp, innerWidth, innerHeight);
        s.aim = Math.hypot(p.dx, p.dy) >= HOOP.minPull ? p : null;
      }
      const v = s.turn === "you" && s.phase === "aim" ? shot : null; shot = null; return v;
    },
    hud: (s) => {
      const mine = s.turn === "you" && s.phase === "aim" && s.status === "run" && !s.aim && !document.querySelector("#mini .card");
      bar.classList.toggle("off", !mine);
      for (const m in pick) pick[m].classList.toggle("on", s.mode === m && s.turn === "you");
      return `<span>Du ${s.you}</span><span>🏀 ${Math.min(HOOP.shots, Math.max(s.shotsYou, s.shotsSanta))}/${HOOP.shots}</span><span>🎅 ${s.santa}</span>`;
    },
  });
}
