---
title: The basics
level: basic
---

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

### Key points

- The thread shares memory with the main program, so its change is visible.

### Questions

Question: A thread and a child process both add an item to the same list. Why does the main program see only one of the changes?
Answer: The thread shares memory with the main program, so its change is visible. The child process has its own memory, so it changes only its own copy of the list.

## User mode and system calls
A normal program may not touch the disk, the network or another program's memory directly. The processor runs it in user mode, with limited rights. The kernel, the core of the operating system, runs with full rights. When a program needs something from outside, it asks the kernel with a system call, such as `open`, `read` or `write`. The processor changes to kernel mode, the kernel checks the rights, does the work and returns. This border protects the system from bad programs. It also costs time, much more than a normal function call. That is why programs read files in large blocks and collect small writes in a buffer: one call for 8,000 bytes is far cheaper than 8,000 calls for one byte.

```bash
strace -c cat /etc/hostname
```

### Key points

- Each write is a system call, and changing to the kernel and back costs far more than copying one byte.

### Questions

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

### Key points

- The address is virtual.

### Questions

Question: Two processes print the same memory address but have different values there. How is that possible?
Answer: The address is virtual. Each process has its own table that maps it to a different place in real memory, so the same number leads to different data.
