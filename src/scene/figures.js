// Figuren und Bauten der Comic-Welt (aus dem Prototyp übernommen)
import * as THREE from "three";
import { ctx, addAnim, grad, part, G, grp, glow, bubbleSprite } from "./toon.js";

// ---------- Bäume ----------
export function tree(x, y, z, s, lights = true) {
  const g = grp(ctx.scene, [x, y, z]); g.scale.setScalar(s);
  const sway = grp(g);
  part(G.cyl, "#6b3d1f", { p: [0, 0.15, 0], s: [0.12, 0.3, 0.12], to: sway });
  const layers = [[0.75, 0.9, 0.55], [0.6, 0.8, 1.05], [0.42, 0.7, 1.5]];
  const bulbs = [];
  layers.forEach(([r, h, yy], i) => {
    part(G.cone, "#1f7a4a", { p: [0, yy, 0], s: [r, h, r], to: sway });
    part(G.cone, "#f4f8ff", { p: [0, yy + h * 0.36, 0], s: [r * 0.42, h * 0.28, r * 0.42], to: sway, outline: false });
    if (lights) for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2 + i, col = ["#ff4d5e", "#ffd34d", "#4dc3ff", "#8cff7a"][(k + i) % 4];
      const b = part(G.sphLo, col, { em: col, ei: 1.2, p: [Math.sin(a) * r * 0.72, yy - h * 0.32, Math.cos(a) * r * 0.72], s: 0.07, to: sway, outline: false });
      bulbs.push([b, glow(col, 0.42, sway, [b.position.x, b.position.y, b.position.z + 0.05], 0.7)]);
    }
  });
  const star = part(G.sph, "#ffd34d", { em: "#ffb400", ei: 1, p: [0, 1.95, 0], s: [0.13, 0.13, 0.06], to: sway });
  const sg = glow("#ffd34d", 0.9, sway, [0, 1.95, 0.1], 0.9);
  const ph = Math.random() * 6;
  addAnim((t) => {
    sway.rotation.z = Math.sin(t * 1.3 + ph) * 0.05; sway.scale.y = 1 + Math.sin(t * 2.6 + ph) * 0.015;
    bulbs.forEach(([b, gl], i) => { const on = ((t * 2 + i * 0.7 + ph) % 3) < 2; gl.material.opacity = on ? 0.75 : 0.1; b.visible = true; b.scale.setScalar(on ? 0.08 : 0.055); });
    // g.pulse: Stern pulsiert kräftig (Geheimnis wartet)
    const pk = g.pulse ? 1 + 0.45 * Math.abs(Math.sin(t * 4)) : 1;
    sg.scale.setScalar((0.8 + Math.sin(t * 3 + ph) * 0.15) * (g.pulse ? 1.6 * pk : 1)); star.rotation.z = t * (g.pulse ? 3 : 0.8);
    star.scale.set(0.13 * pk, 0.13 * pk, 0.06 * pk);
  });
  g.star = star;
  return g;
}

// ---------- Häuser + Kamin ----------
export function triGeo(w, h, d) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
}
export function snowCapGeo(w, h, d) {
  const s = new THREE.Shape(), o = 0.1, th = 0.13;
  s.moveTo(-w / 2 - o, -0.04); s.lineTo(0, h + 0.09); s.lineTo(w / 2 + o, -0.04); s.lineTo(w / 2 + o - 0.05, -0.04 - th);
  s.lineTo(0, h - th * 0.9); s.lineTo(-w / 2 - o + 0.05, -0.04 - th); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d + 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  g.translate(0, 0, -(d + 0.12) / 2); return g;
}
export function smoke(parent, p, rate = 1, color = "#e9eef9") {
  const list = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(G.sph, new THREE.MeshToonMaterial({ color, gradientMap: grad, transparent: true }));
    m.position.set(...p); parent.add(m); list.push({ m, off: i / 7 });
  }
  const o = { list, p, rate, burst: 0 };
  addAnim((t, dt) => {
    o.burst = Math.max(0, o.burst - dt);
    for (const q of list) {
      const life = ((t * 0.35 * o.rate + q.off) % 1);
      const b = o.burst > 0 ? 1.6 : 1;
      q.m.position.set(p[0] + Math.sin(life * 5 + q.off * 9) * 0.12 + life * 0.35, p[1] + life * 1.3 * b, p[2]);
      q.m.scale.setScalar((0.08 + life * 0.26) * b);
      q.m.material.opacity = life < 0.1 ? life * 10 : 1 - (life - 0.1) / 0.9;
    }
  });
  return o;
}
export function house(x, y, z, w, hb, wall, roof, opts = {}) {
  const g = grp(ctx.scene, [x, y, z]); const body = grp(g);
  const d = 0.9;
  part(G.box, wall, { p: [0, hb / 2, 0], s: [w, hb, d], to: body });
  const rh = w * 0.62;
  part(triGeo(w + 0.08, rh, d + 0.04), roof, { p: [0, hb, 0], to: body });
  part(snowCapGeo(w + 0.08, rh, d + 0.04), "#f4f8ff", { p: [0, hb, 0], to: body });
  // Fenster
  const wins = [];
  const nw = w > 1.1 ? 2 : 1;
  for (let i = 0; i < nw; i++) {
    const xx = nw === 1 ? 0 : (i - 0.5) * w * 0.45;
    part(G.box, "#4a2a18", { p: [xx, hb * 0.62, d / 2 + 0.01], s: [0.3, 0.3, 0.04], to: body, outline: false });
    const wm = part(G.box, "#ffd56a", { em: "#ffb840", ei: 1, p: [xx, hb * 0.62, d / 2 + 0.03], s: [0.22, 0.22, 0.02], to: body, outline: false });
    part(G.box, "#4a2a18", { p: [xx, hb * 0.62, d / 2 + 0.045], s: [0.03, 0.22, 0.01], to: body, outline: false });
    part(G.box, "#4a2a18", { p: [xx, hb * 0.62, d / 2 + 0.045], s: [0.22, 0.03, 0.01], to: body, outline: false });
    wins.push([wm, glow("#ffc24d", 0.75, body, [xx, hb * 0.62, d / 2 + 0.1], 0.55)]);
  }
  // Kranz
  if (opts.wreath) {
    part(G.tor, "#1f7a4a", { p: [0, hb * 0.25 + 0.05, d / 2 + 0.05], s: 0.12, to: body });
    part(G.sph, "#d62839", { p: [0, hb * 0.25 - 0.06, d / 2 + 0.1], s: 0.04, to: body, outline: false });
  }
  // Kamin
  const cw = opts.kamin ? 0.32 : 0.22, chx = (opts.chx ?? 0.25) * w;
  const chimTop = hb + rh * (1 - Math.abs(chx) / (w / 2)) + (opts.kamin ? 0.42 : 0.3);
  const chim = grp(body, [chx, 0, -0.1]);
  const ch = chimTop - hb - 0.05;
  part(G.box, "#a8442f", { p: [0, hb + 0.05 + ch / 2, 0], s: [cw, ch, cw], to: chim });
  part(G.box, "#8a3524", { p: [0, chimTop + 0.04, 0], s: [cw + 0.08, 0.09, cw + 0.08], to: chim });
  part(G.sph, "#f4f8ff", { p: [0, chimTop + 0.1, 0], s: [cw * 0.62, 0.06, cw * 0.62], to: chim });
  // Ziegelfugen
  for (let k = 0; k < 3; k++) part(G.box, "#6e2a1c", { p: [0, hb + 0.2 + k * 0.14, cw / 2 + 0.005], s: [cw, 0.015, 0.01], to: chim, outline: false });
  const sm = smoke(chim, [0, chimTop + 0.15, 0], opts.kamin ? 1.4 : 0.9);
  const ph = Math.random() * 9;
  const st = { g, body, chim, sm, bounce: -9, chimTop, ridge: hb + rh };
  if (opts.kamin) {
    // Funken + Glut aus dem Kamin: das Geheimnis
    // Lichtschein normal gemischt (additiv verschwände er auf dem hellen Schnee), dazu echte Flammen
    st.ember = glow("#ff7a1a", 2.2, chim, [0, chimTop + 0.35, 0.05], 0.8);
    st.ember.material.blending = THREE.NormalBlending;
    st.flames = [["#ff5a14", 0.42, 1.05, 0], ["#ff9a1f", 0.3, 0.78, 0.06], ["#ffe14a", 0.17, 0.48, 0.12]].map(([c, r, h, z]) => {
      const m = new THREE.Mesh(G.cone, new THREE.MeshBasicMaterial({ color: c }));
      m.scale.set(r, h, r); m.position.set(0, chimTop + 0.1 + h / 2, z); m.userData.h = h;
      chim.add(m); return m;
    });
    st.sparks = [];
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(G.sph, new THREE.MeshBasicMaterial({ color: i % 2 ? "#ffcf3a" : "#ff7a1a", transparent: true }));
      sp.raycast = () => {}; chim.add(sp); st.sparks.push(sp);
    }
    st.bub = bubbleSprite("Psst…?", 1.7); st.bub.position.set(0.8, chimTop + 1.1, 0.3); chim.add(st.bub);
  }
  addAnim((t) => {
    wins.forEach(([wm, gl], i) => { const f = 0.85 + 0.15 * Math.sin(t * 7 + i * 3 + ph) * Math.sin(t * 2.3 + ph); gl.material.opacity = 0.5 * f; });
    const bt = t - st.bounce;
    if (bt < 0.8) { const e = Math.sin(bt * 18) * Math.exp(-bt * 5); body.scale.set(1 + e * 0.12, 1 - e * 0.16, 1); }
    else { body.scale.set(1, 1 + Math.sin(t * 1.7 + ph) * 0.008, 1); }
    if (st.ember && st.active !== false) {
      st.ember.material.opacity = 0.55 + 0.25 * Math.sin(t * 9) * Math.sin(t * 4.1);
      st.flames.forEach((f, i) => {
        const k = 0.85 + 0.2 * Math.sin(t * (13 + i * 4) + i) * Math.sin(t * 7.3 + i * 2);
        f.scale.y = f.userData.h * k; f.position.y = st.chimTop + 0.1 + f.scale.y / 2; f.rotation.z = Math.sin(t * 6 + i) * 0.12;
      });
      st.sparks.forEach((s, i) => { const l = (t * 0.7 + i / 8) % 1; s.position.set(Math.sin(i * 7 + t * 3) * 0.25 * l, st.chimTop + 0.6 + l * 1.5, 0.05); s.material.opacity = 1 - l; s.scale.setScalar(0.09 * (1 - l) + 0.03); });
      const c = (t % 5);
      st.bub.visible = c > 2.2 && c < 4.8;
      if (st.bub.visible) { const k = Math.min(1, (c - 2.2) * 6); st.bub.scale.set(1.7 * k, 1.7 * 170 / 320 * k, 1); st.bub.position.y = st.chimTop + 1.1 + Math.sin(t * 5) * 0.04; }
      chim.rotation.z = c > 4 && c < 4.6 ? Math.sin(t * 50) * 0.05 : 0;
    }
  });
  return st;
}

// ---------- Weihnachtsmann ----------
export function santa(x, y, z, s) {
  const root = grp(ctx.scene, [x, y, z]); root.scale.setScalar(s); root.rotation.y = -0.25;
  const hop = grp(root), body = grp(hop);
  const red = "#d62839", white = "#f6f6f2", skin = "#f2c1a0", black = "#231a1f";
  // Stiefel
  part(G.sph, black, { p: [-0.2, 0.08, 0.05], s: [0.16, 0.12, 0.22], to: root });
  part(G.sph, black, { p: [0.2, 0.08, 0.05], s: [0.16, 0.12, 0.22], to: root });
  part(G.sph, red, { p: [0, 0.6, 0], s: [0.52, 0.55, 0.46], to: body });
  part(G.tor, white, { p: [0, 0.18, 0], r: [Math.PI / 2, 0, 0], s: [0.44, 0.4, 0.5], to: body });
  part(G.cyl, black, { p: [0, 0.52, 0], s: [0.53, 0.1, 0.47], to: body });
  part(G.box, "#f4c430", { p: [0, 0.52, 0.47], s: [0.16, 0.13, 0.04], to: body });
  part(G.box, white, { p: [0, 0.82, 0.42], s: [0.1, 0.36, 0.06], to: body, outline: false });
  // Arme
  const armL = grp(body, [-0.48, 0.82, 0]), armR = grp(body, [0.48, 0.82, 0]);
  for (const [a, sx] of [[armL, -1], [armR, 1]]) {
    part(G.sph, red, { p: [sx * 0.1, -0.2, 0], s: [0.14, 0.3, 0.14], r: [0, 0, sx * 0.35], to: a });
    part(G.tor, white, { p: [sx * 0.2, -0.44, 0], r: [Math.PI / 2, 0, sx * 0.35], s: 0.11, to: a });
    part(G.sph, "#2f7a3c", { p: [sx * 0.23, -0.53, 0], s: 0.11, to: a });
  }
  // Kopf
  const head = grp(body, [0, 1.17, 0]);
  part(G.sph, skin, { s: [0.3, 0.29, 0.28], to: head });
  part(G.sph, white, { p: [0, -0.15, 0.12], s: [0.3, 0.28, 0.2], to: head });
  part(G.sph, white, { p: [-0.09, -0.04, 0.25], s: [0.11, 0.05, 0.05], r: [0, 0, 0.3], to: head });
  part(G.sph, white, { p: [0.09, -0.04, 0.25], s: [0.11, 0.05, 0.05], r: [0, 0, -0.3], to: head });
  part(G.sph, "#e98a7a", { p: [0, 0.01, 0.28], s: 0.055, to: head });
  part(G.sph, "#ff8f9a", { p: [-0.17, -0.0, 0.2], s: [0.06, 0.04, 0.03], to: head, outline: false });
  part(G.sph, "#ff8f9a", { p: [0.17, -0.0, 0.2], s: [0.06, 0.04, 0.03], to: head, outline: false });
  const eyes = [part(G.sph, black, { p: [-0.09, 0.08, 0.25], s: [0.035, 0.05, 0.03], to: head, outline: false }),
    part(G.sph, black, { p: [0.09, 0.08, 0.25], s: [0.035, 0.05, 0.03], to: head, outline: false })];
  part(G.box, white, { p: [-0.09, 0.15, 0.25], s: [0.09, 0.025, 0.02], r: [0, 0, 0.2], to: head, outline: false });
  part(G.box, white, { p: [0.09, 0.15, 0.25], s: [0.09, 0.025, 0.02], r: [0, 0, -0.2], to: head, outline: false });
  // Mütze mit schwingender Spitze
  part(G.tor, white, { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0], s: [0.28, 0.28, 0.35], to: head });
  const hat = grp(head, [0, 0.22, 0]);
  part(G.cone, red, { p: [0, 0.2, 0], s: [0.26, 0.42, 0.26], to: hat });
  const tip = grp(hat, [0, 0.38, 0]);
  part(G.cone, red, { p: [0.08, 0.06, 0], r: [0, 0, -0.9], s: [0.1, 0.24, 0.1], to: tip });
  part(G.sph, white, { p: [0.2, 0.12, 0], s: 0.09, to: tip });
  const bub = bubbleSprite("Ho ho ho!", 1.5); bub.position.set(0.6, 2.05, 0.2); root.add(bub);
  const st = { root, jump: -9, dance: -9 };
  addAnim((t) => {
    const breathe = Math.sin(t * 2.2);
    body.scale.set(1 - breathe * 0.015, 1 + breathe * 0.025, 1 - breathe * 0.015);
    const jt = t - st.jump, dt2 = t - st.dance;
    hop.rotation.y = dt2 < 3.2 ? Math.sin(dt2 * Math.PI / 3.2) * Math.PI * 2 * (dt2 / 3.2) : 0;
    if (dt2 < 3.2) { // Tanz: Hüpfen, Arme im Takt, eine Drehung
      hop.position.y = Math.abs(Math.sin(dt2 * 7)) * 0.22;
      armL.rotation.z = -1.2 - Math.sin(dt2 * 14) * 1.1; armR.rotation.z = 1.2 - Math.sin(dt2 * 14) * 1.1;
      body.rotation.z = Math.sin(dt2 * 7) * 0.18; bub.visible = true;
    } else if (jt < 1.2) {
      hop.position.y = Math.max(0, Math.sin(jt * Math.PI / 0.6)) * 0.35 * (jt < 0.6 ? 1 : 0.4);
      armL.rotation.z = -2.4 + Math.sin(jt * 20) * 0.2; armR.rotation.z = 2.4 - Math.sin(jt * 20) * 0.2;
      body.rotation.z = Math.sin(jt * 14) * 0.08; bub.visible = true;
    } else {
      hop.position.y = 0; body.rotation.z = Math.sin(t * 1.1) * 0.03;
      const wv = (t % 6) < 2.4;
      armR.rotation.z = wv ? 2.3 + Math.sin(t * 11) * 0.35 : 0.1 + Math.sin(t * 1.5) * 0.05;
      armL.rotation.z = -0.1 - Math.sin(t * 1.5) * 0.05;
      bub.visible = (t % 13) > 10.5;
    }
    head.rotation.y = Math.sin(t * 0.7) * 0.45; head.rotation.z = Math.sin(t * 1.4) * 0.06;
    hat.rotation.z = Math.sin(t * 2.2 - 0.5) * 0.12; tip.rotation.z = Math.sin(t * 2.2 - 1.3) * 0.35;
    const bl = (t % 3.7) < 0.12 ? 0.1 : 1; eyes.forEach((e) => (e.scale.y = 0.05 * bl));
  });
  return st;
}

// ---------- Rudolph ----------
export function rudolph(x, y, z, s) {
  const root = grp(ctx.scene, [x, y, z]); root.scale.setScalar(s); root.rotation.y = 0.55;
  const hop = grp(root), body = grp(hop, [0, 0.62, 0]);
  const brown = "#9a5b34", light = "#d9a877", dark = "#4a2a18", horn = "#e8cf9a";
  part(G.sph, brown, { s: [0.42, 0.27, 0.26], to: body });
  part(G.sph, light, { p: [0, -0.08, 0.13], s: [0.28, 0.17, 0.15], to: body, outline: false });
  const legs = [];
  for (const [lx, lz] of [[-0.26, 0.12], [-0.26, -0.12], [0.26, 0.12], [0.26, -0.12]]) {
    const l = grp(body, [lx, -0.1, lz]);
    part(G.cyl, brown, { p: [0, -0.24, 0], s: [0.06, 0.44, 0.06], to: l });
    part(G.cyl, dark, { p: [0, -0.48, 0], s: [0.075, 0.08, 0.075], to: l });
    legs.push(l);
  }
  const tail = grp(body, [-0.42, 0.1, 0]);
  part(G.sph, "#f6f6f2", { p: [-0.04, 0.04, 0], s: [0.08, 0.1, 0.07], to: tail });
  const neck = grp(body, [0.3, 0.12, 0]);
  part(G.cyl, brown, { p: [0.06, 0.18, 0], r: [0, 0, -0.5], s: [0.11, 0.36, 0.11], to: neck });
  const head = grp(neck, [0.17, 0.4, 0]);
  part(G.sph, brown, { s: [0.2, 0.18, 0.17], to: head });
  part(G.sph, light, { p: [0.17, -0.05, 0], s: [0.15, 0.1, 0.11], to: head });
  const nose = part(G.sph, "#ff2a3a", { em: "#ff1a2a", ei: 1, p: [0.31, -0.03, 0], s: 0.075, to: head });
  const ng = glow("#ff3344", 0.9, head, [0.34, -0.03, 0.06], 0.9);
  const eyes = [];
  for (const ez of [0.09, -0.09]) {
    part(G.sph, "#ffffff", { p: [0.07, 0.07, ez], s: [0.05, 0.06, 0.04], to: head, outline: false });
    eyes.push(part(G.sph, "#151515", { p: [0.1, 0.07, ez * 1.15], s: [0.025, 0.035, 0.02], to: head, outline: false }));
  }
  const ears = [];
  for (const ez of [1, -1]) {
    const e = grp(head, [-0.05, 0.1, ez * 0.15]);
    part(G.sph, brown, { p: [0, 0, ez * 0.06], s: [0.05, 0.03, 0.1], to: e }); ears.push(e);
    const a = grp(head, [-0.04, 0.15, ez * 0.07]);
    part(G.cyl, horn, { p: [0, 0.14, 0], r: [ez * 0.35, 0, -0.2], s: [0.025, 0.3, 0.025], to: a });
    part(G.cyl, horn, { p: [-0.07, 0.2, ez * 0.04], r: [ez * 0.3, 0, 0.9], s: [0.02, 0.16, 0.02], to: a });
    part(G.cyl, horn, { p: [0.05, 0.26, ez * 0.05], r: [ez * 0.3, 0, -0.9], s: [0.02, 0.12, 0.02], to: a });
  }
  // unsichtbare Trefferfläche: ein Tipp zwischen Beine, Hals und Geweih zählt auch
  const hit = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hit.position.set(0.12, 0.75, 0); hit.scale.set(1.3, 1.5, 0.5); root.add(hit);
  // ready: will fliegen; run: büxt gerade aus; rest: Sekunden seit dem Ausbüxen; quiet: Tipp-Wichtel ist da
  const st = { root, taps: 0, flare: -9, grow: 0, ready: false, run: false, rest: 0, quiet: false };
  addAnim((t, dt = 1 / 60) => {
    const ft = t - st.flare;
    // ruhig glühen; bereit für den Nachtflug: Nase blinkt; nur beim Ausbüxen größer und ständig am Hüpfen
    st.grow += ((st.run ? 1 : 0) - st.grow) * Math.min(1, dt * 4);
    root.scale.setScalar(s * (1 + 0.3 * st.grow));
    const blink = st.ready && !st.quiet ? ((t * 3) % 1 < 0.5 ? 3.6 : 0.6) : 0.8 + 0.1 * Math.sin(t * 2);
    const f = ft < 1.5 ? 3.2 - ft * 1.3 : blink;
    ng.scale.setScalar((0.55 + 0.45 * f) * (1 + 0.35 * st.grow)); ng.material.opacity = Math.min(1, 0.35 + 0.5 * f);
    nose.material.emissiveIntensity = 0.6 + 0.6 * f;
    head.rotation.z = Math.sin(t * 1.6) * 0.12 - 0.05; head.rotation.y = Math.sin(t * 0.8) * 0.3;
    tail.rotation.z = Math.sin(t * 14) * 0.5;
    ears[0].rotation.x = (t % 4) < 0.25 ? Math.sin(t * 60) * 0.5 : 0;
    ears[1].rotation.x = ((t + 1.7) % 5) < 0.25 ? Math.sin(t * 60) * 0.5 : 0;
    body.scale.y = 1 + Math.sin(t * 2.4) * 0.02;
    const hc = st.run ? (t % 1.1) * (0.5 / 0.55) : st.quiet ? 9 : st.ready ? (st.rest + 1) % 60 : t % 8; // kleiner Hüpfer ab und zu, bereit: einmal je Minute, beim Ausbüxen ständig
    if (hc < 0.5 || ft < 0.6) {
      const k = ft < 0.6 ? ft / 0.6 : hc / 0.5;
      hop.position.y = Math.sin(k * Math.PI) * 0.3;
      legs.forEach((l, i) => (l.rotation.z = Math.sin(k * Math.PI) * (i < 2 ? -0.5 : 0.5)));
    } else { hop.position.y = 0; legs.forEach((l) => (l.rotation.z = 0)); }
    const bl = (t % 3.1) < 0.1 ? 0.2 : 1; eyes.forEach((e) => (e.scale.y = 0.035 * bl));
  });
  return st;
}

// ---------- Schneemann ----------
export function snowman(x, y, z, s) {
  const root = grp(ctx.scene, [x, y, z]); root.scale.setScalar(s); root.rotation.y = -0.4;
  const wob = grp(root);
  const w = "#f4f8ff";
  part(G.sph, w, { p: [0, 0.32, 0], s: 0.36, to: wob });
  const mid = grp(wob, [0, 0.84, 0]);
  part(G.sph, w, { s: 0.27, to: mid });
  for (const yy of [0.08, -0.08]) part(G.sph, "#1b1b22", { p: [0, yy, 0.26], s: 0.035, to: mid, outline: false });
  const armL = grp(mid, [-0.24, 0.04, 0]), armR = grp(mid, [0.24, 0.04, 0]);
  part(G.cyl, "#6b3d1f", { p: [-0.22, 0.08, 0], r: [0, 0, 1.2], s: [0.025, 0.48, 0.025], to: armL });
  part(G.cyl, "#6b3d1f", { p: [0.22, 0.08, 0], r: [0, 0, -1.2], s: [0.025, 0.48, 0.025], to: armR });
  part(G.cyl, "#6b3d1f", { p: [0.36, 0.2, 0], r: [0, 0, -0.3], s: [0.02, 0.16, 0.02], to: armR });
  const head = grp(wob, [0, 1.25, 0]);
  part(G.sph, w, { s: 0.2, to: head });
  part(G.cone, "#ff8a1f", { p: [0, -0.01, 0.27], r: [Math.PI / 2, 0, 0], s: [0.04, 0.2, 0.04], to: head });
  const eyes = [];
  for (const ex of [-0.07, 0.07]) eyes.push(part(G.sph, "#1b1b22", { p: [ex, 0.06, 0.18], s: 0.03, to: head, outline: false }));
  for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.3; part(G.sph, "#1b1b22", { p: [Math.sin(a) * 0.12, -0.08 - Math.cos(a) * 0.03 + 0.03, 0.17], s: 0.018, to: head, outline: false }); }
  part(G.tor, "#d62839", { p: [0, 1.07, 0], r: [Math.PI / 2, 0, 0], s: [0.21, 0.21, 0.3], to: wob });
  const scarf = grp(wob, [0.12, 1.04, 0.16]);
  part(G.box, "#d62839", { p: [0, -0.14, 0], s: [0.09, 0.28, 0.04], to: scarf });
  const hat = grp(head, [0, 0.15, 0]);
  part(G.cyl, "#1b1b22", { p: [0, 0.02, 0], s: [0.24, 0.03, 0.24], to: hat });
  part(G.cyl, "#1b1b22", { p: [0, 0.16, 0], s: [0.15, 0.26, 0.15], to: hat });
  part(G.cyl, "#2f7a3c", { p: [0, 0.07, 0], s: [0.155, 0.05, 0.155], to: hat, outline: false });
  const st = { root, lift: -9 };
  addAnim((t) => {
    wob.rotation.z = Math.sin(t * 1.9) * 0.05; wob.rotation.x = Math.sin(t * 1.3) * 0.03;
    armR.rotation.z = (t % 5) < 2 ? Math.sin(t * 12) * 0.5 + 0.4 : Math.sin(t * 1.2) * 0.08;
    armL.rotation.z = Math.sin(t * 1.4) * 0.1;
    scarf.rotation.z = Math.sin(t * 3) * 0.25;
    head.rotation.y = Math.sin(t * 0.9 + 1) * 0.4;
    const lt = t - st.lift;
    const auto = (t % 9) > 7.6 ? Math.sin(((t % 9) - 7.6) / 1.4 * Math.PI) : 0;
    const up = lt < 1.4 ? Math.sin(lt / 1.4 * Math.PI) * 1.6 : auto * 0.25;
    hat.position.y = 0.15 + up; hat.rotation.z = lt < 1.4 ? lt * 9 : auto * 0.3;
    const bl = (t % 4.3) < 0.1 ? 0.2 : 1; eyes.forEach((e) => (e.scale.y = 0.03 * bl));
  });
  return st;
}

// ---------- Wichtel auf dem Dach ----------
export function elf(houseSt, s) {
  const root = grp(houseSt.body); root.scale.setScalar(s);
  const body = grp(root);
  part(G.sph, "#2f9a4c", { p: [0, 0.22, 0], s: [0.16, 0.2, 0.14], to: body });
  part(G.cyl, "#d62839", { p: [0, 0.17, 0], s: [0.165, 0.04, 0.145], to: body });
  for (const lx of [-0.07, 0.07]) part(G.sph, "#d62839", { p: [lx, 0.02, 0.03], s: [0.05, 0.04, 0.08], to: body });
  const head = grp(body, [0, 0.5, 0]);
  part(G.sph, "#f2c1a0", { s: 0.13, to: head });
  for (const ex of [-1, 1]) part(G.cone, "#f2c1a0", { p: [ex * 0.14, 0.02, 0], r: [0, 0, -ex * 1.2], s: [0.03, 0.12, 0.03], to: head });
  for (const ex of [-0.045, 0.045]) part(G.sph, "#151515", { p: [ex, 0.02, 0.12], s: 0.02, to: head, outline: false });
  const hat = grp(head, [0, 0.09, 0]);
  part(G.cone, "#2f9a4c", { p: [0, 0.14, 0], r: [0, 0, 0.3], s: [0.13, 0.3, 0.13], to: hat });
  part(G.sph, "#ffd34d", { p: [-0.09, 0.28, 0], s: 0.04, to: hat });
  const arm = grp(body, [0.15, 0.3, 0]);
  part(G.sph, "#2f9a4c", { p: [0.05, -0.04, 0], s: [0.04, 0.1, 0.04], r: [0, 0, 0.5], to: arm });
  const ball = part(G.sph, "#ffffff", { s: 0.06 });
  houseSt.body.add(ball); ball.visible = false;
  const poof = glow("#ffffff", 0.5, houseSt.body, [0, 0, 0.1], 0);
  return { root, body, head, hat, arm, ball, poof };
}

// ---------- Wichtel am Boden, der Rudolph hinterherrennt ----------
export function runElf(x, z, s) {
  const root = grp(ctx.scene, [x, 0, z]); root.scale.setScalar(s);
  const body = grp(root, [0, 0.16, 0]);
  part(G.sph, "#2f9a4c", { p: [0, 0.22, 0], s: [0.16, 0.2, 0.14], to: body });
  part(G.cyl, "#d62839", { p: [0, 0.17, 0], s: [0.165, 0.04, 0.145], to: body });
  const legs = [];
  for (const lx of [-0.07, 0.07]) {
    const l = grp(body, [lx, 0.06, 0]);
    part(G.cyl, "#d62839", { p: [0, -0.1, 0], s: [0.04, 0.16, 0.04], to: l });
    part(G.sph, "#2b1a12", { p: [0, -0.19, 0.03], s: [0.05, 0.035, 0.08], to: l });
    legs.push(l);
  }
  const head = grp(body, [0, 0.5, 0]);
  part(G.sph, "#f2c1a0", { s: 0.13, to: head });
  for (const ex of [-1, 1]) part(G.cone, "#f2c1a0", { p: [ex * 0.14, 0.02, 0], r: [0, 0, -ex * 1.2], s: [0.03, 0.12, 0.03], to: head });
  for (const ex of [-0.045, 0.045]) part(G.sph, "#151515", { p: [ex, 0.02, 0.12], s: 0.02, to: head, outline: false });
  part(G.sph, "#7a1020", { p: [0, -0.05, 0.12], s: [0.04, 0.035, 0.02], to: head, outline: false }); // rufender Mund
  const hat = grp(head, [0, 0.09, 0]);
  part(G.cone, "#2f9a4c", { p: [0, 0.14, 0], r: [0, 0, 0.3], s: [0.13, 0.3, 0.13], to: hat });
  part(G.sph, "#ffd34d", { p: [-0.09, 0.28, 0], s: 0.04, to: hat });
  const arms = [];
  for (const ax of [-1, 1]) {
    const a = grp(body, [ax * 0.15, 0.3, 0]);
    part(G.sph, "#2f9a4c", { p: [ax * 0.03, 0.08, 0], s: [0.04, 0.1, 0.04], to: a });
    arms.push(a);
  }
  const bub = bubbleSprite("Halt, Rudolph!", 3 / s); bub.position.set(0.25, 1.35, 0); root.add(bub);
  root.visible = false;
  return { root, body, legs, arms, head, bub };
}

// ---------- Geschenke ----------
export function gift(x, y, z, s, c1, c2) {
  const root = grp(ctx.scene, [x, y, z]); root.scale.setScalar(s); root.rotation.y = (Math.random() - 0.5) * 0.8;
  const b = grp(root);
  part(G.box, c1, { p: [0, 0.25, 0], s: [0.5, 0.5, 0.5], to: b });
  part(G.box, c2, { p: [0, 0.25, 0], s: [0.1, 0.505, 0.505], to: b, outline: false });
  part(G.box, c2, { p: [0, 0.25, 0], s: [0.505, 0.505, 0.1], to: b, outline: false });
  const bow = grp(b, [0, 0.52, 0]);
  part(G.tor, c2, { p: [-0.08, 0.04, 0], r: [0, Math.PI / 2, 0.6], s: 0.08, to: bow });
  part(G.tor, c2, { p: [0.08, 0.04, 0], r: [0, Math.PI / 2, -0.6], s: 0.08, to: bow });
  const ph = Math.random() * 5;
  const st = { root, pop: -9 };
  addAnim((t) => {
    const pt = t - st.pop, c = (t + ph) % 4;
    let sq = 0, up = 0;
    if (pt < 0.9) { up = Math.sin(pt / 0.9 * Math.PI) * 0.6; sq = Math.sin(pt * 22) * Math.exp(-pt * 4) * 0.2; b.rotation.y = pt * 7; }
    else if (c < 0.6) { sq = Math.sin(c / 0.6 * Math.PI * 2) * 0.12; up = Math.max(0, Math.sin(c / 0.6 * Math.PI * 2)) * 0.12; }
    b.position.y = up; b.scale.set(1 + sq, 1 - sq, 1 + sq);
    bow.rotation.y = Math.sin(t * 3 + ph) * 0.2;
  });
  return st;
}
