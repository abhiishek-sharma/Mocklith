---
title: GitHub from zero
level: basic
---

## What GitHub adds to Git and how to connect
Git is a program on your computer. It records the history of your files. It knows nothing about teams, tasks or permission to publish. **GitHub** is a website that hosts Git repositories and adds what a group of people needs.

### Two different things

| Git | GitHub |
|---|---|
| a program on your computer | a service on the internet |
| commits, branches, merges | pull requests, reviews, issues |
| works without a network | needs a network |
| has no users or passwords | accounts, teams and permissions |
| free software that anyone can host | one of several hosting services |

Other services, such as GitLab and Bitbucket, do the same job. The Git part is identical everywhere. Only the parts around it have other names.

A commit exists only on your computer until you **push** it. Nobody can see it, and if your laptop breaks, it is lost. This is the first misunderstanding that beginners have: committing is not sharing.

### Your account

Choose a user name that you can show to an employer, because it appears in every address. Then protect the account. Turn on **two-factor authentication**, so that a password alone is not enough. Use a passkey, a security key or an authenticator app rather than text messages. Download the recovery codes, and store them away from your computer. If you lose the second factor and the codes, you can lose the account.

Git writes your name and e-mail address into each commit. GitHub uses the address to connect the commit with your account:

```bash
git config --global user.name "Mira Example"
git config --global user.email "mira@example.com"
```

If your commits appear without a link to your profile, the address is not listed in your account. If you do not want to publish your address, GitHub offers a "noreply" address in the e-mail settings, which you can use here.

### Signing in from the command line

Git cannot use your GitHub password. There are two ways.

**HTTPS** is the simplest. The command line tool `gh` signs you in through the browser and then supplies Git with a token:

```bash
gh auth login
gh auth status
```

**SSH** uses a pair of keys. The private key stays on your computer, and GitHub gets the public one:

```bash
ssh-keygen -t ed25519 -C "laptop of Mira"
cat ~/.ssh/id_ed25519.pub
ssh -T git@github.com
```

Copy the output of the second command into Settings, "SSH and GPG keys". The third command tests the connection and greets you by your user name. Protect the key with a passphrase, and make a separate key for each computer. If a laptop is stolen, you delete only its key.

### The first round trip

```bash
git clone git@github.com:example-org/shop.git
cd shop
git switch -c fix-total
git commit -am "Round the order total"
git push -u origin fix-total
```

`clone` copies the whole repository with its history. `origin` is the name of the address you cloned from. The first push of a new branch needs `-u`, so that Git remembers the connection. After it, the output shows an address where you can open a pull request.

### Typical errors

| Message | Meaning |
|---|---|
| `Permission denied (publickey)` | GitHub does not know the key that your computer offers |
| `Repository not found` | wrong address, or you have no access. GitHub does not say which |
| `Support for password authentication was removed` | use `gh auth login` or a token |
| `Updates were rejected` (fetch first) | the branch on GitHub has commits that you do not have |

The second row hides a fact worth knowing. For a private repository that you may not see, GitHub answers "not found" and not "forbidden", so that nobody can find out that it exists.

### Exercise

A colleague says: "I committed the fix yesterday evening, but you cannot see it on GitHub. And my commits show a grey picture instead of my profile." Name both causes and the commands or steps.

### Solution

The commit was never pushed. `git status` says "Your branch is ahead of 'origin/...' by 1 commit", and `git push` publishes it. The grey picture means that the e-mail address in the commit does not belong to the account. The colleague can compare `git config user.email` with the addresses in the GitHub settings, and either correct it or add the address to the account. Adding it also repairs the old commits, because GitHub looks at the address each time.

### Key points

- Git records history on your computer, and GitHub hosts repositories and adds teamwork.
- A commit is private until it is pushed.
- Use two-factor authentication, and keep the recovery codes in a safe place.
- Connect with `gh auth login` or with an SSH key for each computer.

### Questions

Question: What is the difference between Git and GitHub?
Answer: Git is a version control program that works locally and without a network. GitHub is a hosting service for Git repositories, with pull requests, reviews, issues, permissions and automation. Git can be used without GitHub, and other services host Git too.

Question: You committed a change, and a teammate cannot see it. Why?
Answer: A commit is stored only in my local repository. I have to push the branch. After that, the teammate must fetch or look at the branch on GitHub.

Question: When would you use SSH, and when HTTPS?
Answer: Both are secure. HTTPS with a credential helper such as gh is easy and works through most company networks. SSH uses a key for each computer that can be removed separately, and it is convenient if I work with many servers. Some networks block SSH, and then HTTPS is the better choice.

Question: GitHub says "Repository not found", but you are sure that it exists. What could it be?
Answer: The address may contain a mistake, or I am signed in with an account that has no access. For private repositories GitHub does not distinguish the two cases, so that outsiders do not learn about their existence.

## Repositories and finding your way in code
A repository on GitHub is more than a folder with files. It has a front page, rules, settings and tools for reading code. A good front page decides whether a visitor uses your project or leaves.

### Creating one

On the website choose "New", or use the command line:

```bash
gh repo create shop --private --clone
```

If you already have a local project, run this in its folder:

```bash
gh repo create shop --private --source=. --push
```

A frequent trap: you create the repository on the website with a README, and you also have local commits. The two histories have no common start, and the push is rejected. Create the repository on GitHub **empty** when the project already exists on your computer.

### Who can see it

- **Public**: everyone can read and copy it. Only people with rights can change it.
- **Private**: only people whom you invite.
- **Internal**: all members of an enterprise. This exists only for enterprise accounts.

Before you change a repository from private to public, think of the **history**. A password that was deleted a year ago is still in an old commit.

### Files with a special meaning

| File | Purpose |
|---|---|
| `README.md` | shown on the front page |
| `LICENSE` | what others may do with the code |
| `CONTRIBUTING.md` | how to take part, linked when someone opens an issue |
| `SECURITY.md` | how to report a security problem |
| `CODE_OF_CONDUCT.md` | rules for behavior |
| `.github/CODEOWNERS` | who must look at which files |
| `.github/ISSUE_TEMPLATE/` | forms for issues |
| `.github/workflows/` | automation with GitHub Actions |

A README answers five questions in this order: What is it? What does it look like in use? How do I install it? How do I start? Where do I get help? Put a short example near the top.

Without a license, the usual copyright applies. Others may look at public code on GitHub and fork it there, but they may not simply use it in their products. If you want them to use it, add a license.

### Reading foreign code

GitHub has tools that most people discover only after years:

- Press `t` in a repository, and type part of a file name. This is the fastest way to a file.
- Press `.` to open the repository in an editor in the browser.
- Click a line number, hold Shift and click another one, and the address points to these lines.
- Press `y` while you look at a file. The address changes from the branch to the exact commit. This is a **permanent link**. A link to a line on `main` shows other code next month.
- "Blame" shows for each line which commit changed it last, and from there you reach the pull request with the reason.
- "History" shows all commits of a file.

The search understands special words:

```text
repo:example-org/shop path:src/ round_total
org:example-org language:python "def delivery"
is:pr is:merged author:mira label:bug
```

The first two search code. The third, in the search for pull requests, shows merged ones by one author with a label. This also works for your own work, for example when you prepare a review talk.

### Comparing

The address `.../compare/v2.3.0...v2.4.0` shows everything between two tags, branches or commits. This answers "what is in this release?" in seconds.

### Large and unwanted files

GitHub warns about files over 50 MB and rejects files over 100 MB. For large files that belong to the project, there is Git LFS, which stores them outside the normal history. Build results belong into releases or a registry. Packages such as `node_modules` belong in `.gitignore`.

### The end of a repository

"Archive" makes a repository read-only. Everybody sees that it is no longer maintained, and all links still work. Prefer this to deleting. If you rename a repository or move it to another owner, GitHub redirects the old address, as long as nobody creates a new repository with the old name.

### Exercise

You want to show a colleague the function `round_total` as it is **today**, in a message that people will still read in a year. Describe the steps, and explain why the address from the browser line is not enough.

### Solution

Open the repository, press `t`, type the file name and open the file. Click the first line of the function, and with Shift the last one. Press `y`, so that the address contains the commit id in place of `main`, and copy it. An address with `main` and line numbers always shows the present state. After a few changes, lines 40 to 52 are something else, and the reader sees the wrong code.

### Key points

- Create the repository on GitHub empty if the project already exists on your computer.
- README, LICENSE and CONTRIBUTING tell visitors what it is and what they may do.
- Press `t` to find a file and `y` for a permanent link.
- Archive a finished project rather than deleting it.

### Questions

Question: What must a good README contain?
Answer: What the project does, a short example, how to install and start it, and where to get help or how to contribute. A reader should be able to decide within a minute whether the project fits, and to run it within a few.

Question: A public repository has no license. May your company use the code?
Answer: Not without asking. Without a license the normal copyright applies, and being public gives no right to use the code in a product. I would ask the author to add a license.

Question: Why is a link to a file on main a bad reference in documentation?
Answer: The content under this address changes with each commit, so line numbers soon point to other code. A permanent link contains the commit id and always shows the same text. Pressing y on the file page creates it.

Question: What do you check before you make a private repository public?
Answer: The whole history for passwords, keys, customer data and internal addresses, because old commits become public too. Also issues, pull requests, the wiki and logs of automation, and whether a license is present and all code may be published.

## Issues that lead to action
"The cart is broken." Such a message costs the reader an hour of questions. An **issue** is a page for one bug, one wish or one task, with a discussion and a state. Written well, it can be solved by someone who has never spoken with you.

### A useful bug report

Four parts are enough: what you did, what you expected, what happened, and with which version.

```markdown
**Steps**
1. Add two items to the cart
2. Remove the first item

**Expected:** the total covers one item
**Actual:** the total still covers two items

**Version:** 2.3.1, Firefox on Linux

The browser console shows:
`TypeError: item is undefined (cart.js:88)`
```

The title is the most important line, because people see it in lists. "Total is not updated after removing an item" can be found again. "Bug in cart" cannot. Search before you write, in closed issues too. If one exists, add your new facts there. If you only want to say "me too", use the thumb on the first message, because each comment sends a message to all readers.

For a feature, describe the **problem** before your solution. "I have to copy 40 addresses by hand each week" opens a better discussion than "add an export button".

### Markdown on GitHub

Text on GitHub is written in Markdown, with some additions:

| You write | You get |
|---|---|
| a word between single backticks | code in a line |
| three backticks and `python` | a block with colors |
| `- [ ] write tests` | a box that can be ticked |
| `#42` | a link to issue or pull request 42 |
| `example-org/api#7` | a link to another repository |
| `@example-org/payments` | a message to a team |
| `> [!WARNING]` as the first line of a quote | a colored box |

A commit id becomes a link by itself. A permanent link to lines of code appears as a small excerpt. Put long logs into a `details` block, or attach them as a file, so that the issue remains readable. A diagram can be written as text in a `mermaid` block.

### Sorting

- **Labels** describe the kind and the state: `bug`, `docs`, `needs-info`. Ten clear ones are better than sixty.
- **Assignees** say who works on it. An issue with five assignees has nobody.
- **Milestones** collect issues for a date or a version.
- **Sub-issues** divide a large task into parts and show the progress.
- An issue can be marked as **blocked by** another.

A list such as `is:open is:issue no:assignee label:bug sort:created-asc` shows the oldest bugs without an owner. Save such searches as bookmarks.

### Forms

With a file in `.github/ISSUE_TEMPLATE/`, GitHub shows a form in place of an empty page:

```yaml
name: Bug report
description: Something does not work
labels: [bug, needs-triage]
body:
  - type: textarea
    id: steps
    attributes:
      label: Steps to repeat it
      placeholder: "1. Open ..."
    validations:
      required: true
  - type: input
    id: version
    attributes:
      label: Version
    validations:
      required: true
```

Ask only for what you really need. After ten required fields, people do not report anything.

### Closing by a pull request

If the description of a pull request contains `Closes #42`, GitHub links the two and closes the issue as soon as the pull request is merged into the **default branch**. `Fixes` and `Resolves` work as well. A merge into another branch does not close it. This connection is valuable later: from a line of code you get to the commit, then the pull request, then the issue with the reason.

> Issues in a public repository can be read by everyone. Never paste passwords, customer data or whole configuration files. Report security problems privately, as `SECURITY.md` describes, because an open issue also informs attackers.

### Exercise

Improve this issue: title "Problem!!!", text "Export doesn't work, please fix quickly. I tried everything."

### Solution

```markdown
Title: CSV export stops at 1,000 rows without an error

**Steps**
1. Open the list "Orders" with more than 1,000 entries
2. Press "Export", format CSV

**Expected:** all orders are in the file
**Actual:** the file ends after 1,000 rows, and no message appears

**Version:** 2.3.1
**Tried:** the same with format XLSX works, also with 5,000 rows
```

The title now names the effect. The last line saves time, because it shows that only the CSV part is concerned.

### Key points

- A bug report contains steps, expectation, result and version.
- The title is found in searches, so it names the visible effect.
- `Closes #42` in a pull request closes the issue when it is merged into the default branch.
- Security problems and private data do not belong in public issues.

### Questions

Question: What makes a bug report good?
Answer: Someone who does not know the problem can repeat it. That needs exact steps, the expected and the actual result, the version and environment, and error messages as text. A clear title helps others to find it.

Question: A pull request with "Closes #42" was merged, but the issue is still open. Why?
Answer: The keyword works only when the pull request is merged into the default branch. If it went into another branch, such as a release branch, the issue stays open. A spelling mistake or a missing number sign is another possible reason.

Question: How do you keep a list of 500 open issues useful?
Answer: With a few clear labels, a form that asks for the needed facts, and a fixed time each week to look at new ones. I close duplicates and questions without an answer in a friendly way, and mark what we will not do as not planned. An honest list of 80 is better than an endless one.

## Your first pull request
You have finished a change on a branch. A **pull request**, or PR, asks the others to take it over. It shows the difference, runs checks, and gives people a place to talk. It is the heart of working with GitHub.

### Opening it

```bash
git switch -c fix-total
git commit -am "Round the order total to two decimals"
git push -u origin fix-total
gh pr create --base main --title "Round the order total to two decimals" \
  --body "Totals showed long decimals. Tested with three carts. Closes #42"
```

On the website, a yellow bar offers "Compare & pull request" after a push. `base` is the branch that receives the change, and `compare` or `head` is yours. Check both, because a wrong base shows hundreds of foreign changes.

A pull request belongs to the **branch**, not to a certain commit. If you push again, it updates itself. You do not open a new one after a review.

### The parts of the page

- **Conversation**: description, comments, and the state of the checks at the bottom.
- **Commits**: the single commits.
- **Checks**: results of automated tests.
- **Files changed**: the difference, where people leave comments on lines.

### A description that saves time

Write for a person who does not know what you have thought about for two days. Three questions: **Why** is this change needed? **What** does it do, in two or three sentences? **How** did you test it? Add a picture if something visible changed. Say what you left out on purpose.

A file `.github/PULL_REQUEST_TEMPLATE.md` fills the field with your questions:

```markdown
## Why

## What changed

## How I tested it

- [ ] Tests added or updated
- [ ] Documentation updated if behavior changed
```

Keep it short. Nobody fills in a form of thirty lines honestly.

### Small is fast

Reviewers read 100 lines carefully and only skim 1,500. Give each pull request one purpose. If you had to rename something on the way, open a separate one for it. The reviewer then sees 200 harmless renames in one, and ten important lines in the other.

### Drafts

`gh pr create --draft`, or the arrow beside the button, opens a **draft**. It cannot be merged, and code owners are not asked yet. Use it to run the checks early or to ask "is this the right direction?" before you invest three more days. When it is done, press "Ready for review".

### Before you ask for a review

Read your own difference on the website, from top to bottom, as if someone else had written it. You will nearly always find something: a forgotten print, a wrong file, a comment that no longer fits. Leave comments on your own lines where you expect a question. This takes five minutes and saves a day of waiting.

### Working with the others

Choose reviewers on the right side. After a review, repair the points, push, answer each comment, and press the round arrow beside the reviewer's name to ask again. Without this, many reviewers do not notice that it is their turn.

```bash
gh pr status
gh pr checks --watch
gh pr view --web
```

`gh pr checks --watch` waits until all checks are finished and shows the result.

### Exercise

Your pull request shows 214 changed files, but you changed only three. Name the two most likely causes and how you check them.

### Solution

First, the base is wrong, for example `release/2.3` instead of `main`. The line under the title shows it, and "Edit" beside the title lets you change it. Second, you started your branch from another branch and not from `main`, so the commits of that branch are included. `git log --oneline origin/main..HEAD` lists what your branch contains beyond `main`. If foreign commits are there, wait until the other branch is merged, or move your commits with `git rebase --onto origin/main other-branch`, and push with `--force-with-lease`. A third possibility is a tool that has changed all line ends, which the difference shows as whole files that look the same.

### Key points

- A pull request follows its branch, so new pushes update it.
- Explain why, what and how it was tested.
- Keep one purpose for each pull request, and use drafts for early questions.
- Read your own difference first, and ask again for a review after changes.

### Questions

Question: A reviewer asks for changes. Do you open a new pull request?
Answer: No. I commit to the same branch and push. The pull request, its checks and the discussion are updated. Then I answer the comments and request the review again.

Question: Why are small pull requests better?
Answer: Reviewers understand them completely and find more mistakes, they are merged faster, conflicts are rarer, and a revert removes exactly one thing. A large change can usually be split into preparation, core and clean-up.

Question: What is a draft pull request good for?
Answer: It shows unfinished work, runs the automatic checks and allows early feedback, but it cannot be merged and does not ask code owners for a review yet. It prevents that someone spends days on a direction that the team does not want.

Question: Your pull request contains commits that are not yours. How did that happen?
Answer: Probably I created the branch from another feature branch, or I chose the wrong base branch. I compare origin/main with my branch, and either correct the base or rebase only my own commits onto main.
