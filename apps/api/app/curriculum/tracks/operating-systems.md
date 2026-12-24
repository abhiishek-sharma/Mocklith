---
title: Operating systems
group: foundations
summary: Understand processes, memory, files and scheduling well enough to explain how programs really run.
aliases: OS concepts, OS fundamentals, Linux internals
---

# Basic

## Processes and threads
A process is a running program with its own memory. Other processes cannot read or change that memory directly, so a crash in one normally does not harm the others. A thread is one line of execution inside a process. All threads of a process share its memory, but each has its own stack and its own place in the code. Sharing makes it easy to pass data between threads and also dangerous, because two can change the same thing at once. Starting a thread is cheaper than starting a process. Use processes when you want isolation, as browsers do for tabs, and threads when tasks need the same data. If one thread damages memory or crashes the program, all threads of that process end.

```python
import multiprocessing as mp, threading

box = []


def add():
    box.append("x")


if __name__ == "__main__":
    t = threading.Thread(target=add)
    t.start()
    t.join()
    print("after thread:", len(box))
    p = mp.Process(target=add)
    p.start()
    p.join()
    print("after process:", len(box))
```

Output:
```text
after thread: 1
after process: 1
```

Question: A thread and a child process both add an item to the same list. Why does the main program see only one of the changes?
Answer: The thread shares memory with the main program, so its change is visible. The child process has its own memory, so it changes only its own copy of the list.

## User mode and system calls
A normal program may not touch the disk, the network or another program's memory directly. The processor runs it in user mode, with limited rights. The kernel, the core of the operating system, runs with full rights. When a program needs something from outside, it asks the kernel with a system call, such as `open`, `read` or `write`. The processor changes to kernel mode, the kernel checks the rights, does the work and returns. This border protects the system from bad programs. It also costs time, much more than a normal function call. That is why programs read files in large blocks and collect small writes in a buffer: one call for 8,000 bytes is far cheaper than 8,000 calls for one byte.

```bash
strace -c cat /etc/hostname
```

Question: A program writes a file one byte at a time and is very slow. What is the reason, and what is the fix?
Answer: Each write is a system call, and changing to the kernel and back costs far more than copying one byte. Collect the data in a buffer and write large blocks.

## Every process sees its own memory
A program uses virtual addresses. The processor, with tables from the kernel, translates each one to a real place in memory. So two processes can both use address 1000 and reach different places. This gives isolation, and each program can act as if it had one large, simple memory. Memory is divided into pages, often 4 kilobytes each, and translation works per page. A page may exist only as a promise: many systems give you real memory when you first touch it, not when you ask for it. That is why a tool can show a large virtual size and a small resident size for the same program. The resident size is what is in real memory now.

```c
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int value = 1;
    int *place = &value;
    if (fork() == 0) {
        *place = 99;            /* same virtual address, other memory */
        return 0;
    }
    wait(NULL);
    printf("%d\n", *place);
    return 0;
}
```

Output:
```text
1
```

Question: Two processes print the same memory address but have different values there. How is that possible?
Answer: The address is virtual. Each process has its own table that maps it to a different place in real memory, so the same number leads to different data.

# Intermediate

## Scheduling and context switches
There are usually more threads than processor cores, so the scheduler gives each a short time on a core and then lets another run. Changing from one to another is a context switch: the registers of the old one are saved and those of the new one are loaded. The switch itself takes only microseconds, but the new thread often finds that its data is no longer in the processor's cache, which costs more. A thread that waits for the disk or network is taken off the core and uses no processor time. So a thousand waiting threads can be fine, while a hundred that all calculate on eight cores only slow each other down. Match the number of calculating threads to the number of cores.

```bash
nproc
vmstat 1 3                       # column cs: context switches per second
pidstat -w -p "$PID" 1 3
```

Question: You start 200 threads for heavy calculation on 8 cores, and it gets slower than with 8 threads. Why?
Answer: Only eight can run at once. The rest cause context switches, lose cached data and use memory for their stacks, without adding any real capacity.

## Page faults, swap and running out of memory
When a program touches a page that is not in real memory, the processor stops it and calls the kernel. This is a page fault. It is often harmless: the kernel hands out a new page or finds it already loaded, and the program continues. A major fault must read from disk, which is thousands of times slower. When memory gets short, the kernel drops file pages it can read again and moves other pages to swap space on disk. If the active programs need more than there is, the system spends its time moving pages. This is called thrashing. On Linux, when nothing is left, the out of memory killer ends a process. The victim is often the largest one, which is not always the one with the leak.

```bash
free -m
ps -o pid,rss,maj_flt,cmd --sort=-rss | head -5
journalctl -k | grep -i "out of memory"
```

Question: Your database process disappeared without any message in its own log. What could have happened, and where do you look?
Answer: The kernel may have ended it because the system ran out of memory. A process killed this way cannot write a last line, so look in the kernel log and then find out which program used the memory.

## File descriptors and safe writes
When you open a file, the kernel gives you a small number, the file descriptor. Sockets and pipes have them as well. Each process may hold only a limited number, so a program that forgets to close them stops one day with "too many open files", often far from the line with the bug.

Writing has a surprise too. A successful `write` normally means that the data is in the kernel's memory, the page cache, and not yet on disk. If the power fails, it can be lost. `fsync` waits until the data is on the device. To replace a file safely, write a new file, call `fsync` on it, and then rename it over the old one. The rename happens completely or not at all, so readers never see half a file.

```python
import os, tempfile


def replace_file(path, text):
    folder = os.path.dirname(path)
    with tempfile.NamedTemporaryFile("w", dir=folder, delete=False) as new:
        new.write(text)
        new.flush()
        os.fsync(new.fileno())
    os.replace(new.name, path)


with tempfile.TemporaryDirectory() as folder:
    path = os.path.join(folder, "settings.txt")
    replace_file(path, "mode=slow")
    replace_file(path, "mode=fast")
    print(open(path).read(), len(os.listdir(folder)))
```

Output:
```text
mode=fast 1
```

Question: Why is it safer to write a new file and rename it than to write over the old one?
Answer: If the program stops in the middle of writing over the file, the old content is gone and the new one is incomplete. A rename happens in one step, so there is always either the full old file or the full new one.

# Advanced

## Copy on write
`fork` makes a child process that has the same memory content as the parent. Copying gigabytes would be slow, so the kernel lets both share the same pages and marks them read only. When one of them writes to a page, the processor reports it, the kernel copies just that page, and the writer continues. This is copy on write. It makes `fork` fast and lets a database save a snapshot from a child process while the parent keeps working. The hidden cost is memory: if the parent changes many pages during the snapshot, each changed page exists twice. Programs that write small counters into objects, as Python does for its reference counts, copy pages even when they only read their data.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    char *data = malloc(1 << 20);
    strcpy(data, "before");
    int ready[2];
    pipe(ready);
    if (fork() == 0) {                 /* child: sees the old state */
        char signal;
        read(ready[0], &signal, 1);
        printf("child: %s\n", data);
        return 0;
    }
    strcpy(data, "after");             /* this page is copied now */
    write(ready[1], "x", 1);
    wait(NULL);
    printf("parent: %s\n", data);
    return 0;
}
```

Output:
```text
child: before
parent: after
```

Question: A program with 10 GB of memory forks to save a snapshot. Why does this not need 20 GB at once, and when could it come close?
Answer: Parent and child share all pages until one of them writes, and only changed pages are copied. If the parent changes most of its memory while the snapshot runs, most pages exist twice and the total comes close to 20 GB.

## Waiting for thousands of connections
A server with one thread per connection needs a stack and scheduling for each, even if most connections do nothing. The other way is to ask the kernel about many connections at once. On Linux, `epoll` keeps a list of the sockets you care about and returns only those that are ready to read or write. One thread can then serve thousands, because it never waits for a single one. This is the base of event loops in Node.js, nginx and Python's asyncio. The rule is that no handler may block: one slow calculation or one blocking file read stops all connections. Hand such work to a pool of threads. Normal disk files count as always ready, so this method does not help with them. Newer interfaces such as `io_uring` cover files too.

```python
import selectors, socket

selector = selectors.DefaultSelector()
pairs = [socket.socketpair() for _ in range(3)]
for number, (inside, outside) in enumerate(pairs):
    selector.register(inside, selectors.EVENT_READ, data=number)

pairs[2][1].send(b"hello")
for key, events in selector.select(timeout=1):
    print("ready:", key.data, key.fileobj.recv(100))
for inside, outside in pairs:
    inside.close()
    outside.close()
```

Output:
```text
ready: 2 b'hello'
```

Question: A server with an event loop answers thousands of clients, but one request that calculates for two seconds stops everyone. Why?
Answer: One thread handles all connections in turn. While it calculates, it cannot ask the kernel for ready sockets or serve them, so such work must go to another thread or process.

## What a container is made of
A container is not a small virtual machine. It is a normal process that the Linux kernel treats in a special way. Namespaces limit what it can see: its own process list, network, host name and file system tree. Control groups, or cgroups, limit what it can use, such as memory, processor time and number of processes. All containers share the host's kernel, so they start fast, but a hole in the kernel affects all of them. A virtual machine has its own kernel and a stronger border. Two traps come from this. A program may read the host's memory size and not its own limit, and plan too much. And at the memory limit the kernel ends the process, although the host has plenty of free memory.

```bash
sudo unshare --pid --fork --mount-proc bash -c 'ps -e'   # sees only itself
cat /proc/self/cgroup
cat /sys/fs/cgroup/memory.max                            # inside a container
```

Question: A container is killed for using too much memory while the host has 20 GB free. How is that possible?
Answer: The container has its own memory limit, set through a control group. The kernel applies that limit whatever the host has free, so the process ends when the group goes over it.
