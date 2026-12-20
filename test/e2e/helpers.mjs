// Gemeinsame Hilfen für Browser-Tests: einmal bauen, Chromium mit WebGL (SwiftShader) starten
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

export async function openGame({ mobile = true, init, lowfx = true } = {}) {
  const file = buildOnce();
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }
    : { viewport: { width: 1000, height: 800 } });
  if (lowfx) await ctx.addInitScript(() => { window.__lowfx = true; });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("file://" + file);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  return { browser, page, errors };
}
