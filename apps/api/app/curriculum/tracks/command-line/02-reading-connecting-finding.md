---
title: Reading, connecting, finding and permissions
level: basic
---

## Looking inside files and making small edits
A log file with two million lines opens badly in an office program. The terminal has small tools that show just the part you need, and they open a huge file as fast as a tiny one, because they do not load all of it.

### Tools for reading

| Command | Shows |
|---|---|
| `cat file` | the whole file at once |
| `less file` | one page at a time, with search |
| `head -n 20 file` | the first 20 lines |
| `tail -n 20 file` | the last 20 lines |
| `tail -f file` | the end, and new lines as they arrive |
| `wc -l file` | the number of lines |
| `file name` | what kind of data the file holds |

Use `cat` for short files only. For anything longer use `less`. It is the same viewer that `man` uses, so you already know its keys: Space goes on, `b` goes back, `/word` searches, `n` finds the next match, `G` jumps to the end, `g` to the start, and `q` leaves.

`tail -f` is how you watch a log while you try something in another window. Ctrl+C ends it.

```bash
printf 'day,sales\nmon,12\ntue,9\nwed,15\nthu,11\n' > sales.csv
wc -l < sales.csv | tr -d ' '
head -n 2 sales.csv
echo ...
tail -n 1 sales.csv
```

Output:
```text
5
day,sales
mon,12
...
thu,11
```

`printf` writes text and turns each `\n` into a line break. It is handy for making small test files. The `tr` command removes spaces that the macOS version of `wc` prints.

### Numbers, tabs and invisible characters

`cat -n` numbers the lines. When a file looks right but a program refuses it, look for characters that you cannot see. `cat -A` on Linux, or `cat -et` on macOS and Linux, shows a tab as `^I` and the end of each line as `$`. If you see `^M$`, the file was saved with Windows line endings: two characters, carriage return and line feed, instead of only a line feed. A script with such endings can fail with strange errors such as `bad interpreter`.

### Changing a file in the terminal

You will often use your usual editor. `code notes.txt` or a similar command opens a graphical one from the terminal. On a server, or in the middle of a Git command, you need an editor that runs **inside** the terminal. The easiest is `nano`:

1. `nano notes.txt` opens or creates the file. Type as usual.
2. Ctrl+O, then Enter, saves it. The names of the keys are at the bottom, where `^` means Ctrl.
3. Ctrl+X leaves. If there are unsaved changes, it asks.
4. Ctrl+W searches.

If you land in an editor where typing does strange things, it is probably Vim. Press Escape, type `:q!` and press Enter to leave without saving.

Programs that need text from you, such as Git, start the editor named in the variable `EDITOR`. The next chapter shows how to set it.

### Comparing two files

`diff old new` prints the lines that differ, and `diff -u` prints them in the form that you know from code review, with `-` for removed and `+` for added lines.

```bash
printf 'port=80\nhost=a\n' > old.conf
printf 'port=8080\nhost=a\n' > new.conf
diff old.conf new.conf
```

Output:
```text
1c1
< port=80
---
> port=8080
```

`1c1` means that line 1 was changed. `<` marks the line from the first file and `>` the one from the second. If the files are equal, `diff` prints nothing and ends with status 0, which makes it useful in scripts.

### Exercise

Create a file `n.txt` with the numbers 1 to 100, one per line, with `seq 1 100 > n.txt`. Print only the lines 41 to 43.

### Solution

```bash
seq 1 100 > n.txt
head -n 43 n.txt | tail -n 3
```

Output:
```text
41
42
43
```

`head` keeps the first 43 lines, and the sign `|` hands them to `tail`, which keeps the last three. The next lesson explains this sign. `sed -n '41,43p' n.txt` does the same with one tool.

### Key points

- `less` for long files, `head` and `tail` for the ends, and `tail -f` for a growing log.
- The keys of `less` also work in manual pages.
- `cat -et` shows tabs and Windows line endings that you cannot see otherwise.
- In `nano`, Ctrl+O saves and Ctrl+X leaves.

### Questions

Question: How do you look at the newest entries of a 10 GB log file on a server?
Answer: With `tail -n 100` for the last lines, `tail -f` to follow new ones, or `less` and then `G` to jump to the end. All of them read only the needed part. `cat` or an ordinary editor would try to go through the whole file.

Question: A shell script copied from a Windows computer fails with `bad interpreter`. What is the likely cause?
Answer: The file has Windows line endings, so the first line ends with an invisible carriage return and the system looks for a program with that character in its name. I can see it with `cat -et` and fix it with `dos2unix`, or by saving the file with Unix line endings.

Question: What is `tail -f` used for?
Answer: It keeps the file open and prints new lines as they are added. I use it to watch a log while I repeat an action, and I stop it with Ctrl+C.

## Connecting commands with pipes and files
The tools of the command line are small on purpose. Their power comes from the fact that the output of one can become the input of the next. With ten tools and one sign, you can answer questions for which no program exists.

### Three streams

Each program starts with three open channels of text:

- **standard input**, number 0: what it reads, normally your keyboard,
- **standard output**, number 1: its result, normally your screen,
- **standard error**, number 2: messages and errors, normally also your screen.

The shell can connect these channels to something else before the program starts. The program does not notice.

| Sign | Effect |
|---|---|
| `a \| b` | output of `a` becomes input of `b` |
| `> file` | write output to the file, replacing its content |
| `>> file` | add output to the end |
| `< file` | read input from the file |
| `2> file` | write errors to the file |
| `> file 2>&1` | write both to the file |

> `>` empties the target file **before** the command runs. So `sort names.txt > names.txt` gives you an empty file. Write to a new name, and then rename it.

### Building a pipeline

A question: which page was asked for most often? The log has one line per request. Build the answer step by step and look at the result after each step. That is how everyone does it.

```bash
printf '%s\n' /home /cart /home /help /home /cart > pages.log
sort pages.log | uniq -c | sort -rn | head -n 2
```

Output:
```text
      3 /home
      2 /cart
```

1. `sort` puts equal lines next to each other.
2. `uniq -c` joins equal neighbors and writes how many there were. It looks only at neighbors, so it needs the `sort` before it.
3. `sort -rn` sorts by number, largest first.
4. `head -n 2` keeps two lines.

This group of four answers "what are the most common ..." for any list. Learn it by heart.

### A small set of text tools

| Tool | Job | Example |
|---|---|---|
| `grep` | keep lines with a pattern | `grep ERROR app.log` |
| `sort` | sort lines | `sort -n numbers.txt` |
| `uniq` | join equal neighbors | `uniq -c` |
| `cut` | take a column | `cut -d, -f2 data.csv` |
| `tr` | replace or delete characters | `tr a-z A-Z` |
| `wc` | count lines, words, bytes | `wc -l` |
| `tee` | write to a file and also pass on | `make \| tee build.log` |

`cut -d, -f2` splits each line at the comma and prints the second field. It knows nothing about quotes, so it is right only for simple CSV files.

```bash
cat > orders.csv <<'END'
id,city,total
1,Oslo,40
2,Pune,25
3,Oslo,10
END
tail -n +2 orders.csv | cut -d, -f2 | sort | uniq -c | sort -rn
```

Output:
```text
      2 Oslo
      1 Pune
```

The first command writes the lines up to `END` into a file. `tail -n +2` starts at line 2 and so leaves out the header.

### Errors take another way

A pipe carries only standard output. Error messages still go to the screen, and that is good: they do not mix with your data. When you want to search in errors too, join the two channels with `2>&1`:

```bash
ls missing 2>&1 | grep -c "No such file"
```

Output:
```text
1
```

When you do not want to see the errors, send them to `/dev/null`, a special file that forgets everything: `command 2> /dev/null`. Do this only when you know which errors you are hiding.

### In PowerShell

The signs `|`, `>` and `>>` exist there as well. The large difference is that a PowerShell pipe carries **objects** with named properties and not lines of text. So you write `Sort-Object Length` where the Unix way would cut out a column first.

### Exercise

The file `logins.txt` has one name per line: `ana`, `ben`, `ana`, `cy`, `ana`, `ben`. Write how many **different** names there are into the file `count.txt`, and print that file.

### Solution

```bash
printf '%s\n' ana ben ana cy ana ben > logins.txt
sort logins.txt | uniq | wc -l | tr -d ' ' > count.txt
cat count.txt
```

Output:
```text
3
```

`sort -u` does the work of `sort | uniq` in one step. Both are correct.

### Key points

- A pipe connects the output of one program to the input of the next.
- `>` replaces a file and `>>` adds to it, and `>` empties the file before the command reads anything.
- `sort | uniq -c | sort -rn | head` gives the most common lines.
- Errors use their own channel, and `2>&1` joins it to the output.

### Questions

Question: Why does `uniq` need sorted input?
Answer: It compares each line only with the one before it. Equal lines that are not next to each other are counted separately. Sorting first brings them together.

Question: You ran `sort data.txt > data.txt` and the file is empty. Why?
Answer: The shell opens and empties the target file before it starts `sort`, so `sort` reads an empty file. Write to a temporary name and rename it afterwards, or use `sort -o data.txt data.txt`, which reads everything first.

Question: How do you save the output and the errors of a build to one file and still see them on the screen?
Answer: `make 2>&1 | tee build.log`. `2>&1` sends the errors into the same channel as the output, and `tee` writes what it reads to the file and to the screen.

## Finding files and text inside files
"Where did I save that file?" and "Where in this project is this word used?" are two different questions with two different tools. `find` looks at names, sizes and dates. `grep` looks at content.

### find: files by their properties

`find` takes a place to start and then conditions. It goes through all folders below that place.

```bash
mkdir -p site/css site/img
touch site/index.html site/css/main.css site/img/logo.PNG
find site -type f -name "*.css"
find site -type f -iname "*.png"
find site -type d | sort
```

Output:
```text
site/css/main.css
site/img/logo.PNG
site
site/css
site/img
```

| Condition | Meaning |
|---|---|
| `-name "*.css"` | the name fits the pattern |
| `-iname` | the same, ignoring case |
| `-type f` or `-type d` | only files, or only folders |
| `-size +100M` | larger than 100 megabytes |
| `-mtime -7` | changed in the last 7 days |
| `-maxdepth 2` | at most two levels down |
| `-not -path "*/node_modules/*"` | leave out this folder |

Always put the pattern in quotes. Without them the shell replaces the star with matching names from the current folder, and `find` gets something else than you wrote.

Two endings do something with the result. `-delete` removes the files, and `-exec command {} +` starts a command with all the names in place of `{}`. Run the search without the ending first, and read the list.

### grep: lines by their content

```bash
mkdir -p app/lib
printf 'timeout = 30\nretries = 2\n' > app/main.conf
printf '# old Timeout\nTimeout = 10\n' > app/lib/extra.conf
grep -rn "timeout" app
grep -rin "timeout" app | sort
grep -rl "retries" app
```

Output:
```text
app/main.conf:1:timeout = 30
app/lib/extra.conf:1:# old Timeout
app/lib/extra.conf:2:Timeout = 10
app/main.conf:1:timeout = 30
app/main.conf
```

`-r` searches folders, `-n` prints line numbers and `-i` ignores case. `-l` prints only the names of files with a match. More that you will need: `-v` prints the lines that do **not** match, `-w` matches whole words, `-c` counts, and `-C 2` adds two lines of context around each match.

The pattern is a **regular expression**, a small language for text. Four signs go a long way: `^` is the start of a line, `$` the end, `.` any one character, and `.*` any text. So `grep "^#"` finds lines that begin with `#`. To search for a text with special signs exactly as it is, use `grep -F "price[0]"`.

> A pattern for `find -name` and a pattern for `grep` are two languages. In the first, `*` means any text. In the second, it means "the thing before it, any number of times".

### Faster tools for code

Two newer programs are common on developer machines. You must install them.

- `rg` (ripgrep) searches text like `grep -rn`, but it is much faster on large folders and leaves out what `.gitignore` names. `rg timeout` is a full command. `rg -t py timeout` searches Python files only.
- `fd` finds files by a part of the name: `fd main`. On some Linux systems it is called `fdfind`.

Inside a Git repository, `git grep word` is also fast and searches only files that Git follows. Learn `find` and `grep` as well, because they exist on almost every server.

On Windows, PowerShell has `Get-ChildItem -Recurse -Filter *.css` for files and `Select-String -Path *.log -Pattern error` for text.

### Large files

```bash
du -sh *
du -h -d 1 . | sort -h | tail -n 5
```

`du` measures how much space folders use. The second line shows the largest folders one level down, with the biggest last. This is the first step when a disk is full.

### Exercise

Create a folder `proj` with `a.py` containing `# TODO test`, `b.py` containing `x = 1`, and `c.txt` containing `TODO buy milk`. List only the **Python** files that contain `TODO`.

### Solution

```bash
mkdir proj
echo "# TODO test" > proj/a.py
echo "x = 1" > proj/b.py
echo "TODO buy milk" > proj/c.txt
grep -rl --include="*.py" "TODO" proj
```

Output:
```text
proj/a.py
```

`--include` limits a recursive `grep` to names that fit. With ripgrep it would be `rg -l -t py TODO proj`.

### Key points

- `find` searches by name, type, size and date, and `grep` searches inside files.
- Quote the pattern of `find`, so that the shell does not expand it.
- `grep -rn word folder` is the everyday search, with `-i`, `-w`, `-l` and `-v` as variations.
- Run a `find` without `-delete` first and read the list.

### Questions

Question: Why should the pattern in `find . -name "*.py"` be in quotes?
Answer: Without quotes the shell expands the star to the matching names in the current folder before `find` starts. Then `find` looks for those names only, or fails when there are several.

Question: How do you find all files in a project that mention an old function name?
Answer: `grep -rnw old_name src` prints each file, line number and line, matching the whole word only. In a repository I would use `git grep -nw old_name` or `rg -w old_name`, which skip build output.

Question: A disk is nearly full. Which two commands do you start with?
Answer: `df -h` shows which disk is full. Then `du -h -d 1` on that disk, sorted with `sort -h`, shows which folder is large, and I repeat it one level deeper. `find -size +500M` lists single large files.

## Permissions, sudo and packed files
Two things stop beginners again and again: `Permission denied`, and a downloaded file named `something.tar.gz`. Both are easy once you have seen them explained.

### Who may do what

On macOS and Linux, each file has an owner and a group, and three sets of rights: for the **owner**, for the **group**, and for **others**. Each set can hold three letters:

| Letter | On a file | On a folder |
|---|---|---|
| `r` | read the content | list the names |
| `w` | change the content | add and delete names |
| `x` | run it as a program | go in and reach what is inside |

`ls -l` shows them in the first column. In `-rwxr-xr--`, the owner may do everything, the group may read and run, and others may only read.

```bash
echo 'echo "it runs"' > hello.sh
chmod 644 hello.sh
ls -l hello.sh | cut -c 1-10
chmod u+x hello.sh
ls -l hello.sh | cut -c 1-10
./hello.sh
```

Output:
```text
-rw-r--r--
-rwxr--r--
it runs
```

`chmod` changes the rights. You can write letters, where `u+x` means "for the owner (user), add x". Or you write three digits, one for each set, where `r` counts 4, `w` 2 and `x` 1. So 6 is read and write, 7 is everything, and `644` is the usual value for a text file. `755` is usual for programs and folders.

There is a surprise in the table. To delete a file, you need `w` on its **folder**, not on the file, because deleting changes the list of names.

### Permission denied

Do not answer this message with `sudo` or `chmod 777` at once. Ask which of the cases you have:

1. You want to run your own script, and it has no `x`. Use `chmod u+x script.sh`, or start it with `bash script.sh`.
2. The file belongs to somebody else. `ls -l` and `whoami` show it. Perhaps you should not change it.
3. It is a system folder, such as `/etc`. Then you need administrator rights on purpose.
4. You once ran a tool with `sudo` in your project, and now files there belong to the administrator. Repair it with `sudo chown -R "$(whoami)" folder`, and do not run that tool with `sudo` again.

`chmod 777` gives everyone the right to change the file. It hides the real cause and opens a hole.

### What sudo does

The administrator account of macOS and Linux is named **root**, and it may do everything. `sudo command` runs one command as root, after asking for your own password. Whether you are allowed to is set by the owner of the machine. Read a `sudo` line twice before you press Enter. There is nobody behind it who stops you.

A small trap: `sudo echo "x" > /etc/file` still fails. The shell opens the file for `>`, and your shell is not root. Write `echo "x" | sudo tee /etc/file`.

### Packed files

An **archive** puts many files into one. **Compression** makes a file smaller. A `.zip` does both. On Unix, `tar` makes the archive and `gzip` or another tool compresses it, which gives `.tar.gz` or `.tgz`.

| Task | Command |
|---|---|
| look inside | `tar -tf a.tar.gz` |
| unpack here | `tar -xf a.tar.gz` |
| unpack into a folder | `tar -xf a.tar.gz -C target` |
| pack a folder | `tar -czf a.tar.gz folder` |
| zip: look, unpack, pack | `unzip -l a.zip`, `unzip a.zip`, `zip -r a.zip folder` |

The letters mean create (`c`), extract (`x`), list (`t`), gzip (`z`), and "the file name follows" (`f`), so `f` must be the last letter before the name.

```bash
mkdir -p site/css
echo "body {}" > site/css/main.css
tar -czf site.tar.gz site
mkdir copy
tar -xf site.tar.gz -C copy
cat copy/site/css/main.css
```

Output:
```text
body {}
```

Look inside an unknown archive before you unpack it. Some have no folder of their own and spread a hundred files over the place where you are. Unpack such a file in a new, empty folder.

### Exercise

You download `tool.tar.gz`, which holds a program `run.sh`. Unpack it into a new folder `tool`, and make the program runnable for you only. Build the test archive yourself.

### Solution

```bash
echo 'echo "tool started"' > run.sh
tar -czf tool.tar.gz run.sh
rm run.sh

mkdir tool
tar -xf tool.tar.gz -C tool
chmod 700 tool/run.sh
./tool/run.sh
```

Output:
```text
tool started
```

`700` gives the owner all three rights and everyone else none. The archive has no folder of its own, so `-C tool` keeps the place clean.

### Key points

- Rights are read, write and execute, for the owner, the group and others.
- Find out the reason for `Permission denied` before you use `sudo`, and never answer it with `chmod 777`.
- `sudo` runs one command as root, but the shell's own `>` still runs as you.
- `tar -tf` looks inside, `-xf` unpacks and `-czf` packs.

### Questions

Question: What does the execute right mean on a folder?
Answer: It allows you to enter the folder and to reach files in it by name. Without it, even a readable file inside cannot be opened. Listing the names needs the read right.

Question: You can delete a file that you are not allowed to change. How is that possible?
Answer: Deleting changes the folder that holds the name and not the file. If you have write and execute rights on the folder, you may remove names from it. Special folders such as `/tmp` have an extra bit that limits this to the owner.

Question: A colleague fixes a permission error with `chmod -R 777`. What do you say?
Answer: Now every user and every hacked program on the machine can change these files. I would look at who owns the files and which user the program runs as, and then give exactly that user or group the right it needs.
