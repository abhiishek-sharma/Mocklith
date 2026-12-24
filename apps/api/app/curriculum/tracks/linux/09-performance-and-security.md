---
title: Performance and security
level: advanced
---

## Load average and a method for slow servers
"The server is slow" is a feeling. Your task is to turn it into a sentence such as "the disk is busy all the time because the nightly export reads the whole table". The way there is a fixed order of simple questions, not a collection of clever tools.

### What load average counts

```text
$ uptime
 09:41:07 up 63 days,  2 users,  load average: 16.20, 9.10, 4.05
```

The three numbers are averages over about 1, 5 and 15 minutes. They count tasks that are running, that are waiting for a CPU, **or that are in uninterruptible sleep** (state `D`), which mostly means waiting for a disk or network storage. This last part is special to Linux, and it causes most of the confusion.

Compare the number with the cores, which `nproc` prints. A load of 16 on 32 cores is comfortable. A load of 16 on 8 cores means that about half of the tasks wait. But for what? A high load with an idle CPU means that tasks hang on storage. The three numbers also show the direction: here the load is rising fast.

### Three questions for each resource

For CPU, memory, disk and network, ask the same three things:

1. **Utilization**: how busy is it?
2. **Saturation**: is work waiting in a queue?
3. **Errors**: does anything fail?

A resource that is 70 percent busy can be fine. One with a queue is a problem, whatever the percentage says. Going through all four resources takes three minutes and keeps you from staring at the first thing that looks strange.

### The first minute

| Command | Look for |
|---|---|
| `uptime` | load, direction, a recent reboot |
| `dmesg -T \| tail` | OOM killer, disk errors, network faults |
| `vmstat 1 5` | `r`, `b`, `si`, `so`, `us`, `sy`, `wa`, `st` |
| `mpstat -P ALL 1 3` | one single core at 100 percent |
| `pidstat 1 3` | which process uses the CPU |
| `iostat -xz 1 3` | waiting times and use of the disks |
| `free -m` | available memory |
| `sar -n DEV 1 3` | traffic on each interface |
| `ss -s` | number of connections |

`mpstat`, `pidstat`, `iostat` and `sar` come from the package `sysstat`. Install it on every server **before** you need it. It also records values every ten minutes, so `sar -q -1` can show the load of yesterday.

### Reading vmstat

```text
procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------
 r  b   swpd   free   buff  cache   si   so    bi    bo   in    cs us sy id wa st
14  0      0 812040  90210 6100214   0    0     4    60 9120 21400 92  7  1  0  0
 1 11      0 790112  90300 6102100   0    0 98200  1200 7100 13000  6  5 12 77  0
```

The first row of the output shows averages since the boot, so ignore it in real use. The two rows here are two different illnesses.

- Row one: `r` is 14, and `us` is 92. Tasks wait for the CPU, and programs use it. Look for the process.
- Row two: `b` is 11, and `wa` is 77. Tasks wait for the disk while the CPU has nothing to do.

`sy` above 20 or 30 means much work in the kernel. `st`, **steal**, is time that a virtual machine wanted but the host gave to others. You cannot fix that from the inside.

### Pressure

Newer kernels measure directly how much time was lost by waiting. This is **PSI**, pressure stall information.

```text
$ cat /proc/pressure/io
some avg10=41.20 avg60=30.11 avg300=12.04 total=18233411
full avg10=33.05 avg60=22.90 avg300=9.10 total=14002117
```

`some` means that at least one task was waiting, here 41 percent of the last ten seconds. `full` means that all active tasks were waiting at once. The files `cpu`, `memory` and `io` answer the question "is there a shortage?" better than load does, and each cgroup has its own.

### From resource to cause

When you know the resource, find the process, then the reason in the process. And always ask: **what changed, and when?** A new version, a new job, a full cache, more users? Compare with a normal day. Without a known normal value, no number is high or low. That is why monitoring must run before the trouble starts.

### Exercise

A server with 8 cores shows a load of 40. `vmstat` shows `r` = 1, `b` = 38, `us` = 2, `id` = 96, `wa` = 1. The local disks are idle. What do you suspect, and what do you check?

### Solution

38 tasks are blocked, but not on a local disk. The classic cause is an NFS server that does not answer.

```bash
ps -eo pid,stat,wchan:30,cmd | awk '$2 ~ /^D/'
findmnt -t nfs,nfs4
nfsstat -c
```

The first command lists the blocked processes and the kernel function they wait in. Names with `nfs` or `rpc` confirm it. More CPU would change nothing.

### Key points

- Load counts running tasks, waiting tasks and tasks blocked on storage, so compare it with the cores and with the CPU use.
- For each resource, ask about utilization, saturation and errors.
- In `vmstat`, `r` points to the CPU, `b` and `wa` to storage, `si` and `so` to memory, and `st` to the host.
- `/proc/pressure` shows directly how much time tasks lost by waiting.

### Questions

Question: What does a load average of 8 mean?
Answer: On average, eight tasks were running, waiting for a CPU, or blocked in uninterruptible sleep. Whether that is much depends on the number of cores. With 16 cores it is little, and with 2 it is a lot, unless the tasks wait for storage, which more cores would not help.

Question: The load is high, but the CPU is almost idle. How is that possible?
Answer: Linux also counts tasks in state D, which wait inside the kernel, mostly for a disk or a network file system. Many blocked tasks raise the load without using the CPU. I look at `b` in vmstat, at `iostat -x` and at network mounts.

Question: What are the first commands you run on a slow server?
Answer: `uptime` for load and direction, `dmesg` for errors, `vmstat 1` to see which resource is short, then `pidstat`, `iostat -xz` or `free` depending on that. I also ask what changed and when it began.

Question: What does a high steal value tell you?
Answer: The virtual machine was ready to run, but the physical host gave its CPU to other machines. Tuning inside the machine does not help. The way out is another host, another type of machine or a talk with the provider.

## Finding CPU and disk bottlenecks
You know which resource is short. Now find who uses it and why. For the CPU that leads to a function in a program, and for the disk to a pattern of access.

### CPU: which process, which thread

```bash
pidstat -u 1 5
top -H -p 4711
ps -eo pid,pcpu,etime,cmd --sort=-pcpu | head
```

`pidstat` separates `%usr` and `%system`. High user time means that the program computes. High system time means that it makes many or expensive system calls, and `strace -c` or `perf` shows which.

`top -H` shows single threads. One thread at 100 percent while the others sleep means that the work cannot be spread. A bigger machine with more cores will not help then, only a faster core or better code.

### CPU: which function

`perf` asks many times per second where the CPU is at the moment. The places that are seen often are the expensive ones.

```bash
sudo perf top
sudo perf record -F 99 -g -p 4711 -- sleep 30
sudo perf report
```

`-F 99` takes 99 samples per second, and `-g` also records who called the function. This costs little, so you can use it in production for half a minute. The result is often drawn as a **flame graph**: each box is a function, and its width is its share of time. Look for the widest boxes at the top.

Languages with their own runtime, such as Java, Python or Node.js, have profilers that know their function names. Use those first, and `perf` for everything below.

Many **context switches** (`cs` in `vmstat`, `pidstat -w` for a process) are a hint too. A switch happens when the CPU changes from one task to another. Very high numbers often mean too many threads or a lock that all want.

### Disk: reading iostat

```text
$ iostat -xz 1
Device   r/s    rkB/s  r_await   w/s    wkB/s  w_await  aqu-sz  %util
nvme0n1  120.0   1920     0.4   3100   49600     1.2     3.80   71.0
sda      180.0    720    48.0     20     160    52.0     9.60   99.8
```

- `r/s` and `w/s` are requests per second.
- `rkB/s` and `wkB/s` are the amounts.
- `r_await` and `w_await` are the average milliseconds a request took, including the time in the queue. **This is what programs feel.**
- `aqu-sz` is the average length of the queue.
- `%util` is the share of time in which at least one request was running.

The second disk is in trouble: 48 ms for each read and a queue of almost ten. 720 kB in 180 requests is 4 kB per request, so these are small, scattered reads, which a spinning disk does badly.

`%util` misleads for SSDs and RAID. They handle many requests at once, so 100 percent there does not mean that they are full. Judge by waiting time and queue.

| Storage | Typical time for a small read |
|---|---|
| NVMe SSD in the machine | about 0.1 ms |
| SATA SSD | below 1 ms |
| network disk in the cloud | about 1 ms |
| spinning disk | 5 to 15 ms |

Cloud disks have limits for operations and for bytes per second. When the limit is reached, waiting times jump although `%util` looks harmless. Compare your values with the limits of the disk type.

### Disk: who and what

```bash
sudo iotop -oPa
pidstat -d 1 5
sudo filefrag /srv/data/big.db
sudo lsof -p 4711 | awk '$4 ~ /[0-9]+[uw]/'
```

`iotop -oPa` shows only active processes and adds up what they have read and written. Remember the page cache: a program writes into memory, and the kernel writes to the disk later. So the disk may be busy with the data of a program that already ended, and you see a kernel thread at work.

Typical causes and answers:

- A database reads whole tables: a missing index. This beats all tuning of the system.
- Many small `fsync` calls: group the writes, or use storage with a safe write cache.
- Not enough memory for the cache: the same data is read again and again. Give more RAM.
- A backup or a report runs during the day: move it, or limit it with `IOWeight` or `ionice`.
- Debug logging writes gigabytes: lower the level.

### eBPF tools

**eBPF** runs small checked programs inside the kernel, so it can measure with very little cost. The packages `bcc-tools` and `bpftrace` bring ready tools.

| Tool | Shows |
|---|---|
| `execsnoop` | every new process, also very short ones |
| `opensnoop` | files being opened |
| `biolatency` | distribution of disk times |
| `tcplife` | connections with duration and bytes |
| `runqlat` | how long tasks waited for a CPU |

`execsnoop` solves a puzzle that `top` cannot: the CPU is busy, but no process shows up, because a script starts thousands of processes that live only some milliseconds.

### Averages hide the pain

An average of 2 ms can hold many reads of 0.2 ms and a few of 200 ms. Users remember the few. So ask for **percentiles**: the p99 is the value that 99 percent of requests stay below. `biolatency` prints a histogram for that reason.

### Key points

- Separate user time from system time, and check whether a single thread is the limit.
- `perf record -g` shows which functions use the CPU, at a low cost.
- In `iostat -xz`, the waiting time and the queue matter more than `%util`.
- Many disk problems are solved in the application: an index, fewer syncs, less logging.

### Questions

Question: One core is at 100 percent and the other seven are idle. The program is slow. Does a machine with 16 cores help?
Answer: No. The work runs in one thread, or one thread is the bottleneck, so it can use only one core. `top -H` confirms it. A faster core, better code in that thread or splitting the work helps.

Question: Which columns in `iostat -x` tell you that a disk is overloaded?
Answer: High `r_await` or `w_await` compared with what this type of disk normally needs, together with a growing `aqu-sz`. `%util` alone is not enough, because SSDs and arrays work on many requests in parallel.

Question: The CPU is busy, but top shows no process that uses it. What could it be?
Answer: Many very short processes that end before top samples them, which `execsnoop` shows. It can also be work in the kernel, for example interrupts of the network, which `mpstat` shows in the columns for `irq` and `soft`, or steal time on a virtual machine.

Question: Why is it dangerous to look only at average latency?
Answer: A few very slow requests disappear in the average, although users notice exactly those. Percentiles such as p95 and p99, or a histogram, show how the slow end looks.

## Hardening a Linux server
A new server with a public address is scanned within minutes. Most attackers are programs that try known holes and common passwords everywhere. So a few basic measures, done completely and on every machine, stop most of them.

### The surface

Everything that can be reached or attacked is the **attack surface**. Make it small first. What is not there needs no protection.

```bash
sudo ss -ltnup
systemctl list-unit-files --type=service --state=enabled
sudo find / -xdev -perm -4000 -type f
awk -F: '$3 == 0 { print $1 }' /etc/passwd
sudo awk -F: '$2 == "" { print $1 }' /etc/shadow
```

These five commands show listening ports, services that start at boot, setuid programs, accounts with the power of root (only `root` should appear), and accounts without a password (none should appear). For every line, someone must be able to say why it is there. If nobody can, turn it off.

### The basic list

1. **Updates**: security updates install themselves, and there is a fixed time for reboots.
2. **Login**: SSH with keys only, no root login, a personal account for everyone, `sudo` with logs. For administration, a VPN or a jump host.
3. **Firewall**: everything closed but the needed ports, databases and admin pages never public.
4. **Services**: each runs as its own user, with a sandbox in its unit, listening only where it must.
5. **Files**: no world-writable files outside `/tmp`, secrets with mode `600` or `640`.
6. **Logs**: sent to another machine, with alarms for the important events.
7. **Backups**: outside the reach of the server, tested.
8. **Time**: NTP runs, since logs without the right time prove nothing.

Then write it down as code, for example with Ansible or a machine image. A list that is done by hand is done differently on the tenth server. The CIS benchmarks are detailed public lists, and `lynis audit system` checks a machine against common rules. Read each finding and decide. Do not apply everything blindly.

### Files that everyone can change

```bash
sudo find / -xdev -type f -perm -0002 -print
sudo find / -xdev -type d -perm -0002 ! -perm -1000 -print
sudo find / -xdev \( -nouser -o -nogroup \) -print
```

The first finds files that everyone may write. The second finds directories that everyone may write and that have no sticky bit. The third finds files without an existing owner. A script that root runs, in a directory where a normal user may write, is a direct way to become root.

### Secrets

Passwords and keys do not belong into scripts, unit files or the command line. `ps` shows all arguments to every user. An `EnvironmentFile` with mode `600` is better, and systemd's `LoadCredential=` or a secret manager is better still, because the environment is passed on to all child processes and often ends up in error reports. Change a secret as soon as someone who knew it leaves, or it appeared in a log.

### Knowing that something happened

The kernel's **audit** system records chosen events:

```bash
sudo auditctl -w /etc/sudoers -p wa -k sudoers
sudo auditctl -w /etc/passwd -p wa -k accounts
sudo ausearch -k accounts --start today -i
```

`-w` watches a path, `-p wa` means writes and changes of attributes, and `-k` gives a name to search for. Rules in `/etc/audit/rules.d` are permanent.

`AIDE` stores checksums of all system files and reports later changes. The stored list must lie on another machine. Useful alarms are simple: a new user, a new key in `authorized_keys`, a new listening port, a login at an unusual time, and a machine that stops sending logs.

### Signs of a break-in

- unknown processes, above all with programs in `/tmp`, `/dev/shm` or with a deleted file
- high CPU use at all hours, often a program that mines coins
- new cron jobs, timers, units, users or SSH keys
- connections to unknown addresses
- gaps in the logs

If you find them, stay calm and keep an order. Tell the responsible people. **Separate** the machine from the network, but do not switch it off, because memory holds evidence. Make copies of the disks and note what you do and when. Change all secrets that were on the machine. Then **build the server new** from a clean image and a backup from before the break-in. A cleaned system cannot be trusted, because you can never be sure that you found everything. Last, close the way in, or it happens again.

### Exercise

You take over a server. `ss -ltnp` shows ports 22, 80, 443, 3306 and 6379 on `0.0.0.0`. The web application runs on the same machine. What do you change first, and how do you check it?

### Solution

MySQL (3306) and Redis (6379) are open to every network that reaches the server, and only the local application needs them. Bind both to `127.0.0.1` (`bind-address` and `bind`) and restart them. Then set a firewall that allows only 80 and 443 for all, and 22 from the administration network. Check from **another** machine, for example with `nc -vz server 6379`. Since both were open, also look for signs of misuse and change their passwords.

### Key points

- Reduce what can be attacked first: ports, services, accounts and setuid programs.
- Updates, keys instead of passwords, a closed firewall and separate users stop most attacks.
- Arguments of a command are visible to all users, so never pass secrets there.
- After a break-in, separate the machine, keep evidence, change secrets and build it new.

### Questions

Question: You get a fresh server with a public address. What do you do first?
Answer: Install updates, create a personal account with an SSH key and sudo, turn off root and password logins, and close the firewall except for the needed ports. Then automatic security updates, time synchronization, central logs and backups. I do this with code, so that every server is the same.

Question: Why should a compromised server be rebuilt and not cleaned?
Answer: An attacker with root can change any program, also the ones used to search for them, and can hide several ways back in. Nobody can prove that all were found. A new machine from a clean image, with new secrets and the hole closed, is the only state you can trust.

Question: What is wrong with `backup.sh --password=...` in a cron job?
Answer: Every user on the machine can see the arguments in the process list, and they may end up in logs. The secret should come from a file that only the job's user can read, or from a secret manager.

Question: How would you find ways for a normal user to become root on a machine?
Answer: I look at the sudo rules, setuid programs, files and directories that root's jobs use but others can write, membership in strong groups such as docker, missing kernel and package updates, and secrets readable by all.

## SELinux and AppArmor
A web server is taken over by an attacker. File permissions say that its user may read everything that is open to all, and may connect to any host. **Mandatory access control** sets a second border: a policy that says what this **program** may do, whatever the user and the file modes allow. Two systems do this on Linux.

### Two ways to the same goal

| Property | SELinux | AppArmor |
|---|---|---|
| Found on | RHEL, Fedora, Rocky | Ubuntu, Debian, SUSE |
| Decides by | labels on files and processes | paths of files |
| Policy | one large policy for the system | one profile for each program |
| Modes | enforcing, permissive, disabled | enforce, complain, unconfined |
| Check status | `getenforce`, `sestatus` | `aa-status` |

Both are asked **after** the normal permissions. A step must pass both checks, so they can only forbid and never allow something extra.

### SELinux labels

Every file and every process has a **context** with four parts. For daily work, only the third counts: the **type**.

```text
$ ls -Z /var/www/html/index.html
unconfined_u:object_r:httpd_sys_content_t:s0 /var/www/html/index.html
$ ps -eZ | grep nginx
system_u:system_r:httpd_t:s0   801 ?   nginx
```

The policy contains rules such as: processes of type `httpd_t` may read files of type `httpd_sys_content_t`. What is not allowed is forbidden, for root too.

A file gets its type from the directory where it is **created**. `cp` creates a new file, so the type fits the new place. `mv` keeps the old one. This explains the classic fault: someone moves a page from their home directory to `/var/www`, and the server answers 403 although the mode is right. The type is still that of a home directory.

### Solving a refusal

```bash
sudo ausearch -m avc -ts recent
sudo restorecon -Rv /var/www/html
sudo semanage fcontext -a -t httpd_sys_content_t '/srv/www(/.*)?'
sudo restorecon -Rv /srv/www
sudo setsebool -P httpd_can_network_connect on
sudo semanage port -a -t http_port_t -p tcp 8090
```

First look at the refusal. An **AVC** message names the process, the file or port, both types and the action. Then choose the right cure:

1. **The label is wrong**: `restorecon` sets the type that the policy expects for this path.
2. **The path is unusual**: `semanage fcontext` teaches the policy a new path, then `restorecon` applies it. `chcon` also changes a label, but the next relabeling undoes it.
3. **A wanted ability is off**: **booleans** are switches in the policy. `getsebool -a | grep httpd` lists them. The example allows the web server to open network connections, which a reverse proxy needs.
4. **An unusual port**: add it to the type of the service.
5. **Really something new**: `audit2allow -M mymodule` builds a small module from the messages. Read what it allows before you load it, because it allows everything that was refused, also what an attacker tried.

`sudo setenforce 0` switches to **permissive** mode: refusals are only logged. That answers in ten seconds whether SELinux is the cause. Switch it back afterwards. `semanage permissive -a httpd_t` does it for one type only, and the rest stays protected. Turning SELinux off for the whole system is not a repair. Files created meanwhile get no labels, and switching it on again needs a complete relabeling.

### AppArmor profiles

A profile is a text file in `/etc/apparmor.d` that lists what a program may do.

```text
/usr/local/bin/report {
    #include <abstractions/base>

    /etc/report.conf        r,
    /var/lib/report/**      rw,
    /var/log/report.log     w,
    /usr/bin/pdftool        ix,
    network inet stream,
    deny /home/**           rwx,
}
```

The letters are the known ones: `r` read, `w` write, and `ix` execute with the same profile. `**` covers all levels below.

```bash
sudo aa-status
sudo aa-complain /usr/local/bin/report
sudo aa-logprof
sudo aa-enforce /usr/local/bin/report
sudo apparmor_parser -r /etc/apparmor.d/usr.local.bin.report
journalctl -k -g 'apparmor="DENIED"'
```

A good way to write a profile: start in complain mode, use the program in all its functions, let `aa-logprof` suggest rules from the log, read them, then enforce. Local changes for packaged profiles belong in `/etc/apparmor.d/local/`.

A typical case: you move the data of MySQL to `/data/mysql`. The modes are right, but the server does not start. The profile knows only `/var/lib/mysql`. Add the new path to the local file and reload the profile.

### Exercise

nginx on a Red Hat system should pass requests to an application on port 9100. The log says "Permission denied while connecting to upstream". The application works with `curl` on the server. What is going on, and how do you fix it in a clean way?

### Solution

The connection is refused by policy, not by a file mode, because `curl` from your shell works. `sudo ausearch -m avc -ts recent` shows `httpd_t` and `name_connect`.

```bash
sudo setsebool -P httpd_can_network_connect on
```

This allows all targets. A tighter way is to give port 9100 a type to which the web server may connect. In both cases the rest of SELinux keeps working.

### Key points

- SELinux and AppArmor add a policy for each program on top of the file permissions, and they bind root too.
- In SELinux, `mv` keeps the old label and `cp` gets a new one, and `restorecon` repairs it.
- Read the AVC or DENIED message first, then fix the label, the boolean, the port or the profile.
- Permissive or complain mode is for a test, not a solution.

### Questions

Question: What do SELinux and AppArmor add to normal file permissions?
Answer: A policy decided by the administrator that limits each program, even when it runs as root and even when the file mode would allow access. If a service is taken over, the attacker can reach only what the policy grants that service.

Question: A web page was moved with mv from a home directory to /var/www/html, and the server returns 403. The mode is 644. Why?
Answer: On an SELinux system the file kept the label of the home directory, and the web server may not read that type. `ls -Z` shows it, and `restorecon -v` on the file sets the right label. A copy would have received the right one.

Question: How do you quickly test whether SELinux causes a problem?
Answer: Look for new messages with `ausearch -m avc -ts recent`, or switch to permissive with `setenforce 0`, repeat the action and switch back. If it works in permissive mode, I fix the label, the boolean or the policy, and I leave enforcing mode on.

Question: Why is it bad advice to disable SELinux when a program does not work?
Answer: It removes the protection for all services because of one wrong rule, and files created meanwhile lack labels, so turning it on later is hard. The log usually names a wrong label or a boolean, and the right fix takes a few minutes.
