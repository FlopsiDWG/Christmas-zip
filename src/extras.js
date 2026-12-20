// Geheimnisse im Spiel: Kamin-Sturz, Rudolphs Nachtflug, Geheimlevel, Easter Eggs.
// Hängt sich über hooks/worldTaps an das Spiel; die Regeln stehen rein in secrets.js.
import { engine } from "./engine.js";
import { G, hooks, S, store, toast, toMenu, startLevel, worldTaps, Audio_ } from "./game.js";
import { kaminActive, applyKamin } from "./secrets.js";
import { playFall } from "./mini/fall.js";
import { card, current } from "./mini/overlay.js";

const { THREE } = engine;
const W = engine.world;
window.__mini = current;

/* ---------- Ruß-Level: rußiger Weihnachtsmann ---------- */
const SOOT = new THREE.Color("#2b2624");
function sootify(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.color || o.material.type === "ShaderMaterial") return;
    o.material = o.material.clone();
    o.material.color.lerp(SOOT, 0.62);
  });
}
hooks.onStart.push(() => { if (G.mode === "soot" && G.board) sootify(G.board.santa.root); });

/* ---------- Kamin → Kamin-Sturz ---------- */
let kaminOn = false;
function setKamin(on) { kaminOn = on; W.kamin.setActive(on); }
hooks.onStart.push((door) => setKamin(G.mode === "normal" && door >= 1 && door <= 24 && kaminActive(S, S.seed, door)));
hooks.onMenu.push(() => setKamin(false));
hooks.onWin.push(() => { setKamin(false); });

async function startKamin() {
  const door = G.door;
  setKamin(false);
  G.running = false;
  Audio_.stopMusic();
  const r = await playFall((S.seed ^ Math.imul(door, 7919)) >>> 0);
  const res = applyKamin(S, door, r.won);
  store.save();
  if (r.won) {
    Audio_.win();
    await card(r.layer, "🎉 Geschafft!", `Unten im Wohnzimmer gelandet${r.sim.cookies ? ` – mit ${r.sim.cookies} 🍪` : ""}!<br>Türchen ${res.skipped.join(" und ")} ${res.skipped.length > 1 ? "gelten" : "gilt"} als übersprungen.`, [{ label: "Zum Kalender" }]);
    r.end(); toMenu();
  } else {
    Audio_.bump();
    await card(r.layer, "💨 Rußig!", `Der Weihnachtsmann steckt im Ruß fest.<br>Türchen ${door} wird zum <b>Ruß-Level</b> – schwerer, und der Kamin bleibt zu.`, [{ label: "Ruß-Level spielen" }]);
    r.end(); startLevel(door);
  }
}
worldTaps.push([W.kamin.g, () => {
  W.kamin.bounce = engine.clock; W.kamin.sm.burst = 1.2;
  if (kaminOn && !G.won && document.getElementById("game").classList.contains("on")) startKamin();
}]);

Object.assign(window.__game, { kaminOn: () => kaminOn });
