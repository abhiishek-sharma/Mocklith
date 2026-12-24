---
title: Teams, safety and a full example
level: advanced
---

## Choosing a workflow for a team
Git does not tell you how to work. It only gives you branches. How a team uses them, a **workflow**, decides how long it takes until a change reaches users, and how often a merge hurts.

### Trunk-based development

There is one main branch, the trunk. Everyone brings small changes into it at least once a day, over branches that live for hours. The main branch is always fit for release.

Unfinished work is also merged, but it is switched off by a **feature flag**, a setting that turns a function on. This needs good automatic tests, quick reviews, and the habit of cutting work into small steps. In return, merges are easy, and faults show up early.

### GitHub flow

This is the most common form for web applications: one main branch, a branch for each task, a pull request with a review and tests, merge, deliver. It differs from the first mainly in that branches live for days. It is simple and enough for most teams.

### Git flow

This older model has two permanent branches, `main` for released versions and `develop` for collected work, and three kinds of helping branches: `feature/`, `release/` and `hotfix/`.

It fits software with planned versions, several of which are supported at the same time, for example a product that customers install. For a web application that is delivered several times a day, it is only a burden: every change passes several branches, and `develop` and `main` drift apart.

### Release branches

A middle way: work goes to `main`, and for each version there is a branch such as `release/2.4`. Fixes are made on `main` first and then copied to the release branches with `git cherry-pick -x`. Nothing is developed on the release branch itself.

### Comparison

| Workflow | Long-lived branches | Fits |
|---|---|---|
| Trunk-based | one | frequent delivery, strong tests |
| GitHub flow | one | most teams, web applications |
| Release branches | one, plus one for each supported version | several versions in use |
| Git flow | two and more | fixed release dates |

Ask three questions: How often do we deliver? How many versions must we support? How good are our tests? The answers choose the workflow, not taste.

> Do not use a branch for each environment, such as `staging` and `production`, into which you merge. They drift apart, and nobody knows what is where. Build one artifact from one commit, and move this same artifact from environment to environment.

### Rules that help with any workflow

1. `main` is protected: changes only by pull request, tests must be green, no force push.
2. Branches are short, and the server deletes them after the merge.
3. One way to merge for all: squash, merge commit or rebase, written down.
4. Commit messages follow a form that everyone knows, with the number of the task.
5. A broken `main` is repaired first, before anything else. The quickest repair is often `git revert`.
6. Releases are tags, built by the CI.

### Linear or not?

Some teams demand a straight history, with squash or rebase only. It is easy to read, and `git bisect` works well. Others keep merge commits, because they show what belonged together, and a whole feature can be reverted with one command. `git log --first-parent` gives them a short view as well. Both work. What does not work is a mixture without a rule.

### Feature flags in short

A flag is an `if` around new code. It separates two things that people often mix up: **bringing code to the server** and **showing a function to users**. You can switch it on for some users first, and switch it off in seconds when something is wrong, without a new release. The price is that old flags must be removed. Give each one an owner and an end date.

### Exercise

A team of six builds a web shop. They use Git flow, deliver once a month, and need a week before each release to repair merges. What do you propose, and in which order?

### Solution

The pain comes from large, late merges. First, shorten the branches: at most two days, with work cut into steps and flags for what is unfinished. Second, make the tests on pull requests reliable, because without them frequent delivery is dangerous. Third, drop `develop`: work goes to `main`, and a release is a tag on it. Then raise the frequency step by step, from monthly to weekly to daily. Do not change everything in one week, and measure how long a change needs until it reaches users.

### Key points

- Trunk-based work and GitHub flow use one long-lived branch and short task branches.
- Git flow is for planned versions, and it slows down teams that deliver often.
- Feature flags allow unfinished code on `main` without showing it to users.
- Move one built artifact through the environments, and do not merge between environment branches.

### Questions

Question: What is trunk-based development, and what does it need?
Answer: All developers bring small changes into one main branch at least daily, and that branch can always be released. It needs fast and reliable automatic tests, quick reviews and feature flags for unfinished work.

Question: When is Git flow a good choice?
Answer: When software is released in planned versions and several versions are supported in parallel, such as installed products. For continuous delivery of one version, it adds branches and merges without a benefit.

Question: Why is a branch for each environment a problem?
Answer: Merging between them creates different commits, so what was tested is not exactly what goes live, and fixes get lost on one side. It is better to build once from one commit and deploy the same artifact to each environment, with settings kept outside.

## Signing commits and keeping secrets out
Git believes what you tell it. Anyone can write any name and address into a commit. And anything that was ever committed stays readable. These two facts lead to two safety topics.

### Who really made this commit?

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
git commit -q --allow-empty -m "Looks harmless" \
  --author="The Boss <boss@example.com>"
git log --format='author %an, committer %cn, signature %G?'
```

Output:
```text
author The Boss, committer Sam, signature N
```

`N` means: no signature. The name proves nothing. A **signature** made with a private key does. Git can sign with SSH keys, which most developers have already, or with GPG:

```bash
git config --global gpg.format ssh
git config --global user.signingkey ~/.ssh/id_ed25519.pub
git config --global commit.gpgsign true
git config --global tag.gpgSign true
git commit -S -m "Signed change"
git log --show-signature -n 1
git verify-tag v1.5.0
```

For SSH signatures, Git needs a list of trusted keys to check them: a file with lines of address and public key, named in `gpg.ssh.allowedSignersFile`. Hosting platforms know the keys that you upload for signing, and mark such commits as verified.

A signature says: the owner of this key made this commit, and nothing was changed since. It does not say that the code is good. Signing **release tags** gives the most value for the least effort, because users can check what they install. When a commit is rewritten by a rebase, it gets a new id and must be signed again.

A second mark is sometimes confused with it: `git commit -s` adds the line `Signed-off-by:`. That is plain text. With it, a contributor declares that they may give this code away. Some projects require it.

### Secrets in the history

Passwords, tokens and private keys do not belong in a repository, not even in a private one. It is cloned to many computers, and it may become public one day. Bots look for keys in public repositories all the time, so a leaked key can be misused within minutes.

How to keep them out:

- Read secrets from the environment or from a secret manager. Commit only an example, such as `.env.example`, with names and without values.
- Put `.env` and key files into `.gitignore` from the first day.
- Run a scanner such as `gitleaks` as a pre-commit hook **and** in the CI. Many hosting platforms can also refuse a push that contains a known kind of key.

### When it has happened

1. **Change the secret now.** Make it invalid and create a new one. Everything else is less important, because you must assume that someone has it.
2. Check the logs of the service for misuse.
3. Decide whether to clean the history. If the secret is invalid, that is often not necessary.
4. If you clean, do it completely:

```bash
git clone --mirror https://example.com/team/shop.git
cd shop.git
printf 'example-old-token==>REMOVED\n' > ../replace.txt
git filter-repo --replace-text ../replace.txt
git push --force --mirror https://example.com/team/shop.git
```

`git filter-repo` writes all commits again and replaces the text. It may remove the remote from the settings on purpose, so the last line names the address. Afterwards, all ids after that place are new. Everyone must clone again. If somebody pushes from an old clone, the secret is back. Copies also remain in forks, in open pull requests, in caches of the platform and on the computers of the team. That is why step 1 can never be skipped.

A new commit that deletes the line does **not** help. `git log -S` finds it in seconds.

### Other people's repositories

A clone alone runs no code, since hooks are not copied. But the **project** can do so: build files, tests, settings of the editor. Look at an unknown project before you build it.

Git refuses to work in a folder that belongs to another user: "detected dubious ownership". The reason is that the settings in `.git/config` can start programs. If the folder is really yours, for example in a container, allow this path with `git config --global --add safe.directory /srv/app`. Do not use `*` on a shared machine.

### Access

- Give each person and each machine its own key or token, with the smallest rights and an end date.
- For the CI, use a **deploy key** or a token that can only read this repository, or better a short-lived identity from the platform.
- Turn on two-factor login for the accounts, since write access to the code is access to production.
- Be careful with CI jobs for pull requests from strangers. They must not see secrets, because the request can change the job itself.

### Exercise

A developer reports: "I pushed an API key to our private repository ten minutes ago. I have already deleted the file, committed and pushed. All good?" What do you answer?

### Solution

Thank them for reporting it, and then: no, not yet. The key is still in the commit before, and everyone with access, every clone made since then and every integration of the platform can read it. First make the key invalid at the provider and create a new one that goes into the secret manager. Then look at the usage log of the old key. Rewriting the history is optional once the key is dead. Finally, add a scanner to the hooks and the CI, so that the next one is caught before the push.

### Key points

- Names in commits are only text, and a signature proves which key made the commit.
- `-S` signs, while `-s` only adds a line of text.
- A committed secret must be made invalid at once, and deleting the file is not enough.
- After a rewrite with `git filter-repo`, everyone must clone again.

### Questions

Question: Can you trust the author shown in `git log`?
Answer: No, everyone can set any name and address. Only a valid signature shows that the owner of a certain key made the commit. On a hosting platform, the account that pushed is recorded separately.

Question: A secret was pushed. What are your steps, in order?
Answer: Invalidate it and issue a new one, check for misuse, then decide whether to remove it from the history with `git filter-repo`, which forces everyone to clone again. After that, prevent repetition with ignore rules, a scanner and a secret manager.

Question: What does a signed tag give the users of a program?
Answer: They can check that the release was made by the holder of the project's key and that the tagged state was not changed, because the tag contains the id of the commit, which covers the whole content and history.

## Recovering from disasters
Sooner or later, something large goes wrong: a branch on the server is overwritten, a clone is damaged, a merge has swallowed changes. This lesson gives a plan for each case. All of them begin the same way.

### The first five minutes

1. **Stop.** Do not try commands at random. No `gc`, no `clone` over the old folder, no `push --force`.
2. **Copy** the whole folder with `.git`: `cp -a project project-copy`. From now on, you can only win.
3. **Look**: `git status`, `git log --oneline --graph --all -n 30`, `git reflog -n 30`.
4. **Name** what you want to save with a branch: `git branch rescue <id>`.
5. Tell the team, if the server is concerned, so that nobody pulls or pushes.

### The server branch was overwritten

Someone ran `git push --force` on `main`, and commits of others are gone there. They still exist in every clone that had them. Find the last good id:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q --bare -b main server.git
for who in sam mina; do
  git clone -q server.git $who 2> /dev/null
  git -C $who config user.name $who
  git -C $who config user.email $who@example.com
done
(cd sam && git commit -q --allow-empty -m "One" && git push -q origin main)
(cd mina && git pull -q origin main && git commit -q --allow-empty -m "Two" &&
  git push -q origin main)
(cd sam && git commit -q --allow-empty -m "Wrong" && git push -qf origin main)

cd mina
git fetch -q 2> /dev/null
echo "server now:"; git log --format='  %s' origin/main
good=$(git rev-parse 'origin/main@{1}')
git push -q --force-with-lease origin "$good:main"
echo "server repaired:"; git log --format='  %s' origin/main
```

Output:
```text
server now:
  Wrong
  One
server repaired:
  Two
  One
```

`origin/main@{1}` is the reflog of the remote-tracking branch: where the server stood before the last fetch. Hosting platforms also show the event with the old id in the activity of the branch, and the commit can usually still be reached there. Afterwards, bring over what was good in the forced push, and protect the branch.

### Changes disappeared in a merge

"My code was in, and now it is gone, but no commit deletes it." Often someone solved a conflict by taking their own side completely. A normal `git log -p` hides this, because it shows no diff for merges.

```bash
git log -m --first-parent -p -S 'calculate_discount' -- src/cart.py
git show --remerge-diff <merge-commit>
```

`-m` shows merges against each parent. `--remerge-diff` repeats the merge automatically and shows how the committed result **differs** from it, so exactly what the person did by hand. To get the code back, check out the file from the parent, `git restore --source=<merge>^2 src/cart.py`, and join it carefully with the current version.

### The repository is damaged

"object file is empty", "bad object", "loose object is corrupt": usually after a power failure or a full disk.

1. Copy the folder.
2. `git fsck --full` lists what is missing or broken.
3. Clone the project freshly from the server, next to it. Everything that was pushed is safe there.
4. Bring over your unpushed work. Try `git push ../fresh-clone my-branch:rescued`. If commits are broken, copy the changed **files** and commit them anew.
5. If only the index is broken ("index file corrupt"), delete `.git/index` and run `git reset`. The files stay as they are.

### A file was deleted some time ago

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "important" > plan.txt && git add . && git commit -q -m "Add plan"
git commit -q --allow-empty -m "Other work"
git rm -q plan.txt && git commit -q -m "Clean up"
git commit -q --allow-empty -m "More work"

gone=$(git log -n 1 --format=%H --diff-filter=D -- plan.txt)
git log -n 1 --format='deleted by: %s' "$gone"
git restore --source="$gone~1" plan.txt
cat plan.txt
```

Output:
```text
deleted by: Clean up
important
```

`--diff-filter=D` shows only commits that delete. The file still existed in the parent, `~1`. If you do not know the path, `git log --all --diff-filter=D --name-only --format= | grep plan` finds it. The `--` before the path is needed, because the file does not exist now.

### You committed to the wrong history

Sometimes two unrelated histories come together, for example when a new repository was created on the server with a README, and yours has its own first commit. `git pull` says "refusing to merge unrelated histories". If both are wanted: `git pull --no-rebase --allow-unrelated-histories`. If the server has only a README, it is simpler to put your work on top: `git rebase origin/main`.

### When the server is gone

Each clone holds the complete history of the branches it knows. Choose the most recent one, create a new server repository, and push: `git push --all new` and `git push --tags new`. What is missing is everything that is not Git: issues, pull requests, comments, settings, CI secrets. These need their own backup.

### Exercise

After a pull with many conflicts, a colleague ran `git checkout --ours .`, `git add .`, `git commit` and pushed. Two features of the last week no longer work on `main`. How do you repair it?

### Solution

The merge commit is in the history, but the content of the other side is missing. `git show --remerge-diff <merge>` proves it. The clean repair is to make the merge again in another place: `git switch -c repair <merge>^1`, then `git merge <merge>^2`, and solve the conflicts properly this time. If the bad merge is still the newest commit on `main`, go back with `git switch main`, take the result with `git restore --source=repair --staged --worktree .`, and commit it as "Restore changes lost in the merge". The history stays intact, and nobody needs a forced push. If newer work has been added to `main`, join the files one by one.

### Key points

- First stop, copy the folder, look, and give the state you want a name.
- Commits lost on the server are still in clones, and `origin/main@{1}` shows the old position.
- `git show --remerge-diff` reveals what a person changed while solving conflicts.
- `--diff-filter=D` finds the commit that deleted a file, and its parent still has it.

### Questions

Question: A colleague force-pushed main and commits are missing. What do you do?
Answer: Ask everyone to stop pulling and pushing. Find the last good commit in a clone, in the reflog of `origin/main`, or in the platform's activity log. Push that id back to main, then add the good part of the forced push. Afterwards, turn on branch protection.

Question: Code vanished, but `git log -p` shows no commit that removed it. Where could it have gone?
Answer: Into a merge commit whose conflicts were solved badly. By default, log shows no diff for merges. `git log -m -p` or `git show --remerge-diff` on the merge shows what was dropped.

Question: Is a clone a backup?
Answer: Of the Git data that was fetched, yes, but not of issues, pull requests and settings of the platform, and it does not update itself. A real backup is a regular `git clone --mirror` in another place, plus an export of the platform's data, with a tested restore.

## A project from an empty folder to a repaired release
This lesson plays through a small project with everything you have learned. Type the commands along in an empty folder. In each step, ask yourself what the state of the branches is before you look.

### Step 1: a clean start

```bash
git init -b main converter && cd converter
printf '%s\n' '__pycache__/' '*.log' '.env' > .gitignore
printf '%s\n' '* text=auto' '*.sh text eol=lf' > .gitattributes
echo "# Converter" > README.md
git add . && git commit -m "Set up the project"
git remote add origin git@example.com:team/converter.git
git push -u origin main
```

The ignore rules and the line endings come first. Both are painful to add later. On the server, protect `main` now, while nobody has other habits.

### Step 2: a feature with two topics

You add a function and notice a mistake in the README on the way. These are two commits:

```bash
git switch -c feature/miles
git add -p README.md
git commit -m "Correct the example in the README"
git add converter.py test_converter.py
git commit -m "Convert miles to kilometers"
```

A repair for the second commit follows, and you mark it as such: `git commit --fixup HEAD`.

### Step 3: tidy, update, publish

```bash
git fetch
git rebase -i --autosquash origin/main
git diff origin/main...HEAD
git push -u origin feature/miles
```

One command does two things here: it puts the branch on the current `main` and joins the repair. Read the diff as a reviewer would. Then open the pull request, answer the comments, and merge it with the button.

### Step 4: the release

```bash
git switch main && git pull --ff-only
git log --oneline v1.0.0..
git tag -a v1.1.0 -m "Version 1.1.0: miles"
git push --follow-tags
git branch -d feature/miles
```

If the team squashes, `-d` refuses, and you need `-D` after a check.

### Step 5: the complete story as a script

The following program runs the rest of the project from the release on: new work on `main`, a report about a fault, the search, the fix on `main`, and the repaired release. It uses fixed names, so the output is the same for you.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main converter && cd converter
git config user.name "Sam" && git config user.email sam@example.com
save() { git add -A && git commit -q -m "$1"; }

echo "factor=1.609" > app.conf; save "Convert miles"
git tag -a v1.0.0 -m "Version 1.0.0"
echo "Miles and more" > help.txt; save "Add a help text"
echo "factor=1.906" > app.conf; save "Tidy the settings"
echo "Units" >> help.txt; save "Extend the help"
git tag -a v1.1.0 -m "Version 1.1.0"
echo "new=yes" > beta.conf; save "Start version 2"

echo "1. find the commit"
git bisect start v1.1.0 v1.0.0 > /dev/null 2>&1
git bisect run grep -q '1.609' app.conf > /dev/null 2>&1
git log -n 1 --format='   %s' refs/bisect/bad
git bisect reset > /dev/null 2>&1

echo "2. fix it on main"
echo "factor=1.609" > app.conf; save "Correct the factor for miles"

echo "3. repair the release"
git switch -q -c release/1.1 v1.1.0
git cherry-pick -x main > /dev/null
git tag -a v1.1.1 -m "Version 1.1.1"
git log --format='   %s' v1.1.0..v1.1.1
echo "   beta in the release: $(git ls-files beta.conf | wc -l | tr -d ' ')"

echo "4. where is the fix?"
git log --all --format='   %s' --grep='Correct the factor' | wc -l | tr -d ' '
git tag --sort=-v:refname | paste -sd' ' -
```

Output:
```text
1. find the commit
   Tidy the settings
2. fix it on main
3. repair the release
   Correct the factor for miles
   beta in the release: 0
4. where is the fix?
2
v1.1.1 v1.1.0 v1.0.0
```

Look at the parts:

- `git bisect run` found the fault in "Tidy the settings". A message such as "Tidy" for a commit that changes a number is why the fault passed the review.
- The fix was made on `main` first, so version 2 has it too.
- The release branch starts at the tag `v1.1.0` and not at `main`. The unfinished `beta.conf` is therefore not in the repaired version, which the 0 shows.
- The fix exists twice, on `main` and on the release branch, with two different ids.

### Step 6: learn from it

A fault in production ends with a question: what would have caught it? Here, a test that compares one known value, and a review that reads the diff and not only the title. Add the test in the same pull request as the fix. In that order: first the test that fails, then the correction.

### Exercise

A colleague repeats step 5 and gets `beta in the release: 1`. What did they do differently?

### Solution

They started the release branch from `main` and not from the tag, for example with `git switch -c release/1.1` without a second argument. Then everything that is on `main` is in it, also the unfinished work. The cherry-pick would report that there is nothing to do, since the fix is already contained. The check is one line: `git log --oneline v1.1.0..release/1.1` must show only the fix.

### Key points

- Set up ignore rules, attributes and branch protection before the first real work.
- One topic per commit, repairs with `--fixup`, and one interactive rebase before the review.
- A repaired release starts at the tag of the old one and gets only the fix.
- After a fault, add the test that would have caught it.

### Questions

Question: Version 1.1.0 has a bug, and main already contains unfinished work. How do you deliver a fix?
Answer: I fix it on main with a test, create a branch from the tag v1.1.0, bring the fix over with `git cherry-pick -x`, test, tag v1.1.1 and release from that tag. So the unfinished work stays out, and the next version has the fix as well.

Question: Why fix on main first and then copy to the release branch?
Answer: If it goes to the release branch first, it is easily forgotten on main, and the bug returns with the next version. In the other order, the newest code always has every fix. Only when main has changed so much that the fix does not fit is it made on the release branch and then done separately on main.

Question: What do you check before you push a release tag?
Answer: That the tag is on the intended commit with green tests, that the version in the files matches, and that `git log <last tag>..` contains only what should go out. A published tag should never be moved.
