---
title: The basics
level: basic
---

## Commits as snapshots
A Git repository stores a chain of commits. Each commit is a snapshot of the whole project, plus an author, a message and a link to the commit before it. You choose what goes into the next snapshot by adding changes to the staging area with `git add`, then save it with `git commit`. The staging area lets you split one messy afternoon of work into several commits that each do one thing.

```bash
git init
git add app.py
git commit -m "Add the first version of the app"
git log --oneline
```

### Key points

- It lets you choose exactly which changes go into the next commit, so each commit can hold one complete idea even when you edited several things at once.

### Questions

Question: Why does Git have a staging area between your files and a commit?
Answer: It lets you choose exactly which changes go into the next commit, so each commit can hold one complete idea even when you edited several things at once.

## Reading status and diffs
Look before you commit. `git status` lists files that are staged, changed but not staged, and not tracked at all. `git diff` shows changes that are not staged yet, and `git diff --staged` shows exactly what the next commit will hold. Checking the staged diff catches leftover debug lines and files you never meant to share.

```bash
git status --short
git diff
git diff --staged
```

### Key points

- They are staged, and plain git diff only compares the working files with the staging area.

### Questions

Question: You ran git add and now git diff prints nothing. Where did your changes go, and how do you see them?
Answer: They are staged, and plain git diff only compares the working files with the staging area. Run git diff --staged to compare the staged changes with the last commit.

## Branches and switching
A branch is a movable name that points at a commit. Making one is instant because Git only writes that name, not a copy of your files. When you commit, the current branch name moves forward to the new commit. `git switch -c` makes a branch and moves you onto it, so you can try something without touching `main`.

```bash
git switch -c login-form
git commit -am "Add the login form"
git switch main
```

### Key points

- A branch is only a small pointer to a commit.

### Questions

Question: Why is creating a branch in Git almost free, even in a huge repository?
Answer: A branch is only a small pointer to a commit. Git does not copy the project files when it makes one.
