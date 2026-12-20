// Kamera schräg von vorne (49°), automatisch so eingepasst, dass das Brett die Zielbreite füllt;
// dazu Neigungs-Parallax (Gerätesensor, sonst Finger/Maus oder ruhiger Auto-Schwenk)
import * as THREE from "three";

export const ELEV = THREE.MathUtils.degToRad(49);
const TARGET = new THREE.Vector3(0, 0, 0.4);
const AZ = THREE.MathUtils.degToRad(7), EL = THREE.MathUtils.degToRad(5);

export function placeCam(camera, dist, az, el) {
  camera.position.set(TARGET.x + Math.sin(az) * Math.cos(el) * dist, TARGET.y + Math.sin(el) * dist, TARGET.z + Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(TARGET); camera.updateMatrixWorld();
}

// half: halbe Brettbreite (Welt), y: Brett-Höhe; view: {W, H} Pixel; box: {cx, cy, w} Zielbereich in Pixeln
export function fitCamera(camera, half, y, view, box) {
  const fitV = [];
  for (const x of [-half, half]) for (const z of [-half, half]) fitV.push(new THREE.Vector3(x, y, z));
  const bbox = () => {
    let a = 9, b = -9, c = 9, d = -9;
    for (const v of fitV) { const q = v.clone().project(camera); a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.y); d = Math.max(d, q.y); }
    return [a, b, c, d];
  };
  camera.aspect = view.W / view.H;
  camera.clearViewOffset(); camera.updateProjectionMatrix();
  const AW = 2 * box.w / view.W;
  let dist = 20;
  for (let i = 0; i < 40; i++) { placeCam(camera, dist, 0, ELEV); const [a, b] = bbox(); dist *= 1 + ((b - a) / AW - 1) * 0.6; }
  placeCam(camera, dist, 0, ELEV);
  const [a, b, c, d] = bbox();
  const cx = (a + b) / 2, cy = (c + d) / 2;
  const wantX = 2 * box.cx / view.W - 1, wantY = 1 - 2 * box.cy / view.H;
  camera.setViewOffset(view.W, view.H, (cx - wantX) * view.W / 2, -(cy - wantY) * view.H / 2, view.W, view.H);
  return dist;
}

export class Parallax {
  constructor() { this.tx = 0; this.ty = 0; this.x = 0; this.y = 0; this.src = "auto"; this.base = null; this._ori = (e) => this.onOri(e); }
  onOri(e) {
    if (e.beta == null) return;
    if (!this.base) this.base = [e.beta, e.gamma];
    this.src = "tilt";
    this.tx = THREE.MathUtils.clamp((e.gamma - this.base[1]) / 22, -1, 1);
    this.ty = THREE.MathUtils.clamp((e.beta - this.base[0]) / 22, -1, 1);
  }
  // true = Sensor läuft; false = nicht möglich/verweigert (Spiel bleibt bedienbar, Kamera ruhig)
  async enableTilt() {
    try {
      if (typeof DeviceOrientationEvent === "undefined") return false;
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== "granted") return false;
      }
      this.base = null; window.addEventListener("deviceorientation", this._ori);
      return true;
    } catch (err) { return false; }
  }
  disableTilt() { window.removeEventListener("deviceorientation", this._ori); this.src = "auto"; this.base = null; }
  pointer(nx, ny) { if (this.src === "tilt" || this.src === "fixed") return; this.src = "touch"; this.tx = nx; this.ty = ny; }
  fixed(x, y) { this.src = "fixed"; this.tx = this.x = x; this.ty = this.y = y; }
  update(dt, clock, calm) {
    if (this.src === "auto") { const a = calm ? 0.25 : 1; this.tx = Math.sin(clock * 0.5) * 0.8 * a; this.ty = Math.sin(clock * 0.37) * 0.5 * a; }
    const k = 1 - Math.exp(-dt * 6);
    this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k;
    return [this.x * AZ, ELEV + this.y * EL];
  }
}
