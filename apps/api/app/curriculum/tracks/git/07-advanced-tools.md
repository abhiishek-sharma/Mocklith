---
title: Tools for larger projects
level: advanced
---

## Hooks: running checks automatically
You forget to run the formatter, or a password slips into a commit. A **hook** is a script that Git runs at a certain moment, and many hooks can stop the action. So a mistake is caught before it leaves your computer.

### Where they are

Hooks lie in `.git/hooks`. Each has a fixed name, must be executable and can be written in any language. Git puts examples there with the ending `.sample`, which are not active.

| Hook | Runs | A failure stops |
|---|---|---|
| `pre-commit` | before the commit is made | the commit |
| `prepare-commit-msg` | before the editor opens | the commit |
| `commit-msg` | with the finished message | the commit |
| `post-commit` | after the commit | nothing |
| `pre-rebase` | before a rebase | the rebase |
| `pre-push` | before data is sent | the push |
| `post-checkout`, `post-merge` | after a switch, after a merge | nothing |
| `pre-receive`, `update` | on the server, before a push is accepted | the push |
| `post-receive` | on the server, afterwards | nothing |

A hook that ends with a status other than 0 stops the action.

### A pre-commit hook

This one refuses a commit when an added line contains a leftover mark:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
cat > .git/hooks/pre-commit << 'END'
#!/bin/sh
if git diff --staged -U0 | grep -q '^+.*DO NOT COMMIT'; then
  echo "pre-commit: remove the marked lines first" >&2
  exit 1
fi
END
chmod +x .git/hooks/pre-commit

echo "debug = True  # DO NOT COMMIT" > app.py
git add app.py
git commit -q -m "Add the app" 2>&1 || echo "commit refused"
echo "debug = False" > app.py
git add app.py
git commit -q -m "Add the app" && git log --format='%s'
```

Output:
```text
pre-commit: remove the marked lines first
commit refused
Add the app
```

The hook looks at `git diff --staged` and not at the files in the folder. That is important, because the commit contains what is staged. A hook that checks the file itself can approve something else than what is committed.

### Checking the message

`commit-msg` receives the name of the file with the message as its first argument:

```bash
#!/bin/sh
first=$(head -n 1 "$1")
if [ "${#first}" -gt 72 ]; then
  echo "the first line has ${#first} characters, at most 72 are allowed" >&2
  exit 1
fi
```

Some teams demand a form such as `fix: handle empty carts` (the "conventional commits" style), from which tools create the next version number and the list of changes.

### Sharing hooks with the team

`.git/hooks` is not part of the repository, for a good reason: otherwise cloning a foreign project could run foreign code. To share hooks, put them in a normal folder and have everyone turn them on once:

```bash
mkdir -p .githooks
git config core.hooksPath .githooks
```

Many teams use a tool such as `pre-commit` or `husky`, which installs hooks from a settings file. It takes care of versions, runs checks only on changed files, and works on all systems.

### What belongs in a hook?

Keep it fast. A `pre-commit` hook that takes more than a few seconds will be bypassed, since `git commit --no-verify` skips it. Good in `pre-commit`: formatting, a quick linter and a search for secrets, all only for staged files. Good in `pre-push`: the quick tests. Everything long belongs in the CI.

And the most important point: **local hooks are help and not control.** Everyone can skip them or not install them. Rules that must hold need a check on the server: the CI with a protected branch, or a `pre-receive` hook on your own server.

### Server hooks

`pre-receive` runs on the server and reads one line for each reference that is pushed: old id, new id, name. This script forbids deleting or rewriting `main`:

```bash
#!/bin/sh
while read old new ref; do
  [ "$ref" = "refs/heads/main" ] || continue
  case $new in *[!0]*) ;; *) echo "main cannot be deleted" >&2; exit 1 ;; esac
  case $old in *[!0]*) ;; *) continue ;; esac
  if ! git merge-base --is-ancestor "$old" "$new"; then
    echo "main cannot be rewritten" >&2
    exit 1
  fi
done
```

An id of only zeros means "does not exist": as the new id it is a deletion, and as the old id a new branch. On hosting platforms you use their branch rules for this.

### Exercise

Write a `pre-push` hook that asks for nothing but refuses a direct push to `main`. The hook reads lines with four words: local reference, local id, remote reference, remote id.

### Solution

```bash
#!/bin/sh
while read local_ref local_id remote_ref remote_id; do
  if [ "$remote_ref" = "refs/heads/main" ]; then
    echo "please push a branch and open a pull request" >&2
    exit 1
  fi
done
exit 0
```

It checks the **remote** name, because `git push origin work:main` also writes to `main`. It protects against habit only. The real rule must be on the server.

### Key points

- A hook is an executable script with a fixed name, and a non-zero status stops the action.
- A `pre-commit` hook must check the staged content and not the files in the folder.
- Hooks are not cloned, so share them with `core.hooksPath` or a tool.
- Local hooks can be skipped, so binding rules belong on the server.

### Questions

Question: Can you enforce a team rule with a pre-commit hook?
Answer: No. Hooks are local, are not copied by a clone, and can be skipped with `--no-verify`. They give quick feedback. A rule is enforced on the server, by required CI checks, branch protection or a server hook.

Question: Why is it a mistake if a pre-commit hook runs the linter on the files in the working tree?
Answer: The commit takes the staged version, which can differ from the file on the disk, for example after `git add -p`. The hook could then pass although the commit contains the error, or the other way round. It should check the staged content.

Question: What is the difference between pre-receive and pre-push?
Answer: `pre-push` runs on the developer's computer before data is sent and can be skipped. `pre-receive` runs on the server before the references are changed and holds for everyone.

## Submodules and subtrees
Your project needs a library that lives in another repository. If a package manager can deliver it, use that. When it cannot, for example for code that you change along with your own, Git offers two ways to put one repository into another.

### Submodules: a pinned pointer

A **submodule** is a folder that is a repository of its own. Your project stores only **which commit** of it belongs to the current state, plus its address in the file `.gitmodules`.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
allow="-c protocol.file.allow=always"
who() { git config user.name Sam && git config user.email sam@example.com; }
git init -q -b main lib && cd lib && who
echo "v1" > lib.txt && git add . && git commit -q -m "Library v1"
cd .. && git init -q -b main app && cd app && who

git $allow submodule --quiet add ../lib vendor/lib 2> /dev/null
git commit -q -m "Add the library"
cat .gitmodules
git ls-files --stage vendor/lib | cut -c1-6
cat vendor/lib/lib.txt
```

Output:
```text
[submodule "vendor/lib"]
	path = vendor/lib
	url = ../lib
160000
v1
```

The mode `160000` marks a pointer to a commit. The files of the library are **not** in your repository. (`protocol.file.allow` is only needed because the example uses a folder in place of a server. Git forbids that for submodules by default, for safety.)

### Daily work with submodules

| Task | Command |
|---|---|
| Clone with everything | `git clone --recurse-submodules URL` |
| Fetch them after a normal clone | `git submodule update --init --recursive` |
| Follow the pointers after a pull | `git submodule update --init --recursive` |
| Go to the newest version of the library | `git submodule update --remote vendor/lib` |
| See the state | `git submodule status` |
| Remove one | `git rm vendor/lib` |

`git config --global submodule.recurse true` makes `pull`, `switch` and others update them by themselves.

To raise the version of the library, move the submodule to the new commit and commit the **new pointer** in your project:

```bash
cd vendor/lib && git fetch && git switch --detach v2.0
cd ../..
git add vendor/lib
git commit -m "Update the library to v2.0"
```

### What goes wrong

- **The folder is empty after a clone.** Nobody ran `update --init`. The build fails with a missing file. This is by far the most frequent question.
- **A detached HEAD.** `submodule update` checks out a commit and no branch. If you commit there without creating a branch, the next update leaves your work behind. Create a branch first.
- **The pointer leads nowhere.** You committed in the library, committed the pointer in the project, and pushed only the project. The others get "reference is not a tree". `git push --recurse-submodules=check` stops such a push.
- **An old pointer comes back.** `git commit -a` after a pull without an update records the old version again. Look at `git status` for "modified: vendor/lib (new commits)".

### Subtrees: a real copy

With `git subtree`, the files of the library become **part** of your repository, including its history or as one joined commit.

```bash
git subtree add --prefix=vendor/lib https://example.com/lib.git main --squash
git subtree pull --prefix=vendor/lib https://example.com/lib.git main --squash
git subtree push --prefix=vendor/lib https://example.com/lib.git my-change
```

A colleague who clones notices nothing. No extra steps are needed. The price: the repository grows, updates are a merge, and whoever sends changes back must know the command. `git subtree` comes with Git, but some systems put it into a package of its own.

### Comparison

| Question | Submodule | Subtree | Package manager |
|---|---|---|---|
| Extra step after a clone | yes | no | yes, but everyone knows it |
| Size of your repository | small | grows | small |
| Version fixed | exact commit | the state you merged | version in the lock file |
| Change the library yourself | good, in its own repository | possible, sending back is harder | in its own project |
| Access rights separate | yes | no | yes |

My order when choosing: a package first. If both parts always change together, put them into **one** repository, since two were a mistake then. A submodule fits when you need exact versions of large foreign code that you rarely touch, for example in firmware or games. A subtree fits when you want a copy with little change and simple clones.

### Exercise

After `git pull`, `git status` shows `modified: vendor/lib (new commits)`, although you did nothing there. What happened, and what is the right step?

### Solution

A colleague raised the version, so the pointer in the project has changed. Your folder still has the old commit checked out. Git compares both and reports the difference. Run `git submodule update --init --recursive`, and the message disappears. If you ran `git commit -am` now, you would set the version back to the old one, without wanting it.

### Key points

- A submodule stores only the id of a commit, and the files come in an extra step.
- After a clone or pull, `git submodule update --init --recursive` brings the right version.
- Push the submodule's commits before you push the pointer.
- Prefer a package manager, and use one repository when parts always change together.

### Questions

Question: What does a repository store for a submodule?
Answer: The path and address in `.gitmodules`, and in the tree an entry of mode 160000 with the id of one commit. The content is in the other repository and is fetched separately.

Question: The build fails on the CI because a vendor folder is empty. What is the likely cause?
Answer: The folder is a submodule and the CI made a plain clone. It has to clone with `--recurse-submodules` or run `git submodule update --init --recursive`, and it needs access rights for the other repository.

Question: Submodule or subtree, how do you decide?
Answer: A submodule keeps exact versions and small repositories, but every user must know the extra steps. A subtree is invisible for those who only clone, but it copies the content into the repository, and sending changes back is harder. For normal libraries, I would use a package manager instead of both.

## Large files, large repositories and monorepos
Git was made for source code: many small text files. Two things strain it: large binary files, and very large projects. For both, there are answers without leaving Git.

### Git LFS for large files

Every version of a large binary file stays in the history, and every clone downloads all of them. **Git LFS** (large file storage) replaces the file in the repository by a small text, the **pointer**, and keeps the content on a separate server.

```bash
git lfs install
git lfs track '*.psd'
git add .gitattributes design.psd
git commit -m "Add the design file"
git lfs ls-files
```

```text
version https://git-lfs.github.com/spec/v1
oid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393
size 12345678
```

This text is all that Git stores. When you check out a version, LFS downloads only the content that this version needs. The rule is written into `.gitattributes`, and that file must be committed **before** the large files.

- LFS does not repair the past. Files that are already in the history stay there until you rewrite it, for example with `git lfs migrate import`.
- Everyone needs the LFS program. Without it, they see the pointer text in place of the picture.
- The server must support it, and storage is often limited.
- Binary files cannot be merged. `git lfs lock file` tells others that you are working on it.

Before you choose LFS, ask whether the files belong in the repository at all. Build results belong in a package or artifact store, and data sets in an object store, with the version noted in the code.

### Cloning less

| Command | You get |
|---|---|
| `git clone --depth 1 URL` | only the newest commit, a **shallow** clone |
| `git clone --single-branch URL` | the history of one branch |
| `git clone --filter=blob:none URL` | all commits and trees, contents on demand: a **partial** clone |
| `git clone --filter=tree:0 URL` | only commits, the rest on demand |

A shallow clone is good for a CI job that builds once and is then thrown away. It is bad for work: `log`, `blame` and `merge-base` lack the past, and version texts from `git describe` fail. `git fetch --unshallow` brings the rest. For people, the partial clone with `blob:none` is the better choice. The history is complete, and old contents are fetched when you look at them. It needs a connection at that moment.

### Checking out less

In a project with 100,000 files, you may need 2,000. A **sparse checkout** fills only the chosen directories into the working tree:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main mono && cd mono
git config user.name "Sam" && git config user.email sam@example.com
for part in shop admin mobile; do
  mkdir -p apps/$part && echo "$part" > apps/$part/main.txt
done
echo "root" > README.md
git add . && git commit -q -m "Start"

git sparse-checkout set apps/shop
find . -name '*.txt' -not -path './.git/*'
ls
git ls-files | wc -l | tr -d ' '
git sparse-checkout disable
ls apps | paste -sd' ' -
```

Output:
```text
./apps/shop/main.txt
README.md
apps
4
admin mobile shop
```

The files at the top level are always there. The index still knows all four files, so your commits are complete. Together with a partial clone, a huge repository becomes usable in minutes: `git clone --filter=blob:none --sparse URL`.

### One repository or many?

A **monorepo** holds many projects of a company in one repository.

| Monorepo | Many repositories |
|---|---|
| one change can touch a library and all its users | each change is separate, versions connect them |
| everything is visible and searchable | rights per project are simple |
| one version of each tool | each team decides for itself |
| needs a build that only does what is affected | normal tools are enough |
| Git can become slow | many small, fast repositories |

A monorepo does not mean one large program. Each part can still be built and delivered alone. The main work lies in the build: with `git diff --name-only origin/main...HEAD`, the CI finds which parts are concerned and tests only these. `CODEOWNERS` brings the right reviewers. Do not choose this because a famous company does it. Choose it when changes across several projects are your daily problem.

### Making Git faster

- `git maintenance start` runs regular jobs: fetching ahead of time, packing, and the commit graph.
- `git config core.fsmonitor true` lets the system report changed files on Windows and macOS, so `git status` need not look at all of them.
- `git config core.untrackedCache true` remembers directories without new files.
- `git config feature.manyFiles true` turns on several settings for many files.
- `GIT_TRACE2_PERF=1 git status` shows where the time goes. Measure before you change settings.

The most frequent reasons for slowness are more ordinary: a virus scanner, a network drive, or thousands of generated files that nobody ignored.

### Exercise

A CI job clones a repository of 4 GB on each run, builds one small service from it and prints a version made with `git describe`. The clone takes six minutes. What would you change?

### Solution

`--depth 1` is the first idea, but `git describe` needs tags and the commits up to them. A partial clone fits: `git clone --filter=blob:none --sparse URL`, then `git sparse-checkout set services/invoice`. It downloads all commits but only the contents of one directory. If that is still slow, keep a copy of the repository on the build machine and use it with `--reference-if-able`, or let the job only fetch in an existing folder. And look for the large files that make 4 GB. They are often a mistake of the past.

### Key points

- LFS stores a pointer in Git and the content elsewhere, and it does not clean the past.
- `--depth 1` is for throw-away builds, and `--filter=blob:none` is for people.
- A sparse checkout shows only the chosen directories, and commits stay complete.
- A monorepo makes changes across projects simple and moves the difficulty into the build.

### Questions

Question: How does Git LFS work?
Answer: A filter replaces a large file with a small pointer text that contains its hash and size. Git stores only the pointer, and the content goes to an LFS server. On checkout, the filter downloads the content for the current version only, so clones stay small.

Question: What is the difference between a shallow clone and a partial clone?
Answer: A shallow clone cuts the history after some commits, so commands that need the past do not work properly. A partial clone has all commits, and it fetches file contents only when they are needed. The first fits short CI jobs, and the second daily work.

Question: What are the main advantages and costs of a monorepo?
Answer: One commit can change a shared library together with all its users, everything can be found, and versions fit together. In return you need a build system that tests only affected parts, clear ownership, and settings that keep Git fast. Access rights per project are harder.

## Configuration, aliases and attributes
A few settings make Git more pleasant for you, and one file in the repository prevents whole classes of trouble in a team, above all with line endings.

### Three levels of settings

| Level | File | Holds for |
|---|---|---|
| `--system` | `/etc/gitconfig` | all users of the computer |
| `--global` | `~/.gitconfig` | all your repositories |
| `--local` (default) | `.git/config` | this repository |

The more special level wins. `git config --show-origin --get user.email` shows where a value comes from. `git config --global --edit` opens the file.

You can also load a file only for certain folders. That solves the question of two identities, private and work:

```ini
# ~/.gitconfig
[user]
    name = Sam Example
    email = sam@example.com
[includeIf "gitdir:~/work/"]
    path = ~/.gitconfig-work
```

`~/.gitconfig-work` then contains the other address. The slash at the end is needed, so that it holds for everything below.

### Settings worth having

```bash
git config --global pull.ff only
git config --global fetch.prune true
git config --global push.autoSetupRemote true
git config --global rebase.autoSquash true
git config --global rebase.autoStash true
git config --global merge.conflictStyle zdiff3
git config --global diff.algorithm histogram
git config --global rerere.enabled true
git config --global commit.verbose true
```

You know most of them from earlier lessons. `rebase.autoStash` puts your edits aside during a rebase. `histogram` often gives more readable diffs. `commit.verbose` shows the diff in the editor while you write the message.

### Aliases

An **alias** is a short name for a command. With `!`, it runs any shell command.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
git commit -q --allow-empty -m "Start"

git config alias.last "log -n 1 --format=%s"
git config alias.st "status --short --branch"
git config alias.count '!f() { git rev-list --count "${1:-HEAD}"; }; f'
git last
git st
git count
```

Output:
```text
Start
## main
1
```

The small function in the last alias takes an argument. In scripts and instructions for others, always write the full commands.

### Line endings

Windows ends a line with two characters (CRLF), Linux and macOS with one (LF). Without rules, one person's editor changes all lines of a file, and the diff shows everything as new. The right place for the rule is a file in the repository, `.gitattributes`, because it holds for everyone:

```text
* text=auto

*.sh   text eol=lf
*.bat  text eol=crlf
*.png  binary
*.lock -diff
```

- `text=auto`: Git decides whether a file is text, and stores text always with LF.
- `eol=lf`: in the working tree too, on every system. Shell scripts need this, because a script with CRLF does not run on Linux.
- `binary`: never change it, never show a diff.
- `-diff`: do not show differences, for generated files.

After you add the file to an existing project, bring all files into the new form once: `git add --renormalize .`, and commit this alone.

The personal setting `core.autocrlf` does something similar, but only for you. The file in the repository is better, and it wins.

### What else attributes can do

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
printf '%s\n' '* text=auto' '/tests export-ignore' \
  '*.md diff=markdown' > .gitattributes
mkdir tests && echo t > tests/a.txt && printf 'one\r\ntwo\r\n' > win.txt
git add . 2> /dev/null && git commit -q -m "Start"

echo "stored bytes: $(git cat-file -s HEAD:win.txt), on disk: $(wc -c < win.txt)"
git check-attr text diff -- README.md
git archive HEAD | tar -tf - | paste -sd' ' -
```

Output:
```text
stored bytes: 8, on disk: 10
README.md: text: auto
README.md: diff: markdown
.gitattributes win.txt
```

- The two CR characters are not in the stored version.
- `git archive` makes a package of a version without `.git`, and `export-ignore` leaves the tests out.
- `diff=markdown` shows the right heading in the `@@` line. Drivers for Python, Java and others are built in.
- `merge=union` keeps the lines of both sides, useful for a list of changes.
- `diff.<name>.textconv` turns a binary file, such as a PDF, into text for the diff.
- `filter=...` runs a program when a file is stored and checked out. LFS works this way.

`git check-attr` answers which rules hold for a file.

### Exercise

Your colleague on Windows changed one line in `deploy.sh`. The diff shows all 200 lines as changed, and the script fails on the server with `bad interpreter`. Explain it, and prevent it.

### Solution

The editor saved the file with CRLF, so every line is different, and the first line now names an interpreter that ends in a carriage return. Add `*.sh text eol=lf` to `.gitattributes`, run `git add --renormalize .`, and commit. From now on, Git stores and checks out the file with LF, whatever the editor or the personal settings do. `git diff --ignore-space-at-eol` shows the one real change.

### Key points

- Local settings win over global ones, and `--show-origin` shows where a value comes from.
- `includeIf` gives different identities for different folders.
- `.gitattributes` in the repository settles line endings for everyone, and shell scripts need `eol=lf`.
- Aliases are for you, and instructions for others use the full commands.

### Questions

Question: How do you deal with different line endings in a team?
Answer: With a `.gitattributes` file in the repository. `* text=auto` stores all text with LF, and `eol=lf` or `eol=crlf` fixes the form for special files such as shell or batch scripts. Personal settings like `core.autocrlf` are not reliable, because each person can have another value.

Question: Which wins, `.git/config` or `~/.gitconfig`?
Answer: The repository's own `.git/config`, since the more special level overrides the general one. The order is system, global, local, then options on the command line with `-c`.

Question: How do you use your work address in some repositories and a private one in others?
Answer: With `includeIf "gitdir:~/work/"` in the global configuration, which loads a second file for all repositories below that folder. It is more reliable than setting `user.email` in each clone by hand.
