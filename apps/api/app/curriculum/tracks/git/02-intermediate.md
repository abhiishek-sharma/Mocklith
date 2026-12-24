---
title: Going further
level: intermediate
---

## Merge and rebase
Both commands bring two lines of work together. `git merge` keeps both histories and usually adds a merge commit with two parents. `git rebase` takes your commits and replays them on top of another branch, which gives a straight history but creates new commits with new ids. Because the ids change, avoid rebasing commits that other people already built on.

```bash
git switch login-form
git rebase main
git switch main
git merge login-form
```

### Key points

- Rebase replaces the old commits with new ones that have different ids.

### Questions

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

### Key points

- Decide on the correct final content, which can combine both sides, and remove all the conflict markers.

### Questions

Question: What must you do in a conflicted file before you stage it?
Answer: Decide on the correct final content, which can combine both sides, and remove all the conflict markers. Then test it, because Git does not check that the result works.

## Undoing changes
Choose the undo that fits where the change is. `git restore file` throws away edits you have not staged. `git reset --soft HEAD~1` removes the last commit but keeps its changes staged. `git revert <commit>` adds a new commit that does the opposite, so it is the safe choice for history you already pushed.

```bash
git restore notes.txt
git reset --soft HEAD~1
git revert 4f2a91c
```

### Key points

- Revert adds a new commit that cancels the bad one, so nobody's history changes.

### Questions

Question: A bad commit is already on the shared main branch. Why is git revert better than git reset here?
Answer: Revert adds a new commit that cancels the bad one, so nobody's history changes. Reset would move the branch back and rewrite history that others have already pulled.
