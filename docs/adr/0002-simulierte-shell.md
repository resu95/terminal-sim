# ADR 0002: Eigene simulierte Shell statt echtem Linux im Browser

Datum: 2026-12-26
Status: angenommen

## Kontext

Für ein Terminal im Browser gibt es zwei Wege: ein echtes Linux (WebAssembly-Emulator
oder Container auf einem Server) oder eine nachgebaute Shell in JavaScript.

## Entscheid

Eine eigene Shell in JavaScript: Parser, Dateisystem mit Rechten, Prozessliste, rund
100 Befehle, `nano` und die Grundlagen von Git.

## Gründe

- Lädt sofort und läuft auf dem Handy. Ein emuliertes Linux bringt mehrere Megabyte mit
  und startet langsam.
- Kein Server, also keine Kosten pro Besucher und nichts, was missbraucht werden kann.
- Der Zustand ist ein JSON-Objekt. Lektionen können ihn vorbereiten, prüfen, speichern
  und zurücksetzen.
- Missionen prüfen das Ergebnis (liegt die Datei da, ist der Prozess weg), nicht den
  getippten Befehl. Verschiedene Lösungswege gelten.

## Folgen

- Die Simulation deckt nur ab, was der Kurs braucht. Was fehlt, sagt das im Terminal
  klar an, statt still etwas Falsches zu tun.
- Ausgaben und Fehlermeldungen folgen GNU/Linux (bash) und bleiben englisch. Hinweise
  der Simulation erscheinen gedimmt in der Sprache der Seite.
- Abweichungen vom echten Verhalten sind Fehler. Die Tests in `test/` halten das
  Verhalten fest.
