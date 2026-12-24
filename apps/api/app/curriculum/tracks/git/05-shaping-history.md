---
title: Shaping and searching the history
level: intermediate
---

## Rebase: replaying commits on a new base
You started a branch a week ago. Since then, `main` has moved on. A merge would join both lines with an extra commit. A **rebase** does something else: it takes your commits off and puts them on top of the current `main`, one by one, as if you had started today.

### What happens

```text
before                          after: git rebase main

A --- B --- C --- F   main      A --- B --- C --- F   main
       \                                           \
        D --- E       search                        D' --- E'   search
```

Git finds the commits that are only on your branch (D and E), sets the branch to F, and applies their changes again. The results D' and E' have the same messages and the same authors, but **new ids**, because their parents are different. The old D and E are left without a name.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo base > base.txt && git add . && git commit -q -m "Base"
git switch -q -c search
echo 1 > one.txt && git add . && git commit -q -m "Search 1"
echo 2 > two.txt && git add . && git commit -q -m "Search 2"
old=$(git rev-parse HEAD)
git switch -q main
echo fix > fix.txt && git add . && git commit -q -m "Fix on main"

git switch -q search
git rebase -q main
git log --format='%s'
[[ $(git rev-parse HEAD) != "$old" ]] && echo "the ids are new"
git switch -q main
git merge search | sed -n 2p
```

Output:
```text
Search 2
Search 1
Fix on main
Base
the ids are new
Fast-forward
```

The history is now a straight line, and the merge into `main` is a fast-forward.

### The golden rule

**Do not rebase commits that others have built on.** Your colleague still has the old D and E. After your forced push, their branch and yours have different commits with the same content. When they pull, both versions come together: every change exists twice, and conflicts appear in places that nobody touched.

On a branch that only you use, a rebase is fine, also when it is already on the server. Push it with `--force-with-lease`.

If it happened to you, and a branch that you share was rebased by someone else, save your own commits with `git branch backup`, and then run `git pull --rebase`. Git recognizes the commits that already arrived in a new form and skips them in most cases.

### Conflicts during a rebase

Git applies the commits one at a time, so a conflict can appear at each of them:

1. Git stops and names the commit: `Could not apply 1a2b3c4... Search 1`.
2. Solve the conflict in the file, and stage it with `git add`.
3. `git rebase --continue` goes on to the next commit.

`git rebase --skip` leaves the current commit out, and `git rebase --abort` puts everything back to the start. Remember that `ours` is the new base here, and `theirs` is your commit.

If the same conflict comes back at every commit, abort the rebase and first join your commits into one, or take a merge, where you solve everything once. `git config --global rerere.enabled true` also helps, because Git then repeats your solution.

### Merge or rebase?

| Question | Merge | Rebase |
|---|---|---|
| History | shows what really happened | straight and easy to read |
| Ids of commits | stay | change |
| Shared branches | safe | dangerous |
| Conflicts | once for all | for each commit |
| Undo | revert the merge commit | reflog |

Both lead to the same files, apart from how conflicts were solved. A common agreement in teams: rebase your **own** branch to bring it up to date, and merge it into `main` with the button of the platform.

One weakness of a rebase is rarely mentioned: the replayed commits are combinations that nobody has ever run. E' may be tested, and D' may not even compile. `git rebase --exec "make test" main` runs a command after each commit and stops at the first failure.

### Moving a branch elsewhere

You started `fix` from `search` by mistake, and it should be based on `main`:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
git commit -q --allow-empty -m "Base"
git switch -q -c search
echo s > s.txt && git add . && git commit -q -m "Half a search"
git switch -q -c fix
echo f > f.txt && git add . && git commit -q -m "Fix the login"

git rebase -q --onto main search fix
git log --format='%s'
```

Output:
```text
Fix the login
Base
```

Read it as: take the commits that are on `fix` but not on `search`, and put them onto `main`.

### Exercise

You and a colleague both push to the branch `feature/import`. It is five commits behind `main`. How do you bring it up to date, and why not with a rebase?

### Solution

Merge: `git fetch`, `git switch feature/import`, `git pull`, `git merge origin/main`, test, push. The branch is shared, so a rebase would replace the commits on which your colleague's local work is based. If the team wants a straight history, agree on a moment: the colleague pushes everything, one person rebases and force pushes, and the other then runs `git fetch` and `git reset --hard origin/feature/import`.

### Key points

- A rebase copies your commits onto a new base, and the copies have new ids.
- Never rebase commits that others use, and push your own rebased branch with `--force-with-lease`.
- Conflicts are solved commit by commit with `--continue`, and `--abort` goes back.
- `git rebase --onto new old branch` moves only a part of a branch.

### Questions

Question: What is the difference between merge and rebase?
Answer: Merge joins two lines and keeps all commits as they are, usually with a merge commit. Rebase creates new copies of my commits on top of another branch, so the history is straight, but the ids change. Merge is safe for shared branches, and rebase is for my own.

Question: Why can rebasing a branch that teammates use cause trouble?
Answer: The old commits are replaced by new ones with other ids. The teammates still have the old ones, so their branch and the server's no longer fit together, and a pull brings every change twice. They must repair their local branches by hand.

Question: You are in the middle of a rebase and everything looks wrong. What do you do?
Answer: `git rebase --abort` restores the branch to the state before the rebase. If I had already finished it, the reflog of the branch or `ORIG_HEAD` leads to the old state.

Question: What does `git rebase --onto main old-base feature` do?
Answer: It takes the commits that are on feature but not on old-base and replays them on main. It is used when a branch was started from the wrong place or when its base branch was squashed.

## Interactive rebase: tidying up before you share
While you work, you commit "wip", "fix", "fix again". That is fine. Before others read it, you turn it into a story with clear steps. The tool for this is the **interactive rebase**.

### The list

`git rebase -i HEAD~4` opens your editor with the last four commits, the **oldest first**:

```text
pick 1a2b3c4 Add the export
pick 5d6e7f8 wip
pick 9a8b7c6 Fix typo in export
pick 0f1e2d3 Add docs for the export
```

You edit this list. Git then works through it from top to bottom.

| Word | Effect |
|---|---|
| `pick` | keep the commit |
| `reword` | keep it, but change the message |
| `squash` | join it with the one above, and edit both messages |
| `fixup` | join it with the one above, and drop its message |
| `edit` | stop here, so that you can change or divide the commit |
| `drop` | leave it out, as does deleting the line |
| `exec cmd` | run a command at this point |
| moving a line | changes the order |

A good list for the example:

```text
pick 1a2b3c4 Add the export
fixup 5d6e7f8 wip
fixup 9a8b7c6 Fix typo in export
pick 0f1e2d3 Add docs for the export
```

The result is two commits. If you delete **all** lines, nothing happens, so that is a way to cancel.

### fixup commits

There is a more comfortable way. When you repair something that belongs to an earlier commit, say so at once:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo base > base.txt && git add . && git commit -q -m "Base"
echo "exprot" > export.txt && git add . && git commit -q -m "Add the export"
echo "docs" > docs.txt && git add . && git commit -q -m "Add docs"

echo "export" > export.txt
git add export.txt
git commit -q --fixup HEAD~1
git log --format='%s' -n 3
echo "--- after autosquash"
GIT_SEQUENCE_EDITOR=true git rebase -q -i --autosquash HEAD~3
git log --format='%s'
git show HEAD~1:export.txt
```

Output:
```text
fixup! Add the export
Add docs
Add the export
--- after autosquash
Add docs
Add the export
Base
export
```

`--fixup` creates a commit whose message begins with `fixup!` and names its target. `--autosquash` then puts it in the right place of the list with the word `fixup`. `git config --global rebase.autoSquash true` makes this the default. `GIT_SEQUENCE_EDITOR=true` only accepts the list without opening an editor, so that the example can run alone. In daily work, leave it out and read the list.

### Dividing a commit

A commit contains two topics. Mark it with `edit`. When Git stops there:

```bash
git reset HEAD~1
git add -p
git commit -m "Rename the helper"
git add -A
git commit -m "Validate the address"
git rebase --continue
```

`reset` takes the commit back but keeps the changes in the files. Then you make two commits from them.

### Changing something in the middle

With `edit` you can also repair a commit: change the file, `git add`, `git commit --amend`, `git rebase --continue`. All later commits are created again, so all of them get new ids.

If a later commit depends on something that you removed or changed, there is a conflict. That is a sign that the order of the steps matters.

### Limits and safety

- Only for commits that nobody else has, as with every rebase.
- Merge commits inside the range are flattened. `--rebase-merges` keeps them.
- `git rebase -i --root` includes the very first commit.
- Before a large clean-up, set a mark: `git branch backup`. Afterwards, `git diff backup` must be **empty**, if you only changed the order and joined commits. That is a simple and strong check.
- `git range-diff main backup HEAD` compares the old and the new series commit by commit. It is useful for reviewers after a force push.

### How far should you go?

The goal is not beauty. A reader should be able to follow the commits one by one, and each should build. Joining "typo" and "wip" into their targets is worth it nearly always. Polishing for an hour is not, above all if the team squashes at the merge anyway.

### Exercise

The last five commits are: "Add login", "Add logout", "Fix login crash", "debug prints", "Test logout". The debug prints should disappear, the fix should go into the first commit, and the test into the second. Write the list.

### Solution

```text
pick   a1 Add login
fixup  a3 Fix login crash
pick   a2 Add logout
fixup  a5 Test logout
drop   a4 debug prints
```

The start is `git rebase -i HEAD~5`. Order matters: `fixup` always joins with the line directly above it. If "Test logout" had also touched the debug prints, dropping `a4` would lead to a conflict that you solve once.

### Key points

- `git rebase -i` opens a list, the oldest commit first, and you change order, join, reword or drop.
- `git commit --fixup` with `--autosquash` puts repairs into the right commit.
- `edit` stops at a commit so that you can amend or divide it.
- Make a backup branch first, and check with `git diff backup` that the end result is the same.

### Questions

Question: What is the difference between squash and fixup in an interactive rebase?
Answer: Both join a commit with the one above it. Squash lets you edit the combined message, and fixup throws the message of the joined commit away.

Question: How do you clean up a branch before a review?
Answer: I mark repairs with `git commit --fixup` while working, then run `git rebase -i --autosquash main`. I join small repairs, write clear messages and remove debug commits. Then I compare with a backup branch, run the tests and push with `--force-with-lease`.

Question: How do you change the message of a commit that is three commits back?
Answer: `git rebase -i HEAD~4`, with `reword` for that commit. It and all later commits get new ids, so I do it only if they are not shared. For the last commit, `git commit --amend` is enough.

## Cherry-pick and patches
Sometimes you want **one** commit from another branch and not the whole branch: a fix that the release needs, or a commit that landed on the wrong branch.

### cherry-pick

`git cherry-pick <commit>` applies the change of a commit to the current branch as a new commit.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "limit=10" > app.conf && git add . && git commit -q -m "Settings"
git branch release
echo "beta=yes" > beta.conf && git add . && git commit -q -m "Start a beta feature"
echo "limit=50" > app.conf && git commit -q -am "Raise the limit"

git switch -q release
git cherry-pick -x main > /dev/null
cat app.conf
ls
git log -n 1 --format='%s%n%b' | sed -E 's/[0-9a-f]{40}/ID/'
```

Output:
```text
limit=50
app.conf
Raise the limit
(cherry picked from commit ID)
```

Only the last commit of `main` arrived, and the beta feature stayed away. `-x` adds the line with the original id to the message. Use it for public branches, because it makes the origin visible.

Remember what is copied: the **change** of the commit, not the state of the files. If the surroundings are different on the other branch, there may be a conflict. `--continue`, `--abort` and `--skip` work as in a rebase.

- `git cherry-pick A B` copies several.
- `git cherry-pick A..B` copies all after A up to B. A itself is not included, and `A^..B` includes it.
- `-n` applies the change without a commit.
- `-m 1` is needed for a merge commit, to say which parent counts as the base.

### The price

The copy has its own id. Git does not know that both are the same change. If the branches are merged later, that often works, because both sides contain the same lines. If one side changed the place again in the meantime, you get a conflict. `git log --cherry-pick --oneline main...release` hides commits whose change is equal on both sides, and `git cherry main release` marks them with a minus.

So use cherry-pick for single fixes and not as a way to synchronize branches. When you copy ten commits every week, the branch model is wrong.

### Patches

A **patch** is a change as a text file. It can be sent by mail or attached to an issue. It is useful when you cannot push to the same server.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "a" > app.txt && git add . && git commit -q -m "Start"
git clone -q . ../copy
echo "b" > app.txt && git commit -q -am "Change a to b"

git format-patch -q -1 -o /tmp/patches-demo
ls /tmp/patches-demo
cd ../copy
git config user.name "Mina" && git config user.email mina@example.com
git am -q /tmp/patches-demo/0001-Change-a-to-b.patch
git log -n 1 --format='%s, author %an, committed by %cn'
rm -r /tmp/patches-demo
```

Output:
```text
0001-Change-a-to-b.patch
Change a to b, author Sam, committed by Mina
```

- `git format-patch` writes one file for each commit, with author, date and message. `git format-patch main` takes all commits of the branch.
- `git am` ("apply mailbox") creates the commits again. The **author** stays, and the **committer** is the one who applied it. This is the reason why Git stores two names.
- `git diff > fix.patch` with `git apply fix.patch` transports only the change, without a commit. `git apply --check` tests first.
- If the place does not fit exactly, `git am -3` tries a three-way merge.

The Linux kernel and some other old projects work this way to this day.

### bundle: a repository in a file

Without a network, `git bundle create shop.bundle --all` writes the whole repository into one file. On the other side, `git clone shop.bundle` works as with a server. This also makes a simple backup.

### Exercise

You made the commit "Fix rounding" on `main`, but it should have been on `feature/invoice`. Nothing was pushed. Move it.

### Solution

```bash
git switch feature/invoice
git cherry-pick main
git switch main
git reset --hard HEAD~1
```

First copy, then remove. In this order, the work always exists somewhere. Before the `reset --hard`, make sure that `git status` is clean. Had the commit been pushed, you would use `git revert` on `main` in place of the reset.

### Key points

- `cherry-pick` copies the change of one commit as a new commit with a new id.
- `-x` notes the origin, and ranges with `A..B` leave out A.
- Many cherry-picks between two branches show a problem with the workflow.
- `format-patch` and `am` carry commits as text files, and the author is kept.

### Questions

Question: When do you use cherry-pick?
Answer: To bring a single commit to another branch, typically a fix to a release branch, or to move a commit that was made on the wrong branch. For bringing a whole branch over, a merge or rebase is right, because cherry-pick creates copies that Git does not connect.

Question: What is the difference between the author and the committer of a commit?
Answer: The author wrote the change, and the committer put it into the repository. They differ after a cherry-pick of someone else's commit, after `git am`, or when a rebase or the hosting platform created the commit again.

Question: Can a cherry-picked commit cause trouble when the branches are merged later?
Answer: Usually not, because both sides have the same content there. If one side changed those lines again, it becomes a conflict. In the history, the change appears twice with different ids.

## Naming commits and ranges
Many commands take a commit or a set of commits. Those who can name them precisely save much searching. This lesson collects the notations.

### Single commits

| Form | Means |
|---|---|
| `a1b2c3d` | the commit whose id begins like this |
| `main`, `v1.2`, `origin/main` | a branch, a tag, a remote-tracking branch |
| `HEAD`, `@` | where you are |
| `HEAD~3` | three steps back, always along the first parent |
| `HEAD^` | the first parent, the same as `HEAD~1` |
| `HEAD^2` | the **second** parent of a merge commit |
| `main@{1}`, `main@{yesterday}` | from the reflog |
| `@{u}` | the upstream of the current branch |
| `:/word` | the newest commit whose message contains the word |
| `main:src/app.py` | a file in that commit |

The tilde and the caret are often mixed up. `~3` means three generations back. `^2` means the second parent, sideways. They can be combined: `HEAD^2~1` is the commit before the last one of the merged branch.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
c() { git commit -q --allow-empty -m "$1"; }
c A; c B
git switch -q -c search; c S1; c S2
git switch -q main; c C
git merge -q --no-ff -m M search

for name in HEAD HEAD~1 HEAD^1 HEAD^2 HEAD~2 HEAD^2~1; do
  echo "$name = $(git log -n 1 --format='%s' "$name")"
done
```

Output:
```text
HEAD = M
HEAD~1 = C
HEAD^1 = C
HEAD^2 = S2
HEAD~2 = B
HEAD^2~1 = S1
```

`git rev-parse HEAD~2` prints the full id for any such name, which is useful in scripts.

### Two dots

A **range** is a set of commits. `A..B` means: all commits that you can reach from B but not from A. It is short for `B --not A`, or `^A B`.

- `main..search`: what is on `search` and not yet on `main`
- `search..main`: what `search` is missing
- `origin/main..`: what I have not pushed. A missing side means `HEAD`.
- `v1.0..v1.1`: everything new in a release

It is not "from A to B" along a line. It is a difference of two sets. That is why it also works when the branches have separated.

### Three dots

`A...B` in `git log` means: commits on either side, but not on both. `--left-right` shows which side:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
c() { git commit -q --allow-empty -m "$1"; }
c A
git switch -q -c search; c S1; c S2
git switch -q main; c M1

echo "main..search:"; git log --format='  %s' main..search
echo "search..main:"; git log --format='  %s' search..main
echo "both sides:"; git log --left-right --format='  %m %s' main...search | sort
echo "counts: $(git rev-list --left-right --count main...search | tr '\t' ' ')"
echo "base: $(git log -n 1 --format=%s "$(git merge-base main search)")"
```

Output:
```text
main..search:
  S2
  S1
search..main:
  M1
both sides:
  < M1
  > S1
  > S2
counts: 1 2
base: A
```

The counts mean: 1 commit only on `main`, 2 only on `search`. That is what "ahead 2, behind 1" is made of.

### In git diff the dots mean something else

`git diff` compares two **states** and not sets:

| Form | Compares |
|---|---|
| `git diff A B`, `git diff A..B` | the state A with the state B |
| `git diff A...B` | the common ancestor of A and B with B |

This is an old inconsistency, and a favorite question. For "what did the branch change", take **three** dots with `diff` and **two** dots with `log`.

### More ways to choose

- `git log main --not v1.0 v1.1` leaves out several.
- `git log --all --oneline -- lost.txt` looks in all branches for a file.
- `git branch --contains a1b2c3d` lists the branches that contain a commit, and `git tag --contains` answers "in which release is this fix?".
- `git log --first-parent main` shows only the main line.
- `git merge-base --is-ancestor A B` sets the exit status, so a script can ask whether A is contained in B.

### Exercise

Write the commands: (a) Which commits will my pull request to `main` contain? (b) Which files does it change? (c) Is the fix `a1b2c3d` part of the tag `v2.4.0`?

### Solution

```bash
git log --oneline origin/main..HEAD
git diff --name-only origin/main...HEAD
git merge-base --is-ancestor a1b2c3d v2.4.0 && echo yes
```

(a) needs two dots and (b) three, for the reason above. For (c), `git tag --contains a1b2c3d` gives the same answer as a list. If the fix was brought to the release with cherry-pick, it has another id there, and both commands say no. Then search by message with `git log v2.4.0 --grep`.

### Key points

- `~n` goes back n generations, and `^2` is the second parent of a merge.
- `A..B` in a log is everything reachable from B and not from A.
- `A...B` in a log is what is on one side only, and in a diff it compares B with the common ancestor.
- `git branch --contains` and `git tag --contains` tell where a commit has arrived.

### Questions

Question: What is the difference between HEAD~2 and HEAD^2?
Answer: `HEAD~2` is the grandparent, two steps back along the first parents. `HEAD^2` is the second parent of a merge commit, so the end of the branch that was merged. For a commit that is not a merge, `HEAD^2` does not exist.

Question: What does `git log main..feature` show, and what does `git diff main..feature` show?
Answer: The log shows the commits that are on feature and not on main. The diff compares the final states of both branches, so it also contains, in reverse, what is new on main. For the changes of the branch alone, use `git diff main...feature`.

Question: How do you find out which release contains a certain fix?
Answer: `git tag --contains <commit>` lists all tags from which the commit can be reached. If the fix was cherry-picked to a release branch, the id differs, so I also search by the message or with `git log -S`.

## Searching for the cause: log -S, blame and bisect
Something worked last month and is broken now. The history knows the commit that did it. There are two ways to find it: by looking at the text, or by trying versions.

### When you know the text

`git grep 'max_retry'` searches the current files, quickly and only in tracked ones. `git grep 'max_retry' v1.0` searches an old version without checking it out.

For the **history** of a text, there are two options:

- `git log -S 'max_retry = 3'` finds commits that changed the **number** of times the text occurs: where it came in or was removed.
- `git log -G 'max_retry'` finds commits whose diff contains a line that matches the pattern, also when the line was only changed.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
echo "retry = 3" > app.py && git add . && git commit -q -m "Add retry"
echo "retry = 3  # tries" > app.py && git commit -q -am "Explain retry"
echo "print('hi')" > app.py && git commit -q -am "Clean up"

echo "with -S:"; git log --format='  %s' -S 'retry'
echo "with -G:"; git log --format='  %s' -G 'retry'
```

Output:
```text
with -S:
  Clean up
  Add retry
with -G:
  Clean up
  Explain retry
  Add retry
```

"Clean up" removed the retry, and the message did not say so. `-p` shows the diffs directly.

`git log -L 10,20:app.py` follows a range of lines through time, and `git log -L :pay:app.py` a function by name. `git blame` shows the last change of each line. If that is a formatting commit, list its id in a file, by habit `.git-blame-ignore-revs`, and set `git config blame.ignoreRevsFile .git-blame-ignore-revs`. `git blame -C` also recognizes lines that were moved from another file.

### When you only know the behavior

`git bisect` searches by halving. You name a commit where it is broken and one where it worked. Git checks out the middle. You test and answer `good` or `bad`, and half of the commits are excluded. For 1,000 commits you need about ten tests.

```bash
git bisect start
git bisect bad
git bisect good v1.4.0
# test, then answer: git bisect good   or   git bisect bad
git bisect reset
```

If a commit cannot be tested, for example because it does not build, answer `git bisect skip`. `reset` brings you back to where you started.

### Let the machine test

With a script that decides, Git does everything alone:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
for n in {1..20}; do
  total=10
  (( n < 13 )) || total=11
  echo "total=$total" > app.conf
  echo "$n" > step.txt
  git add . && git commit -q -m "Step $n"
done

git bisect start HEAD HEAD~19 > /dev/null 2>&1
git bisect run grep -q "total=10" app.conf | grep 'is the first bad' |
  sed -E 's/[0-9a-f]{40}/ID/'
git log -n 1 --format='%s' refs/bisect/bad
git bisect log | grep -cE '^git bisect (good|bad)'
git bisect reset > /dev/null 2>&1
```

Output:
```text
ID is the first bad commit
Step 13
5
```

The last number says that five tests were enough for 20 commits.

`git bisect run` starts the command in each checked-out version. The exit status is the answer:

| Status | Meaning |
|---|---|
| 0 | good |
| 1 to 124, 126, 127 | bad |
| 125 | cannot be tested, skip |
| 128 and above | stop the search |

A real script builds the project and runs one test. If the build fails, it should end with 125, or else an unrelated build problem counts as "bad":

```bash
#!/bin/sh
make || exit 125
./run-test test_total
```

Write this script **outside** of the repository, or as an untracked file, so that it does not disappear when Git moves to an older version. The test for the bug usually does not exist in old commits.

The words can be changed when you look for something else, for example the commit that made a page fast: `git bisect start --term-old slow --term-new fast`.

### What makes bisect work

Bisect needs commits that build. A history with "wip, does not compile" makes it nearly useless. That is the practical reason for small, complete commits. `git bisect --first-parent` tests only the merges on the main line, which helps when the branches themselves are untidy.

### Exercise

A page became slow in the last 300 commits. You have a command `./measure` that prints the time in milliseconds. Write a script for `git bisect run` that calls everything above 500 ms bad. How many runs do you expect?

### Solution

```bash
#!/bin/sh
make > /dev/null 2>&1 || exit 125
ms=$(./measure) || exit 125
[ "$ms" -le 500 ]
```

The last line gives 0 for fast and 1 for slow. The search needs about nine runs, because 2 to the power of 8 is 256 and to the power of 9 is 512. Times vary, so choose a limit with a clear distance from both values, or measure several times and take the median. One wrong answer sends the search into the wrong half.

### Key points

- `git log -S` finds where a text appeared or disappeared, and `-G` finds every changed line that matches.
- `git blame` leads to the last change of a line, and can ignore formatting commits.
- `git bisect` halves the range, so ten tests cover about a thousand commits.
- In a script for `bisect run`, 0 is good, 125 is skip, and other small numbers are bad.

### Questions

Question: How does git bisect work, and how many steps does it need?
Answer: It is a binary search in the history. I name a bad and a good commit, Git checks out the middle, and each answer halves the rest. The number of steps is about the logarithm to base 2, so ten for a thousand commits.

Question: What is the difference between `git log -S` and `git log -G`?
Answer: `-S` finds commits that change how often a text occurs, so where it was added or removed. `-G` finds commits in whose diff a line matches a regular expression, so also changes of a line that already contained it.

Question: Your bisect script returns 1 when the build fails. What is the problem?
Answer: Git takes this as "bad", so a commit with an unrelated build problem leads the search into the wrong half. The script should exit with 125 in that case, which means that the commit cannot be tested.

Question: A line looks strange. How do you find out why it was written like this?
Answer: `git blame` on the line gives the commit, `git show` the message and the rest of the change, and the message often names a ticket or a pull request. If the last commit only moved or formatted the code, I go further back with `git log -L` or ignore that commit in blame.
