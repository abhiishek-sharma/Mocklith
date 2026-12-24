---
title: Interview preparation
level: advanced
---

## How Linux is asked and how to answer
Linux questions come up in interviews for developers, for operations and for data engineers. Three kinds are common: short knowledge questions, "what happens when" questions, and situations. The interviewer wants to see an order in your thinking more than a list of options.

### The shape of a good answer

1. **Say it in one sentence.** "A zombie is a process that has ended but whose parent has not read its exit status."
2. **Give the consequence.** "So it uses no memory, and killing it does nothing."
3. **Say how you check it and what you do.** "I look for state Z in `ps`, find the parent and restart it."

If you do not know an option, say how you would find it: "I would look in the manual page of `ss` for the filter." That is honest, and it is how people really work. Never invent a flag.

### Topics that nearly always come up

| Topic | What to be able to explain |
|---|---|
| Permissions | three classes, numbers, `x` on directories, setuid, sticky, umask |
| Files | inode, hard and symbolic link, deleted but open file |
| Processes | fork and exec, states, zombie, orphan, parent |
| Signals | TERM and KILL, exit codes 137 and 143, HUP |
| systemd | start and enable, `After` and `Requires`, drop-in, `journalctl` |
| Memory | cache, available, swap, OOM killer |
| Load | what it counts, comparison with cores, state D |
| Disk | `df`, `du`, inodes, LVM, fstab |
| Network | refused and timeout, `ss`, routes, DNS path |
| SSH | keys, host keys, tunnels, modes |
| Containers | namespaces, cgroups, shared kernel |
| Shell | redirection, pipes, exit status, `find`, `grep`, `awk` |

Speak about each line for one minute without notes. Where you stop, go back to the lesson.

### A classic: what happens when you run ls

A strong answer walks through the layers and stops when the interviewer wants more:

The terminal passes the keys to the shell. The shell splits the line into words, expands patterns and variables, and checks whether `ls` is an alias, a function or a builtin. It is not, so the shell searches the directories in `PATH`. It creates a child with fork. The child calls exec on `/usr/bin/ls`. The kernel loads the program and the dynamic loader, which adds the C library. `ls` opens the directory with a system call, reads the entries, and asks for the details of each inode if `-l` is used. It writes to descriptor 1, which is the terminal. Then it exits. The shell was waiting, reads the exit status, and prints the prompt.

The same method fits "what happens when you open a web page" and "what happens when the machine boots".

### Tasks on the command line

You may get a text file and a question. Say your plan before you type. These patterns cover most tasks:

```bash
cd "$(mktemp -d)"
cat > app.log <<'LOG'
2026-01-12T10:00:01 INFO login user=ana
2026-01-12T10:00:05 ERROR payment user=ben
2026-01-12T10:01:09 ERROR payment user=ana
2026-01-12T10:01:30 INFO logout user=ana
2026-01-12T10:02:11 ERROR stock user=ben
LOG
echo "errors by minute"
grep ERROR app.log | cut -c1-16 | sort | uniq -c
echo "errors by user"
awk '/ERROR/ { split($4, part, "="); n[part[2]]++ }
     END { for (u in n) print n[u], u }' app.log | sort -rn
echo "last error"
grep ERROR app.log | tail -n 1 | awk '{ print $3 }'
```

Output:
```text
errors by minute
      1 2026-01-12T10:00
      1 2026-01-12T10:01
      1 2026-01-12T10:02
errors by user
2 ben
1 ana
last error
stock
```

Cutting the time to the minute groups the lines. `split` takes the name after the equals sign. The final `sort` is needed because `awk` returns the keys in no fixed order.

### Answers that cost points

- `chmod 777` as a solution for a permission problem.
- `kill -9` as the first step.
- "I would restart the server" without looking first. A restart destroys the evidence.
- Turning off SELinux or the firewall and leaving it off.
- Stopping when the symptom is gone, without a word on the cause.

And one that wins points: before a risky command, say what could go wrong and how you would go back.

### Key points

- Answer in one sentence, then the consequence, then how you check it.
- For "what happens when", walk through the layers in order.
- Say your plan before you type a command, and admit what you would look up.
- Always finish with the cause and with how it will not happen again.

### Questions

Question: What is the difference between a process and a thread?
Answer: A process has its own address space, open files and PID. Threads belong to one process and share its memory and files, but each has its own stack and is scheduled on its own. Sharing makes communication cheap, and it means that a fault in one thread can bring down the whole process.

Question: Explain the permission 4755.
Answer: 755 gives the owner all rights and everyone else read and execute. The leading 4 is the setuid bit, so the program runs with the rights of the file's owner. If root owns it, every user runs it as root, which is why such programs must be few and careful.

Question: What does `2>&1` mean, and why does its position matter?
Answer: It sends standard error to the place where standard output points at that moment. The shell works from left to right, so `> file 2>&1` puts both into the file, while `2>&1 > file` leaves the errors on the terminal.

Question: How do you find all files over 100 MB that were changed in the last day?
Answer: `find / -xdev -type f -size +100M -mtime -1`. `-xdev` stays on one file system. With `-printf '%s %p\n' | sort -n` I would order them by size.

## Longer scenarios with full answers
In a scenario, the interviewer describes a situation and plays the machine: you say what you would run, and they tell you the result. Think aloud, go from the general to the special, and say what each result excludes. Here are six typical ones. Cover the answer, and try each for five minutes first.

### Scenario 1: the site is slow since this morning

First ask: slow for all or for some, for all pages or one, since when exactly, and what was changed? Then look at the machine: `uptime`, `dmesg`, `vmstat 1`. Suppose `wa` is at 60 and `b` at 15, so tasks wait for the disk. `iostat -xz 1` shows one disk with waiting times of 80 ms. `iotop -oPa` shows the database as the reader. In the database, the list of running queries shows a report without an index that began at 8:00. Stop the report, and the site is fast again. Then the lasting part: add the index, run reports on a replica, and set an alarm on the waiting time.

The point is the chain: resource, process, query, cause. Each step was decided by a number.

### Scenario 2: a cron job works by hand, but not at night

List the differences: environment, `PATH`, working directory, user, rights, and the time itself. Then make the failure visible: send the output to a file with `>> /var/log/job.log 2>&1`, and add `set -x` for one night, or start it with an empty environment now: `env -i HOME="$HOME" PATH=/usr/bin:/bin /bin/sh -c '/srv/job.sh'`. This usually shows a missing command or a variable that the profile sets. Also check for an unescaped `%` in the crontab, and whether another job locks the same data at night.

### Scenario 3: memory grows until the service is killed

Confirm it with the kernel log. Then ask whether it is a leak or simply too much. Record the RSS every minute, and compare it with the number of requests. If the memory grows with the load and falls again, the limit or the number of workers is wrong. If it only grows, it is a leak: take two heap snapshots with the tool of the language and compare them. As a first aid, set `MemoryMax` and `Restart=on-failure`, so the service hurts only itself. Say clearly that this is a bandage.

### Scenario 4: somebody ran chmod -R 777 on /etc

Do not just "set everything back to 644". The files there have different modes, and SSH refuses keys that are too open, while `sudo` refuses to work when `sudoers` may be written by all. Keep a root shell open. The package database knows the original modes: `rpm --setperms -a` on Red Hat does most of the work. On Debian, reinstall the packages concerned, or compare with an equal server: collect the modes with `find /etc -printf '%m %p\n'` there and apply them here. Treat all secrets in `/etc` as seen, and exchange the keys. The best answer ends with: "I would rather build the server new from code, and that is why I have it."

### Scenario 5: ten servers, and one behaves differently

Same symptoms on nine, another on one: look for the difference and not for the fault. Compare versions of packages (`dpkg -l` or `rpm -qa`, sorted, with `diff`), the settings in `/etc`, `sysctl -a`, the kernel, the hardware or type of machine, the time, and the traffic it gets. Take the machine out of the load balancer first, so that users are safe and you can test in peace. If it was changed by hand once, replace it.

### Scenario 6: you locked yourself out

You reloaded the firewall, and the SSH connection is gone. Ways back, from simple to costly: another open session, the console of the provider or a remote management card, a scheduled job that removes the rules, a restart if the rules were not yet permanent, and at last the disk attached to another machine or a rescue system. Then say how you avoid it: a check of the syntax, a timer that goes back by itself, a second session for the test, and rules that come from a reviewed file.

### Questions you should ask

At the end, you are asked for your questions. Good ones show experience: How do you deploy a change to all servers? How do you notice a fault, and who is called at night? How long would it take to build a lost server again? When was the last test of a restore?

### Exercise

The interviewer says: "Users report error 502 from time to time, perhaps one request in fifty. nginx passes requests to an application on the same machine." Write down your steps.

### Solution

A 502 means that nginx works and got no valid answer from the application. First the nginx error log at the time of a failure: "connection refused", "connection reset by peer" or "no live upstreams" lead to different causes.

Then `systemctl status` and `journalctl -u app`: does the application restart now and then? `NRestarts` in `systemctl show app` tells you. If it does, look for the reason: OOM killer, a crash, a limit of requests per worker.

If it never restarts, look at the connection: is the listen queue full (`ss -ltn`, `ListenOverflows`)? Does the application close idle connections earlier than nginx does? Then nginx sometimes sends a request into a connection that was just closed. The cure is a longer idle time in the application than in nginx. "From time to time" also fits one sick worker out of many, which the process id in the application's log would show.

### Key points

- Ask about time, scope and changes before you run anything.
- Go from resource to process to cause, and say what each result excludes.
- First make users safe, then search, then fix the cause and add an alarm.
- When one of many machines differs, compare it with a healthy one.

### Questions

Question: A user says "the server is down". What do you ask and check first?
Answer: I ask what exactly fails, for whom, since when, and what changed. Then I test from outside in layers: name, connection to the port, HTTP answer. If the server answers, I look at the service and its log. If it does not, I go to the console and check the network from the bottom up.

Question: `rm -rf` ran in the wrong directory on a production server. What do you do?
Answer: Stop writing to that file system at once, and stop the services that use it. If a process still has deleted files open, they can be copied from `/proc/PID/fd`. Then restore from the backup into another place, compare and move back. Afterwards I look at why such a command was possible and change that.

Question: You must update the kernel on 200 servers without an outage. How?
Answer: In groups behind the load balancer. I test the update on a few machines first, then for each group: take it out, drain connections, update, reboot, check health, put it back. A failed check stops the roll-out. The old kernel stays installed as a way back.

Question: How do you find out what changed on a server in the last two days?
Answer: The package history, `find /etc -mtime -2 -type f`, the sudo entries in the journal, `last` for logins, the history of deployments, and the version control of the settings. The times are then compared with the start of the problem.
