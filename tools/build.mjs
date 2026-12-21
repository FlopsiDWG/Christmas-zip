// Baut index.html: Level (levels.json), Ranglisten-Konfiguration und das esbuild-Bündel
// (src/main.js inkl. three.js) werden in die Vorlage src/game.html eingesetzt.
//
//   node tools/build.mjs [--out datei.html]
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(root, "levels.json"), "utf8"));
if (data.levels.length !== 25 || data.soot.length !== 25) throw new Error("levels.json braucht 25 Level + 25 Ruß-Varianten");
const strip = (L) => ({ n: L.n, sol: L.sol, h: L.h, walls: L.walls, blocked: L.blocked, tunnels: L.tunnels, bridges: L.bridges, ice: L.ice, oneway: L.oneway });
const LEVELS = { levels: data.levels.map(strip), soot: data.soot.map(strip) };

// Ranglisten-Konfiguration (öffentliche Werte): leaderboard.config.json, per Umgebung überschreibbar
let lb = { url: "", key: "" };
const cfgFile = path.join(root, "leaderboard.config.json");
if (fs.existsSync(cfgFile)) lb = { ...lb, ...JSON.parse(fs.readFileSync(cfgFile, "utf8")) };
if (process.env.LB_URL !== undefined) lb.url = process.env.LB_URL;
if (process.env.LB_KEY !== undefined) lb.key = process.env.LB_KEY;
if (lb.url && !/^https:\/\/[a-z0-9.-]+$/i.test(lb.url.replace(/\/+$/, ""))) throw new Error("Ranglisten-URL muss https://<projekt>.supabase.co sein");
if (/service_role|sb_secret_/.test(lb.key)) throw new Error("Niemals den geheimen Schlüssel einbetten – nur publishable/anon!");
if (lb.key.startsWith("eyJ")) {
  const role = JSON.parse(Buffer.from(lb.key.split(".")[1], "base64url").toString()).role;
  if (role !== "anon") throw new Error(`JWT-Rolle "${role}" – nur den anon-Schlüssel verwenden!`);
}

const bundle = buildSync({
  entryPoints: [path.join(root, "src", "main.js")], bundle: true, minify: true, format: "iife",
  write: false, legalComments: "none", target: "es2020", logLevel: "warning",
}).outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : path.join(root, "index.html");
const tpl = fs.readFileSync(path.join(root, "src", "game.html"), "utf8");
for (const ph of ['"__LEVELS__"', '"__LB_CONFIG__"', '"__VERSION__"', "/*__BUNDLE__*/"]) if (!tpl.includes(ph)) throw new Error(`Platzhalter ${ph} fehlt in src/game.html`);
const body = tpl
  .replace('"__LEVELS__"', () => JSON.stringify(LEVELS))
  .replace('"__LB_CONFIG__"', () => JSON.stringify({ url: lb.url.replace(/\/+$/, ""), key: lb.key }).replace(/</g, "\\u003c"))
  .replace("/*__BUNDLE__*/", () => bundle);
// Version = Hash des Inhalts: gleicher Stand ergibt dieselbe Version, jede Änderung eine neue.
// version.json liegt neben index.html; das Spiel vergleicht beide und zeigt sonst den Update-Hinweis.
const version = createHash("sha256").update(body).digest("hex").slice(0, 12);
const html = body.replace('"__VERSION__"', () => JSON.stringify(version));
fs.writeFileSync(out, html);
fs.writeFileSync(path.join(path.dirname(out), "version.json"), JSON.stringify({ v: version }) + "\n");
console.log(`25 Level eingebettet -> ${path.relative(root, out) || out} (${(html.length / 1024).toFixed(0)} KB), Version ${version}, Rangliste: ${lb.url ? lb.url : "aus"}`);
