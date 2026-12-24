---
title: Inside the system: boot, kernel and memory
level: advanced
---

## From power button to login
A server does not come back after a reboot, and you see only a black screen or a strange prompt. To repair it, you must know which stage failed. Each stage of the boot loads the next one, and each has its own typical faults.

### The stages

1. **Firmware** (UEFI, or the older BIOS) tests the hardware and looks for a boot loader. UEFI finds it as a file on a small vfat partition, mounted at `/boot/efi`.
2. The **boot loader**, usually GRUB, shows a menu, loads the kernel and a second file into memory and passes a line of options.
3. The **kernel** sets up memory and drivers. It then unpacks the second file, the **initramfs**: a tiny file system with the drivers and tools that are needed to reach the real root file system, for example for LVM, RAID or encryption.
4. The initramfs finds the root file system, mounts it and hands over to `/sbin/init`, which is systemd.
5. **systemd** mounts what `/etc/fstab` lists and starts units until the default target is reached.

| You see | The fault is in |
|---|---|
| No boot device found | firmware settings or the disk |
| A `grub>` or `grub rescue>` prompt | GRUB cannot find its files or its settings |
| A kernel panic with "unable to mount root fs" | missing initramfs or driver, wrong `root=` |
| A prompt with `(initramfs)` or `dracut` | the root disk was not found |
| "You are in emergency mode" | fstab or a damaged file system |
| Login works, but a service is missing | a unit, or it is not enabled |

### The kernel's options

`cat /proc/cmdline` shows the line that the kernel received. The permanent settings are in `/etc/default/grub`. After a change, create the real file: `sudo update-grub` on Debian, or `sudo grub2-mkconfig -o /boot/grub2/grub.cfg` on Red Hat, where `grubby` can also change options directly.

For a single boot, press `e` in the GRUB menu, change the line that starts with `linux`, and press Ctrl+X. Three additions are worth knowing:

- `systemd.unit=rescue.target` gives a small system with a root login.
- `systemd.unit=emergency.target` gives even less: only the root file system, mounted read-only.
- `init=/bin/bash` starts nothing but a shell, for a lost root password.

If GRUB shows no menu, hold Shift or press Esc during the start.

### Repairing an fstab fault

This is the most frequent case. The console says that you are in emergency mode.

```bash
journalctl -xb -p err
mount -o remount,rw /
nano /etc/fstab
findmnt --verify
mount -a
systemctl reboot
```

The log names the mount that failed. The root file system may be read-only, so make it writable first. Correct the line or put a `#` in front of it, test it and restart.

### A broken new kernel

Distributions keep one or two older kernels. Choose the old one in the menu under "Advanced options". Then look at the log of the failed boot with `journalctl -b -1 -k`, if it got that far. Often `/boot` was full during the update, and the initramfs is incomplete. Make room and create it again: `sudo update-initramfs -u -k all` on Debian, `sudo dracut -f --kver VERSION` on Red Hat.

### When nothing starts

Start the machine from a rescue system: an installation image, or the rescue mode of your provider. Then work on the installed system from outside.

```bash
sudo mount /dev/vg/root /mnt
sudo mount /dev/sda2 /mnt/boot
for d in dev proc sys run; do sudo mount --rbind "/$d" "/mnt/$d"; done
sudo chroot /mnt /bin/bash
```

`chroot` makes `/mnt` the root directory for the new shell. Commands now act on the installed system, so you can repair GRUB, set a password or reinstall a kernel. In the cloud you can also attach the disk to another machine and repair the files there.

### How long does it take?

`systemd-analyze` prints the time of each stage, `systemd-analyze blame` lists units by time, and `systemd-analyze critical-chain` shows the chain that really delayed the end. The list from `blame` misleads, because units start side by side. A unit that took 30 seconds may have delayed nobody.

### Exercise

After an update, a virtual server is no longer reachable. The console shows: `Gave up waiting for root file system device. ALERT! UUID=8d1f... does not exist. (initramfs)`. What does this tell you, and what do you check?

### Solution

GRUB, the kernel and the initramfs work. The root disk was not found. At the prompt, `cat /proc/cmdline` shows the UUID that was asked for, and `blkid` shows the ones that exist. If the disk is missing completely, the driver is not in the initramfs or the disk is not attached. If the disk is there with another UUID, the option `root=` is wrong. Boot an older kernel, then build the initramfs and the GRUB settings again.

### Key points

- The order is firmware, boot loader, kernel with initramfs, systemd, and the message tells you which stage failed.
- The initramfs holds the drivers that are needed to reach the root file system.
- Options can be changed for one boot in GRUB, for example `systemd.unit=rescue.target`.
- From a rescue system, mount the disk and use `chroot` to repair the installed system.

### Questions

Question: Describe the boot process of a Linux server.
Answer: The firmware loads the boot loader, usually GRUB. GRUB loads the kernel and the initramfs and passes the options. The kernel starts, uses the initramfs to find and mount the root file system, and runs systemd as PID 1. systemd mounts the other file systems and starts units until the default target is reached.

Question: Why is an initramfs needed?
Answer: The root file system may lie on hardware or layers whose drivers are not built into the kernel, such as RAID, LVM or encryption. The initramfs is a small system in memory that has those drivers and tools, makes the root file system available and then hands over to it.

Question: How do you get into a server whose root password is lost?
Answer: With access to the console, edit the kernel line in GRUB and add `init=/bin/bash`, remount the root file system writable, and set a new password with `passwd`. On systems with SELinux the files need new labels afterwards. This shows why physical access and the boot loader need protection too.

Question: A server ends in emergency mode after you added a disk to fstab. How do you fix it?
Answer: Log in on the console, read the log to see which mount failed, make the root file system writable and correct or comment out the line. Test with `findmnt --verify` and `mount -a`, then reboot. The option `nofail` prevents this for disks that are not essential.

## Kernel modules and sysctl settings
The kernel is one program, but it is not finished when it starts. You can add drivers while it runs, and you can change many of its limits. Both happen without a new build, and both are easy to get wrong if you copy settings that you do not understand.

### Modules

A **module** is a piece of kernel code that is loaded when it is needed: a driver, a file system, a network feature.

```bash
uname -r
lsmod | head
modinfo nvme
sudo modprobe wireguard
sudo modprobe -r wireguard
```

`lsmod` lists loaded modules and what uses them. `modinfo` shows the description and the options. `modprobe` loads a module with all modules it needs. Usually you do nothing: when the kernel sees a device, the service **udev** finds the right module. udev also creates the names in `/dev`, following rules in `/etc/udev/rules.d`.

- To load a module at every boot, write its name into a file in `/etc/modules-load.d/`.
- To set options, or to keep a module from being loaded for a device, write into `/etc/modprobe.d/`: `options nvme_core io_timeout=60` or `blacklist floppy`.

Modules must match the kernel version exactly. Drivers from outside, such as those for some graphics cards, are built again for each new kernel by **DKMS**. If the build fails, the device is missing after the reboot. With Secure Boot, modules must also be signed with a key that the machine knows.

### sysctl

The kernel shows its settings as files in `/proc/sys`. `sysctl` reads and writes them. A dot in the name is a slash in the path.

```bash
sysctl net.ipv4.ip_forward
cat /proc/sys/net/ipv4/ip_forward
sudo sysctl -w net.ipv4.ip_forward=1
echo "net.ipv4.ip_forward = 1" | sudo tee /etc/sysctl.d/90-router.conf
sudo sysctl --system
```

`-w` acts now and is gone after a reboot. A file in `/etc/sysctl.d` makes it permanent, and `sysctl --system` loads all such files. They are read in the order of their names, and the last value wins. If a value seems to be ignored, search all places: `grep -r ip_forward /etc/sysctl* /usr/lib/sysctl.d`.

### Settings you will meet

| Setting | What it does | When you change it |
|---|---|---|
| `net.ipv4.ip_forward` | pass packets on between interfaces | routers, VPN, container hosts |
| `net.core.somaxconn` | upper limit for connections waiting to be accepted | busy servers, with the program's own setting |
| `net.ipv4.ip_local_port_range` | ports for outgoing connections | many connections to one target |
| `vm.swappiness` | how readily memory of programs is swapped instead of dropping file cache | databases often use a low value |
| `vm.overcommit_memory` | whether more memory may be promised than exists | some databases ask for it |
| `vm.dirty_ratio` | how much unwritten data may collect in memory | long pauses while writing |
| `fs.file-max` | open files on the whole system | rarely, the default is high |
| `fs.inotify.max_user_watches` | watched files for each user | development tools and log collectors |
| `vm.max_map_count` | memory areas of one process | some search engines and databases |
| `kernel.pid_max` | largest PID | machines with very many processes |
| `kernel.panic` | seconds until a restart after a panic | servers without a person nearby |

### Tuning without superstition

The internet is full of long lists named "the best sysctl settings". Many are ten years old and make things worse. Follow this instead:

1. Measure a real problem, with a number.
2. Read what the setting does, in the documentation of **your** kernel version.
3. Change one setting, for now only with `-w`.
4. Measure again under the same load.
5. Keep it only if it helped, with a comment that says why.

A good example: `net.core.somaxconn`. When a program accepts connections too slowly, a queue forms. `ss -ltn` shows it for a listening socket: `Recv-Q` is the current length and `Send-Q` the limit. `nstat -az TcpExtListenOverflows` counts connections that found the queue full. Only if this number grows is a longer queue worth trying, and then the program must ask for it too, since the smaller value counts. Often the real fix is more workers.

### Containers share the kernel

All containers on a machine use the same kernel. Some settings, mostly those under `net.`, exist separately in each network namespace. Others, such as `vm.max_map_count`, apply to the whole host. That is why a database in a container may ask you to change the **host**.

### When the kernel fails

A **panic** stops the whole system. An **oops** is a fault in one place, after which the kernel goes on, often no longer reliable. The messages are in `journalctl -k -b -1`, if they could still be written. `kdump` keeps a small second kernel in reserve that saves the memory after a panic. `cat /proc/sys/kernel/tainted` prints 0 for a clean kernel. Another number means, for example, that a foreign module was loaded.

### Key points

- Modules add drivers to the running kernel, and udev loads most of them by itself.
- `sysctl -w` acts until the reboot, and files in `/etc/sysctl.d` make a value permanent.
- Change one setting at a time, for a measured problem, and note the reason.
- Containers share the host's kernel, so some settings can be changed only on the host.

### Questions

Question: What is a kernel module, and how do you load one?
Answer: It is kernel code, for example a driver, that can be added to and removed from the running kernel. `modprobe name` loads it with the modules it depends on, and a file in `/etc/modules-load.d` loads it at each boot. Usually udev does this when a device appears.

Question: How do you make a sysctl value permanent?
Answer: Write it into a file in `/etc/sysctl.d`, such as `90-app.conf`, and run `sysctl --system`. The files are read by name, and the last value wins, so a high number at the start makes sense. Then check it with `sysctl name`.

Question: A colleague wants to paste forty sysctl settings from a blog onto all servers. What do you say?
Answer: I would ask which measured problem they solve. Defaults fit most loads, old advice can hurt, and with forty changes at once nobody can tell what helped or broke something. I would change one setting for a known bottleneck and compare the numbers.

Question: Why does a search engine in a container need a change of `vm.max_map_count` on the host?
Answer: This setting belongs to the kernel as a whole and is not separate for each container. Containers share the host's kernel, so it must be set on the host.

## Memory, page cache, swap and the OOM killer
The monitoring says "98 percent memory used", and yet the server is fast. Another server has free memory, and a process is killed for lack of it. Both make sense when you know how Linux uses memory.

### Virtual memory

Each process sees its own **address space**, as if it had the machine for itself. The kernel divides memory into **pages** of usually 4 KiB and keeps a table that says which address belongs to which page in RAM. When a program asks for memory, it first gets only a promise. A real page is assigned at the first write. This is called a **page fault**, and most of them are harmless.

So there are two numbers: `VSZ`, everything promised, and `RSS`, what is really in RAM. Shared libraries are in RAM once but count in the RSS of each process. `PSS` in `/proc/PID/smaps_rollup` divides shared pages fairly, so the sum over all processes makes sense.

### The page cache

Unused memory is wasted, so the kernel fills it with the content of files that were read or written. This is the **page cache**. The second read of a file comes from memory. When a program needs the space, the kernel drops cache pages quickly.

```text
$ free -h
               total   used   free  shared  buff/cache  available
Mem:            15Gi  6.1Gi  410Mi   120Mi       8.9Gi      8.7Gi
Swap:          2.0Gi   64Mi  1.9Gi
```

Look at **available**, not at free. It estimates how much new programs can still get without swapping. Here 8.7 GiB are available, although only 410 MiB are free. This machine is fine.

Pages that were changed but not yet written to the disk are **dirty**. They cannot be dropped before they are saved. The kernel writes them in the background, and when too many collect, it makes the writing programs wait.

### Swap

Memory that belongs to a file can be dropped, because the file still exists. Memory that a program filled itself, called **anonymous** memory, has no such copy. To free it, the kernel must write it to **swap**.

A little swap in use is normal: pages that nobody touched since the boot moved there. What hurts is constant movement. `vmstat 1` shows it:

```text
 r  b   swpd   free   buff  cache    si    so    bi    bo   us sy id wa
 1  6 910232  88120   1204 210444  4210  3980  9120  8840    6 12  9 73
```

`si` and `so` are swapped in and out per second. When both are high for a long time, the machine does nothing but move pages. This is called **thrashing**. The cure is less load, more memory or smaller programs, not more swap.

### When nothing is left

If the kernel cannot free enough pages, the **OOM killer** (out of memory) chooses a process and sends it `SIGKILL`. It gives each process a score, mostly by the memory it uses. `/proc/PID/oom_score` shows it. `oom_score_adj`, from -1000 to 1000, shifts it, and `OOMScoreAdjust=` does the same in a unit.

```bash
journalctl -k -g "out of memory|oom-kill"
systemctl status shop
cat /sys/fs/cgroup/system.slice/shop.service/memory.events
```

The kernel log contains a table of all processes at that moment and the line `Killed process 4711 (java)`. The victim is often not the guilty one. It was only the largest. Read the table to see who had grown.

There are two kinds, and the log distinguishes them. The whole machine can be out of memory. Or one **cgroup**, a service or container with a limit, has reached its own limit while the host has plenty. The line then says `constraint=CONSTRAINT_MEMCG`. The container's exit code is 137 in both cases.

### Overcommit

Linux promises more than it has, because most programs use less than they ask for. This is **overcommit**. So a request for memory rarely fails. Instead, the OOM killer comes later, when the pages are really used. `vm.overcommit_memory=2` turns this off: then a request fails early, and the program can react. Few programs do, so be careful with it.

### Finding a leak

A program that leaks grows without end. Note its RSS over time, at the same load: `ps -o rss= -p PID` every minute is enough. A curve that rises and then stays flat is a cache or a warm-up. A curve that never bends is a leak. Until it is repaired, a limit with `MemoryMax=` and a restart protects the other services on the machine.

### Exercise

`free -h` shows: total 32Gi, used 12Gi, free 0.6Gi, buff/cache 19Gi, available 18Gi. The team wants to buy memory because "only 0.6 is free". What do you answer?

### Solution

The server is not short of memory. 19 GiB hold file data that can be dropped at once, and about 18 GiB are available to programs. Signs of a real shortage would be a low `available`, high `si` and `so` in `vmstat`, rising values in `/proc/pressure/memory`, or messages of the OOM killer. The alarm should watch `available`.

### Key points

- `available` is the number that matters, because file cache can be given back.
- Used swap is harmless, and constant swapping in and out is not.
- The OOM killer usually picks the largest process, which may not be the cause.
- A service or container can hit its own limit while the host has free memory.

### Questions

Question: What is the difference between "free" and "available" in the output of free?
Answer: Free is memory that holds nothing at all, and Linux tries to keep that small. Available estimates how much programs can get without swapping, including file cache that can be dropped. Alarms should use available.

Question: How do you find out whether the OOM killer ended your service?
Answer: The kernel log names the process: `journalctl -k -g "killed process"`. `systemctl status` shows `Result: oom-kill` or status 9, and a container shows exit code 137. The log also says whether the whole machine or only a memory limit of the service was exhausted.

Question: Is it a problem when swap is in use?
Answer: Not by itself. Pages that nobody needs can stay there for weeks. It becomes a problem when pages move in and out all the time, which `si` and `so` in `vmstat` show, because then programs wait for the disk.

Question: Why did a program get the memory it asked for, but was killed later?
Answer: Linux only promises memory when a program asks and assigns pages at the first write. It may promise more than exists. When the pages were really used and nothing was left, the OOM killer had to end a process.

## System calls, file descriptors and limits
A program cannot open a file or send a packet by itself. It must ask the kernel, and each request is a **system call**. If you can watch these requests, you can explain the behavior of a program without its source code.

### Two modes

The processor runs normal programs in **user mode**, where direct access to hardware is forbidden. A system call switches to **kernel mode**, does the work and switches back. `open`, `read`, `write`, `connect`, `fork`, `execve` and `mmap` are examples. Libraries wrap them, so `printf` ends in `write`. The switch costs a little time, and that is why a program that writes one byte per call is slow.

In `top`, `us` is time in user mode and `sy` time in the kernel. A high `sy` means that a program makes very many calls, or expensive ones.

### File descriptors

`open` returns a small number, a **file descriptor**. All further calls use it. 0, 1 and 2 are the standard streams. Files, pipes, sockets and timers are all descriptors.

```bash
cd "$(mktemp -d)"
exec 7> out.txt
echo "via descriptor 7" >&7
readlink /proc/$$/fd/7 | sed 's#.*/##'
exec 7>&-
cat out.txt
```

Output:
```text
out.txt
via descriptor 7
```

`exec 7> out.txt` opens a file as number 7 in the shell itself, and `exec 7>&-` closes it. `/proc/PID/fd` shows all open descriptors of a process as links. `lsof -p PID` prints the same with details.

### Limits

Each process has limits, so that one cannot use up everything.

```bash
ulimit -n
ulimit -a
cat /proc/4711/limits
sudo prlimit --pid 4711 --nofile=65536:65536
```

A limit has two values. The **soft** limit counts now, and the process may raise it up to the **hard** limit. Only root may raise the hard one.

"Too many open files" (EMFILE) means that the process has reached its number of descriptors, often 1024. First ask whether it **needs** that many. Count them over time:

```bash
sudo ls /proc/4711/fd | wc -l
sudo ls -l /proc/4711/fd | awk '{ print $NF }' | sort | uniq -c | sort -rn | head
```

If the number grows without end, files or connections are not closed, and a higher limit only delays the crash. If it is stable and simply high, as with a proxy that serves thousands of clients, raise the limit.

Where you do that depends on how the process starts. For a service, only the unit counts: `LimitNOFILE=65536`. The file `/etc/security/limits.conf` is read by PAM at a **login**, so it has no effect on services. Many hours have been lost on this.

`Cannot fork: resource temporarily unavailable` has the same pattern for processes: `ulimit -u` for the user, or `TasksMax=` for the unit.

### strace

`strace` prints each system call with arguments and result.

```bash
strace -f -e trace=file ./app
strace -p 4711 -f -tt -T
strace -c -p 4711
```

- `-f` follows children and threads.
- `-e trace=file` shows only calls with file names. `trace=network` and `trace=process` are other groups.
- `-tt` adds the time, and `-T` how long each call took.
- `-c` counts and prints a table when you stop it.

```text
openat(AT_FDCWD, "/etc/shop/shop.toml", O_RDONLY) = -1 EACCES (Permission denied)
connect(5, {sa_family=AF_INET, sin_port=htons(5432), ...}, 16) = -1 ETIMEDOUT
futex(0x7f1c..., FUTEX_WAIT_PRIVATE, 2, NULL
```

The first line shows which file the program really wants and why it fails, even when its own message only says "configuration error". The second shows a database that does not answer. The third is unfinished: the thread waits for a lock inside the program.

| Error | Meaning |
|---|---|
| `ENOENT` | no such file or directory |
| `EACCES`, `EPERM` | permission denied, operation not permitted |
| `EMFILE`, `ENFILE` | too many open files, in the process or on the system |
| `ENOSPC` | no space or no inodes left |
| `ECONNREFUSED`, `ETIMEDOUT` | nobody listens, nobody answers |
| `EAGAIN` | try again later, normal for non-blocking programs |

> `strace` stops the program at each call and can slow it down many times. On a busy production process, use it for seconds only. Tools based on eBPF or `perf trace` cost far less.

`ltrace` shows calls into libraries. `ldd program` lists the shared libraries that it needs, and "not found" there explains "cannot open shared object file". Do not run `ldd` on files that you do not trust, since it may execute them.

### Exercise

A service writes "could not load settings" and ends. The file `/etc/shop/shop.toml` exists and is readable. Which command do you use to find the reason?

### Solution

```bash
sudo -u shop strace -f -e trace=file /srv/shop/bin/api 2>&1 |
  grep -E 'toml|ENOENT|EACCES' | head
```

Run it as the user of the service, because as root everything would be readable. The output shows which path the program opens. Often it is a different one, for example relative to the working directory, or it needs a second file that is missing.

### Key points

- Programs ask the kernel for everything through system calls, and `strace` shows them.
- Files, sockets and pipes are all file descriptors, visible in `/proc/PID/fd`.
- "Too many open files" is a leak when the number grows, and a low limit when it is stable.
- Limits of services are set in the unit with `LimitNOFILE`, not in `limits.conf`.

### Questions

Question: What is a system call?
Answer: It is the way a program in user mode asks the kernel to do something it may not do itself, such as opening a file, sending data or creating a process. The processor switches to kernel mode, the kernel checks and does the work, and returns a result or an error.

Question: A service fails with "Too many open files". How do you proceed?
Answer: Look at its limit in `/proc/PID/limits` and count the entries in `/proc/PID/fd` over time. If the count grows steadily, the program leaks descriptors, and I check what they point to. If it is stable and the load needs it, I raise `LimitNOFILE` in the unit and restart.

Question: You raised the open file limit in /etc/security/limits.conf, but the service still has the old one. Why?
Answer: That file is applied by PAM at login sessions. A service started by systemd does not go through it. The limit belongs in the unit as `LimitNOFILE=`, followed by a daemon-reload and a restart.

Question: How do you find out why a program without a useful error message fails at the start?
Answer: Run it under `strace -f`, best limited to file or network calls, as the same user as the service. The last failing calls before the exit usually show the missing file, the refused permission or the connection that did not work.

## Namespaces and cgroups: what a container is
A container looks like a small machine, but there is no second kernel and no virtual hardware. A container is a normal process of the host for which the kernel does two things: it limits what the process can **see**, with namespaces, and what it can **use**, with cgroups. When you know both, container problems turn into Linux problems.

### Namespaces

A **namespace** gives a group of processes its own view of one part of the system.

| Namespace | Separate view of |
|---|---|
| `mnt` | mounted file systems |
| `pid` | process numbers, with a PID 1 of its own |
| `net` | interfaces, routes, ports, firewall rules |
| `uts` | host name |
| `ipc` | shared memory and message queues |
| `user` | user and group numbers |
| `cgroup` | the view of the cgroup tree |
| `time` | some clocks |

You can create them without any container software:

```bash
sudo unshare --pid --fork --mount-proc --uts --net bash
hostname inside
ps aux
ip address
exit
```

In the new shell, `ps` shows only `bash` and `ps`, and `bash` has PID 1. The new host name does not change the host. There is only a loopback interface, and it is down. That is most of a container already. What is missing is a root file system of its own, from an image, and a network connection.

`lsns` lists the namespaces on a machine. `/proc/PID/ns` shows those of a process. `nsenter` runs a command inside the namespaces of another process:

```bash
pid=$(docker inspect -f '{{.State.Pid}}' web)
sudo nsenter -t "$pid" -n ss -ltnp
sudo nsenter -t "$pid" -n tcpdump -ni any port 8080
```

`-n` enters only the **network** namespace, while the program comes from the host. So you can use `ss` and `tcpdump` on a container whose image has no tools at all. That is one of the most useful tricks in practice.

### Seen from the host

The process of a container appears in the host's `ps` with a different, normal PID. Root on the host sees everything. Without a **user namespace**, UID 0 in the container is UID 0 on the host, held back only by missing capabilities, seccomp filters and SELinux or AppArmor. So a break-out from a container that runs as root is serious. Run programs in containers as a normal user, and use the rootless mode where you can.

### cgroups

A **control group**, or cgroup, is a set of processes with shared accounting and limits. All modern distributions use version 2, where one tree of directories in `/sys/fs/cgroup` holds everything. systemd creates a cgroup for each service, and container software creates one for each container.

```bash
systemd-cgls
systemd-cgtop
cat /sys/fs/cgroup/system.slice/shop.service/memory.current
sudo systemctl set-property shop.service MemoryMax=600M CPUQuota=150%
```

| File | systemd | Effect |
|---|---|---|
| `memory.max` | `MemoryMax=` | hard limit, the OOM killer acts inside the group |
| `memory.high` | `MemoryHigh=` | above it, the group is slowed and its memory reclaimed |
| `cpu.max` | `CPUQuota=` | at most this much CPU time per period |
| `cpu.weight` | `CPUWeight=` | share when the CPU is busy |
| `pids.max` | `TasksMax=` | number of processes and threads |
| `io.max` | `IOReadBandwidthMax=` and others | limit for a disk |

The CPU limit works in periods, by default 100 milliseconds. `CPUQuota=150%` means 150 milliseconds of CPU time in each period, over all cores. A program with many threads can use up its share in the first 20 milliseconds and must then stand still for the rest. This is **throttling**. The average use looks low, and yet answers are slow. `cpu.stat` shows it: when `nr_throttled` grows, the limit is too tight or the program uses too many threads.

`cpu.weight` is different. It only decides the shares when several groups compete. Without competition, a group may use everything. Weights are therefore often the better choice for CPU, while memory needs hard limits, because memory cannot be taken back so easily.

### What a program inside sees

Many programs ask how many cores and how much memory the machine has. `/proc/meminfo` in a container shows the values of the **host**. A program that sizes its heap or its number of threads from that becomes much too large and is killed. Newer runtimes read the cgroup limits. With older ones, set the sizes yourself.

### PID 1 in a container

PID 1 has two duties: it collects orphaned zombies, and it gets signals only if it has a handler for them. A normal program as PID 1 often does neither. It then ignores `SIGTERM`, and stopping takes ten seconds until the kill. Use a small init, as with `docker run --init`, or let the program handle the signal. When a shell script is the start command, it should end with `exec program`, so that the program takes the place of the shell and receives the signals.

### Key points

- A container is a normal process with namespaces, which limit what it sees, and cgroups, which limit what it uses.
- `nsenter -t PID -n` runs the host's tools inside a container's network.
- A CPU quota can throttle a program with many threads although its average use is low.
- PID 1 must handle signals and collect zombies, so use `exec` or a small init.

### Questions

Question: What is the difference between a container and a virtual machine?
Answer: A virtual machine has virtual hardware and its own kernel. A container is a process on the host's kernel with separate namespaces and cgroup limits. Containers start faster and need less, but they share the kernel, so the separation is weaker.

Question: What do namespaces do, and what do cgroups do?
Answer: Namespaces give a process its own view of processes, network, mounts, host name and users. Cgroups measure and limit CPU, memory, disk access and the number of processes. The first is about seeing, and the second is about using.

Question: A container has no debugging tools. How do you inspect its network?
Answer: Find the PID of its main process on the host and run `nsenter -t PID -n ss -ltnp` or `tcpdump`. Only the network namespace is entered, so the tools of the host are used.

Question: A service in a container is slow, but its average CPU use is only 40 percent of the limit. What could it be?
Answer: CPU throttling. With a quota, many threads can use up the time slice of a period quickly, and all of them then wait for the next one. `nr_throttled` in `cpu.stat` shows it. Fewer threads, a higher quota or weights instead of a quota help.
