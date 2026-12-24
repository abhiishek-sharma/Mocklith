---
title: In depth
level: advanced
---

## Merge commit, squash or rebase
GitHub can finish a pull request in three ways. A merge commit keeps every commit and joins the two histories. A squash turns the whole pull request into one new commit on the target branch, which keeps `main` short and makes a full revert easy, but loses the separate steps. A rebase puts each commit on top of the target one by one, with new ids and no merge commit.

The trap comes after a squash or a rebase. The commits on your branch are not the ones that landed on `main`, so Git does not see the branch as merged. If you keep working on it, the next pull request can show old changes again or conflict with them. Delete the branch and start a new one from `main`.

### Key points

- Main now has one new commit with the combined change, but not the branch's original commits.

### Questions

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

### Key points

- The branch rule that requires review from code owners is probably off.

### Questions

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

### Key points

- That event runs with the target repository's rights and secrets.

### Questions

Question: Why is it dangerous for a pull_request_target job to check out and test code from a fork?
Answer: That event runs with the target repository's rights and secrets. Building or testing the fork's code lets an unknown person run commands in that job, so they could read the secrets or use the token.
