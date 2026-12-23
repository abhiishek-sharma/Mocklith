---
title: GitHub
group: tools
summary: Propose changes, review them and protect the code your team shares.
aliases: github.com, GitHub Enterprise, gh CLI, pull requests
---

# Basic

## What GitHub adds to Git
Git is the version control tool on your computer. GitHub is a website that hosts Git repositories and adds things Git does not have: pull requests, issues, reviews, access control and automation. You `git push` commits to GitHub and `git fetch` or `git pull` what others pushed. The two are separate, so you can commit and make branches with no network at all, and nobody sees that work until you push. A common mistake is to think a commit is already shared or backed up because it exists on your laptop.

```bash
git clone https://github.com/example-team/shop.git
cd shop
git switch -c fix-total
git commit -am "Round the order total"
git push -u origin fix-total
```

Question: What is the difference between Git and GitHub, and what does a commit need before a teammate can see it?
Answer: Git records history on your own computer, while GitHub hosts repositories and adds collaboration features such as pull requests and issues. A commit is local until you push the branch that holds it.

## Opening a pull request
A pull request asks to merge one branch into another. It shows the difference between them and gives people a place to discuss it, run checks and approve. The pull request follows the branch, so when you push more commits the same pull request updates. Keep each one small and about one thing. In the description say what changed, why, and how you tested it. Open it as a draft if you want early comments before it is ready. A very large pull request is a trap: reviewers skim it, and real problems get through.

```bash
git push -u origin fix-total
gh pr create --base main \
  --title "Round the order total to two decimals" \
  --body "Totals showed long decimals. Tested with three carts. Closes #42"
```

Question: A reviewer asks for a change on your open pull request. Do you need to open a new one, and why?
Answer: No. The pull request follows its branch, so you commit the fix to the same branch and push. The diff, the checks and the discussion update in the same place.

## Issues someone can act on
An issue records a bug, a request or a task. A good bug report lets a stranger see the problem: the steps, what you expected, what happened instead, and the version you used. Labels and assignees help a team sort and own the work. If a pull request description says `Closes #42`, GitHub links the two and closes the issue when the pull request is merged into the default branch. Merging into another branch does not close it. In a public repository anyone can read issues, so never paste passwords or customer data there. Report security problems in private instead.

```markdown
**Steps**
1. Add two items to the cart
2. Remove the first item

**Expected:** the total covers one item
**Actual:** the total still covers two items
**Version:** 2.3.1
```

Question: What makes a bug report useful to someone who has never seen the problem?
Answer: It gives the exact steps to reproduce it, the expected result, the actual result and the version or setup used. With those, the reader can see the bug without asking more questions.

# Intermediate

## Reviewing a pull request well
A review ends in one of three ways: a comment, an approval or a request for changes. Read the description first, then ask whether the change solves the right problem, handles errors and has tests. Only after that look at small details. Say why you ask for something, and mark which comments must be fixed and which are only ideas. Leave spacing and style to tools. For risky changes, check out the branch and run it, because a diff hides the code that did not change but is now wrong.

```bash
gh pr checkout 57
gh pr diff 57
gh pr checks 57
gh pr review 57 --request-changes --body "An empty cart crashes the total"
```

Question: Why should a reviewer sometimes run the branch instead of only reading the diff?
Answer: The diff shows only the lines that changed. Running the branch can reveal broken behavior in unchanged code that depends on the change, or cases the author did not test.

## Protected branches and required checks
Without rules, anyone with write access can push straight to `main` or rewrite its history. Branch protection rules, and the newer rulesets, stop that. You can require a pull request, a number of approvals and passing status checks, and you can block force pushes. You can also cancel old approvals when new commits arrive, so nobody approves one version and merges another. One trap is a required check that never starts, for example because its workflow is skipped for changes to certain folders. The check then stays pending and the pull request cannot be merged.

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

Question: Why do open source contributors use a fork instead of a branch in the original repository?
Answer: Pushing a branch to the original needs write access, which outsiders do not have. A fork gives them their own copy to push to, and a pull request lets the maintainers decide what comes in.

# Advanced

## Merge commit, squash or rebase
GitHub can finish a pull request in three ways. A merge commit keeps every commit and joins the two histories. A squash turns the whole pull request into one new commit on the target branch, which keeps `main` short and makes a full revert easy, but loses the separate steps. A rebase puts each commit on top of the target one by one, with new ids and no merge commit.

The trap comes after a squash or a rebase. The commits on your branch are not the ones that landed on `main`, so Git does not see the branch as merged. If you keep working on it, the next pull request can show old changes again or conflict with them. Delete the branch and start a new one from `main`.

Question: After a squash merge, why is it a bad idea to keep adding commits to the same branch?
Answer: Main now has one new commit with the combined change, but not the branch's original commits. Git still treats those as unmerged, so later pull requests from that branch can repeat old changes or cause conflicts.

## Access with the least privilege
Repositories in an organization have roles that go from read and triage through write and maintain to admin. Give each person the lowest role that lets them work, and give it to teams rather than individuals, so access ends when someone leaves the team. The same idea holds for programs. Prefer an app installation or a fine-grained token limited to chosen repositories and permissions, with an expiry date, over a classic token that can reach everything its owner can.

A `CODEOWNERS` file names who must look at which paths. GitHub requests their review by itself, but it blocks a merge only if the branch rules require review from code owners.

```text
# .github/CODEOWNERS (the last matching line wins)
*            @example-team/developers
/payments/   @example-team/payments
/.github/    @example-team/platform
```

Question: A repository has a CODEOWNERS file, yet changes to the payments folder are merged without that team. What is probably missing?
Answer: The branch rule that requires review from code owners is probably off. The file alone only requests reviews. The rule on the target branch is what makes them necessary for a merge.

## Pull requests from strangers and your secrets
A public repository accepts pull requests from people you do not know, and automated checks may run their code. In GitHub Actions, the `pull_request` event is built for this: for a fork, the job gets no repository secrets and a read-only token. The `pull_request_target` event runs with the rights of the target repository and can read its secrets. It is meant for jobs such as adding labels. If such a job checks out the contributor's branch and runs its build or tests, the stranger's code runs next to your secrets and can steal them. Branch names and titles are also untrusted, so do not paste them straight into shell commands.

```yaml
on: pull_request
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: ./run-tests.sh
```

Question: Why is it dangerous for a pull_request_target job to check out and test code from a fork?
Answer: That event runs with the target repository's rights and secrets. Building or testing the fork's code lets an unknown person run commands in that job, so they could read the secrets or use the token.
