# Weihnachtspfad 2.0 – Adventskalender in 3D

Stand: 20.12.2026 · Status: freigegeben zur Umsetzung („B) und dann umsetzen“)

Punkte mit **(Standard)** hat der Nutzer nicht ausdrücklich entschieden; sie sind sinnvolle Vorgaben und
können jederzeit geändert werden.

## 1. Ziel

Das Spiel schrumpft von 1000 auf **24 Level + 1 Geheimlevel** – ein Adventskalender. Es wird zum Ende hin
deutlich schwerer, sieht aus wie ein lebendiges 3D-Winterdorf und steckt voller entdeckbarer Abkürzungen und
Geheimnisse. Niemand spielt bisher: kein Übernehmen alter Spielstände, Rangliste startet leer.

## 2. Spielregeln (Kern)

Wie bisher: den Weihnachtsmann von **1** bis **K** in Reihenfolge ziehen, jedes Feld genau einmal,
nur waagerecht/senkrecht. Jedes Level hat genau eine Lösung. Gitter **höchstens 8×8**.

### Brett-Elemente (alle Hindernisse sind 3D-Objekte)

| Element | 3D-Objekt | Regel |
|---|---|---|
| Zaun | Holzzaun mit Schnee | zwischen den zwei Feldern kein Durchgang |
| Gesperrtes Feld | Tanne oder Felsbrocken | Feld gehört nicht zum Weg |
| Tunnel-Paar | Steinbogen mit farbigem Fähnchen | Wer ein Tunnelende betritt, kommt sofort am anderen Ende heraus (beide Felder zählen als besucht). Der Weg muss den Tunnel benutzen |
| Brücke | Holzbrücke | Feld wird **zweimal** besucht: einmal waagerecht gerade drüber, einmal senkrecht gerade drunter |
| Glatteis | Eisplatte mit Rissen | auf dem Feld nicht abbiegen (gerade hindurch) |
| Einbahn | Zuckerstangen-Pfeil | Feld nur gerade in Pfeilrichtung durchqueren |

Auf Brücken, Tunneln und gesperrten Feldern liegen keine Zahlen. Start und Ziel liegen nie auf Elementen.

## 3. Level-Kurve (24 Türchen)

| Türchen | Gitter | Neu eingeführt | Elemente im Level |
|---|---|---|---|
| 1–4 | 5×5, 6×6 | Zäune | 0–3 Zäune |
| 5–8 | 6×6 | Tanne/Fels | + 1–2 gesperrte Felder |
| 9–12 | 7×7 | Tunnel | + 1 Tunnel-Paar |
| 13–16 | 7×7 | Glatteis, Einbahn | + 1–3 Eis, 1–2 Einbahn |
| 17–20 | 8×8 | Brücke | + 1 Brücke |
| 21–24 | 8×8 | alles kombiniert | 24 = Finale, schwerstes Level |
| 25 (geheim) | 8×8 | „Nordpol“ | alle Elemente, immer im Schneesturm |

Schwierigkeit: innerhalb jeder Stufe steigend nach Solver-Knoten; ab Türchen 17 werden die schwersten
Kandidaten genommen. Freischalten: Türchen *i* ist offen, wenn *i ≤ höchstes gelöstes + 2* (Standard).

## 4. Sterne

- Grundwert wie bisher: 3★ minus 1 bei Tipp, minus 1 über Richtzeit (n²·1300 ms), mindestens 1★.
- **Schneesturm-Level: +1 Bonus-❄** (zählt als Stern, also bis 4 pro Level).

## 5. Wetter: Schneesturm (Entscheidung B)

- Manche Level kommen zufällig mit Schneesturm. Sie sind schwerer und geben mehr Sterne.
- Auswahl je Spieler zufällig (Seed aus Spieler-Zufallswert + Level), beim ersten Öffnen festgelegt und
  gespeichert. Ab Türchen 4, nie Türchen 24, nie zwei Sturm-Level hintereinander, Wahrscheinlichkeit ~25 % (Standard).
- Wirkung: Schneedecke über dem Brett, frei ist nur ein Kreis (≈1,5 Felder) um den Weihnachtsmann, der mitwandert.
  Bereits besuchte Felder bleiben sichtbar (Spur leuchtet). Wind treibt Schnee, Nebel verschluckt die Ferne,
  der Weihnachtsmann stemmt sich gegen den Wind. Hohe 3D-Elemente ragen aus der Schneedecke.
- Türchen 25 ist immer Sturm.

## 6. Abkürzungen und Geheimnisse (nie erklärt, nur zu entdecken)

### 6.1 Kamin → Kamin-Sturz (+2 Level)
- Ein Haus im Dorf hat einen glühenden Kamin mit Funken und gelegentlichem „Psst…?“.
- Er erscheint **höchstens 3× pro Spiel** (Standard), nur in Türchen 5–20, Level und Haus zufällig je Spieler,
  danach verschwunden.
- Antippen startet das Sonderlevel „Kamin-Sturz“ (mittelschwer): der Weihnachtsmann fällt durch den Schacht,
  links/rechts steuern, Vorsprüngen und Rußklumpen ausweichen, Kekse sammeln.
- Gewonnen: aktuelles und nächstes Level gelten als übersprungen (+2), Status „übersprungen“ statt Sterne.
- Verloren: **Ruß-Level** – eine schwerere Variante des nächsten Levels mit rußigem Weihnachtsmann;
  für dieses Level darf man nicht noch einmal in den Kamin.

### 6.2 Rudolphs Nachtflug (Flappy-artig, sehr schwer)
- Bedingung: **3 geschaffte Türchen** seit dem letzten Flug (Fehler und Tipps zählen nicht dagegen).
  Dann blinkt Rudolphs Nase; 3× antippen startet den Nachtflug.
- **Einsatz selbst gewählt (Standard):**

| Einsatz | Hindernisse | Belohnung bei Sieg |
|---|---|---|
| 1★ | 12 Schornsteine | +1 Level |
| 2★ | 20 Schornsteine | +1 Level und 2★ zurück |
| 3★ | 25, mit wackelnden Eiszapfen | +2 Level und 3★ zurück |

- Geschaffte Level gelten als **gelöst mit vollen Sternen** (3, im Sturm 4) und einer Zeit von **1 Sekunde**;
  sie zählen auch in der Rangliste (der Server nimmt genau 1000 ms als Nachtflug-Zeit an).

- Verloren: Einsatz weg und Ruß-Level als nächstes.

### 6.3 Geheimlevel 25 „Nordpol“
- Erscheint, wenn alle 24 Türchen gelöst sind (übersprungen zählt nicht): der Stern auf dem großen Dorfbaum
  beginnt zu pulsieren; 3× antippen öffnet Türchen 25.

### 6.4 Easter Eggs (Standard)
- Weihnachtsmann 10× antippen: tanzt, Glockenspiel.
- 6.12. (Nikolaus) und 24.12.: Dorf extra geschmückt, Schlitten fliegt öfter.
- Kirche antippen: Glocke läutet; Pinguin antippen: Pirouette; Zug antippen: Pfeife und Gas.
- Im Sturm-Level die Eisenbahn 3× kurz hintereinander antippen: der Zug pustet den Schneesturm weg
  (dafür gibt es keinen Sturm-Bonus-Stern).

## 7. Aussehen

- **Spieltisch:** das Brett liegt flach auf einem Holztablett, Kamera schräg von vorne (~49°), automatisch so
  eingepasst, dass das Brett die Bildschirmbreite füllt. Die Welt ist breiter als der Bildschirm.
- **Welt (lebendig, Toon-Shading mit 4 Lichtstufen, Konturen, Schatten, Nebel):** Eisenbahn ums Brett, Dorf mit
  zwei Häuserreihen, Lichterketten, großer Marktbaum, Kirche mit Glocke, Wald auf Hügeln, Eisteich mit Pinguin,
  Santas Schlitten mit Sack, Rudolph, Schneemann, Geschenke, Vögel, fallender Schnee.
- **Neigungs-Parallax:** Handy neigen dreht die Kamera leicht (±7° seitlich, ±5° Höhe); ohne Sensor Finger/Maus.
- **Brett-Looks:** 5 Looks (Glanz-Kacheln, Lebkuchen, Papier & Filz, Dorf von oben, Neon) zufällig je Level,
  nie zweimal hintereinander. Felder als Textur, Spur als 3D-Zuckerstange, Zahlen als 3D-Christbaumkugeln.
- Der Weihnachtsmann ist eine 3D-Figur auf dem Brett und läuft weich animiert mit.
- HUD im Comic-Stil darüber (Level, Sterne, Zeit, Zurück/Neustart/Tipp/Menü).

## 8. Technik

- Weiterhin **eine einzige `index.html`**. three.js (r187) wird mit esbuild gebündelt (≈170 KB gzip).
  Neue `package.json` nur mit Entwicklungs-Abhängigkeiten (three, esbuild).
- Quellen: `src/game.html` (Vorlage), `src/main.js` + Module unter `src/` (Szene, Brett, Regeln, Spiel, Netz).
- **Level-Generator neu in JavaScript** (`tools/gen-levels.mjs`): allgemeiner Graph mit Knoten
  (Brücke = zwei Knoten H/V), Bedingungen „gerade“ (Eis, Brücke), „Richtung“ (Einbahn),
  „Pflichtkante“ (Tunnel), gesperrte Felder. Hamiltonpfad per Warnsdorff + Backbite, Elemente passend zum Pfad,
  Zahlen bis eindeutig, dann minimieren. Deterministische Seeds. Je Level zusätzlich eine **Ruß-Variante**.
- `tools/verify.mjs` neu: unabhängiger Löser prüft Eindeutigkeit und Gültigkeit aller 25 + 25 Level.
- Levelformat v2 (JSON-Objekt je Level): `{n, sol:[Knoten], h:[Pfadindizes], walls:[[a,b]], blocked:[],
  tunnels:[[a,b]], bridges:[c], ice:[c], oneway:[[c,dir]]}`.
- Rangliste (Supabase): Level 1–25, Sterne 1–4, Status „übersprungen“ wird nicht gewertet;
  `wp_level_n` an die neue Größenkurve angepasst. Schema-Migration in `supabase/schema.sql`.
- Leistung: Ziel 60 fps auf aktuellen Handys; Pixel-Ratio ≤ 2, Wald instanziert, Schatten 2048².

## 9. Nicht Teil dieses Umbaus

Alte Spielstände, 1000-Level-Daten, alter C-Generator (bleibt im Repo als Referenz, wird nicht mehr gebaut).

## 10. Umsetzung in Phasen

1. Level-Generator + Verifikation (24 + Geheimlevel + Ruß-Varianten).
2. Spielkern in 3D: Szene, Brett, Eingabe, Regeln aller Elemente, Kalender, Sterne, Sturm-Wetter.
3. Geheimnisse: Kamin-Sturz, Nachtflug, Ruß-Level, Geheimlevel 25, Easter Eggs.
4. Rangliste anpassen, Tests (Handy-Drag, Rangliste), README.
