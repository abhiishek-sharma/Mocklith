---
title: The basics
level: basic
---

## What GitHub adds to Git
Git is the version control tool on your computer. GitHub is a website that hosts Git repositories and adds things Git does not have: pull requests, issues, reviews, access control and automation. You `git push` commits to GitHub and `git fetch` or `git pull` what others pushed. The two are separate, so you can commit and make branches with no network at all, and nobody sees that work until you push. A common mistake is to think a commit is already shared or backed up because it exists on your laptop.

```bash
git clone https://github.com/example-team/shop.git
cd shop
git switch -c fix-total
git commit -am "Round the order total"
git push -u origin fix-total
```

### Key points

- Git records history on your own computer, while GitHub hosts repositories and adds collaboration features such as pull requests and issues.

### Questions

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

### Key points

- No.

### Questions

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

### Key points

- It gives the exact steps to reproduce it, the expected result, the actual result and the version or setup used.

### Questions

Question: What makes a bug report useful to someone who has never seen the problem?
Answer: It gives the exact steps to reproduce it, the expected result, the actual result and the version or setup used. With those, the reader can see the bug without asking more questions.
