---
title: Going further
level: intermediate
---

## Reviewing a pull request well
A review ends in one of three ways: a comment, an approval or a request for changes. Read the description first, then ask whether the change solves the right problem, handles errors and has tests. Only after that look at small details. Say why you ask for something, and mark which comments must be fixed and which are only ideas. Leave spacing and style to tools. For risky changes, check out the branch and run it, because a diff hides the code that did not change but is now wrong.

```bash
gh pr checkout 57
gh pr diff 57
gh pr checks 57
gh pr review 57 --request-changes --body "An empty cart crashes the total"
```

### Key points

- The diff shows only the lines that changed.

### Questions

Question: Why should a reviewer sometimes run the branch instead of only reading the diff?
Answer: The diff shows only the lines that changed. Running the branch can reveal broken behavior in unchanged code that depends on the change, or cases the author did not test.

## Protected branches and required checks
Without rules, anyone with write access can push straight to `main` or rewrite its history. Branch protection rules, and the newer rulesets, stop that. You can require a pull request, a number of approvals and passing status checks, and you can block force pushes. You can also cancel old approvals when new commits arrive, so nobody approves one version and merges another. One trap is a required check that never starts, for example because its workflow is skipped for changes to certain folders. The check then stays pending and the pull request cannot be merged.

### Key points

- An approval covers only the code the reviewer saw.

### Questions

Question: Why would a team dismiss earlier approvals when new commits are pushed to a pull request?
Answer: An approval covers only the code the reviewer saw. If it stayed valid, someone could add unreviewed changes after the approval and still merge them.

## Contributing through a fork
A fork is your own copy of a repository under your account. You use one when you do not have write access to the original, as in most open source work. You push branches to your fork and open a pull request from there to the original. By habit, `origin` names your fork and `upstream` names the original. A fork does not follow the original by itself, so fetch from `upstream` and start each branch from its latest `main`. Working on your fork's own `main` is a trap, because it then drifts away from the original and gets hard to update.

```bash
git clone https://github.com/you/tool.git
cd tool
git remote add upstream https://github.com/example-team/tool.git
git fetch upstream
git switch -c fix-typo upstream/main
git push -u origin fix-typo
```

### Key points

- Pushing a branch to the original needs write access, which outsiders do not have.

### Questions

Question: Why do open source contributors use a fork instead of a branch in the original repository?
Answer: Pushing a branch to the original needs write access, which outsiders do not have. A fork gives them their own copy to push to, and a pull request lets the maintainers decide what comes in.
