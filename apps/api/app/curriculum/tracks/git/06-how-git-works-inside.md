---
title: How Git works inside
level: advanced
---

## Objects: blobs, trees and commits
Git looks complicated from the outside, with hundreds of options. Inside, it is a small and simple store. If you know it, commands stop being magic, and most interview questions about Git answer themselves.

### A store addressed by content

Under everything lies a simple database in `.git/objects`. You give it some content, and it gives you a key, the **hash** of that content. The same content always gives the same key. A different content gives, for all practical purposes, always a different one.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
echo "hello" | git hash-object --stdin
echo "hello" > one.txt && cp one.txt two.txt
git add .
find .git/objects -type f | sed 's#.git/objects/##'
git cat-file -p ce013625
```

Output:
```text
ce013625030ba8dba906f756967f9e9ca394464a
ce/013625030ba8dba906f756967f9e9ca394464a
hello
```

Two files with the same content are stored **once**. The first two characters of the hash form a directory, so that no directory gets too large. `git cat-file -p` prints an object, and `-t` its type. By default the hash is SHA-1 with 40 characters. Repositories with SHA-256 exist too, but few hosting services support them.

The hash is computed over a small header plus the content: the word `blob`, the length, a zero byte, then the bytes. That is why `sha1sum` on the file gives another number.

### Four kinds of objects

| Kind | Holds |
|---|---|
| **blob** | the content of a file, without name or mode |
| **tree** | a directory: a list of modes, names and ids of blobs and other trees |
| **commit** | the id of one tree, the ids of the parents, author, committer, message |
| **tag** | an annotated tag: the id of an object, the person, the message |

```bash
export GIT_CONFIG_GLOBAL=/dev/null
export GIT_AUTHOR_DATE="2026-01-12T10:00:00Z"
export GIT_COMMITTER_DATE="2026-01-12T10:00:00Z"
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
mkdir src
echo "print('hi')" > src/app.py
echo "# Shop" > README.md
git add . && git commit -q -m "Start"

git cat-file -p HEAD
echo "--- the tree"
git cat-file -p 'HEAD^{tree}'
echo "--- types"
git cat-file -t HEAD:src
git cat-file -t HEAD:src/app.py
```

Output:
```text
tree 6612ec841861dd21172a5166a020da1903f024f6
author Sam <sam@example.com> 1768212000 +0000
committer Sam <sam@example.com> 1768212000 +0000

Start
--- the tree
100644 blob a00621bb3a9b990ee018f8d04c2d3140800d6ca6	README.md
040000 tree 755d89e1c086583a7bef11c39dbdd6859858a3f6	src
--- types
tree
blob
```

With the dates fixed, you get exactly the same ids on every computer. Read it from the top: the commit names a tree, the tree names a blob for each file and a tree for each subdirectory. From one commit id, the complete state of the project can be reached.

`100644` is a normal file, `100755` one with the execute bit, `120000` a symbolic link, `040000` a directory and `160000` a submodule. Git stores no other permissions and no owners.

### Snapshots, not differences

A commit does not store what changed. It stores the whole state. That is cheap, because everything unchanged is shared: if one file of a thousand changes, there is one new blob, a new tree for each directory on the way up, and one commit. All other objects are used again.

A diff is **computed** when you ask for it, by comparing two trees. Subtrees with equal ids are skipped without looking inside. That is why a diff in a huge project is so fast.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
mkdir docs src
for n in 1 2 3; do echo "$n" > docs/$n.txt; echo "$n" > src/$n.py; done
git add . && git commit -q -m "Six files"
echo "objects: $(git count-objects | cut -d' ' -f1)"
echo "new" > src/1.py
git add . && git commit -q -m "Change one"
echo "objects: $(git count-objects | cut -d' ' -f1)"
before=$(git rev-parse HEAD~1:docs)
[[ $(git rev-parse HEAD:docs) == "$before" ]] && echo "docs is shared"
```

Output:
```text
objects: 7
objects: 11
docs is shared
```

Six files with three different contents give three blobs. With two trees for the directories, which here are different because the names differ, one tree for the root and one commit, that makes seven. The change adds a blob, the tree of `src`, the root tree and a commit: four.

### Why history cannot be changed quietly

The id of a commit is a hash over its tree, its message **and the ids of its parents**. If you change anything in an old commit, its id changes. So the child must point to another parent, and its id changes too, and so on up to the newest. That is why rebase and amend create new commits, and why two people with the same id at the top have exactly the same history. Git is a chain of hashes.

It also means that objects never change. Commands only add new objects and move names. This is the reason why lost work can nearly always be found.

### Exercise

You rename `a.txt` to `b.txt` without changing it, and commit. Which new objects appear?

### Solution

Two: a new tree, because the list of names is different, and a new commit. The blob stays the same, since a blob does not know its name. That is also how Git detects a pure rename later: a path has gone, another has come, and both have the same blob id.

### Key points

- Git stores objects under the hash of their content, so equal content exists once.
- A commit names one tree, trees name blobs and other trees, and only trees know file names.
- Each commit is a complete snapshot, and diffs are computed on demand.
- A commit's id includes its parents, so changing old history changes all later ids.

### Questions

Question: What objects does Git store, and how are they connected?
Answer: Blobs hold file content, trees hold directories with names and ids, commits point to one tree and their parents, and annotated tags point to an object with a message. Each is stored under the hash of its content.

Question: Does Git store differences or complete files?
Answer: Logically, complete snapshots: every commit points to a full tree, and unchanged files are shared because they have the same id. Physically, pack files store similar objects as differences to save space, but that is only a storage detail.

Question: Why does editing an old commit change the ids of all commits after it?
Answer: The id is a hash of the commit's content, which includes the ids of its parents. A new id for the old commit changes the content of its child, so that gets a new id as well, and so on.

Question: Two files with different names have the same content. How many blobs exist?
Answer: One. The blob holds only content. The names are in the tree, where two entries point to the same blob.

## References, HEAD and the index
Objects have ids that nobody can remember. **References** give them names, and the **index** prepares the next tree. With these two parts, you can explain every daily command.

### References are small files

A branch is an entry below `refs/heads` that holds the id of a commit:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
git commit -q --allow-empty -m "Start"
git tag v1 && git branch search

cat .git/HEAD
git for-each-ref --format='%(objecttype) %(refname)'
[[ $(cat .git/refs/heads/main) == $(git rev-parse HEAD) ]] && echo "same id"
git switch -q --detach
[[ $(cat .git/HEAD) == $(git rev-parse main) ]] && echo "HEAD holds an id now"
```

Output:
```text
ref: refs/heads/main
commit refs/heads/main
commit refs/heads/search
commit refs/tags/v1
same id
HEAD holds an id now
```

| Place | Holds |
|---|---|
| `refs/heads/` | your branches |
| `refs/tags/` | tags |
| `refs/remotes/origin/` | your knowledge of the server |
| `refs/stash` | the newest stash |
| `HEAD` | normally the name of a branch, or an id when it is detached |
| `packed-refs` | many references together in one file |

`HEAD` is a **symbolic reference**: it does not contain an id but the name of another reference. When you commit, Git creates the commit, reads in `HEAD` which branch is current, and writes the new id into that branch. When you switch, it changes `HEAD`, the index and your files.

Do not edit these files by hand. `git update-ref` and `git symbolic-ref` do it safely and also write the reflog. Newer versions of Git can store references in another format, called reftable, and then there are no such single files.

### The index

The file `.git/index` is the staging area. It is a sorted list of all tracked paths, each with mode, blob id and data about the file on the disk, such as size and time of change.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
echo "hello" > a.txt
git add a.txt
echo "changed later" > a.txt
git ls-files --stage
git cat-file -p :a.txt
```

Output:
```text
100644 ce013625030ba8dba906f756967f9e9ca394464a 0	a.txt
hello
```

So `git add` does two things: it writes a blob, and it puts the blob's id into the index. `git commit` turns the index into trees and adds a commit. That explains several facts at once:

- After `git add`, later edits are not in the commit, because the blob is already written.
- A commit is fast, since the content is already stored.
- `git status` compares `HEAD` with the index, and the index with the files. For the second part, it first looks at size and time, and reads only files where these differ. So it is fast with 50,000 files.

The number `0` is the **stage**. During a conflict, the index holds the same path three times: stage 1 is the common ancestor, 2 is ours and 3 is theirs. `git show :1:file`, `:2:file` and `:3:file` print them. `git add` replaces the three by one entry with stage 0, and that is what "marking as solved" means.

### The three trees

You can now describe commands as copies between three states: the commit in `HEAD`, the index, and the working tree.

| Command | HEAD or branch | Index | Working tree |
|---|---|---|---|
| `git add f` | stays | takes `f` from the working tree | stays |
| `git commit` | new commit from the index | stays | stays |
| `git reset --soft C` | moves to C | stays | stays |
| `git reset C` | moves to C | becomes C | stays |
| `git reset --hard C` | moves to C | becomes C | becomes C |
| `git restore f` | stays | stays | takes `f` from the index |
| `git restore --staged f` | stays | takes `f` from `HEAD` | stays |
| `git switch B` | `HEAD` names B | becomes B | becomes B |

Read this table until each row is obvious. It is the shortest summary of Git.

### A commit by hand

The commands you use daily are the **porcelain**. Under them lie simple commands, the **plumbing**. With these you can make a commit without `git add` or `git commit`:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com

blob=$(echo "made by hand" | git hash-object -w --stdin)
git update-index --add --cacheinfo "100644,$blob,note.txt"
tree=$(git write-tree)
commit=$(git commit-tree "$tree" -m "No porcelain")
git update-ref refs/heads/main "$commit"

git log --format='%s' --stat
git status --short
```

Output:
```text
No porcelain

 note.txt | 1 +
 1 file changed, 1 insertion(+)
 D note.txt
```

Five steps: write the content, put it into the index, turn the index into a tree, wrap it in a commit, move the branch. The status shows ` D`, because the file was never written into the folder. `git restore note.txt` would create it.

### Exercise

Explain with these terms what `git commit --amend -m "Better text"` does when nothing is staged.

### Solution

The index equals the tree of `HEAD`, so `write-tree` gives the same tree id. Git creates a new commit object with this tree, the **parent of the old commit** as its parent, the author of the old one and the new message. Then it writes the new id into the branch that `HEAD` names, and a line into the reflog. The old commit object stays in the store, without a name. Files and index are not touched.

### Key points

- A branch is a reference with the id of a commit, and `HEAD` normally names a branch.
- `git add` writes a blob and records it in the index, and `git commit` turns the index into a tree and a commit.
- During a conflict, the index holds three versions of a path.
- `reset`, `restore` and `switch` copy between HEAD, index and working tree.

### Questions

Question: What is HEAD, and what does it contain?
Answer: The name for the current position. Normally it is a symbolic reference to a branch, so a commit moves that branch. In the detached state, it contains the id of a commit directly, and then no branch moves.

Question: What does `git add` do internally?
Answer: It writes the content of the file as a blob into the object store and enters its id, mode and path into the index. So the content of the next commit is fixed at that moment.

Question: What exactly happens when you create a branch?
Answer: Git writes one reference below `refs/heads` with the id of the current commit. No objects and no files are copied. That is why it takes the same time in every repository.

Question: How does Git know so quickly which files have changed?
Answer: The index stores size and modification time for each tracked file. `git status` compares them with the file system and reads only the files where they differ. In very large repositories, a file system monitor can even avoid asking for all files.

## Packs, garbage and size
Every version of every file is a complete object. That should need enormous space, and yet a repository with ten years of history is often smaller than the checked-out project. The reason is packing.

### Loose objects and packs

A new object is first a compressed file of its own, a **loose** object. From time to time, Git collects them into a **pack file**. In a pack, similar objects are stored as differences, called deltas. Git looks for similar objects by name and size, keeps one version whole, usually the newest, and stores the others as instructions for how to get there. An index file next to it says where each object lies.

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
seq 1 5000 > data.txt
for n in {1..10}; do
  echo "line $n" >> data.txt
  git add . && git commit -q -m "Version $n"
done
echo "loose: $(git count-objects | cut -d' ' -f1)"
git gc -q
echo "loose: $(git count-objects | cut -d' ' -f1)"
git count-objects -v | grep -E '^(in-pack|packs)'
```

Output:
```text
loose: 30
loose: 0
in-pack: 30
packs: 1
```

Thirty objects, a blob, a tree and a commit for each version, are now in one file. The ten versions of the data file need little more space than one.

A pack is also the form in which `git push` and `git fetch` send data: the two sides agree on which commits both have, and only the missing objects travel, as deltas.

### Garbage collection

`git gc` packs objects, packs references, removes old entries from the reflog, and deletes objects that nothing leads to and that are older than two weeks. Git starts it by itself after some commands when much has collected (`git gc --auto`). You rarely need to call it. `git maintenance start` sets up regular jobs in the background, which is worthwhile for large repositories.

An object is safe as long as a branch, a tag, a stash, the index or a reflog entry leads to it. This is why a deleted commit survives for weeks.

### Why is my repository so large?

Text compresses well. Large **binary** files do not: each version of a video, a picture or an archive is stored nearly whole, forever, because the history contains it. Deleting the file in a new commit changes nothing about that.

Find the biggest objects of the whole history:

```bash
export GIT_CONFIG_GLOBAL=/dev/null
git init -q -b main shop && cd shop
git config user.name "Sam" && git config user.email sam@example.com
head -c 300000 /dev/zero > demo.bin
echo "text" > a.txt
git add . && git commit -q -m "Start"
git rm -q demo.bin && git commit -q -m "Remove the large file"

git rev-list --objects --all |
  git cat-file --batch-check='%(objecttype) %(objectsize) %(rest)' |
  awk '$1 == "blob" { print $2, $3 }' | sort -rn | head -n 2
```

Output:
```text
300000 demo.bin
5 a.txt
```

`rev-list --objects --all` lists every object that any branch reaches, with its path. `cat-file --batch-check` adds type and size. The file that was removed is still there and still travels with every clone.

To get rid of it, the history must be written again without it. `git filter-repo --path demo.bin --invert-paths` does that. It is a separate program, and Git's own manual recommends it over the old `filter-branch`. All later commits get new ids, so everyone must clone again. Weigh this carefully: for a file of 5 MB it is not worth it, and for 2 GB it is.

### Checking the store

`git fsck` checks that all objects are readable, that their hashes fit and that nothing is missing. Each object is named by its hash, so damage on the disk is always noticed. If an object is broken, any other clone that has it can supply it.

### Other parts of .git

| Entry | Purpose |
|---|---|
| `config` | the settings of this repository |
| `hooks/` | scripts that run at certain events |
| `info/exclude` | your private ignore list |
| `logs/` | the reflogs |
| `ORIG_HEAD`, `MERGE_HEAD` | marks for running or last operations |
| `index.lock` | exists while a command changes the index |

"Unable to create index.lock: File exists" means that another Git process is running, or that one crashed. Check first that none is running, for example in your editor. Only then delete the file.

### Copying a repository

The folder `.git` is the complete repository. Copying the whole project folder while nothing runs gives a working copy. For a backup, `git clone --mirror URL` is better: it takes all references, and `git remote update` refreshes it. Do not put a repository into a folder that a cloud service synchronizes. Such services copy single files in any order and can damage the store.

### Exercise

A repository of 40 source files takes 1.5 GB to clone. Which steps do you take, and what do you tell the team?

### Solution

First look for the biggest objects with the command above. Often it is one folder with test data, build results or a database dump, committed years ago. Then decide. If only new clones hurt, `git clone --filter=blob:none` or `--depth 1` helps at once without any rewrite. If the file must go, rewrite with `git filter-repo`, push by force to all branches and tags, and have everyone clone again on an agreed day. Then prevent it: an ignore rule, a size limit on the server and a hook.

### Key points

- Objects are complete, and pack files store similar ones as differences.
- `git gc` packs and deletes what nothing leads to, after a waiting time.
- A large binary stays in the history after it was deleted, and only a rewrite removes it.
- `git fsck` proves that a repository is intact, because every object is named by its hash.

### Questions

Question: Git stores full snapshots. Why is a repository still small?
Answer: Unchanged files are shared between commits, objects are compressed, and pack files store similar versions as differences to each other. Text shrinks very well this way. Large binary files do not, because their versions have little in common after compression.

Question: You deleted a 500 MB file and committed, but the clone is still huge. Why?
Answer: The old commits still contain the file, and a clone gets the whole history. Only rewriting the history without it, for example with `git filter-repo`, removes it, and then all ids after that point change. A partial clone avoids the download without a rewrite.

Question: What does git gc do, and can it delete my work?
Answer: It packs loose objects, cleans old reflog entries and removes objects that nothing refers to and that are older than two weeks. Work that was committed in the last weeks is still held by the reflog, so it is safe unless the reflog was expired by hand.
