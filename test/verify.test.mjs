// Tests für die unabhängige Prüfung
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkLevel } from "../tools/verify.mjs";

const base = { n: 3, walls: [], blocked: [], tunnels: [], bridges: [], ice: [], oneway: [] };
const good = { ...base, sol: [0,1,2,5,4,3,6,7,8], h: [0,8], walls: [[0,3],[1,4],[4,7],[5,8]] };

test("gutes Level ohne Fehler", () => {
  assert.deepEqual(checkLevel(good).errors, []);
});

test("zweite Lösung wird erkannt", () => {
  const bad = { ...good, walls: [] };   // 0,3,6,7,4,1,2,5,8 geht dann auch
  assert.ok(checkLevel(bad).errors.some((e) => /eindeutig/.test(e)));
});

test("Element auf Start wird erkannt", () => {
  assert.ok(checkLevel({ ...good, ice: [0] }).errors.length > 0);
});

test("CLI: kaputtes Level → Exit ≠ 0", () => {
  const real = JSON.parse(readFileSync(new URL("../levels.json", import.meta.url)));
  const L = structuredClone(real.levels[0]);
  const broken = { levels: [L], soot: [] };
  L.h = [L.h[0], L.h[L.h.length - 1]];   // Zahlen entfernt → mehrdeutig
  L.walls = [];
  const dir = mkdtempSync(join(tmpdir(), "wp-"));
  const f = join(dir, "levels.json");
  writeFileSync(f, JSON.stringify(broken));
  const r = spawnSync(process.execPath, [new URL("../tools/verify.mjs", import.meta.url).pathname, f], { encoding: "utf8" });
  assert.notEqual(r.status, 0, r.stdout);
});
