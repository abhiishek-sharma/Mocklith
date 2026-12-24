---
title: Interview preparation
level: advanced
---

## Quick review and your profile
Questions about GitHub rarely stand alone. They appear in talks about teamwork, quality and security. The interviewer often has your profile open as well. This lesson repeats the facts and shows how to prepare both.

### Terms that are confused

| Pair | Difference |
|---|---|
| Git and GitHub | the program and one hosting service |
| fork and clone | a copy on GitHub and a copy on your computer |
| fork and branch | another repository and another line in the same one |
| pull and pull request | a Git command and a proposal on the website |
| `origin` and `upstream` | your copy and the original project |
| tag and release | a Git name and a page with notes and files |
| issue and discussion | something to be done and something to talk about |
| approve and merge | an opinion and the action |
| alert and security update | the message and the pull request that repairs it |

### Short answers with a point

**"Why pull requests at all, if we trust each other?"** They are not about distrust. Two people know the code afterwards, the tests run before the merge, and the reason is stored.

**"Squash or merge commit?"** Squash gives one commit for each pull request, which is easy to read and to revert. A merge commit keeps the single steps. It matters more that the team decides once.

**"What does CODEOWNERS do?"** It asks owners for reviews. It blocks only together with a branch rule, and the last fitting line wins.

**"What happens to a pull request when you push again?"** It is updated, the checks run again, and depending on the rules old approvals become invalid.

**"A private repository was forked, and then the person left. What about the fork?"** For organizations, private forks lose access together with the person's access to the original. Copies on their computer remain, and no rule can take them back. So secrets that they knew must be replaced.

**"Can you delete something from GitHub completely?"** You can rewrite the history and ask the support to clear caches. Forks and clones keep their copies. So treat everything that was public as known.

### Reading a situation in the terminal

A practical test may show you such an output and ask what to do:

```text
$ git push
 ! [remote rejected] main -> main (push declined due to repository
   rule violations)
$ git push origin fix-total
 ! [rejected] fix-total -> fix-total (non-fast-forward)
```

The first is a rule of GitHub: direct pushes to `main` are not allowed, so create a branch and open a pull request. The second comes from Git: the branch on GitHub has commits that you do not have, perhaps from a colleague or from the button "Update branch". Fetch and look, then merge or rebase. Do not use `--force` as a reflex, because it could delete the work of someone else. You can prepare the first case without losing your commit:

```bash
git init -q --initial-branch main demo && cd demo
git config user.name "Mira Example" && git config user.email mira@example.com
git commit -q --allow-empty -m "Start"
start=$(git rev-parse HEAD)
git commit -q --allow-empty -m "Fix the total"
git switch -q -c fix-total
git branch -q -f main "$start"
git log --format='%s' main
echo "--"
git log --format='%s' fix-total
```

Output:
```text
Start
--
Fix the total
Start
```

The commit was made on `main` by mistake. The new branch keeps it, and `main` goes back to its old place. In real life, use `origin/main` in place of `$start`. Then push `fix-total`, and open the pull request.

### Your own profile

People look at it for two minutes. Make these two minutes count:

- Pin three to six repositories that you can explain. Each needs a README with a picture or an example.
- Archive or hide exercises that you no longer stand behind.
- Write a short README for your profile, in a repository with the same name as your user name: what you do, what you look for, how to reach you.
- Show how you **work**: a few pull requests with good descriptions and reviews say more than green squares in the calendar.
- Prepare one project so well that you can explain a decision, a mistake and a trade-off.
- Do not claim the work of others. If a project follows a course, say what you added yourself.

### Exercise

Prepare an answer of about one minute to: "Show me a pull request that you are proud of." Which five points belong in it?

### Solution

1. The problem, in one sentence, and who had it.
2. The idea, and one alternative that you rejected, with the reason.
3. How you kept the change small, or divided it.
4. What the review changed. This point is the strongest, because it shows that you can take criticism.
5. The result: what became better, and how you know it.

Choose a pull request that is public or that you are allowed to describe. For work at a company, speak about the problem in general, and do not show internal code.

### Key points

- Explain the pairs of the table in one sentence each.
- Separate messages of Git from rules of GitHub.
- Never answer a rejected push with `--force` before you have looked.
- Your profile should contain a few explained projects instead of many unfinished ones.

### Questions

Question: You committed to main by mistake, and the push is refused. How do you save the work?
Answer: I create a new branch at this point, which keeps the commit. Then I set my local main back to origin/main, push the branch and open a pull request. Nothing is lost, because a branch is only a name for a commit.

Question: What is the difference between a fork and a branch, and when do you use which?
Answer: A branch is a line of work inside the same repository and needs write access. A fork is a separate copy under another account. Teams normally use branches. Forks are for contributions from people without write access.

Question: How would you describe GitHub flow?
Answer: There is one main branch that can always be released. For each task I create a short branch, push it, open a pull request, get a review and passing checks, merge and delete the branch. Then the change is deployed.

Question: What do you look at when you examine the repository of a possible new employer or project?
Answer: The README, the age and size of open pull requests, how people talk in reviews, whether tests run and pass, how often there are releases, and whether issues are answered. This shows the daily work better than any description.

## Scenarios with full answers
These longer questions test judgment. A good order is: secure what is in danger, understand the facts, solve the case, and prevent the next one. Speak about people with respect, because the interviewer imagines how you would speak about them.

### Scenario 1: force push on main

*"A colleague ran `git push --force` on `main`. Twelve commits are gone."*

First, say in the team chat that nobody should pull or push now. Then look for the old state. It is nearly always there: in the local copy of anyone who pulled recently, in the activity view of the repository, which records force pushes, or in the merged pull requests, which show the commit ids. Then:

```bash
git fetch origin
git push origin 4c1f0aa:refs/heads/main --force-with-lease
```

`4c1f0aa` stands for the last good commit. Compare before and after, and tell everyone how to update. Look at the colleague's own commits, and bring them in properly.

Then the real question: why was it possible? A ruleset that blocks force pushes takes five minutes. The person is not the cause. A missing rule is.

### Scenario 2: the pull request that never ends

*"A pull request is four weeks old, has 90 comments and 3,000 lines. Two people are annoyed."*

Stop the written discussion, and bring the author and the main reviewer together for 30 minutes. Separate the comments into three groups: errors, structure, taste. Errors must be solved. Taste is dropped. For the structure, decide with the person who will maintain it.

Then divide the work. Usually there are parts that nobody disputes: renames, tests, a helper function. They become two or three small pull requests and are merged this week. The rest becomes small enough to finish. Write the result of the talk into the pull request, so that others understand it.

To prevent it: discuss larger changes with a short text before the code, use drafts early, and agree on a size above which you divide.

### Scenario 3: green, green, red

*"Two pull requests passed, and after both merges `main` is broken. This happens weekly."*

Both were tested against an older `main`. A typical case: one renames a function, and the other calls it under the old name. There is no conflict in the text, because different files are concerned. The way out has steps. Demand up-to-date branches first. If that leads to a race, turn on a merge queue. And make the tests faster, because with checks of 40 minutes both ways are painful. Until then: whoever finds `main` red reverts the last change at once, without a discussion about guilt.

### Scenario 4: a new open source dependency

*"May we use this library from GitHub?"*

Check four things. **License**: does it allow the use in your product? **Life**: releases and answers in the last months, and more than one maintainer? **Security**: a `SECURITY.md`, known holes, a reasonable number of its own dependencies? **Need**: how many lines would it be if you wrote it yourselves?

The number of stars says something about attention and nothing about quality. A small table in the pull request is enough:

```python
checks = {
    "license allows use": True,
    "release in the last 6 months": True,
    "more than one maintainer": False,
    "no open critical alerts": True,
}
open_points = [name for name, fine in checks.items() if not fine]
print(f"{len(checks) - len(open_points)} of {len(checks)} points are fine")
print("talk about:", ", ".join(open_points))
```

Output:
```text
3 of 4 points are fine
talk about: more than one maintainer
```

One open point is not a no. It is the subject of a conscious decision: with one maintainer you should be able to repair the library yourselves in an emergency.

### Scenario 5: 200 repositories, no order

*"You are responsible for our GitHub organization now. What do you do in the first month?"*

Week one: who has which rights? Owners, outside collaborators, base permission, two-factor authentication. This is where the largest risks are. Week two: which repositories live? List them by last push, ask the owners, and archive what nobody misses. Week three: a common minimum. A ruleset at the level of the organization, push protection, Dependabot alerts, and a default for new repositories through a template. Announce it before you turn it on, and begin with a few repositories. Week four: tokens and integrations. Which apps have access, and which scripts use personal tokens?

Do not begin with rules for the form of commit messages. They annoy everyone and prevent no damage. At the end, report in numbers: owners from 14 to 3, 85 repositories archived, all members with a second factor.

### Exercise

*"A customer says that your public repository contains their data."* Write the steps for the first hour.

### Solution

1. Thank them and ask for the exact place. Confirm that you are working on it.
2. Look at it. If it is right, set the repository to private at once, or remove the file. Minutes count, and beauty does not.
3. Inform the persons responsible for data protection and security. Laws can demand a report within a fixed time, and this decision is not yours alone.
4. Find out: since when, in which commits, which forks exist, which data exactly?
5. Clean the history, ask GitHub's support to remove caches, and contact the owners of forks.
6. Replace every password that was in the data.
7. Keep notes with times from the beginning.

Afterwards comes the question how customer data could reach a test file at all. Artificial test data, push protection with your own patterns and a review for sample files are typical answers.

### Key points

- Secure first, then look for the cause, and look for it in rules and not in people.
- After a force push, the old state is nearly always still in another copy.
- Solve endless reviews with a conversation and by dividing the change.
- Everything that was public counts as known.

### Questions

Question: Someone force pushed to main and commits are missing. What do you do?
Answer: I ask everyone to stop pushing, find the last good commit in a local copy, in the activity of the repository or in the merged pull requests, and push it back. Then I add the lost work of the colleague and turn on a rule that blocks force pushes.

Question: How do you decide whether to add an open source library?
Answer: I check the license, the activity and number of maintainers, known security problems, its own dependencies, and whether we really need it. I write the result into the pull request. The number of stars is not a reason.

Question: A team merges without reading, because "reviews take too long". How do you change that?
Answer: I look for the cause, usually large pull requests and no fixed time. I agree with the team on small changes, a first answer within half a day and a reminder, leave style to tools, and show errors that a review would have found. A rule for approvals alone would only produce clicks.

Question: Which three settings would you turn on first in a new organization?
Answer: Required two-factor authentication for all members, a low base permission with rights through teams, and a ruleset that protects main branches against force pushes and direct changes. Push protection for secrets comes right after that.
