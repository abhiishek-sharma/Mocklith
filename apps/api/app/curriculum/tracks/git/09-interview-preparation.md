---
title: Interview preparation
level: advanced
---

## How Git is asked in interviews
Nearly every technical interview touches Git, for a few minutes or for half an hour. Three kinds of questions are common: what a command does, what is behind it, and "you have this mess, what now?". Those who know the inside of Git need to learn very little by heart.

### The picture that answers most questions

Explain Git from the inside, in five sentences. Practice saying them:

1. Git stores snapshots as objects, named by the hash of their content.
2. A commit points to one tree and to its parents, so the history is a graph.
3. A branch is a movable name for a commit, and `HEAD` names the current branch.
4. The index holds the next commit, between the working tree and the history.
5. Objects never change, so rewriting means new commits, and old ones stay for weeks.

From these you can derive why a branch is cheap, why amend changes the id, why rebase is dangerous on shared branches, and why the reflog can save you.

### Pairs that are always asked

| Question | The core of the answer |
|---|---|
| merge or rebase | keeps ids and shows what happened, or new ids and a straight line |
| reset or revert | moves the branch, or adds an opposite commit |
| fetch or pull | only updates `origin/...`, or also joins |
| soft, mixed, hard | branch, plus index, plus files |
| `--force` or `--force-with-lease` | blind, or only if nothing new is there |
| lightweight or annotated tag | a name, or an object with date and message |
| stash or commit | a table for an hour, or a safe place |
| `HEAD~2` or `HEAD^2` | grandparent, or second parent |
| `log A..B` or `diff A..B` | a set of commits, or two states |
| submodule or subtree | a pointer, or a copy |

For each line, add when you would use which. That is what distinguishes experience from reading.

### Small predictions

"What does this print?" also exists for Git. Try before you look:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo 1 > f && git add f && git commit -q -m "One"
echo 2 > f && git add f
echo 3 > f
echo "index: $(git show :f), HEAD: $(git show HEAD:f), file: $(cat f)"
git stash -q
echo "after the stash: $(cat f)"
git stash pop -q
echo "after pop: $(cat f), staged: [$(git diff --staged --name-only)]"
git commit -q -am "Two" && git reset -q --soft HEAD~1
git status --short
```

Output:
```text
index: 2, HEAD: 1, file: 3
after the stash: 1
after pop: 3, staged: []
M  f
```

The index holds 2, although the file already says 3. The stash returns to the last commit. After `pop` without `--index`, the change is no longer staged, and the intermediate 2 is gone from the index. After `commit -a` and a soft reset, everything is staged, so the `M` is in the left column.

### A question with a trap

"How do you delete the last commit?" Do not answer with a command at once. Ask back: was it pushed, and do you want to keep the changes?

- Not pushed, keep the changes: `git reset --soft HEAD~1`.
- Not pushed, throw them away: `git reset --hard HEAD~1`, and mention that uncommitted work is lost too.
- Pushed to a shared branch: `git revert HEAD`.

The question back is the real answer.

### Mistakes that cost points

- "I delete the folder and clone again." It works, but it shows that you do not trust the tool, and it loses local work.
- "I use `--force`" without a word about others.
- "Git stores differences."
- Mixing up Git and the hosting platform. Pull requests, forks and branch protection are not part of Git.
- "A branch is a copy of the code."

### Exercise

The interviewer asks: "Explain what happens when I run `git push` for a new branch." Write an answer with four or five sentences.

### Solution

Git looks up the remote and the reference to update, and connects over HTTPS or SSH. The server names its references and their ids. Git finds out which commits, trees and blobs the server lacks, packs only these and sends them. The server checks the pack, runs its hooks and rules, and creates the reference `refs/heads/my-branch` with the new id. At last, my own `origin/my-branch` is set to the same id, and with `-u` the upstream is stored in the configuration. For an existing branch, the server would also check that the update moves forward, unless it is forced.

### Key points

- Learn the five sentences about objects, commits, branches, index and rewriting.
- For each pair of commands, know the difference and when to use which.
- Before you undo something, ask whether it was pushed and whether the changes should stay.
- Keep Git and the hosting platform apart.

### Questions

Question: Explain Git to a developer who knows only a central system such as Subversion.
Answer: Every clone has the complete history, so committing, comparing and branching happen locally and fast. Commits are snapshots with an id made from their content, not numbered revisions. A branch is just a name for a commit, so it is normal to have many. Sharing is a separate step with push and fetch.

Question: What is the difference between Git and GitHub or GitLab?
Answer: Git is the version control program that runs on my computer. The others are services that host Git repositories and add accounts, pull requests, issues, reviews, CI and access rights. Git works without them.

Question: What is the difference between `git merge --squash` and an interactive rebase with squash?
Answer: `merge --squash` puts the total change of a branch into the index of the current branch, and I make one new commit there. The branch itself stays as it is. The interactive rebase rewrites the commits of the branch itself and can also keep several of them.

## Scenarios with full answers
In a scenario, the interviewer wants to see an order: understand the state, save what exists, choose the smallest step, check, and prevent the next time. Cover the answers and try each one aloud.

### Scenario 1: work on the wrong branch

"You made three commits on `main` and noticed that they belong on a branch. Nothing is pushed."

`git branch feature` gives the commits a name. `git reset --hard origin/main` puts `main` back, after a look at `git status` for uncommitted work. `git switch feature` goes on. No commit was copied or lost. If the commits had been pushed, I would create the branch in the same way, but revert them on `main`.

### Scenario 2: the pull request shows 60 commits of other people

"Your branch had two commits, and now the request shows 62."

Probably I started from another branch, or I rebased onto an old `main`, or the target of the request is wrong. I look at `git log --oneline --graph origin/main...HEAD`. If the base is another branch: `git rebase --onto origin/main other-branch my-branch`. If the picture is confused, I create a new branch from `origin/main` and cherry-pick my two commits. Then I push with `--force-with-lease`.

### Scenario 3: production is broken after a merge

"A pull request with 30 commits was merged ten minutes ago, and orders fail."

First the users: `git revert -m 1 <merge>` on `main`, or go back to the last deployed version if that is faster, then deliver. Then search calmly on the branch, for example with `git bisect` between the merge base and the branch end. For the second try, I revert the revert and add the fix with a test. I also ask why the tests did not catch it, and whether a request with 30 commits could have been smaller. If the merge was a squash, a plain `git revert <commit>` is enough.

### Scenario 4: the same conflict every week

"Your team has a branch `next` that is kept up to date with `main`, and the same conflict comes back each time."

`rerere` remembers solutions, and that is the quick relief. The real problem is that two long-lived branches change the same place. I would ask why `next` exists, and whether its work could go to `main` behind a flag. If the conflict is in a generated file or a lock file, it should be created again and not merged, or not be in the repository.

### Scenario 5: the repository grew from 80 MB to 2 GB

I list the biggest objects of all commits with `rev-list` and `cat-file`. Then I find the commit that brought them, with `git log --all -- path`. If it was yesterday and few people have it, I rewrite with `git filter-repo` at once and tell everyone. If it is old, I weigh: a partial clone may be enough. In both cases, I add a limit on the server, ignore rules, and LFS or an artifact store for the files that are really needed.

### Scenario 6: who removed this line?

"A check for empty names has disappeared. Find out when and why."

`git log -S 'if not name' --oneline -- src/user.py` shows the commits that added or removed the text. If nothing appears, I add `-m` for merges, because a badly solved conflict may have dropped it, and `--all` or `--follow` for a renamed file. `git blame` does not help here, since it only knows lines that still exist. That last sentence is what the interviewer hopes to hear.

### Scenario 7: a clean history without losing work

"Your branch has 14 commits, half of them 'fix'. The reviewer asks for a clean history."

I make a backup branch, then `git rebase -i origin/main`, join repairs with `fixup`, reword messages and order the rest. Then `git range-diff origin/main backup HEAD` for a comparison, `git diff backup` for the total, the tests, and `git push --force-with-lease`. I tell the reviewer, since old comments may lose their place.

### Questions about your own habits

Be ready to speak about how you work: how long your branches live, how you write messages, how you review, how your last team released, and one mistake you made with Git. A good story has the mistake, how you noticed it, how you repaired it, and what you changed afterwards.

### Exercise

"Two developers rebased and force-pushed the same feature branch, one after the other. The second says that the commits of the first are gone." Give the full answer: rescue, cause, prevention.

### Solution

**Rescue:** nobody pushes. The first developer still has the commits in the local branch or in its reflog. They run `git branch rescue` there, then `git fetch`, and put their own commits on top of the current state: `git rebase --onto origin/feature <last common commit> rescue`, or cherry-pick them one by one. Then they push normally, since it only moves forward.

**Cause:** both rewrote a shared branch, and the second used `--force`, or `--force-with-lease` directly after a fetch without looking.

**Prevention:** shared branches are not rebased, everybody works on an own branch, `--force-with-lease` with `--force-if-includes` for own branches, and the server forbids forced pushes on the important ones.

### Key points

- Say the order aloud: state, rescue, smallest step, check, prevention.
- Users come first: revert or roll back, then search.
- `git log -S` finds removed lines, and `git blame` cannot.
- Every good answer ends with how to avoid the case in the future.

### Questions

Question: You are asked to undo a commit from three weeks ago on main. Many commits came after it. What do you do?
Answer: `git revert <commit>` on a branch, solve conflicts if later work touched the same lines, run the tests and open a pull request with the reason. I also check whether later commits depend on it. Rewriting main is not an option, because everyone has built on it.

Question: `git status` says that you are in the middle of a rebase, and you do not remember starting it. What do you do?
Answer: I look at the message, which names the current commit and the open files, and at `git log --oneline -n 5` and the reflog. If I do not need it, `git rebase --abort` returns to the state before. If there are solved conflicts that I want to keep, I note the current id with a branch first.

Question: How would you move a folder with its history into a new repository?
Answer: Clone the repository freshly and run `git filter-repo --subdirectory-filter path/to/folder` there. The result contains only that folder with its commits. Then I add the new remote and push. The original stays untouched, because I worked on a clone.

Question: A build works on your machine but not on the CI, with the same commit. Which Git-related causes do you check?
Answer: Files that exist only locally because they are untracked or ignored, submodules or LFS contents that the CI did not fetch, a shallow clone where the build needs tags or history, line endings, and file names that differ only in upper and lower case. `git clean -ndx` shows what my folder has beyond the commit, and a fresh clone reproduces the CI.
