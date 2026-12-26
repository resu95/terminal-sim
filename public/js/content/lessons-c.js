// Parts 5 and 6: the nano editor, shell scripts, git.

const gitIdentity = (sh) => {
  sh.sys.gitConfig['user.name'] = 'Gast';
  sh.sys.gitConfig['user.email'] = 'gast@example.com';
};

export const nano = {
  id: 'nano',
  title: ['Der Editor nano', 'The nano editor'],
  blurb: ['Text schreiben und ändern, ohne das Terminal zu verlassen.', 'Write and change text without leaving the terminal.'],
  intro: [
    'Um Text zu schreiben, brauchst du einen Editor. `nano` ist der einfachste, der im Terminal läuft. Er füllt das ganze Terminal. Unten stehen seine Tasten, und `^` bedeutet dort **Ctrl**: `^O` ist Ctrl+O.',
    'To write text you need an editor. `nano` is the simplest one that runs in a terminal. It fills the whole terminal. Its keys are listed at the bottom, where `^` means **Ctrl**: `^O` is Ctrl+O.',
  ],
  setup: (b, t, sh) => {
    b.file('~/letters/invitation.txt', t(
      'Einladung\n\nLiebe Freunde\nWir feiern am XXXX ab 18 Uhr bei uns im Garten.\nBringt gute Laune mit.\n',
      'Invitation\n\nDear friends\nWe are celebrating on XXXX from 6 pm in our garden.\nBring your good mood.\n',
    ));
    b.file('~/letters/shopping.txt', t('Brot\nKaviar\nMilch\n', 'Bread\nCaviar\nMilk\n'));
    sh.chdir('/home/gast/letters');
  },
  steps: [
    {
      say: [
        'So geht es: Datei öffnen, schreiben, mit **Ctrl+O** speichern, den Dateinamen mit **Enter** bestätigen, mit **Ctrl+X** beenden.',
        'Here is how: open the file, write, save with **Ctrl+O**, confirm the file name with **Enter**, exit with **Ctrl+X**.',
      ],
      task: ['Öffne mit `nano hello.txt` eine neue Datei, schreib eine Zeile hinein, speichere und beende.', 'Open a new file with `nano hello.txt`, write a line into it, save and exit.'],
      hint: ['Die Tasten kannst du unten im Editor auch anklicken.', 'You can also click the keys at the bottom of the editor.'],
      sol: ['nano hello.txt'],
      ok: (c) => (c.text('~/letters/hello.txt') || '').trim() !== '',
    },
    {
      task: ['Kontrolliere mit `cat hello.txt`.', 'Check with `cat hello.txt`.'],
      sol: ['cat hello.txt'],
      ok: (c) => c.ran(/^cat\s+hello\.txt$/),
    },
    {
      say: ['Bestehende Dateien öffnest du genauso. Mit den Pfeiltasten bewegst du dich im Text.', 'You open existing files the same way. The arrow keys move you through the text.'],
      task: ['Öffne `invitation.txt` und ersetze `XXXX` durch ein Datum. Speichern und beenden wie vorhin.', 'Open `invitation.txt` and replace `XXXX` with a date. Save and exit as before.'],
      sol: ['nano invitation.txt'],
      ok: (c) => !c.has('~/letters/invitation.txt', /XXXX/) && (c.text('~/letters/invitation.txt') || '').length > 40,
    },
    {
      say: [
        'Beendest du mit Ctrl+X, obwohl etwas geändert ist, fragt nano, ob gespeichert werden soll: **J** für Ja, **N** für Nein. Danach noch Enter für den Dateinamen.',
        'If you exit with Ctrl+X while something has changed, nano asks whether to save: **Y** for yes, **N** for no. Then Enter for the file name.',
      ],
      task: ['Öffne `hello.txt`, schreib eine zweite Zeile dazu und beende mit Ctrl+X, J, Enter.', 'Open `hello.txt`, add a second line and exit with Ctrl+X, Y, Enter.'],
      sol: ['nano hello.txt'],
      ok: (c) => (c.text('~/letters/hello.txt') || '').trim().split('\n').length >= 2,
    },
    {
      say: ['**Ctrl+K** schneidet die Zeile aus, in der der Cursor steht.', '**Ctrl+K** cuts the line the cursor is on.'],
      task: ['Öffne `shopping.txt` und entferne die Zeile `Kaviar`. Brot und Milch bleiben.', 'Open `shopping.txt` and remove the line `Caviar`. Bread and milk stay.'],
      sol: ['nano shopping.txt'],
      ok: (c) => !c.has('~/letters/shopping.txt', /kaviar|caviar/i) && c.has('~/letters/shopping.txt', /brot|bread/i) && c.has('~/letters/shopping.txt', /milch|milk/i),
    },
  ],
  done: [
    'Ctrl+O, Enter, Ctrl+X: Mehr brauchst du für den Anfang nicht. Jetzt kannst du Skripte schreiben.',
    'Ctrl+O, Enter, Ctrl+X: that is all you need for a start. Now you can write scripts.',
  ],
};

export const script = {
  id: 'script',
  title: ['Dein erstes Skript', 'Your first script'],
  blurb: ['Befehle in einer Datei: Variablen, Schleifen, Bedingungen.', 'Commands in a file: variables, loops, conditions.'],
  intro: [
    'Ein **Skript** ist eine Textdatei mit Befehlen, die der Reihe nach ausgeführt werden. Alles, was du im Terminal tippst, kannst du auch in ein Skript schreiben und immer wieder verwenden.',
    'A **script** is a text file with commands that run one after the other. Anything you type in the terminal you can also put into a script and use again and again.',
  ],
  setup: (b, t, sh) => {
    b.dir('~/scripts');
    sh.chdir('/home/gast/scripts');
  },
  steps: [
    {
      say: [
        'Die erste Zeile `#!/bin/bash` sagt dem System, welches Programm die Datei lesen soll. Zeilen, die sonst mit `#` beginnen, sind Kommentare.',
        'The first line `#!/bin/bash` tells the system which program should read the file. Other lines starting with `#` are comments.',
      ],
      task: [
        'Erstelle mit `nano hello.sh` eine Datei mit diesen zwei Zeilen:\n```\n#!/bin/bash\necho "Hallo aus dem Skript"\n```',
        'Use `nano hello.sh` to create a file with these two lines:\n```\n#!/bin/bash\necho "Hello from the script"\n```',
      ],
      sol: ['nano hello.sh'],
      ok: (c) => c.has('~/scripts/hello.sh', /^#!\/bin\/(ba)?sh/) && c.has('~/scripts/hello.sh', /^\s*echo\s+\S/m),
    },
    {
      say: ['`bash` und der Dateiname führen das Skript aus.', '`bash` and the file name run the script.'],
      task: ['Tippe `bash hello.sh`', 'Type `bash hello.sh`'],
      sol: ['bash hello.sh'],
      ok: (c) => c.ran(/^(bash|sh)\s+(\.\/)?hello\.sh$/) && c.status === 0,
    },
    {
      say: ['Damit `./hello.sh` direkt funktioniert, braucht die Datei das Ausführrecht.', 'For `./hello.sh` to work directly, the file needs the execute permission.'],
      task: ['Mach das Skript ausführbar und starte es mit `./hello.sh`.', 'Make the script executable and start it with `./hello.sh`.'],
      sol: ['chmod +x hello.sh', './hello.sh'],
      ok: (c) => c.ran(/^\.\/hello\.sh$/) && c.status === 0,
    },
    {
      say: [
        'Was du beim Start hinter den Namen schreibst, kommt im Skript als `$1`, `$2` und so weiter an. Innerhalb von doppelten Anführungszeichen wird `$1` durch den Wert ersetzt.',
        'What you write after the name when starting arrives in the script as `$1`, `$2` and so on. Inside double quotes, `$1` is replaced by its value.',
      ],
      task: [
        'Erstelle `greet.sh` mit diesem Inhalt und starte es mit `bash greet.sh Mira`:\n```\n#!/bin/bash\necho "Hallo $1, schön dass du da bist."\n```',
        'Create `greet.sh` with this content and start it with `bash greet.sh Mira`:\n```\n#!/bin/bash\necho "Hello $1, good to see you."\n```',
      ],
      sol: ['nano greet.sh', 'bash greet.sh Mira'],
      ok: (c) => {
        const m = /greet\.sh\s+(\S+)/.exec(c.line);
        return !!m && c.status === 0 && c.out.includes(m[1].replace(/["']/g, ''));
      },
    },
    {
      say: [
        'Mit einer **Schleife** wiederholst du Befehle. `for` nimmt nacheinander jeden Wert aus einer Liste, `do` und `done` klammern, was wiederholt wird.',
        'A **loop** repeats commands. `for` takes each value from a list in turn, `do` and `done` enclose what gets repeated.',
      ],
      task: [
        'Schleifen gehen auch direkt im Terminal. Tippe:\n```\nfor n in 1 2 3; do echo "Runde $n"; done\n```',
        'Loops also work right in the terminal. Type:\n```\nfor n in 1 2 3; do echo "Round $n"; done\n```',
      ],
      sol: { de: ['for n in 1 2 3; do echo "Runde $n"; done'], en: ['for n in 1 2 3; do echo "Round $n"; done'] },
      ok: (c) => c.ran(/^for\b/) && c.status === 0 && c.outLines() >= 3,
    },
    {
      say: ['Zusammen mit `*` läuft eine Schleife über Dateien.', 'Together with `*`, a loop runs over files.'],
      task: [
        'Erstelle `list.sh` und starte es:\n```\n#!/bin/bash\nfor f in *.sh; do\n  echo "Gefunden: $f"\ndone\n```',
        'Create `list.sh` and run it:\n```\n#!/bin/bash\nfor f in *.sh; do\n  echo "Found: $f"\ndone\n```',
      ],
      sol: ['nano list.sh', 'bash list.sh'],
      ok: (c) => c.ran(/list\.sh/) && c.status === 0 && c.outHas(/hello\.sh/) && c.outLines() >= 2,
    },
    {
      say: [
        '`if` prüft eine Bedingung. `[ -f datei ]` ist wahr, wenn die Datei existiert. Die Leerzeichen innerhalb der eckigen Klammern sind Pflicht.',
        '`if` checks a condition. `[ -f file ]` is true if the file exists. The spaces inside the square brackets are required.',
      ],
      task: [
        'Erstelle `check.sh` und starte es mit `bash check.sh hello.sh`:\n```\n#!/bin/bash\nif [ -f "$1" ]; then\n  echo "$1 gibt es."\nelse\n  echo "$1 fehlt."\nfi\n```',
        'Create `check.sh` and start it with `bash check.sh hello.sh`:\n```\n#!/bin/bash\nif [ -f "$1" ]; then\n  echo "$1 exists."\nelse\n  echo "$1 is missing."\nfi\n```',
      ],
      sol: ['nano check.sh', 'bash check.sh hello.sh'],
      ok: (c) => c.ran(/check\.sh\s+hello\.sh$/) && c.status === 0 && c.outHas(/hello\.sh/) && c.has('~/scripts/check.sh', /\bif\b[\s\S]*\bfi\b/),
    },
    {
      task: ['Starte `check.sh` noch einmal, diesmal mit einer Datei, die es nicht gibt.', 'Run `check.sh` once more, this time with a file that does not exist.'],
      sol: { de: ['bash check.sh nix.txt'], en: ['bash check.sh nothing.txt'] },
      ok: (c) => {
        const m = /check\.sh\s+(\S+)$/.exec(c.line);
        return !!m && c.status === 0 && c.gone('~/scripts/' + m[1]) && c.out.trim() !== '';
      },
    },
  ],
  done: [
    'Variablen, Schleife, Bedingung: Das sind die Bausteine jedes Skripts, egal wie gross.',
    'Variables, loop, condition: these are the building blocks of every script, however large.',
  ],
};

export const missionBackup = {
  id: 'm-backup',
  kind: 'mission',
  title: ['Das Backup-Skript', 'The backup script'],
  blurb: ['Schreib ein Skript, das deine Notizen mit einem Befehl sichert.', 'Write a script that backs up your notes with one command.'],
  intro: [
    'Deine Notizen liegen im Ordner `notes`. Schreib in deinem Home-Ordner ein Skript `backup.sh`, das einen Ordner `backup` anlegt und alle `.txt`-Dateien aus `notes` hineinkopiert. Die Skizze `sketch.png` soll nicht mit.',
    'Your notes are in the folder `notes`. In your home folder, write a script `backup.sh` that creates a folder `backup` and copies all `.txt` files from `notes` into it. The drawing `sketch.png` should stay out.',
  ],
  setup: (b, t) => {
    b.file('~/notes/ideas.txt', t('App für Rezepte\nKurs für Terminal-Einsteiger\n', 'App for recipes\nCourse for terminal beginners\n'));
    b.file('~/notes/journal.txt', t('Montag: viel gelernt.\n', 'Monday: learned a lot.\n'));
    b.file('~/notes/books.txt', 'Momo\nHeidi\nDer Besuch der alten Dame\n');
    b.file('~/notes/sketch.png', '', { bin: true, size: 348000 });
  },
  goals: [
    {
      text: ['`backup.sh` liegt im Home-Ordner und beginnt mit `#!/bin/bash`.', '`backup.sh` is in the home folder and starts with `#!/bin/bash`.'],
      hint: ['`nano backup.sh`. Zwei Befehle reichen: einer legt den Ordner an, einer kopiert.', '`nano backup.sh`. Two commands are enough: one creates the folder, one copies.'],
      ok: (c) => c.has('~/backup.sh', /^#!\/bin\/(ba)?sh/),
    },
    {
      text: ['`backup.sh` ist ausführbar.', '`backup.sh` is executable.'],
      ok: (c) => c.x('~/backup.sh'),
    },
    {
      text: ['Nach dem Start liegen die drei `.txt`-Dateien in `backup`, `sketch.png` nicht.', 'After a run the three `.txt` files are in `backup`, `sketch.png` is not.'],
      hint: ['`cp notes/*.txt backup`', '`cp notes/*.txt backup`'],
      ok: (c) => ['ideas.txt', 'journal.txt', 'books.txt'].every((n) => c.file('~/backup/' + n)) && c.gone('~/backup/sketch.png'),
    },
    {
      text: ['Das Skript läuft auch ein zweites Mal ohne Fehlermeldung.', 'The script also runs a second time without an error message.'],
      hint: [
        'Beim zweiten Mal gibt es `backup` schon, und `mkdir` beschwert sich. `mkdir -p` tut das nicht.',
        'The second time `backup` already exists and `mkdir` complains. `mkdir -p` does not.',
      ],
      ok: (c) => {
        if (/backup\.sh/.test(c.line) && !/^(nano|cat|chmod|ls|less)\b/.test(c.line)) {
          const clean = c.status === 0 && !/File exists|cannot|No such|denied/.test(c.out);
          c.memo.cleanRuns = clean ? (c.memo.cleanRuns || 0) + 1 : 0;
        }
        return (c.memo.cleanRuns || 0) >= 2 && c.file('~/backup/ideas.txt');
      },
    },
  ],
  done: [
    'Ein Befehl statt vieler Klicks. Und weil es ein Skript ist, macht es jedes Mal genau dasselbe.',
    'One command instead of many clicks. And because it is a script, it does exactly the same every time.',
  ],
};

export const git1 = {
  id: 'git1',
  title: ['Versionen mit Git', 'Versions with Git'],
  blurb: ['init, status, add, commit: Stände deiner Dateien sichern.', 'init, status, add, commit: saving states of your files.'],
  intro: [
    'Git merkt sich Stände deiner Dateien. Du siehst jederzeit, was sich geändert hat, und kannst zu einem früheren Stand zurück. Ein gesicherter Stand heisst **Commit**.\n\nGit ist englisch und meldet sich auch auf Englisch. Die wichtigsten Wörter lernst du hier gleich mit.',
    'Git remembers states of your files. You can always see what has changed and go back to an earlier state. A saved state is called a **commit**.',
  ],
  setup: (b, t, sh) => {
    b.file('~/cookbook/soup.txt', t(
      'Kürbissuppe\n\n1 Kürbis\n1 Zwiebel\n5 dl Bouillon\n',
      'Pumpkin soup\n\n1 pumpkin\n1 onion\n500 ml stock\n',
    ));
    sh.chdir('/home/gast/cookbook');
  },
  steps: [
    {
      say: ['Git will wissen, wer die Änderungen macht. Das stellst du einmal ein, zuerst den Namen.', 'Git wants to know who makes the changes. You set that once, the name first.'],
      task: ['Tippe `git config --global user.name "Dein Name"`', 'Type `git config --global user.name "Your Name"`'],
      sol: { de: ['git config --global user.name "Dein Name"'], en: ['git config --global user.name "Your Name"'] },
      ok: (c) => !!c.sh.sys.gitConfig['user.name'],
    },
    {
      task: ['Und die E-Mail-Adresse: `git config --global user.email "du@example.com"`', 'And the e-mail address: `git config --global user.email "you@example.com"`'],
      sol: { de: ['git config --global user.email "du@example.com"'], en: ['git config --global user.email "you@example.com"'] },
      ok: (c) => !!c.sh.sys.gitConfig['user.email'],
    },
    {
      say: [
        'Du stehst im Ordner `cookbook`. `git init` macht daraus ein **Repository**: Git legt einen versteckten Ordner `.git` an und führt dort Buch.',
        'You are in the folder `cookbook`. `git init` turns it into a **repository**: Git creates a hidden folder `.git` and keeps its records there.',
      ],
      task: ['Tippe `git init`', 'Type `git init`'],
      sol: ['git init'],
      ok: (c) => !!c.repo('~/cookbook'),
    },
    {
      say: ['`git status` ist der Befehl, den du am häufigsten brauchst. Er zeigt, was Git gerade sieht.', '`git status` is the command you will use most. It shows what Git sees right now.'],
      task: ['Tippe `git status`', 'Type `git status`'],
      sol: ['git status'],
      ok: (c) => c.ran(/^git\s+status/),
    },
    {
      say: [
        '`soup.txt` steht rot unter «Untracked files»: Git sieht die Datei, verfolgt sie aber noch nicht.\n\nSichern geht in zwei Schritten. Zuerst merkst du mit `git add` vor, was in den nächsten Commit soll.',
        '`soup.txt` is listed in red under "Untracked files": Git sees the file but does not track it yet.\n\nSaving takes two steps. First you use `git add` to stage what should go into the next commit.',
      ],
      task: ['Tippe `git add soup.txt`', 'Type `git add soup.txt`'],
      sol: ['git add soup.txt'],
      ok: (c) => (c.repo('~/cookbook')?.staged || []).includes('soup.txt') || (c.repo('~/cookbook')?.commits || 0) > 0,
    },
    {
      task: ['Schau mit `git status`, was sich geändert hat.', 'Use `git status` to see what has changed.'],
      sol: ['git status'],
      ok: (c) => c.ran(/^git\s+status/),
    },
    {
      say: [
        'Grün unter «Changes to be committed» heisst: vorgemerkt. `git commit` sichert das Vorgemerkte. Mit `-m` gibst du eine kurze Beschreibung mit.',
        'Green under "Changes to be committed" means: staged. `git commit` saves what is staged. With `-m` you add a short description.',
      ],
      task: ['Tippe `git commit -m "Suppenrezept hinzugefügt"`', 'Type `git commit -m "Add soup recipe"`'],
      sol: { de: ['git commit -m "Suppenrezept hinzugefügt"'], en: ['git commit -m "Add soup recipe"'] },
      ok: (c) => (c.repo('~/cookbook')?.commits || 0) >= 1,
    },
    {
      say: ['`git log` zeigt die bisherigen Commits: wer, wann, was.', '`git log` shows the commits so far: who, when, what.'],
      task: ['Tippe `git log`', 'Type `git log`'],
      sol: ['git log'],
      ok: (c) => c.ran(/^git\s+log/),
    },
    {
      say: ['Jetzt ändern wir das Rezept.', 'Now let us change the recipe.'],
      task: ['Häng eine Zutat an: `echo "1 Prise Muskat" >> soup.txt`', 'Append an ingredient: `echo "1 pinch of nutmeg" >> soup.txt`'],
      sol: { de: ['echo "1 Prise Muskat" >> soup.txt'], en: ['echo "1 pinch of nutmeg" >> soup.txt'] },
      ok: (c) => {
        const r = c.repo('~/cookbook');
        return !!r && (r.tree['soup.txt'] !== c.text('~/cookbook/soup.txt') || r.commits >= 2);
      },
    },
    {
      say: ['`git diff` zeigt Zeile für Zeile, was sich seit dem letzten Stand geändert hat. `+` ist neu, `-` ist weg.', '`git diff` shows line by line what has changed since the last state. `+` is new, `-` is gone.'],
      task: ['Tippe `git diff`', 'Type `git diff`'],
      sol: ['git diff'],
      ok: (c) => c.ran(/^git\s+diff/),
    },
    {
      task: ['Merk die Änderung vor und mach einen zweiten Commit mit einer passenden Beschreibung.', 'Stage the change and make a second commit with a fitting description.'],
      hint: ['Wieder zwei Schritte: `git add soup.txt`, dann `git commit -m "..."`.', 'Two steps again: `git add soup.txt`, then `git commit -m "..."`.'],
      sol: { de: ['git add soup.txt', 'git commit -m "Muskat ergänzt"'], en: ['git add soup.txt', 'git commit -m "Add nutmeg"'] },
      ok: (c) => (c.repo('~/cookbook')?.commits || 0) >= 2 && c.repo('~/cookbook').clean,
    },
    {
      say: ['Für den schnellen Überblick gibt es die Kurzform.', 'For a quick overview there is the short form.'],
      task: ['Tippe `git log --oneline`', 'Type `git log --oneline`'],
      sol: ['git log --oneline'],
      ok: (c) => c.ran(/^git\s+log\b.*--oneline/),
    },
  ],
  done: [
    'Ändern, `add`, `commit`: Das ist der Kreislauf, in dem man mit Git arbeitet. Jeder Commit ist ein Stand, zu dem du zurück kannst.',
    'Change, `add`, `commit`: that is the cycle of working with Git. Every commit is a state you can return to.',
  ],
};

async function cookbookRepo(b, t, sh) {
  gitIdentity(sh);
  b.file('~/cookbook/soup.txt', t('Kürbissuppe\n\n1 Kürbis\n1 Zwiebel\n5 dl Bouillon\n', 'Pumpkin soup\n\n1 pumpkin\n1 onion\n500 ml stock\n'));
  sh.chdir('/home/gast/cookbook');
  await sh.run(`git init && git add . && git commit -m "${t('Suppenrezept hinzugefügt', 'Add soup recipe')}"`);
  await sh.run(`echo "${t('1 Prise Muskat', '1 pinch of nutmeg')}" >> soup.txt && git commit -am "${t('Muskat ergänzt', 'Add nutmeg')}"`);
}

export const git2 = {
  id: 'git2',
  title: ['Zweige', 'Branches'],
  blurb: ['Etwas ausprobieren, ohne den Hauptstand anzufassen.', 'Try something out without touching the main line.'],
  intro: [
    'Ein **Branch** (Zweig) ist eine eigene Linie von Commits. Du probierst etwas aus, ohne den Hauptzweig `main` anzufassen. Gefällt es dir, holst du es mit `merge` herüber.\n\nDas Kochbuch aus der letzten Lektion ist schon da, mit zwei Commits.',
    'A **branch** is a separate line of commits. You try something out without touching the main branch `main`. If you like it, you bring it over with `merge`.\n\nThe cookbook from the last lesson is already here, with two commits.',
  ],
  setup: cookbookRepo,
  steps: [
    {
      say: ['`git branch` zeigt alle Zweige. Der Stern markiert den, auf dem du bist.', '`git branch` lists all branches. The star marks the one you are on.'],
      task: ['Tippe `git branch`', 'Type `git branch`'],
      sol: ['git branch'],
      ok: (c) => c.ran(/^git\s+branch$/),
    },
    {
      say: ['`git switch -c` legt einen Zweig an (create) und wechselt gleich hinein.', '`git switch -c` creates a branch and switches to it right away.'],
      task: ['Tippe `git switch -c dessert`', 'Type `git switch -c dessert`'],
      sol: ['git switch -c dessert'],
      ok: (c) => c.repo('~/cookbook')?.branch === 'dessert',
    },
    {
      task: ['Leg ein neues Rezept an: `echo "Schokoladenkuchen" > cake.txt`', 'Create a new recipe: `echo "Chocolate cake" > cake.txt`'],
      sol: { de: ['echo "Schokoladenkuchen" > cake.txt'], en: ['echo "Chocolate cake" > cake.txt'] },
      ok: (c) => c.file('~/cookbook/cake.txt'),
    },
    {
      task: ['Merk `cake.txt` vor und mach einen Commit.', 'Stage `cake.txt` and make a commit.'],
      sol: { de: ['git add cake.txt', 'git commit -m "Kuchen hinzugefügt"'], en: ['git add cake.txt', 'git commit -m "Add cake"'] },
      ok: (c) => {
        const r = c.repo('~/cookbook');
        return !!r && r.branch === 'dessert' && 'cake.txt' in r.tree && r.clean;
      },
    },
    {
      say: ['Jetzt kommt der Moment, der Git erklärt.', 'Now comes the moment that explains Git.'],
      task: ['Wechsle mit `git switch main` zurück auf den Hauptzweig.', 'Switch back to the main branch with `git switch main`.'],
      sol: ['git switch main'],
      ok: (c) => c.repo('~/cookbook')?.branch === 'main',
    },
    {
      task: ['Tippe `ls`.', 'Type `ls`.'],
      sol: ['ls'],
      ok: (c) => c.ran(/^ls\b/),
    },
    {
      say: [
        '`cake.txt` ist verschwunden. Keine Sorge: Die Datei liegt sicher im Zweig `dessert`. Git zeigt im Ordner immer den Stand des Zweigs, auf dem du bist.\n\n`git merge` holt die Commits eines anderen Zweigs in den aktuellen.',
        '`cake.txt` has vanished. Do not worry: the file is safe in the branch `dessert`. In the folder, Git always shows the state of the branch you are on.\n\n`git merge` brings the commits of another branch into the current one.',
      ],
      task: ['Tippe `git merge dessert`', 'Type `git merge dessert`'],
      sol: ['git merge dessert'],
      ok: (c) => {
        const r = c.repo('~/cookbook');
        return !!r && r.branch === 'main' && 'cake.txt' in r.tree;
      },
    },
    {
      task: ['Schau dir die Geschichte an: `git log --oneline`', 'Look at the history: `git log --oneline`'],
      sol: ['git log --oneline'],
      ok: (c) => c.ran(/^git\s+log/),
    },
    {
      say: ['Der Zweig hat seinen Dienst getan. `-d` (delete) räumt ihn weg, die Commits bleiben in `main`.', 'The branch has done its job. `-d` (delete) removes it, the commits stay in `main`.'],
      task: ['Tippe `git branch -d dessert`', 'Type `git branch -d dessert`'],
      sol: ['git branch -d dessert'],
      ok: (c) => !!c.repo('~/cookbook') && !c.repo('~/cookbook').branches.includes('dessert'),
    },
    {
      say: [
        'Manche Dateien gehören nicht ins Repository: Zwischenspeicher, Passwörter, Logdateien.',
        'Some files do not belong in the repository: caches, passwords, log files.',
      ],
      task: ['Leg eine Logdatei an mit `touch debug.log` und tippe danach `git status`.', 'Create a log file with `touch debug.log` and then type `git status`.'],
      sol: ['touch debug.log', 'git status'],
      ok: (c) => c.ran(/^git\s+status/) && c.file('~/cookbook/debug.log'),
    },
    {
      say: [
        'Git bietet `debug.log` zum Sichern an. Muster in der Datei `.gitignore` sagen Git, was es übersehen soll.',
        'Git offers `debug.log` for saving. Patterns in the file `.gitignore` tell Git what to overlook.',
      ],
      task: ['Tippe `echo "*.log" > .gitignore` und danach wieder `git status`.', 'Type `echo "*.log" > .gitignore` and then `git status` again.'],
      sol: ['echo "*.log" > .gitignore', 'git status'],
      ok: (c) => c.ran(/^git\s+status/) && c.has('~/cookbook/.gitignore', /\*\.log/),
    },
    {
      say: ['`debug.log` ist aus der Liste verschwunden. Die `.gitignore` selbst gehört ins Repository.', '`debug.log` is gone from the list. The `.gitignore` itself belongs in the repository.'],
      task: ['Sichere `.gitignore` mit einem Commit.', 'Save `.gitignore` with a commit.'],
      sol: { de: ['git add .gitignore', 'git commit -m "Logdateien ignorieren"'], en: ['git add .gitignore', 'git commit -m "Ignore log files"'] },
      ok: (c) => {
        const r = c.repo('~/cookbook');
        return !!r && '.gitignore' in r.tree && !('debug.log' in r.tree) && r.clean;
      },
    },
  ],
  done: [
    'Zweig anlegen, arbeiten, zusammenführen, aufräumen. So arbeiten Teams auf der ganzen Welt an demselben Code.',
    'Create a branch, work, merge, clean up. This is how teams all over the world work on the same code.',
  ],
};

export const missionGit = {
  id: 'm-git',
  kind: 'mission',
  title: ['Zwei Köche, ein Rezept', 'Two cooks, one recipe'],
  blurb: ['Luca und du habt dieselbe Zeile geändert. Lös den Konflikt.', 'Luca and you changed the same line. Resolve the conflict.'],
  intro: [
    'Luca und du arbeitet am selben Risotto-Rezept im Ordner `kitchen`. Luca hat auf dem Zweig `luca` die Menge Reis geändert und einen Salat ergänzt. Du hast auf `main` die Menge Reis auch geändert, aber anders.\n\nFühr beide Stände zusammen. Git wird einen **Konflikt** melden: Es weiss nicht, welche Menge gelten soll, und schreibt beide Fassungen mit Markierungen in die Datei. Du entscheidest.',
    'Luca and you are working on the same risotto recipe in the folder `kitchen`. On the branch `luca`, Luca changed the amount of rice and added a salad. On `main` you changed the amount of rice too, but differently.\n\nBring both states together. Git will report a **conflict**: it cannot know which amount should win and writes both versions into the file, with markers. You decide.',
  ],
  setup: async (b, t, sh) => {
    gitIdentity(sh);
    b.file('~/kitchen/risotto.txt', t('Risotto\n\n300 g Reis\n1 Zwiebel\n1 l Bouillon\n', 'Risotto\n\n300 g rice\n1 onion\n1 l stock\n'));
    sh.chdir('/home/gast/kitchen');
    await sh.run(`git init && git add . && git commit -m "${t('Risotto', 'Risotto')}"`);
    await sh.run('git switch -c luca');
    b.file('~/kitchen/risotto.txt', t('Risotto\n\n350 g Reis\n1 Zwiebel\n1 l Bouillon\n', 'Risotto\n\n350 g rice\n1 onion\n1 l stock\n'));
    b.file('~/kitchen/salad.txt', t('Grüner Salat\n\n1 Kopfsalat\nEssig und Öl\n', 'Green salad\n\n1 lettuce\nvinegar and oil\n'));
    sh.sys.gitConfig['user.name'] = 'Luca';
    await sh.run(`git add . && git commit -m "${t('Mehr Reis, dazu Salat', 'More rice, plus salad')}"`);
    sh.sys.gitConfig['user.name'] = 'Gast';
    await sh.run('git switch main');
    b.file('~/kitchen/risotto.txt', t('Risotto\n\n320 g Reis\n1 Zwiebel\n1 l Bouillon\n', 'Risotto\n\n320 g rice\n1 onion\n1 l stock\n'));
    await sh.run(`git commit -am "${t('Etwas mehr Reis', 'A bit more rice')}"`);
  },
  goals: [
    {
      text: ['Starte das Zusammenführen von `luca` in `main`.', 'Start merging `luca` into `main`.'],
      hint: ['`git merge luca`. Die Meldung «CONFLICT» ist hier erwartet.', '`git merge luca`. The message "CONFLICT" is expected here.'],
      ok: (c) => {
        const r = c.repo('~/kitchen');
        return !!r && (!!r.repo.merge || r.merges > 0);
      },
      sticky: true,
    },
    {
      text: ['In `risotto.txt` stehen keine Konfliktmarkierungen mehr.', 'No conflict markers are left in `risotto.txt`.'],
      hint: [
        'Öffne die Datei mit `nano`. Lösch die drei Zeilen mit `<<<<<<<`, `=======` und `>>>>>>>` und die Menge, die du nicht willst.',
        'Open the file with `nano`. Delete the three lines with `<<<<<<<`, `=======` and `>>>>>>>` and the amount you do not want.',
      ],
      ok: (c) => c.goalDone(0) && !c.has('~/kitchen/risotto.txt', /^(<{7}|={7}|>{7})/m) && c.has('~/kitchen/risotto.txt', /\d+ g/),
    },
    {
      text: ['Der Merge ist mit einem Commit abgeschlossen.', 'The merge is concluded with a commit.'],
      hint: ['`git add risotto.txt`, danach `git commit -m "..."`.', '`git add risotto.txt`, then `git commit -m "..."`.'],
      ok: (c) => {
        const r = c.repo('~/kitchen');
        return !!r && r.merges > 0 && r.clean;
      },
    },
    {
      text: ['Lucas `salad.txt` ist auf `main` angekommen.', 'Luca\'s `salad.txt` has arrived on `main`.'],
      ok: (c) => {
        const r = c.repo('~/kitchen');
        return !!r && r.branch === 'main' && 'salad.txt' in r.tree;
      },
    },
  ],
  done: [
    'Ein Konflikt ist kein Fehler. Git fragt nur nach, wenn zwei Menschen dieselbe Stelle geändert haben. Du hast jetzt alles gesehen, was man für den Alltag mit Git braucht.',
    'A conflict is not an error. Git simply asks when two people have changed the same spot. You have now seen everything you need for everyday Git.',
  ],
};
