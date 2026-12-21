// Browser: Ranglisten-Seite ist auf dem hellen Schneedorf lesbar (dunkler Hintergrund, Rückpfeil sichtbar)
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

test("Rangliste: dunkler Hintergrund hinter Rückpfeil und Eintragen, Kopfzeile ausgeblendet", async () => {
  const { browser, page } = await openGame({ player: false });
  try {
    await page.route(/supabase\.co/, (r) => r.abort("internetdisconnected")); // kein echter Server im Test
    await page.evaluate(() => { document.getElementById("bRank").hidden = false; document.getElementById("bRank").style.display = ""; });
    await page.click("#bRank", { force: true });
    await page.waitForSelector("#rank.on");
    await page.waitForTimeout(400);
    const box = await page.locator("#rBack").boundingBox();
    const join = await page.locator("#rJoin").boundingBox();
    const shot = await page.screenshot();
    // Helligkeit per Bildschirmfoto in der Leinwand des Browsers messen
    const b64 = shot.toString("base64");
    const avg = await page.evaluate(async ({ b64, rects }) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
      return rects.map((r) => {
        const d = g.getImageData(Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)).data;
        let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        return s / (d.length / 4);
      });
    }, { b64, rects: [box, join] });
    assert.ok(avg[0] < 110, `Rückpfeil-Bereich zu hell: ${avg[0].toFixed(0)}`);
    assert.ok(avg[1] < 110, `Eintragen-Bereich zu hell: ${avg[1].toFixed(0)}`);
    assert.equal(await page.isVisible("header"), false, "Kopfzeile mit Titel und Knöpfen ist auf der Ranglisten-Seite ausgeblendet");
  } finally { await browser.close(); }
});

test("Pflicht-Anmeldung ohne Verbindung: Hinweis, kein Spielen ohne Spitznamen", async () => {
  const { browser, page, errors } = await openGame({ player: false });
  try {
    await page.click(".door", { force: true });
    await page.waitForSelector("#rank.on");
    await page.fill("#rName", "Wichtel");
    await page.click("#rSubmit");
    await page.waitForFunction(() => /Keine Verbindung/.test(document.getElementById("rErr").textContent));
    assert.match(await page.textContent("#rErr"), /Spitznamen/);
    assert.equal(await page.$("#rOffline"), null, "kein Knopf zum Spielen ohne Namen");
    assert.equal(await page.isVisible("#game.on"), false);
    assert.equal(await page.isVisible("#rank.on"), true);
    assert.deepEqual(errors.filter((e) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(e)), []);
  } finally { await browser.close(); }
});

test("Rangliste: lange Liste lässt sich bis zum letzten Eintrag scrollen", async () => {
  const { browser, page } = await openGame({ player: false });
  try {
    await page.route(/supabase\.co/, (r) => r.abort("internetdisconnected"));
    await page.evaluate(() => { document.getElementById("bRank").hidden = false; document.getElementById("bRank").style.display = ""; });
    await page.click("#bRank", { force: true });
    await page.waitForSelector("#rank.on");
    // 40 Zeilen wie aus der echten Rangliste
    await page.evaluate(() => {
      const ol = document.getElementById("rList");
      for (let i = 1; i <= 40; i++) { const li = document.createElement("li"); li.innerHTML = `<span class="rk">${i}</span><span class="nm">Spieler ${i}</span><span class="sc"><b>★ 1</b></span>`; ol.appendChild(li); }
    });
    const last = page.locator("#rList li:last-child");
    const vh = page.viewportSize().height;
    assert.ok((await last.boundingBox()).y > vh, "letzte Zeile liegt anfangs unterhalb des Bildschirms");
    // mit dem Finger wischen: über einer Zeile und am Rand daneben
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (x) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: vh - 100 }] });
      for (let y = vh - 110; y >= 150; y -= 10) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); await page.waitForTimeout(5); }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await swipe(6);
    await page.waitForTimeout(200);
    assert.ok((await page.evaluate(() => document.getElementById("rank").scrollTop)) > 100, "Wischen am Rand scrollt die Rangliste");
    for (let i = 0; i < 6; i++) await swipe(200);
    await page.waitForTimeout(300);
    const b = await last.boundingBox();
    assert.ok(b.y + b.height <= vh + 1, `letzte Zeile nach dem Scrollen sichtbar (y=${b.y.toFixed(0)}, Höhe ${vh})`);
  } finally { await browser.close(); }
});
