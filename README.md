# Weihnachtspfad 🎅

Ein Adventskalender als Pfad-Puzzle fürs Handy: **24 Türchen** und ein **Geheimlevel**, gespielt auf einem
schräg liegenden 3D-Spielbrett mitten in einem lebendigen Comic-Winterdorf.
Ziehe den Weihnachtsmann von **1** bis zur höchsten Zahl, in aufsteigender Reihenfolge, und besuche dabei
**jedes Feld genau einmal**. Jedes Level hat genau eine Lösung. Auf jedem freien Feld liegt ein 🎁, und das Ziel ★
bleibt mit einem Schloss zu, bis alle Geschenke eingesammelt sind. So sieht man sofort, dass der kürzeste Weg nicht reicht.

**Spielen:** `index.html` öffnen. Die Datei enthält alles (three.js, Spiel, Leveldaten) und lädt nichts nach.

## Das Spiel
- **Adventskalender:** Bis zu zwei Türchen über das letzte erledigte hinaus sind offen. Die Gitter wachsen von
  5×5 auf 8×8, die Rätsel werden zum Ende hin deutlich schwerer.
- **Sterne:** 3 Sterne, minus 1 für einen Tipp, minus 1 bei Überschreiten der Richtzeit (n² · 1,3 s).
- **Brett-Elemente, alle in 3D:**
  - Zäune zwischen Feldern
  - Tannen und Felsen auf gesperrten Feldern
  - Tunnel: rein und am anderen Ende wieder raus
  - Brücke: zweimal überqueren, einmal waagerecht und einmal senkrecht
  - Glatteis: man rutscht geradeaus und kann nicht abbiegen
  - Einbahnpfeile
- **Schneesturm:** Manche Türchen haben Sturm-Wetter, fest je Spieler (ab Türchen 4, nie zwei hintereinander, nie
  Türchen 24). Man sieht nur das Umfeld des Weihnachtsmanns und die eigene Spur. Dafür gibt es einen Bonus-Stern
  (bis zu 4). Sturm-Türchen sind im Kalender mit 🌨 markiert.
- **Fünf Brett-Looks**, je Level zufällig: Glanz-Kacheln, Lebkuchen, Papier & Filz, Dorf von oben, Neon.
- **Neigungs-Parallax:** Handy neigen dreht die Kamera leicht, ohne Sensor über den Finger oder die Maus.
- Eingabe: Ziehen geht beim Zurückwischen höchstens ein paar Felder zurück; weiter zurück springt man durch zweimaliges
  Antippen eines alten Feldes (so geht die Spur nicht mehr aus Versehen verloren).
- Rückgängig, Neustart, Tipp (die nächsten 3 Schritte leuchten), Musik in Dauerschleife und Geräusche (synthetisch, gemeinfreie
  Melodien), Bestzeiten und Fortschritt im Browser.
- **Tipp-Wichtel:** Wer wirklich festhängt, bekommt Besuch: Ein Wichtel hüpft herbei und ruft den Spitznamen. Erst beim
  Antippen verrät er etwas, und es kostet keinen Stern. Im Level kommt er höchstens einmal je Versuch (Richtzeit vorbei, oder nach
  60 % davon mindestens 10 Fehlversuche) und sagt, bis zu welcher Zahl der Weg stimmt. Im Menü kommt er höchstens einmal je
  Spielstart, wenn ein Türchen ausgelassen wurde oder mindestens 3 Sterne fehlen; jeden dieser Tipps gibt es nur einmal.
- **Geheimnisse:** Im Dorf gibt es Abkürzungen, Glücksspiele mit Einsatz und ein verstecktes 25. Türchen.
  Erklärt wird nichts. Wer genau hinschaut und auch mal etwas antippt, findet sie.

## Online stellen (GitHub Pages)
1. Repo öffentlich machen (GitHub Pages gibt es im kostenlosen Plan nur für öffentliche Repos):
   *Settings → General → Danger Zone → Change visibility → Public*.
2. *Settings → Pages → Build and deployment → Source: „Deploy from a branch“ → Branch `main`, Ordner `/ (root)` → Save*.
3. Nach etwa einer Minute läuft das Spiel unter `https://<benutzername>.github.io/<repo>/`. Den Link teilen
   (oder im Spiel auf **Einladen** tippen).

### Updates
`npm run build` schreibt neben `index.html` auch `version.json` (Hash des Inhalts). Beides committen und pushen.
Im Menü steht unten die Versionsnummer; Antippen sucht sofort nach einem Update. Spieler müssen nichts löschen: Das Spiel fragt beim Start, beim Zurückkehren in den Tab und alle 30 Minuten
`version.json` ab. Gibt es eine neuere Version, erscheint im Menü oder nach einem gewonnenen Level
„🎁 Neue Version verfügbar – Neu laden“, nie mitten im Rätsel. Fortschritt und Konto bleiben beim Neuladen erhalten.
Bitte niemandem raten, die Websitedaten zu löschen: Dabei geht der Spielstand verloren.

## Globale Rangliste (Supabase, optional)
1. Kostenloses Projekt auf [supabase.com](https://supabase.com) anlegen.
2. Im Dashboard unter *SQL Editor* den kompletten Inhalt von [`supabase/schema.sql`](supabase/schema.sql) ausführen.
   Die Datei darf erneut ausgeführt werden. Eine Datenbank aus der alten 1000-Level-Version wird dabei umgestellt:
   Ergebnisse über Level 25 werden gelöscht, und es gelten die neuen Grenzen (Level 1–25, bis 4 Sterne).
3. Unter *Project Settings → API Keys* die **Project URL** und den **Publishable key** (`sb_publishable_…`,
   oder alternativ den alten `anon`-Schlüssel) kopieren und in `leaderboard.config.json` eintragen:
   ```json
   { "url": "https://abcdefgh.supabase.co", "key": "sb_publishable_..." }
   ```
   Diese beiden Werte sind öffentlich und dürfen in die Seite. **Niemals** den `secret`/`service_role`-Schlüssel
   verwenden, `tools/build.mjs` verweigert das auch.
4. `npm run build` ausführen, committen und pushen. Ab dann gibt es im Menü die **Rangliste** und nach jedem
   Level „Platz x von y“.

So funktioniert sie:
- Spieler tragen sich mit einem Spitznamen ein. Der bisherige Fortschritt auf dem Gerät wird übernommen.
- Gewertet wird nach Sternen, dann nach gelösten Türchen, dann nach Gesamtzeit (nur Türchen 1–24). Dazu gibt es Bestzeiten je Türchen.
  Von der Gesamtzeit geht die **Zeitgutschrift** ab (siehe Bonussterne unten, höchstens 600 s, nie unter 0:00). Angezeigt wird sie in der Rangliste nicht, dort steht nur die verrechnete Zeit.
  Übersprungene Türchen zählen nicht.
- Die Rangliste zeigt Sterne, Türchen und Gesamtzeit. Kleine Symbole ohne Erklärung machen neugierig:
  🦌 = mindestens ein Türchen per Rudolphs Nachtflug, ✨ = Geheimlevel gelöst.
- **Santa Claus** ist ein fiktiver Spieler mit dem schnellsten Weg, den die Regeln erlauben: Rudolphs Nachtflug erst
  nach 3 selbst gelösten Türchen, dann 2 Türchen mit 0:01 (geflogen: 4, 5, 9, 10, 14, 15, 19, 20, 24), alle anderen
  in Rekordzeit (0,12 s pro Feld), zusammen 1:34. Im versteckten 25. Türchen, einem Basketball-Duell (Freiwurf 1 Punkt, Dreier 3 Punkte), holt er 12 Punkte.
  Er hat nur 3 Sterne je Türchen (75 ★) und ist knapp schlagbar: Wer alles schafft und dazu Sturm-Bonussterne holt oder
  Santa im Duell schlägt, zieht vorbei. Bei Gleichstand wird Santa zuerst gelistet, auch in den
  Türchen-Bestenlisten. Niemand kann sich als Santa anmelden, ihn umbenennen oder löschen.
- Ohne Verbindung werden Ergebnisse zwischengespeichert und später nachgereicht.
- Gespielt wird nur mit Spitznamen: Ohne Verbindung klappt die erste Anmeldung nicht, und es gibt keinen Weg ohne Namen.
  Wer schon angemeldet ist, spielt offline weiter.
- Supabase Auth (E-Mail-Konten) wird nicht gebraucht: `schema.sql` sperrt neue Einträge in `auth.users` per Trigger.
- **Konto zurückholen:** In der Rangliste steht ein Code (z. B. `ABCD-EFGH-JKLM`). Mit Spitzname und Code holt man das
  Konto samt Fortschritt zurück, wenn die Browserdaten gelöscht wurden, oder spielt damit auf einem zweiten Gerät.
  Auf dem Server liegt nur der Hash des Codes. Wer keinen Code hat, bekommt vom Betreiber einen neuen
  (`update wp_secrets set code_hash = wp_hash('NEUERCODE') where player_id = …`).
- Namen ändern oder austreten löscht die Daten.
- Datenschutz: Gespeichert werden nur Spitzname, Türchen, Bestzeit und Sterne. Die Tabellen sind per RLS gesperrt und nur
  über geprüfte Funktionen erreichbar. Jeder Spieler hat ein geheimes Token im Browser, nur dessen Hash liegt in der Datenbank.
- Schummeln wird nur grob erschwert: Plausibilitätsprüfung mit mindestens 100 ms pro Feld, Türchen-Nummer und Sternen.

## Entwickeln
Voraussetzung: Node ≥ 20. Für die Browser-Tests muss Playwright mit Chromium vorhanden sein.

```bash
npm install
npm run build      # src/ + levels.json → index.html (esbuild bündelt three.js und das Spiel)
npm test           # Regeln, Generator, Verifikation, Mini-Spiele, Browser-Tests (WebGL über SwiftShader)
./generate.sh      # alle Level neu erzeugen (deterministisch, ~1 min), bauen, prüfen
```

| Pfad | Inhalt |
|---|---|
| `src/rules.js` | Spielregeln (Brett, erlaubte Züge, Tunnel/Brücke/Eis/Einbahn) und Sturm-Wetter, rein und in Node testbar |
| `src/secrets.js` | Regeln der Geheimnisse (Abkürzungen, Einsatz, Geheimlevel), rein |
| `src/engine.js`, `src/scene/` | 3D-Welt mit three.js: Toon-Shading, Konturen, Dorf, Figuren, Brett, Kamera, Sturm |
| `src/game.js`, `src/extras.js` | Spielablauf, Eingabe, Kalender, Rangliste; Geheimnisse und Easter Eggs |
| `src/helper.js`, `src/elf.js` | Tipp-Wichtel: Regeln (rein) und Auftritt im Spiel |
| `src/mini/` | Mini-Spiele: reine Simulation (`*sim.js`) plus Zeichnung auf 2D-Canvas |
| `src/game.html` | Seitenvorlage (HUD, Menü, Dialoge) |
| `src/update.js` | Update-Hinweis: vergleicht die eingebaute Version mit `version.json` |
| `tools/gen-levels.mjs` | Generator: Hamiltonpfad mit Tunnel/Brücke, Elemente, Zahlen bis eindeutig, dann minimiert; je Level eine schwerere Ruß-Variante |
| `tools/verify.mjs` | unabhängiger Löser: prüft Eindeutigkeit und Lösung aller 50 Level |
| `tools/leaderboard-test.mjs` | Ende-zu-Ende-Test der Rangliste gegen lokales PostgreSQL (`PGURL=… node tools/leaderboard-test.mjs`) |
| `test/` | `node --test`-Tests; `test/schema.test.mjs` braucht eine PostgreSQL-Datenbank und wird sonst übersprungen |

## Level (Ausgabe von `npm run verify`)
| Türchen | Gitter | Elemente |
|---|---|---|
| 1–2 | 5×5 | Zäune |
| 3–8 | 6×6 | Zäune, Tannen/Felsen |
| 9–12 | 7×7 | dazu Tunnel |
| 13–16 | 7×7 | dazu Glatteis, Einbahn |
| 17–24 | 8×8 | dazu Brücke |
| Geheimlevel | 8×8 | alles, immer im Schneesturm |

Alle 24 Türchen, das Geheimlevel und die 25 Ruß-Varianten sind eindeutig und gültig. Das versteckte 25. Türchen
spielt inzwischen ein Basketball-Duell in Seitenansicht (`src/mini/hoops.js`, Physik in `src/mini/hoopsim.js`): nach hinten ziehen wie bei einer Steinschleuder und loslassen, Richtung = Winkel, Länge = Kraft. Punkte zeigen den Anfang der Flugbahn, beim Dreier kürzer. Der Ball hat echte Physik mit Rückwärtsdrall, vorderem und hinterem Ring, Brett und Boden. Brettwürfe zählen, „Swish!“ gibt es für Körbe ohne Berührung. Santa wirft mit derselben Physik. Das 8×8-Geheimlevel bleibt in den Daten.

**Rudolph büxt aus**: Nach 3 geschafften Türchen in Folge will Rudolph fliegen. Dann büxt er zu Beginn des
Levels einmal kurz aus (rund 6 s), und ein Wichtel rennt ihm hinterher und ruft einmal „Halt, Rudolph!“. Danach steht er
wieder an seinem Platz: Nur die Nase blinkt, und etwa jede Minute hüpft er. Ist der Tipp-Wichtel da, hält er ganz still.
Ein Tipp auf Rudolph startet den Nachtflug (sonst reagiert er erst auf 3 Tipps mit einem Nasenleuchten).

**Kamin-Sturz in zwei Stufen** (`src/mini/fall.js`, `src/mini/fallsim.js`): Wer den glühenden Kamin antippt, wählt
*Leicht* (3 Herzen) oder *Schwer* (1 Herz, schneller, enger, ab und zu ein Rußklumpen). Geschafft: das Türchen und das nächste ungelöste
gelten als gelöst, mit vollen Sternen und 0:01 (wie beim Nachtflug). Schwer geschafft: danach sofort ein
**Gratis-Bonusflug** mit Rudolph (20 Schornsteine, kein Einsatz, Absturz kostet nichts, geschafft +2 Türchen).
Verloren: Ruß-Level.

**Bonussterne**: jeder 🍪 im Kamin und jede ❄ zwischen den Schornsteinen beim Rentierflug ist ein Bonusstern 🌟,
aber nur bei geschafftem Lauf. Eingelöst werden sie vor dem Basketball-Duell:
*Sichern* = 1 Bonusstern → 1 s Zeitgutschrift sofort, gespielt wird nur um Sterne. *Riskieren* = wer Santa schlägt,
bekommt Bonussterne + geworfene Punkte als Sekunden (die Punkte zählen nur als Verbesserung des besten Risiko-Siegs),
wer verliert, nichts. (Beim Risiko trifft Santa heimlich 20 % öfter.) Die Gutschrift wird als Sondereintrag
`{"l":0,"b":Sekunden}` an `wp_submit` geschickt und in `wp_players.bonus_s` gespeichert.
