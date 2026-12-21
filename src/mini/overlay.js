// Vollbild-Ebene für die Mini-Spiele (2D-Canvas im Comic-Stil über der 3D-Welt).
// runMini({ title, hint, sim, draw, input }) → Promise<{ won, sim }>
const CSS = `
#mini{position:fixed;inset:0;z-index:60;background:#0b0f24;touch-action:none;user-select:none;-webkit-user-select:none}
#mini canvas{position:absolute;inset:0;width:100%;height:100%}
#mini .card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(86vw,360px);background:#fff8ea;color:#2b1a12;
  border:4px solid #2b1a12;border-radius:22px;box-shadow:0 8px 0 #2b1a12;padding:20px 18px;text-align:center;font:600 16px/1.35 system-ui,sans-serif}
#mini .card h2{margin:0 0 8px;font:900 26px/1.1 system-ui,sans-serif;letter-spacing:.5px}
#mini .card p{margin:6px 0 14px}
#mini .card button{font:800 18px system-ui,sans-serif;padding:12px 22px;border-radius:14px;border:3px solid #2b1a12;background:#ffd23f;color:#2b1a12;box-shadow:0 4px 0 #2b1a12;margin:4px;pointer-events:auto}
#mini .card button.alt{background:#e9e1d2}
#mini .card button:disabled{opacity:.4}
#mini .hud{position:absolute;left:0;right:0;top:max(10px,env(safe-area-inset-top));display:flex;justify-content:space-between;padding:0 16px;color:#fff;font:900 22px system-ui,sans-serif;text-shadow:0 3px 0 #000;pointer-events:none}
`;
let styled = false;
export const current = { finish: null };

export function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

export function openLayer() {
  if (!styled) { const s = el("style"); s.textContent = CSS; document.head.appendChild(s); styled = true; }
  const root = el("div"); root.id = "mini";
  const cv = el("canvas"); root.appendChild(cv);
  const hud = el("div", "hud"); root.appendChild(hud);
  document.body.appendChild(root);
  return { root, cv, hud, close: () => root.remove() };
}

// Karte mit Knöpfen; liefert den Index des gedrückten Knopfs
export function card(layer, title, text, buttons) {
  return new Promise((res) => {
    const c = el("div", "card", `<h2>${title}</h2><p>${text}</p>`);
    buttons.forEach((b, i) => {
      const bt = el("button", b.alt ? "alt" : "", b.label);
      bt.disabled = !!b.disabled;
      bt.onclick = (e) => { e.stopPropagation(); c.remove(); res(i); };
      c.appendChild(bt);
    });
    layer.root.appendChild(c);
  });
}

// Spielschleife: Titelkarte → Spiel → Ergebnis. draw(ctx, W, H, sim, t), control() liefert die Eingabe je Schritt
export async function runMini({ title, hint, sim, draw, control, hud, onInput, onRelease, onCancel, setup }) {
  const L = openLayer();
  if (setup) setup(L);
  const ctx = L.cv.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const fit = () => { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; L.cv.width = W * dpr; L.cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  fit(); addEventListener("resize", fit);
  const input = { x: 0.5, down: false, taps: 0 };
  const pos = (e) => { input.x = e.clientX / W; input.y = e.clientY / H; };
  L.root.addEventListener("pointerdown", (e) => { pos(e); input.down = true; input.x0 = input.x; input.y0 = input.y; input.taps++; if (onInput) onInput(input); });
  L.root.addEventListener("pointermove", (e) => { if (input.down || e.pointerType === "mouse") pos(e); });
  const up = (e) => { if (!input.down) return; if (e && e.clientX != null) pos(e); input.down = false; if (onRelease) onRelease(input); };
  L.root.addEventListener("pointerup", up); 
  // vom System abgebrochen (z. B. Wischgeste am Rand): kein Loslassen, also kein Wurf
  L.root.addEventListener("pointercancel", () => { input.down = false; if (onCancel) onCancel(); });
  const key = (e) => {
    if (e.key === "ArrowLeft") input.x = Math.max(0, input.x - 0.18);
    else if (e.key === "ArrowRight") input.x = Math.min(1, input.x + 0.18);
    else if (e.key === " " || e.key === "ArrowUp") { input.taps++; if (onInput) onInput(input); } else return;
    e.preventDefault();
  };
  addEventListener("keydown", key);

  let raf = 0, last = 0, t = 0, playing = false, forced = null;
  const loop = (now) => {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt;
    if (playing && sim.status === "run") sim.step(dt, control(input, sim));
    draw(ctx, W, H, sim, t, playing);
    if (hud) L.hud.innerHTML = hud(sim);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  await card(L, title, hint, [{ label: "Los!" }]);
  input.taps = 0; playing = true; current.sim = sim;
  const won = await new Promise((res) => {
    current.finish = (w) => { forced = w; };
    const iv = setInterval(() => {
      if (forced !== null) sim.status = forced ? "won" : "lost";
      if (sim.status !== "run") { clearInterval(iv); res(sim.status === "won"); }
    }, 50);
  });
  current.finish = null;
  playing = false;
  return { won, sim, layer: L, end: () => { cancelAnimationFrame(raf); removeEventListener("resize", fit); removeEventListener("keydown", key); L.close(); } };
}
