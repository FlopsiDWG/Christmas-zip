// Toon-Materialien, Konturen (inverted hull), Glüh-Sprites – gemeinsame Bausteine der Szene
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// Gemeinsamer Zustand: Zielszene und Animations-Liste
export const ctx = { scene: null, anims: [] };
export const addAnim = (fn) => { ctx.anims.push(fn); return fn; };
export const removeAnim = (fn) => { const i = ctx.anims.indexOf(fn); if (i >= 0) ctx.anims.splice(i, 1); };

export const grad = (() => {
  const d = new Uint8Array([60, 125, 195, 255]);
  const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();
const matCache = new Map();
export function toon(color, emissive = 0, ei = 1) {
  const k = color + "|" + emissive + "|" + ei;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshToonMaterial({ color, gradientMap: grad, emissive, emissiveIntensity: ei }));
  return matCache.get(k);
}
export const hullMat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { thick: { value: 0.028 }, col: { value: new THREE.Color("#120c14") } }]),
  fog: true,
  vertexShader: `#include <common>
#include <fog_pars_vertex>
uniform float thick;
void main(){
  vec3 p = position + normalize(normal) * thick;
  vec4 mvPosition = vec4(p, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `#include <common>
#include <fog_pars_fragment>
uniform vec3 col;
void main(){
  gl_FragColor = vec4(col, 1.0);
#include <fog_fragment>
}`,
  side: THREE.BackSide,
});
const hullCache = new Map();
export function hullGeo(geo) {
  if (!hullCache.has(geo.uuid)) {
    const g = geo.clone(); g.deleteAttribute("normal"); g.deleteAttribute("uv");
    const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); hullCache.set(geo.uuid, m);
  }
  return hullCache.get(geo.uuid);
}
export const hulls = [];
export function part(geo, color, o = {}) {
  const m = new THREE.Mesh(geo, o.mat || toon(color, o.em || 0, o.ei || 1));
  if (o.outline !== false) { const h = new THREE.Mesh(hullGeo(geo), hullMat); h.raycast = () => {}; m.add(h); hulls.push(h); }
  if (o.p) m.position.set(...o.p);
  if (o.r) m.rotation.set(...o.r);
  if (o.s) Array.isArray(o.s) ? m.scale.set(...o.s) : m.scale.setScalar(o.s);
  if (o.outline !== false && o.cast !== false) m.castShadow = true;
  m.receiveShadow = true;
  if (o.to) o.to.add(m);
  return m;
}
export const G = {
  sph: new THREE.SphereGeometry(1, 28, 20), sphLo: new THREE.SphereGeometry(1, 12, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 20), cone: new THREE.ConeGeometry(1, 1, 24),
  box: new THREE.BoxGeometry(1, 1, 1), tor: new THREE.TorusGeometry(1, 0.28, 12, 28),
};
export const grp = (to, p) => { const g = new THREE.Group(); if (p) g.position.set(...p); if (to) to.add(g); return g; };

export const glowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
export function glow(color, size, to, p, op = 0.8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op }));
  s.raycast = () => {};
  s.scale.setScalar(size); if (p) s.position.set(...p); (to || ctx.scene).add(s); return s;
}
// Comic-Sprechblase (Textur auch einzeln, zum Wechseln des Texts)
export function bubbleTex(text) {
  const c = document.createElement("canvas"); c.width = 320; c.height = 170; const g = c.getContext("2d");
  g.lineWidth = 9; g.strokeStyle = "#151515"; g.fillStyle = "#fff";
  g.beginPath(); g.roundRect(10, 10, 300, 110, 40); g.moveTo(120, 118); g.lineTo(100, 162); g.lineTo(165, 118); g.fill(); g.stroke();
  g.fillStyle = "#fff"; g.fillRect(118, 108, 50, 14);
  g.fillStyle = "#151515"; g.textAlign = "center"; g.textBaseline = "middle";
  let fs = 58; do g.font = `900 ${fs}px ui-rounded, 'Baloo 2', system-ui, sans-serif`; while (g.measureText(text).width > 272 && (fs -= 2) > 20); // passt immer in die Blase
  g.fillText(text, 160, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function bubbleSprite(text, w = 1.5) {
  const t = bubbleTex(text);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.raycast = () => {};
  s.scale.set(w, w * 170 / 320, 1); s.renderOrder = 10; s.visible = false; return s;
}
