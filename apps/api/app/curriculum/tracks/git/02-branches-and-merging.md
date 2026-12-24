---
title: Branches and merging
level: basic
---

## Branches are movable names
You want to try a new idea, and at the same time a bug in the released version must be fixed. Both need the same files. A **branch** is an independent line of work. You can switch between branches in a second and join them later.

### What a branch really is

A branch is a **name that points at a commit**. Nothing more. Creating one writes one short line into `.git`, with the id of the commit. No files are copied, so it is instant in any project.

When you commit, the branch you are on moves forward to the new commit. The other branches stay where they are. `HEAD` says which branch you are on.

```text
          main
            |
A --- B --- C
             \
              D --- E
                    |
                  search  <-- HEAD
```

The commits D and E point back to C, their common past. `main` does not know about them. From `search`, you can reach E, D, C, B and A. From `main`, only C, B and A.

### Creating and switching

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "cart" > app.txt && git add . && git commit -q -m "Add cart"

git switch -q -c search
echo "search" >> app.txt
git commit -q -am "Add search"
git branch
git switch -q main
cat app.txt
git log --format='%s' search
```

Output:
```text
  main
* search
cart
Add search
Add cart
```

- `git switch -c name` creates a branch at the current commit and moves you onto it.
- `git branch` lists the branches. The star marks the current one. `-v` adds the last commit, and `-vv` also the branch on the server.
- `git switch main` changes the files in your folder to the state of `main`. The search line is gone from `app.txt`, but not lost: it is on the branch.
- `git switch -` goes back to the branch before.

Older texts use `git checkout name` and `git checkout -b name`. They still work. `checkout` does two different things, though, switching branches and restoring files, and so Git got `switch` and `restore`.

### Switching with unsaved changes

If you have edits that are not committed, Git carries them over to the other branch when they do not collide. If the other branch has a different version of the same file, Git refuses:

```text
error: Your local changes to the following files would be overwritten by checkout:
        app.txt
Please commit your changes or stash them before you switch branches.
```

This protects you. Commit the work, put it aside with `git stash`, or discard it. `git switch --discard-changes` throws it away without asking.

### Starting from somewhere else

`git switch -c fix v1.4.0` starts a branch at a tag, and `git switch -c fix a1b2c3d` at any commit. That is how you repair an old release.

If you go directly to a commit, with `git switch --detach a1b2c3d`, `HEAD` points at the commit and at no branch. This is the **detached HEAD**. You can look around, build and even commit. But new commits there belong to no branch, and after you switch away, nothing points at them. If you want to keep them, create a branch: `git switch -c keep-this`. Git prints the id when you leave, so that you can still do it.

### Names, renaming, deleting

Good names are short and say the purpose: `fix/login-timeout`, `feature/search`, `1234-export-csv`. A slash is allowed and helps to group them.

- `git branch -m new-name` renames the current branch.
- `git branch -d name` deletes a branch that is fully merged, and refuses otherwise.
- `git branch -D name` deletes in any case. The commits stay in the repository for a while, and the reflog, which has its own lesson, can bring them back.
- `git branch --merged main` lists the branches that you can delete without loss.

Deleting a branch only removes the name. The commits that are part of `main` are not touched.

### Short branches

The longer a branch lives, the more both sides change, and the harder the merge becomes. A branch of one or two days is a pleasure, and one of two months is a project of its own. If a feature takes long, merge it in parts, hidden behind a setting that turns it on.

### Exercise

You made two commits on `main`, but they should be on a branch `export`, and `main` should be as before. Nothing was pushed. Solve it with three commands.

### Solution

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
for m in "Base" "Export 1" "Export 2"; do git commit -q --allow-empty -m "$m"; done

git branch export
git reset -q --hard HEAD~2
git switch -q export
git log --format='%s' main
echo "---"
git log --format='%s' export
```

Output:
```text
Base
---
Export 2
Export 1
Base
```

First a new name keeps the two commits safe. Then `reset` moves `main` back by two. `reset --hard` also changes your files, so commit or stash other work before. `--allow-empty` only saves the example from creating files.

### Key points

- A branch is a small movable name for a commit, so creating one costs nothing.
- A commit moves only the current branch, and `HEAD` says which one that is.
- `git switch -c` creates and switches, and `git branch -d` deletes only what is merged.
- Commits on a detached HEAD need a branch, or nothing points at them any more.

### Questions

Question: What is a branch in Git, technically?
Answer: A reference, a file or an entry that contains the id of one commit. When you commit on the branch, the reference moves to the new commit. Everything else, the history of the branch, follows from the links to the parents.

Question: Why is creating a branch in Git so fast, even in a huge project?
Answer: Git writes only a name with the id of a commit. No files are copied. The work happens at a switch, when the files that differ between the two states are replaced.

Question: What is a detached HEAD?
Answer: HEAD points directly at a commit and not at a branch, for example after checking out a tag. You can commit, but no branch moves along, so the commits are easy to lose after switching away. Creating a branch at that point keeps them.

Question: What happens to uncommitted changes when you switch branches?
Answer: If the changed files are the same in both branches, the changes come along. If they differ, Git refuses to switch, so nothing is overwritten. Then you commit, stash or discard them.

## Merging and fast-forward
Your branch is finished, and its work should go into `main`. **Merging** joins two lines of history. Git has two ways to do this, depending on what happened on the other side.

### Fast-forward

If `main` has not moved since you started, there is nothing to join. Git just moves the name `main` forward to your last commit. This is a **fast-forward**.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "cart" > cart.txt && git add . && git commit -q -m "Add cart"
git switch -q -c search
echo "search" > search.txt && git add . && git commit -q -m "Add search"

git switch -q main
git merge search | sed -n 2p
git log --format='%s'
```

Output:
```text
Fast-forward
Add search
Add cart
```

No new commit was created. Afterwards, the history does not show that there ever was a branch.

### A true merge

If both sides have new commits, Git creates a **merge commit**, which has two parents.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "cart" > cart.txt && git add . && git commit -q -m "Add cart"
git switch -q -c search
echo "search" > search.txt && git add . && git commit -q -m "Add search"
git switch -q main
echo "help" > help.txt && git add . && git commit -q -m "Add help"

git merge -q --no-edit search
ls
git log --format='%s' -n 1
echo "parents: $(git log -n 1 --format='%p' | wc -w | tr -d ' ')"
git log --format='%s' --first-parent
```

Output:
```text
cart.txt
help.txt
search.txt
Merge branch 'search'
parents: 2
Merge branch 'search'
Add help
Add cart
```

`--no-edit` accepts the standard message. `--first-parent` follows only the main line, so it shows the merge and not the single commits of the branch. That gives a readable summary of `main`.

### How Git finds the result

Git does not just compare the two versions. It looks for the **merge base**, the last common commit, and compares both sides with it:

| Base | Ours | Theirs | Result |
|---|---|---|---|
| A | A | B | B, only they changed it |
| A | B | A | B, only we changed it |
| A | B | B | B, both made the same change |
| A | B | C | conflict, a person must decide |

This is a **three-way merge**. Thanks to the base, Git knows who changed what. It works through the files in pieces. So two people can change different places of one file without a conflict.

`ours` is the branch you are on, and `theirs` is the one you merge in. `git merge-base main search` prints the common commit.

### Choosing the form

- `git merge --ff-only name` merges only when a fast-forward is possible, and otherwise stops. Good for updating a branch that you do not work on.
- `git merge --no-ff name` always creates a merge commit, so the branch stays visible as a unit, and it can be taken back as one.
- `git merge --squash name` puts all changes of the branch into the staging area as one lump. You then commit once. The history does not record a merge, and Git does not know later that this branch is contained.

Each team chooses a form for its pull requests. A later chapter compares them.

### Before and after

Commit or stash your own work before you merge, so that you can go back cleanly. If the merge goes wrong while it runs, `git merge --abort` restores the state from before. If it is complete but not wanted, and not yet pushed, `git reset --hard ORIG_HEAD` goes back. `ORIG_HEAD` is where the branch stood before the merge.

A merge without a conflict is **not** proof that the result is right. Git compares lines and not meaning. If one side renames a function and the other adds a new call with the old name, both changes fit together as text, and the program is broken. So run the tests after every merge.

After the merge, delete the branch: `git branch -d search`.

### Exercise

`main` has the commits A, B, C. `feature` started at B and has D and E. How many commits does `main` have after `git merge feature`, and which ones are the parents of the last? What changes if C did not exist?

### Solution

There are six: A, B, C, D, E and the merge commit M. The first parent of M is C, where `main` stood, and the second is E. Without C, `main` would still be at B, the start of the branch. Git would move `main` to E, so there would be four commits and no merge commit, unless you use `--no-ff`.

### Key points

- A fast-forward only moves the branch name, because the other side is directly ahead.
- A true merge creates a commit with two parents.
- Git compares both sides with the last common commit, so only real collisions are conflicts.
- A merge without conflicts can still be wrong, so test it.

### Questions

Question: What is a fast-forward merge?
Answer: When the current branch has no commits that the other lacks, Git simply moves its name forward to the other branch's commit. No merge commit is created. `--no-ff` forces one, and `--ff-only` allows only this form.

Question: What is a three-way merge?
Answer: Git takes the two branch ends and their last common ancestor. By comparing each side with the ancestor, it knows which side changed a piece. Changes on one side are taken over, and only pieces that both sides changed differently become conflicts.

Question: Two branches were merged without any conflict, but the build fails. How can that be?
Answer: Git merges text and not meaning. For example, one branch renamed a function while the other added a call to the old name in another file. Only a build and tests after the merge find that.

Question: How do you undo a merge that you have just made locally?
Answer: While it is unfinished, `git merge --abort`. After it is complete and not pushed, `git reset --hard ORIG_HEAD` or `HEAD~1`, provided that there is no uncommitted work. After pushing, revert the merge commit with `git revert -m 1`.

## Resolving conflicts
A **conflict** is not an error. It means: both sides changed the same place in different ways, and Git does not guess. You decide what the right result is. With a calm method, most conflicts take a minute.

### What a conflict looks like

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
printf '%s\n' "name=shop" "timeout=30" "color=blue" > app.conf
git add . && git commit -q -m "Add settings"
git switch -q -c slow-network
sed -i.bak 's/timeout=30/timeout=90/' app.conf && rm app.conf.bak
git commit -q -am "Wait longer on slow networks"
git switch -q main
sed -i.bak 's/timeout=30/timeout=20/' app.conf && rm app.conf.bak
git commit -q -am "Fail faster"

git merge slow-network > /dev/null || echo "conflict"
git status --short
cat app.conf
```

Output:
```text
conflict
UU app.conf
name=shop
<<<<<<< HEAD
timeout=20
=======
timeout=90
>>>>>>> slow-network
color=blue
```

Git has written both versions into the file. Between `<<<<<<< HEAD` and `=======` stands your side, the branch you are on. Below it, up to `>>>>>>>`, stands the other side. Everything outside of the marks is already merged. `UU` in the status means that both sides changed the file.

### The method

1. **See what is open**: `git status` lists all files with conflicts.
2. **Understand both sides.** Why did each one change this line? `git log --merge -p -- app.conf` shows the commits from both sides that touched the file. If you do not know, ask the author. That is faster than guessing.
3. **Write the right result** and delete all three marks. The result can be one side, the other, both, or something new.
4. **Test it.** Search for forgotten marks: `git diff --check`.
5. **Mark it as solved** with `git add app.conf`. Then finish with `git commit`, or `git merge --continue`.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "timeout=30" > app.conf && git add . && git commit -q -m "Start"
git switch -q -c other && echo "timeout=90" > app.conf && git commit -q -am "Other"
git switch -q main && echo "timeout=20" > app.conf && git commit -q -am "Ours"
git merge other > /dev/null

echo "timeout=60" > app.conf
git diff --check && echo "no marks left"
git add app.conf
git commit -q -m "Merge other, with a timeout of 60 as agreed"
git log --format='%s' -n 1
```

Output:
```text
no marks left
Merge other, with a timeout of 60 as agreed
```

If you did not simply choose one side, write the reason into the message.

At any time before the commit, `git merge --abort` brings back the state from before. That is a good choice when you notice that you are lost, or on the wrong branch.

### Seeing the common past

By default, the marks do not show what stood there **before** both changes. Often that is the key. This setting adds it:

```bash
git config --global merge.conflictStyle zdiff3
```

A third part appears between `|||||||` and `=======` with the text of the common ancestor. You then see that the timeout was 30, so one side lowered it and the other raised it.

### Taking one side completely

For files where one version is simply right:

```bash
git checkout --ours -- app.conf
git checkout --theirs -- logo.png
git add app.conf logo.png
```

`--ours` is the version of the branch you are on, and `--theirs` that of the branch you merge. This is also the way for pictures and other binary files, which cannot be merged line by line. `git merge -X theirs other` prefers the other side in all conflicts of a merge, but still joins everything else. Use it only when you are sure for the whole branch.

> During a **rebase**, the two words are swapped: `ours` is the branch you rebase onto, and `theirs` is your own commit. The reason is that Git puts your commits one by one onto the other branch.

### Special cases

- **Deleted here, changed there** (`UD` or `DU`): no marks appear. Decide: `git rm file` or `git add file`.
- **Both added a file with the same name** (`AA`): it looks like a normal conflict without a common past.
- **Lock files** of package managers: do not repair them by hand. Take one side, and let the package manager create the file again.
- **The same conflict again and again**: `git config --global rerere.enabled true` lets Git remember your solution and use it the next time.

### Fewer conflicts

Conflicts come from long branches and large changes. Bring `main` into your branch often. Keep pull requests small. Do not mix formatting with changes in content, and let a tool format the code the same way for everyone. Tell the others before you rename or move many files.

### Exercise

The conflict shows `import json, os` on your side and `import json, re` on the other. Both sides also changed other files. What is the right result, and how do you check it?

### Solution

Both sides added something that they need, so the right result is `import json, os, re`. Taking one side would break the code of the other. Afterwards, `git diff --check` finds forgotten marks, and the tests show whether both features work. This is the most frequent kind of conflict: not an "either or" but a "both".

### Key points

- A conflict means that both sides changed the same place since their common commit.
- Write the right result, remove all marks, test, then `git add` and commit.
- `git merge --abort` takes you back to the state before the merge.
- `zdiff3` also shows the text of the common ancestor, which often explains the conflict.

### Questions

Question: What causes a merge conflict?
Answer: Both branches changed the same lines, or lines directly next to each other, in different ways since their common ancestor. Also when one side deletes a file that the other changes. Changes in different places are joined without a question.

Question: What do you do with the marks in a file with a conflict?
Answer: I read both versions, find out why each was changed, and write the content that should be there. Then I delete the lines with `<<<<<<<`, `=======` and `>>>>>>>`, run the tests, stage the file and commit.

Question: What do `ours` and `theirs` mean, and when does it change?
Answer: In a merge, ours is the branch I am on and theirs the one I merge in. In a rebase it is reversed: ours is the new base and theirs is my commit being replayed, since Git stands on the other branch at that time.

Question: How do you reduce conflicts in a team?
Answer: Short branches, small pull requests, frequent updates from the main branch, one automatic formatter, and separate commits for moving and for changing code. Clear areas of responsibility help too.
