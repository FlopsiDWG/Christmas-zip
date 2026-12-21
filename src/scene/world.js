// Die Comic-Welt rund um das Brett (Dorf, Zug, Teich, Schlitten, Himmel) – aus dem Prototyp
import * as THREE from "three";
import { ctx, addAnim, grad, toon, hullGeo, hullMat, hulls, part, G, grp, glow, glowTex, bubbleTex } from "./toon.js";
import { tree, triGeo, smoke, house, rudolph, snowman, elf, gift, runElf } from "./figures.js";

// Brett-Maße in Welt-Einheiten: Spielfläche immer 8 Einheiten breit (kleinere Gitter haben größere Felder)
export const BOARD = { size: 8, margin: 0.26, TRAY: 0.18 };
export const BWu = BOARD.size + 2 * BOARD.margin, BHu = BWu, TRAY = BOARD.TRAY;
export const X0 = BWu / 2, Z0 = BHu / 2;

// opts: { sun, toast(text), clock() }
export function buildWorld(scene, opts) {
  ctx.scene = scene;
  const sun = opts.sun;
  const tapables = []; // [root, handler]
  sun.position.set(-7, 15, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 60 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun.target);
  scene.fog = new THREE.Fog("#2b3f7c", 26, 62);

  // ---------- Gelände: flach ums Brett, Hügel hinten und an den Seiten ----------
  function H(x, z) {
    const back = Math.max(0, -z - 12), side = Math.max(0, Math.abs(x) - 9.5), front = Math.max(0, z - 10);
    const rise = back * back * 0.02 + side * side * 0.05 + front * front * 0.05;
    const far = Math.min(1, (back + side + front) / 3);
    const bumps = (Math.sin(x * 0.55 + 1) + Math.sin(z * 0.7 + x * 0.25)) * 0.35 * far;
    const ripple = Math.hypot(x / (X0 + 2.2), z / (Z0 + 2.2)) > 1 ? Math.sin(x * 1.1) * Math.sin(z * 0.9) * 0.08 : 0;
    return rise + bumps + ripple;
  }
  {
    const g = new THREE.PlaneGeometry(100, 100, 140, 140); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, toon("#eef3fd")); ground.receiveShadow = true; scene.add(ground);
  }

  // ---------- Brett-Sockel ----------
  {
    part(G.box, "#6a3418", { p: [0, TRAY / 2, 0], s: [BWu + 0.3, TRAY, BHu + 0.3], to: scene });
    const fc = "#8a4422", rh = 0.1, t = 0.15;
    part(G.box, fc, { p: [0, TRAY + rh / 2, -Z0 - t / 2], s: [BWu + 2 * t, rh, t], to: scene });
    part(G.box, fc, { p: [0, TRAY + rh / 2, Z0 + t / 2], s: [BWu + 2 * t, rh, t], to: scene });
    part(G.box, fc, { p: [-X0 - t / 2, TRAY + rh / 2, 0], s: [t, rh, BHu], to: scene });
    part(G.box, fc, { p: [X0 + t / 2, TRAY + rh / 2, 0], s: [t, rh, BHu], to: scene });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(G.sph, "#f4c430", { p: [x * (X0 + t / 2), TRAY + rh + 0.03, z * (Z0 + t / 2)], s: 0.09, to: scene });
    for (let i = 0; i <= 12; i++) part(G.sph, "#f4f8ff", { p: [-X0 + BWu * i / 12, TRAY + rh + 0.04, -Z0 - t / 2], s: [0.22, 0.08, 0.13], to: scene });
    // Schneewehen rund um den Sockel
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, x = Math.cos(a) * (X0 + 0.35), z = Math.sin(a) * (Z0 + 0.35);
      const cx = THREE.MathUtils.clamp(x * 1.4, -X0 - 0.3, X0 + 0.3), cz = THREE.MathUtils.clamp(z * 1.4, -Z0 - 0.3, Z0 + 0.3);
      part(G.sph, "#f4f8ff", { p: [cx, 0, cz], s: [0.32, 0.16, 0.32], to: scene, outline: false });
    }
  }

  // ---------- Eisenbahn ums Brett ----------
  const TA = X0 + 1.15, TB = Z0 + 1.15, TP = 7;
  const track = (() => {
    const n = 720, pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pts.push(new THREE.Vector3(TA * Math.sign(c) * Math.abs(c) ** (2 / TP), 0, TB * Math.sign(s) * Math.abs(s) ** (2 / TP)));
    }
    const cum = [0]; for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + pts[i % n].distanceTo(pts[i - 1]));
    const L = cum[n];
    function at(d) {
      d = ((d % L) + L) % L; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
      const a = pts[lo], b = pts[(lo + 1) % n], k = (d - cum[lo]) / (cum[lo + 1] - cum[lo]);
      const p = a.clone().lerp(b, k); const dir = b.clone().sub(a).normalize();
      return { p, ang: Math.atan2(-dir.z, dir.x), dir };
    }
    return { pts, L, at };
  })();
  {
    const off = (s) => track.pts.map((p, i) => { const q = track.pts[(i + 1) % track.pts.length], d = q.clone().sub(p).normalize(); return new THREE.Vector3(p.x - d.z * s, 0.07, p.z + d.x * s); });
    for (const s of [-0.17, 0.17]) {
      const curve = new THREE.CatmullRomCurve3(off(s), true);
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 400, 0.028, 5, true), toon("#6c7184")); m.castShadow = true; scene.add(m);
    }
    const cnt = Math.floor(track.L / 0.3);
    const sl = new THREE.InstancedMesh(G.box, toon("#6b3d1f"), cnt); sl.receiveShadow = true;
    const o = new THREE.Object3D();
    for (let i = 0; i < cnt; i++) { const { p, ang } = track.at(i * 0.3); o.position.set(p.x, 0.03, p.z); o.rotation.set(0, ang, 0); o.scale.set(0.1, 0.05, 0.5); o.updateMatrix(); sl.setMatrixAt(i, o.matrix); }
    scene.add(sl);
  }
  const train = (() => {
    const cars = [];
    // Lok
    const loco = grp(scene); const lb = grp(loco);
    part(G.cyl, "#c8202f", { p: [0.05, 0.36, 0], r: [0, 0, Math.PI / 2], s: [0.19, 0.6, 0.19], to: lb });
    part(G.cyl, "#232328", { p: [0.36, 0.36, 0], r: [0, 0, Math.PI / 2], s: [0.2, 0.06, 0.2], to: lb });
    part(G.box, "#2b4f9e", { p: [-0.33, 0.45, 0], s: [0.34, 0.42, 0.42], to: lb });
    part(G.box, "#232328", { p: [-0.33, 0.69, 0], s: [0.44, 0.06, 0.5], to: lb });
    part(G.box, "#ffe08a", { em: "#ffc24d", ei: 1, p: [-0.33, 0.5, 0.215], s: [0.18, 0.14, 0.01], to: lb, outline: false });
    part(G.cyl, "#232328", { p: [0.22, 0.62, 0], s: [0.06, 0.2, 0.06], to: lb });
    part(G.cone, "#232328", { p: [0.22, 0.75, 0], r: [Math.PI, 0, 0], s: [0.1, 0.08, 0.1], to: lb });
    part(G.sph, "#f4c430", { p: [0.02, 0.56, 0], s: 0.07, to: lb });
    part(G.box, "#232328", { p: [0.05, 0.14, 0], s: [0.9, 0.08, 0.36], to: lb });
    part(G.cone, "#c8202f", { p: [0.5, 0.12, 0], r: [0, 0, -Math.PI / 2], s: [0.17, 0.14, 0.17], to: lb });
    const lamp = part(G.sph, "#fff6c9", { em: "#ffe9a0", ei: 1.3, p: [0.42, 0.42, 0], s: 0.05, to: lb, outline: false });
    glow("#fff1b0", 0.7, lb, [0.48, 0.42, 0], 0.8);
    const wheels = [];
    for (const wx of [-0.3, 0, 0.28]) for (const wz of [-0.19, 0.19]) wheels.push(part(G.cyl, "#d62839", { p: [wx, 0.1, wz], r: [Math.PI / 2, 0, 0], s: [0.1, 0.04, 0.1], to: lb }));
    const sm = smoke(scene, [0, 0, 0], 2.2, "#f2f4fa");
    cars.push({ g: loco, back: 0, lb });
    // Wagen
    const loads = [
      (g) => { g.add(gift(0.12, 0.22, 0.05, 0.42, "#2b4f9e", "#f4c430").root); },
      (g) => { g.add(tree(0, 0.22, 0, 0.32, true)); },
      (g) => { g.add(gift(-0.1, 0.22, 0, 0.38, "#2f8a5a", "#ff5a6e").root); g.add(gift(0.14, 0.22, -0.05, 0.3, "#c08bff", "#ffe14d").root); },
    ];
    loads.forEach((ld, i) => {
      const w = grp(scene); const wb = grp(w);
      part(G.box, ["#2f8a5a", "#d62839", "#f4c430"][i], { p: [0, 0.18, 0], s: [0.62, 0.14, 0.4], to: wb });
      part(G.box, "#232328", { p: [0, 0.1, 0], s: [0.66, 0.04, 0.3], to: wb });
      for (const wx of [-0.2, 0.2]) for (const wz of [-0.19, 0.19]) wheels.push(part(G.cyl, "#232328", { p: [wx, 0.08, wz], r: [Math.PI / 2, 0, 0], s: [0.08, 0.035, 0.08], to: wb }));
      ld(wb);
      // Ladung neu einhängen (gift/tree hängen sonst an der Szene)
      cars.push({ g: w, back: 0.95 + i * 0.78, lb: wb });
    });
    const st = { d: 0, speed: 1.25, toot: -9, sm };
    addAnim((t, dt) => {
      const boost = t - st.toot < 1.5 ? 2.2 : 1;
      st.d += st.speed * boost * dt;
      for (const c of cars) {
        const { p, ang } = track.at(st.d - c.back);
        c.g.position.set(p.x, 0.07, p.z); c.g.rotation.y = ang;
        c.lb.position.y = Math.abs(Math.sin(t * 9 + c.back * 3)) * 0.015;
      }
      wheels.forEach((w) => (w.rotation.y = -st.d * 6));
      const { p, ang } = track.at(st.d);
      const fx2 = Math.cos(ang) * 0.22, fz2 = -Math.sin(ang) * 0.22;
      sm.p[0] = p.x + fx2; sm.p[1] = 0.95; sm.p[2] = p.z + fz2;
      sm.burst = t - st.toot < 1.2 ? 1 : 0;
    });
    tapables.push([loco, () => { st.toot = opts.clock(); opts.toast("🚂 Tschu-tschuuu!"); }]);
    cars.slice(1).forEach((c) => tapables.push([c.g, () => { st.toot = opts.clock(); opts.toast("🚂 Tschu-tschuuu!"); }]));
    st.parts = cars.map((c) => c.g);
    return st;
  })();

  // ---------- Dorf hinter dem Brett ----------
  const kx = 1.8; // Kamin-Haus: rechts der Mitte
  const FRONTZ = -TB - 1.35;
  const cols = [["#e9d8b8", "#b8402f"], ["#a9c7e8", "#3a4f8a"], ["#f2c6a0", "#7a3b1f"], ["#d8e6c4", "#2f6a4a"], ["#f0d0e0", "#8a3a5a"], ["#fff0b8", "#5a3a8a"]];
  const front = [];
  for (let x = -7.2; x <= 7.21; x += 1.8) front.push(x);
  let ki = 0; front.forEach((v, i) => { if (Math.abs(v - kx) < Math.abs(front[ki] - kx)) ki = i; });
  front[ki] = kx;
  const houses = front.map((x, i) => {
    const k = i === ki;
    return house(x, H(x, FRONTZ), FRONTZ - (k ? 0 : (i % 2) * 0.3), k ? 1.5 : 1.3 + (i % 2) * 0.15, k ? 1.25 : 1.0 + (i % 3) * 0.16, cols[i % 6][0], cols[i % 6][1], { kamin: k, wreath: k || i % 3 === 0, chx: k ? 0.2 : (i % 2 ? -0.25 : 0.28) });
  });
  const kamin = houses[ki];
  // Lichterketten zwischen den Häusern
  {
    const bulbs = [];
    for (let i = 0; i < front.length - 1; i++) {
      const a = new THREE.Vector3(front[i] + 0.5, 1.05, FRONTZ + 0.5), b = new THREE.Vector3(front[i + 1] - 0.5, 1.05, FRONTZ + 0.5);
      const pts = []; for (let k = 0; k <= 12; k++) { const u = k / 12; const p = a.clone().lerp(b, u); p.y -= Math.sin(u * Math.PI) * 0.28; pts.push(p); }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#1a1420" })));
      for (let k = 1; k < 12; k += 2) {
        const col = ["#ff4d5e", "#ffd34d", "#4dc3ff", "#8cff7a"][(k + i) % 4];
        const m = part(G.sphLo, col, { em: col, ei: 1.3, p: [pts[k].x, pts[k].y - 0.05, pts[k].z], s: 0.05, to: scene, outline: false });
        bulbs.push([m, glow(col, 0.4, scene, [pts[k].x, pts[k].y - 0.05, pts[k].z + 0.05], 0.7), k + i]);
      }
    }
    addAnim((t) => bulbs.forEach(([m, g, k]) => { const on = Math.sin(t * 3 + k * 1.3) > -0.3; g.material.opacity = on ? 0.75 : 0.08; }));
  }
  // zweite Häuserreihe, Marktplatz-Baum, Kirche
  for (const [x, i] of [[-6.3, 1], [-4.5, 2], [-2.6, 3], [2.6, 4], [6.4, 5]]) house(x, H(x, FRONTZ - 2.6), FRONTZ - 2.6, 1.4, 1.2 + (i % 2) * 0.3, cols[i % 6][0], cols[(i + 2) % 6][1], { chx: i % 2 ? 0.25 : -0.25 });
  const bigTree = tree(0, H(0, FRONTZ - 2.8), FRONTZ - 2.8, 2.15, true);
  {
    const cx = 4.4, cz = FRONTZ - 4.6, y0 = H(cx, cz), ch = grp(ctx.scene, [cx, y0, cz]);
    part(G.box, "#e9e2d6", { p: [0, 0.75, 0], s: [1.5, 1.5, 2.2], to: ch });
    part(triGeo(1.6, 0.9, 2.3), "#6a3a5a", { p: [0, 1.5, 0], to: ch });
    part(G.box, "#e9e2d6", { p: [0, 1.6, 1.05], s: [0.75, 3.2, 0.75], to: ch });
    part(G.cone, "#2f6a4a", { p: [0, 3.75, 1.05], s: [0.55, 1.3, 0.55], to: ch });
    part(G.sph, "#f4c430", { em: "#d9a300", ei: 0.6, p: [0, 4.45, 1.05], s: 0.08, to: ch });
    part(G.cyl, "#ffffff", { p: [0, 2.55, 1.43], r: [Math.PI / 2, 0, 0], s: [0.22, 0.02, 0.22], to: ch });
    const hand = part(G.box, "#151515", { p: [0, 2.55, 1.45], s: [0.025, 0.16, 0.01], to: ch, outline: false });
    const bell = grp(ch, [0, 3.0, 1.05]);
    part(G.cone, "#f4c430", { p: [0, -0.15, 0], s: [0.18, 0.25, 0.18], to: bell });
    part(G.sph, "#ffe9a0", { em: "#ffc24d", ei: 0.8, p: [0, 1.9, 1.43], s: [0.18, 0.28, 0.02], to: ch, outline: false });
    glow("#ffc24d", 1.3, ch, [0, 1.9, 1.5], 0.5);
    const st = { ring: -9 };
    addAnim((t) => {
      const rt = t - st.ring;
      bell.rotation.x = rt < 3 ? Math.sin(rt * 7) * 0.7 * (1 - rt / 3) : Math.sin(t * 1.2) * 0.05;
      hand.rotation.z = -t * 0.3; hand.position.set(Math.sin(t * 0.3) * 0.06, 2.55 + Math.cos(t * 0.3) * 0.06, 1.45);
    });
    tapables.push([ch, () => { st.ring = opts.clock(); opts.toast("🔔 Bimm-bamm!"); }]);
  }
  // Wald (instanziert) auf den Hügeln
  {
    const spots = [];
    let s2 = 7;
    const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 160; i++) {
      const x = (r2() - 0.5) * 44, z = -9 - r2() * 22;
      if (Math.abs(x) < 8.5 && z > -14.5) continue;
      spots.push([x, z, 0.8 + r2() * 0.9]);
    }
    for (let i = 0; i < 70; i++) { // Seitenwälder
      const sd = r2() < 0.5 ? -1 : 1, x = sd * (9 + r2() * 12), z = -8 + r2() * 22;
      spots.push([x, z, 0.8 + r2() * 0.8]);
    }
    const layers = [[0.75, 0.9, 0.55, "#1f7a4a"], [0.6, 0.8, 1.05, "#23874f"], [0.42, 0.7, 1.5, "#279056"], [0.3, 0.22, 1.85, "#f4f8ff"]];
    const o = new THREE.Object3D();
    for (const [r, h, yy, col] of layers) {
      const im = new THREE.InstancedMesh(G.cone, toon(col), spots.length);
      const hl = new THREE.InstancedMesh(hullGeo(G.cone), hullMat, spots.length);
      spots.forEach(([x, z, s], i) => { o.position.set(x, H(x, z) + yy * s, z); o.rotation.set(0, i, 0); o.scale.set(r * s, h * s, r * s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); hl.setMatrixAt(i, o.matrix); });
      im.castShadow = true; scene.add(im); if (col !== "#f4f8ff") { scene.add(hl); hulls.push(hl); }
    }
  }

  // ---------- Seiten des Bretts: Laternen, Mini-Tannen ----------
  for (let i = 0; i < 5; i++) {
    const z = -Z0 + 0.8 + i * (BHu - 1.6) / 4;
    for (const sx of [-1, 1]) {
      const x = sx * (TA + 0.75);
      if ((i + (sx > 0 ? 1 : 0)) % 2 === 0) tree(x, H(x, z), z, 0.45, true);
      else {
        const l = grp(ctx.scene, [x, H(x, z), z]);
        part(G.cyl, "#2a2a34", { p: [0, 0.4, 0], s: [0.04, 0.8, 0.04], to: l });
        part(G.box, "#2a2a34", { p: [0, 0.86, 0], s: [0.18, 0.16, 0.18], to: l });
        part(G.box, "#ffe08a", { em: "#ffc24d", ei: 1.2, p: [0, 0.86, 0], s: [0.14, 0.12, 0.19], to: l, outline: false });
        part(G.cone, "#2a2a34", { p: [0, 1.0, 0], s: [0.15, 0.12, 0.15], to: l });
        part(G.sph, "#f4f8ff", { p: [0, 1.04, 0], s: [0.12, 0.035, 0.12], to: l, outline: false });
        const gl = glow("#ffc24d", 1.0, l, [0, 0.86, 0.05], 0.6), ph = i * 2.3 + sx;
        addAnim((t) => { gl.material.opacity = 0.45 + 0.15 * Math.sin(t * 6 + ph) * Math.sin(t * 2.1 + ph); });
      }
    }
  }

  // ---------- Vorne: Eisteich mit Pinguin, Santas Schlitten mit Rudolph, Schneemann ----------
  const NZ = TB + 1.5;
  // Eisteich
  {
    const px = -2.9, pz = NZ + 0.4;
    const ice = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), new THREE.MeshToonMaterial({ color: "#a9dcff", gradientMap: grad, emissive: "#1a3a6a", emissiveIntensity: 0.4 }));
    ice.rotation.x = -Math.PI / 2; ice.position.set(px, 0.03, pz); ice.scale.set(1.25, 0.8, 1); ice.receiveShadow = true; scene.add(ice);
    const shine = glow("#dff3ff", 1.4, scene, [px + 0.3, 0.08, pz - 0.2], 0.25);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; part(G.sph, "#f4f8ff", { p: [px + Math.cos(a) * 1.57, 0, pz + Math.sin(a) * 1.0], s: [0.3, 0.14, 0.24], to: scene, outline: false }); }
    // Pinguin
    const pg = grp(scene), pb = grp(pg);
    part(G.sph, "#1c2230", { p: [0, 0.3, 0], s: [0.2, 0.28, 0.18], to: pb });
    part(G.sph, "#f6f6f2", { p: [0, 0.27, 0.08], s: [0.14, 0.21, 0.12], to: pb, outline: false });
    const ph2 = grp(pb, [0, 0.62, 0]);
    part(G.sph, "#1c2230", { s: 0.14, to: ph2 });
    part(G.cone, "#ff9f1f", { p: [0, -0.02, 0.15], r: [Math.PI / 2, 0, 0], s: [0.04, 0.1, 0.04], to: ph2 });
    for (const ex of [-0.05, 0.05]) part(G.sph, "#ffffff", { p: [ex, 0.04, 0.11], s: 0.03, to: ph2, outline: false });
    part(G.tor, "#d62839", { p: [0, -0.1, 0], r: [Math.PI / 2, 0, 0], s: [0.13, 0.13, 0.25], to: pb });
    part(G.cone, "#d62839", { p: [0, 0.12, 0], s: [0.12, 0.2, 0.12], to: ph2 });
    const fl = [-1, 1].map((sx) => { const f = grp(pb, [sx * 0.19, 0.35, 0]); part(G.sph, "#1c2230", { p: [sx * 0.03, -0.1, 0], s: [0.04, 0.14, 0.07], to: f }); return f; });
    for (const fx3 of [-0.07, 0.07]) part(G.sph, "#ff9f1f", { p: [fx3, 0.02, 0.05], s: [0.06, 0.025, 0.09], to: pb, outline: false });
    const st = { spin: -9 };
    addAnim((t) => {
      const a = t * 0.9;
      pg.position.set(px + Math.cos(a) * 0.85, 0.03, pz + Math.sin(a) * 0.45);
      const sp = t - st.spin;
      pg.rotation.y = -a + (sp < 1.2 ? sp * 10 : 0);
      pb.rotation.z = Math.sin(t * 4) * 0.12; fl.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * (0.4 + Math.sin(t * 8) * 0.3)));
      shine.material.opacity = 0.18 + 0.1 * Math.sin(t * 1.7);
    });
    tapables.push([pg, () => { st.spin = opts.clock(); opts.toast("🐧 Pirouette!"); }]);
  }
  // Santas Schlitten mit Sack, Rudolph davor
  {
    const sx0 = 1.55, sz0 = NZ + 0.55;
    const sled = grp(ctx.scene, [sx0, 0, sz0]); sled.rotation.y = 0.35;
    part(G.box, "#c8202f", { p: [0, 0.45, 0], s: [1.1, 0.42, 0.7], to: sled });
    part(G.box, "#c8202f", { p: [-0.45, 0.75, 0], s: [0.22, 0.5, 0.72], to: sled });
    part(G.box, "#f4c430", { p: [0, 0.68, 0], s: [1.12, 0.05, 0.72], to: sled });
    for (const z of [-0.3, 0.3]) {
      part(G.box, "#f4c430", { p: [0, 0.12, z], s: [1.25, 0.05, 0.06], to: sled });
      part(G.tor, "#f4c430", { p: [0.62, 0.24, z], s: [0.12, 0.12, 0.2], to: sled });
      part(G.box, "#f4c430", { p: [-0.3, 0.25, z], s: [0.05, 0.22, 0.05], to: sled });
      part(G.box, "#f4c430", { p: [0.3, 0.25, z], s: [0.05, 0.22, 0.05], to: sled });
    }
    const sack = grp(sled, [-0.05, 0.75, 0]);
    part(G.sph, "#8a5a2a", { p: [0, 0.22, 0], s: [0.36, 0.34, 0.3], to: sack });
    part(G.cyl, "#5a3a1a", { p: [0, 0.52, 0], s: [0.08, 0.1, 0.08], to: sack });
    sled.add(gift(0.3, 0.68, 0.1, 0.36, "#2b4f9e", "#f4c430").root);
    addAnim((t) => { sack.scale.set(1 + Math.sin(t * 2.5) * 0.03, 1 - Math.sin(t * 2.5) * 0.03, 1); sack.rotation.z = (t % 5) < 0.6 ? Math.sin(t * 30) * 0.12 : 0; });
    tapables.push([sled, () => { sack.position.y = 1.2; setTimeout(() => (sack.position.y = 0.75), 260); opts.toast("🎁 Da raschelt was im Sack…"); }]);
  }
  const rud = rudolph(3.25, 0, NZ - 0.15, 1.1);
  rud.root.rotation.y = 0.5;
  // Will Rudolph fliegen, büxt er aus: er galoppiert vor dem Brett hin und her, ein Wichtel rennt ihm rufend hinterher.
  {
    const home = { x: 3.25, z: NZ - 0.15, ry: 0.5 }, X0 = -1.7, X1 = 3.0, SP = 1.7;
    const chaser = runElf(home.x + 1.2, NZ + 0.1, 1.7);
    chaser.root.rotation.x = -0.42;
    let rx = home.x, dir = -1, ex = home.x + 1.4, shoutT = 0;
    const SHOUTS = ["Halt, Rudolph!", "Bleib stehen!", "Rudolph!!", "STOPP!"];
    let shoutIx = 0; const shoutTex = [chaser.bub.material.map];
    addAnim((t, dt = 1 / 60) => {
      dt = Math.min(dt, 0.05);
      if (rud.ready) {
        rx += dir * SP * dt;
        if (rx < X0) { rx = X0; dir = 1; } else if (rx > X1) { rx = X1; dir = -1; }
        rud.root.position.set(rx, 0, home.z + Math.sin(t * 2.2) * 0.12);
        rud.root.rotation.y = dir > 0 ? 0.25 : Math.PI - 0.25;
        // der Wichtel bleibt ein Stück hinter Rudolph und holt nie ganz auf
        const tx = rx - dir * 1.3; ex += Math.sign(tx - ex) * Math.min(Math.abs(tx - ex), SP * 0.95 * dt);
        chaser.root.visible = true;
        chaser.root.position.set(ex, Math.abs(Math.sin(t * 14)) * 0.08, NZ + 0.15);
        chaser.root.rotation.y = tx > ex ? 0.6 : -0.6;
        chaser.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 14 + i * Math.PI) * 0.8));
        chaser.arms.forEach((a, i) => (a.rotation.z = (i ? -1 : 1) * (2.4 + Math.sin(t * 9 + i) * 0.4))); // Arme wedeln über dem Kopf
        // laut rufen: Blase 2,2 s an, 0,8 s aus, mit wechselndem Ruf
        shoutT += dt;
        if (shoutT > 3) { shoutT = 0; shoutIx = (shoutIx + 1) % SHOUTS.length; chaser.bub.material.map = shoutTex[shoutIx] || (shoutTex[shoutIx] = bubbleTex(SHOUTS[shoutIx])); }
        chaser.bub.visible = shoutT < 2.2;
        chaser.bub.position.x += ((ex > 0.6 ? -0.62 : 0.62) - chaser.bub.position.x) * Math.min(1, dt * 3); // zur Bildmitte hin, nie abgeschnitten
        chaser.bub.scale.x = (3 / 1.7) * (1 + 0.06 * Math.sin(t * 18)); // zittert vor Aufregung
      } else {
        rx = home.x; dir = -1; ex = home.x + 1.4; shoutT = 0;
        rud.root.position.set(home.x, 0, home.z); rud.root.rotation.y = home.ry;
        chaser.root.visible = false;
      }
    });
    rud.chaser = chaser;
  }
  const sno = snowman(-0.4, 0, NZ + 0.75, 1.05);
  const gifts = [gift(-1.2, 0, NZ + 1.4, 0.6, "#d62839", "#ffffff"), gift(0.55, 0, NZ + 1.2, 0.52, "#2f8a5a", "#ff5a6e"), gift(0.95, 0, NZ + 1.55, 0.42, "#c08bff", "#ffe14d")];
  for (const o of [rud.root, sno.root, ...gifts.map((g) => g.root)]) o.rotation.x = -0.42;
  tree(-5.2, H(-5.2, NZ), NZ, 0.7, true); tree(5.6, H(5.6, NZ - 0.6), NZ - 0.6, 0.75, true);

  // ---------- Wichtel auf dem Nachbardach ----------
  const elfHouse = houses[ki === 0 ? 1 : ki - 1];
  const E = elf(elfHouse, 0.95);
  addAnim((t) => {
    const c = t % 6, hopPh = (t * 1.6) % 1, ridge = elfHouse.ridge;
    E.root.position.set(Math.sin(t * 0.55) * 0.16, ridge - 0.02 + Math.abs(Math.sin(hopPh * Math.PI)) * 0.14, 0.05);
    E.body.scale.set(1 + (hopPh < 0.1 ? 0.15 : 0), 1 - (hopPh < 0.1 ? 0.15 : 0), 1);
    E.head.rotation.z = Math.sin(t * 3) * 0.15; E.hat.rotation.z = Math.sin(t * 3.4 - 1) * 0.3;
    if (c > 3 && c < 4.6) {
      const k = (c - 3) / 1.6;
      E.arm.rotation.z = k < 0.25 ? -k * 8 : 1.5; E.ball.visible = k > 0.25;
      E.ball.position.set(E.root.position.x + 0.2 + k * 1.2, E.root.position.y + 0.35 + Math.sin(k * Math.PI) * 0.8 - k * 0.6, 0.1);
      E.poof.material.opacity = 0;
    } else {
      E.arm.rotation.z = Math.sin(t * 5) * 0.3; E.ball.visible = false;
      const pk = c - 4.6; E.poof.position.set(E.root.position.x + 1.4, E.root.position.y - 0.25, 0.15);
      E.poof.material.opacity = pk > 0 && pk < 0.5 ? (0.5 - pk) * 2 : 0; E.poof.scale.setScalar(0.3 + pk * 2);
    }
  });

  // ---------- Vögel ----------
  for (let i = 0; i < 6; i++) {
    const b = grp(scene), body = grp(b);
    part(G.sph, i % 2 ? "#d62839" : "#3a4f8a", { s: [0.12, 0.08, 0.08], to: body });
    part(G.sph, "#f6f6f2", { p: [0.05, -0.02, 0], s: [0.06, 0.05, 0.06], to: body, outline: false });
    part(G.cone, "#ffb020", { p: [0.14, 0.01, 0], r: [0, 0, -Math.PI / 2], s: [0.025, 0.06, 0.025], to: body, outline: false });
    const wg = [-1, 1].map((s) => { const w = grp(body, [0, 0.03, s * 0.05]); part(G.box, i % 2 ? "#a51d2d" : "#24356a", { p: [0, 0, s * 0.11], s: [0.1, 0.02, 0.2], to: w }); return w; });
    const R0 = 2.2 + i * 0.6, sp = 0.35 + i * 0.05, cz = FRONTZ - 2, ph = i * 1.7, hy = 3.2 + i * 0.35;
    addAnim((t) => {
      const a = t * sp + ph;
      b.position.set(Math.cos(a) * R0 * 1.6, hy + Math.sin(t * 1.3 + i) * 0.3, cz + Math.sin(a) * R0 * 0.6);
      b.rotation.y = -a - Math.PI / 2; b.rotation.z = Math.sin(t * 1.3 + i) * 0.15;
      wg.forEach((w, k) => (w.rotation.x = (k ? 1 : -1) * Math.sin(t * 14 + i) * 0.7));
    });
  }

  // ---------- Himmel: Nordlicht, Mond, Sterne, Schlitten ----------
  {
    const aur = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: `uniform float t; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.y += sin(p.x*0.25 + t*0.6)*1.2 + sin(p.x*0.6 - t*0.9)*0.4; p.z += sin(p.x*0.3 + t*0.4)*2.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float t; varying vec2 vUv; void main(){ float band = smoothstep(0.0,0.35,vUv.y)*(1.0-smoothstep(0.35,1.0,vUv.y)); float flick = 0.6+0.4*sin(vUv.x*40.0 + t*2.0)*sin(vUv.x*13.0 - t); vec3 c = mix(vec3(0.15,1.0,0.55), vec3(0.6,0.3,1.0), vUv.y); float edge = smoothstep(0.0,0.15,vUv.x)*(1.0-smoothstep(0.85,1.0,vUv.x)); gl_FragColor = vec4(c, band*flick*edge*0.55); }`,
    });
    for (const [y, z, rot] of [[13, -40, 0.05], [15, -46, -0.08]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 7, 120, 1), aur); m.position.set(0, y, z); m.rotation.z = rot; scene.add(m);
    }
    const moon = part(G.sph, "#fff4c9", { em: "#ffe9a0", ei: 0.9, p: [-11, 16, -42], s: 2.2, outline: false }); moon.material.fog = false;
    scene.add(moon); glow("#fff1b0", 12, scene, [-11, 16, -41], 0.4).material.fog = false;
    const n = 260, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 90; pos[i * 3 + 1] = 6 + Math.random() * 30; pos[i * 3 + 2] = -50; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const stars = [0, 1].map((k) => { const p = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowTex, size: 0.8 + k * 0.3, color: "#fff8e0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); p.rotation.z = k * 0.3; scene.add(p); return p; });
    const sl = grp(scene); const dark = "#0d1430";
    part(G.box, dark, { s: [1.4, 0.5, 0.5], to: sl, outline: false });
    part(G.sph, dark, { p: [0, 0.55, 0], s: [0.32, 0.42, 0.25], to: sl, outline: false });
    for (let i = 0; i < 3; i++) part(G.sph, dark, { p: [1.5 + i * 0.95, 0.15, 0], s: [0.38, 0.22, 0.15], to: sl, outline: false });
    const sn = glow("#ff3344", 1.1, sl, [3.75, 0.25, 0.1], 1);
    addAnim((t) => {
      aur.uniforms.t.value = t;
      stars[0].material.opacity = 0.6 + 0.4 * Math.sin(t * 1.7); stars[1].material.opacity = 0.6 + 0.4 * Math.sin(t * 2.3 + 2);
      const per = opts.fest ? 7 : 20, c = (t % per) / per; // Festtage: Schlitten fliegt öfter
      sl.position.set(-30 + c * 60, 12 + Math.sin(c * 9) * 0.8, -38); sl.rotation.z = Math.cos(c * 9) * 0.1;
      sn.material.opacity = 0.6 + 0.4 * Math.sin(t * 8);
    });
  }
  // Schnee
  {
    const n = 900, p = new Float32Array(n * 3), sp = [];
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 24; p[i * 3 + 1] = Math.random() * 14 - 1; p[i * 3 + 2] = -16 + Math.random() * 30; sp.push(0.4 + Math.random() * 0.7); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex, size: 0.14, color: "#ffffff", transparent: true, opacity: 0.85, depthWrite: false }));
    pts.renderOrder = 5; scene.add(pts);
    addAnim((t, dt) => {
      for (let i = 0; i < n; i++) { p[i * 3 + 1] -= sp[i] * dt; p[i * 3] += Math.sin(t * 0.8 + i) * 0.15 * dt; if (p[i * 3 + 1] < -1) p[i * 3 + 1] = 13; }
      g.attributes.position.needsUpdate = true;
    });
  }
  // Kamin-Funken nur, wenn das Level einen Kamin-Eingang hat
  kamin.setActive = (on) => {
    kamin.active = on;
    kamin.ember.visible = on; kamin.sparks.forEach((s) => (s.visible = on)); kamin.flames.forEach((f) => (f.visible = on)); if (!on) kamin.bub.visible = false;
  };
  kamin.setActive(false);
  // größere, unsichtbare Trefferfläche für den Baumstern
  const starHit = new THREE.Mesh(G.sph, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  starHit.position.copy(bigTree.star.position); starHit.scale.setScalar(0.36); bigTree.star.parent.add(starHit);
  bigTree.starHit = starHit;
  // Freischalt-Baum mitten auf dem leeren Brett (im Menü, wenn das Geheimnis wartet); wächst beim Erscheinen
  const boardTree = tree(0, TRAY + 0.1, 0.3, 1.7, true);
  boardTree.pulse = true; boardTree.visible = false; boardTree.want = () => false;
  {
    let k = 0;
    addAnim((t, dt) => {
      const on = boardTree.want();
      k = on ? Math.min(1, k + (dt || 0.016) * 2.5) : 0;
      boardTree.visible = k > 0;
      const e = 1 - (1 - k) ** 3, bounce = 1 + Math.sin(k * Math.PI) * 0.12;
      boardTree.scale.setScalar(1.7 * Math.max(0.001, e * bounce));
    });
  }
  const boardHit = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  boardHit.position.set(0, 1.05, 0); boardHit.scale.set(1.6, 2.2, 1.6); boardTree.add(boardHit);
  boardTree.hit = boardHit;
  // Tipp-Wichtel (elf.js): steht im Menü auf dem leeren Brett, im Level vorn im Schnee, winkt und ruft den Namen
  const tipElf = (() => {
    const SC = 2.4, e = runElf(0, 0, SC);
    e.root.rotation.x = -0.42;
    // unsichtbare Trefferfläche: Wichtel samt Sprechblase
    const hit = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.set(0, 0.8, 0.1); hit.scale.set(1.2, 1.7, 0.3); e.root.add(hit);
    e.bub.position.set(0.12, 1.3, 0);
    const PLACE = { menu: [0, TRAY, 1.6], game: [-0.3, 0, NZ + 2.0] };
    let k = 0, want = false, calling = false, t0 = 0, y = 0, called = "", tex = [];
    addAnim((t, dt = 1 / 60) => {
      k = Math.max(0, Math.min(1, k + (want ? 3 : -4) * Math.min(dt, 0.05)));
      e.root.visible = k > 0;
      if (!k) return;
      t0 += dt;
      e.root.scale.setScalar(SC * Math.max(0.001, k * (1 + Math.sin(k * Math.PI) * 0.25)));
      e.root.position.y = y + (calling ? Math.abs(Math.sin(t * 6)) * 0.18 : 0); // hüpft, bis er angetippt wird
      e.arms.forEach((a, i) => (a.rotation.z = (i ? -1 : 1) * (calling ? 2.4 + Math.sin(t * 9 + i) * 0.4 : 0.6)));
      e.bub.visible = calling && t0 % 3 < 2.3;
      if (tex.length) e.bub.material.map = tex[Math.floor(t0 / 3) % tex.length];
    });
    return {
      root: e.root, hit, bub: e.bub,
      call(name, place) {
        if (name !== called) { tex.forEach((x) => x.dispose()); tex = [`${name}!`, `Hey, ${name}!`].map(bubbleTex); called = name; }
        const p = PLACE[place]; e.root.position.set(...p); y = p[1];
        want = calling = true; t0 = 0;
      },
      talk() { calling = false; },
      hide() { want = calling = false; },
      get name() { return called; }, get calling() { return calling; }, get shown() { return want; },
    };
  })();
  // Festtage (6.12., 24.12.): Lichterketten vom Marktbaum ins Dorf
  if (opts.fest) {
    const top = new THREE.Vector3(); bigTree.star.getWorldPosition(top);
    const cols = ["#ff4d5e", "#ffd34d", "#4dc3ff", "#8cff7a", "#ff8cf0"], lamps = [];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, end = new THREE.Vector3(top.x + Math.cos(a) * 3.4, bigTree.position.y + 0.3, top.z + Math.sin(a) * 2.2);
      for (let i = 1; i < 10; i++) {
        const f = i / 10, p = top.clone().lerp(end, f); p.y -= Math.sin(f * Math.PI) * 0.5;
        lamps.push(glow(cols[(k + i) % 5], 0.32, scene, [p.x, p.y, p.z], 0.9));
      }
    }
    addAnim((t) => lamps.forEach((l, i) => (l.material.opacity = ((t * 3 + i * 0.37) % 2) < 1.3 ? 0.95 : 0.2)));
  }
  return { kamin, houses, rud, sno, gifts, bigTree, boardTree, tipElf, train, tapables, fest: opts.fest || 0 };
}
