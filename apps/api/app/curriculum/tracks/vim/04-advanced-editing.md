---
title: Large edits and difficult places
level: advanced
---

## Macros: record once, repeat many times
You get 200 lines from a spreadsheet and need them as code. A replace command can do it, if you find the pattern. Often it is quicker to do the edit **once** by hand and let Vim repeat your keys. That is a macro.

### Recording and playing

1. `qa` starts recording into register `a`.
2. Do the edit.
3. `q` stops.
4. `@a` plays it. `@@` plays the last one again, and `20@a` plays it twenty times.

An example. Each line has a name and a price, and you want a line of JSON:

```text
Before:   tea 120
          coffee 250
After:    {"name": "tea", "price": 120},
          {"name": "coffee", "price": 250},
```

The recording, on the first line:

```text
qa
0                              go to the start
i{"name": " Esc                text in front
f r"                           find the space, replace it with a quote
a, "price":  Esc               text in the middle, ends with a space
A}, Esc                        text at the end
j                              next line
q
```

In the third line, `f` is followed by a space, and then `r"` replaces that space. Now `@a` does the second line, and `198@a` the rest.

### What makes a macro reliable

- **Start from a fixed place.** Begin with `0` or `^`, so it does not matter where the cursor is.
- **Move by meaning.** Use `f`, `w`, `/`, `$` and text objects. Never use "seven to the right", because the next line has another length.
- **End on the next item.** With `j` at the end, or with a search at the start, a count can run through the file.
- **Fail on purpose.** A macro stops when a move in it fails, such as an `f` without a match or a `j` on the last line. So `999@a` ends by itself at the end of the file.

This stop is also useful when a line does not fit: the macro stops there, and you can look at it. If you want each line to be tried on its own, whatever happens in the others, run the macro over a range:

```vim
:%normal @a
:'<,'>normal @a
```

`:normal` types keys on every line of the range. With this form, leave out the `j` at the end, because the range already moves.

### Editing a macro

A macro is just text in a register, the same registers that hold your yanks. So you can repair one without recording it again:

1. `"ap` puts the text of the macro into the buffer.
2. Edit it. Special keys show as signs such as `^[` for Esc. To type one, press Ctrl+V and then the key.
3. `0"ay$` yanks the line back into `a`.

`qA` with a capital letter adds to the end of an existing macro. The register `a` is shared, so if you yank into `a`, the macro is gone.

### A macro that calls itself

If the macro in `a` ends with `@a`, it runs until something fails. Empty the register first with `qaq`, so that the call does nothing while you record. With a search such as `/TODO` inside, switch off the option `wrapscan`, or it will start again at the top and never end. Ctrl+C stops a macro that runs too long.

### When something else is better

| Situation | Tool |
|---|---|
| the same text replaced on many lines | `:s` |
| the same column on many lines | block with Ctrl+V |
| one small change at a few places | `n` and `.` |
| several steps for each line | macro |
| a task for tomorrow too | a script |

A macro wins when an edit has several steps, and when explaining the pattern would take longer than doing it once.

### Exercise

Turn these lines into function calls, with a macro.

```text
user_id: int             add_field("user_id", "int")
total: float             add_field("total", "float")
```

### Solution

```text
qa
0 i add_field(" Esc
f: s" Esc
l s, " Esc
A") Esc
j q
@a
```

After `f:`, `s"` replaces the colon with a quote. One step right is the space, and `s, "` replaces it. The last insert closes the call. Spaces between keys in the listing are only for reading. For a hundred lines, `99@a` does the rest.

### Key points

- `qa` records, `q` stops, `@a` plays and `50@a` plays fifty times.
- Start at a fixed place, move by meaning, and end on the next line.
- A failed move stops the macro, so a large count is safe.
- Macros are text in registers, so you can put, edit and yank them.

### Questions

Question: What makes a macro reliable when you play it on fifty different lines?
Answer: It begins at a fixed position such as `0`, it moves by searches and words and not by numbers of characters, and it ends on the next line. If a step cannot be done, the macro stops and does not damage the text.

Question: When do you use a macro and when a substitution?
Answer: A substitution is best if one pattern describes the change, because it is short and can be read later. A macro is better for an edit with several steps or with different content on each line, where I would need a long expression.

Question: You notice a small mistake in a macro with forty keys. Do you record it again?
Answer: No. I put the register into the buffer with `"ap`, correct the text and yank it back with `"ay$`. A macro is only text in a register.

## Commands on many lines and many files
The commands after the colon are older than Vim's screen. They work on ranges of lines without moving the cursor, and they can be combined. For large changes they are the strongest tool in the editor.

### Ranges and line commands

Every such command takes a range in front: `:5,10d` deletes six lines, `:.,$y` yanks to the end, and `:%` means all lines. A range can also be a search: `:/BEGIN/,/END/d` deletes from the next line with BEGIN to the next END after it.

| Command | Effect |
|---|---|
| `:5,10m 0` | move these lines to the top |
| `:5,10t $` | copy them to the end |
| `:%j` | join all lines |
| `:sort`, `:sort u`, `:sort n` | sort lines, remove doubles, by number |
| `:%norm A;` | type `A;` on every line |

### The global command

`:g/pattern/command` runs a command on each line that matches. `:v/pattern/command` does it for the lines that do **not** match.

```vim
:g/DEBUG/d
:v/ERROR/d
:g/^import/normal A;
:g/^$/,/./-1j
:g/TODO/t$
:g/^func/s/old/new/
```

In order: delete lines with DEBUG, keep only the lines with ERROR, add a semicolon to import lines, join several empty lines into one, copy the lines with TODO to the end of the file, and replace only in lines that begin with `func`.

The fourth line looks like a riddle, but you can read it. For each empty line, take the range from there to the line before (`-1`) the next line that has a character (`/./`), and join it.

`:g` works in two passes. It first marks all lines that match and then runs the command on each. That is why deleting lines during the run does not confuse it. A well-known example is `:g/^/m0`, which reverses the file: every line matches, and each is moved to the top in turn.

### Across many files

First collect the places, then act on them.

```vim
:grep "old_name" src -r
:copen
:cfdo %s/\<old_name\>/new_name/gc | update
```

- `:cdo command` runs a command on **each entry** of the quickfix list.
- `:cfdo command` runs it once **for each file** in the list. With `%s` this is right, because one run handles the whole file.
- `| update` saves the file if it was changed.
- `:bufdo` does the same for all open buffers, and `:argdo` for the **argument list**, the files that you named when you started Vim or with `:args src/**/*.py`.

Look at the list with `:copen` before you act. You can also filter it: in Vim and Neovim, `:packadd cfilter` and then `:Cfilter! /test/` removes entries that match.

### Doing it safely

1. Commit first. Undo works in one buffer at a time, while `git restore .` takes back all files.
2. Use `\<` and `\>`, or `\v<name>`, so that `old_name` does not hit `old_name_list`.
3. Use the flag `c` when the matches differ in meaning.
4. Read `git diff` afterwards and run the tests.

These commands see text and not code. If a language server can rename the symbol, let it. Text commands are right for configuration files, documentation, log lines and code that no server understands.

### Printing and counting

`:g/pattern/p` prints the matching lines, and since `p` is the default, `:g/pattern` is enough. In the old editor this was written `g/re/p`, for "regular expression", and the program `grep` got its name from it. `:%s/pattern//gn` counts matches.

### Exercise

A log has lines with `INFO`, `WARN` and `ERROR`. Write the commands that (1) remove all INFO lines, (2) put `[!] ` in front of ERROR lines, and (3) copy all WARN lines to the end of the file.

### Solution

```vim
:g/INFO/d
:g/ERROR/s/^/[!] /
:g/WARN/t$
```

In the replacement of the second command, the brackets are plain characters. In the third, new lines at the end also contain WARN, but `:g` has already marked its lines before it starts, so there is no endless run.

### Key points

- `:g/pattern/command` acts on matching lines, and `:v` on the others.
- `:normal` runs normal mode keys on each line of a range.
- For a project, fill the quickfix list, then use `:cfdo` with `update`.
- Commit before a change to many files, because undo works for one buffer only.

### Questions

Question: How do you replace a word in every file of a project from inside Vim, and how do you lower the risk?
Answer: I fill the quickfix list with `:grep`, look at it, and run `:cfdo %s/\<old\>/new/g | update`. Before that I commit, and after it I read the diff and run the tests. For a code symbol I prefer a rename by the language server.

Question: What does `:g/^$/d` do, and what would `:v/ERROR/d` do?
Answer: The first deletes all empty lines, since the pattern is a start followed directly by an end. The second deletes every line without ERROR, so only the error lines stay.

Question: What is the difference between `:cdo` and `:cfdo`?
Answer: `:cdo` runs the command for each entry of the quickfix list, so several times in a file with several matches. `:cfdo` runs it once for each file. For a substitution over the whole file, `:cfdo` is enough and faster.

## Vim on servers, recovery and merge conflicts
Vim is on nearly every Linux server, and this alone is a reason to know it. Work there has its own difficulties: no settings of your own, broken connections, protected files and huge logs.

### Editing on another machine

You have two ways. You can open an SSH session and run `vim` there. Or your local Vim can fetch and store the file:

```bash
vim scp://deploy@server.example.com//etc/app.conf
```

The two slashes before `etc` mean an absolute path. Your own settings and clipboard work, but each save travels over the network. For one small file this is pleasant. For a project, work on the server, or use Git.

On a server you may meet a tiny build of Vim, or plain `vi`, without colors and with few commands. All of the basics from this course still work: moves, operators, `:s`, `:g`, `/`. Text objects and visual mode may be missing. This is a good reason not to depend on fifty plugins.

### Protected files

You open `/etc/hosts`, change it, and `:w` says that the file is read-only. The clean way is to start differently:

```bash
sudoedit /etc/hosts
```

`sudoedit` copies the file, opens the copy with **your** editor and rights, and writes it back as root. An editor that runs as root is a risk, since plugins and shell commands in it would have full rights. If you have already made the changes, `:w !sudo tee % > /dev/null` sends the buffer to `tee`, which runs as root and writes the file. In Neovim this often fails because `sudo` cannot ask for the password, so save under another name with `:w /tmp/hosts` and copy it.

Before you change a configuration file of a running service, make a copy, and test the new version with the service's own check, for example `nginx -t`, before you reload it.

### The swap file message

While you edit, Vim writes your changes into a **swap file**, such as `.app.conf.swp`. When you open a file and Vim finds one, it stops and asks. There are two cases:

1. Somebody, perhaps you in another window, has the file **open now**. Vim shows the process ID and says "still running". Quit, and go to the other window.
2. A Vim session **died**, for example with the connection. Choose Recover, look at the text, save it, for example under another name, compare, and then delete the swap file. It does not disappear by itself, so the message would come again.

`vim -r` lists the swap files that it finds. Do not switch swap files off everywhere because of this message. It has saved much work.

### Very large files

For a 5 GB log, use `less` or `grep`, not an editor. If you must edit a large file, start with `vim -u NONE -n big.sql`: no settings, no syntax colors, no swap file. `sed` changes such files without opening them.

### Safety: modelines

A **modeline** is a comment in a file that sets Vim options for it, such as `# vim: sw=2`. A file from a stranger could abuse this, and there have been security holes. Some systems switch it off. `set nomodeline` does so, and an `.editorconfig` file is the better way to share indentation rules in a team. Neovim reads that file by itself, and newer Vim versions with `:packadd! editorconfig`.

### Comparing files

`vim -d old.conf new.conf`, or `vimdiff`, shows two files side by side with the differences marked.

| Key or command | Effect |
|---|---|
| `]c`, `[c` | next, previous difference |
| `do` | get this difference from the other side |
| `dp` | put this difference to the other side |
| `:diffupdate` | compare again |
| `:diffthis` | add the current window to a comparison |

### Merge conflicts

In a conflict, Git writes both versions into the file, between `<<<<<<<` and `>>>>>>>`. For a small one, edit by hand: search with `/<<<<`, decide, and delete the marks. For larger ones:

```bash
git config --global merge.tool vimdiff
git mergetool
```

You see three windows at the top, your version (LOCAL), the common older version (BASE) and the other side (REMOTE), and the result below. Work in the lower window. `:diffget LOCAL` or `:diffget REMOTE` takes one side for the difference under the cursor. Then `:wqa`. Leaving with `:cq` tells Git that the file is not solved.

> After a merge tool, always read the whole result once and run the tests. Two changes can each be right and still not fit together.

### Exercise

Your connection broke while you edited `app.conf` on a server. You connect again and open the file. Describe the steps until you work as before without losing anything.

### Solution

First I make sure that no other session has the file open. The message shows a process ID, and `ps -p ID` tells whether it lives. If it is dead, I choose `R` to recover. Then I save the text with `:w app.recovered`, open the original beside it with `:vert diffsplit app.conf`, and take over what I need. After saving, I delete `.app.conf.swp`. Next time I work inside `tmux`, so that a broken connection does not end the editor.

### Key points

- Use `sudoedit` for protected files, so that the editor does not run as root.
- A swap file message means that the file is open elsewhere or that a session died, so read it before you answer.
- `vim -d` compares files, with `]c`, `do` and `dp`.
- For huge files use `less`, `grep` and `sed`, or start Vim without settings.

### Questions

Question: Vim warns about an existing swap file. What does it mean, and what do you do?
Answer: Either the file is open in another session, or a session ended without closing it. The message shows whether the process still runs. If it does, I go to that session. If not, I recover the changes, compare them with the file, save, and delete the swap file.

Question: Why is `sudoedit file` better than `sudo vim file`?
Answer: With `sudo vim`, the editor and all its plugins run as root, and from inside it any shell command does too. `sudoedit` runs the editor with my own rights on a copy and only writes the result back as root. My own settings are used as well.

Question: How do you solve a merge conflict in Vim?
Answer: For a small one I search for the conflict marks, edit the text and remove them. For larger ones I run `git mergetool` with vimdiff, go through the differences with `]c`, and take a side with `:diffget` or write a combination. At the end I read the result and run the tests.

## Project: cleaning up a real file step by step
Now everything comes together. You take a messy file and turn it into clean code, with a small number of keys, and you see how an experienced user thinks: what is the largest step that does the job?

### The starting point

A colleague sends settings from an old system. Save this as `settings.txt`:

```text
; exported by hand
MAX_USERS = 50
TIMEOUT_SECONDS=30


; do not change
RETRY_COUNT  =  3
DEBUG_MODE = 0

SERVER_NAME = "main"
```

The goal is a Python dictionary with lower case keys in alphabetical order:

```text
SETTINGS = {
    "debug_mode": 0,
    "max_users": 50,
    "retry_count": 3,
    "server_name": "main",
    "timeout_seconds": 30,
}
```

### Step 1: remove what is not needed

```vim
:g/^;/d
:g/^$/d
```

All lines with comments and all empty lines go. `:v/=/d` would do both at once: delete every line without an equal sign. Look for such a shorter description, but check that it means the same.

### Step 2: make the lines equal

The spaces around `=` differ. One substitution turns each line into its final form:

```vim
:%s/\v^(\w+)\s*\=\s*(.*)$/    "\L\1\E": \2,/
```

Read it slowly. `^(\w+)` is the name, `\s*\=\s*` the equal sign with any spaces, and `(.*)$` the value. In very magic mode, `=` means "zero or one", so it needs a backslash to be a plain sign. In the replacement, four spaces come first, then a quote, and then the name. `\L` turns everything after it into lower case, until `\E` ends that. After the value comes a comma.

If you cannot write this in one go, take three small commands: one for the spaces, one for the quotes, and `gu` for lower case. Three simple steps that work are better than a clever one that you debug for ten minutes.

### Step 3: sort

```vim
:%sort
```

All lines have the same form now, so a plain sort by text is a sort by key. This works only **because** step 2 came first. The order of steps matters.

### Step 4: the frame

```text
gg O SETTINGS = { Esc
G  o } Esc
```

If your settings indent automatically, the brace may start with spaces. Then `<<` moves it to the left.

### Step 5: check

`:%s/,$//gn` counts five lines with a comma, one for each setting. Then let the language itself check the file: save it as `settings.py` with `:w settings.py`, and run `:!python3 %` after `:e settings.py`. No output means that Python could read it.

### Looking back

You used `:g`, a substitution with groups, a sort and a few normal mode keys. By hand this would be some minutes for six lines, and with six hundred lines it would be a day, while the commands stay the same. That is the real test of a method: does it still work when the file is a hundred times longer?

Consider the other options too. A macro could do step 2, as each line needs the same edit. For a task that comes back every week, do not use the editor at all. Write a script.

### Practice plan

| Week | Take one new thing into daily use |
|---|---|
| 1 | `ciw`, `ci"`, and `.` |
| 2 | `/` and `*` for moving, Ctrl+O to come back |
| 3 | `:b` and splits |
| 4 | `:g` and `:%s` with `\v` |
| 5 | macros |
| 6 | quickfix with `:grep` and `:cfdo` |

One thing a week, used in real work, beats a day of reading.

### Exercise

The next export has a new line form: `MAX_USERS => 50 # per site`. Change step 2 so that the comment is kept at the end of the line, as in `"max_users": 50,  # per site`.

### Solution

```vim
:%s/\v^(\w+)\s*\=\>\s*(\S+)\s*(#.*)$/    "\L\1\E": \2,  \3/
```

In very magic mode, `>` means "end of a word", so it needs a backslash as well. The value is now `\S+`, a run of characters without spaces, because `.*` would also take the comment. A text value with a space in quotes would need a further case. When the forms become many, that is the sign to write a script with a real parser.

### Key points

- First remove, then make equal, then sort, and then add the frame. Each step makes the next one simple.
- Several small commands that work are better than one that nobody can read.
- Check the result with a count and with the language itself.
- If the task returns, write a script instead.

### Questions

Question: You receive a 2000 line list in a messy form and need it as code. How do you go about it in Vim?
Answer: I delete lines that I do not need with `:g`, bring the rest into one form with a substitution or a macro, sort, and add the frame. I look at the result after each step and check it by count and by compiling it. If the list will come again, I write a script.

Question: Why sort after the substitution and not before?
Answer: The substitution brings all lines into the same form, so comparing the text compares the names. Before it, different spaces or upper and lower case could change the order.

Question: What does `\L` do in a replacement?
Answer: It makes the following replacement text lower case until `\E` or the end. `\U` does the same for upper case, and `\l` and `\u` change only the next character.
