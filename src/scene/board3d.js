// Das Spielbrett in 3D: Feld-Textur (5 Looks), Zahlen-Kugeln, Zuckerstangen-Spur,
// Hindernisse als 3D-Objekte, Weihnachtsmann auf seinem Feld, Raycast Feld ↔ Bildschirm.
import * as THREE from "three";
import { ctx, addAnim, removeAnim, grad, toon, part, G, grp, glow, glowTex, hulls } from "./toon.js";
import { tree, santa as makeSanta } from "./figures.js";
import { BOARD, BWu, TRAY } from "./world.js";
import { makeBoard, dirOf } from "../rules.js";

export const LOOKS = {
  glanz: { name: "Glanz", bg: "#2a1a7a", edge: "#120a3a", tile: ["#ffffff", "#b9c8f5"], vis: ["#fff4c9", "#f0a020"], shine: true, stripe: "#e3243b", base: "#ffffff" },
  lebkuchen: { name: "Lebkuchen", bg: "#6a3a1a", edge: "#3e200c", tile: ["#e0a66a", "#b8763c"], vis: ["#fff1d6", "#f2c98e"], icing: true, stripe: "#d62839", base: "#fff6ea" },
  papier: { name: "Papier", bg: "#b8282e", edge: "#7a1418", tile: ["#fffaf0", "#efe3c8"], vis: ["#ffe9a8", "#f6c95a"], dashed: true, stripe: "#2f7a3c", base: "#ffffff" },
  dorf: { name: "Dorf", bg: "#2f6a4a", edge: "#173d2a", tile: ["#f4f8ff", "#cdd9ef"], vis: ["#ffe7c2", "#ffc874"], stripe: "#d62839", base: "#ffffff" },
  neon: { name: "Neon", bg: "#0b0a24", edge: "#05040f", tile: ["#1d1b4a", "#14123a"], vis: ["#ff5ab8", "#a8207a"], glowEdge: "#46e6ff", stripe: "#46e6ff", base: "#ff5ab8", em: 0.6 },
};
export const LOOK_NAMES = Object.keys(LOOKS);

const Y0 = TRAY + 0.005;

export function createBoard3D(scene, level, lookName) {
  const look = LOOKS[lookName] || LOOKS.dorf;
  const n = level.n, N = n * n, s = BOARD.size / n;
  const B = makeBoard(level);
  const cellX = (c) => ((c % n) - n / 2 + 0.5) * s;
  const cellZ = (c) => (((c / n) | 0) - n / 2 + 0.5) * s;
  const root = grp(scene);
  const anims0 = ctx.anims.length, hulls0 = hulls.length;
  const anim = (fn) => addAnim(fn);
  const tapInfo = []; // [objekt, text]

  // ---------- Feld-Textur ----------
  const PX = 1024, pxPerU = PX / BWu, M = BOARD.margin * pxPerU, CP = s * pxPerU;
  const cv = document.createElement("canvas"); cv.width = cv.height = PX;
  const g2 = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(BWu, BWu), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  boardMesh.rotation.x = -Math.PI / 2; boardMesh.position.y = Y0; boardMesh.receiveShadow = false;
  root.add(boardMesh);
  // Schatten auf dem Brett
  const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(BWu, BWu), new THREE.ShadowMaterial({ opacity: 0.28 }));
  shadowCatcher.rotation.x = -Math.PI / 2; shadowCatcher.position.y = Y0 + 0.002; shadowCatcher.receiveShadow = true; shadowCatcher.raycast = () => {};
  root.add(shadowCatcher);

  function paint(visited) {
    const g = g2;
    g.fillStyle = look.edge; g.fillRect(0, 0, PX, PX);
    g.fillStyle = look.bg; g.beginPath(); g.roundRect(6, 6, PX - 12, PX - 12, 40); g.fill();
    const pad = CP * 0.06, r = CP * 0.18;
    for (let c = 0; c < N; c++) {
      if (B.blocked.has(c)) continue;
      const x = M + (c % n) * CP + pad, y = M + ((c / n) | 0) * CP + pad, w = CP - 2 * pad;
      const v = visited.has(c);
      const [c1, c2] = v ? look.vis : look.tile;
      const gr = g.createLinearGradient(0, y, 0, y + w); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, w, r); g.fill();
      if (look.glowEdge) { g.strokeStyle = v ? "#ffd0ef" : look.glowEdge; g.lineWidth = CP * 0.035; g.shadowColor = g.strokeStyle; g.shadowBlur = 14; g.stroke(); g.shadowBlur = 0; }
      if (look.icing) { g.strokeStyle = "#fffaf2"; g.lineWidth = CP * 0.05; g.setLineDash([CP * 0.08, CP * 0.06]); g.beginPath(); g.roundRect(x + CP * 0.06, y + CP * 0.06, w - CP * 0.12, w - CP * 0.12, r * 0.7); g.stroke(); g.setLineDash([]); }
      if (look.dashed) { g.strokeStyle = "rgba(120,60,20,.35)"; g.lineWidth = 3; g.setLineDash([10, 8]); g.beginPath(); g.roundRect(x + 6, y + 6, w - 12, w - 12, r * 0.7); g.stroke(); g.setLineDash([]); }
      if (look.shine) { g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.roundRect(x + w * 0.14, y + w * 0.08, w * 0.72, w * 0.16, w * 0.08); g.fill(); }
    }
    tex.needsUpdate = true;
  }
  paint(new Set());
  // besuchte Felder: eine Kachel-Textur auf instanzierten Quadraten (kein Neuzeichnen je Schritt)
  const visTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = Math.ceil(CP);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return { g: c.getContext("2d"), t };
  })();
  {
    const g = visTex.g, pad = CP * 0.06, r = CP * 0.18, w = CP - 2 * pad;
    const gr = g.createLinearGradient(0, pad, 0, pad + w); gr.addColorStop(0, look.vis[0]); gr.addColorStop(1, look.vis[1]);
    g.fillStyle = gr; g.beginPath(); g.roundRect(pad, pad, w, w, r); g.fill();
    if (look.glowEdge) { g.strokeStyle = "#ffd0ef"; g.lineWidth = CP * 0.035; g.stroke(); }
    if (look.icing) { g.strokeStyle = "#fffaf2"; g.lineWidth = CP * 0.05; g.setLineDash([CP * 0.08, CP * 0.06]); g.beginPath(); g.roundRect(pad + CP * 0.06, pad + CP * 0.06, w - CP * 0.12, w - CP * 0.12, r * 0.7); g.stroke(); g.setLineDash([]); }
    if (look.shine) { g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.roundRect(pad + w * 0.14, pad + w * 0.08, w * 0.72, w * 0.16, w * 0.08); g.fill(); }
    visTex.t.needsUpdate = true;
  }
  const visMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: visTex.t, transparent: true, toneMapped: false, depthWrite: false }), N);
  visMesh.raycast = () => {};
  const o3 = new THREE.Object3D();
  function setVisited(vis) {
    for (let c = 0; c < N; c++) {
      o3.position.set(cellX(c), Y0 + 0.001, cellZ(c)); o3.rotation.set(-Math.PI / 2, 0, 0);
      o3.scale.setScalar(vis.has(c) ? 1 : 0); o3.updateMatrix(); visMesh.setMatrixAt(c, o3.matrix);
    }
    visMesh.instanceMatrix.needsUpdate = true;
  }
  root.add(visMesh);

  // ---------- Zahlen-Kugeln ----------
  const ORN = [["#ff5a6e", "#a51d2d"], ["#4fb3ff", "#1a4f9e"], ["#7be0a0", "#17633f"], ["#c08bff", "#5b2a9e"], ["#ff9f45", "#a8530a"]];
  function numSprite(k, goal) {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    g.font = `900 ${k > 9 ? 66 : 78}px ui-rounded, 'Baloo 2', system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 14; g.strokeStyle = goal ? "#5a3a00" : "#151515"; g.strokeText(goal ? "★" : String(k), 64, 68);
    g.fillStyle = goal ? "#ffe9a0" : "#ffffff"; g.fillText(goal ? "★" : String(k), 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    sp.renderOrder = 6; sp.raycast = () => {}; return sp;
  }
  const orns = new Map();
  for (const [c, k] of B.num) {
    const goal = k === B.K, col = goal ? ["#f4c430", "#a87400"] : ORN[k % ORN.length];
    const rr = Math.min(0.3, 0.26 * s);
    const g = grp(root, [cellX(c), Y0, cellZ(c)]);
    const ball = part(G.sph, col[0], { p: [0, rr * 0.9, -0.12 * s], s: rr, to: g });
    part(G.cyl, "#c9a227", { p: [0, rr * 1.85, -0.12 * s], s: [rr * 0.25, rr * 0.2, rr * 0.25], to: g, outline: false });
    const sp = numSprite(k, goal); sp.position.set(0, rr * 1.0, -0.12 * s + rr * 0.6); sp.scale.setScalar(rr * 1.6); g.add(sp);
    const gl = glow(goal ? "#ffd34d" : col[0], rr * 4.2, g, [0, rr * 0.9, 0], 0);
    orns.set(c, { g, ball, gl, base: ball.material });
  }

  // ---------- Geschenke: auf jedem freien Feld eins – „alles einsammeln“ macht klar, dass jedes Feld dran ist ----------
  // (nicht auf Zahlen, Tunneln, Brücken und Einbahnen: die haben schon ihre eigene Figur)
  const giftCells = [];
  for (let c = 0; c < N; c++) {
    if (B.blocked.has(c) || B.num.has(c) || B.partner.has(c) || B.bridges.has(c) || B.oneway.has(c)) continue;
    giftCells.push(c);
  }
  const GIFT_COL = ["#e3243b", "#2f9e5a", "#3b7be3", "#b05be0", "#f08a1c"];
  const gs = Math.min(0.24, 0.3 * s);
  const giftBox = new THREE.InstancedMesh(G.box, toon("#ffffff"), Math.max(1, giftCells.length));
  const giftBand = new THREE.InstancedMesh(G.box, toon("#ffd34d"), Math.max(1, giftCells.length) * 2);
  giftBox.castShadow = true; giftBox.raycast = () => {}; giftBand.raycast = () => {};
  giftCells.forEach((c, i) => giftBox.setColorAt(i, new THREE.Color(GIFT_COL[(c * 7 + 3) % GIFT_COL.length])));
  giftBox.count = giftCells.length; giftBand.count = giftCells.length * 2;
  root.add(giftBox, giftBand);
  const gotAt = new Map(); // Feld → Zeitpunkt des Einsammelns (Pop-Animation), -1 = schon vorher weg
  let clock = 0;
  function placeGifts(t) {
    giftCells.forEach((c, i) => {
      const at = gotAt.get(c);
      let k = 1, up = 0;
      if (at !== undefined) { const q = at < 0 ? 1 : Math.min(1, (t - at) / 0.28); k = q < 0.35 ? 1 + q * 0.9 : Math.max(0, 1.3 * (1 - (q - 0.35) / 0.65)); up = q * 0.35; }
      const bob = Math.sin(t * 2.4 + c) * 0.015;
      const y = Y0 + gs * 0.5 + bob + up, sc = gs * k;
      o3.rotation.set(0, Math.sin(t * 0.8 + c) * 0.25, 0);
      o3.position.set(cellX(c), y, cellZ(c)); o3.scale.set(sc, sc * 0.9, sc); o3.updateMatrix(); giftBox.setMatrixAt(i, o3.matrix);
      o3.scale.set(sc * 1.04, sc * 0.94, sc * 0.22); o3.updateMatrix(); giftBand.setMatrixAt(i * 2, o3.matrix);
      o3.scale.set(sc * 0.22, sc * 0.94, sc * 1.04); o3.updateMatrix(); giftBand.setMatrixAt(i * 2 + 1, o3.matrix);
    });
    giftBox.instanceMatrix.needsUpdate = true; giftBand.instanceMatrix.needsUpdate = true;
  }
  anim((t) => { clock = t; placeGifts(t); });
  function setGifts(vis) {
    for (const c of giftCells) {
      if (vis.has(c)) { if (!gotAt.has(c)) gotAt.set(c, clock || -1); }
      else gotAt.delete(c);
    }
  }
  const giftsLeft = () => giftCells.filter((c) => !gotAt.has(c)).length;

  // ---------- Ziel-Schloss: das ★-Ziel öffnet sich erst, wenn alle anderen Felder besucht sind ----------
  const lockCv = document.createElement("canvas"); lockCv.width = 128; lockCv.height = 160;
  const lockTex = new THREE.CanvasTexture(lockCv); lockTex.colorSpace = THREE.SRGBColorSpace;
  const lock = new THREE.Sprite(new THREE.SpriteMaterial({ map: lockTex, transparent: true, depthTest: false }));
  lock.renderOrder = 7; lock.raycast = () => {};
  let lockN = -1;
  function drawLock(left) {
    if (left === lockN) return; lockN = left;
    const g = lockCv.getContext("2d"); g.clearRect(0, 0, 128, 160);
    g.lineWidth = 9; g.strokeStyle = "#151515";
    g.beginPath(); g.arc(64, 62, 28, Math.PI, 0); g.lineTo(92, 80); g.moveTo(36, 80); g.lineTo(36, 62); g.stroke(); // Bügel außen
    g.lineWidth = 6; g.strokeStyle = "#cfd6e6"; g.beginPath(); g.arc(64, 62, 28, Math.PI, 0); g.lineTo(92, 80); g.moveTo(36, 80); g.lineTo(36, 62); g.stroke();
    g.fillStyle = "#f4c430"; g.strokeStyle = "#151515"; g.lineWidth = 7;
    g.beginPath(); g.roundRect(18, 76, 92, 76, 16); g.fill(); g.stroke();
    g.font = `900 ${left > 9 ? 44 : 52}px ui-rounded, 'Baloo 2', system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 8; g.strokeStyle = "#5a3a00"; g.strokeText(String(left), 64, 116); g.fillStyle = "#ffffff"; g.fillText(String(left), 64, 116);
    lockTex.needsUpdate = true;
  }
  let goalOpen = false;
  function setLock(path) {
    const goal = orns.get(level.sol[level.sol.length - 1]);
    if (!goal) return;
    if (!lock.parent) { const rr = Math.min(0.3, 0.26 * s); lock.position.set(0, rr * 3.3, -0.12 * s); lock.scale.set(rr * 2.2, rr * 2.75, 1); goal.g.add(lock); }
    const left = B.need - path.length - 1; // Felder vor dem Ziel, die noch fehlen
    goalOpen = left <= 0;
    lock.visible = !goalOpen;
    if (!goalOpen) drawLock(left);
  }
  anim((t) => {
    const goal = orns.get(level.sol[level.sol.length - 1]);
    if (!goal || !goalOpen) return;
    goal.gl.material.opacity = Math.max(goal.gl.material.opacity, 0.35 + 0.3 * Math.sin(t * 6));
  });

  // ---------- Hindernisse (immer 3D) ----------
  for (const [a, b] of level.walls) {
    const vert = b === a + 1;
    const x = vert ? cellX(a) + s / 2 : cellX(a), z = vert ? cellZ(a) : cellZ(a) + s / 2;
    const f = grp(root, [x, Y0, z]); if (vert) f.rotation.y = Math.PI / 2;
    f.scale.set(s, Math.min(1.25, 0.8 + s * 0.2), Math.min(1.25, 0.8 + s * 0.2));
    for (const px of [-0.4, 0, 0.4]) {
      part(G.box, "#7a4524", { p: [px, 0.17, 0], s: [0.07 / s, 0.34, 0.07], to: f });
      part(G.sph, "#f4f8ff", { p: [px, 0.355, 0], s: [0.06 / s, 0.03, 0.06], to: f, outline: false });
    }
    for (const py of [0.12, 0.25]) part(G.box, "#9a5a30", { p: [0, py, 0], s: [0.9, 0.05, 0.04], to: f });
    part(G.box, "#f4f8ff", { p: [0, 0.285, 0], s: [0.86, 0.025, 0.06], to: f, outline: false });
    tapInfo.push([f, "🪵 Zaun: hier kommst du nicht durch"]);
  }
  level.blocked.forEach((c, i) => {
    if (i % 2 === 0) {
      const t = tree(cellX(c), Y0, cellZ(c), 0.36 * s, false); root.add(t); t.rotation.x = -0.25;
      tapInfo.push([t, "🌲 Tanne: dieses Feld ist gesperrt"]);
    } else {
      const r = grp(root, [cellX(c), Y0, cellZ(c)]); r.scale.setScalar(s);
      part(G.sph, "#8d94a8", { p: [0, 0.2, 0], s: [0.36, 0.26, 0.32], r: [0.3, 0.6, 0.1], to: r });
      part(G.sph, "#6f7588", { p: [0.2, 0.12, 0.12], s: [0.18, 0.14, 0.16], to: r });
      part(G.sph, "#f4f8ff", { p: [-0.02, 0.4, 0], s: [0.26, 0.08, 0.22], to: r });
      tapInfo.push([r, "🪨 Felsbrocken: dieses Feld ist gesperrt"]);
    }
  });
  const TCOL = ["#b06bff", "#ff9f1f"];
  level.tunnels.forEach(([a0, b0], k) => {
    const col = TCOL[k % TCOL.length];
    const arches = [a0, b0].map((c) => {
      const g = grp(root, [cellX(c), Y0, cellZ(c)]); g.scale.setScalar(1.15 * s);
      const arch = new THREE.TorusGeometry(0.33, 0.1, 10, 20, Math.PI);
      part(arch, "#7d8396", { p: [0, 0.02, 0], to: g });
      part(arch, "#f4f8ff", { p: [0, 0.07, -0.02], s: [1.02, 1.05, 0.9], to: g, outline: false });
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20, 0, Math.PI), new THREE.MeshBasicMaterial({ color: "#05060c" }));
      hole.position.set(0, 0.02, -0.01); g.add(hole);
      part(G.box, "#6c7286", { p: [0, 0.2, -0.18], s: [0.86, 0.4, 0.3], to: g });
      part(G.box, "#f4f8ff", { p: [0, 0.42, -0.18], s: [0.9, 0.06, 0.34], to: g, outline: false });
      part(G.cyl, "#2a2a34", { p: [0.36, 0.55, -0.2], s: [0.015, 0.4, 0.015], to: g, outline: false });
      const flag = part(G.box, col, { em: col, ei: 0.4, p: [0.45, 0.68, -0.2], s: [0.16, 0.1, 0.01], to: g });
      const gl = glow(col, 0.7, g, [0, 0.15, 0.05], 0.5);
      tapInfo.push([g, `🚇 Tunnel: rein hier, raus beim anderen ${k ? "orangen" : "lila"} Tunnel`]);
      return { flag, gl };
    });
    const spark = glow(col, 0.45 * s, root, [0, 0, 0], 0);
    const A = new THREE.Vector3(cellX(a0), Y0 + 0.2, cellZ(a0)), Bv = new THREE.Vector3(cellX(b0), Y0 + 0.2, cellZ(b0));
    anim((t) => {
      arches.forEach((a, i) => { a.flag.rotation.y = Math.sin(t * 6 + i) * 0.4; a.gl.material.opacity = 0.35 + 0.2 * Math.sin(t * 3 + i * 3); });
      const c = ((t + k * 2) % 4) / 4;
      if (c < 0.5) { const q = c / 0.5; spark.position.lerpVectors(A, Bv, q); spark.position.y = Y0 + 0.2 + Math.sin(q * Math.PI) * 1.4; spark.material.opacity = 0.9 * Math.sin(q * Math.PI); }
      else spark.material.opacity = 0;
    });
  });
  const BRIDGE_H = 0.3 * s;
  for (const c of level.bridges) {
    const b = grp(root, [cellX(c), Y0, cellZ(c)]); b.scale.setScalar(s);
    const planks = 7;
    for (let i = 0; i < planks; i++) {
      const u = i / (planks - 1), x = -0.48 + u * 0.96, y = 0.08 + Math.sin(u * Math.PI) * 0.22;
      part(G.box, i % 2 ? "#a86a3c" : "#94582e", { p: [x, y, 0], r: [0, 0, Math.cos(u * Math.PI) * 0.45], s: [0.15, 0.04, 0.5], to: b });
    }
    for (const z of [-0.26, 0.26]) {
      const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(new THREE.Vector3(-0.48 + u * 0.96, 0.32 + Math.sin(u * Math.PI) * 0.22, z)); }
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.02, 5), toon("#6a3418")); rail.castShadow = true; b.add(rail);
      for (const x of [-0.42, 0, 0.42]) part(G.cyl, "#6a3418", { p: [x, 0.2 + (x === 0 ? 0.2 : 0.04), z], s: [0.02, x === 0 ? 0.26 : 0.3, 0.02], to: b });
    }
    tapInfo.push([b, "🌉 Brücke: hier kreuzt sich der Weg – einmal waagerecht drüber, einmal senkrecht drunter"]);
  }
  if (level.ice.length) {
    const iceMat = new THREE.MeshToonMaterial({ color: "#bfe6ff", gradientMap: grad, transparent: true, opacity: 0.72, emissive: "#3a7ab0", emissiveIntensity: 0.25 });
    for (const c of level.ice) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(0.92 * s, 0.07, 0.92 * s), iceMat); sl.position.set(cellX(c), Y0 + 0.035, cellZ(c)); root.add(sl);
      for (let k = 0; k < 2; k++) part(G.box, "#ffffff", { p: [cellX(c) + (k ? 0.15 : -0.18) * s, Y0 + 0.075, cellZ(c) + (k ? -0.12 : 0.1) * s], r: [0, k ? 0.7 : -0.5, 0], s: [0.3 * s, 0.005, 0.015], to: root, outline: false });
      tapInfo.push([sl, "🧊 Glatteis: auf diesem Feld kannst du nicht abbiegen"]);
      const sh = glow("#ffffff", 0.5 * s, root, [cellX(c), Y0 + 0.1, cellZ(c)], 0.5);
      const ph = c * 1.7;
      anim((t) => { const k = ((t * 0.6 + ph) % 1.6) / 1.6; sh.position.x = cellX(c) + (k - 0.5) * 0.7 * s; sh.material.opacity = 0.35 + 0.3 * Math.sin(t * 5 + ph); });
    }
  }
  const ROT = { D: 0, R: Math.PI / 2, U: Math.PI, L: -Math.PI / 2 };
  for (const [c, d] of level.oneway) {
    const a = grp(root, [cellX(c), Y0 + 0.2, cellZ(c)]); a.scale.setScalar(Math.min(1.3, s));
    const inner = grp(a); inner.rotation.y = ROT[d];
    part(G.cyl, "#ffffff", { p: [0, 0, -0.1], r: [Math.PI / 2, 0, 0], s: [0.07, 0.42, 0.07], to: inner });
    for (let i = 0; i < 3; i++) part(G.tor, "#d62839", { p: [0, 0, -0.28 + i * 0.13], s: [0.07, 0.07, 0.25], to: inner, outline: false });
    part(G.cone, "#d62839", { p: [0, 0, 0.2], r: [Math.PI / 2, 0, 0], s: [0.17, 0.22, 0.17], to: inner });
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.36 * s, 24), new THREE.MeshBasicMaterial({ color: "#d62839", transparent: true, opacity: 0.22 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(cellX(c), Y0 + 0.006, cellZ(c)); root.add(pad);
    const [dz, dx] = [{ D: 1, U: -1 }[d] || 0, { R: 1, L: -1 }[d] || 0];
    anim((t) => { const w = Math.sin(t * 3) * 0.06 * s; a.position.set(cellX(c) + dx * w, Y0 + 0.22 + Math.sin(t * 3) * 0.04, cellZ(c) + dz * w); });
    tapInfo.push([a, "🍬 Einbahn: dieses Feld nur in Pfeilrichtung durchqueren"]);
  }

  // ---------- Spur: Zuckerstange als Röhre ----------
  const stripeTex = (() => {
    const c = document.createElement("canvas"); c.width = 64; c.height = 16; const g = c.getContext("2d");
    g.fillStyle = look.base; g.fillRect(0, 0, 64, 16);
    g.fillStyle = look.stripe; g.beginPath(); g.moveTo(0, 0); g.lineTo(24, 0); g.lineTo(40, 16); g.lineTo(16, 16); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(48, 0); g.lineTo(64, 0); g.lineTo(64, 16); g.lineTo(64, 16); g.closePath();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const trailMat = new THREE.MeshToonMaterial({ map: stripeTex, gradientMap: grad, emissive: look.em ? look.stripe : "#000000", emissiveIntensity: look.em || 0 });
  const trailG = grp(root);
  const TR = 0.12 * Math.min(1.3, s), TY = Y0 + 0.1;
  function pathPoints(path, from, to) {
    // Punkte eines zusammenhängenden Stücks; Brücke: waagerecht oben drüber, senkrecht unten durch
    const pts = [];
    for (let i = from; i <= to; i++) {
      const c = path[i];
      let y = TY;
      if (B.bridges.has(c)) {
        const d = i > 0 ? dirOf(n, path[i - 1], c) : i + 1 < path.length ? dirOf(n, c, path[i + 1]) : null;
        if (d === "L" || d === "R") y = TY + BRIDGE_H + 0.12;
      }
      pts.push(new THREE.Vector3(cellX(c), y, cellZ(c)));
    }
    return pts;
  }
  function roundedCurve(pts) {
    const cp = new THREE.CurvePath();
    if (pts.length === 1) { cp.add(new THREE.LineCurve3(pts[0], pts[0].clone().add(new THREE.Vector3(0.001, 0, 0)))); return cp; }
    const rad = 0.32 * s;
    let cur = pts[0].clone();
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (i < pts.length - 1) {
        const a = p.clone().sub(pts[i - 1]).normalize(), b = pts[i + 1].clone().sub(p).normalize();
        if (a.dot(b) < 0.99) {
          const e = p.clone().addScaledVector(a, -rad), f = p.clone().addScaledVector(b, rad);
          cp.add(new THREE.LineCurve3(cur, e)); cp.add(new THREE.QuadraticBezierCurve3(e, p.clone(), f)); cur = f; continue;
        }
      }
      cp.add(new THREE.LineCurve3(cur, p.clone())); cur = p.clone();
    }
    return cp;
  }
  function setPath(path) {
    for (const m of trailG.children.slice()) { m.geometry.dispose(); trailG.remove(m); }
    // Stücke an Tunnelsprüngen trennen
    let st = 0;
    const pieces = [];
    for (let i = 1; i <= path.length; i++) {
      if (i === path.length || B.partner.get(path[i - 1]) === path[i]) { pieces.push([st, i - 1]); st = i; }
    }
    for (const [a, b] of pieces) {
      if (b - a < 1) continue;
      const curve = roundedCurve(pathPoints(path, a, b));
      const len = curve.getLength();
      const geo = new THREE.TubeGeometry(curve, Math.max(8, Math.ceil(len * 14)), TR, 10, false);
      const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len * 2.2);
      const m = new THREE.Mesh(geo, trailMat); m.castShadow = true; m.raycast = () => {};
      trailG.add(m);
      // Kappen
      for (const q of [curve.getPoint(0), curve.getPoint(1)]) { const cap = new THREE.Mesh(G.sphLo, trailMat); cap.scale.setScalar(TR); cap.position.copy(q); cap.raycast = () => {}; cap.geometry = G.sphLo; trailG.add(cap); }
    }
    const vis = new Set(path);
    setVisited(vis);
    for (const [c, o] of orns) { const on = vis.has(c); o.gl.material.opacity = on ? 0.55 : 0; o.ball.scale.setScalar(Math.min(0.3, 0.26 * s) * (on ? 1.12 : 1)); }
    setGifts(vis); setLock(path);
    moveSanta(path);
  }

  // ---------- Weihnachtsmann ----------
  const S0 = level.sol[0];
  const san = makeSanta(cellX(S0), TRAY, cellZ(S0), 0.5 * Math.min(1.2, Math.max(0.85, s)));
  root.add(san.root);
  san.root.rotation.x = -0.5;
  const santaShadow = new THREE.Mesh(new THREE.CircleGeometry(0.3 * Math.min(1.2, s), 24), new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.28, depthWrite: false }));
  santaShadow.rotation.x = -Math.PI / 2; santaShadow.raycast = () => {}; root.add(santaShadow);
  const sp = { x: cellX(S0), z: cellZ(S0), y: 0, tx: cellX(S0), tz: cellZ(S0), ty: 0, face: 0, moving: 0, jump: 0 };
  function moveSanta(path) {
    const h = path[path.length - 1], prev = path[path.length - 2];
    sp.tx = cellX(h); sp.tz = cellZ(h);
    sp.ty = 0;
    if (B.bridges.has(h) && prev !== undefined) { const d = dirOf(n, prev, h); if (d === "L" || d === "R") sp.ty = BRIDGE_H + 0.08; }
    if (prev !== undefined) {
      if (B.partner.get(prev) === h) { sp.x = sp.tx; sp.z = sp.tz; sp.jump = 0.5; } // Tunnel: auftauchen
      else { const d = dirOf(n, prev, h); if (d) sp.face = { R: -0.5, L: 0.5, D: 0, U: 0 }[d]; }
    }
  }
  anim((t, dt) => {
    const k = 1 - Math.exp(-dt * 16);
    sp.x += (sp.tx - sp.x) * k; sp.z += (sp.tz - sp.z) * k; sp.y += (sp.ty - sp.y) * k;
    const d = Math.hypot(sp.tx - sp.x, sp.tz - sp.z);
    sp.moving = d > 0.02 ? sp.moving + dt : 0;
    sp.jump = Math.max(0, sp.jump - dt);
    const hop = d > 0.02 ? Math.abs(Math.sin(sp.moving * 16)) * 0.12 : 0;
    san.root.position.set(sp.x, TRAY + sp.y + hop + (sp.jump > 0 ? Math.sin(sp.jump * Math.PI * 2) * 0.4 : 0), sp.z);
    san.root.rotation.y += (sp.face - san.root.rotation.y) * k;
    san.root.scale.setScalar(0.5 * Math.min(1.2, Math.max(0.85, s)) * (sp.jump > 0 ? 1 - sp.jump : 1));
    santaShadow.position.set(sp.x, Y0 + 0.012, sp.z + 0.05);
  });

  // ---------- Tipp-Ringe ----------
  const tipG = grp(root);
  function showTip(cells) {
    for (const m of tipG.children.slice()) { m.geometry.dispose(); tipG.remove(m); }
    cells.forEach((c, i) => {
      const ring = part(new THREE.TorusGeometry(0.34 * s, 0.05 * s, 8, 28), "#f4c430", { em: "#ffb400", ei: 1, r: [Math.PI / 2, 0, 0], p: [cellX(c), Y0 + 0.06, cellZ(c)], to: tipG, outline: false });
      ring.userData.i = i;
    });
  }
  anim((t) => { tipG.children.forEach((r) => { const k = 1 + 0.12 * Math.sin(t * 6 - r.userData.i); r.scale.setScalar(k); }); });

  // ---------- Feld unter einem Strahl (Schnitt mit der Brett-Ebene) ----------
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -Y0);
  const hit = new THREE.Vector3();
  function cellAtRay(ray, strict = false) {
    if (!ray.ray.intersectPlane(plane, hit)) return -1;
    const fx = hit.x / s + n / 2, fz = hit.z / s + n / 2;
    const c = Math.floor(fx), r = Math.floor(fz);
    if (c < 0 || r < 0 || c >= n || r >= n) return -1;
    if (strict && (Math.abs(fx - c - 0.5) > 0.42 || Math.abs(fz - r - 0.5) > 0.42)) return -2; // Randzone
    return r * n + c;
  }
  const v3 = new THREE.Vector3();
  function cellWorld(c) { return v3.set(cellX(c), Y0, cellZ(c)); }

  setPath([S0]);
  // alle während des Aufbaus registrierten Animationen (auch die der Figuren)
  const added = ctx.anims.slice(anims0);

  function dispose() {
    for (const fn of added) removeAnim(fn);
    scene.remove(root);
    // Texturen gehören zu diesem Brett (Zahlen, Schloss, Spur …), nur glowTex ist gemeinsam
    root.traverse((o) => {
      if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      const map = o.material && o.material.map;
      if (map && map !== glowTex) map.dispose();
    });
    stripeTex.dispose(); hulls.length = hulls0;
    tex.dispose();
  }
  return { cellAtRay, cellWorld, setPath, showTip, dispose, santa: san, root, tapInfo, look: lookName, cellSize: s,
    giftsLeft, giftCount: giftCells.length, goalOpen: () => goalOpen, lockShown: () => lock.visible && !!lock.parent };
}
