// Update-Hinweis: vergleicht die eingebaute Version mit version.json auf dem Server.
// Ist dort eine neuere, erscheint im Menü oder nach einem gewonnenen Level ein Hinweis
// mit „Neu laden“. Mitten im Rätsel wird nicht gestört. Fortschritt liegt in localStorage
// und bleibt beim Neuladen erhalten.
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

async function check() {
  if (!MINE || busy || !/^https?:$/.test(location.protocol)) return;
  busy = true; last = Date.now();
  try {
    const r = await fetch(new URL("version.json", location.href), { cache: "no-store" });
    if (!r.ok) return;
    const v = (await r.json()).v;
    if (typeof v === "string" && v && v !== MINE) newer = v;
  } catch (e) { /* offline oder keine version.json: einfach weiterspielen */ }
  finally { busy = false; refresh(); }
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
setInterval(() => { if (newer) refresh(); else if (!document.hidden && Date.now() - last > EVERY) check(); }, 1000);
check();

export { check as checkUpdate };
