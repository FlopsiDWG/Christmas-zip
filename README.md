# Weihnachtspfad 🎅

Ein eigenes Pfad-Puzzle im Weihnachtsstil mit **1000 Leveln**, als Web-App fürs Handy.
Ziehe den Weihnachtsmann von **1** bis **K** durch die Zahlen in aufsteigender Reihenfolge.
Dabei musst du **jedes Feld genau einmal** besuchen, darfst nur waagerecht oder senkrecht laufen
und keine Zuckerstangen-Wand überqueren. Jedes Level hat genau eine Lösung.

**Spielen:** einfach `index.html` öffnen. Es ist eine einzige Datei ohne Build-Schritt, mit JS, CSS und Leveldaten.

## Funktionen
- Cartoon-Weihnachtsmann als SVG, läuft weich animiert mit und schaut in die Laufrichtung, Spur als Zuckerstange
- Zahlen als Christbaumkugeln (das Ziel ist golden), Wände als Zuckerstangen-Balken
- Touch-Drag oder Maus; Zurückziehen nimmt die Linie zurück; ungültige Züge lassen das Brett wackeln
- Rückgängig, Neustart, Tipp (nächste 3 Schritte), Weiter, Timer, Sterne und Bestzeit in localStorage
- Adventskalender-Levelauswahl mit 50 Türchen pro Seite
- Synthetische Weihnachtsmusik beim Levelstart (gemeinfrei: „Jingle Bells“, „We Wish You a Merry Christmas“),
  Schlittenglöckchen beim Anfassen und Bewegen des Weihnachtsmanns, Glockenspiel beim Sieg
- Musik, Geräusche und Schnee lassen sich einzeln abschalten

## Level neu erzeugen
```bash
./generate.sh        # C-Generator auf 2 Kernen -> work/*.jsonl -> index.html + levels.json -> Prüfung
```
- `generator/gen.c`: Hamiltonpfad per Backbite, Wände nur zwischen nicht aufeinanderfolgenden Feldern,
  DFS-Solver mit uint128-Bitmasken (Parität, Gradprüfung, Flood-Fill-Zusammenhang, Zwangszüge, Zahlenreihenfolge,
  Knotenlimit), Zahlen an Abweichungsstellen einfügen, dann minimieren, zusätzlich Tausch „Wand statt Zahl“.
  Deterministische Seeds; Zwischenstände pro Segment und Worker, Neustart setzt dort fort.
- `tools/build.mjs`: sortiert je Stufe nach Solver-Knoten, vergibt in jeder Größe abnehmende Zusatz-Hinweise und bettet die Level ein.
- `tools/verify.mjs`: Abnahme mit einem unabhängigen JS-Solver (Eindeutigkeit, Lösung gültig) und Statistik je Stufe.
- `tools/mobile-test.mjs`: Playwright-Test im iPhone-Viewport mit echten Touch-Drags.

## Statistik (Ausgabe von `node tools/verify.mjs`)
| Level | Gitter | Ø Zahlen (min–max) | Ø Wände | Ø Knoten |
|---|---|---|---|---|
| 1–30 | 4×4 | 5.5 (3–7) | 0 | 33 |
| 31–99 | 5×5 | 8.2 (6–11) | 0 | 91 |
| 100–150 | 5×5 | 5.2 (4–7) | 2.4 | 110 |
| 151–249 | 6×6 | 10.1 (7–13) | 0 | 319 |
| 250–350 | 6×6 | 6.1 (2–10) | 3.6 | 495 |
| 351–450 | 7×7 | 10.6 (7–14) | 3.2 | 1606 |
| 451–550 | 7×7 | 8.1 (5–11) | 5.5 | 2093 |
| 551–650 | 7×7 | 5.5 (2–9) | 7.6 | 2619 |
| 651–780 | 8×8 | 9.9 (6–14) | 7.2 | 20116 |
| 781–920 | 8×8 | 6.5 (2–10) | 10.5 | 26249 |
| 921–1000 | 9×9 | 8.5 (5–12) | 12.4 | 222362 |

Alle 1000 Level sind eindeutig und gültig.
