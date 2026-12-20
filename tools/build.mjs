// Liest die Generator-Ausgabe (work/*.jsonl), sortiert je Segment nach Solver-Knoten,
// vergibt abnehmende Zusatz-Hinweise innerhalb jeder Gittergröße und bettet die Level
// kompakt in index.html ein (Vorlage: src/game.html).
//
//   node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEGS = [
  [1, 30], [31, 99], [100, 150], [151, 249], [250, 350], [351, 450],
  [451, 550], [551, 650], [651, 780], [781, 920], [921, 1000],
];
// maximale Zusatz-Hinweise am Anfang einer Größenstufe (sinkt auf 0)
const EXTRA = { 4: 2, 5: 3, 6: 3, 7: 3, 8: 3, 9: 2 };

const bySeg = SEGS.map(() => new Map());
for (const f of fs.readdirSync(path.join(root, 'work'))) {
  if (!f.endsWith('.jsonl')) continue;
  for (const line of fs.readFileSync(path.join(root, 'work', f), 'utf8').split('\n')) {
    if (!line.trim().endsWith('}')) continue;
    const o = JSON.parse(line);
    bySeg[o.seg].set(o.j, o);
  }
}

const levels = [];
SEGS.forEach(([from, to], s) => {
  const need = to - from + 1;
  const arr = [...bySeg[s].values()];
  if (arr.length < need) throw new Error(`Segment ${s}: nur ${arr.length}/${need} Level`);
  arr.sort((a, b) => a.nodes - b.nodes || a.j - b.j);
  for (const o of arr.slice(0, need)) levels.push(o);
});

// Zusatz-Hinweise: in die größte Lücke zwischen zwei Hinweisen (Mitte) setzen
const sizeRange = {};
levels.forEach((l, i) => {
  const r = (sizeRange[l.n] ??= [i, i]);
  r[1] = i;
});
levels.forEach((l, i) => {
  const [a, b] = sizeRange[l.n];
  const t = b > a ? (i - a) / (b - a) : 1;
  const extra = Math.round(EXTRA[l.n] * Math.pow(1 - t, 1.4));
  const h = new Set(l.h);
  for (let k = 0; k < extra; k++) {
    const hs = [...h].sort((x, y) => x - y);
    let best = -1, bi = -1;
    for (let q = 0; q + 1 < hs.length; q++) {
      const gap = hs[q + 1] - hs[q];
      if (gap > best) { best = gap; bi = q; }
    }
    if (best < 3) break;
    h.add(hs[bi] + (best >> 1));
  }
  l.h = [...h].sort((x, y) => x - y);
});

// kompaktes Format: [n, startzelle, "Züge RDLU", [Hinweis-Pfadindizes], [Wände a*2+(0=rechts,1=unten)]]
const DIR = (n, a, b) => (b === a + 1 ? 'R' : b === a - 1 ? 'L' : b === a + n ? 'D' : 'U');
const compact = levels.map((l) => {
  let moves = '';
  for (let i = 1; i < l.p.length; i++) moves += DIR(l.n, l.p[i - 1], l.p[i]);
  const walls = l.w.map(([a, b]) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    return lo * 2 + (hi === lo + 1 ? 0 : 1);
  });
  return [l.n, l.p[0], moves, l.h, walls, l.nodes];
});

fs.writeFileSync(path.join(root, 'levels.json'), JSON.stringify(compact));
// Ranglisten-Konfiguration (öffentliche Werte): leaderboard.config.json, per Umgebung überschreibbar
let lb = { url: '', key: '' };
const cfgFile = path.join(root, 'leaderboard.config.json');
if (fs.existsSync(cfgFile)) lb = { ...lb, ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')) };
if (process.env.LB_URL !== undefined) lb.url = process.env.LB_URL;
if (process.env.LB_KEY !== undefined) lb.key = process.env.LB_KEY;
if (lb.url && !/^https:\/\/[a-z0-9.-]+$/i.test(lb.url.replace(/\/+$/, ''))) throw new Error('Ranglisten-URL muss https://<projekt>.supabase.co sein');
if (/service_role|sb_secret_/.test(lb.key)) throw new Error('Niemals den geheimen Schlüssel einbetten – nur publishable/anon!');
if (lb.key.startsWith('eyJ')) {
  const role = JSON.parse(Buffer.from(lb.key.split('.')[1], 'base64url').toString()).role;
  if (role !== 'anon') throw new Error(`JWT-Rolle "${role}" – nur den anon-Schlüssel verwenden!`);
}

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(root, 'index.html');
const tpl = fs.readFileSync(path.join(root, 'src', 'game.html'), 'utf8');
for (const ph of ['"__LEVELS__"', '"__LB_CONFIG__"']) if (!tpl.includes(ph)) throw new Error(`Platzhalter ${ph} fehlt in src/game.html`);
const html = tpl
  .replace('"__LEVELS__"', () => JSON.stringify(compact.map((c) => c.slice(0, 5))))
  .replace('"__LB_CONFIG__"', () => JSON.stringify({ url: lb.url.replace(/\/+$/, ''), key: lb.key }).replace(/</g, '\\u003c'));
fs.writeFileSync(out, html);
console.log(`${compact.length} Level eingebettet -> ${path.relative(root, out) || out} (${(html.length / 1024).toFixed(0)} KB), Rangliste: ${lb.url ? lb.url : 'aus'}`);
