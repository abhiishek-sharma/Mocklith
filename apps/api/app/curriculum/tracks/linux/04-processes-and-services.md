---
title: Processes, signals and services
level: intermediate
---

## Processes and the process tree
A program is a file on the disk. A **process** is a running instance of it, with its own memory, open files and a number, the **PID**. When a server is slow or a service hangs, you look at processes first: what runs, who started it, and what is it waiting for?

### How a process is born

A process creates another one in two steps. With **fork**, it makes a copy of itself. With **exec**, the copy replaces its program by another one. That is what your shell does for each command: it forks, the child becomes `ls`, and the shell waits for it to end. So every process has a parent, and all of them form a tree. At the top is PID 1, on most distributions **systemd**.

When a process ends, it leaves a number, the exit status, for its parent. Until the parent has read it, the entry stays in the process table as a **zombie**. If the parent ends first, the child is adopted by PID 1 or by another process that has asked for this role.

### Looking at processes

```bash
ps aux
ps -ef --forest
ps -C nginx -o pid,ppid,user,stat,etime,cmd
pgrep -a -u orders
pstree -p 1
```

`ps aux` shows all processes with their use of CPU and memory. `--forest` draws the tree. `-o` chooses the columns, where `ppid` is the parent and `etime` is how long the process runs. `pgrep -a` finds processes by name or user and prints the command line.

| Column | Meaning |
|---|---|
| `%CPU` | share of one CPU core, on average since the start in `ps`, just now in `top` |
| `VSZ` | address space that was reserved, often much larger than what is used |
| `RSS` | memory really present in RAM, including pages shared with others |
| `STAT` | state, see below |
| `TIME` | CPU time used so far, not the time since the start |

### States

| Letter | State |
|---|---|
| `R` | running, or ready and waiting for a CPU |
| `S` | sleeping until something happens, can be woken by a signal |
| `D` | sleeping inside the kernel and not interruptible, often waiting for a disk or network storage |
| `T` | stopped, for example with Ctrl+Z |
| `Z` | zombie: ended, but the parent has not read the result |

Most processes are in `S` nearly all the time, and that is healthy. Further letters give details: `s` leads a session, `l` has several threads, `+` runs in the foreground, `<` and `N` have a changed priority.

A zombie uses no memory and no CPU, only a line in the table. You cannot kill it, because it is dead already. The parent has the bug. Thousands of zombies can use up all PIDs, and then no new process can start.

### top

`top` updates every few seconds. Press `P` to sort by CPU, `M` by memory, `1` to see each core, `c` for full command lines, `k` to send a signal and `q` to leave. A process at 300% uses three cores. `htop` shows the same with more comfort, when it is installed.

### /proc: the source of all this

The kernel shows each process as a directory under `/proc`. `ps` and `top` only read these files, and so can you.

```bash
sleep 30 &
pid=$!
tr '\0' ' ' < "/proc/$pid/cmdline"
echo
grep -E '^(Name|Threads)' "/proc/$pid/status"
kill "$pid"
```

Output:
```text
sleep 30 
Name:	sleep
Threads:	1
```

`$!` is the PID of the last background process. Other useful entries are `cwd`, a link to the working directory, `exe`, a link to the program file, `fd/`, all open files, `environ`, the environment, and `limits`. If the program was replaced on disk by an update, `exe` ends in `(deleted)`, so the old version still runs and needs a restart.

### Threads

A process can have several **threads**, which share its memory. The kernel schedules threads one by one. `ps -eLf` and `top -H` show them. That helps when one thread of a program is busy and the rest idle.

### Exercise

A monitoring system reports 400 zombies. How do you find the process that is responsible, and what do you do?

### Solution

```bash
ps -eo ppid,stat | awk '$2 ~ /^Z/ { print $1 }' | sort | uniq -c | sort -rn
```

This counts zombies by their parent. Look at the PID with the most: `ps -fp PID`. Its program does not collect the results of its children. Restart it: when it is gone, PID 1 adopts the zombies and clears them. Then report the bug, because they will come back.

### Key points

- A process is created with fork and exec, and each one has a parent up to PID 1.
- `S` is normal sleep, `D` is a wait inside the kernel, and `Z` is a dead process that its parent has not collected.
- `RSS` is memory in RAM, and `VSZ` is only reserved address space.
- `/proc/PID` shows the command line, open files, directory and limits of a process.

### Questions

Question: What is a zombie process, and how do you get rid of it?
Answer: It is a process that has ended but whose parent has not read its exit status, so only an entry in the process table is left. You cannot kill it. The parent must call wait, or the parent must end, and then PID 1 collects the zombie.

Question: What happens when you type `ls` in a shell?
Answer: The shell finds the program through PATH and forks a child. The child replaces itself with `ls` by exec and writes to the inherited standard output. The shell waits for the child, reads its exit status and shows the prompt again.

Question: A process is in state D. What does that tell you?
Answer: It waits inside the kernel for something that cannot be interrupted, usually disk or network storage. Even SIGKILL takes effect only when that wait ends. I would look at the storage or mount that it uses and not at the process.

Question: What is the difference between VSZ and RSS?
Answer: VSZ is the address space the process has reserved, including parts never used and files that are only mapped. RSS is what is in physical memory now. RSS counts shared libraries for every process that uses them, so adding up RSS gives too much.

## Signals and ending a process
You need to stop a program, or tell a service to read its settings again. The kernel offers **signals** for this: small numbered messages from one process to another.

### The signals to know

| Signal | Number | Meaning |
|---|---|---|
| `SIGTERM` | 15 | please end, the default of `kill` |
| `SIGKILL` | 9 | ended by the kernel, cannot be caught |
| `SIGINT` | 2 | sent by Ctrl+C |
| `SIGHUP` | 1 | terminal closed, by habit also "read your settings again" |
| `SIGQUIT` | 3 | sent by `Ctrl+\`, ends with a memory dump |
| `SIGSTOP`, `SIGCONT` | 19, 18 | pause and continue, a stop cannot be caught |
| `SIGCHLD` | 17 | a child has ended |
| `SIGSEGV` | 11 | the program used memory that is not its own |
| `SIGPIPE` | 13 | wrote into a pipe that nobody reads |

A program can install a **handler** for most signals: its own code that runs when the signal arrives. Without a handler, the default action happens, and for most signals that is the end of the process. `SIGKILL` and `SIGSTOP` never reach the program. The kernel acts alone.

### Asking and forcing

`kill PID` sends `SIGTERM`. A good service then stops taking new work, finishes what it has, writes its data and exits.

```bash
worker() {
  trap 'echo "saving work"; exit 0' TERM
  while true; do sleep 0.1; done
}
worker &
pid=$!
sleep 0.5
kill "$pid"
wait "$pid"
echo "exit status $?"

sleep 60 &
kill -KILL $!
wait $! 2> /dev/null
echo "exit status $?"
```

Output:
```text
saving work
exit status 0
exit status 137
```

`trap` installs a handler in the shell. The first process ended in order and could save its work. The second was removed at once. An exit status of 128 plus a number means "ended by this signal": 137 is 128 + 9, and 143 is 128 + 15. Learn these two. They appear in logs, in containers and in interviews. A 137 often means that the kernel ended the process because memory ran out.

After `SIGKILL` there is no cleanup. Lock files stay, half-written files stay, clients get no answer. So send `SIGTERM` first, wait some seconds, and use `SIGKILL` only if nothing happens. `systemctl stop` does exactly that: it waits 90 seconds by default, then forces.

### Tools

- `kill -l` lists all signals, and `kill -HUP 4711` sends a chosen one.
- `pkill -u sam -f backup.py` sends a signal to all processes that match. `-f` compares the whole command line. Run `pgrep -af backup.py` first, because a short pattern may match more than you want.
- `killall nginx` works by exact name.
- `kill -0 PID` sends nothing and only tests whether the process exists and whether you may signal it.
- `timeout 30 command` ends a command that takes too long. Its status is then 124.

You may signal your own processes, and root may signal all. A negative number addresses a whole **process group**, for example a pipeline: `kill -TERM -- -4711`.

### When a signal does nothing

1. The program has a handler that ignores it or takes long. Wait, look at its log, then use `SIGKILL`.
2. The state is `D`: it waits inside the kernel. The signal is noted and acts when the wait is over. Repair the storage.
3. The state is `Z`: it is already dead. Deal with the parent.
4. It is PID 1 of a container. The kernel protects PID 1 from signals for which it has no handler. That is why `docker stop` on a program without a handler takes ten seconds and ends in a kill.
5. The process ends, and a manager starts it again. Use `systemctl stop`.

### Exercise

A colleague writes a stop script with only `pkill -9 -f java`. Name three problems and write a better version for a service with its PID in `/run/shop.pid`.

### Solution

The script gives the program no chance to save data. It hits every Java program on the machine. And it does not check whether anything ended.

```bash
pid=$(cat /run/shop.pid)
kill "$pid"
for _ in $(seq 30); do
  kill -0 "$pid" 2> /dev/null || exit 0
  sleep 1
done
echo "still running after 30 seconds, forcing" >&2
kill -KILL "$pid"
```

It asks first, checks once a second whether the process is gone, and forces it only after 30 seconds. A systemd unit does all this for you, and does it better, because a PID file can be old and point at another process.

### Key points

- `kill` sends `SIGTERM`, which a program can catch to finish and clean up.
- `SIGKILL` cannot be caught, and leaves locks and half-written files behind.
- Exit status 128 + n means "ended by signal n": 137 is `SIGKILL`, 143 is `SIGTERM`.
- A process in state `D` or `Z` does not react to signals, for different reasons.

### Questions

Question: What is the difference between SIGTERM and SIGKILL?
Answer: SIGTERM is a request. The program can catch it, finish its work and exit cleanly. SIGKILL is carried out by the kernel without telling the program, so nothing is cleaned up. I send SIGTERM first and SIGKILL only after a waiting time.

Question: A container exits with code 137. What does that tell you?
Answer: 137 is 128 plus 9, so the process was ended by SIGKILL. Typical reasons are the memory limit, where the kernel's OOM killer ends it, or a stop command whose waiting time ran out. The kernel log and the container's state show which.

Question: What does SIGHUP do?
Answer: Originally it told a process that its terminal was closed, and the default action is to end. Many services have no terminal and use it as "read your settings again" or "open your log files again". That is a habit and not a rule, so check the documentation of the service.

Question: `kill -9` has no effect. What are the likely reasons?
Answer: The process waits inside the kernel in state D, so the signal acts only when that wait ends, or it is a zombie that is already dead. It is also possible that it ended and a service manager started a new one, which you see by a different PID.

## Jobs, terminals and priorities
You start a long import over SSH, the connection breaks, and the import is gone. To understand why, and how to avoid it, you need to know how processes belong to a terminal.

### Foreground and background

A command normally runs in the **foreground**: it receives your keys, and the shell waits for it. With `&` at the end, it runs in the **background**.

```bash
sleep 0.3 &
sleep 0.1 &
jobs -r | wc -l
wait
jobs -r | wc -l
echo "both have ended"
```

Output:
```text
2
0
both have ended
```

`jobs` lists the background jobs of this shell. `wait` waits until all have ended. In an interactive shell, Ctrl+Z pauses the running program, `bg` lets it go on in the background, and `fg` brings it back. `%1` names job number 1, as in `kill %1`.

### What a closed connection does

Each login has a **session** with a terminal. When the connection ends, the kernel sends `SIGHUP` to the session's leader, your shell, and an interactive Bash passes it to its jobs. By default, that ends them.

- `nohup ./import.sh > import.log 2>&1 &` starts a program that ignores `SIGHUP`.
- `disown -h %1` tells Bash not to pass the signal to a job that already runs.
- `setsid command` starts it in a new session without your terminal.
- `tmux` keeps a whole terminal alive on the server.

`tmux` is the best choice for work by hand. Start it with `tmux new -s import`, run your command, and press Ctrl+B and then D to detach. After a new login, `tmux attach -t import` brings back the same screen. Several people can even attach to one session.

For anything that should run regularly or always, do not use these tools. Write a systemd service. For one long command, `systemd-run` does it without a file:

```bash
sudo systemd-run --unit=import --uid=orders /srv/orders/import.sh
journalctl -u import -f
```

The command then runs under systemd, with a log and a status, and does not belong to your session.

> On some systems, systemd ends all processes of a user at logout, even those started with `nohup`. `loginctl enable-linger sam` allows a user's services to keep running without a login.

### Priorities

When more processes want the CPU than there are cores, the kernel shares the time. The **nice** value shifts the shares. It goes from -20 (gets more) to 19 (gets less), and the normal value is 0. The name is a hint: a nice process lets others go first.

```bash
nice -n 10 tar -czf /backup/home.tar.gz /home
sudo renice -n 5 -p 4711
ionice -c 3 -p 4711
```

A normal user may only make processes nicer. Only root may use negative values. Nice changes nothing when the CPU is free: a process at 19 still gets everything that others leave. `ionice` does the same for disk access, but only some I/O schedulers in the kernel respect it. `-c 3` means "only when nobody else needs the disk".

There are also real-time classes, set with `chrt`. A process in such a class runs before all normal ones, and a bug in it can block a core. Leave them to special cases such as audio.

For services there is something better than nice: limits and weights in the unit file, such as `CPUWeight=` and `MemoryMax=`. They act on the whole service with all its children. A later chapter shows them.

### Exercise

You have started `./reindex.sh` over SSH in the foreground. It will take two more hours, and you must go. `tmux` was not used. Rescue the job without starting again.

### Solution

1. Press Ctrl+Z. The script pauses.
2. Type `bg`. It continues in the background.
3. Type `disown -h %1`. Bash will not send it `SIGHUP`.
4. Log out.

The output still goes to the old terminal, and after the logout, writing to it fails, which can end a script that prints a lot. If the output matters, or the script prints much, it is better to start it again inside `tmux` or with `systemd-run`.

### Key points

- `&` starts a job in the background, and Ctrl+Z with `bg` moves a running one there.
- At the end of a session, jobs receive `SIGHUP`, and `nohup`, `disown` and `tmux` protect against it.
- Nice values go from -20 to 19, and a higher number means a smaller share of a busy CPU.
- Work that must always run belongs in a systemd service, not in a terminal.

### Questions

Question: How do you keep a long command running after you close your SSH session?
Answer: For work by hand, I start it inside tmux and detach, so I can come back to the same screen. `nohup command > log 2>&1 &` is the simple version. For something regular or important, I use a systemd unit or `systemd-run`, which adds logs and a status.

Question: What does a nice value of 19 do on an idle machine?
Answer: Nothing noticeable. Nice only decides how CPU time is shared when processes compete. If no one else needs the CPU, the process gets all of it.

Question: Why does closing a terminal end the programs in it?
Answer: The kernel sends SIGHUP to the shell that leads the session, and an interactive Bash passes it to its jobs. The default action of SIGHUP is to end the process, unless it ignores or handles the signal.

## Managing services with systemctl
On most distributions, **systemd** is the first process. It starts everything else at boot, starts services again when they crash, collects their output and knows which process belongs to which service. `systemctl` is the command to talk to it.

### Units

systemd manages **units**. The ending of the name tells the type.

| Unit | Describes |
|---|---|
| `.service` | a program to run |
| `.timer` | when to start a service |
| `.socket` | a port or socket that starts a service at the first connection |
| `.target` | a group of units, used as a stage of the boot |
| `.mount` | a mounted file system, often made from `/etc/fstab` |
| `.path` | a file or directory whose change starts a service |
| `.slice` | a group of units that share resource limits |

Without an ending, `systemctl` assumes `.service`.

### Everyday commands

```bash
systemctl status nginx
sudo systemctl start nginx
sudo systemctl stop nginx
sudo systemctl restart nginx
sudo systemctl reload nginx
sudo systemctl enable --now nginx
systemctl --failed
systemctl list-units --type=service --state=running
```

**Started** and **enabled** are two different things. `start` runs the service now. `enable` makes it start at boot, by creating a symlink in the directory of a target. A service that is started but not enabled is missing after the next reboot, and that is a classic fault. `enable --now` does both.

`reload` asks the program to read its settings again and keeps connections open. Not every service supports it. `restart` stops and starts it. `mask` makes a unit impossible to start, even as a dependency of another one, and `unmask` takes it back.

### Reading the status

```text
* shop.service - Shop API
     Loaded: loaded (/etc/systemd/system/shop.service; enabled; preset: enabled)
     Active: failed (Result: exit-code) since Mon 2026-01-12 09:14:02 UTC
    Process: 4120 ExecStart=/srv/shop/bin/api (code=exited, status=1/FAILURE)
   Main PID: 4120 (code=exited, status=1/FAILURE)

Jan 12 09:14:02 web1 api[4120]: cannot read /etc/shop/shop.toml
```

- **Loaded** shows which unit file is used and whether the unit is enabled.
- **Active** is the state: `active (running)`, `active (exited)` for a program that did its job and ended, `inactive (dead)`, `activating` or `failed`.
- **Process** and **Main PID** show what ran and how it ended. `code=killed, status=9/KILL` means a signal.
- The last log lines often hold the answer. `journalctl -u shop -e` shows all of them.

For scripts there are `systemctl is-active shop` and `systemctl is-enabled shop`, which also set the exit status. `systemctl show shop -p MainPID -p NRestarts` prints single values.

### Where unit files live

| Directory | Written by |
|---|---|
| `/usr/lib/systemd/system` (also shown as `/lib/...`) | packages, do not edit |
| `/etc/systemd/system` | the administrator, wins over the others |
| `/run/systemd/system` | created at run time, gone after a reboot |

To change a unit that a package brought, do not edit its file, because the next update replaces it. `sudo systemctl edit nginx` creates a **drop-in**, a small file with only your changes, in `/etc/systemd/system/nginx.service.d/`. `systemctl cat nginx` shows the unit with all its drop-ins. `systemd-delta` lists everything that was changed on this machine.

One detail catches many people. Some settings are lists, and `ExecStart` is one of them. To replace it in a drop-in, first empty it:

```ini
[Service]
ExecStart=
ExecStart=/usr/sbin/nginx -g 'daemon off;' -c /srv/nginx.conf
```

When you change unit files by hand, run `sudo systemctl daemon-reload`. It makes systemd read them again. It does not restart any service. `systemctl edit` does this step itself.

### Targets

A **target** groups units and marks a state of the system. `multi-user.target` is a normal server, `graphical.target` adds a desktop, and `rescue.target` is a small system for repairs. `systemctl get-default` shows which one is reached at boot, and `systemctl isolate rescue.target` switches to one and stops the rest. `systemctl list-dependencies multi-user.target` shows what belongs to it.

### Key points

- `start` acts now, `enable` acts at boot, and `enable --now` does both.
- `systemctl status` shows the unit file, the state, how the process ended and the last log lines.
- Change packaged units with `systemctl edit`, and run `daemon-reload` after changing files by hand.
- `mask` blocks a unit completely, also as a dependency.

### Questions

Question: What is the difference between `systemctl start` and `systemctl enable`?
Answer: `start` runs the service now and has no effect on the next boot. `enable` creates the link that makes it start at boot and does not start it now. `enable --now` does both.

Question: What does `systemctl daemon-reload` do, and when do you need it?
Answer: It makes systemd read all unit files again. You need it after changing a unit file by hand. It does not restart services, so a changed service also needs a restart to run with the new settings.

Question: How do you change one setting of a service that came from a package?
Answer: With `systemctl edit name`, which creates a drop-in file under `/etc/systemd/system/name.service.d`. The packaged file stays as it is, so updates work, and my change stays visible and separate.

Question: What is the difference between reload and restart?
Answer: Reload tells the running process to read its settings again, so it keeps its PID and its connections. Restart ends the process and starts a new one, with a short gap. Reload works only when the service supports it.

## Writing your own service unit
You have a program that must always run: start at boot, start again after a crash, run as its own user and write logs. All this fits in about fifteen lines.

### A complete unit

```ini
# /etc/systemd/system/shop.service
[Unit]
Description=Shop API
Wants=network-online.target
After=network-online.target postgresql.service

[Service]
User=shop
Group=shop
WorkingDirectory=/srv/shop
EnvironmentFile=/etc/shop/shop.env
ExecStart=/srv/shop/bin/api --port 8000
Restart=on-failure
RestartSec=2
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
```

- `[Unit]` describes the unit and its relations to others.
- `ExecStart` is the program with a full path. systemd does **not** use a shell. So `>`, `|`, `&&` and `*` have no meaning here. If you need them, write a script or `/bin/sh -c '...'`.
- `User` runs the program without root rights.
- `EnvironmentFile` holds lines such as `DATABASE_URL=...`. Give it mode `600`, because it often holds secrets.
- `Restart=on-failure` starts the program again when it ends with an error or by a signal, but not after a clean exit. `always` also covers a clean exit.
- `WantedBy` says which target starts it. `systemctl enable` uses exactly this line.

Activate it with `sudo systemctl daemon-reload` and `sudo systemctl enable --now shop`.

### Order and dependency

Two questions are separate in systemd, and mixing them up is a common mistake.

- **What** should also be started? `Wants=` asks for another unit and goes on even if it fails. `Requires=` needs it: if it cannot start, this one does not start either.
- **When**? `After=` only sets the order when both are being started. It starts nothing by itself.

So `Requires=postgresql.service` without `After=` starts both at the same time. And even with `After=`, "started" does not always mean "ready for work". A program should still try again when its database does not answer yet.

### When is a service started?

`Type=` tells systemd when to count a service as started.

| Type | Counts as started when |
|---|---|
| `simple` | the process was created, the default |
| `exec` | the program file was really executed, so a wrong path is noticed |
| `notify` | the program reports that it is ready, with a small message |
| `forking` | the first process ended after starting one in the background, for old daemons |
| `oneshot` | the command has finished, for jobs that end |

A modern program should stay in the foreground and write its log to standard output. systemd takes care of the rest. If you set `forking` for a program that stays in the foreground, the start waits until a timeout and then fails.

### Crash loops

If a service fails again and again, systemd stops trying after five starts within ten seconds and shows `start-limit-hit`. That protects the machine. With `RestartSec=2` you usually stay below this limit, so the service tries forever. Decide with `StartLimitIntervalSec=` and `StartLimitBurst=` in `[Unit]`. `sudo systemctl reset-failed shop` clears the counter.

### A service with fewer rights

Several lines take away what a service does not need. They cost nothing and limit an attacker.

```ini
[Service]
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=/var/lib/shop
MemoryMax=600M
```

`ProtectSystem=strict` makes the whole file system read-only for this service, and `ReadWritePaths` opens one directory. `ProtectHome` hides the home directories. `PrivateTmp` gives a `/tmp` of its own. `MemoryMax` ends the service when it uses more, instead of the whole machine running out of memory. `StateDirectory=shop` is a comfortable alternative for the data: it creates `/var/lib/shop` with the right owner and makes it writable. `systemd-analyze security shop` rates a unit and lists what is still open.

### Exercise

This unit fails with `status=203/EXEC`. Find the mistakes.

```ini
[Service]
ExecStart=cd /srv/report && ./run.sh > /var/log/report.log
Restart=always
```

### Solution

`cd` is not a program file, and without a shell the `&&` and `>` have no meaning. 203 means that systemd could not execute the program. Other causes of 203 are a wrong path, a missing `x` bit and a wrong first line in a script.

```ini
[Unit]
Description=Report generator

[Service]
WorkingDirectory=/srv/report
ExecStart=/srv/report/run.sh
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

The output now goes to the journal, where `journalctl -u report` shows it. The `[Install]` section was missing too, so the unit could not be enabled.

### Key points

- `ExecStart` needs a full path and is not read by a shell.
- `Wants` and `Requires` say what else to start, and `After` only sets the order.
- `Restart=on-failure` with `RestartSec` brings a crashed service back, within the start limit.
- Run services as their own user, and add `NoNewPrivileges`, `ProtectSystem` and `PrivateTmp`.

### Questions

Question: What is the difference between `After=` and `Requires=`?
Answer: `Requires=` pulls in another unit and fails if that one cannot start, but says nothing about the order. `After=` only sets the order when both are started. For a real dependency you usually need both.

Question: A service logs "start request repeated too quickly". What does that mean?
Answer: It failed several times in a short time and systemd stopped trying, by default after five starts in ten seconds. The real cause is in the earlier log lines, which `journalctl -u name` shows. After the repair, start it again, if needed after `systemctl reset-failed`.

Question: Why does a pipe or a redirection in `ExecStart` not work?
Answer: systemd starts the program directly and passes the words as arguments, without a shell. Use the journal for output, put the command into a script, or call `/bin/sh -c` when a shell is really needed.

Question: Which settings would you add to a unit to limit the damage of a break-in?
Answer: A user of its own, `NoNewPrivileges=yes`, `ProtectSystem=strict` with only the needed `ReadWritePaths`, `ProtectHome=yes`, `PrivateTmp=yes`, and limits such as `MemoryMax`. `systemd-analyze security` shows what else is still allowed.
