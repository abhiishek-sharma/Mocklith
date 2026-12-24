---
title: In depth
level: advanced
---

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

### Key points

- Parent and child share all pages until one of them writes, and only changed pages are copied.

### Questions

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

### Key points

- One thread handles all connections in turn.

### Questions

Question: A server with an event loop answers thousands of clients, but one request that calculates for two seconds stops everyone. Why?
Answer: One thread handles all connections in turn. While it calculates, it cannot ask the kernel for ready sockets or serve them, so such work must go to another thread or process.

## What a container is made of
A container is not a small virtual machine. It is a normal process that the Linux kernel treats in a special way. Namespaces limit what it can see: its own process list, network, host name and file system tree. Control groups, or cgroups, limit what it can use, such as memory, processor time and number of processes. All containers share the host's kernel, so they start fast, but a hole in the kernel affects all of them. A virtual machine has its own kernel and a stronger border. Two traps come from this. A program may read the host's memory size and not its own limit, and plan too much. And at the memory limit the kernel ends the process, although the host has plenty of free memory.

```bash
sudo unshare --pid --fork --mount-proc bash -c 'ps -e'   # sees only itself
cat /proc/self/cgroup
cat /sys/fs/cgroup/memory.max                            # inside a container
```

### Key points

- The container has its own memory limit, set through a control group.

### Questions

Question: A container is killed for using too much memory while the host has 20 GB free. How is that possible?
Answer: The container has its own memory limit, set through a control group. The kernel applies that limit whatever the host has free, so the process ends when the group goes over it.
