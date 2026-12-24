---
title: First steps on a Linux system
level: basic
---

## What Linux is and how to read a command
When people say Linux, they mean one of two things. Strictly, Linux is a **kernel**: the program that starts first, talks to the hardware, shares the processor and memory between programs, and stops them from disturbing each other. In daily speech, Linux is a complete system: the kernel plus the tools, libraries and settings around it. Such a complete system is a **distribution**.

A server without Linux knowledge is a black box. When it is slow, full or silent, there is often no window to click. There is only a text prompt, and what you know.

### Distributions

All distributions share the kernel and most of the tools. They differ in how software is installed, how long versions are supported, and where a few files live.

| Family | Examples | Package tool |
|---|---|---|
| Debian | Debian, Ubuntu | `apt`, files end in `.deb` |
| Red Hat | RHEL, Fedora, Rocky Linux, AlmaLinux | `dnf`, files end in `.rpm` |
| SUSE | SLES, openSUSE | `zypper`, files end in `.rpm` |
| Alpine | Alpine | `apk`, very small, common in containers |

Learn one family well. The other takes a few days, because the ideas are the same. This course names both Debian and Red Hat commands where they differ.

### The shell

You type commands into a **shell**, a program that reads a line, starts the right program and waits for it to finish. On most systems the shell is Bash. The text before your cursor is the **prompt**. It often looks like `sam@web1:~$`: the user `sam` on the machine `web1`, in the home directory (`~`). A `$` at the end means a normal user, and a `#` means **root**, the account that may do anything. When a guide shows `# command`, it wants you to run it as root, not to type the `#`.

### The parts of a command

```bash
ls -l --human-readable /var/log
```

- `ls` is the command: it lists files.
- `-l` is a short option. One dash, one letter. Several can be joined, so `-l -h` equals `-lh`.
- `--human-readable` is a long option. Two dashes and a word. It does the same as `-h`, and it is easier to read in a script.
- `/var/log` is an argument: what the command works on.

Spaces separate the parts, so a file name with a space must be in quotes: `ls -l "my notes.txt"`. Linux also cares about upper and lower case everywhere. `Report.txt` and `report.txt` are two files, and `-r` and `-R` are often two different options.

A command that works usually says nothing. Silence is success. After any command, `echo $?` prints its **exit status**: 0 means that it worked, and any other number means that something went wrong.

```bash
ls / > /dev/null
echo "status $?"
ls /no-such-place 2> /dev/null
echo "status $?"
```

Output:
```text
status 0
status 2
```

The parts with `>` throw away what the commands print, so that you see only the two numbers. A later lesson explains them.

### Finding help on the machine

You do not need to remember every option. You need to find it quickly.

- `ls --help` prints a summary for most programs.
- `man ls` opens the manual page. Move with the arrow keys, search with `/word`, go to the next match with `n`, and leave with `q`.
- `man -k copy` searches the short descriptions of all pages.
- `type cd` says what kind of command a name is. Some, such as `cd`, are built into the shell and have no program file. For them, use `help cd`.

Manual pages come in numbered sections. Section 1 holds commands, 5 holds file formats and 8 holds administration tools. `man passwd` shows the command, and `man 5 passwd` shows the format of the file `/etc/passwd`.

Three keys save the most time: Tab completes names, the up arrow brings back earlier commands, and Ctrl+R searches them. Ctrl+C stops the running program.

### Exercise

You are given a new server. With four commands, find out which distribution it runs, which kernel version, which processor type, and what the command `df` does.

### Solution

```bash
cat /etc/os-release
uname -r
uname -m
man df
```

`/etc/os-release` exists on practically every modern distribution and names the system and its version. `uname -r` prints the kernel release and `uname -m` the machine type, for example `x86_64` or `aarch64`. The kernel version and the distribution version are separate numbers.

### Key points

- Linux is the kernel, and a distribution is the kernel with tools, packages and support.
- A command line is a command, then options, then arguments, separated by spaces.
- Exit status 0 means success, and any other number means failure.
- `man`, `--help`, `help` and `type` answer most questions without leaving the server.

### Questions

Question: What is the difference between Linux and Ubuntu?
Answer: Linux is the kernel, which manages hardware, memory and processes. Ubuntu is a distribution: it packages the kernel with system tools, a package manager, default settings and updates for a fixed support period.

Question: How do you find out which distribution and which kernel a server runs?
Answer: Read `/etc/os-release` for the distribution and its version, and run `uname -r` for the kernel. They are independent, because a distribution can offer several kernel versions.

Question: How can a script know whether the previous command worked?
Answer: It checks the exit status, which the shell keeps in `$?`. Zero means success and anything else is a failure. The text that the command printed is not a reliable sign.

Question: Why does `man cd` often find nothing useful, although `cd` works?
Answer: `cd` is built into the shell, because it has to change the directory of the shell itself. It has no program file and usually no page of its own. `help cd` in Bash shows its documentation, and `type cd` tells you that it is a builtin.

## The file tree and paths
On Linux there are no drive letters. All files hang in one tree that starts at `/`, the **root directory**. A second disk, a USB stick or a network share appears as a directory somewhere in that tree. So the first skill is to know where you are and where things live.

### Moving around

`pwd` prints the directory you are in, `cd` changes it, and `ls` lists what is there.

```bash
cd "$(mktemp -d)"
mkdir -p site/css site/img
cd site/css
cd ..
basename "$PWD"
cd img
cd ../..
ls -1 site
```

Output:
```text
site
css
img
```

The first line moves into a new empty directory, so that the example does not touch your files. `mkdir -p` creates a directory with all its missing parents. `basename` prints the last part of a path.

A path that starts with `/` is **absolute**: it means the same place from everywhere. Any other path is **relative** to where you are now. In relative paths, `.` is the current directory and `..` is its parent. The shell also knows `~`, your home directory, and `cd -`, which goes back to where you were before.

In scripts and settings, prefer absolute paths. A relative path depends on where the program was started, and a scheduled job starts somewhere else than you do.

> To run a program in the current directory, you write `./program`. The shell does not search the current directory for commands, because an attacker could leave a file named `ls` there and wait for you.

### What lives where

The layout is similar on all distributions, because they follow a shared standard. You should know these by heart.

| Path | What it holds |
|---|---|
| `/etc` | settings of the machine, plain text files |
| `/home` | home directories of people |
| `/root` | home directory of root |
| `/usr/bin`, `/usr/sbin` | installed programs, the second mostly for administration |
| `/usr/lib` | libraries, and unit files from packages |
| `/usr/local` | software that you installed by hand, not from packages |
| `/opt` | larger packages from other vendors, each in its own folder |
| `/var` | data that grows: `/var/log`, `/var/lib` (databases, state), `/var/spool` |
| `/tmp` | temporary files, may be emptied at boot or after some days |
| `/run` | state since the last boot, held in memory |
| `/srv` | data that this server offers to others |
| `/boot` | the kernel and the files needed to start |
| `/dev` | devices shown as files |
| `/proc`, `/sys` | not real files: a view into the kernel |

On current systems `/bin`, `/sbin` and `/lib` are only links to the directories of the same name in `/usr`.

This knowledge answers practical questions. The disk fills up over months: look in `/var` first. You must save what makes this server special: `/etc`, `/home`, `/srv` and parts of `/var/lib`. The programs in `/usr` can be installed again.

### Everything looks like a file

Linux shows many things as files so that the same small tools work on all of them. A disk is `/dev/sda`. `/dev/null` accepts everything and forgets it. `/proc/cpuinfo` describes the processors, and reading it asks the kernel, not a disk.

The first letter of `ls -l` tells you which kind you see:

- `-` is a regular file and `d` is a directory
- `l` is a symbolic link, which points to another path
- `b` is a block device such as a disk, and `c` is a character device such as a terminal
- `s` is a socket and `p` is a named pipe, both used by programs to talk to each other

### Hidden files

A name that starts with a dot, such as `.bashrc`, is hidden. That only means that `ls` skips it. `ls -a` shows all names, and `ls -A` leaves out `.` and `..`. Hiding is not protection. Personal settings live in such files, for example in `~/.config` and `~/.ssh`.

```bash
cd "$(mktemp -d)"
touch notes.txt .settings
ls
echo "---"
ls -A
```

Output:
```text
notes.txt
---
.settings
notes.txt
```

### Exercise

You are in `/var/log/nginx`. Write the shortest relative path to `/var/lib/docker`, and say what `cd ../../../home` gives.

### Solution

The path is `../../lib/docker`: two steps up lead to `/var`, then down into `lib/docker`. From `/var/log/nginx`, three steps up are `/`, so the second command goes to `/home`. If you go up more often than there are levels, you stay at `/`, because the parent of `/` is `/` itself.

### Key points

- There is one tree that starts at `/`, and other disks appear as directories in it.
- Absolute paths start with `/` and always mean the same place, so use them in scripts and settings.
- `/etc` holds settings, `/var` holds growing data, `/usr` holds programs, `/home` holds people.
- `/proc` and `/sys` are a view into the running kernel, not files on a disk.

### Questions

Question: What is the difference between an absolute and a relative path, and which do you use in a cron job?
Answer: An absolute path starts at the root directory and works from everywhere. A relative path starts at the current directory of the process. A cron job usually starts in the home directory with a small environment, so I use absolute paths there.

Question: Where do you look first when a server slowly runs out of disk space, and why?
Answer: In `/var`, because logs, caches, databases and mail queues live there and grow while the system runs. `/usr` and `/etc` hardly change except when software is installed.

Question: Why do you have to type `./deploy.sh` and not only `deploy.sh`?
Answer: The shell looks for a bare name only in the directories listed in `PATH`, and the current directory is not one of them for safety. With a slash in the name, the shell takes it as a path and runs exactly that file.

## Creating, copying, moving and deleting files
Four commands do nearly all work with files: `mkdir`, `cp`, `mv` and `rm`. They are short, and they do what you say without asking. There is no recycle bin on the command line. This lesson shows the commands, and the small habits that keep them safe.

### Creating

`mkdir name` creates a directory, and `mkdir -p a/b/c` creates all missing levels and does not complain when they exist. `touch file` creates an empty file, or updates the time of an existing one.

```bash
cd "$(mktemp -d)"
mkdir -p project/src project/docs
echo "first draft" > project/docs/plan.txt
cp project/docs/plan.txt project/docs/plan-old.txt
mv project/docs/plan.txt project/src/
cp -r project/src project/backup
rm project/docs/plan-old.txt
find project | sort
```

Output:
```text
project
project/backup
project/backup/plan.txt
project/docs
project/src
project/src/plan.txt
```

`echo "text" > file` writes text into a file. `find` lists everything below a directory.

### Copying

`cp source target` copies one file. If the target is an existing directory, the file goes into it. For directories you need `-r`, for recursive.

`cp -a` is the better choice for backups and moves. It copies directories too, and it keeps owners, permissions, times and symbolic links. A plain `cp -r` as root gives new files that belong to root, and a service may then be unable to read them.

The trailing part matters. `cp -r src target` creates `target/src` when `target` exists, and creates `target` as the copy when it does not. The same command run twice therefore gives two different results. To copy the content into an existing directory, write `cp -r src/. target`.

### Moving and renaming

Linux has no separate rename command for the simple case. `mv old new` renames, and `mv file directory/` moves. Within one file system, a move only changes the name entry, so it is instant even for huge files, and it happens in one step. A reader sees either the old file or the new one, never half of it. Programs use this trick: they write a new file next to the old one, then rename it over the old one.

Between two file systems, `mv` has to copy and then delete, so it takes time and can be interrupted.

### Deleting

`rm file` deletes. `rm -r directory` deletes a tree. `-f` stops all questions and ignores missing files. The space is free as soon as nothing uses the file any more, and there is no undo.

- `rmdir` deletes only an empty directory. It is a safe choice when you believe that it is empty.
- `rm -i` asks for every file, and `rm -I` asks once before it deletes many.
- A star is expanded by the shell before the command runs. `rm *.log` receives a finished list of names. Run `ls *.log` or `echo rm *.log` first to see what you would hit.
- One wrong space is enough: `rm -r /srv/app /tmp` removes two trees where `rm -r /srv/app/tmp` removes one.

### Names with surprises

A file name may contain spaces, line breaks and a dash at the start. A file called `-r` looks like an option. Two things help: put names in quotes, and write `--` before them, which means that no options follow.

```bash
cd "$(mktemp -d)"
touch -- "-r" "two words.txt"
ls -1
rm -- "-r" "two words.txt"
ls -A | wc -l
```

Output:
```text
-r
two words.txt
0
```

`./-r` works too, because it no longer starts with a dash.

### Patterns

The shell offers patterns, also called **globs**, to name many files at once.

| Pattern | Matches |
|---|---|
| `*` | any text, also none, but not a leading dot |
| `?` | exactly one character |
| `[ab]`, `[0-9]` | one character from the set |
| `{jpg,png}` | not a match but a list: writes out both words |

`cp *.{jpg,png} images/` copies both kinds. `mv report-202?.txt archive/` moves one file for each year.

### Exercise

You must replace `/etc/app/app.conf` with a new version, and be able to go back. The program may read the file at any moment. Which commands do you use?

### Solution

```bash
cp -a /etc/app/app.conf /etc/app/app.conf.old
cp new.conf /etc/app/app.conf.new
mv /etc/app/app.conf.new /etc/app/app.conf
```

The first copy keeps the old version with its owner and mode. The new content is first written under another name in the same directory. The `mv` then swaps it in one step, so the program never sees half a file. Check the owner and mode of the new file, because it now belongs to whoever created it.

### Key points

- `cp -a` keeps owners, permissions, times and links, and `cp -r` does not keep all of them.
- `mv` inside one file system is a rename: instant and in one step.
- `rm` has no undo, so list what a pattern matches before you delete.
- Quote names, and use `--` so that a name can never be read as an option.

### Questions

Question: What is the difference between `cp -r` and `cp -a`?
Answer: Both copy directories with their content. `-a` also preserves owner, group, mode, times and symbolic links as far as the user is allowed to. For backups and for moving service data, `-a` is the right choice, because wrong owners after a copy are a common cause of failures.

Question: Why is moving a 50 GB file sometimes instant and sometimes slow?
Answer: Inside one file system, a move only changes the directory entry and leaves the data alone. When the target is on another file system, `mv` must copy all data and then delete the source.

Question: How do you delete a file named `-f`?
Answer: With `rm -- -f` or `rm ./-f`. Without that, `rm` reads the name as an option. The `--` tells most commands that all following words are names.

Question: How do programs replace a settings file so that no reader sees a half-written version?
Answer: They write the complete new content to a temporary file in the same directory and then rename it over the old name. A rename inside one file system is atomic, so other processes see either the old or the new file.

## Links, inodes and what a file name is
You delete a log file, but the disk stays full. You copy a program directory, and suddenly the paths inside point somewhere else. Both puzzles have one answer: on Linux, a name and a file are two separate things.

### Names point at inodes

The file itself is described by an **inode**, a small record with a number. It holds the type, the owner, the permissions, the size, the times, and where the data blocks are on the disk. It does not hold the name. A **directory** is a list of pairs: a name and an inode number.

So `mv old new` changes one entry in a list, and `rm name` removes one entry. The data goes away only when no name is left and no program has the file open.

### Hard links

A **hard link** is one more name for the same inode. `ln` creates one.

```bash
cd "$(mktemp -d)"
echo "version 1" > report.txt
ln report.txt copy.txt
echo "version 2" > report.txt
cat copy.txt
stat -c '%n has %h names' report.txt
rm report.txt
cat copy.txt
```

Output:
```text
version 2
report.txt has 2 names
version 2
```

Both names are equal. There is no original and no link. A change through one name is seen through the other, and deleting one name leaves the file alive. `stat` prints the data of the inode, and `%h` is the number of names. `ls -li` shows the inode number in the first column, so you can see which names belong together.

Hard links have two limits. They cannot cross into another file system, because inode numbers are only unique within one. And you cannot create them for directories, because that could make circles in the tree.

### Symbolic links

A **symbolic link**, or symlink, is a small file of its own that contains a path. When a program opens it, the kernel follows the path.

```bash
cd "$(mktemp -d)"
mkdir -p releases/v1 releases/v2
echo "one" > releases/v1/app.txt
echo "two" > releases/v2/app.txt
ln -s releases/v1 current
cat current/app.txt
ln -sfn releases/v2 current
cat current/app.txt
readlink current
rm -r releases
cat current/app.txt 2> /dev/null || echo "the link is broken"
```

Output:
```text
one
two
releases/v2
the link is broken
```

This is a common way to deploy: each version has its own folder, and `current` points at the active one. To go back, you move the link. `-f` replaces an existing link and `-n` keeps `ln` from walking into the directory that the old link points to. Without `-n`, the new link would appear inside `releases/v1`.

> A relative path in a symlink is read from the place of the link, not from where you are. `ln -s ../data/x.txt links/x` is right when `../data` is correct as seen from `links`.

### Hard or symbolic

| Question | Hard link | Symbolic link |
|---|---|---|
| What is it? | another name for the same inode | a file that holds a path |
| Across file systems? | no | yes |
| For directories? | no | yes |
| Target deleted? | data stays | link is broken |
| Visible in `ls -l`? | only by the count of names | `l` at the start and an arrow |

Use symlinks for nearly everything, because you can see them. Hard links have one strong use: snapshot backups. A tool can create a new folder for every day where unchanged files are hard links to yesterday's copy. Each day looks complete, but the data exists once.

### The deleted file that still uses space

While a program has a file open, it holds the inode. If you remove the last name, the data stays until the program closes the file. That explains a full disk after a large log was deleted. `du` adds up files with names and does not see it, and `df` asks the file system and does. `lsof +L1` lists open files with fewer than one name. The space returns when the program closes the file, usually after a restart or reload.

If you need the space without a restart, empty the file and do not delete it: `truncate -s 0 /var/log/app.log`.

### Times in the inode

Each inode has three common times. **mtime** changes when the content changes, and `ls -l` shows it. **ctime** changes when the content or the inode changes, for example after `chmod`. It is not the creation time. **atime** is the last read, and most systems update it only now and then to save writes.

### Key points

- A directory maps names to inode numbers, and the inode holds everything about the file except its name.
- A hard link is a second name for one inode, and a symlink is a separate file that holds a path.
- Data is freed when the last name is gone and the last program has closed the file.
- `ln -sfn` moves a link to a new version folder, which makes deploys and rollbacks quick.

### Questions

Question: What is the difference between a hard link and a symbolic link?
Answer: A hard link is another directory entry for the same inode, so all names are equal and the data lives until the last one is removed. A symbolic link is its own small file that contains a path, so it can cross file systems and point at directories, but it breaks when the target is gone.

Question: What does an inode contain, and what does it not contain?
Answer: It contains type, owner, group, permissions, size, times, the number of links and the location of the data blocks. It does not contain the file name, because names live in directories.

Question: `df` says the disk is full, but `du` finds far less data. What is a likely cause?
Answer: A process still holds a deleted file open. `du` counts only files that have a name, and `df` reports the blocks that are really in use. `lsof +L1` finds the process, and restarting it or making it reopen its log frees the space.

Question: Why can you not create a hard link to a file on another disk?
Answer: A directory entry stores only an inode number, and inode numbers are unique only within one file system. A symbolic link stores a path, so it can point anywhere.
