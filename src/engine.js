// Renderer, Licht, Welt, Kamera, Schleife. Das Spiel (src/game.js) hängt sich an "engine".
import * as THREE from "three";
import { ctx, hulls } from "./scene/toon.js";
import { buildWorld, X0, TRAY } from "./scene/world.js";
import { fitCamera, placeCam, Parallax } from "./scene/camera.js";

const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
// __lowfx: nur für Browser-Tests (SwiftShader ist langsam)
const LOW = !!window.__lowfx;
renderer.setPixelRatio(LOW ? 0.35 : Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 390 / 844, 0.1, 100);
ctx.scene = scene;

// Himmel
{
  const c = document.createElement("canvas"); c.width = 4; c.height = 256;
  const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, "#070d24"); gr.addColorStop(0.45, "#16265a"); gr.addColorStop(0.8, "#34508f"); gr.addColorStop(1, "#5a6fae");
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
}
// Licht
const amb = new THREE.AmbientLight("#7f8fd6", 1.25); scene.add(amb);
const sun = new THREE.DirectionalLight("#fff1dc", 2.6); scene.add(sun);
const rimL = new THREE.DirectionalLight("#9fc4ff", 1.2); rimL.position.set(6, 2, -4); scene.add(rimL);
sun.position.set(-7, 15, 9); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 60 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;

let clock = 0;
const toastEl = document.getElementById("toast");
let toastT = 0;
function toast(msg, ms = 2200) { toastEl.textContent = msg; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), ms); }

// Festtage: Nikolaus (6.12.) und Heiligabend (24.12.); window.__today nur für Tests
const today = window.__today ? new Date(window.__today + "T12:00:00") : new Date();
const fest = today.getMonth() === 11 && (today.getDate() === 6 || today.getDate() === 24) ? today.getDate() : 0;
const world = buildWorld(scene, { sun, toast, clock: () => clock, fest });
const par = new Parallax();

// Zielbereich fürs Brett: Rechteck des Elements #frame (oder Bildmitte)
let dist = 20;
function layout() {
  const W = innerWidth, H = innerHeight;
  renderer.setSize(W, H, false);
  const f = document.getElementById("frame");
  const r = f && f.offsetParent ? f.getBoundingClientRect() : null;
  const box = r && r.width > 50 ? { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width } : { cx: W / 2, cy: H * 0.46, w: Math.min(W, 420) - 20 };
  dist = fitCamera(camera, X0 + 0.2, TRAY, { W, H }, box);
}
addEventListener("resize", layout);
new ResizeObserver(layout).observe(document.body);
layout();

export const engine = {
  THREE, scene, camera, renderer, world, par, toast, amb, sun,
  get clock() { return clock; }, get dist() { return dist; },
  layout, hooks: [], // hooks: fn(clock, dt) je Bild
  calm: false,
  hold: false, // true während eines Mini-Spiels: 3D-Welt pausiert (spart Akku und Bildrate)
};
window.__engine = engine;
window.__setPar = (x, y) => par.fixed(x, y);

let last = performance.now();
function frame(now) {
  if (engine.hold && window.__ready) { last = now; requestAnimationFrame(frame); return; }
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; clock += dt;
  const [az, el] = par.update(dt, clock, engine.calm);
  placeCam(camera, dist, az, el);
  for (const a of ctx.anims) a(clock, dt);
  for (const h of engine.hooks) h(clock, dt);
  renderer.render(scene, camera);
  if (!window.__ready) window.__ready = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
export { hulls };
