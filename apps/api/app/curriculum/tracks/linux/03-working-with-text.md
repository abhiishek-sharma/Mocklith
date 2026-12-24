---
title: Working with text, settings and archives
level: basic
---

## Reading files, pipes and redirection
Settings, logs and the output of commands are all plain text on Linux. If you can look at text quickly, pick lines from it and pass it from one program to the next, you can answer most questions about a server.

### Looking at a file

| Command | Use it for |
|---|---|
| `less file` | reading page by page, `/word` searches, `G` jumps to the end, `q` leaves |
| `cat file` | short files, or joining several |
| `head -n 20 file` | the first 20 lines |
| `tail -n 50 file` | the last 50 lines |
| `tail -F app.log` | following a log while it grows, also after rotation |
| `wc -l file` | counting lines |
| `file name` | finding out what kind of data a file holds |

Do not `cat` a log of several gigabytes into your terminal. `less` opens it at once, because it reads only what it shows.

### Three streams

Each program starts with three open channels. **Standard input** (number 0) is where it reads. **Standard output** (1) is where results go. **Standard error** (2) is for messages about problems. In a terminal, both outputs appear on the screen, but they are separate, and you can send them to different places.

| Form | Effect |
|---|---|
| `cmd > file` | write the output to a file and replace its content |
| `cmd >> file` | add to the end of the file |
| `cmd 2> file` | write only the errors to a file |
| `cmd > file 2>&1` | write both to the same file |
| `cmd < file` | read the input from a file |
| `cmd > /dev/null` | throw the output away |

`2>&1` means: send stream 2 to where stream 1 goes **now**. The shell reads redirections from left to right, so the order matters. `> file 2>&1` sends both to the file. `2>&1 > file` sends the errors to the screen, because at that moment stream 1 still went there.

```bash
cd "$(mktemp -d)"
report() {
  echo "42 orders"
  echo "warning: 1 order skipped" >&2
}
report > result.txt 2> problems.txt
echo "result:   $(cat result.txt)"
echo "problems: $(cat problems.txt)"
```

Output:
```text
result:   42 orders
problems: warning: 1 order skipped
```

### Pipes

A **pipe**, written `|`, connects the standard output of one program to the standard input of the next. Both run at the same time. Nothing is stored in between except a small buffer in the kernel. When the reader is slow, the writer waits.

```bash
printf '%s\n' "/home 200" "/pay 500" "/pay 500" "/home 200" "/pay 500" |
  grep ' 500$' |
  sort |
  uniq -c
```

Output:
```text
      3 /pay 500
```

`grep` keeps the lines that end in 500, `sort` puts equal lines together, and `uniq -c` counts them. Each tool does one small job.

Errors do not go through the pipe. If you want to search in them too, write `cmd 2>&1 | grep word`. To see output and keep it in a file at once, use `cmd | tee file`.

### Searching with grep

`grep word file` prints the lines that contain a pattern. The options you need daily:

- `-i` ignores upper and lower case, and `-v` prints the lines that do **not** match.
- `-n` adds line numbers, and `-c` counts matching lines.
- `-r word directory` searches a whole tree, and `-l` prints only the file names.
- `-C 3` shows three lines around each match, `-A 3` after and `-B 3` before.
- `-F` takes the text literally, so that a dot is a dot. `-E` allows patterns such as `error|fail`.

A handy look at a settings file without comments and empty lines is `grep -Ev '^\s*(#|$)' /etc/ssh/sshd_config`.

`grep` ends with status 0 when it found something and 1 when it did not, so scripts can use it as a test. Logs that were rotated are often compressed. `zgrep` and `zless` read them directly.

### Exercise

The file `app.log` has lines such as `10:02 ERROR db timeout`. Print the last two lines that contain ERROR, and write them to a file at the same time.

### Solution

```bash
cd "$(mktemp -d)"
printf '%s\n' "10:01 INFO start" "10:02 ERROR db timeout" \
  "10:03 ERROR db timeout" "10:04 INFO retry" "10:05 ERROR disk" > app.log
grep ERROR app.log | tail -n 2 | tee last-errors.txt
wc -l < last-errors.txt
```

Output:
```text
10:03 ERROR db timeout
10:05 ERROR disk
2
```

`wc -l < file` prints only the number, because `wc` does not know a file name when it reads its input.

### Key points

- Results go to standard output (1), messages go to standard error (2), and both can be redirected separately.
- Redirections are read from left to right, so `> file 2>&1` is right and the other order is not.
- `>` replaces a file at once, and `>>` adds to it.
- A pipe runs both programs at the same time and carries only standard output.

### Questions

Question: What does `command > out.log 2>&1` do, and what changes if you swap the two parts?
Answer: It sends standard output to the file and then standard error to the same place. If `2>&1` comes first, standard error is sent to where standard output pointed at that moment, usually the terminal, and only the output goes to the file.

Question: How do you watch a log file live, and why might you prefer `tail -F` to `tail -f`?
Answer: Both print new lines as they arrive. `-f` follows the open file, so after a log rotation it keeps watching the old one. `-F` follows the name and opens the new file when it appears.

Question: What is the difference between `cmd > file` and `cmd | tee file`?
Answer: The first sends the output only to the file. `tee` writes it to the file and also to its own standard output, so you still see it or can pass it on. With `sudo tee` you can also write files that need root.

## Finding files and summarizing text
Two questions come up all the time on a server: where is that file, and what are the most common values in this output? A handful of commands answers both.

### find

`find` walks through a directory tree and tests every entry. You write where to start, then the tests, then what to do.

```bash
find /var/log -type f -name '*.log' -size +100M
find /srv -type f -mtime -1
find /home -xdev -user sam
find /etc -newer /etc/hostname -type f
```

- `-type f` means files, and `d` means directories.
- `-name '*.log'` compares the name. The quotes are needed, because otherwise the shell would expand the star. `-iname` ignores case.
- `-size +100M` means larger than 100 MiB.
- `-mtime -1` means changed less than 24 hours ago, and `-mtime +30` means at least 31 full days ago, because parts of a day do not count. `-mmin -10` counts in minutes.
- `-xdev` stays on one file system.

To act on the results, use `-exec`. With `{} +`, `find` passes many names to one call. With `{} \;`, it starts the command once for each file.

```bash
cd "$(mktemp -d)"
mkdir -p logs/old
echo "line" > logs/a.log
echo "line" > "logs/old/b c.log"
touch logs/readme.txt
find logs -type f -name '*.log' | sort
find logs -type f -name '*.log' -exec cat {} + | wc -l
find logs -type f -name '*.txt' -delete
ls logs
```

Output:
```text
logs/a.log
logs/old/b c.log
2
a.log
old
```

Names with spaces are no problem here, because `find` passes them without a shell in between. Put `-delete` at the **end**. The tests run from left to right, so `find logs -delete -name '*.txt'` deletes everything. Run the command once without `-delete` first.

`locate name` is much faster, because it reads a database that is updated once a day. It does not know files that are newer than that, and it is often not installed. `which nginx` and `command -v nginx` show where a command comes from.

### Sorting and counting

`sort` orders lines. `-n` sorts by number, `-r` turns the order around, `-k 2` uses the second field, `-h` understands sizes such as `4K` and `2G`, and `-u` drops duplicates. `uniq` removes repeated lines, but only when they are neighbors, so you nearly always sort first. `uniq -c` counts them.

Together they give the most useful line in log analysis, the top list:

```bash
cd "$(mktemp -d)"
cat > access.log <<'LOG'
192.0.2.7 GET /home 200 120
192.0.2.9 GET /pay 500 80
192.0.2.7 GET /home 200 100
192.0.2.7 POST /pay 500 90
192.0.2.4 GET /home 404 10
LOG
awk '{ print $1 }' access.log | sort | uniq -c | sort -rn | head -n 2
```

Output:
```text
      3 192.0.2.7
      1 192.0.2.9
```

The first `sort` puts equal lines together, `uniq -c` counts each group, `sort -rn` puts the largest number first, and `head` keeps the top.

### Picking fields

Output often comes in columns. `awk '{ print $1 }'` prints the first field, where any amount of space separates fields. `$NF` is the last one. With `-F:` the separator is a colon. A condition before the braces selects lines:

```bash
printf '%s\n' "/home 200 120" "/pay 500 80" "/pay 500 90" "/home 200 100" |
  awk '$2 == 500 { count++; time += $3 }
       END { print count " errors, average " time / count " ms" }'
```

Output:
```text
2 errors, average 85 ms
```

The block after a condition runs for each line that fits. The `END` block runs once after the last line.

`cut -d: -f1,7 /etc/passwd` is simpler when one single character separates the fields. `tr 'a-z' 'A-Z'` replaces characters. `sed 's/old/new/g'` replaces text in each line, and `sed -n '10,20p'` prints only lines 10 to 20. `sed -i` changes the file itself, so test it without `-i` first.

### From names to actions

`xargs` turns lines of input into arguments for a command. File names may contain spaces, so let both sides use a zero byte as the separator:

```bash
find /srv/uploads -type f -name '*.tmp' -print0 | xargs -0 rm --
```

This does the same as `-exec rm -- {} +`. The pipe is useful when you want to run several at once, with `-P 4`.

### Exercise

Find the five largest files below `/var`, without leaving that file system, with sizes that a person can read.

### Solution

```bash
sudo find /var -xdev -type f -printf '%s %p\n' |
  sort -rn | head -n 5 | numfmt --field=1 --to=iec
```

`-printf` prints the size in bytes and the path. The list is sorted by number while it is still in bytes, and `numfmt` changes the first field to a short form such as `1.2G` at the end.

### Key points

- `find` tests from left to right, so `-delete` comes last and is tried without first.
- `sort | uniq -c | sort -rn | head` gives a top list of any values.
- `uniq` compares only neighboring lines, so the input must be sorted.
- `awk` picks fields and adds up numbers, and `-print0` with `xargs -0` keeps odd names whole.

### Questions

Question: How do you find the client addresses with the most requests in an access log?
Answer: Print the address field and count it: `awk '{print $1}' access.log | sort | uniq -c | sort -rn | head`. The first sort is needed because `uniq` only merges lines that stand next to each other.

Question: How do you delete all files older than 30 days in a directory?
Answer: First run `find /path -type f -mtime +30 -print` and check the list. Then replace `-print` with `-delete`. I would add `-xdev`, and I would make sure that `-delete` stands at the end, because the tests are evaluated in order.

Question: What is the difference between `-exec cmd {} \;` and `-exec cmd {} +`?
Answer: With `\;` the command starts once for every file, which is slow for many files. With `+`, find puts as many names as possible into one call. The second needs a command that accepts several names.

## Environment variables, PATH and safe edits
A command works in your terminal, and the same command fails in a scheduled job. The usual reason is the **environment**: a list of names and values that every process carries and hands to its children.

### Variables and the environment

`name=value` sets a variable in the shell only. `export name=value` puts it into the environment, so programs that you start can see it. A child gets a copy. It can never change the variables of its parent.

```bash
color=blue
export SIZE=large
bash -c 'echo "color=[$color] SIZE=[$SIZE]"'
SIZE=small bash -c 'echo "for one command: $SIZE"'
echo "still $SIZE"
```

Output:
```text
color=[] SIZE=[large]
for one command: small
still large
```

`printenv` lists the environment. Common names are `HOME`, `USER`, `PATH`, `LANG` for language and formats, `TZ` for the time zone, and `EDITOR` for the editor that other tools open. `tr '\0' '\n' < /proc/PID/environ` shows the environment that another process was started with.

### PATH

When you type a name without a slash, the shell looks for a program in the directories listed in `PATH`, from left to right, and runs the first one it finds.

```bash
cd "$(mktemp -d)"
mkdir tools
printf '#!/bin/sh\necho "my own tool"\n' > tools/report
chmod +x tools/report
PATH="$PWD/tools:$PATH"
report
```

Output:
```text
my own tool
```

The first line of the small program, `#!/bin/sh`, tells the kernel which program should run the file. "command not found" means that no directory in `PATH` has the name. Check the spelling, check `echo "$PATH"`, and look for the file. Do not put a directory that others can write to into `PATH`, above all not for root.

### Start-up files

Where do you make a setting permanent? It depends on who reads it.

| File | Read by |
|---|---|
| `/etc/environment` | login sessions for all users, only `NAME=value` lines |
| `/etc/profile`, `/etc/profile.d/*.sh` | login shells of all users |
| `~/.profile` or `~/.bash_profile` | login shells of one user, for example over SSH |
| `~/.bashrc` | each interactive Bash of one user, for aliases and the prompt |

Services and cron jobs read **none** of these. A systemd service gets its variables from `Environment=` or `EnvironmentFile=` in its unit, and cron has its own short `PATH`. That is why absolute paths in jobs are a good habit. After you change `~/.bashrc`, open a new shell or run `source ~/.bashrc`.

### Editing files on a server

`nano file` is easy: the keys are shown at the bottom. `vi` or `vim` is available almost everywhere, so learn the minimum. It has modes: you start in normal mode, where keys are commands.

- `i` starts typing text, and Esc returns to normal mode.
- `/word` searches, `dd` deletes a line, `u` undoes.
- `:w` saves, `:q` leaves, `:wq` does both, and `:q!` leaves without saving.

For files that belong to root, `sudoedit /etc/hosts` is safer than `sudo vim`, because your editor and its plugins run with your own rights.

### A change you can take back

Most outages after a change have the same story: an edit, a restart, and no way back. Follow five steps.

1. Copy the file: `sudo cp -a sshd_config sshd_config.2026-01-12`. Better still, keep the settings in version control.
2. Change one thing, with a comment on why.
3. Compare: `diff -u old new`.
4. Let the program check its own file before you restart it.
5. Reload, then check that it works. Keep the old file until you are sure.

| Program | Check command |
|---|---|
| nginx | `nginx -t` |
| Apache | `apachectl configtest` |
| SSH server | `sshd -t` |
| sudo | `visudo -c` |
| systemd unit | `systemd-analyze verify file.service` |
| fstab | `findmnt --verify` |

Many programs read extra files from a directory that ends in `.d`, for example `/etc/sudoers.d` or `/etc/sysctl.d`. Put your settings there in a file of your own, and leave the main file as the package installed it. Then updates do not ask you which version to keep, and everyone can see what was changed on this machine.

### Exercise

A script works when you run it over SSH. From cron it logs `node: command not found`. `which node` prints `/usr/local/node/bin/node`. Why does it fail, and what are two ways to fix it?

### Solution

Your login shell adds `/usr/local/node/bin` to `PATH` in a start-up file. Cron does not read that file and has a short `PATH`. Either call the program with its full path in the script, or set `PATH=/usr/local/node/bin:/usr/bin:/bin` at the top of the script or of the crontab. The full path is clearer when only one program is concerned.

### Key points

- `export` makes a variable visible to child processes, and a child can never change its parent.
- The shell runs the first match in `PATH`, from left to right.
- Services and cron jobs do not read your shell's start-up files.
- Before a restart: copy, change, compare, let the program check its file.

### Questions

Question: What does `export` do?
Answer: It marks a shell variable so that it is copied into the environment of every program the shell starts from then on. Without it, only the shell itself can see the variable.

Question: A script works by hand but fails in cron. What are the first things you check?
Answer: The environment: cron has a short PATH and does not read the profile files. Then the working directory, which is the home directory, the user it runs as, and permissions. Redirecting the output to a log file shows the real error.

Question: How do you change the SSH server settings on a remote machine without losing access?
Answer: Save a copy, put the change into its own file in `sshd_config.d`, and run `sshd -t`. Then reload, keep the current session open, and test a new login in a second terminal. If it fails, the open session can restore the copy.

## Archives, compression and rsync
You need to move a directory tree to another server, or save it before a change. Copying thousands of small files one by one is slow and easily loses owners and permissions. An **archive** packs a tree into one file, and **compression** makes it smaller. On Linux these are two steps, often done by one command.

### tar

`tar` packs files with their names, modes, owners, times and links. Three actions matter: create (`-c`), extract (`-x`) and list (`-t`). `-f` names the archive.

```bash
cd "$(mktemp -d)"
mkdir -p shop/conf
echo "port=80" > shop/conf/app.ini
echo "hello" > shop/index.html
tar -czf shop.tar.gz shop
tar -tzf shop.tar.gz | sort
mkdir restore
tar -xzf shop.tar.gz -C restore
cat restore/shop/conf/app.ini
```

Output:
```text
shop/
shop/conf/
shop/conf/app.ini
shop/index.html
port=80
```

`-z` compresses with gzip. `-C` changes to another directory first. When reading, GNU tar finds out the compression by itself, so `tar -xf` is enough. `-v` prints each name.

Some habits:

- List an archive before you extract it. Some spill files into the current directory. Extract unknown archives into a new, empty directory.
- Store relative names. `tar -czf etc.tar.gz -C / etc` packs `etc/...`, which you can unpack anywhere.
- As root, `tar` restores owners by number. On another machine, the same number may be a different user.
- `--exclude='*.log'` leaves files out.

### Compression

| Tool | Ending | Character |
|---|---|---|
| `gzip` | `.gz` | known everywhere, fast, medium size |
| `xz` | `.xz` | small files, slow to compress |
| `zstd` | `.zst` | very fast in both directions, good size |
| `zip` | `.zip` | archive and compression in one, for exchange with other systems |

With `tar`, use `-z` for gzip, `-J` for xz and `--zstd` for zstd. Compression costs CPU time. Pictures, videos and existing archives do not get smaller, so do not compress them again.

### Checking what arrived

A **checksum** is a short number computed from all bytes of a file. If one bit changes, the checksum changes.

```bash
cd "$(mktemp -d)"
printf 'important data\n' > data.txt
sha256sum data.txt > data.sha256
sha256sum -c data.sha256
printf 'x' >> data.txt
sha256sum -c data.sha256 2> /dev/null
```

Output:
```text
data.txt: OK
data.txt: FAILED
```

Compare the checksum of a download with the one that the publisher shows. That finds damage. It protects against an attacker only if the checksum itself comes from a place that you trust.

### Copying between machines

`scp file sam@server.example.com:/srv/` copies over SSH. It always sends everything. `rsync` compares both sides and sends only what is different, so a second run is fast and a broken transfer can go on.

```bash
rsync -avz --partial site/ sam@server.example.com:/srv/site/
rsync -avn --delete site/ sam@server.example.com:/srv/site/
```

- `-a` keeps modes, times, links and, as root, owners. It also goes into directories.
- `-v` lists what is sent, and `-z` compresses on the way.
- `--delete` removes files on the target that no longer exist in the source, which makes an exact copy.
- `-n` only shows what would happen. Always use it before a run with `--delete`.

The slash at the end of the **source** changes the meaning. `site/` means the content of the directory. `site` without a slash means the directory itself, so you would get `/srv/site/site`. A wrong slash together with `--delete` can empty a server.

By default `rsync` decides by size and time whether a file changed. `-c` compares checksums, which is slower and sure.

### A tree over a pipe

`tar` can write to its output, and SSH can carry it. This moves a tree without a temporary file:

```bash
tar -C /srv -czf - shop | ssh sam@server.example.com 'tar -C /srv -xzf -'
```

The `-` stands for standard output on the left and standard input on the right.

### Exercise

Create a backup of `/etc` whose name contains today's date, readable only by root, and check that it can be read.

### Solution

```bash
umask 077
file="/root/etc-$(date +%F).tar.gz"
tar -czf "$file" -C / etc
tar -tzf "$file" > /dev/null && echo "archive is readable"
```

`/etc` contains secrets such as the password hashes, so the backup must be as private as the original. `umask 077` takes care of that from the first byte. `date +%F` prints a date such as `2026-01-12`, which sorts correctly by name.

### Key points

- `tar -czf` creates, `-tzf` lists and `-xzf` extracts, and `-C` chooses the directory.
- List an archive first, and extract unknown ones into an empty directory.
- `rsync` sends only differences, and a slash after the source means "the content of".
- Use `rsync -n` before any run with `--delete`.

### Questions

Question: What is the difference between tar and gzip?
Answer: tar joins many files into one stream and keeps names, modes, owners and links, but does not make it smaller. gzip compresses one stream and knows nothing about files. `tar -z` runs both, which gives a `.tar.gz`.

Question: Why use rsync and not scp for a large directory?
Answer: rsync compares source and target and sends only what changed, can continue after an interruption, keeps attributes with `-a` and can remove old files with `--delete`. scp copies everything each time.

Question: What does the trailing slash in `rsync -a site/ backup/` change?
Answer: With the slash, the content of `site` goes into `backup`. Without it, the directory itself is copied, and you get `backup/site`. With `--delete` the difference can remove files, so a dry run with `-n` comes first.
