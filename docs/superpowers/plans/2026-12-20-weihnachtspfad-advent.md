# Weihnachtspfad 2.0 (Adventskalender in 3D) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aus dem 1000-Level-SVG-Spiel wird ein 3D-Adventskalender mit 24 Leveln + Geheimlevel, neuen 3D-Brett-Elementen und zufälligem Schneesturm-Wetter – weiterhin als eine `index.html`.

**Architecture:** Ein gemeinsames, reines Regel-Modul (`src/rules.js`) beschreibt Brett-Graph und erlaubte Züge; der neue JS-Generator nutzt es zum Lösen, das Spiel zum Prüfen der Eingabe. `tools/verify.mjs` enthält einen davon unabhängigen Löser. Die 3D-Szene (three.js) wird aus den Prototypen in Module unter `src/scene/` übernommen; `tools/build.mjs` bündelt alles mit esbuild in die Vorlage `src/game.html`.

**Tech Stack:** Node ≥ 20 (`node --test`), three.js 0.187.0, esbuild, Playwright (vorinstalliert), Supabase (SQL).

**Spec:** `docs/superpowers/specs/2026-12-20-weihnachtspfad-advent-design.md`

## Global Constraints

- Ergebnis ist **eine einzige `index.html`** ohne externe Ladevorgänge.
- Gitter höchstens 8×8; 24 Level + Level 25 (geheim); jedes Level genau eine Lösung.
- Sterne: `max(1, 3 − Tipp − über Richtzeit)`, Richtzeit `n²·1300 ms`; Sturm-Level +1 Bonus (max. 4).
- Sturm: ab Türchen 4, nie 24, nie zwei hintereinander, p ≈ 0,25, je Spieler fest gespeichert; Türchen 25 immer Sturm.
- Freischalten: Türchen i offen, wenn `i ≤ höchstes gelöstes + 2` oder gelöst; 25 nur über das Geheimnis.
- Kein Geheimschlüssel in der Seite (bestehende Prüfung in `build.mjs` bleibt).
- Texte im Spiel auf Deutsch; Kommentare auf Deutsch wie bisher.
- localStorage-Schlüssel neu: `weihnachtspfad_v2` (alte Stände werden ignoriert).

## Review Focus

- Brücke und Tunnel beim Zurückziehen (Drag rückwärts / Rückgängig): Spur und „besucht“-Zähler müssen exakt zurückgehen, auch wenn ein Feld zweimal im Pfad steht.
- Schneller Wischer über ein Tunnelende: der Sprung ans andere Ende darf keine Felder überspringen oder doppelt zählen.
- Touch-Treffer auf dem schräg liegenden Brett nahe der hinteren Kante (perspektivisch kleine Felder): Raycast muss das richtige Feld liefern.
- Sturm-Zufall reproduzierbar: Neuladen der Seite ändert nicht, welche Level Sturm haben.
- Gerät ohne Neigungssensor / verweigerte Erlaubnis: Spiel bleibt voll bedienbar, Kamera ruhig.

Die zugehörigen Tests stehen in Task 1 (Brücke/Tunnel rückwärts), Task 5 (Wischer, Raycast) und Task 6 (Sturm-Zufall, Sensor fehlt).

---

## Dateien

| Datei | Verantwortung |
|---|---|
| `package.json` | devDependencies three@0.187.0, esbuild; Skripte `gen`, `build`, `test`, `verify` |
| `src/rules.js` | Level-Format v2 → Graph, `canStep`, `applyStep`, `isWon` (rein, ohne DOM) |
| `tools/gen-levels.mjs` | Generator: Stufen-Tabelle, Pfad, Elemente, Zahlen, Ruß-Varianten → `levels.json` |
| `tools/solver.mjs` | Löser auf Basis von `src/rules.js` (für Generator) |
| `tools/verify.mjs` | unabhängiger Löser + Statistik (ersetzt alte Version) |
| `test/*.test.mjs` | Node-Tests |
| `src/scene/*.js` | three.js-Szene aus den Prototypen: `toon.js`, `figures.js`, `world.js`, `board3d.js`, `camera.js`, `storm.js` |
| `src/game.js` | Spielzustand, Eingabe, Kalender, Sterne, Speicher, Netz (aus altem `game.html`-Skript) |
| `src/game.html` | Vorlage: CSS, HUD, Overlays, Platzhalter `"__LEVELS__"`, `"__LB_CONFIG__"`, `/*__BUNDLE__*/` |
| `tools/build.mjs` | esbuild-Bündel + Level + Ranglisten-Konfiguration → `index.html` |
| `supabase/schema.sql` | Level 1–25, Sterne 1–4, `wp_level_n` neu |

---

## Phase 1: Level-Generator v2

### Task 1: Regel-Modul

**Files:** Create `src/rules.js`, `test/rules.test.mjs`, `package.json`

**Interfaces – Produces:**
- Level v2: `{ n, sol: number[], h: number[], walls: [a,b][], blocked: number[], tunnels: [a,b][], bridges: number[], ice: number[], oneway: [cell, "R"|"L"|"U"|"D"][], storm?: boolean }`. `sol` ist die Feldfolge der Lösung (Brückenfeld steht zweimal darin, ein Tunnel erscheint als aufeinanderfolgende `a, b`). `h` = Indizes in `sol` mit Zahlen 1..K (erster und letzter Index immer dabei).
- `export function makeBoard(level) -> Board` mit `Board.num: Map<cell, k>`, `Board.K`, `Board.need` (Anzahl Pfadschritte = `sol.length`).
- `export function canStep(board, path: number[], to: number) -> null | "wall"|"used"|"blocked"|"order"|"end"|"far"|"ice"|"oneway"|"tunnel"|"bridge"`
- `export function applyStep(board, path, to) -> number[]` (neuer Pfad; beim Betreten eines Tunnelendes wird das andere Ende automatisch angehängt).
- `export function isWon(board, path) -> boolean`
- Regeln: Brückenfeld darf zweimal vorkommen, je einmal waagerecht gerade und senkrecht gerade; Eis/Einbahn = gerade hindurch (Einbahn nur in Pfeilrichtung); Start/Ziel nie auf Elementen.

- [ ] **Step 1: Tests schreiben** – `test/rules.test.mjs` mit kleinen Handbrettern (4×4):
  - `wall blocks`: `canStep` über Zaun → `"wall"`.
  - `blocked cell`: Schritt auf gesperrtes Feld → `"blocked"`; `isWon` verlangt alle nicht gesperrten Felder.
  - `tunnel jumps`: `applyStep` auf Tunnelende `a` liefert Pfad mit `…, a, b`.
  - `tunnel backtrack`: Pfad bis `…, a, b`, Abschneiden auf Index vor `a` entfernt beide.
  - `bridge twice straight`: waagerecht über die Brücke, später senkrecht → erlaubt; Abbiegen auf der Brücke → `"bridge"`; dritter Besuch → `"used"`.
  - `ice straight`: Abbiegen auf Eis → `"ice"`.
  - `oneway`: Durchqueren gegen den Pfeil → `"oneway"`.
  - `order`: Zahl außer der Reihe → `"order"`.
  - `solution valid`: für jedes Testbrett ist `isWon(board, sol)` true und jeder Schritt von `sol` erlaubt.
- [ ] **Step 2:** `node --test test/` → FAIL (Modul fehlt).
- [ ] **Step 3:** `src/rules.js` implementieren. Abbiege-Prüfung über Richtung Eintritt vs. Austritt; Einbahn und Eis prüfen beim Verlassen *und* beim Betreten (Eintritt muss aus der Gegenrichtung kommen).
- [ ] **Step 4:** `node --test test/` → PASS.
- [ ] **Step 5:** Commit `rules: Brett-Regeln v2 (Zaun, gesperrt, Tunnel, Brücke, Eis, Einbahn)`.

### Task 2: Löser und Generator

**Files:** Create `tools/solver.mjs`, `tools/gen-levels.mjs`, `test/gen.test.mjs`

**Interfaces – Consumes:** `makeBoard`, `canStep`, `applyStep`, `isWon` aus Task 1.
**Produces:** `export function countSolutions(level, limitNodes) -> { count: 0|1|2, nodes, aborted, alt?: number[] }`; `levels.json` = `{ levels: Level[25], soot: Level[25], meta: {nodes:number[]} }`.

Stufen-Tabelle (aus Spec §3, je Türchen):

| Türchen | n | Zäune | gesperrt | Tunnel | Eis | Einbahn | Brücke |
|---|---|---|---|---|---|---|---|
| 1–2 | 5 | 0–1 | 0 | 0 | 0 | 0 | 0 |
| 3–4 | 6 | 1–3 | 0 | 0 | 0 | 0 | 0 |
| 5–8 | 6 | 1–3 | 1–2 | 0 | 0 | 0 | 0 |
| 9–12 | 7 | 2–3 | 0–1 | 1 | 0 | 0 | 0 |
| 13–16 | 7 | 2–4 | 0–1 | 0–1 | 1–3 | 1–2 | 0 |
| 17–20 | 8 | 3–5 | 0–1 | 0–1 | 0–2 | 0–1 | 1 |
| 21–24 | 8 | 4–6 | 1 | 1 | 1–2 | 1 | 1 |
| 25 | 8 | 5–7 | 2 | 1 | 2 | 2 | 1 |

- [ ] **Step 1: Tests** – `test/gen.test.mjs`: generiert Türchen 1, 9, 13, 17 mit festem Seed (kleines Knotenlimit) und prüft: `countSolutions(level).count === 1`; enthält die verlangten Elemente laut Tabelle; Ruß-Variante hat gleiche Größe und ≥ so viele Solver-Knoten; zweimaliger Lauf mit gleichem Seed → identisches JSON.
- [ ] **Step 2:** `node --test test/gen.test.mjs` → FAIL.
- [ ] **Step 3:** `tools/solver.mjs`: DFS über `canStep/applyStep` mit Abbruch bei 2 Lösungen, Knotenlimit, Zusammenhangs-Flood-Fill der Restfelder und Gradprüfung (≥ 2 freie Nachbarn außer Ziel).
- [ ] **Step 4:** `tools/gen-levels.mjs`: gesperrte Felder wählen → Hamiltonpfad auf dem Restgraph (Warnsdorff + Neustart, dann Backbite-Mischen) mit Tunnel-Pflichtkante und Brücken-Knoten H/V → Eis/Einbahn auf geraden Pfadstücken → Zäune zwischen nicht-aufeinanderfolgenden Nachbarn → Zahlen wie im alten C-Generator (an Abweichungsstelle einfügen bis eindeutig, dann minimieren). Je Türchen 40 Kandidaten, Auswahl: steigende Knotenzahl innerhalb der Stufe, ab 17 die schwersten; Ruß = schwerster übriger Kandidat. Seeds `hash(türchen, kandidat)`. Ausgabe `levels.json`.
- [ ] **Step 5:** `node --test test/` → PASS; `node tools/gen-levels.mjs` läuft durch (< 10 min).
- [ ] **Step 6:** Commit `gen: neuer JS-Generator für 24 + 1 Level mit Ruß-Varianten`.

### Task 3: Unabhängige Verifikation

**Files:** Modify `tools/verify.mjs` (neu geschrieben), `generate.sh`, `package.json`

- [ ] **Step 1:** `tools/verify.mjs` mit eigenem Löser (ohne `src/rules.js`, eigene Regelauslegung aus der Spec): prüft für alle 50 Level Gültigkeit von `sol`, Eindeutigkeit, Elemente nicht auf Start/Ziel/Zahlen, und druckt Tabelle Türchen | n | Zahlen | Elemente | Knoten.
- [ ] **Step 2:** Ein absichtlich kaputtes Level (zweite Lösung durch entfernte Zahl) in `test/verify.test.mjs` → verify meldet Fehler (Exit-Code ≠ 0).
- [ ] **Step 3:** `node tools/verify.mjs` → „Alle 50 Level eindeutig und gültig“.
- [ ] **Step 4:** `generate.sh` → `node tools/gen-levels.mjs && node tools/build.mjs && node tools/verify.mjs`. Commit `verify: unabhängige Prüfung der v2-Level`.

## Phase 2: 3D-Spielkern

### Task 4: Build-Kette und Szene

**Files:** Create `src/scene/toon.js`, `src/scene/figures.js`, `src/scene/world.js`, `src/scene/camera.js`, `src/main.js`; Modify `tools/build.mjs`, `src/game.html`

**Interfaces – Produces:**
- `toon.js`: `toon(color, emissive?, ei?)`, `part(geo, color, opts)`, `grp(parent, pos)`, `glow(color, size, parent, pos, opacity)`, `hulls`, `G` (Geometrien) – wie in `scratchpad/rim3d/tisch8b.js`.
- `figures.js`: `santa`, `rudolph`, `snowman`, `elf`, `gift`, `tree`, `house` – Signaturen wie im Prototyp; jede gibt `{root, …}` zurück und registriert ihre Animation über `addAnim(fn)`.
- `world.js`: `buildWorld(scene, {n, kaminHouse: boolean}) -> { kamin, rudolph, bigTree, tapables, update(t, dt) }` (Dorf, Zug, Teich, Schlitten, Vögel, Himmel).
- `camera.js`: `fitCamera(camera, boardHalfSize)`, `Parallax` mit `enableTilt()`, `update(dt)`.
- Build: `tools/build.mjs` ruft esbuild (`src/main.js`, iife, minify) und ersetzt `/*__BUNDLE__*/` in der Vorlage.

- [ ] **Step 1:** Prototyp-Code aus `/tmp/…/scratchpad/rim3d/tisch8b.js` in die Module aufteilen (keine Logikänderung).
- [ ] **Step 2:** `npm run build` → `index.html` entsteht; Playwright-Smoke (`tools/mobile-test.mjs` Schritt „lädt ohne pageerror, Canvas nicht leer“) → PASS.
- [ ] **Step 3:** Commit `scene: 3D-Welt als Module, Build bündelt three.js`.

### Task 5: 3D-Brett mit Eingabe

**Files:** Create `src/scene/board3d.js`; Create `src/game.js`; Modify `tools/mobile-test.mjs`

**Interfaces – Consumes:** `rules.js` (Task 1), `toon.js` (Task 4).
**Produces:** `createBoard3D(scene, level, look) -> { cellAtRay(raycaster) -> cell|-1, setPath(path), showTip(cells), dispose(), santa }`. Looks: `"glanz"|"lebkuchen"|"papier"|"dorf"|"neon"` als Feld-Textur + Spurfarben; Spur = 3D-Tube (Zuckerstange) mit Brücken-Bogen; Zahlen = 3D-Kugeln mit Zahl-Sprite; Elemente = 3D-Objekte aus dem Prototyp `part-elements.js`.

- [ ] **Step 1: Tests (Playwright, `tools/mobile-test.mjs`)**: iPhone-Viewport; Level 1 per echten Touch-Drags entlang `sol` lösen → Sieg-Dialog erscheint; Feld der hintersten Reihe antippen trifft dieses Feld (Raycast-Test über `window.__cellAt(x,y)`); Testlevel mit Tunnel: schneller Wischer über das Tunnelende → Pfadlänge erhöht sich genau um 2; Rückwärtsziehen über Brücke/Tunnel stellt den vorherigen Pfad exakt her.
- [ ] **Step 2:** Test läuft → FAIL.
- [ ] **Step 3:** `board3d.js` + `game.js` (Spielzustand aus altem Skript übernehmen: Timer, Rückgängig, Neustart, Tipp = nächste 3 Schritte aus `sol`, Sterne, Audio, Speicher `weihnachtspfad_v2`, Kalender mit 24 Türchen; `stepToward` arbeitet über `canStep/applyStep`).
- [ ] **Step 4:** Test → PASS. Commit `game: 3D-Brett mit allen Elementen und Touch-Eingabe`.

### Task 6: Schneesturm-Wetter und Sterne

**Files:** Create `src/scene/storm.js`; Modify `src/game.js`; Create `test/storm.test.mjs`

**Interfaces – Produces:** `export function stormFor(level: number, playerSeed: number, prevStorm: boolean) -> boolean` (in `src/rules.js`, rein); `createStorm(scene, board3d) -> { set(on), update(t, dt) }`.

- [ ] **Step 1: Tests** – `test/storm.test.mjs`: Level 1–3 und 24 nie Sturm; 25 immer; für 1000 Seeds kein Paar aufeinanderfolgender Sturm-Level; Anteil Sturm über Türchen 4–23 zwischen 0,18 und 0,32; gleicher Seed → gleiches Ergebnis.
- [ ] **Step 2:** FAIL → `stormFor` implementieren → PASS.
- [ ] **Step 3:** `storm.js` aus Prototyp (Schneedecke mit Sichtloch um Santa, besuchte Felder bleiben sichtbar, Wind-Flocken, Nebel, Licht dunkler). Spieler-Seed beim ersten Start zufällig, in `weihnachtspfad_v2` gespeichert; Sturm je Level beim ersten Öffnen festgelegt und gespeichert. Sieg im Sturm: Sterne + 1 (Anzeige ❄).
- [ ] **Step 4:** Playwright: Tilt-Knopf ohne `DeviceOrientationEvent` → kein Fehler, Toast „Neigung geht hier nicht“; Neuladen → gleiche Sturm-Level im Kalender (❄-Symbol). PASS. Commit `storm: zufälliges Schneesturm-Wetter mit Bonus-Stern`.

## Phase 3: Geheimnisse

Reine Regeln in `src/secrets.js` (Node-testbar), Mini-Spiele als reine Simulation (`src/mini/*sim.js`) plus 2D-Canvas-Ebene (`src/mini/overlay.js`), Einbindung ins Spiel in `src/extras.js` über `hooks`/`worldTaps`.

### Task 7: Kamin-Sturz

- `kaminPlan(seed)` ≤ 3 Türchen in 5..20; `kaminActive(S, seed, door)`; `applyKamin(S, door, won)`: Sieg → nächste 2 ungelöste Türchen ab `door` übersprungen, Niederlage → Ruß-Variante (`levels.soot`) für `door`, Kamin dort verbraucht.
- `createFall(seed)`: Schacht, Vorsprünge, Rußklumpen, Kekse, 3 Herzen.
- Tests: `test/secrets.test.mjs`, `test/fall.test.mjs` (gesteuert gewinnbar, Nichtstun verliert, 15–30 s), `test/e2e/kamin.test.mjs`.
- Test-Befehl: `npm test`

### Task 8: Rudolphs Nachtflug

- Fehler = ungültiger Zug, Rückgängig, Neustart, Tipp; `noteWin`, `flightReady` (5 in Folge); Nase blinkt im nächsten Level, 3× tippen → Einsatz 1–3★ (nur bei genug Sternen) → `createFlight(seed, stake)`.
- `applyFlight`: 1★ +1 Einsatz weg; 2★ +1 zurück; 3★ +2 zurück; verloren: Einsatz weg + Ruß-Variante.
- Tests: `test/flight.test.mjs` (Autopilot gewinnt jede Stufe, Nichtstun verliert, 3★ wackelt), `test/e2e/flight.test.mjs`.
- Test-Befehl: `npm test`

### Task 9: Geheimlevel und Easter Eggs

- `secretReady(S)`: alle 24 gelöst → Baumstern pulsiert, 3× tippen → `S.secret`, Türchen 25 im Kalender.
- Santa 10× tippen: Tanz + Glockenspiel; 6.12./24.12.: Festmodus.
- Tests: `test/e2e/secret.test.mjs`.
- Test-Befehl: `npm test`

## Phase 4: Rangliste, Tests, Doku

### Task 10: Rangliste

- `supabase/schema.sql` Level 1–25, Sterne 1–4, `wp_level_n` aus `STAGES`, übersprungene Level nicht melden; `tools/leaderboard-test.mjs` anpassen.
- Test-Befehl: `npm test`

### Task 11: README

- README neu (24 Türchen, Elemente, Geheimnisse nur angedeutet, Bauen/Testen), alte 1000-Level-Teile entfernen.
- Test-Befehl: `npm test`
