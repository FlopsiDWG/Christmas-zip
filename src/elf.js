// Tipp-Wichtel: taucht auf, ruft den Namen des Spielers und gibt beim Antippen einen Tipp (Regeln in helper.js).
// Höchstens einmal je Level-Versuch und einmal im Menü je Spielstart.
import { engine } from "./engine.js";
import { G, hooks, S, store, toast, worldTaps, Audio_, elapsedMs, DOORS } from "./game.js";
import { needsHelp, goodSteps, levelTip, menuTip } from "./helper.js";
import { secretReady } from "./secrets.js";

const E = engine.world.tipElf;
const TALK_MS = 7000;
const on = (id) => document.getElementById(id).classList.contains("on");
const name = () => (S.player && S.player.name) || "Hallo";

let where = "", talkUntil = 0; // where: "" | "menu" | "game"
let menuDone = false, gameDone = false;

function appear(place) { where = place; talkUntil = 0; E.call(name(), place); if (place === "game") Audio_.chime(); }
function leave() { where = ""; talkUntil = 0; E.hide(); }

const inPuzzle = () => on("game") && G.board && !G.won && G.door >= 1 && G.door <= DOORS;
function stuck() {
  const sol = G.L.sol;
  return needsHelp({
    elapsed: elapsedMs(), par: G.L.n * G.L.n * 1300, errs: G.errs, left: G.B.need - G.path.length,
    onTrack: goodSteps(G.path, sol) === G.path.length,
  });
}
// Wartet der Freischalt-Baum auf dem Brett, bleibt der Platz ihm
const menuNeeds = () => !(secretReady(S) && !S.secret) && menuTip(S);

function check() {
  if (engine.hold) return;
  if (where === "menu" && !on("menu")) leave();
  if (where === "game" && !inPuzzle()) leave();
  if (where && talkUntil && performance.now() > talkUntil) leave();
  if (where) return;
  if (!menuDone && on("menu") && menuNeeds()) appear("menu");
  else if (!gameDone && inPuzzle() && stuck()) { gameDone = true; appear("game"); }
}
setInterval(check, 250);
hooks.onStart.push(() => { gameDone = false; leave(); });
hooks.onWin.push(() => { leave(); });

worldTaps.push([E.root, () => {
  if (!where || talkUntil) return;
  let text;
  if (where === "menu") {
    const tip = menuNeeds();
    menuDone = true;
    if (!tip) { leave(); return; }
    S.elf = Object.assign({}, S.elf, { [tip.key]: 1 }); store.save();
    text = tip.text;
  } else text = levelTip({ path: G.path, sol: G.L.sol, num: G.B.num });
  talkUntil = performance.now() + TALK_MS;
  E.talk();
  Audio_.grab();
  toast(`${name()}, psst! ${text}`, TALK_MS);
}]);
