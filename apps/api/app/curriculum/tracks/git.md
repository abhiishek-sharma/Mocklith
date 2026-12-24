---
title: Git
group: tools
summary: Track every change, work in branches and undo mistakes safely.
aliases: Git SCM, version control
---

# Basic

## Commits as snapshots
A Git repository stores a chain of commits. Each commit is a snapshot of the whole project, plus an author, a message and a link to the commit before it. You choose what goes into the next snapshot by adding changes to the staging area with `git add`, then save it with `git commit`. The staging area lets you split one messy afternoon of work into several commits that each do one thing.

```bash
git init
git add app.py
git commit -m "Add the first version of the app"
git log --oneline
```

Question: Why does Git have a staging area between your files and a commit?
Answer: It lets you choose exactly which changes go into the next commit, so each commit can hold one complete idea even when you edited several things at once.

## Reading status and diffs
Look before you commit. `git status` lists files that are staged, changed but not staged, and not tracked at all. `git diff` shows changes that are not staged yet, and `git diff --staged` shows exactly what the next commit will hold. Checking the staged diff catches leftover debug lines and files you never meant to share.

```bash
git status --short
git diff
git diff --staged
```

Question: You ran git add and now git diff prints nothing. Where did your changes go, and how do you see them?
Answer: They are staged, and plain git diff only compares the working files with the staging area. Run git diff --staged to compare the staged changes with the last commit.

## Branches and switching
A branch is a movable name that points at a commit. Making one is instant because Git only writes that name, not a copy of your files. When you commit, the current branch name moves forward to the new commit. `git switch -c` makes a branch and moves you onto it, so you can try something without touching `main`.

```bash
git switch -c login-form
git commit -am "Add the login form"
git switch main
```

Question: Why is creating a branch in Git almost free, even in a huge repository?
Answer: A branch is only a small pointer to a commit. Git does not copy the project files when it makes one.

# Intermediate

## Merge and rebase
Both commands bring two lines of work together. `git merge` keeps both histories and usually adds a merge commit with two parents. `git rebase` takes your commits and replays them on top of another branch, which gives a straight history but creates new commits with new ids. Because the ids change, avoid rebasing commits that other people already built on.

```bash
git switch login-form
git rebase main
git switch main
git merge login-form
```

Question: Why can rebasing a branch that teammates already use cause trouble?
Answer: Rebase replaces the old commits with new ones that have different ids. Teammates still hold the old commits, so their history no longer matches and work can be duplicated or conflict.

## Resolving conflicts
A conflict happens when two branches changed the same lines and Git cannot know which version you want. Git marks the spot in the file with both versions between `<<<<<<<`, `=======` and `>>>>>>>`. Edit the file so it holds the correct result, remove the markers, stage it and continue. `git merge --abort` puts everything back if you want to start again.

```bash
git merge feature
git status
git add config.py
git commit
```

Question: What must you do in a conflicted file before you stage it?
Answer: Decide on the correct final content, which can combine both sides, and remove all the conflict markers. Then test it, because Git does not check that the result works.

## Undoing changes
Choose the undo that fits where the change is. `git restore file` throws away edits you have not staged. `git reset --soft HEAD~1` removes the last commit but keeps its changes staged. `git revert <commit>` adds a new commit that does the opposite, so it is the safe choice for history you already pushed.

```bash
git restore notes.txt
git reset --soft HEAD~1
git revert 4f2a91c
```

Question: A bad commit is already on the shared main branch. Why is git revert better than git reset here?
Answer: Revert adds a new commit that cancels the bad one, so nobody's history changes. Reset would move the branch back and rewrite history that others have already pulled.

# Advanced

## Objects behind the commands
Git stores four kinds of object, each named by a hash of its content. A blob holds file content, a tree lists names and blobs for a folder, a commit points at one tree and its parents, and an annotated tag names another object. Because names come from content, identical files are stored once, and changing any old commit changes the id of every commit after it.

```bash
git cat-file -t HEAD
git cat-file -p HEAD
git ls-tree HEAD
```

Question: Why does editing an old commit change the ids of all the commits after it?
Answer: A commit's id is a hash of its content, and that content includes the id of its parent. Change one commit and its child points at a different parent, so its hash changes too, and so on down the chain.

## Recovering lost work
Commits rarely vanish at once. The reflog records where `HEAD` and each branch have pointed on your computer, even after a hard reset or a deleted branch. Find the commit you want in `git reflog` and make a branch there. Unreachable commits are cleaned up only later, after a grace period, and the reflog is never pushed, so it helps only on the computer where the work happened.

```bash
git reflog
git branch rescued HEAD@{2}
```

Question: You ran git reset --hard and lost two commits. How do you get them back?
Answer: Look in git reflog for the commit that HEAD pointed at before the reset, then create a branch at it or reset back to it. It works as long as the commits were made on that computer and not yet cleaned up.

## Finding a bug with bisect
`git bisect` finds the commit that introduced a bug by binary search. You name one bad commit and one good one, and Git checks out a commit halfway between them for you to test. Each answer halves the range, so about ten tests cover a thousand commits. With `git bisect run`, a script gives the answers: exit code 0 means good, and most other codes mean bad.

```bash
git bisect start
git bisect bad HEAD
git bisect good v1.4.0
git bisect run ./test.sh
git bisect reset
```

Question: Why does bisect need only about ten steps for a thousand commits?
Answer: Each test rules out half of the commits that are left, as in binary search. Halving one thousand about ten times leaves a single commit.
