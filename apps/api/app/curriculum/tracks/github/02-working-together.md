---
title: Reviews, rules and releases
level: intermediate
---

## Reviewing pull requests well
A review finds mistakes, but that is only half of it. It also spreads knowledge: after it, two people understand the code. GitHub gives you the tools, and the quality comes from the order in which you look.

### What to look at, in which order

1. **The goal.** Read the description and the linked issue. Does the change solve the right problem? If not, stop here and talk.
2. **The approach.** Is it in the right place? Is there already something similar in the code?
3. **Behavior.** Empty values, errors, two users at the same time, large amounts, permissions.
4. **Tests.** Would they fail if the change were removed? Do they test the odd cases?
5. **Names and structure.** Will someone understand this in a year?
6. Leave spacing and formatting to tools.

If you begin at the end, you write twenty comments about names in code that should not exist.

### The tools

On the page "Files changed", click the plus sign beside a line, or drag over several lines. You have two buttons. "Add single comment" sends at once. "Start a review" collects your comments, and you send them together at the end. Use the second one. The author then gets one message and not fifteen.

You finish with one of three choices:

| Choice | Meaning |
|---|---|
| Comment | remarks without a decision |
| Approve | from my side it can be merged |
| Request changes | something must change before the merge |

If the branch rules require reviews, "Request changes" blocks the merge until this reviewer approves or somebody with rights dismisses the review. So use it for real problems, and then be reachable. A reviewer who blocks and goes on holiday is a problem of its own.

Mark files as "Viewed" when you have finished them. GitHub folds them and shows them again only if they change. After new commits, "Changes since your last review" shows only what is new.

### Suggesting text directly

For small things, write the correction in place of a description. In the comment field, press the button with the plus and minus sign. GitHub inserts a block that begins with three backticks and the word `suggestion` and contains the line that you are looking at. Change the text inside the block to what you propose, for example `return round(total, 2)`.

The author can accept it with a click, and GitHub makes a commit with both names. For a larger change, describe the idea and leave the work to the author.

### Words that help

Say what kind of comment it is. Many teams use short words at the beginning: `blocking:`, `question:`, `idea:`, `nit:` for trifles. Then the author knows what must be done. Give the reason. "This fails for an empty cart, because `items[0]` does not exist" teaches something. "Wrong" does not. Talk about the code and not about the person. And write one good thing when you find one. It is honest feedback too.

### Running it

A difference shows only the lines that changed. Problems are often in lines that did **not** change but use the changed ones. For risky changes get the branch:

```bash
gh pr checkout 57
gh pr diff 57 --name-only
gh pr checks 57
gh pr review 57 --request-changes --body "An empty cart crashes the total"
```

`gh pr checkout` also works for pull requests from forks. Do not run code of strangers on your computer without reading it first. Installing packages can already execute scripts.

### As the author

A comment is not an attack. If a reviewer does not understand something, others will not understand it later either, so improve the code and not only the answer. If you disagree, give your reason once. If you still disagree after two rounds, talk for five minutes and write the result into the pull request. Whoever opened a conversation should normally resolve it, because this person knows whether the answer is enough. Agree on this in the team.

### Speed

A pull request that waits for two days costs more than most mistakes. Agree on a time, for example a first answer within half a working day. Reviewing is work and not a favor.

### Exercise

You review this Python change for a function that calculates the average rating: `return sum(ratings) / len(ratings)`. The tests use `[4, 5]`. Write two comments, each marked by its kind.

### Solution

`blocking: This raises ZeroDivisionError for a product without ratings. New products have none, so the page would fail. What should we show in this case? Returning None and hiding the stars would work for me. Please add a test for the empty list.`

`idea: statistics.mean would say more clearly what happens here. Fine for me as it is, too.`

The first names the case, the effect, a suggestion and the missing test. The second makes clear that it is a matter of taste.

### Key points

- Look at the goal first, then the approach, behavior, tests, and last the names.
- Collect comments in one review, and mark what must be changed.
- Get the branch and run it when the change is risky.
- "Request changes" can block the merge, so use it carefully and stay reachable.

### Questions

Question: How do you review a pull request?
Answer: I read the description and the issue to understand the goal, then check whether the approach fits. After that I look at behavior in odd cases, errors, security and tests, and at last at names. I leave formatting to tools, give reasons, and mark which comments are blocking.

Question: Why is reading the difference sometimes not enough?
Answer: It shows only changed lines. Code that did not change but depends on them can break, and visible behavior cannot be judged from the text. For risky changes I check out the branch, run it and look at the callers.

Question: The author disagrees with your comment. What do you do?
Answer: I check whether it is a real problem or my taste. For taste the author decides. For a real problem I explain the concrete effect, ideally with an example or a failing test. If we do not agree after two rounds, we talk directly or ask a third person, and write down the decision.

Question: What do you do with a pull request of 2,000 lines?
Answer: I ask whether it can be split, and suggest where, for example renames apart from new behavior. If it is generated code or a pure move, I check how it was made and look at samples. I do not approve something that I could not really review.

## Merging on GitHub
The review is done, and all checks are green. Now the change must reach `main`. GitHub offers several buttons and helpers, and a team should decide once how it uses them.

### Three methods

| Button | On `main` you get | Fits |
|---|---|---|
| Create a merge commit | all commits and one merge commit | teams that care for their commits |
| Squash and merge | one new commit | most teams, any messy branch |
| Rebase and merge | each commit copied, no merge commit | a straight history with single steps |

In the settings of the repository you allow one or more of them. Allow only one, and the history stays uniform. For squash you can also choose that the title and description of the pull request become the commit message. Then a good description is in the Git history forever.

After squash and rebase, the commits on `main` have new ids. Git does not know that your branch was merged. If you go on working on it, the next pull request shows old changes again. So delete the branch, and begin a new one from `main`. The setting "Automatically delete head branches" does the first half by itself.

### Conflicts

If GitHub says "This branch has conflicts that must be resolved", both sides changed the same lines. Simple cases can be solved in the browser with "Resolve conflicts". For everything else use your computer, because there you can run the tests:

```bash
git switch fix-total
git fetch origin
git merge origin/main
git push
```

Open the files that Git names, decide for each place, commit and push. If your team prefers a rebase, use `git rebase origin/main` and `git push --force-with-lease`. A solution that compiles is not automatically right, so run the tests.

### "This branch is out-of-date"

This is not a conflict. `main` has new commits, and a rule demands that the branch contains them, so that the checks test the real combination. The button "Update branch" merges `main` into yours. In a busy repository this becomes a race: you update, wait for the checks, and in the meantime someone else has merged.

### Merge queue

A **merge queue** ends this race. You press "Merge when ready", and GitHub puts the pull request in a line. For each entry it makes a temporary branch with `main`, all entries before it, and yours. It runs the checks there. If they pass, everything is merged in this order. If they fail, only the guilty one is removed. Automated workflows must react to the event `merge_group`, or the queue waits for checks that never start. The function is not available for every plan and kind of account.

### Auto-merge

If only the checks or an approval are missing, turn on **auto-merge**:

```bash
gh pr merge 57 --squash --auto --delete-branch
```

GitHub merges as soon as all rules are fulfilled. The repository must allow it. It makes sense only with required checks. Without rules there is nothing to wait for, and the merge happens at once.

### Taking something back

A merged pull request has the button **Revert**. It opens a new pull request that takes back the change. History is not deleted, and the revert is reviewed and tested as well. If you want to bring the change in again later, revert the revert, and add the repair in the same pull request.

If the branch was deleted too early, the page of the pull request has "Restore branch".

### Stacked pull requests

You have finished part 1, and part 2 builds on it. Open the second pull request with the branch of the first as its base. The reviewer then sees only the difference of part 2. When part 1 is merged and its branch is deleted on GitHub, GitHub changes the base of part 2 to `main`. After a squash, part 2 still contains the old commits of part 1. Remove them with `git rebase --onto origin/main old-part-1 part-2`.

### Exercise

The team uses squash. You merged part 1 (branch `api`), and now the pull request for part 2 (branch `web`, started from `api`) shows the changes of part 1 again, with conflicts. Explain, and give the commands.

### Solution

`main` has one new commit with the content of part 1, but `web` still has the original commits. For Git these are different. Copy only your own commits to the new `main`:

```bash
git fetch origin
git rebase --onto origin/main api web
git push --force-with-lease
```

`--onto origin/main` names the new place, `api` the end of what is left out, and `web` the branch. If the local branch `api` is already gone, use the id of its last commit.

### Key points

- Allow one merge method, and delete branches after the merge.
- "Out-of-date" means missing commits, and "conflicts" means the same lines were changed.
- A merge queue tests pull requests in the order in which they will be merged.
- Revert creates a new pull request and keeps the history.

### Questions

Question: What is the difference between the three merge buttons on GitHub?
Answer: A merge commit keeps all commits and joins the histories with an extra commit. Squash makes one new commit from the whole pull request. Rebase copies each commit onto the target without a merge commit. Squash and rebase create new commit ids.

Question: After a squash merge you go on working on the same branch, and the next pull request shows old changes. Why?
Answer: main has a new commit with the combined content, but not the original commits of my branch. Git therefore still counts them as not merged. I should start each task on a new branch from the current main.

Question: What problem does a merge queue solve?
Answer: Two pull requests can each pass their checks and fail together. Requiring up-to-date branches prevents this but causes endless updating in busy repositories. The queue tests each one together with those before it and merges only combinations that passed.

Question: A merged change breaks production. What do you do on GitHub?
Answer: I press Revert on the merged pull request, which creates a new one that takes back exactly this change, and merge it after the quick checks. If deployment takes long, I deploy the previous version first. The repair follows in peace, in a new pull request.

## Branch rules and code owners
Without rules, one mistaken `git push --force` can damage `main` for everyone, and "just a small change" lands there without a review. Rules turn an agreement between people into something that GitHub enforces.

### Rulesets and branch protection

There are two systems. **Branch protection rules** are the older one. **Rulesets** are the newer one, and they can do more:

- Several rulesets can apply to the same branch, and then the strictest rule counts.
- They can be defined for a whole organization.
- Everyone who can read the repository can see them.
- They have a state: active, disabled, and on some plans "evaluate", which only records what would have been blocked.
- They also exist for tags.

You find them under Settings, "Rules". In private repositories some functions depend on the plan.

### The rules that matter

| Rule | Prevents |
|---|---|
| Require a pull request before merging | direct pushes |
| Required approvals | merging without a second person |
| Dismiss stale approvals when new commits are pushed | "approve, then sneak in something" |
| Require approval of the most recent push | that the last person who pushed approves themselves |
| Require conversation resolution | forgotten comments |
| Require status checks to pass | merging with failing tests |
| Require branches to be up to date | testing against an old `main` |
| Block force pushes | rewriting the history |
| Restrict deletions | deleting the branch |
| Require signed commits | commits without proof of the author |
| Require linear history | merge commits |

For a small team, begin with these: pull request, one approval, dismissed stale approvals, the tests, and no force push. Do not demand five approvals. People then approve without reading, because everyone relies on the other four.

### Required checks and their trap

You choose a check by its **name**, for example `test`. It must have run in the repository recently to appear in the list. If you rename the job, GitHub waits for the old name, and nobody can merge any more. The message is "Expected, waiting for status to be reported". The same happens if a workflow does not start because of a path filter. The cure is one job that always runs and collects the results of the others. Only this one is required.

### Who can go around the rules

A list of **bypass** actors names people, teams or apps to whom the ruleset does not apply. Keep it nearly empty. In the older system, administrators could go around the rules unless "Do not allow bypassing the above settings" was turned on. If an exception for emergencies is needed, allow it only through a pull request, so that it leaves a trace.

### Code owners

The file `.github/CODEOWNERS` says who is responsible for which files:

```text
*                 @example-org/developers
/payments/        @example-org/payments
*.sql             @example-org/data
/.github/         @example-org/platform
/payments/docs/
```

GitHub asks the owners for a review automatically when a pull request changes these files. Three rules decide how the file is read:

- The **last** fitting line wins, not the most exact one. So general patterns stand at the top.
- A line without an owner, such as the last one, means that nobody is responsible.
- If several owners stand in one line, one of them is enough.

The order matters more than people think. This program reads the file in the same simplified way:

```python
from fnmatch import fnmatchcase

lines = [("*", "developers"), ("payments/*", "payments"), ("*.sql", "data")]


def owner(path):
    result = None
    for pattern, team in lines:
        if fnmatchcase(path, pattern):
            result = team
    return result


for path in ["cart.py", "payments/card.py", "payments/refund.sql"]:
    print(path, "->", owner(path))
```

Output:
```text
cart.py -> developers
payments/card.py -> payments
payments/refund.sql -> data
```

The payments team does **not** see the last file, because the line for `*.sql` comes later. If that is not wanted, move the line for payments to the end.

The file alone only **asks** for reviews. It blocks nothing. For that you need the rule "Require review from Code Owners". The owners also need write access to the repository, or GitHub ignores the line. The page of the file shows such errors.

### Exercise

The team wants: nobody changes `/.github/workflows/` without the platform team, and nobody can approve their own last-minute change. The file `CODEOWNERS` exists and contains `/.github/ @example-org/platform` as its first line and `* @example-org/developers` as its last. What is wrong, and which rules are missing?

### Solution

The last line fits every file and wins, so the platform team is never asked. The general line must be at the top. Then turn on "Require review from Code Owners", because the file alone blocks nothing. For the second wish, turn on "Dismiss stale approvals when new commits are pushed" and "Require approval of the most recent push". Protect `CODEOWNERS` itself too. It is inside `/.github/`, so the platform team owns it.

### Key points

- Rulesets enforce reviews, checks and a safe history, and several of them add up.
- Old approvals should be dismissed when new commits arrive.
- A required check is found by its name, and one that never runs blocks the merge.
- In `CODEOWNERS` the last fitting line wins, and it blocks only with the matching rule.

### Questions

Question: How do you protect the main branch?
Answer: With a ruleset: changes only through pull requests, at least one approval that is dismissed by new commits, required tests, and no force pushes or deletion. For sensitive folders I add code owners with a required review. The bypass list stays as short as possible.

Question: A pull request shows "Expected, waiting for status to be reported" for hours. What happened?
Answer: A required check has never started for this commit. Usually the job was renamed, its workflow was skipped by a path filter, or it does not react to this event. I require one collecting job that always runs, or correct the name in the rule.

Question: CODEOWNERS exists, but changes to the payments folder are merged without that team. Why?
Answer: Either the rule that requires a review from code owners is off, because the file alone only requests reviews. Or a later line in the file fits the same files and wins. A team without write access is also ignored.

Question: Why dismiss approvals when new commits are pushed?
Answer: An approval covers only what the reviewer has seen. If it stayed valid, someone could add unreviewed code afterwards and merge it.

## Planning with projects, milestones and discussions
Issues grow in number. After some months nobody can say what is important, who works on what, or whether the release is in danger. GitHub has several tools for the overview. They look similar but answer different questions.

### Which tool for which question

| Question | Tool |
|---|---|
| What is this one task about? | issue |
| Which parts does this large task have? | sub-issues |
| What belongs to version 2.4? | milestone |
| What is the team doing this week? | project |
| What do people think about an idea? | discussion |
| How does the system work? | files in the repository, or the wiki |

### Projects

A **project** is a table over issues and pull requests, also from several repositories. It belongs to a person or an organization and not to a single repository. You add **fields**: status, priority, size, a date, or an iteration, which is a period of one or two weeks.

The same data can be shown in several **views**:

- **Table**: good for sorting and filling in many fields.
- **Board**: columns by status, such as Todo, In progress, Done. Cards are moved with the mouse.
- **Roadmap**: bars on a time line.

Each view has its own filter, for example `status:"In progress" assignee:@me` for your own day, or `label:bug priority:High` for the meeting on Monday. Save a view for each recurring question.

### Letting it run by itself

A board that people must maintain by hand is wrong after two weeks. Turn on the built-in workflows of the project:

- New issues with the label `team-shop` are added.
- New entries get the status "Todo".
- A closed issue or a merged pull request becomes "Done".
- Finished entries are archived after some weeks.

Then the board follows from normal work: someone writes `Closes #42` in a pull request, merges it, the issue closes, and the card moves. For more, there is the command line:

```bash
gh project list --owner example-org
gh project item-add 7 --owner example-org \
  --url https://github.com/example-org/shop/issues/42
```

`gh auth refresh -s project` first gives the tool the needed right.

### Rules for a board that helps

1. Few columns. If two of them always look the same, remove one.
2. A limit for "In progress". Two tasks for each person are plenty. Ten started tasks are ten unfinished ones.
3. One order. The top card in "Todo" is the next one.
4. Large tasks are divided until each part takes a few days at most.

### Milestones

A milestone belongs to one repository, has a date, and shows the share of closed issues. It fits versions: "2.4.0, May 12, 18 of 25 closed". For work over several repositories, use a field in a project.

### Discussions

Not every conversation is a task. "Which database should we use?" has no steps and is never "closed". **Discussions** are a forum in the repository, with categories such as questions, ideas and announcements. In the category for questions, an answer can be marked as the solution, and later readers find it. An idea that is accepted becomes an issue with one click. An issue that is really a question can be moved the other way.

### Where knowledge belongs

Each repository can have a **wiki**. It is quick to write, but changes there are not reviewed, and it is not connected to the version of the code. Documentation in the folder `docs/` is changed in the same pull request as the code and stays correct for each version. For most teams this is better. Decisions with their reasons fit well into short files, for example `docs/decisions/012-use-postgresql.md`.

### Exercise

A team of five has 180 open issues in three repositories. Each week they ask: "What is next?" Give a set-up with one project, its fields and two views, and say what happens with the 180 issues.

### Solution

One project for the team, with entries from all three repositories. Fields: status (Todo, In progress, Review, Done), priority (three steps), size (S, M, L) and iteration. View one, "This week": a board with the filter for the current iteration. View two, "Next": a table of everything with status Todo, sorted by priority. The automation adds new issues and moves closed ones.

Of the 180 issues, only what the team wants to do in the next two or three months goes into the project. The rest is looked through once: close duplicates and outdated ones, ask for missing facts, and leave the others without a promise. The meeting then takes ten minutes, because it looks only at the first five lines of the second view.

### Key points

- A project collects issues and pull requests from several repositories in views.
- Automation keeps the status correct, and manual boards are soon wrong.
- Milestones are for versions of one repository, and discussions for open conversations.
- Documentation in the repository is reviewed and fits the version of the code.

### Questions

Question: What is the difference between a milestone and a project on GitHub?
Answer: A milestone groups issues of one repository for a date or version and shows the progress. A project is a flexible table or board with its own fields over several repositories, for planning the daily work of a team.

Question: How do you keep a project board up to date?
Answer: With automation: new issues are added, linked pull requests close issues, and closed entries move to done. The team only decides the order and the status "in progress". A small number of columns and a limit for started work help too.

Question: When do you open a discussion and not an issue?
Answer: When there is no clear task yet, for example for a question, an idea or a decision with several opinions. An issue should describe something that can be finished. If a discussion leads to work, I create an issue from it.

Question: Why put documentation into the repository and not into the wiki?
Answer: It is changed and reviewed together with the code, each version has the fitting text, and it can be checked automatically. A wiki is easier to edit but is often forgotten and does not follow branches or releases.

## Releases, packages and pages
Your code is on `main`. Users want something else: a version with a number, a list of changes and a file to download. A **release** on GitHub is exactly this, tied to a Git tag.

### Version numbers

Most projects use **semantic versioning** with three numbers, `MAJOR.MINOR.PATCH`:

| Change | Raise | Example |
|---|---|---|
| repair, nothing else changes | PATCH | 2.3.1 to 2.3.2 |
| new function, old use still works | MINOR | 2.3.2 to 2.4.0 |
| something old breaks | MAJOR | 2.4.0 to 3.0.0 |

A version such as `2.4.0-beta.1` is a preview. It counts as **older** than `2.4.0`. The promise is what matters: a user can install any `2.x` without changing their code.

### Making a release

```bash
git switch main
git pull
git tag -a v2.4.0 -m "Version 2.4.0"
git push origin v2.4.0
gh release create v2.4.0 --title "2.4.0" --generate-notes dist/shop.tar.gz
```

The last command creates the page, writes notes from the merged pull requests, and attaches the file. GitHub adds the source code as an archive by itself. With `--draft` you can look at it before the others do, and `--prerelease` marks a preview.

If you write only `gh release create v2.4.0` and the tag does not exist, GitHub creates it on the newest commit of the default branch. That may contain more than you tested. Create the tag yourself, or give `--target` with a commit.

### Notes that people read

The generated notes are a list of titles of pull requests. So good titles pay off a second time. A file sorts them by label:

```yaml
# .github/release.yml
changelog:
  exclude:
    labels: [ignore-for-release]
  categories:
    - title: Breaking changes
      labels: [breaking]
    - title: New
      labels: [feature]
    - title: Repairs
      labels: [bug]
    - title: Other
      labels: ["*"]
```

Write two or three sentences by hand at the top: what is the most important change, and what must users do? For a breaking change, show the old and the new way.

### After the release

Never move a published tag to another commit, and never replace a file silently. People, caches and other builds would then have different things under the same name. If something is wrong, publish `2.4.1`. A repository or organization can turn on **immutable releases**, and then GitHub itself forbids such changes to new releases.

`https://github.com/example-org/shop/releases/latest` always leads to the newest full release. Previews do not count.

### Packages

**GitHub Packages** hosts packages for npm, Maven, NuGet, RubyGems and container images, beside the code. The registry for images has the address `ghcr.io`:

```bash
echo "$TOKEN" | docker login ghcr.io --username mira --password-stdin
docker pull ghcr.io/example-org/shop:2.4.0
```

Rights can come from the linked repository. A package can be private even if the code is public, and the other way round, so check the visibility after the first push. Public libraries for everybody normally go to the official registry of the language, because users search there.

### Pages

**GitHub Pages** publishes static files as a website: HTML, CSS, JavaScript and pictures, but no programs on a server. It is made for documentation, project pages and portfolios. Two sources are possible: a branch with an optional folder `/docs`, or a workflow of GitHub Actions that builds the site first.

- A repository named `<user>.github.io` becomes the page of the account.
- Every other repository appears under `<user>.github.io/<repository>/`. Links that begin with `/` then break, because the project is in a subfolder. This is the most frequent mistake.
- With your own domain, you set a DNS entry and the name in the settings, and turn on "Enforce HTTPS".

A page can be visible to the whole world although its repository is private. Check this before you publish internal documentation.

### Exercise

Since version 1.8.2 there were these merged changes: a repair of the date format, a new export function, and the removal of the function `old_total`, which was marked as outdated since 1.5. Which number does the next version get? What should stand at the top of the notes?

### Solution

It is 2.0.0. Removing a public function can break the code of users, even if it was announced before. The largest change decides, so the repair and the new function are included. At the top: "`old_total` has been removed. Use `order_total(order)` instead, which returns the same value." If the team does not want a major version now, it leaves the removal out, releases 1.9.0 with the other two, and removes the function later.

### Key points

- A release belongs to a tag and has notes and files.
- Raise MAJOR for breaking changes, MINOR for new functions and PATCH for repairs.
- Never change a published version, but publish a new one.
- Pages serves static files, and project pages live in a subfolder.

### Questions

Question: What is the difference between a tag and a release on GitHub?
Answer: A tag is a Git name for a commit. A release is a page on GitHub built on a tag, with a title, notes and downloadable files. Every release has a tag, but not every tag has a release.

Question: You find a serious mistake one hour after publishing 2.4.0. What do you do?
Answer: I repair it and publish 2.4.1, and add a note to 2.4.0. I do not move the tag or replace the files, because some users already have the old ones, and the same number would mean two different things.

Question: When do you raise the major version?
Answer: When a user of the public interface may have to change something, for example after removing or renaming a function or changing its result. New functions raise the minor version, and repairs raise the patch version.

Question: Your page works on your computer, but on GitHub Pages the styles are missing. Why?
Answer: A project page lives under the name of the repository, as in user.github.io/shop/. Addresses that start with a slash point to the root of the domain and not to this folder. I use relative paths or set the base path in the build tool.
