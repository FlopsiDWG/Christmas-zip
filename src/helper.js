// Tipp-Wichtel – reine Regeln (ohne DOM, in Node testbar): wann er kommt und was er sagt.
const DOORS = 24;

/* ---------- Im Level ---------- */
// Hilfe braucht, wer die Richtzeit überschritten hat oder nach 60 % davon schon oft danebenlag –
// aber nicht, wer auf dem richtigen Weg kurz vor dem Ziel ist.
export const ERRS = 10;
export function needsHelp({ elapsed, par, errs, left, onTrack }) {
  if (onTrack && left <= 5) return false;
  return elapsed >= par || (errs >= ERRS && elapsed >= par * 0.6);
}
// so viele Felder des Weges stimmen mit der (eindeutigen) Lösung überein
export function goodSteps(path, sol) {
  let k = 0;
  while (k < path.length && path[k] === sol[k]) k++;
  return k;
}
export function levelTip({ path, sol, num }) {
  const k = goodSteps(path, sol);
  if (k < path.length) {
    let n = 1;
    for (let i = 0; i < k; i++) n = Math.max(n, num.get(path[i]) || 0);
    return `Irgendwo nach der ${n} bist du falsch abgebogen. Bis dahin stimmt dein Weg!`;
  }
  if (path.length > 1) return "Dein Weg stimmt bis hierher! Einfach weiter so.";
  return "Schau zuerst auf Ecken und Zäune: Wo nur zwei Wege offen sind, musst du genau da durch.";
}

/* ---------- Im Menü ---------- */
// Nur bei echtem Bedarf: ein ausgelassenes Türchen, oder mindestens 3 fehlende Sterne.
// S.elf merkt sich gegebene Tipps, damit keiner zweimal kommt. → { key, text } oder null
export const STARS_MISSING = 3;
export function menuTip(S) {
  const seen = S.elf || {}, solved = S.solved;
  const done = Object.keys(solved).map(Number).filter((d) => d >= 1 && d <= DOORS).sort((a, b) => a - b);
  const last = done[done.length - 1] || 0;
  for (let d = 1; d < last; d++) {
    if (!solved[d] && !seen["miss" + d]) return { key: "miss" + d, text: `Türchen ${d} wartet noch auf dich!` };
  }
  const lack = (d) => Math.max(0, 3 - (solved[d].s || 0));
  if (done.reduce((sum, d) => sum + lack(d), 0) < STARS_MISSING) return null;
  const d = done.filter((x) => lack(x) && !seen["star" + x]).sort((a, b) => lack(b) - lack(a) || a - b)[0];
  if (!d) return null;
  const what = lack(d) > 1 ? `sind noch ${lack(d)} Sterne` : "ist noch ein Stern";
  return { key: "star" + d, text: `Bei Türchen ${d} ${what} zu holen. Die Uhr läuft erst ab deinem ersten Zug – plan den Weg vorher in Ruhe!` };
}
