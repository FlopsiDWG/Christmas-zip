// Schneesturm: Schneedecke über dem Brett mit Sichtloch um den Weihnachtsmann (besuchte Felder
// bleiben frei), schräge Wind-Flocken, dichter Nebel, gedämpftes Licht.
import * as THREE from "three";
import { addAnim, glowTex } from "./toon.js";
import { BWu, TRAY, BOARD } from "./world.js";
import { ELEV } from "./camera.js";

export function createStorm(scene, engine) {
  const st = { on: false, k: 0, board: null, n: 8 };
  const mask = new THREE.DataTexture(new Uint8Array(64), 8, 8, THREE.RedFormat);
  mask.magFilter = THREE.LinearFilter; mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const cover = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Vector2() }, r: { value: 1.25 }, k: { value: 0 }, t: { value: 0 }, vis: { value: mask }, hb: { value: BOARD.size / 2 }, off: { value: 0.45 / Math.tan(ELEV) }, fill: { value: 1 } },
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec2 c; uniform float r, k, t, hb, off, fill; uniform sampler2D vis; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ float d = distance(vW.xz, c); float wob = n(vW.xz*1.7 + vec2(t*1.6, t*0.4))*0.7;
        float a = smoothstep(r, r + 0.9, d + (wob - 0.35) * 0.5);
        vec2 uv = (vW.xz + vec2(0., off) + hb) / (2.0 * hb);
        float seen = (uv.x >= 0. && uv.x <= 1. && uv.y >= 0. && uv.y <= 1.) ? texture2D(vis, uv * fill).r : 0.;
        a *= 1.0 - 0.82 * smoothstep(0.25, 0.75, seen);
        vec3 col = mix(vec3(0.86,0.91,1.0), vec3(1.0), n(vW.xz*4. + t*2.)*0.6);
        gl_FragColor = vec4(col, a * k * 0.97); }`,
  });
  const cv = new THREE.Mesh(new THREE.PlaneGeometry(BWu + 0.4, BWu + 0.4, 1, 1), cover);
  cv.rotation.x = -Math.PI / 2; cv.position.y = TRAY + 0.45; cv.raycast = () => {}; cv.renderOrder = 8; cv.visible = false;
  scene.add(cv);
  // Sturm-Flocken: schnell, schräg
  const N = 1400, p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * 26; p[i * 3 + 1] = Math.random() * 10; p[i * 3 + 2] = -10 + Math.random() * 22; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const pm = new THREE.PointsMaterial({ map: glowTex, size: 0.2, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false });
  const pts = new THREE.Points(g, pm); pts.renderOrder = 9; pts.raycast = () => {}; pts.visible = false; scene.add(pts);
  const amb = engine.amb, sun = engine.sun;
  const fogN = scene.fog.near, fogF = scene.fog.far, fogC = scene.fog.color.clone(), stormC = new THREE.Color("#c9d3ea");
  const ambI = amb.intensity, sunI = sun.intensity;

  // besuchte Felder in die Maske schreiben (n×n)
  function setPath(path, n) {
    // feste 8×8-Maske (WebGL2 kann die Texturgröße nicht ändern); n×n liegt in der Ecke, UV wird mit n/8 skaliert
    st.n = n; cover.uniforms.fill.value = n / 8;
    const d = mask.image.data; d.fill(0);
    for (const c of path) d[Math.floor(c / n) * 8 + (c % n)] = 255;
    mask.needsUpdate = true;
  }
  addAnim((t, dt) => {
    st.k += ((st.on ? 1 : 0) - st.k) * Math.min(1, dt * 2);
    const k = st.k < 0.002 && !st.on ? 0 : st.k;
    cv.visible = pts.visible = k > 0;
    cover.uniforms.k.value = k; cover.uniforms.t.value = t;
    const san = st.board && st.board.santa.root;
    if (san) cover.uniforms.c.value.set(san.position.x, san.position.z - 0.45 / Math.tan(ELEV));
    cover.uniforms.r.value = 1.25 * Math.max(1, st.board ? st.board.cellSize * 0.85 : 1);
    pm.opacity = k * 0.95;
    if (k > 0.01) {
      const gust = 1 + Math.sin(t * 0.9) * 0.6;
      for (let i = 0; i < N; i++) {
        p[i * 3] += (7 * gust) * dt; p[i * 3 + 1] -= 2.2 * dt; p[i * 3 + 2] += Math.sin(t + i) * dt;
        if (p[i * 3] > 13 || p[i * 3 + 1] < 0) { p[i * 3] = -13; p[i * 3 + 1] = Math.random() * 10; }
      }
      g.attributes.position.needsUpdate = true;
    }
    const D = engine.dist;
    scene.fog.near = fogN + (D * 0.72 - fogN) * k; scene.fog.far = fogF + (D * 1.85 - fogF) * k;
    scene.fog.color.copy(fogC).lerp(stormC, k);
    amb.intensity = ambI * (1 - 0.35 * k); sun.intensity = sunI * (1 - 0.6 * k);
    // Weihnachtsmann stemmt sich gegen den Wind
    if (san) san.rotation.z = -0.18 * k + Math.sin(t * 7) * 0.03 * k;
  });
  return {
    set(on, board) { st.on = on; if (board !== undefined) st.board = board; },
    setPath,
    get k() { return st.k; },
    get on() { return st.on; },
  };
}
