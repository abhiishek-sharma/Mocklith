---
title: The basics
level: basic
---

## Reading file permissions
Every file has an owner, a group and three sets of permissions: for the owner, for the group and for everyone else. Each set can allow read (4), write (2) and execute (1), so `640` means the owner reads and writes, the group reads, and others get nothing. On a directory the letters mean something else. Read lists the names, execute lets you enter it and reach files inside, and write together with execute lets you add and delete entries. That is why you can delete a file you do not own if you can write to its directory, unless the sticky bit is set, as it is on `/tmp`. Avoid `777` as a quick fix, since it lets every account change the file.

```bash
mkdir demo
touch demo/report.txt
chmod 640 demo/report.txt
stat -c '%A %a %n' demo/report.txt
chmod u+x,g-r demo/report.txt
stat -c '%A %a %n' demo/report.txt
```

Output:
```text
-rw-r----- 640 demo/report.txt
-rwx------ 700 demo/report.txt
```

### Key points

- Check the directories on the path, because you need execute permission on each one to reach the file inside.

### Questions

Question: You can read a file's permissions as rw for you, but opening it says "Permission denied". What else must you check?
Answer: Check the directories on the path, because you need execute permission on each one to reach the file inside. Without it the file's own permissions do not help.

## Processes and signals
A process is a running program with an id called a PID. You control it by sending signals. SIGTERM, the default of `kill`, asks a process to stop, and the program can catch it, finish its work and clean up. SIGKILL, sent by `kill -9`, is carried out by the kernel, and the program never gets a chance to react. Use SIGTERM first and wait. SIGKILL can leave half-written files, stale lock files and lost data. Many services also treat SIGHUP as "read your settings again", but that is a choice each program makes.

```bash
worker() {
  trap 'echo "cleaning up"; exit 0' TERM
  while true; do sleep 0.1; done
}
worker &
pid=$!
sleep 0.5
kill "$pid"
wait "$pid"
echo "exit code $?"
```

Output:
```text
cleaning up
exit code 0
```

### Key points

- Plain kill sends SIGTERM, which the program can catch to finish its work, close files and remove locks.

### Questions

Question: Why should you try plain kill before kill -9?
Answer: Plain kill sends SIGTERM, which the program can catch to finish its work, close files and remove locks. SIGKILL ends it at once with no cleanup, which can leave damaged files or stale locks.

## Pipes and redirection
Each program has standard input, standard output and standard error. A pipe sends the output of one program into the input of the next, so small tools combine into a useful one. `>` writes output to a file and replaces it, `>>` adds to the end, and `2>` handles errors. Order matters: `> all.log 2>&1` puts both in the file, while `2>&1 > all.log` still sends errors to the screen. A pipeline returns the exit code of its last command, so earlier failures can stay hidden. In scripts, `set -o pipefail` makes them count.

```bash
printf '%s\n' "/home 200" "/pay 500" "/pay 500" "/home 200" "/pay 500" > access.log
awk '$2 == 500 { print $1 }' access.log | sort | uniq -c | awk '{ print $2, $1 }'
false | true
echo "without pipefail: $?"
set -o pipefail
false | true
echo "with pipefail: $?"
```

Output:
```text
/pay 3
without pipefail: 0
with pipefail: 1
```

### Key points

- A pipeline returns the exit code of the last command, and gzip succeeded with whatever input it got.

### Questions

Question: A nightly script pipes a database dump into gzip. The dump failed, but the script reported success. Why, and how do you fix it?
Answer: A pipeline returns the exit code of the last command, and gzip succeeded with whatever input it got. Set pipefail in the script so that a failure of any command makes the whole pipeline fail.

## Users, groups and sudo
Linux gives each person and each service its own account, so rights and logs stay separate. Root can do almost anything, so do not work as root all day. `sudo` runs one command with more rights and records who ran it. Give rights through groups rather than one person at a time. Two traps are common. `usermod -G docker sam` replaces all of Sam's extra groups, so add `-a` to append. Group changes also apply only to new login sessions. Edit sudo rules with `visudo`, which checks the syntax, because a broken rules file can lock everyone out of sudo.

```bash
sudo useradd --create-home --shell /bin/bash sam
sudo usermod -aG adm sam
id sam
sudo visudo -f /etc/sudoers.d/deploy
sudo -l -U sam
```

### Key points

- Without the -a option, usermod -G replaces the whole list of extra groups, so Sam was removed from the group that grants sudo.

### Questions

Question: You ran usermod -G docker sam, and now Sam cannot use sudo. What happened?
Answer: Without the -a option, usermod -G replaces the whole list of extra groups, so Sam was removed from the group that grants sudo. Add the missing groups back with -aG and let Sam log in again.
