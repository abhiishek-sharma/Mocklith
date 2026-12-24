---
title: In depth
level: advanced
---

## What load average really counts
Load average is the average number of tasks that are running, waiting for a CPU, or blocked in uninterruptible sleep, which on Linux is mostly disk or network file system waits. So a load of 16 on an 8 core machine does not prove a CPU problem. Compare the load with the core count from `nproc`, then look at `vmstat`. A high `r` column means tasks wait for a CPU, and a high `b` column means tasks are blocked. If CPU use is low and the load is high, look at the disks with `iostat -x`. Pressure files under `/proc/pressure` show how much time tasks lost while waiting for CPU, memory or IO.

```bash
uptime
nproc
vmstat 1 5
iostat -x 1 3
cat /proc/pressure/io
```

### Key points

- Linux also counts tasks in uninterruptible sleep, so many tasks stuck on slow storage raise the load without using CPU.

### Questions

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

### Key points

- Not by itself.

### Questions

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

### Key points

- In state D it is stuck inside the kernel, often on storage, so fix the disk or mount it waits for.

### Questions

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

### Key points

- systemd treats the mount as required, so an entry with an error or a missing disk sends the system to emergency mode, where you can correct the line from the console.

### Questions

Question: You added a data disk to /etc/fstab and the server no longer boots normally. What went wrong, and how do you avoid it next time?
Answer: systemd treats the mount as required, so an entry with an error or a missing disk sends the system to emergency mode, where you can correct the line from the console. Next time test with findmnt --verify and mount -a before rebooting, and use nofail for disks that are not essential.
