import { test } from "node:test";
import assert from "node:assert/strict";
import {
  kaminPlan, kaminActive, applyKamin, doneMax, starBank, canStake, applyFlight,
  noteWin, flightReady, secretReady, STAKES, isSoot, applyBonusFlight, settleHoops, addBonus, CREDIT_MAX,
} from "../src/secrets.js";

const fresh = () => ({ solved: {}, skipped: {}, soot: {}, kamin: {}, starAdj: 0, streak: 0 });

test("Kamin: höchstens 3 Türchen, alle in 5..20, verschieden, deterministisch", () => {
  for (let seed = 1; seed < 500; seed++) {
    const p = kaminPlan(seed);
    assert.ok(p.length >= 1 && p.length <= 3);
    assert.equal(new Set(p).size, p.length);
    for (const d of p) assert.ok(d >= 5 && d <= 20, `Türchen ${d}`);
    assert.deepEqual(kaminPlan(seed), p);
  }
});

test("Kamin glüht nur im geplanten, ungelösten, unbenutzten Türchen", () => {
  const S = fresh(), d = kaminPlan(7)[0];
  assert.equal(kaminActive(S, 7, d), true);
  assert.equal(kaminActive(S, 7, d === 5 ? 6 : 4), kaminPlan(7).includes(d === 5 ? 6 : 4));
  S.solved[d] = { s: 3, t: 1 };
  assert.equal(kaminActive(S, 7, d), false, "gelöst → verpasst");
  const T = fresh(); T.kamin[d] = "lost";
  assert.equal(kaminActive(T, 7, d), false, "benutzt → weg");
});

test("Kamin leicht gewonnen: aktuelles und nächstes ungelöstes Türchen gelöst (volle Sterne, 0:01), Kekse = Bonussterne", () => {
  const S = fresh(); S.solved[9] = { s: 2, t: 1 };
  const r = applyKamin(S, 8, true, { mode: "easy", cookies: 4, maxStars: () => 3 });
  assert.deepEqual(r.solved, [8, 10]);
  assert.equal(r.bonusFlight, false);
  assert.deepEqual(S.solved[8], { t: 1000, s: 3, fly: true });
  assert.deepEqual(S.solved[10], { t: 1000, s: 3, fly: true });
  assert.deepEqual(S.solved[9], { s: 2, t: 1 }, "Gelöstes bleibt unberührt");
  assert.equal(S.kamin[8], "won");
  assert.equal(S.bonus, 4);
  assert.equal(doneMax(S), 10);
});

test("Kamin schwer gewonnen: 2 Türchen + Gratis-Bonusflug (+2 Türchen, Schneeflocken), Absturz kostet nichts", () => {
  const S = fresh();
  const r = applyKamin(S, 5, true, { mode: "hard", cookies: 2 });
  assert.deepEqual(r.solved, [5, 6]);
  assert.equal(r.bonusFlight, true);
  const before = JSON.stringify(S);
  assert.deepEqual(applyBonusFlight(S, 5, false, () => 3, 9).solved, []);
  assert.equal(JSON.stringify(S), before, "Absturz: keine Strafe, keine Schneeflocken");
  const f = applyBonusFlight(S, 5, true, () => 3, 3);
  assert.deepEqual(f.solved, [7, 8]);
  assert.equal(S.solved[7].t, 1000);
  assert.equal(S.bonus, 5);
  assert.equal(S.starAdj, 0, "kein Einsatz");
});

test("Kamin verloren: keine Kekse", () => {
  const S = fresh();
  applyKamin(S, 12, false, { mode: "hard", cookies: 7 });
  assert.equal(S.bonus | 0, 0);
});

test("Nachtflug: Schneeflocken zählen nur bei geschafftem Flug", () => {
  const S = fresh(); for (let d = 1; d <= 3; d++) S.solved[d] = { s: 3, t: 1 };
  applyFlight(S, 4, 1, false, () => 3, 6);
  assert.equal(S.bonus | 0, 0);
  const T = fresh(); for (let d = 1; d <= 3; d++) T.solved[d] = { s: 3, t: 1 };
  applyFlight(T, 4, 1, true, () => 3, 6);
  assert.equal(T.bonus, 6);
});

test("Basketball sicher: Bonussterne werden 1:1 Sekunden Gutschrift", () => {
  const S = fresh(); addBonus(S, 7);
  const r = settleHoops(S, "safe");
  assert.equal(r.add, 7); assert.equal(S.credit, 7); assert.equal(S.bonus, 0);
});

test("Basketball Risiko: Sieg = Bonussterne + Punkte, Niederlage = alles weg; Punkte zählen nur einmal (Bestwert)", () => {
  const S = fresh(); addBonus(S, 5);
  assert.equal(settleHoops(S, "risk", false, 20).lost, 5);
  assert.equal(S.credit | 0, 0); assert.equal(S.bonus, 0);
  addBonus(S, 5);
  assert.equal(settleHoops(S, "risk", true, 12).add, 17);
  assert.equal(S.credit, 17);
  addBonus(S, 2);
  assert.equal(settleHoops(S, "risk", true, 10).add, 2, "schlechtere Punkte bringen nichts extra");
  addBonus(S, 1);
  assert.equal(settleHoops(S, "risk", true, 15).add, 4, "nur die Verbesserung zählt");
  assert.equal(S.credit, 23);
  S.credit = CREDIT_MAX - 1; addBonus(S, 50); settleHoops(S, "safe");
  assert.equal(S.credit, CREDIT_MAX);
});

test("Kamin verloren: Ruß-Variante fürs Türchen, Kamin dort gesperrt", () => {
  const S = fresh();
  const r = applyKamin(S, 12, false);
  assert.deepEqual(r.solved, []);
  assert.equal(isSoot(S, 12), true);
  assert.equal(kaminActive(S, 1, 12), false);
  S.solved[12] = { s: 1, t: 1 };
  assert.equal(isSoot(S, 12), false, "nach dem Lösen wieder normal");
});

test("Sternekonto und Einsatz", () => {
  const S = fresh(); S.solved[1] = { s: 3, t: 1 }; S.solved[2] = { s: 1, t: 1 };
  assert.equal(starBank(S), 4);
  assert.equal(canStake(S, 3), true);
  S.starAdj = -2;
  assert.equal(canStake(S, 3), false);
  assert.equal(canStake(S, 2), true);
});

test("Nachtflug-Einsätze wie in der Spec", () => {
  assert.deepEqual([STAKES[1].obstacles, STAKES[2].obstacles, STAKES[3].obstacles], [12, 20, 25]);
  assert.equal(STAKES[3].icicles, true);
  const max = (d) => (d === 3 ? 4 : 3); // Türchen 3 sei ein Sturm-Türchen
  // 1★: +1, Einsatz weg; Türchen gilt als gelöst mit vollen Sternen und 1 Sekunde
  let S = fresh(); S.solved[1] = { s: 3, t: 1 }; S.streak = 3;
  let r = applyFlight(S, 2, 1, true, max);
  assert.deepEqual(r.solved, [2]); assert.equal(S.streak, 0);
  assert.deepEqual(S.solved[2], { t: 1000, s: 3, fly: true });
  assert.equal(starBank(S), 3 + 3 - 1);
  // 2★: +1, Einsatz zurück
  S = fresh(); S.solved[1] = { s: 3, t: 1 };
  r = applyFlight(S, 2, 2, true, max);
  assert.deepEqual(r.solved, [2]); assert.equal(starBank(S), 6);
  // 3★: +2, Einsatz zurück, Sturm-Türchen mit 4 Sternen
  S = fresh(); S.solved[1] = { s: 3, t: 1 };
  r = applyFlight(S, 2, 3, true, max);
  assert.deepEqual(r.solved, [2, 3]); assert.equal(S.solved[3].s, 4); assert.equal(S.solved[3].t, 1000);
  assert.equal(starBank(S), 3 + 3 + 4);
  // gelöste Türchen werden übersprungen, Ruß-Level wird mitgelöst
  S = fresh(); S.solved[2] = { s: 1, t: 9000 }; S.soot[3] = true;
  r = applyFlight(S, 2, 3, true, max);
  assert.deepEqual(r.solved, [3, 4]); assert.deepEqual(S.solved[2], { s: 1, t: 9000 }); assert.equal(isSoot(S, 3), false);
  // verloren: Einsatz weg, Ruß-Level
  S = fresh(); S.solved[1] = { s: 3, t: 1 };
  r = applyFlight(S, 2, 2, false, max);
  assert.deepEqual(r.solved, []); assert.equal(starBank(S), 1); assert.equal(isSoot(S, 2), true);
  assert.equal(S.solved[2], undefined);
});

test("Rudolph will nach 3 geschafften Türchen fliegen", () => {
  const S = fresh();
  for (let i = 0; i < 2; i++) noteWin(S);
  assert.equal(flightReady(S), false);
  noteWin(S);
  assert.equal(flightReady(S), true);
  applyFlight(S, 5, 1, false);
  assert.equal(flightReady(S), false, "nach dem Flug beginnt die Zählung neu");
});

test("Geheimlevel: alle 24 gelöst, Übersprungenes zählt nicht", () => {
  const S = fresh();
  for (let d = 1; d <= 23; d++) S.solved[d] = { s: 1, t: 1 };
  S.skipped[24] = true;
  assert.equal(secretReady(S), false);
  S.solved[24] = { s: 1, t: 1 };
  assert.equal(secretReady(S), true);
});

test("Santa Claus in der Rangliste fliegt genau die Türchen, die der schnellste Weg erlaubt", async () => {
  const { readFileSync } = await import("node:fs");
  // bester Weg: jedes Türchen selbst lösen, sobald Rudolph bereit ist, mit 3★ fliegen (2 Türchen)
  const S = fresh(), flown = [];
  for (let d = 1; d <= 24; d++) {
    if (S.solved[d]) continue;
    if (flightReady(S)) { S.starAdj += 3; flown.push(...applyFlight(S, d, 3, true).solved); continue; }
    S.solved[d] = { t: 5000, s: 3 }; noteWin(S);
  }
  assert.deepEqual(flown, [4, 5, 9, 10, 14, 15, 19, 20, 24]);
  const sql = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  const m = sql.match(/case when l in \(([\d, ]+)\) then 1000/);
  assert.ok(m, "Santa-Flugtürchen im Schema gefunden");
  assert.deepEqual(m[1].split(",").map(Number), flown);
});
