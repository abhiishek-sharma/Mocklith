---
title: Undoing things
level: intermediate
---

## Undoing edits and repairing the last commit
Everybody makes mistakes in Git: a wrong edit, a forgotten file, a bad message. Nearly all of them can be undone. The right command depends on **where** the change is: in your files, in the staging area, or already in a commit.

### The map

| Situation | Command |
|---|---|
| Edit in a file, not staged, throw it away | `git restore file` |
| Staged by mistake, keep the edit | `git restore --staged file` |
| Throw away both | `git restore --staged --worktree file` |
| Get an old version of a file | `git restore --source=HEAD~3 file` |
| Last commit has a wrong message or lacks a file | `git commit --amend` |
| Take the last commit back, keep the changes | `git reset --soft HEAD~1` |
| Undo a commit that others already have | `git revert <commit>` |
| Delete files that Git does not know | `git clean` |

The lines that throw edits away, `git clean`, and the hard reset of the next lesson can destroy work for good, because that work was never stored. Think for a second before you use them.

### restore

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "v1" > app.txt && git add . && git commit -q -m "Version 1"
echo "v2" > app.txt && git commit -q -am "Version 2"

echo "a bad idea" > app.txt
git restore app.txt
cat app.txt

git restore --source=HEAD~1 app.txt
cat app.txt
git status --short
```

Output:
```text
v2
v1
 M app.txt
```

Without `--source`, the content comes from the staging area, which here equals the last commit. With it, you get the file from any commit. The history does not change: the old content now lies in your folder as an edit, and you can commit it.

`git restore .` throws away all unstaged edits below the current directory. `git restore -p` asks for each piece, so you can remove the debug lines and keep the rest. The older form is `git checkout -- file`.

### amend

`git commit --amend` replaces the last commit by a new one that contains the old content plus what is staged now.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "code" > app.txt && git add . && git commit -q -m "Add serach"
before=$(git rev-parse HEAD)

echo "test" > test.txt
git add test.txt
git commit -q --amend -m "Add search"
git log --format='%s' --name-only
[[ $(git rev-parse HEAD) == "$before" ]] || echo "the id is new"
```

Output:
```text
Add search

app.txt
test.txt
the id is new
```

`--no-edit` keeps the message. The word "replace" is not quite true: Git makes a **new** commit with a new id, and the old one is left without a name. So the rule of the last chapter holds. Do not amend a commit that others already have. If it is only on your own branch on the server, push with `--force-with-lease` afterwards.

### clean

`git clean` deletes untracked files, for example build results. Because they were never in Git, there is no way back. So look first:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
echo "*.log" > .gitignore
mkdir build && touch build/out.bin notes.txt run.log
git clean -nd
git clean -fdq
ls -A | grep -v '^.git$'
```

Output:
```text
Would remove .gitignore
Would remove build/
Would remove notes.txt
run.log
```

`-n` only shows, `-f` really deletes, and `-d` includes directories. Even `.gitignore` was removed, because it had not been committed. Ignored files such as `run.log` stay. `-x` deletes them too, including your local settings, and `-X` deletes only ignored files.

### Undo the undo

If you restored the wrong file, the edit is lost, unless your editor still has it in its own history. If it had been **staged** at some time, Git still holds the content, and `git fsck --lost-found` can find it. That is a good reason to stage or commit often. A commit costs nothing, and you can tidy it up later.

### Exercise

You committed, and one second later you see that `config.py` with a private address is in the commit and that the test file is missing. Nothing was pushed. Repair it so that only one correct commit exists.

### Solution

```bash
git rm --cached config.py
echo "config.py" >> .gitignore
git add .gitignore test_app.py
git commit --amend --no-edit
git show --stat
```

`git rm --cached` takes the file out of the next version of the commit and leaves it on the disk. The last command checks the result. The old commit still exists in your own repository for some weeks, but a push sends only what the branch contains.

### Key points

- First ask where the change is: working tree, staging area or commit.
- `git restore file` discards edits for good, and `git restore --staged file` only takes them out of the next commit.
- `--amend` creates a new commit, so use it only for commits that nobody else has.
- Run `git clean -n` before `git clean -f`, because untracked files cannot be brought back.

### Questions

Question: What is the difference between `git restore file` and `git restore --staged file`?
Answer: The first overwrites the file in the working tree with the staged version, so unstaged edits are lost. The second only resets the staging area to the last commit, and the edit stays in the file.

Question: What does `git commit --amend` really do?
Answer: It creates a new commit with the same parent as the last one, with the staged content and a new or the old message, and moves the branch to it. The old commit is no longer part of the branch. Because the id changes, a pushed commit should not be amended when others use it.

Question: How do you bring back one file as it was in an older commit?
Answer: `git restore --source=<commit> -- path`. The file is changed in the working tree, I check it and commit it. The history stays as it is.

## reset and revert
Now the change is already in a commit. Two commands can take it back, and they work in opposite ways. `git reset` moves the branch, as if the commit had never been. `git revert` adds a new commit that cancels it.

### What reset moves

`git reset <commit>` moves the current branch to another commit. The option decides what happens to the staging area and to your files.

| Option | Branch | Staging area | Files |
|---|---|---|---|
| `--soft` | moves | stays | stay |
| `--mixed` (default) | moves | set to the commit | stay |
| `--hard` | moves | set to the commit | **set to the commit** |

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "one" > app.txt && git add . && git commit -q -m "One"
echo "two" >> app.txt && git commit -q -am "Two"

git reset -q --soft HEAD~1
echo "soft:  [$(git status --short)]"
git commit -q -m "Two again"

git reset -q HEAD~1
echo "mixed: [$(git status --short)]"
git commit -q -am "Two once more"

git reset -q --hard HEAD~1
echo "hard:  [$(git status --short)]"
cat app.txt
```

Output:
```text
soft:  [M  app.txt]
mixed: [ M app.txt]
hard:  []
one
```

- After `--soft`, the changes are staged. That is the way to join the last three commits into one: `git reset --soft HEAD~3`, then `git commit`.
- After `--mixed`, they are in your files, not staged. Good for dividing one commit into several with `git add -p`.
- After `--hard`, they are gone from your files. Committed work can still be found with the reflog. Edits that were never committed are lost.

`git reset file` without a commit is the old way to take a file out of the staging area.

`git reset --keep <commit>` is a careful sister of `--hard`: it refuses when you would lose uncommitted edits.

### revert

`git revert` looks at what a commit changed and makes a new commit with the opposite. The history only grows, so nobody's copy is disturbed.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
printf '%s\n' a b c d e > list.txt && git add . && git commit -q -m "Add the list"
printf '%s\n' a X c d e > list.txt && git commit -q -am "Break line two"
printf '%s\n' a X c d e f > list.txt && git commit -q -am "Add line six"

git revert --no-edit HEAD~1 > /dev/null
paste -sd' ' list.txt
git log --format='%s'
```

Output:
```text
a b c d e f
Revert "Break line two"
Add line six
Break line two
Add the list
```

Only the bad change was taken back. The newer line stayed. If later commits touched the same lines, there is a conflict, which you solve as in a merge. Replace the standard message by one that says **why** you took it back.

Several commits: `git revert A..B` creates one commit for each. With `--no-commit`, all go into one.

### Which one when?

- The commit is only on your computer: `reset`, for a clean history.
- The commit is on a shared branch: `revert`. A reset would move your branch back, the server would reject the push, and a forced push would confuse everyone who already has the commits.

### Taking back a merge

A merge commit has two parents, and Git must know which one to return to. `-m 1` means the first parent, the branch into which was merged:

```bash
git revert -m 1 <merge-commit>
```

There is a trap. After this revert, Git still counts the commits of the branch as merged, because the merge commit is in the history. If you later repair the branch and merge it again, only the **new** commits arrive, and the old work is missing. First revert the revert (`git revert <id of the revert>`), then merge the repaired branch.

### Exercise

Match the command: (a) The last two local commits should become one. (b) Yesterday's commit on `main`, which everyone has, broke the login. (c) You committed on the wrong branch, locally, and want the changes on a new one. (d) You want your folder to be exactly like the server.

### Solution

(a) `git reset --soft HEAD~2`, then `git commit`. (b) `git revert <commit>`, then push. (c) `git branch right-name`, then `git reset --hard HEAD~1`, then `git switch right-name`. The new branch keeps the commit. (d) `git fetch`, then `git reset --hard origin/main`. This discards all local edits and commits on the branch, so check `git status` and `git log origin/main..` first.

### Key points

- `reset` moves the branch: `--soft` keeps changes staged, `--mixed` keeps them in the files, `--hard` drops them.
- `revert` adds a commit that cancels another one, and it is the only safe way on shared branches.
- `reset --hard` destroys uncommitted edits, while commits can still be found for a while.
- After reverting a merge, the branch cannot simply be merged again.

### Questions

Question: What is the difference between git reset and git revert?
Answer: Reset moves the branch name to another commit, so commits disappear from the history of the branch. Revert leaves the history alone and adds a new commit with the opposite change. For commits that were shared, revert is right, because it does not rewrite anything that others have.

Question: Explain soft, mixed and hard.
Answer: All three move the branch. Soft leaves the staging area and the files alone, so the changes are staged. Mixed also resets the staging area, so they are in the files, unstaged. Hard resets the files too, so the changes are gone from the folder.

Question: How do you turn the last four commits into one?
Answer: `git reset --soft HEAD~4` and then `git commit` with a new message. The files and the staging area keep the final state, so the new commit contains everything. An interactive rebase does the same with more control. Both are only for commits that were not shared.

Question: A merged feature was reverted, then repaired and merged again, but most of it is missing. Why?
Answer: The original merge is still in the history, so Git considers the old commits as contained and brings only the new ones. The revert commit had removed their content. The solution is to revert the revert first, or to rebuild the branch with new commits.

## Stash and worktrees: when something interrupts you
You are in the middle of a change, nothing compiles, and an urgent bug must be fixed on `main`. You need a clean state now, and your half-finished work later. Git offers three ways: a commit, the stash, and a second working tree.

### The simplest way: a commit

On your own branch, just commit: `git commit -am "WIP: search form"`. Switch, fix, come back, and undo the commit with `git reset --soft HEAD~1`, or tidy it up later. A commit has a place and a message, so it does not get lost. For longer interruptions, this is the best way.

### stash

`git stash` takes your changes, puts them on a pile and gives you clean files.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "v1" > app.txt && git add . && git commit -q -m "Start"

echo "half done" > app.txt
echo "new file" > extra.txt
git stash push -q -u -m "search form"
git status --short
echo "clean: $(cat app.txt)"
git stash list
git stash pop -q
git status --short
```

Output:
```text
clean: v1
stash@{0}: On main: search form
 M app.txt
?? extra.txt
```

| Command | Effect |
|---|---|
| `git stash push -m "text"` | put changes away, with a name |
| `git stash push -u` | also untracked files |
| `git stash push -p` | choose pieces |
| `git stash push -- file` | only this file |
| `git stash list` | show the pile, `stash@{0}` is the newest |
| `git stash show -p stash@{1}` | show the content |
| `git stash pop` | bring back the newest and remove it from the pile |
| `git stash apply` | bring back and keep it on the pile |
| `git stash branch name` | make a branch from the old commit and apply it there |
| `git stash drop`, `git stash clear` | delete one, delete all |

Three things to know:

- By default, **untracked files stay** in the folder. Use `-u`.
- `pop` can lead to a conflict, just like a merge. In that case, the stash is **not** removed, so nothing is lost. Solve the conflict, then run `git stash drop`.
- After `pop`, everything is unstaged, unless you add `--index`.

A stash belongs to no branch, and it is not pushed. That is useful when you started to work on the wrong branch: `git stash`, `git switch right`, `git stash pop`. It is bad for storage. After a month, nobody knows what `stash@{4}` was. Treat the pile as a table for the next hour and not as an archive.

A dropped stash can often be found for some weeks. Internally it is a commit, and `git fsck --no-reflogs --unreachable` lists it.

### A second working tree

`git worktree` gives one repository **several folders**, each with its own branch. You leave your unfinished work alone and fix the bug next to it:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "v1" > app.txt && git add . && git commit -q -m "Start"

git switch -q -c search
echo "half done" > app.txt
git worktree add -q -b hotfix ../shop-hotfix main
echo "fixed" > ../shop-hotfix/app.txt
git -C ../shop-hotfix commit -q -am "Fix the login"

echo "here: $(git branch --show-current), $(cat app.txt)"
git log --format='%s' hotfix
git worktree remove ../shop-hotfix
git worktree list | wc -l | tr -d ' '
```

Output:
```text
here: search, half done
Fix the login
Start
1
```

All folders share the same history, so the new commit is visible everywhere at once. Compared with a second clone, this saves space, and nothing must be pushed back and forth. Good uses:

- an urgent fix while your own work goes on
- reading or running the branch of a pull request
- a long test run in one folder while you write in the other
- two versions side by side

Limits: a branch can be checked out in only one folder at a time. Untracked things such as installed packages or `.env` do not exist in the new folder, so you must set them up again. Use `git worktree remove` when you are done. If you deleted the folder by hand, `git worktree prune` cleans the list.

### Which one?

| Situation | Choice |
|---|---|
| Quickly change the branch, a few minutes | stash |
| Interruption of unknown length | commit |
| Both states at the same time | worktree |

### Exercise

`git stash pop` reports a conflict in `app.txt`. A colleague says: "Now your stash is gone." Is that true, and how do you go on?

### Solution

It is not true. When `pop` ends in a conflict, Git keeps the entry. Open `app.txt`, write the right result, remove the marks, and run `git add app.txt`, or `git restore --staged app.txt` afterwards if you do not want it staged. Check the result, and only then run `git stash drop`. If you prefer to begin again, `git restore --staged --worktree app.txt` returns to the last commit, and the stash is still there.

### Key points

- For more than a short break, a commit on your branch is safer than a stash.
- `git stash -u` also takes untracked files, and `pop` keeps the entry when there is a conflict.
- A stash is local, belongs to no branch and is easily forgotten.
- `git worktree add` gives a second folder with another branch and the same history.

### Questions

Question: What does git stash do, and what does it leave behind by default?
Answer: It stores the changes of tracked files, staged and unstaged, and returns the folder to the last commit. Untracked and ignored files stay where they are. With `-u`, untracked files are included.

Question: What is the difference between `git stash pop` and `git stash apply`?
Answer: Both bring the changes back. Pop removes the entry from the list if there was no conflict. Apply always keeps it, so you can use it several times or on several branches.

Question: What is a worktree good for?
Answer: It gives one repository several folders with different branches at the same time. So I can fix something on main or run a colleague's branch without touching my unfinished work and without a second clone.

## Finding lost work with the reflog
You ran `git reset --hard`, deleted a branch, or a rebase went wrong, and three days of work are gone. They nearly always are not. Git deletes commits very late, and it keeps a diary that leads you to them.

### The diary

Every time `HEAD` or a branch moves, Git writes a line into the **reflog**: from where, to where, and by which command.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
for m in "One" "Two" "Three"; do git commit -q --allow-empty -m "$m"; done

git reset -q --hard HEAD~2
git log --format='%s'
echo "--- reflog"
git reflog --format='%gd %gs'
git reset -q --hard 'HEAD@{1}'
echo "--- after the rescue"
git log --format='%s'
```

Output:
```text
One
--- reflog
HEAD@{0} reset: moving to HEAD~2
HEAD@{1} commit: Three
HEAD@{2} commit: Two
HEAD@{3} commit (initial): One
--- after the rescue
Three
Two
One
```

`HEAD@{1}` means: where `HEAD` stood one move ago. Read the list from top to bottom, find the last line before the accident, and go back to that point. The braces need quotes in some shells.

There is one list for `HEAD` and one for each branch. `git reflog show main` shows only the moves of `main`, which is easier to read. Times work too: `git diff 'main@{yesterday}' main` shows what has changed on your branch since yesterday, and `git log -g --date=relative` prints the entries with their time.

### The safe way to rescue

Do not move the branch at once. First give the lost commit a name, look at it, and decide then:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
git commit -q --allow-empty -m "Start"
git switch -q -c export
echo "code" > export.py && git add . && git commit -q -m "Add the export"
git switch -q main
git branch -q -D export

lost=$(git reflog --format='%H %gs' | awk '/Add the export/ { print $1; exit }')
git branch rescued "$lost"
git log --format='%s' rescued
git show --stat --format= rescued
```

Output:
```text
Add the export
Start
 export.py | 1 +
 1 file changed, 1 insertion(+)
```

When a branch is deleted, its own reflog is deleted too. But `HEAD` was on that branch when you committed, so the lines are in the reflog of `HEAD`. Git also prints the id at the deletion: "Deleted branch export (was 2474a6c)". Then `git branch export 2474a6c` is enough.

A new branch costs nothing and changes nothing else, so you cannot make the situation worse. This is the most important habit in every emergency.

### After a bad rebase or merge

Commands that move a lot set the name `ORIG_HEAD` to where the branch stood before. So `git reset --hard ORIG_HEAD` directly after a merge or rebase takes it back. If you did more in between, use the reflog of the branch, because `git reflog show feature` contains a single line for the whole rebase, and `feature@{1}` is the state before it.

### When the reflog does not help

- **Another computer.** The reflog is local. It is not pushed or cloned. A fresh clone has an empty one.
- **Never committed.** Only commits and stashes are recorded. If the file was at least staged once, its content lies in the repository: `git fsck --lost-found` writes such pieces into `.git/lost-found/other`, without their names.
- **Too late.** Git's housekeeping removes entries after 90 days, and for commits that no branch contains any more after 30 days. Then the commits themselves are deleted. You can raise the limits with `gc.reflogExpire` and `gc.reflogExpireUnreachable`.
- **Someone cleaned up by hand** with `git reflog expire --expire=now --all` and `git gc --prune=now`. This is the only way to lose commits quickly, so never run these lines from a web page without understanding them.

`git fsck --unreachable --no-reflogs` lists all commits that no branch or tag leads to, even without a useful reflog entry. The list has ids only. `git show` on each tells you what it is.

### When a colleague's work is lost

If someone forced a push and removed your colleague's commits from the server, the commits still exist: in the clone of the colleague, often in the clones of others, and usually on the server for some time. Whoever has them pushes them again. Nobody should fetch and reset until the situation is clear.

### Exercise

You ran `git commit --amend` and now notice that the version before was better. How do you get it back, and how do you compare both?

### Solution

```bash
git reflog -n 2
git diff 'HEAD@{1}' HEAD
git reset --hard 'HEAD@{1}'
```

`HEAD@{1}` is the commit from before the amend. The second line shows the difference between the old and the new version, and the third returns to the old one. If you are not sure, write `git branch before-amend 'HEAD@{1}'` first and compare in peace.

### Key points

- The reflog records every move of `HEAD` and of each branch, for weeks.
- `HEAD@{1}` is the state before the last move, and `ORIG_HEAD` is the state before a merge, rebase or reset.
- Rescue by creating a branch at the lost commit, and move nothing until you are sure.
- The reflog is local, and work that was never committed or staged is not in it.

### Questions

Question: You ran `git reset --hard HEAD~3` by mistake. How do you get the commits back?
Answer: `git reflog` shows where the branch stood before. I create a branch at that entry, for example `git branch rescue HEAD@{1}`, check it, and then reset my branch to it. Uncommitted edits that were in the folder are lost.

Question: What is the difference between the log and the reflog?
Answer: The log follows the parents of commits, so it shows the history of the project and is the same in every clone. The reflog shows how the names in my own repository moved, including resets, rebases and deleted work. It is local and expires.

Question: How long does Git keep commits that no branch contains?
Answer: By default, the reflog holds them for 30 days, and only then does the housekeeping delete them. So nearly every mistake can be repaired if you notice it within some weeks and do not run a manual cleanup.
