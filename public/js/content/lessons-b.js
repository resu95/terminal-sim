// Parts 3 and 4: reading, searching, pipes; permissions and processes.

import { shopFolder, ERROR_LINES, VISITORS_UNIQUE, VISITORS_TOP3 } from './fixtures.js';

const inShop = (b, t, sh) => {
  shopFolder(b, t);
  sh.chdir('/home/gast/shop');
};

const squash = (s) => (s || '').trim().split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).join('\n');

export const read = {
  id: 'read',
  title: ['Dateien lesen', 'Reading files'],
  blurb: ['head, tail, wc und less für lange Dateien.', 'head, tail, wc and less for long files.'],
  intro: [
    'Du stehst im Ordner `shop`. Die Datei `shop.log` ist ein **Logbuch**: Der Onlineshop schreibt für jedes Ereignis eine Zeile hinein. Solche Dateien werden schnell sehr lang.',
    'You are in the folder `shop`. The file `shop.log` is a **log**: the online shop writes one line for every event. Files like this get long quickly.',
  ],
  setup: inShop,
  steps: [
    {
      say: ['`cat` gibt immer alles aus. Bei langen Dateien rauscht der Anfang oben aus dem Bild.', '`cat` always prints everything. With long files the beginning scrolls off the top.'],
      task: ['Tippe `cat shop.log`.', 'Type `cat shop.log`.'],
      sol: ['cat shop.log'],
      ok: (c) => c.ran(/^cat\s+shop\.log$/),
    },
    {
      say: ['`head` zeigt nur den Anfang, normalerweise zehn Zeilen.', '`head` shows only the beginning, ten lines by default.'],
      task: ['Tippe `head shop.log`.', 'Type `head shop.log`.'],
      sol: ['head shop.log'],
      ok: (c) => c.ran(/^head\s+shop\.log$/),
    },
    {
      say: ['Mit `-n` bestimmst du die Anzahl Zeilen.', 'With `-n` you choose the number of lines.'],
      task: ['Zeig nur die ersten drei Zeilen.', 'Show only the first three lines.'],
      sol: ['head -n 3 shop.log'],
      ok: (c) => c.ran(/^head\b/) && c.outLines() === 3,
    },
    {
      say: [
        '`tail` zeigt das Ende. Bei Logdateien steht dort das Neueste, darum ist `tail` der Befehl, den man bei einer Störung zuerst tippt.',
        '`tail` shows the end. In logs the newest entries are there, which makes `tail` the first command people type when something breaks.',
      ],
      task: ['Zeig die letzten fünf Zeilen von `shop.log`.', 'Show the last five lines of `shop.log`.'],
      sol: ['tail -n 5 shop.log'],
      ok: (c) => c.ran(/^tail\b/) && c.outLines() === 5 && c.outHas(/backup finished/),
    },
    {
      say: ['`wc` (word count) zählt. Mit `-l` nur die Zeilen.', '`wc` (word count) counts. With `-l` only the lines.'],
      task: ['Wie viele Zeilen hat `shop.log`? Tippe `wc -l shop.log`.', 'How many lines does `shop.log` have? Type `wc -l shop.log`.'],
      sol: ['wc -l shop.log'],
      ok: (c) => c.ran(/^wc\b/) && c.outHas(/\b24\b/),
    },
    {
      say: [
        'Zum Blättern gibt es `less`. Es zeigt die Datei im ganzen Terminal. Leertaste blättert weiter, **q** beendet.',
        'For paging there is `less`. It shows the file across the whole terminal. Space pages down, **q** quits.',
      ],
      task: ['Öffne `less shop.log` und verlasse es mit q.', 'Open `less shop.log` and leave it with q.'],
      sol: ['less shop.log'],
      ok: (c) => c.ran(/^(less|more)\s+shop\.log$/),
    },
  ],
  done: [
    'Anfang, Ende, Umfang: Damit schätzt du jede Datei in Sekunden ein.',
    'Beginning, end, size: enough to judge any file in seconds.',
  ],
};

export const search = {
  id: 'search',
  title: ['Suchen', 'Searching'],
  blurb: ['grep sucht in Dateien, find sucht nach Dateien.', 'grep searches in files, find searches for files.'],
  setup: inShop,
  steps: [
    {
      say: [
        '`grep` zeigt alle Zeilen einer Datei, in denen ein Wort vorkommt. Erst das Wort, dann die Datei.',
        '`grep` shows every line of a file that contains a word. First the word, then the file.',
      ],
      task: ['Such alle Fehler: `grep ERROR shop.log`', 'Find all errors: `grep ERROR shop.log`'],
      sol: ['grep ERROR shop.log'],
      ok: (c) => c.ran(/^grep\b.*ERROR/) && c.outLines() === 5,
    },
    {
      say: [
        '`grep` unterscheidet Gross und Klein. `anna` findet `Anna` nicht. Die Option `-i` (ignore case) schaltet das ab.',
        '`grep` cares about case. `anna` does not find `Anna`. The option `-i` (ignore case) switches that off.',
      ],
      task: ['Tippe `grep -i anna shop.log`', 'Type `grep -i anna shop.log`'],
      sol: ['grep -i anna shop.log'],
      ok: (c) => c.ran(/^grep\b/) && c.outLines() === 3 && c.outHas(/Anna/),
    },
    {
      say: ['`-n` schreibt die Zeilennummer vor jeden Treffer.', '`-n` puts the line number in front of each match.'],
      task: ['Such `WARN` mit Zeilennummern.', 'Search for `WARN` with line numbers.'],
      sol: ['grep -n WARN shop.log'],
      ok: (c) => c.ran(/^grep\b/) && c.outHas(/^3:.*WARN/m),
    },
    {
      say: ['`-c` (count) zählt die Treffer, statt sie zu zeigen.', '`-c` (count) counts the matches instead of showing them.'],
      task: ['Wie viele Zeilen enthalten `ERROR`? Tippe `grep -c ERROR shop.log`', 'How many lines contain `ERROR`? Type `grep -c ERROR shop.log`'],
      sol: ['grep -c ERROR shop.log'],
      ok: (c) => c.ran(/^grep\b/) && c.out.trim() === '5',
    },
    {
      say: ['`-v` dreht die Suche um: alle Zeilen, die das Wort **nicht** enthalten.', '`-v` inverts the search: every line that does **not** contain the word.'],
      task: ['Zeig alles ausser den `INFO`-Zeilen.', 'Show everything except the `INFO` lines.'],
      sol: ['grep -v INFO shop.log'],
      ok: (c) => c.ran(/^grep\b/) && c.outLines() === 9,
    },
    {
      say: [
        '`-r` (rekursiv) durchsucht alle Dateien in einem Ordner und seinen Unterordnern. Der Punkt `.` steht für «hier».',
        '`-r` (recursive) searches all files in a folder and its subfolders. The dot `.` stands for "here".',
      ],
      task: ['In welchen Dateien steht etwas über Rabatt? Tippe `grep -r Rabatt .`', 'Which files mention a discount? Type `grep -r discount .`'],
      sol: { de: ['grep -r Rabatt .'], en: ['grep -r discount .'] },
      ok: (c) => c.ran(/^grep\b/) && c.outHas(/ideas\.txt/) && c.outHas(/prices-2026/),
    },
    {
      say: [
        '`grep` sucht **in** Dateien. `find` sucht **nach** Dateien, zum Beispiel über den Namen. Das Muster steht in Anführungszeichen, damit `find` den Stern bekommt und nicht die Shell ihn vorher ersetzt.',
        '`grep` searches **in** files. `find` searches **for** files, by name for example. The pattern is quoted so that `find` gets the star and the shell does not replace it first.',
      ],
      task: ['Tippe `find . -name "*.txt"`', 'Type `find . -name "*.txt"`'],
      sol: ['find . -name "*.txt"'],
      ok: (c) => c.ran(/^find\b/) && c.outLines() === 5,
    },
    {
      say: ['Mit `-type d` findet `find` nur Ordner, mit `-type f` nur Dateien.', 'With `-type d`, `find` only finds folders, with `-type f` only files.'],
      task: ['Zeig alle Ordner unterhalb von hier.', 'Show all folders below here.'],
      sol: ['find . -type d'],
      ok: (c) => c.ran(/^find\b.*-type\s+d/) && c.outHas(/archive\/2025/),
    },
    {
      task: ['Irgendwo liegt eine Preisliste von 2025. Finde heraus, in welchem Ordner.', 'Somewhere there is a price list from 2025. Find out in which folder.'],
      hint: ['`find` mit `-name` und einem Muster wie `"*2025*"`.', '`find` with `-name` and a pattern like `"*2025*"`.'],
      sol: ['find . -name "*2025*"'],
      ok: (c) => c.ran(/^(find|ls|tree)\b/) && c.outHas(/prices-2025\.txt/),
    },
  ],
  done: [
    'Mit `grep` und `find` findest du die Nadel im Heuhaufen, auch wenn der Heuhaufen tausend Dateien hat.',
    'With `grep` and `find` you find the needle in the haystack, even if the haystack has a thousand files.',
  ],
};

export const pipes = {
  id: 'pipes',
  title: ['Umleiten und verketten', 'Redirects and pipes'],
  blurb: ['Mit > in Dateien schreiben, mit | Befehle verbinden.', 'Write to files with >, connect commands with |.'],
  intro: [
    'Jetzt kommt die Idee, die das Terminal so mächtig macht: Kleine Befehle, die je eine Sache können, lassen sich zu einer Kette verbinden.',
    'Now for the idea that makes the terminal so powerful: small commands that each do one thing can be joined into a chain.',
  ],
  setup: inShop,
  steps: [
    {
      say: [
        '`>` leitet die Ausgabe in eine Datei um. Auf dem Bildschirm erscheint dann nichts. Gibt es die Datei schon, wird sie **überschrieben**.',
        '`>` redirects the output into a file. Nothing appears on screen then. If the file exists it is **overwritten**.',
      ],
      task: ['Tippe `grep ERROR shop.log > errors.txt`', 'Type `grep ERROR shop.log > errors.txt`'],
      sol: ['grep ERROR shop.log > errors.txt'],
      ok: (c) => (c.text('~/shop/errors.txt') || '').trim() === ERROR_LINES.join('\n'),
    },
    {
      task: ['Kontrolliere das Ergebnis mit `cat errors.txt`.', 'Check the result with `cat errors.txt`.'],
      sol: ['cat errors.txt'],
      ok: (c) => c.ran(/^(cat|less|head|tail)\s+errors\.txt$/),
    },
    {
      say: ['`>>` hängt an, statt zu überschreiben.', '`>>` appends instead of overwriting.'],
      task: ['Häng eine Zeile an: `echo "geprüft" >> errors.txt`', 'Append a line: `echo "checked" >> errors.txt`'],
      sol: { de: ['echo "geprüft" >> errors.txt'], en: ['echo "checked" >> errors.txt'] },
      ok: (c) => {
        const text = (c.text('~/shop/errors.txt') || '').trim().split('\n');
        return text.length === ERROR_LINES.length + 1 && text[0] === ERROR_LINES[0];
      },
    },
    {
      say: [
        'Die **Pipe** `|` gibt die Ausgabe eines Befehls direkt als Eingabe an den nächsten weiter, ohne Datei dazwischen. Auf Schweizer Tastaturen: AltGr+7, am Mac Option+7.',
        'The **pipe** `|` hands the output of one command straight to the next as its input, with no file in between.',
      ],
      task: ['Zähl die Fehler, indem du `grep` und `wc` verbindest: `grep ERROR shop.log | wc -l`', 'Count the errors by joining `grep` and `wc`: `grep ERROR shop.log | wc -l`'],
      sol: ['grep ERROR shop.log | wc -l'],
      ok: (c) => c.ran(/\|/) && c.out.trim() === '5',
    },
    {
      say: ['`visitors.txt` enthält pro Besuch einen Namen. `sort` sortiert die Zeilen.', '`visitors.txt` has one name per visit. `sort` sorts the lines.'],
      task: ['Tippe `sort visitors.txt`', 'Type `sort visitors.txt`'],
      sol: ['sort visitors.txt'],
      ok: (c) => c.ran(/^sort\b/) && c.outLines() === 16,
    },
    {
      say: [
        '`uniq` fasst gleiche Zeilen zusammen, aber nur, wenn sie direkt aufeinander folgen. Darum kommt zuerst `sort`.',
        '`uniq` merges equal lines, but only if they follow each other directly. That is why `sort` comes first.',
      ],
      task: ['Tippe `sort visitors.txt | uniq`', 'Type `sort visitors.txt | uniq`'],
      sol: ['sort visitors.txt | uniq'],
      ok: (c) => c.ran(/\|/) && c.out.trim() === VISITORS_UNIQUE.join('\n'),
    },
    {
      say: ['Mit `-c` zählt `uniq`, wie oft jede Zeile vorkam.', 'With `-c`, `uniq` counts how often each line occurred.'],
      task: ['Tippe `sort visitors.txt | uniq -c`', 'Type `sort visitors.txt | uniq -c`'],
      sol: ['sort visitors.txt | uniq -c'],
      ok: (c) => c.ran(/\|/) && c.outHas(/6 anna/) && c.outLines() === 5,
    },
    {
      say: [
        'Eine Kette darf beliebig lang sein. `sort -nr` sortiert nach Zahl (`n`) und umgekehrt (`r`), also die grösste zuerst.',
        'A chain can be as long as you like. `sort -nr` sorts by number (`n`) and in reverse (`r`), largest first.',
      ],
      task: ['Häng `| sort -nr` an den letzten Befehl an. (↑ holt ihn zurück.)', 'Add `| sort -nr` to the last command. (↑ brings it back.)'],
      sol: ['sort visitors.txt | uniq -c | sort -nr'],
      ok: (c) => squash(c.out).split('\n').slice(0, 3).join('\n') === VISITORS_TOP3.join('\n') && c.outLines() === 5,
    },
    {
      say: ['Und `head` schneidet oben ab.', 'And `head` cuts off at the top.'],
      task: ['Zeig nur die drei häufigsten Besucher.', 'Show only the three most frequent visitors.'],
      hint: ['Noch ein Glied an die Kette: `| head -n 3`', 'One more link in the chain: `| head -n 3`'],
      sol: ['sort visitors.txt | uniq -c | sort -nr | head -n 3'],
      ok: (c) => squash(c.out) === VISITORS_TOP3.join('\n'),
    },
    {
      say: ['Am Ende einer Kette kann wieder eine Umleitung stehen.', 'A chain can end in a redirect again.'],
      task: ['Schreib die sortierte Besucherliste ohne Doppelte in die Datei `unique.txt`.', 'Write the sorted visitor list without duplicates into the file `unique.txt`.'],
      hint: ['`sort ... | uniq`, und dahinter `> unique.txt`.', '`sort ... | uniq`, followed by `> unique.txt`.'],
      sol: ['sort visitors.txt | uniq > unique.txt'],
      ok: (c) => (c.text('~/shop/unique.txt') || '').trim() === VISITORS_UNIQUE.join('\n'),
    },
  ],
  done: [
    'Sortieren, zählen, filtern, speichern: vier kleine Befehle, eine Zeile. Genau dafür lieben Leute das Terminal.',
    'Sort, count, filter, save: four small commands, one line. This is exactly why people love the terminal.',
  ],
};

export const missionLog = {
  id: 'm-log',
  kind: 'mission',
  title: ['Spurensuche im Log', 'Reading the traces'],
  blurb: ['Der Shop hatte eine schlechte Nacht. Erstelle den Bericht.', 'The shop had a bad night. Write the report.'],
  intro: [
    'Der Onlineshop hatte letzte Nacht Störungen. Deine Chefin will am Morgen drei Dinge in einem Ordner `report` sehen. Die Daten liegen in `shop.log` und `visitors.txt`, du stehst im Ordner `shop`.',
    'The online shop had trouble last night. In the morning your boss wants to see three things in a folder `report`. The data is in `shop.log` and `visitors.txt`, and you are in the folder `shop`.',
  ],
  setup: inShop,
  goals: [
    {
      text: ['`report/errors.txt` enthält genau die Zeilen mit `ERROR` aus `shop.log`.', '`report/errors.txt` contains exactly the lines with `ERROR` from `shop.log`.'],
      hint: ['Zuerst `mkdir report`. Dann `grep` mit `>` in die Datei umleiten.', 'First `mkdir report`. Then `grep` with `>` redirected into the file.'],
      ok: (c) => (c.text('~/shop/report/errors.txt') || '').trim() === ERROR_LINES.join('\n'),
    },
    {
      text: ['`report/count.txt` enthält nur die Anzahl dieser Zeilen.', '`report/count.txt` contains only the number of those lines.'],
      hint: ['`grep -c`, oder `grep ... | wc -l`, jeweils mit `>` am Ende.', '`grep -c`, or `grep ... | wc -l`, each with `>` at the end.'],
      ok: (c) => (c.text('~/shop/report/count.txt') || '').trim() === String(ERROR_LINES.length),
    },
    {
      text: [
        '`report/top3.txt` enthält die drei häufigsten Besucher mit Anzahl, den häufigsten zuerst.',
        '`report/top3.txt` contains the three most frequent visitors with their count, the most frequent first.',
      ],
      hint: ['Die Kette aus der Lektion: `sort`, `uniq -c`, `sort -nr`, `head -n 3`.', 'The chain from the lesson: `sort`, `uniq -c`, `sort -nr`, `head -n 3`.'],
      ok: (c) => squash(c.text('~/shop/report/top3.txt')) === VISITORS_TOP3.join('\n'),
    },
  ],
  done: [
    'Bericht fertig, bevor der Kaffee kalt ist.',
    'Report done before the coffee gets cold.',
  ],
};

export const perms = {
  id: 'perms',
  title: ['Rechte', 'Permissions'],
  blurb: ['Wer darf lesen, schreiben, ausführen? chmod und sudo.', 'Who may read, write, execute? chmod and sudo.'],
  setup: (b, t, sh) => {
    b.file('~/office/report.txt', t('Quartalsbericht\nUmsatz: stabil\n', 'Quarterly report\nRevenue: stable\n'));
    b.file('~/office/diary.txt', t('Liebes Tagebuch, heute habe ich das Terminal gelernt.\n', 'Dear diary, today I learned the terminal.\n'));
    b.file('~/office/hello.sh', t('#!/bin/bash\necho "Hallo! Ich bin ein Skript."\n', '#!/bin/bash\necho "Hello! I am a script."\n'));
    sh.chdir('/home/gast/office');
  },
  steps: [
    {
      say: [
        '`ls -l` zeigt vorne zehn Zeichen wie `-rw-r--r--`. Das erste sagt, was es ist: `-` Datei, `d` Ordner. Dann folgen drei Dreiergruppen: die Rechte für den **Besitzer**, für die **Gruppe** und für **alle anderen**. `r` heisst lesen, `w` schreiben, `x` ausführen, `-` bedeutet: Recht fehlt.',
        '`ls -l` starts each line with ten characters like `-rw-r--r--`. The first says what it is: `-` file, `d` folder. Then come three groups of three: the permissions for the **owner**, the **group** and **everyone else**. `r` means read, `w` write, `x` execute, `-` means: permission missing.',
      ],
      task: ['Tippe `ls -l`.', 'Type `ls -l`.'],
      sol: ['ls -l'],
      ok: (c) => c.ran(/^ls\b/) && c.flags().includes('l'),
    },
    {
      say: [
        '`-rw-r--r--` heisst also: Du darfst lesen und schreiben, alle anderen nur lesen. Dein Tagebuch soll aber sonst niemand lesen.\n\n`chmod` (change mode) ändert Rechte. Du sagst, für wen (`u` Besitzer, `g` Gruppe, `o` andere), ob dazu `+` oder weg `-`, und welches Recht.',
        'So `-rw-r--r--` means: you may read and write, everyone else may only read. But nobody else should read your diary.\n\n`chmod` (change mode) changes permissions. You say for whom (`u` owner, `g` group, `o` others), whether to add `+` or remove `-`, and which permission.',
      ],
      task: ['Nimm Gruppe und anderen das Leserecht: `chmod go-r diary.txt`', 'Take the read permission from group and others: `chmod go-r diary.txt`'],
      sol: ['chmod go-r diary.txt'],
      ok: (c) => (c.mode('~/office/diary.txt') & 0o044) === 0 && (c.mode('~/office/diary.txt') & 0o600) === 0o600,
    },
    {
      task: ['Kontrolliere mit `ls -l diary.txt`.', 'Check with `ls -l diary.txt`.'],
      sol: ['ls -l diary.txt'],
      ok: (c) => c.ran(/^ls\b/) && c.outHas(/^-rw-------/m),
    },
    {
      say: [
        'Ein Skript ist eine Textdatei mit Befehlen. Du startest es mit `./` und dem Namen. Der Punkt heisst: hier, in diesem Ordner.',
        'A script is a text file with commands. You start it with `./` and its name. The dot means: here, in this folder.',
      ],
      task: ['Versuch es: `./hello.sh`', 'Try it: `./hello.sh`'],
      sol: ['./hello.sh'],
      ok: (c) => c.ran(/^\.\/hello\.sh$/),
    },
    {
      say: [
        '«Permission denied»: Der Datei fehlt das Recht `x`. Ohne `x` führt das System keine Datei aus. Das schützt dich davor, versehentlich irgendetwas zu starten.',
        '"Permission denied": the file lacks the `x` permission. Without `x` the system runs no file. That protects you from starting just anything by accident.',
      ],
      task: ['Gib das Ausführrecht: `chmod +x hello.sh`', 'Grant the execute permission: `chmod +x hello.sh`'],
      sol: ['chmod +x hello.sh'],
      ok: (c) => c.x('~/office/hello.sh'),
    },
    {
      task: ['Starte `./hello.sh` noch einmal.', 'Run `./hello.sh` once more.'],
      sol: ['./hello.sh'],
      ok: (c) => c.ran(/^\.\/hello\.sh$/) && c.status === 0,
    },
    {
      say: [
        'Rechte lassen sich auch als drei Ziffern schreiben. `r` zählt 4, `w` zählt 2, `x` zählt 1, pro Gruppe zusammengezählt. `644` ist `rw-r--r--`, `755` ist `rwxr-xr-x`, `600` ist `rw-------`.',
        'Permissions can also be written as three digits. `r` counts 4, `w` counts 2, `x` counts 1, added up per group. `644` is `rw-r--r--`, `755` is `rwxr-xr-x`, `600` is `rw-------`.',
      ],
      task: ['Setz `report.txt` auf `600`.', 'Set `report.txt` to `600`.'],
      sol: ['chmod 600 report.txt'],
      ok: (c) => c.mode('~/office/report.txt') === 0o600,
    },
    {
      say: [
        'Manche Dateien gehören `root`, dem Administrator des Systems. `/etc/shadow` zum Beispiel enthält die verschlüsselten Passwörter.',
        'Some files belong to `root`, the administrator of the system. `/etc/shadow`, for example, holds the encrypted passwords.',
      ],
      task: ['Versuch sie zu lesen: `cat /etc/shadow`', 'Try to read it: `cat /etc/shadow`'],
      sol: ['cat /etc/shadow'],
      ok: (c) => c.ran(/^cat\s+\/etc\/shadow$/),
    },
    {
      say: [
        '`sudo` (superuser do) führt einen einzelnen Befehl als root aus und fragt dafür nach deinem Passwort. Beim Tippen des Passworts erscheint **nichts**, nicht einmal Sternchen. Das ist normal.\n\nNutze `sudo` nur, wenn du verstehst, was der Befehl dahinter tut.',
        '`sudo` (superuser do) runs a single command as root and asks for your password first. While you type the password **nothing** appears, not even asterisks. That is normal.\n\nOnly use `sudo` when you understand what the command behind it does.',
      ],
      task: ['Tippe `sudo cat /etc/shadow`, gib irgendein Passwort ein und drücke Enter.', 'Type `sudo cat /etc/shadow`, enter any password and press Enter.'],
      sol: ['sudo cat /etc/shadow'],
      ok: (c) => c.ran(/^sudo\s+cat\s+\/etc\/shadow$/) && c.status === 0,
    },
  ],
  done: [
    'Rechte wirken am Anfang kryptisch. Jetzt kannst du sie lesen, ändern und weisst, wofür `sudo` da ist.',
    'Permissions look cryptic at first. Now you can read them, change them, and you know what `sudo` is for.',
  ],
};

export const procs = {
  id: 'procs',
  title: ['Prozesse und Variablen', 'Processes and variables'],
  blurb: ['Was gerade läuft, wie man es stoppt, und was $PATH ist.', 'What is running, how to stop it, and what $PATH is.'],
  steps: [
    {
      say: ['Jedes laufende Programm ist ein **Prozess** und hat eine Nummer, die PID. `ps` zeigt die Prozesse deines Terminals.', 'Every running program is a **process** and has a number, the PID. `ps` shows the processes of your terminal.'],
      task: ['Tippe `ps`.', 'Type `ps`.'],
      sol: ['ps'],
      ok: (c) => c.ran(/^ps$/),
    },
    {
      say: ['`ps aux` zeigt alle Prozesse des ganzen Systems, mit Besitzer und Auslastung.', '`ps aux` shows all processes of the whole system, with owner and load.'],
      task: ['Tippe `ps aux`.', 'Type `ps aux`.'],
      sol: ['ps aux'],
      ok: (c) => c.ran(/^ps\s+-?[a-z]*(aux|ef|e|A)/),
    },
    {
      say: [
        'Ein Befehl belegt das Terminal, bis er fertig ist. `sleep 100` tut 100 Sekunden lang nichts. Mit **Ctrl+C** brichst du ab. Das funktioniert bei fast jedem Programm und ist die wichtigste Tastenkombination im Terminal.',
        'A command occupies the terminal until it is done. `sleep 100` does nothing for 100 seconds. **Ctrl+C** cancels it. That works for almost any program and is the most important key combination in a terminal.',
      ],
      task: ['Starte `sleep 100` und brich mit Ctrl+C ab.', 'Start `sleep 100` and cancel it with Ctrl+C.'],
      hint: ['Auf dem Handy: die Taste «Ctrl+C» unter dem Terminal.', 'On a phone: the "Ctrl+C" key below the terminal.'],
      sol: ['sleep 100'],
      ok: (c) => c.ran(/^sleep\s+\d+$/) && c.status === 130,
    },
    {
      say: [
        'Ein `&` am Ende startet den Befehl im **Hintergrund**. Du bekommst sofort den Prompt zurück, dazu eine Jobnummer in eckigen Klammern und die PID.',
        'An `&` at the end starts the command in the **background**. You get the prompt back at once, plus a job number in square brackets and the PID.',
      ],
      task: ['Tippe `sleep 300 &`', 'Type `sleep 300 &`'],
      sol: ['sleep 300 &'],
      ok: (c) => c.proc(/^sleep 300/),
    },
    {
      task: ['`jobs` zeigt, was im Hintergrund läuft. Tippe es.', '`jobs` shows what is running in the background. Type it.'],
      sol: ['jobs'],
      ok: (c) => c.ran(/^jobs$/),
    },
    {
      say: ['`kill` beendet einen Prozess über seine PID.', '`kill` ends a process by its PID.'],
      task: ['Beende `sleep 300` mit `kill` und seiner PID. Die PID findest du mit `ps`.', 'End `sleep 300` with `kill` and its PID. You find the PID with `ps`.'],
      hint: ['`ps` zeigt eine Zeile mit `sleep`. Die Zahl ganz links ist die PID.', '`ps` shows a line with `sleep`. The number on the far left is the PID.'],
      sol: ['kill %1'],
      ok: (c) => !c.proc(/^sleep 300/) && c.ran(/^(kill|killall)\b/),
    },
    {
      say: [
        'Die Shell merkt sich Werte in **Variablen**. Ein `$` vor dem Namen setzt den Wert ein. Einige sind von Anfang an da.',
        'The shell remembers values in **variables**. A `$` before the name puts the value in. Some are there from the start.',
      ],
      task: ['Tippe `echo $HOME`', 'Type `echo $HOME`'],
      sol: ['echo $HOME'],
      ok: (c) => c.ran(/^echo\s.*\$\{?HOME/),
    },
    {
      say: [
        'Eine eigene Variable legst du so an: Name, Gleichheitszeichen, Wert. Um das `=` dürfen **keine Leerzeichen** stehen.',
        'You create your own variable like this: name, equals sign, value. There must be **no spaces** around the `=`.',
      ],
      task: ['Tippe `CITY=Bern`', 'Type `CITY=Bern`'],
      sol: ['CITY=Bern'],
      ok: (c) => c.v('CITY') !== '',
    },
    {
      task: ['Benutze sie: `echo "Ich wohne in $CITY"`', 'Use it: `echo "I live in $CITY"`'],
      sol: { de: ['echo "Ich wohne in $CITY"'], en: ['echo "I live in $CITY"'] },
      ok: (c) => c.ran(/^echo\s.*\$\{?CITY/) && c.out.trim() !== '',
    },
    {
      say: [
        '`$PATH` ist eine Liste von Ordnern, getrennt durch Doppelpunkte. Tippst du einen Befehl, sucht die Shell der Reihe nach in diesen Ordnern nach einem Programm mit diesem Namen.',
        '`$PATH` is a list of folders, separated by colons. When you type a command, the shell looks through these folders in order for a program of that name.',
      ],
      task: ['Tippe `echo $PATH`', 'Type `echo $PATH`'],
      sol: ['echo $PATH'],
      ok: (c) => c.ran(/^echo\s.*\$\{?PATH/),
    },
    {
      say: ['`which` zeigt, in welchem dieser Ordner ein Programm gefunden wird.', '`which` shows in which of those folders a program is found.'],
      task: ['Tippe `which ls`', 'Type `which ls`'],
      sol: ['which ls'],
      ok: (c) => c.ran(/^which\s+\w/) && c.outHas(/^\//),
    },
  ],
  done: [
    'Befehle sind also auch nur Dateien, und laufende Befehle sind Prozesse. Damit bist du bereit für einen Notfall.',
    'So commands are just files, and running commands are processes. That makes you ready for an emergency.',
  ],
};

export const missionServer = {
  id: 'm-server',
  kind: 'mission',
  title: ['Der Server lahmt', 'The server is crawling'],
  blurb: ['Ein Prozess frisst die ganze Rechenleistung. Finde ihn.', 'One process is eating all the CPU. Find it.'],
  intro: [
    'Der kleine Server des Vereins reagiert kaum noch. Irgendein Prozess braucht fast die ganze Rechenleistung. Beende ihn, ohne den Chat-Server zu erwischen. Danach soll das Aufräumskript `tools/cleanup.sh` wieder laufen.',
    'The club\'s little server barely responds. Some process is using nearly all the CPU. End it without hitting the chat server. After that the cleanup script `tools/cleanup.sh` should run again.',
  ],
  setup: (b, t, sh) => {
    sh.spawn('node chat-server.js', { cpu: 1.2, mem: 2.4, tty: '?', start: '08:03', time: '0:41' });
    sh.spawn('python3 thumbnail-loop.py', { cpu: 97.3, mem: 11.8, tty: '?', start: '03:12', time: '412:07', ignoreTerm: true });
    sh.spawn('nginx: worker process', { cpu: 0.4, mem: 0.9, tty: '?', start: '08:03', time: '0:12' });
    b.file('~/tools/cleanup.sh', t(
      '#!/bin/bash\n# Löscht Zwischenspeicher und merkt sich, dass aufgeräumt wurde.\nrm -f /home/gast/tmp/*.cache\ndate > /home/gast/tmp/cleanup.done\necho "Aufgeräumt."\n',
      '#!/bin/bash\n# Deletes cache files and notes that cleaning happened.\nrm -f /home/gast/tmp/*.cache\ndate > /home/gast/tmp/cleanup.done\necho "Cleaned up."\n',
    ));
    for (const n of ['a', 'b', 'c']) b.file(`~/tmp/${n}.cache`, '0101\n');
    b.file('~/tmp/keep.txt', t('Bitte behalten.\n', 'Please keep.\n'));
  },
  goals: [
    {
      text: ['Der Prozess mit der hohen Auslastung läuft nicht mehr.', 'The process with the high load is no longer running.'],
      hint: [
        '`ps aux` oder `top` zeigen die Spalte %CPU. Dann `kill` und die PID. Manche Prozesse ignorieren ein normales `kill`. Für die gibt es `kill -9`.',
        '`ps aux` or `top` show the %CPU column. Then `kill` and the PID. Some processes ignore a plain `kill`. For those there is `kill -9`.',
      ],
      ok: (c) => !c.proc(/thumbnail-loop/),
    },
    {
      text: ['Der Chat-Server läuft noch.', 'The chat server is still running.'],
      ok: (c) => c.proc(/chat-server/),
    },
    {
      text: ['`tools/cleanup.sh` ist ausführbar.', '`tools/cleanup.sh` is executable.'],
      hint: ['`chmod +x` und der Pfad zum Skript.', '`chmod +x` and the path to the script.'],
      ok: (c) => c.x('~/tools/cleanup.sh'),
    },
    {
      text: ['Das Skript ist gelaufen: In `tmp` liegt keine `.cache`-Datei mehr.', 'The script has run: no `.cache` file is left in `tmp`.'],
      hint: ['Ein Skript startest du über seinen Pfad, zum Beispiel `./tools/cleanup.sh`.', 'You start a script by its path, for example `./tools/cleanup.sh`.'],
      ok: (c) => c.file('~/tmp/cleanup.done') && !c.find('~/tmp', /\.cache$/).length && c.file('~/tmp/keep.txt'),
    },
  ],
  done: [
    'Der Server atmet wieder. `kill -9` ist der Notausgang: Der Prozess kann nicht mehr aufräumen, also zuerst immer das normale `kill` versuchen.',
    'The server can breathe again. `kill -9` is the emergency exit: the process gets no chance to clean up, so always try a plain `kill` first.',
  ],
};
