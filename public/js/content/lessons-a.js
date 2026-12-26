// Parts 1 and 2: first steps, moving around, files.
// Texts are [German, English]. `code`, **bold** and ``` blocks are rendered by the page.
// A step is done when ok(c) is true after a command; see checks.js for `c`.

export const start = {
  id: 'start',
  title: ['Erste Schritte', 'First steps'],
  blurb: ['Prompt, Befehl, Argument: wie ein Terminal tickt.', 'Prompt, command, argument: how a terminal works.'],
  intro: [
    'Ein Terminal ist ein Fenster, in dem du dem Computer Befehle als Text gibst. Du tippst eine Zeile, drückst Enter, der Computer antwortet.\n\nHier übst du in einer Simulation. Es wird nichts installiert und auf deinem Gerät nichts verändert.',
    'A terminal is a window where you give the computer commands as text. You type a line, press Enter, the computer answers.\n\nHere you practise in a simulation. Nothing gets installed and nothing on your device changes.',
  ],
  steps: [
    {
      say: [
        'Die Zeile `gast@clav:~$` im Terminal heisst **Prompt**. Sie bedeutet: Ich warte auf deinen Befehl. `gast` ist dein Benutzername, `clav` der Name des Computers, `~` der Ordner, in dem du gerade bist. Nach dem `$` tippst du.',
        'The line `gast@clav:~$` in the terminal is called the **prompt**. It means: I am waiting for your command. `gast` is your user name, `clav` the name of the computer, `~` the folder you are in. You type after the `$`.',
      ],
      task: ['Tippe `whoami` und drücke Enter.', 'Type `whoami` and press Enter.'],
      hint: ['Klicke ins Terminal, tippe die sechs Buchstaben (who am I = wer bin ich) und drücke Enter.', 'Click into the terminal, type the six letters (who am I) and press Enter.'],
      sol: ['whoami'],
      ok: (c) => c.ran(/^whoami$/),
    },
    {
      say: [
        'Der Computer hat mit deinem Benutzernamen geantwortet und zeigt wieder den Prompt. So läuft es immer: Befehl, Antwort, Prompt.',
        'The computer answered with your user name and shows the prompt again. That is always the rhythm: command, answer, prompt.',
      ],
      task: ['Frag nach Datum und Uhrzeit: `date`', 'Ask for date and time: `date`'],
      sol: ['date'],
      ok: (c) => c.ran(/^date$/),
    },
    {
      say: [
        'Viele Befehle brauchen eine Angabe, womit sie arbeiten sollen. Diese **Argumente** stehen hinter dem Befehl, durch Leerzeichen getrennt. `echo` gibt einfach aus, was du ihm mitgibst.',
        'Many commands need to be told what to work on. These **arguments** follow the command, separated by spaces. `echo` simply prints whatever you give it.',
      ],
      task: ['Lass das Terminal etwas sagen: `echo Hallo Welt`', 'Make the terminal say something: `echo Hello world`'],
      sol: { de: ['echo Hallo Welt'], en: ['echo Hello world'] },
      ok: (c) => c.ran(/^echo\s+\S/),
    },
    {
      say: [
        'Du stehst im Terminal immer in genau einem Ordner. `pwd` (print working directory) zeigt, in welchem.',
        'In a terminal you are always in exactly one folder. `pwd` (print working directory) shows which one.',
      ],
      task: ['Tippe `pwd`.', 'Type `pwd`.'],
      sol: ['pwd'],
      ok: (c) => c.ran(/^pwd$/),
    },
    {
      say: [
        '`/home/gast` ist dein **Home-Ordner**, dein persönlicher Bereich. Das Zeichen `~` im Prompt ist die Abkürzung dafür.\n\n`ls` (list) zeigt, was im aktuellen Ordner liegt.',
        '`/home/gast` is your **home folder**, your personal space. The `~` in the prompt is short for it.\n\n`ls` (list) shows what is in the current folder.',
      ],
      task: ['Tippe `ls`.', 'Type `ls`.'],
      sol: ['ls'],
      ok: (c) => c.ran(/^ls$/),
    },
    {
      say: [
        'Blau geschrieben sind Ordner. Mit der Pfeiltaste **↑** holst du frühere Befehle zurück. Das spart viel Tipparbeit.',
        'Names in blue are folders. The **↑** arrow key brings back earlier commands. That saves a lot of typing.',
      ],
      task: ['Drücke ↑, bis wieder `pwd` dasteht, dann Enter.', 'Press ↑ until `pwd` is back on the line, then Enter.'],
      hint: ['Jeder Druck auf ↑ geht einen Befehl weiter zurück, ↓ geht wieder vor.', 'Each press of ↑ goes one command further back, ↓ goes forward again.'],
      sol: ['pwd'],
      ok: (c) => c.ran(/^pwd$/),
    },
    {
      say: [
        'Wenn der Bildschirm voll ist, räumt `clear` ihn leer. Deine Dateien bleiben, nur die Anzeige wird geleert. Noch schneller geht es mit **Ctrl+L**.',
        'When the screen is full, `clear` wipes it. Your files stay, only the display is emptied. **Ctrl+L** is even quicker.',
      ],
      task: ['Tippe `clear`.', 'Type `clear`.'],
      sol: ['clear'],
      ok: (c) => c.ran(/^clear$/),
    },
    {
      say: [
        'Befehle unterscheiden Gross- und Kleinschreibung und verzeihen keine Tippfehler. Das ist nicht schlimm: Du bekommst eine Fehlermeldung und versuchst es noch einmal.',
        'Commands care about upper and lower case and do not forgive typos. No harm done: you get an error message and try again.',
      ],
      task: ['Probier es aus und tippe absichtlich etwas Falsches, zum Beispiel `lss`.', 'Try it and type something wrong on purpose, for example `lss`.'],
      sol: ['lss'],
      ok: (c) => c.status === 127,
    },
  ],
  done: [
    '«command not found» heisst: Diesen Befehl gibt es nicht. Du kennst jetzt Prompt, Befehl und Argument und deine ersten fünf Befehle.',
    '"command not found" means: there is no such command. You now know prompt, command and argument, and your first five commands.',
  ],
};

export const navigate = {
  id: 'navigate',
  title: ['Sich bewegen', 'Moving around'],
  blurb: ['Mit cd von Ordner zu Ordner, relativ und absolut.', 'From folder to folder with cd, relative and absolute.'],
  intro: [
    'Dateien liegen in Ordnern, Ordner in Ordnern. Im Terminal bewegst du dich mit `cd` von einem zum anderen.',
    'Files live in folders, folders in folders. In the terminal you move between them with `cd`.',
  ],
  steps: [
    {
      say: ['Schau dich zuerst um.', 'Have a look around first.'],
      task: ['Tippe `ls`.', 'Type `ls`.'],
      sol: ['ls'],
      ok: (c) => c.ran(/^ls\b/),
    },
    {
      say: [
        '`cd` (change directory) wechselt den Ordner. Der Name dahinter sagt, wohin. Achte auf das grosse D.',
        '`cd` (change directory) changes the folder. The name after it says where to. Mind the capital D.',
      ],
      task: ['Wechsle nach `Documents`.', 'Go into `Documents`.'],
      sol: ['cd Documents'],
      ok: (c) => c.cwd('~/Documents'),
    },
    {
      say: ['Der Prompt zeigt jetzt `~/Documents`. Er verrät dir immer, wo du bist.', 'The prompt now shows `~/Documents`. It always tells you where you are.'],
      task: ['Schau mit `ls`, was hier liegt.', 'Use `ls` to see what is here.'],
      sol: ['ls'],
      ok: (c) => c.ran(/^ls\b/) && c.cwd('~/Documents'),
    },
    {
      task: ['Geh weiter in den Ordner `recipes`.', 'Go on into the folder `recipes`.'],
      sol: ['cd recipes'],
      ok: (c) => c.cwd('~/Documents/recipes'),
    },
    {
      say: ['Zwei Punkte `..` bedeuten «der Ordner darüber».', 'Two dots `..` mean "the folder above".'],
      task: ['Geh mit `cd ..` eine Ebene nach oben.', 'Go one level up with `cd ..`.'],
      sol: ['cd ..'],
      ok: (c) => c.cwd('~/Documents'),
    },
    {
      say: [
        '`cd` ganz ohne Angabe bringt dich von überall nach Hause.',
        '`cd` with nothing after it takes you home from anywhere.',
      ],
      task: ['Tippe `cd`.', 'Type `cd`.'],
      sol: ['cd'],
      ok: (c) => c.cwd('~') && c.ran(/^cd\b/),
    },
    {
      say: [
        'Bis jetzt waren alle Pfade **relativ**: Sie gelten ab dem Ordner, in dem du stehst. Ein Pfad, der mit `/` beginnt, ist **absolut**: Er gilt ab der Wurzel des ganzen Systems und funktioniert von überall.',
        'So far all paths were **relative**: they start from the folder you are in. A path that begins with `/` is **absolute**: it starts at the root of the whole system and works from anywhere.',
      ],
      task: ['Wechsle mit einem absoluten Pfad nach `/etc`.', 'Go to `/etc` with an absolute path.'],
      sol: ['cd /etc'],
      ok: (c) => c.cwd('/etc'),
    },
    {
      say: [
        'In `/etc` liegen Einstellungen des Systems. `cd -` springt zurück in den Ordner, in dem du vorher warst.',
        '`/etc` holds system settings. `cd -` jumps back to the folder you were in before.',
      ],
      task: ['Tippe `cd -`.', 'Type `cd -`.'],
      sol: ['cd -'],
      ok: (c) => c.cwd('~'),
    },
    {
      say: [
        'Ein Pfad kann mehrere Ordner nennen, getrennt durch `/`. Und die Taste **Tab** ergänzt Namen: Du tippst den Anfang, Tab schreibt den Rest. Passiert nichts, gibt es mehrere Möglichkeiten. Zweimal Tab zeigt sie an.',
        'A path can name several folders, separated by `/`. And the **Tab** key completes names: you type the beginning, Tab writes the rest. If nothing happens there are several candidates. Tab twice lists them.',
      ],
      task: [
        'Tippe `cd Doc`, drücke Tab, tippe `r`, drücke wieder Tab und dann Enter.',
        'Type `cd Doc`, press Tab, type `r`, press Tab again and then Enter.',
      ],
      hint: ['Am Ende steht `cd Documents/recipes/` auf der Zeile.', 'In the end the line reads `cd Documents/recipes/`.'],
      sol: ['cd Documents/recipes/'],
      ok: (c) => c.cwd('~/Documents/recipes'),
    },
  ],
  done: [
    'Mit `cd`, `..`, `~` und Tab kommst du überall hin. Merke dir: Wenn du dich verirrst, hilft `pwd`, und `cd` bringt dich heim.',
    'With `cd`, `..`, `~` and Tab you can get anywhere. Remember: if you are lost, `pwd` helps, and `cd` takes you home.',
  ],
};

export const look = {
  id: 'look',
  title: ['Genauer hinsehen', 'A closer look'],
  blurb: ['Optionen, versteckte Dateien, cat und das Handbuch.', 'Options, hidden files, cat and the manual.'],
  steps: [
    {
      say: [
        'Befehle lassen sich mit **Optionen** anpassen. Sie beginnen mit einem Bindestrich. `ls -l` zeigt die lange Form: pro Eintrag eine Zeile mit Rechten, Besitzer, Grösse und Datum.',
        'You adjust commands with **options**. They start with a dash. `ls -l` shows the long form: one line per entry with permissions, owner, size and date.',
      ],
      task: ['Tippe `ls -l`.', 'Type `ls -l`.'],
      sol: ['ls -l'],
      ok: (c) => c.ran(/^ls\b/) && c.flags().includes('l'),
    },
    {
      say: [
        'Namen, die mit einem Punkt beginnen, sind versteckt. Meist sind es Einstellungen. `ls` zeigt sie erst mit `-a` (all).',
        'Names that start with a dot are hidden. Mostly they are settings. `ls` only shows them with `-a` (all).',
      ],
      task: ['Tippe `ls -a`.', 'Type `ls -a`.'],
      sol: ['ls -a'],
      ok: (c) => c.ran(/^ls\b/) && c.flags().includes('a'),
    },
    {
      say: ['Optionen kannst du zusammenziehen: `-l -a` ist dasselbe wie `-la`.', 'You can combine options: `-l -a` is the same as `-la`.'],
      task: ['Tippe `ls -la`.', 'Type `ls -la`.'],
      sol: ['ls -la'],
      ok: (c) => c.ran(/^ls\b/) && c.flags().includes('l') && c.flags().includes('a'),
    },
    {
      say: [
        '`ls` nimmt auch einen Pfad. Du musst nicht in einen Ordner wechseln, um hineinzusehen.',
        '`ls` also takes a path. You do not have to enter a folder to look into it.',
      ],
      task: ['Zeig den Inhalt von `Documents/recipes`, ohne `cd` zu benutzen.', 'Show what is in `Documents/recipes` without using `cd`.'],
      sol: ['ls Documents/recipes'],
      ok: (c) => c.ran(/^ls\b.*recipes\/?(\s|$)/) && c.outHas(/risotto/),
    },
    {
      say: ['`cat` gibt den Inhalt einer Datei aus.', '`cat` prints the content of a file.'],
      task: ['Lies die Datei `Documents/notes.txt`.', 'Read the file `Documents/notes.txt`.'],
      sol: ['cat Documents/notes.txt'],
      ok: (c) => c.ran(/^cat\b/) && c.outHas(/[Tt]erminal/),
    },
    {
      say: ['`tree` zeigt Ordner und Dateien als Baum. Gut für den Überblick.', '`tree` shows folders and files as a tree. Good for an overview.'],
      task: ['Tippe `tree`.', 'Type `tree`.'],
      sol: ['tree'],
      ok: (c) => c.ran(/^tree\b/),
    },
    {
      say: [
        'Fast jeder Befehl bringt sein Handbuch mit: `man ls` (manual) erklärt `ls`. Das Handbuch füllt das ganze Terminal. Mit der Taste **q** kommst du wieder heraus. Merk dir das, im echten Terminal ist es genauso.',
        'Almost every command comes with its manual: `man ls` explains `ls`. The manual fills the whole terminal. The **q** key gets you out again. Remember that, a real terminal behaves the same.',
      ],
      task: ['Öffne `man ls`, lies kurz und schliesse mit q.', 'Open `man ls`, have a quick read and close it with q.'],
      sol: ['man ls'],
      ok: (c) => c.ran(/^man\s+ls$/),
    },
  ],
  done: [
    'Du kannst jetzt hinsehen, ohne etwas zu verändern. Als Nächstes eine kleine Suche.',
    'You can now look around without changing anything. Next up: a little search.',
  ],
};

export const missionNote = {
  id: 'm-note',
  kind: 'mission',
  title: ['Die verlorene Notiz', 'The lost note'],
  blurb: ['Finde eine versteckte Datei, nur mit ls, cd und cat.', 'Find a hidden file with nothing but ls, cd and cat.'],
  intro: [
    'Deine Mitbewohnerin Mira hat das neue WLAN-Passwort in eine Datei geschrieben. Am Telefon sagt sie nur: «Liegt irgendwo in meinem Ordner `mira`, ziemlich gut versteckt.»\n\nFinde es. Du brauchst nur `ls`, `cd` und `cat`.',
    'Your flatmate Mira wrote the new Wi-Fi password into a file. On the phone she only says: "It is somewhere in my folder `mira`, hidden pretty well."\n\nFind it. All you need is `ls`, `cd` and `cat`.',
  ],
  setup: (b, t) => {
    b.file('~/mira/readme.txt', t('Hier ist es nicht. Such weiter!\n', 'It is not here. Keep looking!\n'));
    b.file('~/mira/music/playlist.txt', 'Sophie Hunger\nFaber\nStephan Eicher\n');
    b.file('~/mira/study/semester1/statistics.txt', t('Mittelwert, Median, Modus\n', 'Mean, median, mode\n'));
    b.file('~/mira/study/semester2/wifi.txt', t('Altes Passwort: 12345678 (gilt nicht mehr)\n', 'Old password: 12345678 (no longer valid)\n'));
    b.file('~/mira/travel/lisbon/packing.txt', t('Sonnencreme\nBadehose\n', 'Sunscreen\nSwimsuit\n'));
    b.file('~/mira/travel/oslo/tickets.txt', t('Zug ab Zürich 07:02\n', 'Train from Zurich 07:02\n'));
    b.file('~/mira/travel/oslo/.wifi.txt', t('WLAN: Kupferkessel\nPasswort: fjord-42-polar\n', 'Wi-Fi: Kupferkessel\nPassword: fjord-42-polar\n'));
  },
  goals: [
    {
      text: ['Wechsle in den Ordner, in dem die versteckte Datei liegt.', 'Go into the folder that holds the hidden file.'],
      hint: ['Versteckte Dateien zeigt nur `ls -a`. Schau so in jeden Unterordner von `mira`.', 'Only `ls -a` shows hidden files. Look into each subfolder of `mira` that way.'],
      ok: (c) => c.cwd('~/mira/travel/oslo'),
      sticky: true,
    },
    {
      text: ['Zeig das Passwort im Terminal an.', 'Show the password in the terminal.'],
      hint: ['`cat` und der Dateiname. Der Punkt am Anfang gehört zum Namen.', '`cat` and the file name. The dot at the start is part of the name.'],
      ok: (c) => c.outHas(/fjord-42-polar/),
      sticky: true,
    },
    {
      text: ['Geh danach zurück in deinen Home-Ordner.', 'Then go back to your home folder.'],
      hint: ['`cd` ohne alles dahinter.', '`cd` with nothing after it.'],
      ok: (c) => c.goalDone(1) && c.cwd('~'),
    },
  ],
  done: [
    'Gefunden. Versteckt heisst im Terminal nur: Der Name beginnt mit einem Punkt.',
    'Found it. In a terminal, hidden only means: the name starts with a dot.',
  ],
};

export const make = {
  id: 'make',
  title: ['Anlegen, kopieren, verschieben', 'Create, copy, move'],
  blurb: ['mkdir, touch, cp und mv.', 'mkdir, touch, cp and mv.'],
  steps: [
    {
      say: ['`mkdir` (make directory) legt einen Ordner an.', '`mkdir` (make directory) creates a folder.'],
      task: ['Leg den Ordner `trip` an.', 'Create the folder `trip`.'],
      sol: ['mkdir trip'],
      ok: (c) => c.dir('~/trip'),
    },
    {
      say: ['`touch` legt eine leere Datei an.', '`touch` creates an empty file.'],
      task: ['Wechsle nach `trip` und leg dort die Datei `packing.txt` an.', 'Go into `trip` and create the file `packing.txt` there.'],
      sol: ['cd trip', 'touch packing.txt'],
      ok: (c) => c.file('~/trip/packing.txt') && c.cwd('~/trip'),
    },
    {
      say: [
        'Mit `>` schreibst du die Ausgabe eines Befehls in eine Datei statt auf den Bildschirm. Mehr dazu später. Jetzt ist es der schnellste Weg, Text in eine Datei zu bekommen.',
        'With `>` you send the output of a command into a file instead of onto the screen. More on that later. For now it is the quickest way to get text into a file.',
      ],
      task: ['Tippe `echo Zahnbürste > packing.txt`', 'Type `echo toothbrush > packing.txt`'],
      sol: { de: ['echo Zahnbürste > packing.txt'], en: ['echo toothbrush > packing.txt'] },
      ok: (c) => (c.text('~/trip/packing.txt') || '').trim() !== '',
    },
    {
      say: ['`cp` (copy) kopiert: zuerst die Quelle, dann das Ziel.', '`cp` (copy) copies: first the source, then the target.'],
      task: ['Kopiere `packing.txt` nach `packing-backup.txt`.', 'Copy `packing.txt` to `packing-backup.txt`.'],
      sol: ['cp packing.txt packing-backup.txt'],
      ok: (c) => c.file('~/trip/packing.txt') && c.text('~/trip/packing-backup.txt') === c.text('~/trip/packing.txt'),
    },
    {
      say: [
        '`mv` (move) verschiebt. Bleibt der Ordner derselbe, ist das ein Umbenennen.',
        '`mv` (move) moves. If the folder stays the same, that is a rename.',
      ],
      task: ['Benenne `packing-backup.txt` in `old-list.txt` um.', 'Rename `packing-backup.txt` to `old-list.txt`.'],
      sol: ['mv packing-backup.txt old-list.txt'],
      ok: (c) => c.file('~/trip/old-list.txt') && c.gone('~/trip/packing-backup.txt'),
    },
    {
      say: ['`mkdir -p` legt mehrere Ebenen auf einmal an.', '`mkdir -p` creates several levels at once.'],
      task: ['Leg mit einem einzigen Befehl `photos/day1` an.', 'Create `photos/day1` with a single command.'],
      sol: ['mkdir -p photos/day1'],
      ok: (c) => c.dir('~/trip/photos/day1'),
    },
    {
      say: ['Ist das Ziel von `mv` ein Ordner, wandert die Datei hinein.', 'If the target of `mv` is a folder, the file moves into it.'],
      task: ['Verschiebe `old-list.txt` in den Ordner `photos`.', 'Move `old-list.txt` into the folder `photos`.'],
      sol: ['mv old-list.txt photos'],
      ok: (c) => c.file('~/trip/photos/old-list.txt') && c.gone('~/trip/old-list.txt'),
    },
    {
      say: [
        'Ordner kopierst du mit `cp -r` (rekursiv, also mit allem darin). Ohne `-r` weigert sich `cp`.',
        'You copy folders with `cp -r` (recursive, with everything inside). Without `-r`, `cp` refuses.',
      ],
      task: ['Kopiere den Ordner `photos` nach `photos-copy`.', 'Copy the folder `photos` to `photos-copy`.'],
      sol: ['cp -r photos photos-copy'],
      ok: (c) => c.dir('~/trip/photos-copy/day1') && c.file('~/trip/photos-copy/old-list.txt') && c.dir('~/trip/photos'),
    },
  ],
  done: [
    'Vier Befehle, mit denen du Ordnung schaffst. Fehlt noch das Löschen.',
    'Four commands to keep things in order. What is missing is deleting.',
  ],
};

export const remove = {
  id: 'remove',
  title: ['Löschen und Platzhalter', 'Deleting and wildcards'],
  blurb: ['rm, rmdir und der Stern, der für alles steht.', 'rm, rmdir and the star that stands for anything.'],
  intro: [
    'Wichtig vorab: Im Terminal gibt es **keinen Papierkorb**. Was `rm` löscht, ist weg. Hier in der Simulation darfst du das gefahrlos ausprobieren.',
    'Important before we start: a terminal has **no trash**. What `rm` deletes is gone. Here in the simulation you can try it without any risk.',
  ],
  setup: (b, t, sh) => {
    for (const n of [1, 2, 3]) b.file(`~/attic/draft${n}.txt`, t(`Entwurf ${n}\n`, `Draft ${n}\n`));
    b.file('~/attic/final.txt', t('Die fertige Fassung\n', 'The finished version\n'));
    b.file('~/attic/photo1.jpg', '', { bin: true, size: 1830000 });
    b.file('~/attic/photo2.jpg', '', { bin: true, size: 2210000 });
    b.file('~/attic/notes.md', '# Notes\n');
    b.dir('~/attic/old');
    b.file('~/attic/cache/a.tmp', 'x\n');
    b.file('~/attic/cache/b.tmp', 'x\n');
    sh.chdir('/home/gast/attic');
  },
  steps: [
    {
      say: ['Du stehst im Ordner `attic` (Estrich). Schau dich um.', 'You are in the folder `attic`. Have a look around.'],
      task: ['Tippe `ls`.', 'Type `ls`.'],
      sol: ['ls'],
      ok: (c) => c.ran(/^ls\b/),
    },
    {
      say: ['`rm` (remove) löscht Dateien.', '`rm` (remove) deletes files.'],
      task: ['Lösche `notes.md`.', 'Delete `notes.md`.'],
      sol: ['rm notes.md'],
      ok: (c) => c.gone('~/attic/notes.md'),
    },
    {
      say: ['Leere Ordner löscht `rmdir`.', '`rmdir` deletes empty folders.'],
      task: ['Lösche den leeren Ordner `old`.', 'Delete the empty folder `old`.'],
      sol: ['rmdir old'],
      ok: (c) => c.gone('~/attic/old'),
    },
    {
      say: ['Bei einem Ordner mit Inhalt weigert sich `rmdir`. Das ist ein Schutz.', '`rmdir` refuses when a folder has content. That is a safety net.'],
      task: ['Probier es aus: `rmdir cache`', 'Try it: `rmdir cache`'],
      sol: ['rmdir cache'],
      ok: (c) => c.ran(/^(rmdir|rm)\s+cache\/?$/) && c.dir('~/attic/cache'),
    },
    {
      say: [
        '`rm -r` löscht einen Ordner mit allem darin, ohne Rückfrage. Lies so einen Befehl vor dem Enter immer zweimal.',
        '`rm -r` deletes a folder with everything inside and does not ask. Always read such a command twice before pressing Enter.',
      ],
      task: ['Lösche `cache` mit `rm -r`.', 'Delete `cache` with `rm -r`.'],
      sol: ['rm -r cache'],
      ok: (c) => c.gone('~/attic/cache'),
    },
    {
      say: [
        'Der Stern `*` steht für beliebig viele beliebige Zeichen. Die Shell ersetzt `*.jpg` durch alle passenden Namen, noch bevor der Befehl startet.',
        'The star `*` stands for any number of any characters. The shell replaces `*.jpg` with all matching names before the command even starts.',
      ],
      task: ['Zeig nur die JPG-Dateien: `ls *.jpg`', 'Show only the JPG files: `ls *.jpg`'],
      sol: ['ls *.jpg'],
      ok: (c) => c.ran(/^ls\s+.*\*\.jpg/),
    },
    {
      say: [
        'Vor dem Löschen mit `*` lohnt sich ein `echo` oder `ls` mit demselben Muster. So siehst du, was es trifft.',
        'Before deleting with `*`, run `echo` or `ls` with the same pattern. That shows you what it will hit.',
      ],
      task: ['Tippe `echo draft*`', 'Type `echo draft*`'],
      sol: ['echo draft*'],
      ok: (c) => c.ran(/^(echo|ls)\s+.*draft\*/),
    },
    {
      task: ['Lösche jetzt alle drei Entwürfe mit einem Befehl.', 'Now delete all three drafts with one command.'],
      hint: ['Dasselbe Muster wie eben, aber mit `rm` davor.', 'The same pattern as before, but with `rm` in front.'],
      sol: ['rm draft*'],
      ok: (c) => c.gone('~/attic/draft1.txt') && c.gone('~/attic/draft2.txt') && c.gone('~/attic/draft3.txt') && c.file('~/attic/final.txt'),
    },
    {
      say: ['Das Fragezeichen `?` steht für genau ein Zeichen.', 'The question mark `?` stands for exactly one character.'],
      task: [
        'Leg den Ordner `pics` an und verschiebe beide Fotos mit dem Muster `photo?.jpg` hinein.',
        'Create the folder `pics` and move both photos into it with the pattern `photo?.jpg`.',
      ],
      sol: ['mkdir pics', 'mv photo?.jpg pics'],
      ok: (c) => c.file('~/attic/pics/photo1.jpg') && c.file('~/attic/pics/photo2.jpg') && c.gone('~/attic/photo1.jpg'),
    },
  ],
  done: [
    'Du weisst jetzt, wie man löscht, und warum man vorher hinschaut.',
    'You now know how to delete, and why you look first.',
  ],
};

export const missionCleanup = {
  id: 'm-cleanup',
  kind: 'mission',
  title: ['Der grosse Aufräumtag', 'The big tidy-up'],
  blurb: ['Ein chaotischer Downloads-Ordner will sortiert werden.', 'A messy Downloads folder wants sorting.'],
  intro: [
    'Dein Ordner `Downloads` ist ein Durcheinander aus Fotos, Rechnungen und Datenmüll. Bring Ordnung hinein. Du stehst schon im Ordner.',
    'Your `Downloads` folder is a jumble of photos, invoices and junk. Put it in order. You are already in the folder.',
  ],
  setup: (b, t, sh) => {
    b.remove('~/Downloads');
    b.dir('~/Downloads', { daysAgo: 0 });
    for (const n of ['IMG_2041.jpg', 'IMG_2042.jpg', 'IMG_2043.jpg', 'beach.jpg']) b.file(`~/Downloads/${n}`, '', { bin: true, size: 1900000 + n.length * 37000 });
    for (const n of ['invoice-march.pdf', 'invoice-april.pdf', 'ticket.pdf']) b.file(`~/Downloads/${n}`, '', { bin: true, size: 90000 + n.length * 4100 });
    for (const n of ['setup.tmp', 'cache.tmp', 'download.tmp']) b.file(`~/Downloads/${n}`, '0000\n');
    b.file('~/Downloads/song.mp3', '', { bin: true, size: 4300000 });
    b.file('~/Downloads/readme.txt', t('Diese Datei soll bleiben.\n', 'This file should stay.\n'));
    sh.chdir('/home/gast/Downloads');
  },
  goals: [
    {
      text: ['In `Downloads` gibt es die Ordner `images` und `docs`.', 'There are folders `images` and `docs` in `Downloads`.'],
      hint: ['`mkdir` nimmt auch zwei Namen auf einmal.', '`mkdir` takes two names at once.'],
      ok: (c) => c.dir('~/Downloads/images') && c.dir('~/Downloads/docs'),
    },
    {
      text: ['Alle vier `.jpg`-Dateien liegen in `images`.', 'All four `.jpg` files are in `images`.'],
      hint: ['`mv *.jpg images` verschiebt alle auf einmal.', '`mv *.jpg images` moves them all at once.'],
      ok: (c) => c.names('~/Downloads/images').filter((n) => n.endsWith('.jpg')).length === 4,
    },
    {
      text: ['Alle drei `.pdf`-Dateien liegen in `docs`.', 'All three `.pdf` files are in `docs`.'],
      ok: (c) => c.names('~/Downloads/docs').filter((n) => n.endsWith('.pdf')).length === 3,
    },
    {
      text: ['Es gibt keine `.tmp`-Datei mehr.', 'No `.tmp` file is left.'],
      hint: ['Zuerst `ls *.tmp` zur Kontrolle, dann `rm *.tmp`.', 'First `ls *.tmp` to check, then `rm *.tmp`.'],
      ok: (c) => !c.find('~/Downloads', /\.tmp$/).length,
    },
    {
      text: ['`song.mp3` und `readme.txt` sind unangetastet.', '`song.mp3` and `readme.txt` are untouched.'],
      ok: (c) => c.file('~/Downloads/song.mp3') && c.file('~/Downloads/readme.txt'),
    },
  ],
  done: [
    'Aufgeräumt. Von Hand im Dateimanager hättest du länger gebraucht.',
    'All tidy. By hand in a file manager this would have taken longer.',
  ],
};
