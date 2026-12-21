// Gemeinsame Hilfen für Browser-Tests: einmal bauen, Chromium mit WebGL (SwiftShader) starten
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
// Playwright ist global vorinstalliert (nicht in package.json)
const { chromium } = createRequire(import.meta.url)("playwright");

let built = null;
export function buildOnce() {
  if (!built) {
    const dir = mkdtempSync(join(tmpdir(), "wp-build-"));
    built = join(dir, "index.html");
    execFileSync(process.execPath, [new URL("../../tools/build.mjs", import.meta.url).pathname, "--out", built], { stdio: "pipe" });
  }
  return built;
}

// über http statt file:// – bei file:// ging localStorage beim Neuladen unter Last teils verloren
let served = null;
function serve() {
  if (!served) served = new Promise((res) => {
    const html = readFileSync(buildOnce()), ver = readFileSync(join(dirname(buildOnce()), "version.json"));
    const srv = createServer((req, rsp) => {
      if (req.url.startsWith("/version.json")) { rsp.writeHead(200, { "content-type": "application/json" }); rsp.end(ver); return; }
      rsp.writeHead(200, { "content-type": "text/html; charset=utf-8" }); rsp.end(html);
    });
    srv.unref();
    srv.listen(0, "127.0.0.1", () => res(`http://127.0.0.1:${srv.address().port}/`));
  });
  return served;
}

// player: ein angemeldeter Testspieler (Türchen starten nur mit Anmeldung); Server-Aufrufe werden nie echt ausgeführt
export async function openGame({ mobile = true, init, lowfx = true, player = true, dpr = 1 } = {}) {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true }
    : { viewport: { width: 1000, height: 800 } });
  await ctx.route(/supabase\.co/, (r) => r.abort("internetdisconnected"));
  if (lowfx) await ctx.addInitScript(() => { window.__lowfx = true; });
  if (player) await ctx.addInitScript(() => {
    const k = "weihnachtspfad_v2", s = JSON.parse(localStorage.getItem(k) || "{}");
    if (!s.player) { s.player = { id: "00000000-0000-4000-8000-000000000000", secret: "test", name: "Testwichtel" }; localStorage.setItem(k, JSON.stringify(s)); }
  });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(await serve());
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  return { browser, page, errors };
}
