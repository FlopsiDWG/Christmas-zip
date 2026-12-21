// Tipp-Wichtel: wann er kommt und was er sagt
import test from "node:test";
import assert from "node:assert/strict";
import { needsHelp, levelTip, menuTip } from "../src/helper.js";

const par = 60000;
const base = { elapsed: 0, par, errs: 0, left: 20, onTrack: false };
test("Wichtel kommt nur, wenn es hakt", () => {
  assert.equal(needsHelp(base), false);
  assert.equal(needsHelp({ ...base, elapsed: 59000, errs: 3 }), false, "zügig unterwegs");
  assert.equal(needsHelp({ ...base, elapsed: 20000, errs: 30 }), false, "wildes Probieren am Anfang zählt nicht");
  assert.equal(needsHelp({ ...base, elapsed: 60000 }), true, "Richtzeit vorbei");
  assert.equal(needsHelp({ ...base, elapsed: 36000, errs: 10 }), true, "viele Fehlversuche");
  assert.equal(needsHelp({ ...base, elapsed: 90000, left: 5, onTrack: true }), false, "gleich geschafft");
  assert.equal(needsHelp({ ...base, elapsed: 90000, left: 5 }), true, "fast voll, aber falscher Weg");
});

test("Tipp im Level: nennt die letzte Zahl, bis zu der der Weg stimmt", () => {
  const sol = [0, 1, 2, 5, 4, 3, 6, 7, 8], num = new Map([[0, 1], [2, 2], [3, 3], [8, 4]]);
  assert.match(levelTip({ path: [0, 1, 2, 5, 8], sol, num }), /nach der 2 .*falsch/);
  assert.match(levelTip({ path: [0, 3], sol, num }), /nach der 1 .*falsch/);
  assert.match(levelTip({ path: [0, 1, 2, 5], sol, num }), /stimmt/);
  assert.match(levelTip({ path: [0], sol, num }), /Ecken/);
});

const st = (o) => Object.fromEntries(Object.entries(o).map(([d, s]) => [d, { t: 1000, s }]));
test("Tipp im Menü: vergessenes Türchen zuerst, dann das schwächste; jeder nur einmal", () => {
  const S = { solved: st({ 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 3, 8: 2, 9: 2, 11: 3, 12: 3, 13: 1 }) };
  const a = menuTip(S);
  assert.equal(a.key, "miss10"); assert.match(a.text, /Türchen 10/);
  const b = menuTip({ ...S, elf: { miss10: 1 } });
  assert.equal(b.key, "star13"); assert.match(b.text, /Türchen 13.*2 Sterne/);
  assert.equal(menuTip({ ...S, elf: { miss10: 1, star13: 1 } }).key, "star8");
});
test("Tipp im Menü: nichts, wenn es läuft", () => {
  assert.equal(menuTip({ solved: {} }), null);
  assert.equal(menuTip({ solved: st({ 1: 3, 2: 4, 3: 3 }) }), null);
  assert.equal(menuTip({ solved: st({ 1: 3, 2: 2, 3: 2 }) }), null, "zwei fehlende Sterne sind kein Notfall");
  assert.equal(menuTip({ solved: st({ 1: 3, 2: 3, 25: 1 }) }), null, "Geheimnis wird nicht verraten");
});
