// Browser: Schrift im Hauptmenü ist dunkel und damit auf dem hellen Schneedorf lesbar
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

test("Hauptmenü: Untertitel, Fortschritt, Sterne und Knopf-Symbole in dunkler Schrift auf hellem Grund", async () => {
  const { browser, page } = await openGame({});
  try {
    const res = await page.evaluate(() => {
      const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]; };
      const alpha = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length > 3 ? m[3] : 1; };
      const col = (sel) => lum(getComputedStyle(document.querySelector(sel)).color);
      const bg = getComputedStyle(document.querySelector(".progress")).backgroundColor;
      const ib = getComputedStyle(document.querySelector("header .ibtn")).backgroundColor;
      return { title: col("h1"), sub: col("h1 small"), prog: col("#progTxt"), star: col("#starTxt"), ibtn: col("header .ibtn"), progBg: lum(bg), progA: alpha(bg), ibA: alpha(ib) };
    });
    for (const k of ["title", "sub", "prog", "star", "ibtn"]) assert.ok(res[k] < 70, `${k}: Schrift zu hell (${res[k].toFixed(0)})`);
    assert.ok(res.progBg > 200 && res.progA >= 0.6, `Fortschrittsleiste braucht hellen Grund: ${JSON.stringify(res)}`);
    assert.ok(res.ibA >= 0.6, `Knöpfe brauchen hellen Grund: ${res.ibA}`);
  } finally { await browser.close(); }
});
