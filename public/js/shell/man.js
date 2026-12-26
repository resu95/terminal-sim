// Manual pages in German and English. Short on purpose: what a beginner needs.
//   s: summary [de, en]   u: usage   o: options [flag, de, en]   x: examples [command, de, en]

const MAN = {
  pwd: { s: ['zeigt, in welchem Ordner du gerade bist', 'shows which folder you are in'], u: 'pwd' },
  ls: {
    s: ['listet den Inhalt eines Ordners auf', 'lists what is in a folder'],
    u: 'ls [OPTIONEN] [PFAD...]',
    o: [
      ['-l', 'lange Form: Rechte, Besitzer, Grösse, Datum', 'long form: permissions, owner, size, date'],
      ['-a', 'auch versteckte Einträge (Name beginnt mit Punkt)', 'also hidden entries (name starts with a dot)'],
      ['-h', 'Grössen lesbar anzeigen (K, M, G), zusammen mit -l', 'readable sizes (K, M, G), together with -l'],
      ['-t', 'nach Änderungsdatum sortieren, Neues zuerst', 'sort by change date, newest first'],
      ['-R', 'auch alle Unterordner auflisten', 'list all subfolders too'],
    ],
    x: [['ls -la', 'alles im aktuellen Ordner, lange Form', 'everything in this folder, long form'], ['ls Documents', 'Inhalt von Documents, ohne hineinzuwechseln', 'content of Documents without going there']],
  },
  cd: {
    s: ['wechselt in einen anderen Ordner', 'changes to another folder'],
    u: 'cd [ORDNER]',
    x: [['cd Documents', 'in den Unterordner Documents', 'into the subfolder Documents'], ['cd ..', 'einen Ordner nach oben', 'one folder up'], ['cd', 'zurück in deinen Home-Ordner', 'back to your home folder'], ['cd -', 'zurück in den vorherigen Ordner', 'back to the previous folder']],
  },
  tree: { s: ['zeigt Ordner und Dateien als Baum', 'shows folders and files as a tree'], u: 'tree [-a] [-L TIEFE] [ORDNER]' },
  mkdir: {
    s: ['legt einen neuen Ordner an', 'creates a new folder'],
    u: 'mkdir [-p] ORDNER...',
    o: [['-p', 'fehlende Zwischenordner gleich mit anlegen', 'create missing folders on the way too']],
    x: [['mkdir -p projekte/web/bilder', 'drei Ordner auf einmal', 'three folders at once']],
  },
  rmdir: { s: ['löscht einen leeren Ordner', 'removes an empty folder'], u: 'rmdir ORDNER...' },
  touch: { s: ['legt eine leere Datei an oder setzt das Änderungsdatum neu', 'creates an empty file or refreshes the change date'], u: 'touch DATEI...' },
  cp: {
    s: ['kopiert Dateien und Ordner', 'copies files and folders'],
    u: 'cp [-r] QUELLE... ZIEL',
    o: [['-r', 'Ordner mitsamt Inhalt kopieren', 'copy folders with everything inside']],
    x: [['cp notiz.txt kopie.txt', 'Datei kopieren', 'copy a file'], ['cp -r fotos sicherung', 'ganzen Ordner kopieren', 'copy a whole folder']],
  },
  mv: {
    s: ['verschiebt Dateien oder benennt sie um', 'moves files or renames them'],
    u: 'mv QUELLE... ZIEL',
    x: [['mv alt.txt neu.txt', 'umbenennen', 'rename'], ['mv bild.jpg Pictures/', 'in einen Ordner verschieben', 'move into a folder']],
  },
  rm: {
    s: ['löscht Dateien und Ordner, ohne Papierkorb', 'deletes files and folders, with no trash to recover from'],
    u: 'rm [-r] [-f] DATEI...',
    o: [['-r', 'Ordner mitsamt Inhalt löschen', 'delete folders with everything inside'], ['-f', 'nicht nachfragen, fehlende Dateien ignorieren', 'never ask, ignore missing files']],
    x: [['rm entwurf.txt', 'eine Datei löschen', 'delete one file'], ['rm -r alt', 'den Ordner alt samt Inhalt löschen', 'delete the folder alt and its content']],
  },
  cat: { s: ['gibt den Inhalt von Dateien aus', 'prints the content of files'], u: 'cat [-n] DATEI...', o: [['-n', 'Zeilen nummerieren', 'number the lines']] },
  less: { s: ['zeigt eine Datei seitenweise an (q beendet)', 'shows a file page by page (q quits)'], u: 'less DATEI' },
  head: { s: ['zeigt den Anfang einer Datei', 'shows the beginning of a file'], u: 'head [-n ZAHL] [DATEI...]', o: [['-n ZAHL', 'so viele Zeilen statt 10', 'this many lines instead of 10']] },
  tail: { s: ['zeigt das Ende einer Datei', 'shows the end of a file'], u: 'tail [-n ZAHL] [DATEI...]', o: [['-n ZAHL', 'so viele Zeilen statt 10', 'this many lines instead of 10']] },
  wc: {
    s: ['zählt Zeilen, Wörter und Bytes', 'counts lines, words and bytes'],
    u: 'wc [-l] [-w] [-c] [DATEI...]',
    o: [['-l', 'nur Zeilen', 'lines only'], ['-w', 'nur Wörter', 'words only'], ['-c', 'nur Bytes', 'bytes only']],
  },
  echo: { s: ['gibt Text aus', 'prints text'], u: 'echo [-n] [TEXT...]', o: [['-n', 'keinen Zeilenumbruch anhängen', 'no line break at the end']], x: [['echo "Hallo" > gruss.txt', 'Text in eine Datei schreiben', 'write text into a file']] },
  grep: {
    s: ['sucht Zeilen, die zu einem Muster passen', 'finds lines that match a pattern'],
    u: 'grep [OPTIONEN] MUSTER [DATEI...]',
    o: [
      ['-i', 'Gross- und Kleinschreibung ignorieren', 'ignore upper and lower case'],
      ['-n', 'Zeilennummern zeigen', 'show line numbers'],
      ['-v', 'Zeilen zeigen, die NICHT passen', 'show lines that do NOT match'],
      ['-c', 'nur zählen', 'only count'],
      ['-r', 'alle Dateien in einem Ordner durchsuchen', 'search all files in a folder'],
      ['-l', 'nur die Dateinamen mit Treffern', 'only names of files with matches'],
    ],
    x: [['grep -i fehler log.txt', 'Zeilen mit «fehler», egal wie geschrieben', 'lines with "fehler" in any case'], ['grep -rn TODO .', 'alle TODO im aktuellen Ordner, mit Zeilennummer', 'every TODO below this folder, with line number']],
  },
  find: {
    s: ['sucht Dateien und Ordner nach Namen oder Art', 'finds files and folders by name or kind'],
    u: 'find [ORDNER] [-name MUSTER] [-type f|d]',
    o: [['-name MUSTER', 'Name passt zum Muster, z. B. "*.txt"', 'name matches the pattern, e.g. "*.txt"'], ['-iname MUSTER', 'wie -name, Gross/Klein egal', 'like -name, ignoring case'], ['-type f', 'nur Dateien', 'files only'], ['-type d', 'nur Ordner', 'folders only']],
    x: [['find . -name "*.txt"', 'alle .txt-Dateien ab hier', 'all .txt files from here down']],
  },
  sort: { s: ['sortiert Zeilen', 'sorts lines'], u: 'sort [-r] [-n] [-u] [DATEI...]', o: [['-r', 'umgekehrt', 'reversed'], ['-n', 'nach Zahlenwert', 'by number'], ['-u', 'doppelte Zeilen nur einmal', 'each line only once']] },
  uniq: { s: ['fasst gleiche Zeilen zusammen, die direkt aufeinander folgen', 'merges equal lines that follow each other'], u: 'uniq [-c] [DATEI]', o: [['-c', 'davor zählen, wie oft die Zeile vorkam', 'put the count in front']], x: [['sort namen.txt | uniq -c', 'zählen, wie oft jeder Name vorkommt', 'count how often each name occurs']] },
  cut: { s: ['schneidet Spalten aus jeder Zeile', 'cuts columns out of each line'], u: 'cut -d TRENNER -f FELDER [DATEI...]', x: [['cut -d, -f1 liste.csv', 'erste Spalte einer CSV-Datei', 'first column of a CSV file']] },
  tr: { s: ['ersetzt oder löscht einzelne Zeichen', 'replaces or deletes single characters'], u: 'tr [-d] ZEICHEN1 [ZEICHEN2]', x: [['echo hallo | tr a-z A-Z', 'in Grossbuchstaben', 'to upper case']] },
  sed: { s: ['ersetzt Text in jeder Zeile', 'replaces text in each line'], u: "sed 's/ALT/NEU/[g]' [DATEI...]" },
  tee: { s: ['schreibt die Eingabe in eine Datei und reicht sie weiter', 'writes its input to a file and passes it on'], u: 'tee [-a] DATEI' },
  diff: { s: ['zeigt die Unterschiede zwischen zwei Dateien', 'shows the differences between two files'], u: 'diff DATEI1 DATEI2' },
  chmod: {
    s: ['ändert die Rechte einer Datei', 'changes the permissions of a file'],
    u: 'chmod MODUS DATEI...',
    o: [['u g o a', 'wer: Besitzer, Gruppe, andere, alle', 'who: owner, group, others, all'], ['+ - =', 'Recht geben, nehmen, genau setzen', 'give, take, set exactly'], ['r w x', 'lesen, schreiben, ausführen', 'read, write, execute']],
    x: [['chmod +x skript.sh', 'ausführbar machen', 'make executable'], ['chmod 600 geheim.txt', 'nur du darfst lesen und schreiben', 'only you may read and write']],
  },
  chown: { s: ['ändert den Besitzer einer Datei (nur root)', 'changes the owner of a file (root only)'], u: 'chown BESITZER DATEI...' },
  sudo: { s: ['führt einen Befehl als Administrator (root) aus', 'runs one command as administrator (root)'], u: 'sudo BEFEHL', x: [['sudo cat /etc/shadow', 'eine geschützte Datei lesen', 'read a protected file']] },
  ps: { s: ['zeigt laufende Prozesse', 'shows running processes'], u: 'ps [aux]', o: [['aux', 'alle Prozesse aller Benutzer, ausführlich', 'all processes of all users, in detail']] },
  top: { s: ['zeigt, welche Prozesse am meisten Rechenzeit brauchen', 'shows which processes use the most CPU'], u: 'top' },
  kill: { s: ['beendet einen Prozess über seine Nummer (PID)', 'ends a process by its number (PID)'], u: 'kill [-9] PID...', o: [['-9', 'sofort beenden, ohne dass der Prozess aufräumen kann', 'end at once, the process cannot clean up']] },
  jobs: { s: ['zeigt, was du im Hintergrund gestartet hast', 'shows what you started in the background'], u: 'jobs' },
  sleep: { s: ['wartet eine Anzahl Sekunden', 'waits a number of seconds'], u: 'sleep SEKUNDEN' },
  whoami: { s: ['zeigt deinen Benutzernamen', 'shows your user name'], u: 'whoami' },
  date: { s: ['zeigt Datum und Uhrzeit', 'shows date and time'], u: 'date [+FORMAT]', x: [['date +%F', 'nur das Datum, z. B. 2026-12-26', 'date only, e.g. 2026-12-26']] },
  cal: { s: ['zeigt den Kalender des Monats', 'shows this month as a calendar'], u: 'cal' },
  env: { s: ['zeigt die Umgebungsvariablen', 'shows the environment variables'], u: 'env' },
  export: { s: ['macht eine Variable für gestartete Programme sichtbar', 'makes a variable visible to programs you start'], u: 'export NAME=WERT' },
  which: { s: ['zeigt, welche Datei hinter einem Befehl steckt', 'shows which file is behind a command'], u: 'which BEFEHL' },
  history: { s: ['zeigt deine bisherigen Befehle', 'shows the commands you typed so far'], u: 'history' },
  clear: { s: ['räumt den Bildschirm leer', 'clears the screen'], u: 'clear' },
  man: { s: ['zeigt das Handbuch zu einem Befehl (q beendet)', 'shows the manual of a command (q quits)'], u: 'man BEFEHL' },
  nano: { s: ['einfacher Texteditor im Terminal', 'simple text editor in the terminal'], u: 'nano [DATEI]', o: [['Ctrl+O', 'speichern, dann Enter', 'save, then Enter'], ['Ctrl+X', 'beenden', 'exit'], ['Ctrl+K', 'aktuelle Zeile ausschneiden', 'cut the current line']] },
  bash: { s: ['führt ein Shell-Skript aus', 'runs a shell script'], u: 'bash SKRIPT [ARGUMENTE...]' },
  test: { s: ['prüft eine Bedingung, meist als [ ... ] geschrieben', 'checks a condition, usually written as [ ... ]'], u: '[ AUSDRUCK ]', o: [['-f DATEI', 'Datei existiert', 'file exists'], ['-d ORDNER', 'Ordner existiert', 'folder exists'], ['A = B', 'Texte sind gleich', 'texts are equal'], ['A -gt B', 'Zahl A ist grösser als B', 'number A is greater than B']] },
  git: {
    s: ['verwaltet Versionen deiner Dateien', 'keeps versions of your files'],
    u: 'git BEFEHL [ARGUMENTE]',
    o: [
      ['init', 'aus dem Ordner ein Repository machen', 'turn the folder into a repository'],
      ['status', 'zeigen, was sich geändert hat', 'show what has changed'],
      ['add DATEI', 'Änderung für den nächsten Commit vormerken', 'stage a change for the next commit'],
      ['commit -m "TEXT"', 'vorgemerkte Änderungen als Version sichern', 'save staged changes as a version'],
      ['log', 'bisherige Commits zeigen', 'show the commits so far'],
      ['diff', 'Änderungen Zeile für Zeile zeigen', 'show changes line by line'],
      ['branch', 'Zweige zeigen oder anlegen', 'list or create branches'],
      ['switch ZWEIG', 'auf einen anderen Zweig wechseln', 'switch to another branch'],
      ['merge ZWEIG', 'einen Zweig in den aktuellen einbauen', 'bring a branch into the current one'],
    ],
  },
};

const LABELS = {
  de: { name: 'NAME', usage: 'AUFRUF', options: 'OPTIONEN', examples: 'BEISPIELE' },
  en: { name: 'NAME', usage: 'SYNOPSIS', options: 'OPTIONS', examples: 'EXAMPLES' },
};

function usageLine(entry, lang) {
  if (lang === 'de') return entry.u;
  const words = {
    OPTIONEN: 'OPTIONS', PFAD: 'PATH', ORDNER: 'FOLDER', DATEI1: 'FILE1', DATEI2: 'FILE2', DATEI: 'FILE', QUELLE: 'SOURCE', ZIEL: 'TARGET',
    ZAHL: 'NUMBER', MUSTER: 'PATTERN', TRENNER: 'DELIMITER', FELDER: 'FIELDS', ZEICHEN1: 'SET1', ZEICHEN2: 'SET2', ALT: 'OLD', NEU: 'NEW',
    MODUS: 'MODE', BESITZER: 'OWNER', BEFEHL: 'COMMAND', SEKUNDEN: 'SECONDS', WERT: 'VALUE', SKRIPT: 'SCRIPT', ARGUMENTE: 'ARGUMENTS',
    AUSDRUCK: 'EXPRESSION', TIEFE: 'DEPTH', TEXT: 'TEXT', ZWEIG: 'BRANCH',
  };
  return entry.u.replace(/[A-Z][A-Z0-9]+/g, (w) => words[w] || w);
}

function body(name, lang, indent) {
  const entry = MAN[name];
  const i = lang === 'de' ? 1 : 2;
  const L = LABELS[lang];
  const pad = ' '.repeat(indent);
  let out = `${L.name}\n${pad}${name} – ${entry.s[i - 1]}\n\n${L.usage}\n${pad}${usageLine(entry, lang)}\n`;
  if (entry.o) {
    const width = Math.max(...entry.o.map((o) => o[0].length));
    out += `\n${L.options}\n` + entry.o.map((o) => `${pad}${(lang === 'de' ? o[0] : usageLine({ u: o[0] }, lang)).padEnd(width + 2)}${o[i]}\n`).join('');
  }
  if (entry.x) {
    out += `\n${L.examples}\n` + entry.x.map((x) => `${pad}${x[0]}\n${pad}    ${x[i]}\n`).join('');
  }
  return out;
}

const ALIASES = { more: 'less', '[': 'test', sh: 'bash', zsh: 'bash', source: 'bash', printenv: 'env' };

export function manPage(name, lang) {
  const key = MAN[name] ? name : ALIASES[name];
  if (!key) return null;
  return body(key, lang, 4);
}

export function helpText(name, lang) {
  const key = MAN[name] ? name : ALIASES[name];
  if (!key) return null;
  return body(key, lang, 2);
}

const GROUPS = [
  [['Wo bin ich, was ist hier', 'Where am I, what is here'], ['pwd', 'ls', 'cd', 'tree']],
  [['Dateien und Ordner', 'Files and folders'], ['mkdir', 'touch', 'cp', 'mv', 'rm', 'rmdir']],
  [['Lesen und schreiben', 'Reading and writing'], ['cat', 'less', 'head', 'tail', 'echo', 'nano']],
  [['Suchen und auswerten', 'Searching and counting'], ['grep', 'find', 'wc', 'sort', 'uniq', 'cut', 'diff']],
  [['Rechte und Prozesse', 'Permissions and processes'], ['chmod', 'sudo', 'ps', 'top', 'kill', 'jobs', 'sleep']],
  [['Umgebung', 'Environment'], ['whoami', 'date', 'env', 'export', 'which', 'history', 'clear']],
  [['Skripte und Versionen', 'Scripts and versions'], ['bash', 'test', 'git']],
  [['Hilfe', 'Help'], ['man']],
];

export function helpOverview(lang) {
  const i = lang === 'de' ? 0 : 1;
  let out = (lang === 'de'
    ? 'Befehle in dieser Simulation. Mehr zu einem Befehl: man BEFEHL oder BEFEHL --help\n'
    : 'Commands in this simulation. More about one: man COMMAND or COMMAND --help\n');
  for (const [title, names] of GROUPS) {
    out += `\n${title[i]}\n`;
    for (const n of names) out += `  ${n.padEnd(9)}${MAN[n].s[i]}\n`;
  }
  out += lang === 'de'
    ? '\nTasten: Tab ergänzt Namen, ↑ holt frühere Befehle, Ctrl+C bricht ab, Ctrl+L räumt auf.\n'
    : '\nKeys: Tab completes names, ↑ brings back earlier commands, Ctrl+C cancels, Ctrl+L clears.\n';
  return out;
}

export const MAN_NAMES = Object.keys(MAN);
