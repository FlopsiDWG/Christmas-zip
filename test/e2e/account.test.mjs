// Browser: Konto per Code zurückholen, Code anzeigen, Versionsnummer im Menü
import test from "node:test";
import assert from "node:assert/strict";
import { openGame } from "./helpers.mjs";

// Supabase-RPCs im Browser nachstellen
async function fakeServer(page, handlers) {
  const calls = [];
  await page.route(/supabase\.co\/rest\/v1\/rpc\//, async (r) => {
    const fn = r.request().url().split("/rpc/")[1];
    const body = JSON.parse(r.request().postData() || "{}");
    calls.push([fn, body]);
    const h = handlers[fn];
    if (!h) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fn === "wp_leaderboard" ? { players: 0, top: [], me: null } : { accepted: 0, rejected: 0 }) });
    const [status, res] = h(body);
    await r.fulfill({ status, contentType: "application/json", body: JSON.stringify(res) });
  });
  return calls;
}
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("weihnachtspfad_v2")));

test("Browserdaten weg: Name vergeben → mit Code zurückholen, Fortschritt kommt zurück", async () => {
  const { browser, page, errors } = await openGame({ player: false });
  try {
    await fakeServer(page, {
      wp_register: () => [409, { message: "name_taken" }],
      wp_restore: (b) => b.p_name.toLowerCase() === "rudi" && b.p_code.replace(/[^A-Z0-9]/gi, "").toUpperCase() === "ABCDEFGHJKLM"
        ? [200, { id: "11111111-1111-4111-8111-111111111111", secret: "neu", name: "Rudi", scores: [{ l: 1, t: 5000, s: 3 }, { l: 4, t: 1000, s: 4 }] }]
        : [401, { message: "bad_code" }],
    });
    await page.click(".door", { force: true }); // Türchen 1 → Pflicht-Anmeldung
    await page.waitForSelector("#rank.on");
    await page.fill("#rName", "Rudi");
    await page.click("#rSubmit");
    await page.waitForFunction(() => /schon vergeben/.test(document.getElementById("rErr").textContent));
    assert.match(await page.textContent("#rErr"), /Ich habe schon ein Konto/);
    await page.click("#rHave");
    assert.equal(await page.inputValue("#rRName"), "Rudi", "Name übernommen");
    await page.fill("#rRCode", "falsch");
    await page.click("#rRSubmit");
    await page.waitForFunction(() => /stimmt nicht/.test(document.getElementById("rRErr").textContent));
    await page.fill("#rRCode", "abcd efgh jklm");
    await page.click("#rRSubmit");
    await page.waitForSelector("#rMe:not([hidden])");
    assert.equal(await page.textContent("#rMyName"), "Rudi");
    assert.equal(await page.textContent("#rCode"), "ABCD-EFGH-JKLM");
    const st = await save(page);
    assert.equal(st.player.secret, "neu");
    assert.deepEqual(st.solved[1], { t: 5000, s: 3 });
    assert.equal(st.solved[4].s, 4); assert.equal(st.storm[4], true);
    assert.equal(await page.isVisible("#rGo"), true, "Weiter zum gewählten Türchen");
    await page.click("#rGo");
    await page.waitForSelector("#game.on");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED|409|401/.test(e)), []);
  } finally { await browser.close(); }
});

test("Angemeldet ohne Code: Code wird geholt und angezeigt", async () => {
  const { browser, page, errors } = await openGame({});
  try {
    const calls = await fakeServer(page, { wp_code: () => [200, { code: "QRST-UVWX-YZ23" }] });
    await page.evaluate(() => { document.getElementById("bRank").hidden = false; document.getElementById("bRank").style.display = ""; });
    await page.click("#bRank", { force: true });
    await page.waitForFunction(() => document.getElementById("rCode").textContent === "QRST-UVWX-YZ23");
    assert.equal((await save(page)).player.code, "QRST-UVWX-YZ23");
    // beim nächsten Öffnen kein neuer Code
    await page.click("#rBack"); await page.click("#bRank", { force: true });
    await page.waitForTimeout(400);
    assert.equal(calls.filter(([f]) => f === "wp_code").length, 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Versionsnummer im Menü; Antippen sucht nach Updates", async () => {
  const { browser, page, errors } = await openGame({});
  try {
    const mine = await page.evaluate(() => window.WP.VERSION);
    assert.match(await page.textContent("#bVer"), new RegExp("Version " + mine.slice(0, 7)));
    assert.equal(await page.isVisible("#bVer"), true);
    await page.click("#bVer");
    await page.waitForFunction(() => /neueste Version/.test(document.getElementById("toast").textContent));
    await page.route("**/version.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"v":"neu000000009"}' }));
    await page.click("#bVer");
    await page.waitForFunction(() => getComputedStyle(document.getElementById("update")).display !== "none");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("„Los geht's“ nur, wenn ein Türchen wartet", async () => {
  const { browser, page } = await openGame({});
  try {
    await fakeServer(page, { wp_code: () => [200, { code: "QRST-UVWX-YZ23" }] });
    await page.evaluate(() => { document.getElementById("bRank").hidden = false; document.getElementById("bRank").style.display = ""; });
    await page.click("#bRank", { force: true });
    await page.waitForSelector("#rMe:not([hidden])");
    assert.equal(await page.isVisible("#rGo"), false);
  } finally { await browser.close(); }
});

test("Neu starten: nach Rückfrage Ergebnisse auf dem Server und im Gerät löschen, Spitzname bleibt; ohne Verbindung nichts löschen", async () => {
  const init = `(() => { if (localStorage.getItem("__s")) return; localStorage.setItem("__s", "1");
    localStorage.setItem("weihnachtspfad_v2", ${JSON.stringify(JSON.stringify({ player: { id: "00000000-0000-4000-8000-000000000000", secret: "test", name: "Testwichtel", code: "ABCD-EFGH-JKLM" }, solved: { 1: { t: 9000, s: 3 }, 2: { t: 9000, s: 2 } }, skipped: { 3: true }, seed: 77, secret: true }))}); })()`;
  const { browser, page, errors } = await openGame({ init });
  try {
    assert.equal(await page.isVisible("#bRestart"), true);
    // ohne Verbindung: Abbruch, nichts gelöscht
    page.once("dialog", (d) => d.accept());
    await page.click("#bRestart");
    await page.waitForFunction(() => /nur mit Verbindung/.test(document.getElementById("toast").textContent));
    assert.equal(Object.keys((await save(page)).solved).length, 2);
    // abgelehnte Rückfrage: nichts passiert
    const calls = await fakeServer(page, { wp_reset: () => [200, { reset: true }] });
    page.once("dialog", (d) => d.dismiss());
    await page.click("#bRestart");
    await page.waitForTimeout(300);
    assert.equal(calls.filter(([f]) => f === "wp_reset").length, 0);
    // bestätigt: Server zurücksetzen, neu laden, frische Runde
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForEvent("load"), page.click("#bRestart")]);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    assert.deepEqual(calls.find(([f]) => f === "wp_reset")[1], { p_id: "00000000-0000-4000-8000-000000000000", p_secret: "test" });
    const s = await save(page);
    assert.deepEqual(s.solved, {}); assert.equal(s.secret, false); assert.deepEqual(s.skipped, {});
    assert.equal(s.player.name, "Testwichtel"); assert.equal(s.player.code, "ABCD-EFGH-JKLM");
    assert.notEqual(s.seed, 77, "neuer Zufall (z. B. Sturm-Türchen)");
    assert.equal(await page.textContent("#progTxt"), "0 / 24");
    assert.equal(await page.isVisible("#bRestart"), false, "nichts mehr zu löschen");
    await page.waitForFunction(() => /Frische Runde/.test(document.getElementById("toast").textContent));
    assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []);
  } finally { await browser.close(); }
});
