// Basketball-Duell gegen Santa: nach oben wischen = werfen. Comic-Zeichnung auf 2D-Canvas, Physik in hoopsim.js
import { createHoops, HOOP } from "./hoopsim.js";
import { runMini, el } from "./overlay.js";

const INK = "#0c0a18";
const flakes = [...Array(60)].map((_, i) => [((i * 7919) % 1000) / 1000, ((i * 104729) % 1000) / 1000, 1.5 + (i % 3)]);

// Kamera 2,2 m hinter dem Werfer (fährt beim Dreier mit zurück); einfache Zentralprojektion (Meter → Pixel)
export function hoopView(W, H, handZ = 0) {
  const f = Math.min(H * 0.9, W * 1.9), cam = { y: 1.6 + Math.max(0, -handZ) * 0.12, z: handZ - 2.2 }, hor = H * 0.58;
  return (x, y, z) => { const d = Math.max(0.3, z - cam.z), k = f / d; return { x: W / 2 + x * k, y: hor - (y - cam.y) * k, k }; };
}

function santa(ctx, x, y, s, t, throwing) {
  ctx.save(); ctx.translate(x, y); ctx.lineWidth = 3; ctx.strokeStyle = INK;
  const bob = Math.sin(t * 3) * s * 0.03;
  ctx.fillStyle = "#2b1a12"; for (const k of [-1, 1]) { ctx.beginPath(); ctx.roundRect(k * s * 0.22 - s * 0.14, -s * 0.05, s * 0.28, s * 0.16, 6); ctx.fill(); ctx.stroke(); } // Stiefel
  ctx.fillStyle = "#d62828"; ctx.beginPath(); ctx.roundRect(-s * 0.42, -s * 0.95 + bob, s * 0.84, s * 0.92, s * 0.3); ctx.fill(); ctx.stroke(); // Bauch
  ctx.fillStyle = "#2b1a12"; ctx.fillRect(-s * 0.42, -s * 0.42 + bob, s * 0.84, s * 0.1);
  ctx.fillStyle = "#ffd23f"; ctx.fillRect(-s * 0.08, -s * 0.43 + bob, s * 0.16, s * 0.12);
  const arm = throwing ? -2.4 : -0.5 + Math.sin(t * 2) * 0.15; // Wurfarm
  ctx.save(); ctx.translate(s * 0.36, -s * 0.78 + bob); ctx.rotate(arm);
  ctx.fillStyle = "#d62828"; ctx.beginPath(); ctx.roundRect(-s * 0.09, 0, s * 0.18, s * 0.5, s * 0.08); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, s * 0.52, s * 0.1, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = "#f2c9a0"; ctx.beginPath(); ctx.arc(0, -s * 1.12 + bob, s * 0.26, 0, 7); ctx.fill(); ctx.stroke(); // Kopf
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(0, -s * 0.98 + bob, s * 0.3, s * 0.2, 0, 0, Math.PI); ctx.fill(); ctx.stroke(); // Bart
  ctx.fillStyle = INK; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * s * 0.09, -s * 1.16 + bob, s * 0.035, 0, 7); ctx.fill(); }
  ctx.fillStyle = "#d62828"; ctx.beginPath(); ctx.moveTo(-s * 0.28, -s * 1.22 + bob); ctx.quadraticCurveTo(0, -s * 1.75 + bob, s * 0.38, -s * 1.5 + bob); ctx.lineTo(s * 0.26, -s * 1.22 + bob); ctx.closePath(); ctx.fill(); ctx.stroke(); // Mütze
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s * 0.4, -s * 1.5 + bob, s * 0.09, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-s * 0.32, -s * 1.3 + bob, s * 0.64, s * 0.12, 6); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function ball(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = "#f07a1c"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 1.25, 0, r * 0.8, -0.9, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 1.25, 0, r * 0.8, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  ctx.restore();
}

let camZ = 0, lastT = 0;
function draw(ctx, W, H, sim, t) {
  const C = HOOP, want = C.spots[sim.mode].z;
  camZ += (want - camZ) * Math.min(1, Math.max(0, t - lastT) * 6); lastT = t;
  if (sim.phase === "fly") camZ = camZ * 0.9 + want * 0.1;
  const P = hoopView(W, H, camZ);
  // Nachthimmel, verschneite Hauswand, Boden
  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#0a1030"); sky.addColorStop(0.55, "#22336b"); sky.addColorStop(1, "#33467e");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const wall = P(0, 0, C.board.z + 1.2), wallTop = P(0, 5.2, C.board.z + 1.2);
  ctx.fillStyle = "#7a2c20"; ctx.fillRect(0, wallTop.y, W, wall.y - wallTop.y);
  ctx.strokeStyle = "rgba(40,10,8,.5)"; ctx.lineWidth = 2;
  const bh = Math.max(8, 0.25 * wall.k);
  for (let yy = wallTop.y + bh, r = 0; yy < wall.y; yy += bh, r++) {
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
    for (let xx = (r & 1) * bh; xx < W; xx += bh * 2) { ctx.beginPath(); ctx.moveTo(xx, yy - bh); ctx.lineTo(xx, yy); ctx.stroke(); }
  }
  ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = 3; // Schneekante
  ctx.beginPath(); ctx.moveTo(0, wallTop.y + 6); for (let x = 0; x <= W + 30; x += 30) ctx.quadraticCurveTo(x + 15, wallTop.y - 10, x + 30, wallTop.y + 6); ctx.lineTo(W, wallTop.y - 2); ctx.lineTo(0, wallTop.y - 2); ctx.fill();
  // Lichterkette
  for (let i = 0; i < 14; i++) { const lx = (i + 0.5) * W / 14; ctx.fillStyle = ["#ff4d5e", "#ffd23f", "#5be37d", "#62b6ff"][i % 4]; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4 + i); ctx.beginPath(); ctx.arc(lx, wallTop.y + 14 + Math.sin(i) * 4, 4, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#e9eef8"; ctx.fillRect(0, wall.y, W, H - wall.y); // verschneiter Platz
  const ln = (a, b) => { const p = P(...a), q = P(...b); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); };
  ctx.strokeStyle = "#c33"; ctx.lineWidth = 3; ln([-1.8, 0, 0.3], [1.8, 0, 0.3]); ln([-1.8, 0, 0.3], [-1.8, 0, 5.8]); ln([1.8, 0, 0.3], [1.8, 0, 5.8]);
  // Dreierlinie: Bogen mit 6,75 m um den Korb
  ctx.beginPath();
  for (let a = -1.25, first = true; a <= 1.25; a += 0.05, first = false) {
    const p = P(Math.sin(a) * 6.75, 0, C.rim.z - Math.cos(a) * 6.75 + 0.3);
    if (first) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  // Mast + Brett
  const B = C.board, tl = P(-B.w / 2, B.y1, B.z), br = P(B.w / 2, B.y0, B.z);
  const m0 = P(0, 0, B.z + 0.4), m1 = P(0, B.y0 + 0.1, B.z + 0.4);
  ctx.fillStyle = "#555c70"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillRect(m0.x - m0.k * 0.06, m1.y, m0.k * 0.12, m0.y - m1.y); ctx.strokeRect(m0.x - m0.k * 0.06, m1.y, m0.k * 0.12, m0.y - m1.y);
  const b = sim.ball, behind = b.z > B.z;
  const drawBall = () => {
    const p = P(b.x, b.y, b.z), sh = P(b.x, 0, b.z);
    ctx.fillStyle = "rgba(20,25,50,.25)"; ctx.beginPath(); ctx.ellipse(sh.x, sh.y, C.ballR * sh.k * 1.1, C.ballR * sh.k * 0.35, 0, 0, 7); ctx.fill();
    ball(ctx, p.x, p.y, C.ballR * p.k, sim.phase === "fly" ? sim.phaseT * 9 : 0);
  };
  if (behind) drawBall();
  ctx.fillStyle = "rgba(255,255,255,.94)"; ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y); ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  const s0 = P(-0.3, C.rim.y + 0.45, B.z), s1 = P(0.3, C.rim.y + 0.02, B.z);
  ctx.strokeStyle = "#d62828"; ctx.lineWidth = 3; ctx.strokeRect(s0.x, s0.y, s1.x - s0.x, s1.y - s0.y);
  // Ring (hintere Hälfte), Ball, vordere Hälfte + Netz
  const rc = P(C.rim.x, C.rim.y, C.rim.z), rw = C.rimR * rc.k, rh = rw * 0.28;
  ctx.strokeStyle = "#e85d04"; ctx.lineWidth = Math.max(3, rw * 0.09);
  ctx.beginPath(); ctx.ellipse(rc.x, rc.y, rw, rh, 0, Math.PI, 2 * Math.PI); ctx.stroke();
  if (!behind) drawBall();
  ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1.5;
  const swing = sim.scored && sim.phase !== "aim" ? Math.sin(t * 25) * 0.08 : 0;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (i / 8), x0 = rc.x + Math.cos(a) * rw, y0 = rc.y + Math.sin(a) * rh;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(rc.x + Math.cos(a) * rw * (0.55 + swing), rc.y + rw * 1.1); ctx.stroke();
  }
  for (const f of [0.45, 0.8]) { ctx.beginPath(); ctx.ellipse(rc.x, rc.y + rw * 1.1 * f, rw * (1 - 0.45 * f), rh * (1 - 0.4 * f), 0, 0, Math.PI); ctx.stroke(); }
  ctx.strokeStyle = "#e85d04"; ctx.lineWidth = Math.max(3, rw * 0.09);
  ctx.beginPath(); ctx.ellipse(rc.x, rc.y, rw, rh, 0, 0, Math.PI); ctx.stroke();
  // Santa am Rand
  const sp = P(-1.05, 0, 3.2);
  santa(ctx, sp.x, sp.y, sp.k * 0.8, t, sim.turn === "santa" && sim.phase !== "aim");
  // Schnee
  ctx.fillStyle = "rgba(255,255,255,.85)";
  for (const [fx, fy, fz] of flakes) ctx.fillRect((fx * W + Math.sin(t + fy * 9) * 20 + W) % W, (fy * H + t * 40 * fz) % H, fz, fz);
  // Hinweise
  ctx.textAlign = "center"; ctx.font = "900 26px system-ui,sans-serif"; ctx.lineWidth = 5; ctx.strokeStyle = INK;
  const say = (txt, y, col) => { ctx.fillStyle = col; ctx.strokeText(txt, W / 2, y); ctx.fillText(txt, W / 2, y); };
  const L = sim.last, kind = sim.mode === "three" ? "Dreier" : "Freiwurf";
  if (sim.phase === "pause" && L) say(L.scored ? (L.who === "you" ? `Korb! +${L.pts} 🎉` : `Santa trifft: +${L.pts}`) : (L.who === "you" ? "Daneben!" : "Santa verfehlt!"), H * 0.2, L.scored ? "#ffd23f" : "#fff");
  else if (sim.turn === "santa") say(`Santa wirft: ${kind} …`, H * 0.2, "#fff");
  else if (sim.phase === "aim") {
    const hp = P(C.hand.x, C.hand.y, C.spots[sim.mode].z), a = (Math.sin(t * 4) + 1) * 0.5;
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(hp.x, hp.y - 30 - a * 20); ctx.lineTo(hp.x, hp.y - 90 - a * 20); ctx.moveTo(hp.x - 16, hp.y - 72 - a * 20); ctx.lineTo(hp.x, hp.y - 90 - a * 20); ctx.lineTo(hp.x + 16, hp.y - 72 - a * 20); ctx.stroke();
    ctx.font = "800 18px system-ui,sans-serif"; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.fillStyle = "#fff";
    ctx.strokeText("Wurfart wählen, dann nach oben wischen!", W / 2, H * 0.13); ctx.fillText("Wurfart wählen, dann nach oben wischen!", W / 2, H * 0.13);
  }
}

const CSS = `
#mini .modes{position:absolute;left:0;right:0;bottom:max(14px,env(safe-area-inset-bottom));display:flex;gap:10px;justify-content:center;pointer-events:none}
#mini .modes button{pointer-events:auto;font:800 16px/1.15 system-ui,sans-serif;padding:9px 14px;border-radius:14px;border:3px solid #2b1a12;background:#e9e1d2;color:#2b1a12;box-shadow:0 4px 0 #2b1a12;min-width:132px}
#mini .modes button small{display:block;font-weight:600;font-size:12px}
#mini .modes button.on{background:#ffd23f}
#mini .modes.off{visibility:hidden}`;

export function playHoops(seed) {
  const sim = createHoops(seed);
  let shot = null, bar = null;
  const pick = {};
  camZ = 0;
  return runMini({
    title: "🏀 Korbwurf gegen Santa",
    hint: `Ihr werft abwechselnd, jeder ${HOOP.shots}-mal. Vor jedem Wurf wählst du: <b>Freiwurf</b> (1 Punkt) oder <b>Dreier</b> (3 Punkte, weiter weg und schwerer). Santa mischt beides.<br>Wische vom Ball nach oben – ungefähr ein Drittel des Bildschirms ist genau richtig.<br><small>1★ ab 3 Punkten · 2★ ab 6 · 3★ ab 9 · 4★ wenn du Santa schlägst</small>`,
    sim, draw,
    setup: (L) => {
      const st = el("style"); st.textContent = CSS; L.root.appendChild(st);
      bar = el("div", "modes off");
      for (const [m, label, sub] of [["free", "Freiwurf", "1 Punkt"], ["three", "Dreier", "3 Punkte · schwer"]]) {
        const b = el("button", "", `${label}<small>${sub}</small>`); b.dataset.mode = m;
        // eigener Knopf: kein Wurf, keine Wisch-Erkennung
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("pointerup", (e) => e.stopPropagation());
        b.onclick = (e) => { e.stopPropagation(); sim.choose(m); };
        pick[m] = b; bar.appendChild(b);
      }
      L.root.appendChild(bar);
    },
    onRelease: (inp) => { shot = { up: (inp.y0 - inp.y), side: inp.x - inp.x0 }; },
    control: (_inp, s) => { const v = s.turn === "you" && s.phase === "aim" ? shot : null; shot = null; return v; },
    hud: (s) => {
      const mine = s.turn === "you" && s.phase === "aim" && s.status === "run" && !document.querySelector("#mini .card");
      bar.classList.toggle("off", !mine);
      for (const m in pick) pick[m].classList.toggle("on", s.mode === m && s.turn === "you");
      return `<span>Du ${s.you}</span><span>🏀 ${Math.min(HOOP.shots, Math.max(s.shotsYou, s.shotsSanta))}/${HOOP.shots}</span><span>🎅 ${s.santa}</span>`;
    },
  });
}
