---
title: In depth
level: advanced
---

## Objects behind the commands
Git stores four kinds of object, each named by a hash of its content. A blob holds file content, a tree lists names and blobs for a folder, a commit points at one tree and its parents, and an annotated tag names another object. Because names come from content, identical files are stored once, and changing any old commit changes the id of every commit after it.

```bash
git cat-file -t HEAD
git cat-file -p HEAD
git ls-tree HEAD
```

### Key points

- A commit's id is a hash of its content, and that content includes the id of its parent.

### Questions

Question: Why does editing an old commit change the ids of all the commits after it?
Answer: A commit's id is a hash of its content, and that content includes the id of its parent. Change one commit and its child points at a different parent, so its hash changes too, and so on down the chain.

## Recovering lost work
Commits rarely vanish at once. The reflog records where `HEAD` and each branch have pointed on your computer, even after a hard reset or a deleted branch. Find the commit you want in `git reflog` and make a branch there. Unreachable commits are cleaned up only later, after a grace period, and the reflog is never pushed, so it helps only on the computer where the work happened.

```bash
git reflog
git branch rescued HEAD@{2}
```

### Key points

- Look in git reflog for the commit that HEAD pointed at before the reset, then create a branch at it or reset back to it.

### Questions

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

### Key points

- Each test rules out half of the commits that are left, as in binary search.

### Questions

Question: Why does bisect need only about ten steps for a thousand commits?
Answer: Each test rules out half of the commits that are left, as in binary search. Halving one thousand about ten times leaves a single commit.
