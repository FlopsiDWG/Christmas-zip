// Geheimnisse im Spiel: Kamin-Sturz, Rudolphs Nachtflug, Geheimlevel, Easter Eggs.
// Hängt sich über hooks/worldTaps an das Spiel; die Regeln stehen rein in secrets.js.
import { engine } from "./engine.js";
import { G, hooks, S, store, toast, toMenu, startLevel, worldTaps, Audio_, renderMenu, queueResult } from "./game.js";
import { kaminActive, applyKamin, applyBonusFlight, BONUS_FLIGHT, noteWin, flightReady, canStake, applyFlight, STAKES, secretReady, settleHoops } from "./secrets.js";
import { playFall } from "./mini/fall.js";
import { playFlight } from "./mini/flight.js";
import { playHoops } from "./mini/hoops.js";
import { HOOP_MS, hoopPoints, RISK_BOOST } from "./mini/hoopsim.js";
import { card, current, openLayer } from "./mini/overlay.js";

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

const solvedList = (ds) => ds.map((d) => `Türchen ${d}: ${"★".repeat(S.solved[d].s)} in 0:01`).join("<br>");
const bonusTxt = (n, icon) => (n ? `<br>+${n} ${icon} = <b>${n} Bonusstern${n > 1 ? "e" : ""}</b> (Gesamt: ${S.bonus} 🌟)` : "");

async function startKamin() {
  const door = G.door;
  const pick = openLayer();
  const choice = await card(pick, "🔥 Ab durch den Kamin!",
    `Wie tief soll's gehen?<br><small><b>Leicht</b>: 3 Herzen. Geschafft → 2 Türchen gelöst (volle Sterne, 0:01).<br><b>Schwer</b>: 1 Herz, schneller und enger. Geschafft → 2 Türchen gelöst <i>und</i> direkt ein Gratis-Rentierflug.<br>Jeder 🍪 wird ein Bonusstern. Verloren: Ruß-Level.</small>`,
    [{ label: "Leicht" }, { label: "Schwer" }, { label: "Lieber nicht", alt: true }]);
  pick.close();
  if (choice === 2) return;
  const mode = choice === 1 ? "hard" : "easy";
  setKamin(false);
  G.running = false;
  Audio_.stopMusic();
  engine.hold = true;
  const r = await playFall((S.seed ^ Math.imul(door, 7919)) >>> 0, mode);
  const cookies = r.sim.cookies | 0;
  const res = applyKamin(S, door, r.won, { mode, cookies, maxStars: hooks.maxStars });
  for (const d of res.solved) queueResult(d);
  store.save();
  if (r.won) {
    Audio_.win();
    const more = res.bonusFlight ? `<br><br>🦌 Rudolph wartet schon oben auf dem Dach – <b>Bonusflug!</b>` : "";
    await card(r.layer, mode === "hard" ? "🤯 Unglaublich!" : "🎉 Geschafft!", `Unten im Wohnzimmer gelandet!<br>${solvedList(res.solved) || "Alle Türchen sind schon gelöst."}${bonusTxt(cookies, "🍪")}${more}`, [{ label: res.bonusFlight ? "Los, fliegen!" : "Zum Kalender" }]);
    engine.hold = false; r.end();
    if (res.bonusFlight) await bonusFlight(door);
    toMenu();
  } else {
    Audio_.bump();
    await card(r.layer, "💨 Rußig!", `Der Weihnachtsmann steckt im Ruß fest.<br>Türchen ${door} wird zum <b>Ruß-Level</b> – schwerer, und der Kamin bleibt zu.`, [{ label: "Ruß-Level spielen" }]);
    engine.hold = false; r.end(); startLevel(door);
  }
}
// Gratis-Bonusflug nach dem schweren Kamin: kein Einsatz, Absturz kostet nichts
async function bonusFlight(door) {
  engine.hold = true;
  const r = await playFlight((S.seed ^ Math.imul(door, 15485863)) >>> 0, BONUS_FLIGHT.stake, true);
  const flakes = r.sim.got | 0;
  const res = applyBonusFlight(S, door, r.won, hooks.maxStars, flakes);
  for (const d of res.solved) queueResult(d);
  store.save();
  if (r.won) {
    Audio_.win();
    await card(r.layer, "🌟 Bonusflug geschafft!", `${solvedList(res.solved) || "Alle Türchen sind schon gelöst."}${bonusTxt(flakes, "❄")}`, [{ label: "Zum Kalender" }]);
  } else {
    Audio_.bump();
    await card(r.layer, "💫 Abgestürzt!", "Macht nichts – der Bonusflug war gratis.", [{ label: "Zum Kalender" }]);
  }
  engine.hold = false; r.end();
}
worldTaps.push([W.kamin.g, () => {
  W.kamin.bounce = engine.clock; W.kamin.sm.burst = 1.2;
  if (kaminOn && !G.won && document.getElementById("game").classList.contains("on")) startKamin();
}]);

/* ---------- Rudolphs Nachtflug ---------- */
const inGame = () => document.getElementById("game").classList.contains("on");
// jedes geschaffte Türchen zählt; nach 3 will Rudolph fliegen
hooks.onWin.push((door) => { if (door) { noteWin(S); store.save(); } });
let noseOn = false;
function setNose(on) { noseOn = on; W.rud.ready = on; }
hooks.onStart.push((door) => setNose(door >= 1 && door <= 24 && G.mode === "normal" && flightReady(S)));
hooks.onMenu.push(() => setNose(false));

async function startFlight() {
  const door = G.door;
  const pick = openLayer();
  const bank = (k) => (canStake(S, k) ? "" : " disabled");
  const choice = await card(pick, "🦌 Rudolphs Nachtflug",
    `Drei Türchen geschafft – Rudolph will fliegen!<br>Setz Sterne ein:<br><small>1★ → 12 Schornsteine, +1 Türchen<br>2★ → 20 Schornsteine, +1 Türchen, Sterne zurück<br>3★ → 25 mit Eiszapfen, +2 Türchen, Sterne zurück<br>Geschaffte Türchen gibt's mit vollen Sternen und 0:01.<br>Jede ❄ wird ein Bonusstern.<br>Verloren: Einsatz weg und Ruß-Level.</small>`,
    [1, 2, 3].map((k) => ({ label: "★".repeat(k), disabled: !!bank(k) })).concat([{ label: "Lieber nicht", alt: true }]));
  pick.close();
  if (choice === 3) return;
  const stake = choice + 1;
  setNose(false);
  G.running = false;
  Audio_.stopMusic();
  engine.hold = true;
  const r = await playFlight((S.seed ^ Math.imul(door, 104729) ^ stake) >>> 0, stake);
  const flakes = r.sim.got | 0;
  const res = applyFlight(S, door, stake, r.won, hooks.maxStars, flakes);
  for (const d of res.solved) queueResult(d);
  store.save();
  if (r.won) {
    Audio_.win();
    const back = STAKES[stake].back ? ` Deine ${stake}★ bekommst du zurück.` : "";
    await card(r.layer, "🌟 Was für ein Flug!", `${solvedList(res.solved) || "Alle Türchen sind schon gelöst."}${back}${bonusTxt(flakes, "❄")}`, [{ label: "Zum Kalender" }]);
    engine.hold = false; r.end(); toMenu();
  } else {
    Audio_.bump();
    const soot = !S.solved[door];
    await card(r.layer, "💥 Abgestürzt!", `Der Einsatz von ${stake}★ ist weg.${soot ? `<br>Türchen ${door} wird zum <b>Ruß-Level</b>.` : ""}`, [{ label: soot ? "Ruß-Level spielen" : "Weiter" }]);
    engine.hold = false; r.end(); startLevel(door);
  }
}
// Will Rudolph fliegen, rennt er herum (ein Wichtel hinterher) und ein Tipp genügt; sonst wie immer 3× tippen
const tapRud = () => {
  if (document.getElementById("mini")) return;
  W.rud.taps++;
  if (noseOn || W.rud.taps >= 3) {
    W.rud.taps = 0; W.rud.flare = engine.clock;
    if (noseOn && !G.won && inGame()) startFlight();
  }
};
worldTaps.push([W.rud.root, tapRud]);

/* ---------- Geheimlevel 25: pulsierender Baumstern ---------- */
const tree = W.bigTree;
const pulseNow = () => secretReady(S) && !S.secret;
function updatePulse() { tree.pulse = pulseNow(); }
updatePulse();
hooks.onWin.push(() => { updatePulse(); });
hooks.onMenu.push(updatePulse);
let starTaps = 0, starAt = 0;
const tapStar = () => {
  if (!pulseNow()) return;
  const now = engine.clock;
  starTaps = now - starAt < 1.5 ? starTaps + 1 : 1; starAt = now;
  Audio_.grab();
  if (starTaps < 3) return;
  S.secret = true; store.save(); updatePulse();
  Audio_.chime();
  toast("⭐ Ein geheimes Türchen ist aufgegangen …", 3200);
  if (document.getElementById("menu").classList.contains("on")) renderMenu();
};
worldTaps.push([tree.starHit, tapStar], [tree.star, tapStar]);
// Der Marktbaum verschwindet im Level hinter dem Titelfeld: deshalb steht der Baum im Menü zusätzlich mitten auf dem leeren Brett
const menuEl = document.getElementById("menu");
W.boardTree.want = () => pulseNow() && !G.board && menuEl.classList.contains("on");
worldTaps.push([W.boardTree, tapStar]);

/* ---------- Türchen 25: Basketball-Duell gegen Santa ---------- */
const SECRET_DOOR = 25;
let hoopsBusy = false;
async function startHoops() {
  if (hoopsBusy) return;
  hoopsBusy = true;
  // Vorher wählen: Bonussterne sichern (sofort Zeitgutschrift) oder einsetzen (Sieg gegen Santa: Sterne + Punkte als Sekunden)
  const pool = S.bonus | 0;
  let variant = "safe";
  if (pool > 0) {
    const pick = openLayer();
    const c = await card(pick, "🌟 Deine Bonussterne",
      `Du hast <b>${pool} Bonusstern${pool > 1 ? "e" : ""}</b> – jeder ist 1 Sekunde Zeitgutschrift auf deine Gesamtzeit.<br><small><b>Sichern</b>: ${pool} s Gutschrift sofort, du spielst nur um Sterne.<br><b>Riskieren</b>: Schlägst du Santa, gibt's ${pool} s <i>plus</i> deine geworfenen Punkte als Sekunden. Verlierst du, sind die Bonussterne weg.</small>`,
      [{ label: `Sichern (+${pool} s)` }, { label: "Riskieren" }]);
    pick.close();
    variant = c === 1 ? "risk" : "safe";
    if (variant === "safe") { settleHoops(S, "safe"); store.save(); queueResult(SECRET_DOOR); }
  }
  Audio_.stopMusic();
  engine.hold = true;
  const r = await playHoops((S.seed ^ (Date.now() & 0xffffff)) >>> 0, variant === "risk" ? { boost: RISK_BOOST } : {});
  const { you, santa } = r.sim, st = r.sim.stars(), prev = S.solved[SECRET_DOOR];
  let best = false, deal = null;
  if (variant === "risk") deal = settleHoops(S, "risk", you > santa, you);
  if (st > 0) {
    const t = HOOP_MS(you);
    best = !prev || t < prev.t || st > prev.s;
    S.solved[SECRET_DOOR] = { ...(prev || {}), t: prev ? Math.min(prev.t, t) : t, s: prev ? Math.max(prev.s, st) : st, hoop: true };
    Audio_.win();
  } else Audio_.bump();
  if (st > 0 || deal) { queueResult(SECRET_DOOR); store.save(); }
  const head = st === 4 ? "🏆 Santa geschlagen!" : st ? "🏀 Gut geworfen!" : "🎅 Santa gewinnt";
  const rec = S.solved[SECRET_DOOR];
  const dealTxt = !deal ? "" : deal.lost ? `<br>💨 ${deal.lost} Bonusstern${deal.lost > 1 ? "e" : ""} verloren.` : `<br>⏱ +${deal.add} s Zeitgutschrift!`;
  const txt = `Du <b>${you}</b> : <b>${santa}</b> Santa<br>${st ? `${"★".repeat(st)}${"☆".repeat(4 - st)}${best && prev ? " – neuer Rekord!" : ""}` : "Für einen Stern brauchst du mindestens 3 Punkte."}${dealTxt}`
    + (rec ? `<br><small>Bestes Ergebnis: ${hoopPoints(rec.t)} Punkte · ${"★".repeat(rec.s)}</small>` : "")
    + (S.credit ? `<br><small>Zeitgutschrift gesamt: −${S.credit} s</small>` : "");
  dispatchEvent(new Event("wp-level-done")); // Update-Prüfung (update.js)
  const again = await card(r.layer, head, txt, [{ label: "Nochmal" }, { label: "Zum Kalender", alt: true }]);
  engine.hold = false; r.end(); hoopsBusy = false;
  renderMenu();
  if (again === 0) startHoops();
}
hooks.secretGame = startHoops;

/* ---------- Easter Eggs ---------- */
let santaTaps = 0, santaAt = 0;
hooks.onSanta.push(() => {
  const now = engine.clock;
  santaTaps = now - santaAt < 1.5 ? santaTaps + 1 : 1; santaAt = now;
  if (santaTaps >= 10) { santaTaps = 0; G.board.santa.dance = now; Audio_.chime(); toast("🎶 Ho ho ho – Tanzeinlage!"); }
});
if (W.fest) setTimeout(() => toast(W.fest === 6 ? "🎅 Frohen Nikolaus! Heute ist das Dorf extra geschmückt." : "🎄 Frohe Weihnachten! Heute ist das Dorf extra geschmückt.", 3600), 700);

Object.assign(window.__game, {
  kaminOn: () => kaminOn, setKamin, noseReady: () => noseOn, treePulse: () => !!tree.pulse,
  santa: () => G.board.santa.root, dancing: () => !!G.board && engine.clock - G.board.santa.dance < 3.2,
});
