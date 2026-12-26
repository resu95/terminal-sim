# ADR 0001: Statische Seite ohne Build-Schritt, Auslieferung über Cloudflare Workers

Datum: 2026-12-26
Status: angenommen

## Kontext

Der Terminal-Simulator ist eine öffentliche Lernseite für Einsteiger. Er braucht kein
Konto, keine Datenbank und keinen Server: die Shell ist simuliert und läuft im Browser.
Die anderen Seiten unter getclav.ch werden als statische Assets über Cloudflare Workers
ausgeliefert.

## Entscheid

- Reines HTML, CSS und JavaScript (ES-Module). Kein Framework, kein Bundler, keine
  Abhängigkeiten. `public/` wird so ausgeliefert, wie es im Repo liegt.
- Cloudflare Workers mit statischen Assets (`wrangler.jsonc`), eigene Domain
  `terminal.getclav.ch`. Kein Worker-Code.
- Strenge Content-Security-Policy in `public/_headers`: nur eigene Skripte und Styles,
  keine Inline-Skripte, keine fremden Quellen. Schriften liegen im Repo.
- Der Fortschritt liegt in `localStorage` (`terminal-sim:v1`). Es gibt keine Cookies
  und kein Tracking.

## Folgen

- Deploy ist ein Upload, Rollback ein erneuter Upload eines älteren Stands.
- Die Shell-Module laufen unverändert in Node, deshalb lassen sich alle Lektionen mit
  `node --test` durchspielen.
- Ohne Bundler gibt es kein Minifizieren und rund 20 einzelne Modul-Anfragen. Für diese
  Grösse (rund 350 kB Quelltext, komprimiert ein Bruchteil davon) ist das über HTTP/2 vertretbar.
- Fortschritt wandert nicht zwischen Geräten. Das ist für eine Seite ohne Konto gewollt.
