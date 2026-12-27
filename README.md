# Terminal lernen

Ein Terminal-Simulator zum Lernen der Kommandozeile, öffentlich unter
[terminal.getclav.ch](https://terminal.getclav.ch) (Deutsch) und
[terminal.getclav.ch/en/](https://terminal.getclav.ch/en/) (Englisch).

Alles läuft im Browser: eine simulierte Shell mit eigenem Dateisystem, 20 Einheiten
(14 Lektionen, 6 Missionen) und eine freie Sandbox. Kein Konto, kein Server, kein Tracking.
Der Fortschritt liegt in `localStorage` des Browsers.

## Was drin ist

| Teil | Inhalt |
| --- | --- |
| 1 Grundlagen | Prompt, `pwd`, `ls`, `cd`, Optionen, `cat`, `man` |
| 2 Dateien und Ordner | `mkdir`, `touch`, `cp`, `mv`, `rm`, Platzhalter |
| 3 Lesen, suchen, verketten | `head`, `tail`, `wc`, `less`, `grep`, `find`, `>`, `>>`, Pipes |
| 4 Rechte und Prozesse | `chmod`, `sudo`, `ps`, `kill`, Variablen, `$PATH` |
| 5 Editor und Skripte | `nano`, Shebang, `if`, `for`, Argumente |
| 6 Git | `init`, `add`, `commit`, `log`, `diff`, Branches, Merge, Konflikte |

Jeder Teil endet mit einer Mission: ein Ziel, kein vorgegebener Weg. Die Ziele werden am
Zustand des Dateisystems geprüft, nicht am getippten Befehl.

In einer Lektion führen «Zurück» und «Weiter» durch die Aufgaben. «Zurück» stellt die
Übungswelt auf den Beginn der vorherigen Aufgabe, damit sie sich nochmals lösen lässt.
«Weiter» überspringt eine Aufgabe und führt deren Musterlösung aus, damit die folgenden
Aufgaben auf dem richtigen Stand aufbauen. Am Anfang und Ende einer Einheit führen die
beiden Knöpfe zur Nachbareinheit.

Das Terminal hat fünf Designs (Clav, Papier, Phosphor, Bernstein, Ozean), wählbar über
die Farbpunkte in seiner Titelleiste. Die Wahl bleibt im Browser gespeichert.

## Aufbau

```
public/                 wird unverändert ausgeliefert
  index.html            deutsche Seite
  en/index.html         englische Seite
  assets/               Stylesheet, Schriften, Logo
  js/
    main.js             Seiten: Übersicht, Lektion, Mission, Sandbox
    terminal.js         Terminal-Oberfläche, nano, Pager, Tab-Ergänzung
    i18n.js             Texte der Oberfläche (de/en)
    shell/              die simulierte Shell
      parser.js         Tokenizer und Parser (Pipes, Umleitungen, if/for/while)
      shell.js          Ausführung, Variablen, Globbing, Prozesse, Jobs
      vfs.js            Dateisystem mit Rechten und Besitzern
      world.js          Startzustand (Clav Linux, Benutzer gast)
      man.js            Handbuchseiten (de/en)
      commands/         ls, grep, chmod, ps, nano, git und rund 100 weitere
    content/            Lektionen und Missionen, Prüfhelfer, Abspielen der Musterlösungen
test/                   node --test, ohne Abhängigkeiten
docs/adr/               Architekturentscheide
wrangler.jsonc          Cloudflare Workers, statische Assets
```

Kein Build-Schritt, keine Abhängigkeiten. Die Module in `public/js/shell` und
`public/js/content` laufen unverändert im Browser und in Node.

## Entwickeln

```bash
npm run dev
```

Öffnet die Seite unter <http://localhost:8787>.

```bash
npm test
```

Die Tests prüfen die Shell, Git und spielen jede Lektion und jede Mission in beiden
Sprachen mit der Musterlösung durch, auch das Zurückgehen und Überspringen jedes Schritts. Wer eine Einheit ändert, sieht so sofort, ob sie
noch lösbar ist.

### Eine Einheit ergänzen

Einheiten stehen in `public/js/content/lessons-*.js` und werden in `content/index.js`
einem Teil zugeordnet. Texte stehen immer als Paar `[deutsch, englisch]`.

- Lektion: `steps` mit `task`, `sol` (Musterlösung) und `ok(c)` (Prüfung).
- Mission: `goals` mit `text`, `hint` und `ok(c)`. Die Musterlösung steht in
  `test/course.test.mjs` unter `MISSIONS`.
- Öffnet eine Musterlösung `nano`, steht der getippte Text in `content/replay.js`
  unter `EDITS`. Die Seite braucht ihn für «Weiter» und «Zurück», der Test ebenso.
- Ein neues Terminal-Design: Name in `THEMES` (`terminal.js`), Farben in `style.css`
  unter `.term[data-theme="…"]`, Anzeigename in `i18n.js`.

`c` ist der Prüfhelfer aus `content/checks.js` (`c.ran('ls')`, `c.file('a.txt')`,
`c.cwd`, `c.repo()` usw.).

## Deploy

```bash
npm run deploy
```

Lädt `public/` als Worker `terminal-sim` zu Cloudflare und bindet die Domain
`terminal.getclav.ch`. Die Header (CSP, Caching) stehen in `public/_headers`.

## Grenzen der Simulation

Das ist eine Lernumgebung, keine echte Shell. Es gibt kein Netzwerk (`curl`, `ssh`,
`git push` erklären das statt zu arbeiten), `vim` ist nicht installiert, und von `sed`,
`find` oder `git` sind die Teile da, die Einsteiger brauchen. Fehlermeldungen folgen
GNU/Linux und bleiben englisch, damit sie später im echten Terminal wiedererkannt werden.

## Design

Farben, Schriften und Bausteine stammen aus dem Clav Design System von
[getclav.ch](https://getclav.ch).
Die Schriften Outfit, Inter und JetBrains Mono stehen unter der SIL Open Font License
und liegen im Repo, damit die Seite keine fremden Server anfragt.
