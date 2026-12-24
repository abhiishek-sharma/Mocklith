---
title: Working with others
level: intermediate
---

## Clone, fetch and pull
So far, everything happened on one computer. To work together, several copies of a repository exchange commits. Another copy that you talk to is a **remote**. Usually it lies on a server, but any path that Git can reach will do.

### Cloning

`git clone URL` copies a repository with its whole history. It also does three things that are easy to miss: it saves the address under the name `origin`, it creates a **remote-tracking branch** for each branch of the server, and it checks out the main branch.

The address has one of two common forms: `https://example.com/team/shop.git`, where you sign in with a token, or `git@example.com:team/shop.git` over SSH with a key. `git remote -v` shows it, and `git remote set-url origin NEW` changes it.

### Remote-tracking branches

`origin/main` is a name in **your** repository. It says: this is where `main` stood on `origin` when I last asked. It moves only when you talk to the server. You cannot commit on it.

So there are three things to keep apart:

- `main` on the server
- `origin/main`, your last knowledge of it
- `main`, your own branch

### fetch and pull

`git fetch` gets the new commits and moves `origin/main`. It does **not** touch your branches or your files, so it is always safe. Then you can look before you join:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q --bare -b main server.git
git clone -q server.git mina 2> /dev/null
git -C mina config user.name Mina && git -C mina config user.email mina@example.com
git -C mina commit -q --allow-empty -m "Start"
git -C mina push -q origin main
git clone -q server.git omar

git -C mina commit -q --allow-empty -m "Add search"
git -C mina push -q origin main

cd omar
git log --format='%s' origin/main
echo "--- after the fetch"
git fetch -q
git log --format='%s' main..origin/main
git status --short --branch
git merge -q --ff-only origin/main
git log --format='%s' main
```

Output:
```text
Start
--- after the fetch
Add search
## main...origin/main [behind 1]
Add search
Start
```

The example plays two people with two clones and a **bare** repository as the server. Bare means that it has only the history and no working files. `git -C mina` runs a command in the folder `mina`. `main..origin/main` lists what the server has and you do not.

`git pull` is a fetch followed by a join in one step. What "join" means depends on a setting:

| Command | Joins by |
|---|---|
| `git pull --ff-only` | moving forward, and it stops if both sides have new commits |
| `git pull --no-rebase` | a merge, with a merge commit when needed |
| `git pull --rebase` | putting your own commits on top of the new ones |

If you and the server both have new commits and you have never chosen, Git stops and asks you to decide. `git config --global pull.ff only` is a careful choice: it never surprises you, and you then decide between merge and rebase yourself. Many teams use `pull.rebase true`, which avoids commits named "Merge branch main of ...".

### Tracking

A local branch can know its partner on the server, the **upstream**. `git clone` sets it for `main`, and `git push -u` sets it for new branches. Then `git status` can say "ahead 2, behind 1", and `git pull` and `git push` need no names. `git branch -vv` shows all partners.

To work on a branch that a colleague pushed, run `git fetch` and then `git switch search`. If there is no local branch of that name but exactly one on a remote, Git creates it with the right upstream.

### Cleaning up

Branches that were deleted on the server stay as `origin/old-name` in your copy. `git fetch --prune` removes them, and `git config --global fetch.prune true` does it every time. Your own local branches are never deleted by this.

### More than one remote

In open source projects, you often have two: `origin`, your own copy on the server (a **fork**), and `upstream`, the original.

```bash
git remote add upstream https://example.com/project/shop.git
git fetch upstream
git switch main
git merge --ff-only upstream/main
git push origin main
```

This brings your fork up to date.

### Exercise

`git status` says: "Your branch and 'origin/main' have diverged, and have 1 and 3 different commits each". What does that mean, and what are your two options?

### Solution

You have one commit that the server lacks, and the server has three that you lack. `git log --oneline --graph main origin/main` shows them. You can merge with `git merge origin/main`, which creates a merge commit, or run `git rebase origin/main`, which places your commit on top of the three. For one own commit that nobody else has, the rebase gives the cleaner history.

### Key points

- `origin/main` is your last knowledge of the server, and only a fetch, pull or push moves it.
- `git fetch` never touches your work, and `git pull` is a fetch plus a merge or rebase.
- `main..origin/main` shows what you do not have yet.
- `git fetch --prune` removes names of branches that no longer exist on the server.

### Questions

Question: What is the difference between git fetch and git pull?
Answer: Fetch downloads new commits and updates the remote-tracking branches such as origin/main, without changing my branches or files. Pull does the same and then joins the changes into the current branch by merge or rebase.

Question: What is origin/main?
Answer: A remote-tracking branch in my own repository. It records where main stood on the remote named origin at the last contact. It can be out of date until I fetch.

Question: What is a bare repository?
Answer: A repository without a working tree, only the data that normally lies in `.git`. Servers use it, because nobody edits files there and a push would otherwise change files under someone's hands.

## Pushing and sharing branches
A commit exists only on your computer until you **push** it. Pushing sends your commits to the server and moves a branch there. The server accepts this only if nothing gets lost.

### The first push

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q --bare -b main server.git
git clone -q server.git shop 2> /dev/null && cd shop
git config user.name "Sam" && git config user.email sam@example.com
git commit -q --allow-empty -m "Start" && git push -q origin main

git switch -q -c search
git commit -q --allow-empty -m "Add search"
git push -q -u origin search
git branch -vv | sed -E 's/ [0-9a-f]{7,} / /'
git commit -q --allow-empty -m "Sort the results"
git status --short --branch
```

Output:
```text
  main   [origin/main] Start
* search [origin/search] Add search
## search...origin/search [ahead 1]
```

`-u`, short for `--set-upstream`, remembers the partner. After that, `git push` is enough. `git config --global push.autoSetupRemote true` makes Git do this for each new branch by itself. `main` got its partner from the clone.

`git push` alone sends only the current branch. It does not send tags and not your other branches.

### When the push is rejected

```text
 ! [rejected]        main -> main (fetch first)
error: failed to push some refs to '../server.git'
hint: Updates were rejected because the remote contains work that you do not
hint: have locally.
```

Someone else has pushed in the meantime. If the server simply took your branch, their commits would no longer be reachable. So the server accepts only a push that moves the branch **forward**. The right reaction:

1. `git fetch`
2. Look: `git log --oneline main..origin/main`
3. Join: `git rebase origin/main` or `git merge origin/main`
4. Test, then `git push`

The wrong reaction is `--force`.

### Force push

After you rewrote commits, for example with a rebase, your branch no longer contains the old ones, and a normal push is rejected. If the branch belongs to you alone, you may replace it:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q --bare -b main server.git
for who in sam mina; do
  git clone -q server.git $who 2> /dev/null
  git -C $who config user.name $who
  git -C $who config user.email $who@example.com
done
git -C sam commit -q --allow-empty -m "Start"
git -C sam push -q origin main
git -C mina pull -q origin main
git -C mina commit -q --allow-empty -m "Work of Mina"
git -C mina push -q origin main

cd sam
git commit -q --amend --allow-empty -m "Start again"
git push -q --force-with-lease origin main 2> /dev/null || echo "refused"
git -C ../server.git log --format='%s' main
```

Output:
```text
refused
Work of Mina
Start
```

`--force-with-lease` replaces the branch only if the server still stands where **you** last saw it. Mina's commit was unknown to Sam, so Git refused. With plain `--force`, her work would have vanished from the server.

One gap remains: if you fetch first, `origin/main` is up to date, and the lease no longer protects you from work that you never looked at. Adding `--force-if-includes` closes this gap. Never force a shared branch such as `main`. Servers can forbid it, and they should.

### Deleting and renaming on the server

`git push origin --delete search` deletes the branch on the server. To rename one, push it under the new name, delete the old, and tell the others.

The full form of a push is `git push origin local:remote`. So `git push origin HEAD:test` pushes the current state to a branch with another name.

### Signing in

With HTTPS, a personal token is used in place of a password, and a **credential helper** stores it in the safe place of your system. `git config --global credential.helper` shows which one is set. With SSH, your key signs you in. Never write a token into the URL of the remote. It would lie in plain text in `.git/config`.

If the server says "Permission denied (publickey)", `ssh -T git@example.com` tests only the connection and shows whether your key is accepted.

### What you have pushed is public

Once others have a commit, you cannot take it back from their copies. So look before you push: `git log --oneline @{u}..` lists the commits that will be sent (`@{u}` is the upstream), and `git diff @{u}` shows the content.

### Exercise

You ran `git commit --amend` on a commit that is already on the server in your own branch `fix/typo`. `git push` is rejected. What happened, and what do you do?

### Solution

Amending did not change the old commit. It created a new one with another id. The server has the old one, your branch does not contain it, and so the push would not move forward. Since nobody else uses the branch, `git push --force-with-lease` is right. A `git pull` would be wrong here: it would join the old and the new version, and both would be in the history.

### Key points

- `git push -u` sends the branch and remembers its partner.
- A rejected push means that the server has commits you lack, so fetch and join first.
- After a rewrite, use `--force-with-lease`, and only on your own branches.
- Look at `git log @{u}..` before you push.

### Questions

Question: Your push is rejected as "non-fast-forward". What does it mean, and what do you do?
Answer: The branch on the server contains commits that mine does not. I fetch, look at them, merge or rebase, run the tests and push again. I do not force, because that would remove the work of others from the branch.

Question: What is the difference between `--force` and `--force-with-lease`?
Answer: `--force` replaces the branch on the server, whatever is there. `--force-with-lease` does so only if the server's branch is still at the commit that my remote-tracking branch shows, so unseen new work is not overwritten.

Question: You deleted a branch locally. Is it gone on the server?
Answer: No. Local and remote branches are separate. `git push origin --delete name` removes it on the server, and the others remove their remote-tracking name with `git fetch --prune`.

## Pull requests and code review
On most teams, nobody pushes to `main` directly. You push a branch and ask for it to be merged. This request is called a **pull request**, or a merge request on some platforms. It is not a feature of Git but of the hosting service, and it is the place for review, tests and discussion.

### The usual way

1. Update: `git switch main`, `git pull --ff-only`.
2. Create a branch: `git switch -c fix/empty-cart`.
3. Work in small commits, and test.
4. Look at your own work: `git diff main...`.
5. Push: `git push -u origin fix/empty-cart`.
6. Open the pull request, with a description and a reviewer.
7. Answer the comments with new commits.
8. After approval and green tests, merge and delete the branch.

### A description that helps

A reviewer needs to know **why** before they read the **what**:

```text
Problem: Orders with an empty cart reach the payment step and fail
there with an unclear error.

Change: The cart is checked when the order is created. The message
tells the customer what is missing.

How to test: Add an item, remove it, press "Order".

Not included: The same check in the mobile app, see issue 412.
```

Keep it small. A review of 200 changed lines finds mistakes. A review of 2,000 lines gets the comment "looks good". If the work is large, split it into steps that make sense alone: first the renaming, then the new function, then its use.

### Three ways to merge

The platform usually offers three buttons.

| Way | Result on `main` | Good for | Price |
|---|---|---|---|
| Merge commit | all commits plus one merge commit | seeing the branch as a unit | more commits in the log |
| Squash | one new commit with everything | branches with messy commits | single steps are lost |
| Rebase | the commits, copied one after another | carefully made commits | no mark where the branch was |

With squash and rebase, the commits on `main` have **new ids**. Git then does not see your local branch as merged, and `git branch -d` refuses. Check that the work is in `main`, and use `-D`. For the same reason, do not go on working on a branch that was squashed. Start a new one from the current `main`.

### Bringing a branch up to date

While your request is open, `main` moves on. Two ways to catch up:

- `git merge origin/main` into your branch: simple, safe for shared branches, but it adds merge commits.
- `git rebase origin/main`: your commits are placed on top, the request shows only your work, and then `--force-with-lease` is needed. Reviewers may lose the marks of what they have already read.

Agree on one way. During a review, many teams add commits and tidy up only at the end.

### Reviewing with Git

Reading the diff in the browser is often enough. For larger changes, get the branch and run it:

```bash
git fetch origin
git switch fix/empty-cart
git log --oneline main..HEAD
git diff main...HEAD --stat
git log -p --reverse main..HEAD
```

The last command goes through the commits in the order in which they were made. If the author worked cleanly, this is the best way to understand a change.

As a reviewer, separate three kinds of comments: "must change", "I would do it like this", and "question". Explain the reason, and comment on the code and not on the person. As an author, answer every comment, even if only with "done". If a comment shows that the code is hard to understand, improve the code and not only the answer.

### Protecting the main branch

The server can enforce rules: no direct push, no force push, at least one approval, all tests green, and an up-to-date branch before the merge. A file named `CODEOWNERS` on several platforms says who must look at which directory.

One subtle problem is left. Two requests can each be green and together break `main`, because neither was tested with the other. A **merge queue** solves this: it tests the requests in the combination in which they will be merged.

### In open source projects

You usually have no right to push to the original. You create a **fork**, a copy under your account, push the branch there, and open the request from the fork. Read `CONTRIBUTING.md` first. For a larger change, open an issue and ask before you write the code. Keep the request to one topic, and do not reformat files on the way.

### Exercise

Your pull request has five commits: "Add export", "wip", "fix test", "Add export docs", "typo". The team uses merge commits. What do you do before you ask for a review?

### Solution

Tidy the branch so that the commits tell the story: "Add export" with its test, and "Add export docs". An interactive rebase joins the small repairs into the commits to which they belong, and a later lesson shows it. Then push with `--force-with-lease`. If the team used squash, this would not be needed, because only the final message matters there.

### Key points

- A pull request is a feature of the platform: a branch, a discussion, tests, and then a merge.
- Small requests with a clear reason get real reviews.
- Merge commit, squash and rebase differ in what remains visible on `main`.
- After squash or rebase, the commits have new ids, so begin new work from the current `main`.

### Questions

Question: Compare squash merge and merge commit.
Answer: Squash puts the whole branch into one new commit on main, which gives a short history and makes a revert simple, but the single steps are lost, and Git does not know that the branch was merged. A merge commit keeps all commits and shows the branch as a unit, at the price of a busier log.

Question: Two pull requests were both green, but main fails after both were merged. Why, and how do you prevent it?
Answer: Each was tested against an older main without the other. Together they do not fit, for example because of a renamed function. Requiring an up-to-date branch before merging helps, and a merge queue tests the real combination automatically.

Question: What do you look at first in a review?
Answer: Whether the change solves the right problem in the right place, then correctness and odd cases, tests, security and readability. Style should be left to a formatter. If the request is too large to review well, I ask to split it.

## Tags, versions and releases
Branches move. For a release you need a name that stays: "this exact state is version 1.4.0". That is a **tag**.

### Two kinds

A **lightweight tag** is only a name for a commit. An **annotated tag** is an object of its own with the name of the person, a date and a message, and it can be signed. Use annotated tags for releases, and lightweight ones for private marks.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
git commit -q --allow-empty -m "Add cart"
git tag -a v1.0.0 -m "First release"
git commit -q --allow-empty -m "Add search"
git tag try-1
git commit -q --allow-empty -m "Fix the total"

git cat-file -t v1.0.0
git cat-file -t try-1
git describe | sed 's/-g.*//'
git log --format='%s' v1.0.0..HEAD
```

Output:
```text
tag
commit
v1.0.0-2
Fix the total
Add search
```

- `git tag` lists the tags, and `git tag -l 'v1.*'` only some of them. `git tag -n` adds the message.
- `git describe` gives the current state a readable name: the last annotated tag, the number of commits since then, and `g` with the short id, as in `v1.0.0-2-g2474a6c`. The example cuts the last part off. It is a good version text for a program that was built between two releases.
- `v1.0.0..HEAD` lists everything since the release, which is the raw material for release notes.

You can tag an older commit too: `git tag -a v0.9.0 a1b2c3d -m "..."`.

### Tags must be pushed

`git push` does not send tags. Send one with `git push origin v1.0.0`. `git push --follow-tags` sends the commits together with the annotated tags that belong to them. Avoid `git push --tags`, which sends all, also your private ones.

Once a tag is public, never move it. Others have built from it, and `git fetch` does not replace an existing tag by itself, so different people would have different versions of "1.0.0". If a release is broken, make a new one: 1.0.1. Before anyone has it, delete it with `git tag -d v1.0.0` and `git push origin --delete v1.0.0`.

### Semantic versions

Many projects follow **semantic versioning**. A version has three numbers, `MAJOR.MINOR.PATCH`:

| Part | Goes up when |
|---|---|
| MAJOR | something changed so that users must adapt their code |
| MINOR | something new came, and old uses still work |
| PATCH | only mistakes were fixed |

When one number goes up, the ones after it return to 0: after 1.4.7 comes 1.5.0 or 2.0.0. Versions with `0.` in front promise nothing yet. `2.0.0-beta.1` marks a version before the release.

`git tag --sort=-v:refname` sorts versions correctly, the newest first, so that 1.10.0 stands above 1.9.0.

### A release step by step

1. `main` is green and up to date.
2. Decide the number by looking at the changes: `git log --oneline v1.4.0..`.
3. Update the version in the files of the project and the list of changes, and commit that.
4. Tag this commit: `git tag -a v1.5.0 -m "Version 1.5.0"`.
5. Push the commit and the tag. In many projects, the tag starts the build and the publication in the CI.

The build should come from the tag and not from someone's folder. Then everyone can repeat it.

### Repairing an old release

Version 1.4.0 has a serious bug, but `main` already contains half of version 2. Start a branch at the tag:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "total = 1" > app.txt && git add . && git commit -q -m "Cart"
git tag -a v1.4.0 -m "Version 1.4.0"
echo "new design" > ui.txt && git add . && git commit -q -m "Start version 2"

git switch -q -c release/1.4 v1.4.0
echo "total = 2" > app.txt && git commit -q -am "Fix the total"
git tag -a v1.4.1 -m "Version 1.4.1"
git switch -q main
git cherry-pick release/1.4 > /dev/null
cat app.txt
git tag --sort=-v:refname
```

Output:
```text
total = 2
v1.4.1
v1.4.0
```

`git cherry-pick` copies the fix to `main`. Without that step, the bug would come back with version 2. Many teams go the other way: fix on `main` first, then copy to the release branch. Then nothing can be forgotten in the newest version.

### Exercise

Since v2.3.1, there were these changes: a new optional parameter, a corrected calculation, and a removed function that was marked as old for a year. Which number does the next version get?

### Solution

3.0.0. The removed function decides, because users who still call it must change their code. It does not matter that it was announced. If the removal is not urgent, you could leave it out, publish 2.4.0 with the new parameter and the correction, and remove the function later.

### Key points

- An annotated tag is an object with author, date and message, and it is the right kind for releases.
- Tags must be pushed separately, and a published tag never moves.
- MAJOR breaks users, MINOR adds, PATCH repairs.
- Repair an old release on a branch from its tag, and bring the fix to `main` as well.

### Questions

Question: What is the difference between a branch and a tag?
Answer: Both name a commit. A branch moves forward with every new commit on it. A tag stays where it is and marks one state, such as a release.

Question: What is the difference between a lightweight and an annotated tag?
Answer: A lightweight tag is only a reference to a commit. An annotated tag is a separate object with tagger, date and message and can be signed. `git describe` uses annotated tags by default, so releases should have them.

Question: You tagged the wrong commit as v2.0.0 and pushed it an hour ago. What do you do?
Answer: If others may already have it, I leave it and publish 2.0.1 from the right commit, with a note. Moving a public tag gives different people different content under one name. Only if I am sure that nobody used it, I delete it locally and on the server and create it again.
