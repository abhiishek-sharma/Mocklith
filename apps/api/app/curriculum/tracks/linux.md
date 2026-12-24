---
title: Linux administration
group: devops
summary: Run Linux servers with confidence, from file permissions to finding what makes a machine slow.
aliases: Linux, Linux admin, Unix administration, Ubuntu, Debian, RHEL, Red Hat Enterprise Linux, CentOS, systemd
---

# Basic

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

Question: You ran usermod -G docker sam, and now Sam cannot use sudo. What happened?
Answer: Without the -a option, usermod -G replaces the whole list of extra groups, so Sam was removed from the group that grants sudo. Add the missing groups back with -aG and let Sam log in again.

# Intermediate

## Running a service with systemd
systemd starts services at boot, restarts them after a crash and collects their logs. You describe a service in a unit file. `systemctl start` runs it now, and `enable` makes it start at boot. These are separate, and forgetting `enable` is a classic reason a service is missing after a reboot. After you edit a unit, run `systemctl daemon-reload`. `After=` only sets the order and does not start the other unit. `Wants=` or `Requires=` does that. When something fails, read `systemctl status` and then `journalctl -u` for the full log.

```ini
[Unit]
Description=Orders API
After=network-online.target
Wants=network-online.target

[Service]
User=orders
WorkingDirectory=/srv/orders
ExecStart=/srv/orders/bin/api --port 8000
Restart=on-failure
RestartSec=2

[Install]
WantedBy=multi-user.target
```

Question: A service works after you start it by hand but is gone after a reboot. What is the usual reason, and how do you fix it?
Answer: It was started but never enabled, and starting only affects the current run. Run systemctl enable for the unit, with --now if it should also start right away.

## When the disk is full
Start with `df -h` to see which file system is full, then use `du` to find the large folders on it. If `df` shows free space but writes still fail with "No space left on device", check `df -i`. Every file needs an inode, and millions of tiny files can use them all. If `df` says full but `du` finds little, a process probably still holds a deleted file open. The space returns only when that process closes the file, so restart it or make it reopen its logs. Large logs without rotation are a common cause, so check that logrotate and the journal have limits.

```bash
df -h
df -i
sudo du -xh --max-depth=1 /var | sort -h
sudo lsof +L1
sudo journalctl --vacuum-size=500M
```

Question: You deleted a 40 GB log file, but df still shows the disk as full. Why?
Answer: A running process still has the file open, so the kernel keeps its data until the last open handle is closed. Find the process with lsof +L1 and restart it or make it reopen its log file.

## Tracing a network problem in layers
When "the site is down", test one layer at a time. Is the process listening? `ss -ltnp` shows ports and the address each one is bound to. Does the name resolve? Use `getent hosts`, which follows the same rules as most programs, while `dig` asks DNS directly and skips `/etc/hosts`. Can you connect? Try `curl -v`. The kind of failure is a clue. "Connection refused" usually means the host answered but nothing listens on that port. A timeout more often means that packets are dropped, for example by a firewall or a wrong route.

```bash
ss -ltnp
getent hosts api.example.com
dig +short api.example.com
ip route get 192.0.2.10
curl -v --connect-timeout 5 https://api.example.com/health
```

Question: What does "connection refused" usually tell you that a timeout does not?
Answer: Refused means a reply came back, so the host is reachable but nothing accepts connections on that port. A timeout means no reply came, which points to a firewall that drops packets, a routing problem or a host that is down.

## Safe remote access with SSH keys
SSH can log you in with a key pair instead of a password. The private key stays on your computer, and the server keeps only the public key in `authorized_keys`. Protect the private key with a passphrase and mode `600`, since SSH refuses a private key that others can read. Then turn off password login on the server, so guessing passwords is useless, and turn off direct root login. Test the settings with `sshd -t`, and keep your current session open while you try a second login. Otherwise one typing error can lock you out. A host key warning means the server is not the one you met before, so find out why before you accept it.

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_work
ssh-copy-id -i ~/.ssh/id_work.pub sam@server.example.com
printf 'PasswordAuthentication no\nPermitRootLogin no\n' |
  sudo tee /etc/ssh/sshd_config.d/00-hardening.conf
# The service is named sshd on Red Hat systems.
sudo sshd -t && sudo systemctl reload ssh
```

Question: You are about to turn off password login on a remote server. What do you do to avoid locking yourself out?
Answer: First confirm that key login works, then check the new settings with sshd -t before reloading. Keep the current session open and test a new login in a second terminal, so you can still undo the change.

# Advanced

## What load average really counts
Load average is the average number of tasks that are running, waiting for a CPU, or blocked in uninterruptible sleep, which on Linux is mostly disk or network file system waits. So a load of 16 on an 8 core machine does not prove a CPU problem. Compare the load with the core count from `nproc`, then look at `vmstat`. A high `r` column means tasks wait for a CPU, and a high `b` column means tasks are blocked. If CPU use is low and the load is high, look at the disks with `iostat -x`. Pressure files under `/proc/pressure` show how much time tasks lost while waiting for CPU, memory or IO.

```bash
uptime
nproc
vmstat 1 5
iostat -x 1 3
cat /proc/pressure/io
```

Question: Load average is far above the number of cores, but the CPUs are mostly idle. How is that possible, and where do you look next?
Answer: Linux also counts tasks in uninterruptible sleep, so many tasks stuck on slow storage raise the load without using CPU. Check the blocked column in vmstat, disk latency in iostat and any network file systems.

## Page cache, swap and the OOM killer
Linux uses spare memory to cache file data, so a small "free" number is normal. Look at "available", which estimates how much memory programs can still get without swapping. When memory runs out, the kernel first gives back cache and moves idle pages to swap. If that is not enough, the OOM killer ends a process, usually one that uses a lot of memory. The victim may not be the one that leaked. A container or service with its own memory limit can also be killed while the host has plenty left. Constant swapping in and out is worse than some swap being in use, so watch the `si` and `so` columns in `vmstat`.

```bash
free -h
vmstat 1 5
journalctl -k | grep -i "out of memory"
systemctl show orders -p MemoryCurrent -p MemoryMax
```

Question: A monitoring tool warns that only 200 MB of memory is free, although the server is fast. Is this a problem?
Answer: Not by itself. Linux fills unused memory with file cache that it can give back quickly, so check the available value instead. It is a problem when available is low, the server swaps all the time or the OOM killer has run.

## Finding out why a process hangs
A stuck process is waiting for something, and the kernel can tell you what. Look at its state first. `S` means it sleeps and can be woken by a signal. `D` means it is in uninterruptible sleep inside the kernel, often on storage, and usually even SIGKILL has no effect until that wait ends. `Z` is a zombie: it has exited, but its parent has not collected the result, so you must fix or restart the parent. `strace -p` shows the system call a process is waiting in, and `lsof -p` shows its open files and sockets. `strace` can slow a busy process a lot, so use it briefly in production.

```bash
ps -o pid,ppid,stat,wchan:20,cmd -p "$PID"
sudo strace -f -tt -p "$PID"
sudo lsof -p "$PID"
sudo cat "/proc/$PID/stack"
```

Question: kill -9 has no effect on a process. Name two states that explain this and what you do in each case.
Answer: In state D it is stuck inside the kernel, often on storage, so fix the disk or mount it waits for. In state Z it is already dead, and only its parent can remove the entry, so fix or restart the parent.

## The boot sequence and how to recover it
Boot happens in stages, and knowing them tells you where it stopped. The firmware starts the boot loader, usually GRUB. GRUB loads a kernel and an initramfs, a small temporary file system with the drivers needed to reach the real disk. The kernel mounts the root file system and starts systemd, which starts everything else. A bad line in `/etc/fstab` is a frequent cause of a server that stops in emergency mode. Run `mount -a` after each edit, and add `nofail` for disks that are not essential. If a new kernel fails, choose the older one in the GRUB menu, and read the log of the failed boot later.

```bash
sudo findmnt --verify
sudo mount -a
systemctl --failed
journalctl -b -1 -p err
systemd-analyze blame
```

Question: You added a data disk to /etc/fstab and the server no longer boots normally. What went wrong, and how do you avoid it next time?
Answer: systemd treats the mount as required, so an entry with an error or a missing disk sends the system to emergency mode, where you can correct the line from the console. Next time test with findmnt --verify and mount -a before rebooting, and use nofail for disks that are not essential.
