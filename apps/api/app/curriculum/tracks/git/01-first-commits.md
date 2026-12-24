---
title: First commits
level: basic
---

## What Git does and your first commit
You work on a project for weeks. One day something breaks, and you want to see what you changed since Monday, or go back to the version that worked. Copies such as `project-final-2` do not answer this. **Git** does. It stores the states of a folder over time, with who changed what, when and why, and it lets several people work on the same files.

### The main ideas

A **repository** is a folder whose history Git keeps. The history lives in a hidden subfolder named `.git`. A **commit** is one stored state of all files, a snapshot, with an author, a date, a message and a link to the commit before it. So the commits form a chain that you can walk back.

Git is **distributed**: every copy of a repository holds the whole history. You can commit, compare and search without a network. A server such as a hosting service is only one more copy that everyone agrees to use.

### Setting up

After installing Git, tell it who you are. This is written into every commit you make.

```bash
git config --global user.name "Sam Example"
git config --global user.email "sam@example.com"
git config --global init.defaultBranch main
git config --global core.editor "nano"
git config --list --show-origin
```

`--global` writes into `~/.gitconfig` and holds for all your projects. Without it, a setting counts only for the current repository. `init.defaultBranch` is the name of the first line of work, and most teams use `main`. The last command shows each value and the file it comes from. `git help commit` opens the manual for a command, and `git commit -h` prints a short list of options.

### The first commit

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com

echo "# Shop" > README.md
git status --short
git add README.md
git status --short
git commit -q -m "Add a README"
git status --short
git log --format='%an: %s'
```

Output:
```text
?? README.md
A  README.md
Sam: Add a README
```

The first three lines appear in most examples of this course. They make a new repository with fixed settings, so that you get the same output, whatever your own settings are. In your own projects you need only `git init`.

Step by step:

1. `git init` creates the folder `.git`. From now on, this folder is a repository.
2. `git status --short` shows `??`, which means: Git sees this file but does not follow it yet. It is **untracked**.
3. `git add` marks the file for the next commit. `A` means added.
4. `git commit -m` stores the snapshot with a message. Afterwards, the status is empty, because nothing differs from the last commit.
5. `git log` shows the history.

### What a commit is called

Each commit gets an id, a long hexadecimal number such as `aca22fb0c1...`. It is computed from the content of the commit, so two different commits never share an id in practice. You usually write only the first seven or more characters. `HEAD` is a name for the commit you are standing on.

### Good messages

A message should say what changes and why, for a reader who does not know you. The common form:

```text
Reject orders without an address

The payment step crashed later with an unclear error. We now check
the address first and tell the customer what is missing.
```

- The first line has about 50 characters, no period, and reads like an order: "Add", "Fix", "Remove". It should complete the sentence "If applied, this commit will ...".
- Then an empty line, and then the reason. What changed is visible in the code. Why it changed is not.

`git commit` without `-m` opens your editor, which is better for longer messages. Messages such as "fix" or "changes" help nobody, not even you after a month.

### How large should a commit be?

One commit, one idea. Renaming a function and fixing a mistake are two commits. Small commits can be read, taken back and searched one by one. Each of them should leave the project in a working state.

### Exercise

Create a repository `notes` with two commits: first a file `ideas.txt` with one line, then a second line in the same file. Print the messages, oldest first.

### Solution

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main notes && cd notes
git config user.name "Sam" && git config user.email sam@example.com

echo "learn git" > ideas.txt
git add ideas.txt
git commit -q -m "Start a list of ideas"
echo "write a tool" >> ideas.txt
git add ideas.txt
git commit -q -m "Add the tool idea"
git log --reverse --format='%s'
```

Output:
```text
Start a list of ideas
Add the tool idea
```

The second `git add` is needed. Git does not take over later changes by itself, and the next lesson explains why.

### Key points

- A repository is a folder with a hidden `.git` folder that holds the whole history.
- A commit is a snapshot of all files with author, date, message and a link to its parent.
- `git add` chooses, and `git commit` stores.
- Write one idea per commit and a message that says why.

### Questions

Question: What does it mean that Git is distributed?
Answer: Every clone contains the full history, not only the current files. So you can commit, compare and create branches without a network, and any clone can replace a lost server. The central server is an agreement of the team and not a technical need.

Question: What is stored in a commit?
Answer: A snapshot of all tracked files, the author and the committer with dates, the message, and the ids of the parent commits. The id of the commit is computed from all of this.

Question: What makes a good commit message?
Answer: A short first line in the form of an order that says what the commit does, an empty line, and then the reason and anything a reader could not see in the code. "Fix bug" is not enough, because it does not say which one or why the change is right.

## The staging area
New users ask why they must type `git add` before every commit. The answer is the **staging area**, also called the **index**: a place between your files and the history, where you put the next commit together.

### Three places

```text
working tree   --git add-->   staging area   --git commit-->   history
 your files                    next commit                      snapshots
```

- The **working tree** is the folder with the files you edit.
- The **staging area** holds the content of the next commit.
- The **history** holds the finished commits.

`git add` copies the **current content** of a file into the staging area. If you edit the file again afterwards, the new edit is not staged:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com

echo "price=10" > app.conf
git add app.conf && git commit -q -m "Add settings"
echo "price=12" > app.conf
git add app.conf
echo "price=99" > app.conf
git status --short
git commit -q -m "Raise the price"
git show HEAD:app.conf
cat app.conf
```

Output:
```text
MM app.conf
price=12
price=99
```

The two letters of the short status are two columns. The first says how the staging area differs from the last commit. The second says how your file differs from the staging area. `MM` means both. The commit holds 12, because that was the staged content. `git show HEAD:app.conf` prints the file as it is in the last commit.

### Why this is useful

You have fixed a bug and, on the way, renamed a variable in another file. With the staging area, you make two clean commits out of it: add one file, commit, add the other, commit.

You can even choose parts **within** a file. `git add -p` shows each changed piece, called a **hunk**, and asks:

```text
(1/2) Stage this hunk [y,n,q,a,d,j,J,g,/,e,?]?
```

`y` takes it, `n` leaves it out, `s` splits it into smaller pieces, `e` lets you edit it, and `q` stops. Working this way is also a last review of your own changes. You will often find a forgotten debug line.

### Adding several files

| Command | Stages |
|---|---|
| `git add file.txt` | this file |
| `git add src/` | everything below a directory |
| `git add -A` | all changes in the repository, also deleted and new files |
| `git add .` | the same from the current directory down |
| `git add -u` | only files that Git already tracks |
| `git add -p` | pieces that you choose |

`git commit -a` stages all changes of tracked files and commits in one step. New files are **not** included. `git commit -am "message"` is quick for small things, but it takes everything, so look at the status first.

> `git add .` in a hurry is how passwords, large files and build results get into the history. Read `git status` before each commit.

### Taking something out again

`git restore --staged file` removes a file from the staging area. Your edit stays in the working tree. `git status` prints this hint too, so you do not need to remember it.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo one > a.txt && echo two > b.txt
git add . && git commit -q -m "Start"

echo more >> a.txt
echo more >> b.txt
git add -A
git restore --staged b.txt
git status --short
git commit -q -m "Extend a"
git status --short
```

Output:
```text
M  a.txt
 M b.txt
 M b.txt
```

Look at the position of the `M`. In the first column, the change is staged. In the second, it is only in your working tree. The commit took `a.txt` and left `b.txt` alone.

### The life of a file

A file is either **untracked** (Git has never been told about it) or **tracked**. A tracked file is unchanged, changed, or staged. A new file stays untracked until the first `git add`, and until then no Git command can bring it back if you delete it. That is worth knowing: Git protects what you have committed, not what lies in the folder.

### Exercise

You changed `login.py` and `style.css`, and you created `debug.log`. Only the login fix should be committed now. Which commands do you use, and what does `git status --short` show afterwards?

### Solution

```bash
git add login.py
git diff --staged
git commit -m "Fix the login for names with spaces"
git status --short
```

Afterwards the status shows ` M style.css` and `?? debug.log`. The second line of the solution is a check of exactly what will be committed. `debug.log` should be ignored, which a later lesson shows.

### Key points

- `git add` copies the current content of a file into the next commit, and later edits need another add.
- The short status has two columns: staged on the left, not staged on the right.
- `git add -p` splits the changes of one file into several commits.
- `git restore --staged` takes a file out of the next commit without losing the edit.

### Questions

Question: Why does Git have a staging area?
Answer: So that you decide what the next commit contains, independent of what you happened to edit. You can make several clean commits from mixed work, even from parts of one file, and check the result with `git diff --staged` before you store it.

Question: You ran `git add` and then edited the file again. What does the commit contain?
Answer: The content at the time of the add. The later edit stays in the working tree and shows as not staged. To include it, add the file again.

Question: What is the difference between `git add .` and `git commit -a`?
Answer: `git add .` stages all changes from the current directory down, also new files. `git commit -a` stages and commits changes of tracked files in the whole repository and ignores new files.

## Reading status and diffs
Before each commit you should be able to say exactly what goes into it. Two commands tell you: `git status` lists the files, and `git diff` shows the lines.

### The status

```text
$ git status
On branch main
Your branch is ahead of 'origin/main' by 1 commit.

Changes to be committed:
        modified:   cart.py

Changes not staged for commit:
        modified:   style.css

Untracked files:
        notes.txt
```

It names the branch, the relation to the server, and the three groups you know. It also prints the command that you probably need next. `git status --short --branch` gives the same in a few lines.

| Letters | Meaning |
|---|---|
| `??` | not tracked |
| `A ` | new and staged |
| `M ` | changed and staged |
| ` M` | changed, not staged |
| `D ` | deleted and staged |
| `R ` | renamed |
| `UU` | conflict: both sides changed it |

### Three comparisons

There are three places, so there are three useful questions:

| Command | Compares |
|---|---|
| `git diff` | your files with the staging area: what is not staged |
| `git diff --staged` | the staging area with the last commit: what will be committed |
| `git diff HEAD` | your files with the last commit: both together |

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
printf '%s\n' "tea" "rice" "salt" > list.txt
git add . && git commit -q -m "Start the list"

printf '%s\n' "tea" "brown rice" "salt" "oil" > list.txt
git diff | tail -n +5
git add list.txt
echo "not staged: $(git diff | wc -l | tr -d ' ') lines"
git diff --staged --stat
```

Output:
```text
@@ -1,3 +1,4 @@
 tea
-rice
+brown rice
 salt
+oil
not staged: 0 lines
 list.txt | 3 ++-
 1 file changed, 2 insertions(+), 1 deletion(-)
```

After `git add`, the plain `git diff` is empty. That surprises beginners, but the changes are not lost. They are staged, and `--staged` shows them.

### Reading a diff

- Lines with `-` were removed, and lines with `+` were added. A changed line shows as both.
- Lines with a space in front did not change. They help you to find the place.
- `@@ -1,3 +1,4 @@` starts a hunk. The old version is shown from line 1, 3 lines long, and the new one from line 1, 4 lines long. After the second `@@`, Git often prints the name of the function around it.
- The four lines above it, which the example cuts off, name the file and its ids.

### Useful options

- `--stat` lists the files with the number of changed lines.
- `--name-only` and `--name-status` list only names.
- `-w` ignores changes of spaces. This helps after a block was indented.
- `--word-diff` marks changed words inside a line, good for texts.
- `git diff -- path` limits the output to a file or directory. The `--` separates paths from names of branches.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "The price is 10 euro" > text.txt
git add . && git commit -q -m "Start"
echo "The price is 12 euro" > text.txt
git diff --word-diff | tail -n 1
git diff --name-status
```

Output:
```text
The price is [-10-]{+12+} euro
M	text.txt
```

### Comparing commits and branches

`git diff A B` compares any two commits: `git diff HEAD~1 HEAD` shows what the last commit changed. `git show` prints a single commit with its message and its diff.

For branches, there are two forms, and they answer different questions:

- `git diff main feature` compares the two end states. It also shows, in reverse, what others did on `main` in the meantime.
- `git diff main...feature`, with three dots, compares `feature` with the point where it left `main`. That is what the branch itself changed, and it is what a pull request shows.

### Catching mistakes before the commit

`git diff --check` reports spaces at line ends and forgotten conflict marks. Make the staged diff a fixed step: `git diff --staged`, read it as if someone else had written it, then commit. Many teams would need half of their "fix typo" commits if everyone did that.

For large changes, an editor or a tool with two columns is easier to read. `git difftool` opens the one that you have set up.

### Exercise

`git status --short` shows `MM app.py`. Which command shows what the next commit will contain, which shows the rest, and what do you do to commit everything?

### Solution

`git diff --staged` shows the content of the next commit, and `git diff` shows the edits that came after the last `git add`. To commit everything, run `git add app.py` again. Then `git diff` is empty, `git diff --staged` shows both changes together, and `git commit` stores them.

### Key points

- `git diff` shows what is not staged, and `git diff --staged` shows what will be committed.
- `-` is removed, `+` is added, and `@@` gives the line numbers.
- `main...feature` with three dots shows only what the branch changed.
- Read the staged diff before every commit.

### Questions

Question: You ran `git add`, and now `git diff` prints nothing. Where are your changes?
Answer: In the staging area. Plain `git diff` compares the working tree with the staging area, and they are equal now. `git diff --staged` compares the staging area with the last commit and shows them.

Question: What is the difference between `git diff main feature` and `git diff main...feature`?
Answer: With a space, the two end states are compared, so newer work on main appears as well. With three dots, feature is compared with the common ancestor, so you see only what was done on the feature branch.

Question: How do you see what a certain commit changed?
Answer: `git show <commit>` prints its message and its diff against its parent. With `--stat` it lists only the files, and with a path at the end it is limited to that file.

## Reading the history
The history is only useful if you can find things in it: when a line changed, what came with the last release, who knows this file. `git log` answers with the right options.

### Shapes of the log

Plain `git log` prints a lot. These forms are more useful in daily work:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
for word in "Add cart" "Fix total" "Add search"; do
  echo "$word" >> work.txt
  git add . && git commit -q -m "$word"
done
git log --format='%s (%an)'
echo "---"
git log -n 1 --stat --format='%s'
echo "---"
git log --format='%s' --grep='^Add' --reverse
```

Output:
```text
Add search (Sam)
Fix total (Sam)
Add cart (Sam)
---
Add search

 work.txt | 1 +
 1 file changed, 1 insertion(+)
---
Add cart
Add search
```

- The newest commit comes first. `--reverse` turns the order around.
- `--oneline` prints a short id and the first line of the message.
- `--graph --all` draws the branches at the side.
- `-p` adds the diff of each commit, and `--stat` only the files.
- `--format` builds your own line: `%h` is the short id, `%an` the author, `%ar` a relative date such as "3 days ago", `%ad` the date, `%s` the first line, and `%b` the rest of the message.

`git log --oneline --graph --all --decorate` is worth an alias. It shows where every branch stands. The order in which commits are printed usually follows the dates, except that a parent never comes before its child in graph mode.

### Filtering

| Option | Shows commits |
|---|---|
| `-n 5` | only the last five |
| `--author=mina` | by an author whose name or address matches |
| `--since='2 weeks ago'`, `--until=2026-01-31` | from a time range |
| `--grep=word` | with a word in the message |
| `-S 'text'` | that added or removed this text |
| `-- path` | that touched this file or directory |
| `--merges`, `--no-merges` | only merges, or no merges |
| `main..feature` | on `feature` but not on `main` |

They combine: `git log --since='1 month ago' --author=mina --oneline -- src/payment`.

`git log --follow -- new-name.py` also follows a file through a rename. Without it, the history of the path ends at the rename. Git does not store renames. It recognizes them later by similar content.

### Naming a commit

Many commands need a commit. You can write:

- its id, or the first characters of it, at least four, as long as they are unique
- a branch or a tag, such as `main` or `v1.2`
- `HEAD`, the commit you are on
- `HEAD~1`, its parent, and `HEAD~3`, three steps back

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
for n in 1 2 3; do
  echo "version $n" > app.txt
  git add . && git commit -q -m "Version $n"
done
git show HEAD~2:app.txt
git log -n 1 --format='%s' HEAD~1
git diff HEAD~2 HEAD --stat | tail -n 1
```

Output:
```text
version 1
Version 2
 1 file changed, 1 insertion(+), 1 deletion(-)
```

`git show COMMIT:path` prints an old version of a file without changing anything in your folder. That is often all you need: `git show HEAD~20:config.yaml > old.yaml`.

### Who and when for each line

`git blame file` prints for each line the commit, the author and the date of the last change. The name sounds hostile, but the purpose is to find the **reason**: with the id from the first column, `git show` gives you the message and the whole change. `git blame -L 40,60 file` limits it to some lines, and `-w` ignores changes of spaces.

`git shortlog -sn` counts commits by author. Do not use it to judge people. It measures habits and not value.

### Reading without a pager

Git sends long output to `less`. Leave it with `q`, and search with `/`. In scripts, use `git --no-pager log`. For programs, never parse the normal output, which can change. Use `--format` with your own separators, or commands made for scripts, such as `git rev-parse HEAD`.

### Exercise

Write the commands for: (a) all commits of the last week that touched `docs/`, one line each, (b) the version of `api.py` five commits ago, (c) the commits in which the text `MAX_RETRY` appeared or disappeared.

### Solution

```bash
git log --since='1 week ago' --oneline -- docs/
git show HEAD~5:api.py
git log -S 'MAX_RETRY' --oneline
```

In (c), `-S` compares the number of times the text occurs before and after each commit. So it finds where a constant was introduced and where it was removed, but not where a line with it was only moved within a file.

### Key points

- `git log --oneline --graph --all` gives the overview, and `-p` or `--stat` gives details.
- Filter by author, time, message, content (`-S`) and path (`-- path`).
- `HEAD~n` goes back n commits, and `git show COMMIT:path` prints an old version of a file.
- `git blame` leads from a line to the commit that explains it.

### Questions

Question: How do you find out when and why a certain line was changed?
Answer: `git blame` on the file gives the commit for the line, and `git show` on that id gives the message and the full change. If the last change was only formatting, I use `git blame -w` or go further back with `git log -L`.

Question: How do you see a file as it was three commits ago without changing your files?
Answer: `git show HEAD~3:path/to/file`. It prints the old content, which I can redirect to another file.

Question: What does `git log main..feature` show?
Answer: The commits that can be reached from feature but not from main. That is the work on the branch that is not merged yet.

## Ignoring, renaming and removing files
Not everything in your folder belongs in the history. Build results, downloaded packages, logs and secrets should stay out. And files that are tracked must sometimes be moved or removed in the right way.

### .gitignore

A file named `.gitignore` lists patterns. Untracked files that match are not shown and not added.

```text
# build results
/dist/
*.pyc

# packages and logs
node_modules/
*.log

# secrets
.env

# but keep this one
!example.log
```

- A pattern without a slash matches in every directory.
- A slash at the start ties it to the directory of the `.gitignore` file.
- A slash at the end means only directories.
- `*` matches anything except a slash, and `**/` any number of directories.
- `!` makes an exception. It does not help when the **parent directory** is ignored, because Git does not look inside that.
- The last matching line wins.

Commit this file, since it is useful for everyone. Things that only concern your own machine, such as the folder of your editor, belong in a personal list: `git config --global core.excludesFile ~/.gitignore_global`. `.git/info/exclude` is a third place, for one repository and only for you.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
printf '%s\n' '*.log' '/dist/' '!keep.log' > .gitignore
mkdir dist && touch app.py run.log keep.log dist/app.bin
git status --short
git check-ignore -v run.log
```

Output:
```text
?? .gitignore
?? app.py
?? keep.log
.gitignore:1:*.log	run.log
```

`git check-ignore -v` tells which line of which file is responsible. Use it whenever a file is missing in the status and you do not know why.

### The most common mistake

`.gitignore` has no effect on files that are **already tracked**. If `.env` was committed once, adding it to the list changes nothing. You must also remove it from Git, without deleting it from your disk:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "KEY=example" > .env && echo "print()" > app.py
git add . && git commit -q -m "Start"

echo ".env" > .gitignore
git rm -q --cached .env
git add .gitignore
git commit -q -m "Stop tracking the local settings"
git ls-files
ls -A | grep -v '^.git$'
```

Output:
```text
.gitignore
app.py
.env
.gitignore
app.py
```

`--cached` removes the file only from the staging area. `git ls-files` lists what is tracked, and `.env` is gone there, while the file itself is still on the disk. When your colleagues pull this commit, however, Git deletes the file in **their** folders, so warn them.

> The old commits still contain the file. If it held a real password, change that password now. Removing it from the history is a second step, and a later lesson covers it.

### Empty directories

Git stores files and not directories. An empty directory does not appear in a clone. If a program needs it, put a file into it, by habit an empty one called `.gitkeep`.

### Renaming and removing

`git mv old new` renames a file and stages the change. It is a short form for `mv`, `git rm --cached` and `git add`. If you rename with your file manager, `git add -A` leads to the same result.

Git finds a rename by comparing content. If you rename a file **and** change most of it in the same commit, it looks like a deletion and a new file, and the history of the file is harder to follow. So rename in one commit and change in the next.

`git rm file` deletes a file and stages the deletion. The old versions stay in the history, so you can always get it back:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "hello" > old.txt && git add . && git commit -q -m "Start"

git mv old.txt new.txt
git status --short
git commit -q -m "Rename the greeting"
git rm -q new.txt
git commit -q -m "Remove the greeting"
git restore --source=HEAD~1 new.txt
cat new.txt
```

Output:
```text
R  old.txt -> new.txt
hello
```

### Upper and lower case

Windows and macOS usually treat `Readme.md` and `README.md` as one file, and Linux does not. A rename that changes only the case may go unnoticed. `git mv Readme.md README.md` does it properly. Two files whose names differ only in case cannot both exist in a clone on such systems.

### What belongs in Git

Commit everything that a person writes and that is needed to build the project: source code, tests, settings without secrets, lock files of package managers, documentation. Leave out what can be generated, what is downloaded, what is large and changes often, and what is secret.

### Exercise

The folder `reports/` should be ignored, except for `reports/template.md`. Write the lines for `.gitignore`.

### Solution

```text
/reports/*
!/reports/template.md
```

`/reports/` alone would exclude the directory itself, and then the exception has no effect. With `/*`, the directory is open and only its content is ignored, so the exception works.

### Key points

- `.gitignore` acts only on untracked files, and `git rm --cached` stops tracking a file.
- `git check-ignore -v` names the rule that hides a file.
- Git stores no empty directories and recognizes renames by similar content.
- Generated files, packages and secrets stay out of the repository.

### Questions

Question: You added a file to .gitignore, but Git still shows its changes. Why?
Answer: The file is already tracked, and .gitignore only concerns untracked files. `git rm --cached file` followed by a commit stops the tracking and leaves the file on the disk.

Question: A password was committed and pushed. Is it enough to delete the file and push again?
Answer: No. The old commit still contains it, and others may have it already. The password must be changed at once. Then the history can be rewritten if necessary, and a rule in .gitignore and a secret scanner prevent the next case.

Question: How does Git track a rename?
Answer: It does not store renames. A commit only holds snapshots. When it shows a diff or a log, Git compares the content of removed and added files and calls it a rename when they are similar enough, by default 50 percent.
