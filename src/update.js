// Update-Hinweis: vergleicht die eingebaute Version mit version.json auf dem Server.
// Geprüft wird beim Start, beim Zurückkehren in den Tab, alle 30 Minuten und nach jedem beendeten Level.
// Ist dort eine neuere, erscheint im Menü oder nach einem gewonnenen Level ein Hinweis
// mit „Neu laden“. Mitten im Rätsel wird nicht gestört. Fortschritt liegt in localStorage
// und bleibt beim Neuladen erhalten.
import { engine } from "./engine.js";

const MINE = window.WP.VERSION;
const EVERY = 30 * 60 * 1000; // spätestens alle 30 Minuten nachsehen, auch ohne Tab-Wechsel
let newer = null, dismissed = null, last = 0, busy = false;

const el = document.createElement("div");
el.id = "update";
el.setAttribute("role", "status");
el.innerHTML = '<span>🎁 Neue Version verfügbar</span><button class="btn red" id="updGo">Neu laden</button><button class="ux" id="updNo" aria-label="Später">✕</button>';
document.body.appendChild(el);
el.querySelector("#updGo").addEventListener("click", () => location.reload());
el.querySelector("#updNo").addEventListener("click", () => { dismissed = newer; refresh(); });

// nur im Menü bzw. auf dem Gewonnen-Dialog, nie während ein Level läuft
function calm() {
  const game = document.getElementById("game"), win = document.getElementById("win");
  return !(game && game.classList.contains("on")) || !!(win && win.classList.contains("on"));
}
function refresh() { el.classList.toggle("on", !!newer && newer !== dismissed && calm()); }

// liefert true (neuere Version da), false (aktuell) oder null (nicht prüfbar)
async function check() {
  if (!MINE || busy || !/^https?:$/.test(location.protocol)) return null;
  busy = true; last = Date.now();
  try {
    const r = await fetch(new URL("version.json", location.href), { cache: "no-store" });
    if (!r.ok) return null;
    const v = (await r.json()).v;
    if (typeof v === "string" && v && v !== MINE) { newer = v; dismissed = null; }
    return !!newer;
  } catch (e) { return null; /* offline oder keine version.json: einfach weiterspielen */ }
  finally { busy = false; refresh(); }
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
// nach jedem beendeten Level sofort nachsehen; ein weggeklickter Hinweis kommt dann wieder
addEventListener("wp-level-done", () => { dismissed = null; if (newer) refresh(); else check(); });
setInterval(() => { if (newer) refresh(); else if (!document.hidden && Date.now() - last > EVERY) check(); }, 1000);
check();

// Versionsnummer im Menü; Antippen sucht sofort nach einem Update
const ver = document.getElementById("bVer");
if (ver) {
  ver.textContent = `Version ${MINE ? MINE.slice(0, 7) : "?"} · nach Updates suchen`;
  ver.addEventListener("click", async () => {
    const r = await check();
    const t = (m) => engine.toast(m, 3000);
    if (r === true) t("🎁 Neue Version gefunden – tippe auf „Neu laden“");
    else if (r === false) t("✅ Du hast die neueste Version");
    else t("Gerade nicht prüfbar – keine Verbindung?");
  });
}

export { check as checkUpdate };
