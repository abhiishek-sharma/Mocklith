---
title: First hours in a terminal
level: basic
---

## Opening a terminal and running a first command
Most programs show buttons, and you can do only what someone drew a button for. A **command line** works the other way round: you type what you want, press Enter, and read the answer. It looks harder on the first day. After that it is faster, you can repeat a command exactly, you can send it to a colleague as text, and you can store it in a file. Many developer tools, and most servers, offer nothing else.

### Terminal, shell and command

Three words are often mixed up.

- The **terminal** is the window. It draws text and passes your keys on.
- The **shell** is the program inside it. It reads your line, starts the right program and waits for it. Common shells are Bash, Zsh and PowerShell.
- A **command** is the line you type. Most commands start a small program that does one job and ends.

So when a color or a font is wrong, you change the terminal. When a command behaves in a strange way, you look at the shell or at the program.

### How to open one

| System | How | Shell you get |
|---|---|---|
| macOS | press Cmd+Space, type `Terminal`, press Enter | Zsh |
| Linux | open the application menu and search for "terminal" | usually Bash |
| Windows | press the Windows key, type `terminal`, press Enter | PowerShell |

This course shows commands for Bash and Zsh, which are nearly the same for everyday use. PowerShell accepts many of the same short names, and a later lesson shows the differences and how to get a full Linux shell on Windows.

### The prompt

The shell shows a **prompt** when it is ready for a line. It often holds your user name, the computer and the current folder, and it ends with a sign:

```text
sam@laptop ~ %        Zsh on macOS
sam@laptop:~$         Bash on Linux
PS C:\Users\sam>      PowerShell on Windows
```

Instructions often print a `$` before a command to show the prompt. Do not type that sign. While a program runs there is no prompt. If you type then, the shell is not listening yet.

### The parts of a command

```bash
echo hello
echo -n hello
ls -l Documents
```

The first word is the name of the program. Everything after it is an **argument**, separated by spaces. An argument that begins with a dash is an **option**, which changes how the program works. The others usually name the things to work on. `echo` prints its arguments, and the option `-n` leaves out the line break at the end. `ls` lists files, `-l` asks for the long form, and `Documents` is the folder to list.

- Spaces matter. `ls-l` is a different name, and the shell will not find it.
- Upper and lower case matter: `-l` and `-L` are two options.
- Short options have one dash and one letter, and often combine: `ls -l -a` equals `ls -la`.
- Long options have two dashes and a word: `ls --all` on Linux. macOS versions of the old tools mostly know only the short ones.

### Your first session

Type each line and press Enter. Read the answer before you type the next line.

```bash
whoami
date
pwd
ls
clear
```

`whoami` prints your user name, `date` the time, `pwd` the folder you are in, and `ls` the names in it. `clear` empties the window. Many commands print **nothing** when they succeed. Silence is good news.

### Getting out of trouble

| Situation | What to do |
|---|---|
| A command runs too long or you made a mistake | Ctrl+C stops it |
| You see `>` and nothing happens | a quote is not closed: press Ctrl+C |
| A full screen of text with `:` or `(END)` | press `q` to leave |
| A program waits for typed input | Ctrl+D says "no more input" |
| You want to close the shell | type `exit` |

These four keys are the most useful thing in this lesson. Nothing is stuck for good.

> Copy and paste in a terminal use Cmd+C and Cmd+V on a Mac. On Linux and in Windows Terminal they are Ctrl+Shift+C and Ctrl+Shift+V, because Ctrl+C alone means "stop". Never paste a command from a web page that you do not understand.

### Exercise

Print the sentence `It works` with `echo`. Then type `echo "It works` without the closing quote, press Enter, look at the prompt, and get back to normal.

### Solution

```bash
echo It works
```

Output:
```text
It works
```

With an open quote, the shell shows `>` (or `dquote>` in Zsh) and waits for the rest of the text. You can type the missing `"` and press Enter, or press Ctrl+C to throw the line away.

### Key points

- The terminal is the window, the shell is the program that reads your line, and a command is what you type.
- A command is a name, then options that begin with a dash, then the things to work on, all separated by spaces.
- Many commands print nothing when they succeed.
- Ctrl+C stops a command, `q` leaves a text viewer, and `exit` closes the shell.

### Questions

Question: What is the difference between a terminal and a shell?
Answer: The terminal is the window that shows text and passes on key presses. The shell is the program that runs inside it, reads the line, starts programs and shows the prompt. You can run Bash, Zsh or PowerShell in the same terminal.

Question: Why do developers still use a command line when graphical tools exist?
Answer: A command is exact text, so it can be repeated, shared, stored in a file and run by a machine. Commands can also be combined, and they work over a slow connection on servers that have no screen. For a one-time visual task a graphical tool can still be better.

Question: You press Enter, and instead of a result you see a `>` and the shell seems to hang. What happened?
Answer: The line is not complete, most often because a quote or a bracket is still open, so the shell waits for the rest. Close it, or press Ctrl+C and type the line again.

## Paths and moving between folders
A beginner's most common error is `No such file or directory`, although the file is there. The reason is almost always the same: the shell is in another folder than the person thinks. When you understand paths, this problem goes away.

### The current folder

Your shell is always in one folder, the **working directory**. "Directory" is only another word for folder. A name without a folder in front, such as `notes.txt`, means "in the working directory".

- `pwd` prints where you are.
- `ls` lists what is there.
- `cd projects` goes into the folder `projects`.
- `cd ..` goes up to the parent folder.
- `cd` alone goes to your home folder, and `cd -` goes back to where you were before.

### Absolute and relative paths

A **path** is a list of folder names that leads to a file. An **absolute path** starts at the top of the file system and means the same from everywhere. A **relative path** starts at the working directory.

| Written | Meaning |
|---|---|
| `/Users/sam/notes/a.txt` | absolute on macOS |
| `/home/sam/notes/a.txt` | absolute on Linux |
| `C:\Users\sam\notes\a.txt` | absolute on Windows |
| `notes/a.txt` | relative: from here into `notes` |
| `../photos` | relative: one up, then into `photos` |
| `.` | this folder |
| `~` | your home folder |

macOS and Linux have one tree that starts at `/`, and other disks appear as folders inside it. Windows has a letter for each disk and writes `\` between names. PowerShell also accepts `/`, so `cd notes/2026` works on all three systems.

```bash
mkdir -p shop/src shop/docs
cd shop/src
touch main.txt
ls
cd ../docs
ls ../src
cd ..
ls
```

Output:
```text
main.txt
main.txt
docs
src
```

`mkdir -p` creates folders, also the ones in between, and `touch` creates an empty file. Follow the working directory: after line 2 it is `shop/src`, then `shop/docs`, and at the end `shop`. The path `../src` is read from `shop/docs`: up to `shop`, then down into `src`.

### Names with spaces

The shell splits a line at spaces. So `cd My Files` gives `cd` two arguments, `My` and `Files`, and fails. Put the name in quotes, or write a backslash before the space:

```bash
mkdir "My Files"
cd "My Files"
cd ..
cd My\ Files
```

Both forms pass one argument. Quotes are easier to read. In your own projects avoid the problem: use letters, digits, `-` and `_` in names. There is one exception to know: `~` is not replaced inside quotes. Write `cd ~/"My Files"`, with the `~/` outside.

> Drag a file or folder from your file manager into the terminal window. Most terminals then type its full path for you, with the quotes or backslashes it needs.

### Hidden files and details

Names that begin with a dot, such as `.gitconfig`, are **hidden** on macOS and Linux. `ls` leaves them out, and `ls -a` shows them. They usually hold settings. `ls -l` shows one line per entry:

```text
-rw-r--r--  1 sam  staff  1204 Mar  4 09:12 budget.csv
drwxr-xr-x  5 sam  staff   160 Mar  2 18:40 photos
```

The first letter tells the kind: `-` for a file and `d` for a folder. Then come the permissions, the owner, the size in bytes, the time of the last change and the name. `ls -lh` prints sizes such as `1.2K`, and `ls -lt` puts the newest first.

### Case in names

On Linux, `Notes.txt` and `notes.txt` are two files. On Windows, and on macOS by default, they are the same file. A program that opens `Logo.png` while the file is named `logo.png` therefore works on a laptop and fails on a Linux server. Use lower case names and you will not meet this.

### Exercise

Create `trip/photos` and `trip/plans`. Go into `trip/photos`. From there, without `cd`, list the content of `trip` with a relative path.

### Solution

```bash
mkdir -p trip/photos trip/plans
cd trip/photos
ls ..
```

Output:
```text
photos
plans
```

From `trip/photos`, the parent is `trip`, so `..` is the whole path that is needed.

### Key points

- A relative path is read from the working directory, and `pwd` shows which one that is.
- `.` is here, `..` is the parent, `~` is home, and `cd -` goes back.
- Put names with spaces in quotes.
- Case in names matters on Linux but usually not on Windows and macOS.

### Questions

Question: What is the difference between an absolute and a relative path?
Answer: An absolute path starts at the top of the file system, or at a drive on Windows, and means the same from anywhere. A relative path is read from the working directory, so the same text can point to different files or to none.

Question: A script works in your terminal but says that a file is missing when a scheduler runs it. How could paths explain this?
Answer: The script uses a relative path, and the scheduler starts it in another folder. Use an absolute path, or change to a known folder at the start of the script.

Question: An image loads on a developer's Mac but not on the Linux server, and the file is there. What would you check first?
Answer: Upper and lower case in the name. The Mac's file system usually ignores case, so `Logo.png` finds `logo.png`, while Linux treats them as two names. Make the name in the code match the file exactly.

## Creating, copying, moving and deleting safely
A file manager asks "Are you sure?" and has a trash. The command line has neither by default. That makes it fast, and it means that you need a few habits so that you do not lose work.

### The commands

| Task | Command |
|---|---|
| make a folder, with parents | `mkdir -p a/b` |
| make an empty file | `touch notes.txt` |
| copy a file | `cp a.txt b.txt` |
| copy a folder | `cp -r site backup` |
| move or rename | `mv old.txt new.txt` |
| delete a file | `rm a.txt` |
| delete an empty folder | `rmdir old` |
| delete a folder with its content | `rm -r old` |

The order is always **source, then target**. Renaming is the same as moving, since both give the file a new path. If the target is an existing folder, the file goes **into** it and keeps its name.

```bash
mkdir -p inbox archive
echo "milk" > inbox/list.txt
cp inbox/list.txt inbox/list-copy.txt
mv inbox/list.txt archive
mv archive/list.txt archive/2026-list.txt
ls inbox archive
```

Output:
```text
archive:
2026-list.txt

inbox:
list-copy.txt
```

`echo "milk" > file` writes a word into a new file. You will learn about `>` soon.

### What can go wrong

- **Overwriting.** `cp` and `mv` replace an existing target without a word. The option `-i` asks first.
- **A folder that is missing.** `mv report.txt archive` moves the file into `archive` if that folder exists. If it does not, the file is renamed to `archive`. Write `archive/` with a slash at the end: then the command fails when the folder is missing.
- **Deleting.** `rm` does not use the trash. What is gone can come back only from a backup or from version control.

### Wildcards choose many files

The shell replaces a **wildcard** pattern with the matching names before the command starts.

| Pattern | Matches |
|---|---|
| `*` | any text, also empty |
| `?` | exactly one character |
| `[0-9]` | one digit |
| `*.log` | names that end in `.log` |
| `{a,b}.txt` | `a.txt` and `b.txt`, whether they exist or not |

The program never sees the star. It receives the list of names. So you can test a pattern harmlessly with `echo`:

```bash
mkdir demo && cd demo
touch app.log error.log notes.txt photo1.png photo2.png
echo rm *.log
rm *.log
ls photo?.png
ls
```

Output:
```text
rm app.log error.log
photo1.png
photo2.png
notes.txt
photo1.png
photo2.png
```

The `echo` line prints the command that would run, and the next line runs it. This habit costs three seconds. A star does not match hidden names.

> Look twice at a space before a star. `rm *.log` deletes the logs. `rm * .log` deletes **everything** in the folder and then complains that `.log` does not exist.

### About rm -rf

`-f` means "force": no questions and no complaint about missing files. `rm -rf folder` is common in instructions, because it works in scripts. By hand, use `rm -r` and read the path twice. Never run it with a path you did not check, and never with `sudo`, the command that gives full rights, unless you know exactly why.

If you want a safety net, move files to a folder of your own first (`mv old ~/to-delete/`), or use a trash tool: many Linux desktops have `gio trash file`, and recent macOS versions have a `trash` command. Keep your work in version control, and commit before any large cleanup.

### Exercise

In an empty folder, create `a.txt`, `b.txt`, `c.csv` and a folder `text`. Move both `.txt` files into `text` with one command that fails if the folder is missing. List both folders.

### Solution

```bash
mkdir demo && cd demo
touch a.txt b.txt c.csv
mkdir text
mv *.txt text/
ls
ls text
```

Output:
```text
c.csv
text
a.txt
b.txt
```

With several sources, `mv` insists that the target is a folder. The slash at the end makes this clear also with a single file.

### Key points

- Source comes first and target second, and renaming is moving.
- `cp` and `mv` overwrite silently, and `rm` does not use a trash.
- The shell expands wildcards before the command starts, so test them with `echo`.
- A slash at the end of a target says "this must be a folder".

### Questions

Question: Who expands the star in `rm *.log`, the shell or rm?
Answer: The shell. It replaces the pattern with the matching names and then starts `rm` with that list. That is why you can put `echo` in front and see the exact command that would run.

Question: You run `mv report.txt archive` and later find no folder archive, only a file with that name. What happened?
Answer: The folder did not exist, so `mv` renamed the file to `archive`. With `archive/` as the target the command would have failed with an error.

Question: How do you protect yourself from deleting the wrong files?
Answer: I check the working directory, print the pattern with `echo` or `ls` first, use `-i` when only a few files are involved, and avoid `-f` by hand. Important work is in version control or a backup, because `rm` cannot be undone.

## Getting help and reading error messages
Nobody remembers all options. People who are good at the command line are good at **looking things up** and at reading what the computer says. Both can be learned in an hour.

### Three sources of help

1. `name --help` prints a short overview. Nearly every modern tool has it. Some accept `-h` instead.
2. `man name` opens the **manual page**, the full description. Move with the arrow keys and Space, search with `/word` and Enter, go to the next match with `n`, and leave with `q`.
3. `help name` in Bash explains commands that are part of the shell itself, such as `cd`, which have no program of their own. In Zsh, use `man zshbuiltins`.

In PowerShell, `Get-Help name -Examples` shows examples and `Get-Command *word*` finds commands by name.

### Reading the usage line

```text
Usage: cp [OPTION]... SOURCE... DIRECTORY
       tar -c [-f ARCHIVE] [FILE...]
       git commit [-a | --all] [-m <msg>]
```

| Sign | Meaning |
|---|---|
| `[ ]` | optional |
| `...` | can be repeated |
| `a \| b` | one or the other |
| `<msg>` or capitals | put your own value here |

You do not type the brackets. So `cp [OPTION]... SOURCE... DIRECTORY` means: any number of options, one or more sources, and then a folder.

A manual page is long. Do not read it from the top. Search it. To find out what `-h` does in `ls`, type `/-h` and press `n` until you reach the list of options. Many pages have a part named EXAMPLES near the end, which is the best place to start.

### Reading an error message

Most messages have the same form: the program that speaks, the thing it worked on, and the reason.

```text
ls: cannot access 'raports': No such file or directory
```

`ls` speaks, `raports` is the name you gave, and the reason is that it does not exist. Here the name has a spelling mistake. Read the whole line, slowly, before you search the web for it.

| Message | Usual cause |
|---|---|
| `command not found` | wrong spelling, not installed, or its folder is not in PATH |
| `No such file or directory` | wrong folder or wrong name |
| `Permission denied` | the file is not yours, or a script is not marked as executable |
| `Is a directory` | the command wants a file |
| `Not a directory` | a part of the path is a file |
| `Address already in use` | another program has this port |
| `invalid option` | your version of the tool does not know this option |

When a program prints many lines, look at the **first** error. Later ones are often only results of the first.

### Did it work? The exit status

Each program ends with a number, the **exit status**. Zero means success, and anything else means failure. The shell keeps the last one in `$?`:

```bash
ls missing-folder 2> /dev/null
echo "status: $?"
mkdir present
echo "status: $?"
```

Output:
```text
status: 2
status: 0
```

`2> /dev/null` hides the error message, so that you see only the numbers. The exact number for a failure differs between systems, and only zero has a fixed meaning. In PowerShell, `$LASTEXITCODE` holds the number of the last program.

Two signs use this status. `a && b` runs `b` only if `a` succeeded, and `a || b` runs `b` only if `a` failed. So `mkdir demo && cd demo` does not move you when the folder could not be made.

### Asking what a name is

`type cd`, `type ls` and `type python3` tell you whether a name is part of the shell, an alias or a program, and where the program lies. `which -a python3` lists all programs with that name that the shell can find. This answers the question "why does the wrong version start?"

### Exercise

Find the option that makes `ls` list the entries in reverse order, using only the help on your computer. Then list `one`, `two` and `three` in reverse.

### Solution

`man ls`, then `/reverse`, shows that `-r` reverses the order.

```bash
mkdir demo && cd demo
touch one two three
ls -r
```

Output:
```text
two
three
one
```

The normal order is alphabetical, so the reverse begins with `two`. Note that `-r` is something else in `cp` and `rm`. The meaning of a letter belongs to the program.

### Key points

- `name --help` for a quick look, `man name` for the full text, and `/word` to search in it.
- Square brackets in a usage line mean optional, and three dots mean repeatable.
- An error line says who speaks, about what, and why. Start with the first one.
- Exit status 0 means success, and `&&` uses it to stop after a failure.

### Questions

Question: You meet a command that you have never used. How do you find out what it does?
Answer: I run it with `--help`, or open its manual page and search for the option I see. `type name` tells me whether it is a program, an alias or part of the shell. I do this before I run an unknown command with options that change files.

Question: What does `command not found` tell you, and what do you check?
Answer: The shell looked for a program with this name in the folders of the PATH variable and found none. I check the spelling, then whether the tool is installed, and then whether its folder is in PATH.

Question: What is an exit status, and who uses it?
Answer: It is the number with which a program reports its result, where 0 is success and anything else is a failure. `&&`, `||`, scripts and build servers use it to decide whether to go on.

## Typing less: completion, history and line editing
Someone who works fast in a terminal does not type fast. They let the shell do the typing. This lesson has the keys that save the most time, and they are worth a week of practice.

### Tab completes names

Type the first letters of a name and press **Tab**. If only one name fits, the shell writes the rest. If several fit, it completes as far as they agree, and a second Tab lists them. Bash and Zsh complete commands, files and folders, and for many tools also options and branch names.

Completion does more than save time. It is a **check**. If Tab does not complete a path, then the path does not exist, and you know it before you run the command. It also puts the needed quotes or backslashes around spaces.

In PowerShell, Tab goes through the matches one by one, and Ctrl+Space shows them as a list.

### History

The shell remembers what you typed.

| Key or command | Effect |
|---|---|
| Up, Down | go through earlier lines |
| Ctrl+R, then text | find the latest line that contains the text |
| Ctrl+R again | an older match |
| `history` | print the list with numbers |
| `!!` | the last command, as in `sudo !!` |
| `!$` | the last argument of the last command |

Ctrl+R is the most useful of them. Do not press Up thirty times. Press Ctrl+R, type three letters of a word in the old command, and press Enter to run it, or an arrow key to edit it first. Ctrl+C leaves the search. PowerShell has the same key.

`sudo !!` runs the last command again with administrator rights on Linux and macOS, which helps after a `Permission denied`. First ask yourself why the right was missing.

> Everything you type is stored in a file, for example `~/.bash_history` or `~/.zsh_history`. So never type a password as an argument. Let the program ask for it.

### Editing the line

Do not hold the arrow keys. These keys work in Bash and Zsh, and in many other programs too:

| Key | Effect |
|---|---|
| Ctrl+A | start of the line |
| Ctrl+E | end of the line |
| Alt+B, Alt+F | one word back, one word forward |
| Ctrl+W | delete the word before the cursor |
| Ctrl+U | delete to the start (in Zsh, the whole line) |
| Ctrl+K | delete to the end |
| Ctrl+Y | paste what these keys deleted |
| Ctrl+L | clear the screen |

On a Mac, Alt is the Option key. The Terminal app has a setting to use Option as the Meta key, and it must be on for Alt+B to work. In Zsh and Bash, Ctrl+X Ctrl+E opens the current line in your editor, which is good for long commands. In Zsh this has to be switched on in its settings file.

In PowerShell on Windows, use Home, End, Ctrl+Left and Ctrl+Right for moving, and Escape to clear the line.

### Long commands

A backslash as the very last character of a line continues the command on the next line. A `;` puts two commands on one line, and the second runs whether or not the first worked. Compare it with `&&`, which stops after a failure.

```bash
echo one ; echo two
echo red \
  green \
  blue
```

Output:
```text
one
two
red green blue
```

If there is a space after the backslash, the trick breaks. This is a common reason why a pasted command fails in the middle.

### A short training plan

Take two keys a day and force yourself to use them. Good pairs are Tab and Ctrl+R, then Ctrl+A and Ctrl+E, then Ctrl+W and Ctrl+U. After a week you will feel that a line is something you **edit**, not something you type again.

### Exercise

Run `mkdir -p reports/2026`, and then `ls reports/2026`. Now produce the command `ls reports/2025` in as few keys as you can, without the mouse. Which keys did you use?

### Solution

Press Up to bring back the last line, Backspace once, `5`, and Enter. That is four keys. For a change at the front of a long line, use Up, Ctrl+A, and then type. The command fails here, because the folder does not exist, and that is fine for the exercise.

### Key points

- Tab completes names and also proves that a path exists.
- Ctrl+R finds old commands by any part of their text.
- Ctrl+A and Ctrl+E jump to the ends of the line, and Ctrl+W and Ctrl+U delete.
- Never put secrets on the command line, because history stores them.

### Questions

Question: What are the first shortcuts you would teach a new colleague in a terminal?
Answer: Tab for completion, Ctrl+R to search the history, Ctrl+C to stop a command, and Ctrl+A and Ctrl+E to move in the line. They remove most of the typing, and Tab also catches wrong paths before the command runs.

Question: Why is it a bad idea to pass a password as a command argument?
Answer: The line is saved in the shell's history file, and while the program runs, other users of the machine may see its arguments in the process list. Let the program prompt for the secret, or read it from a protected file or a secret store.

Question: What is the difference between `a ; b` and `a && b`?
Answer: With `;` the second command always runs. With `&&` it runs only if the first one ended with status 0. For steps that depend on each other, such as `cd build && rm *.o`, `&&` is the safe choice.
