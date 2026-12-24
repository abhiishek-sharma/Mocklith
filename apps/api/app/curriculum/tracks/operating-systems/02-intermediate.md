---
title: Going further
level: intermediate
---

## Scheduling and context switches
There are usually more threads than processor cores, so the scheduler gives each a short time on a core and then lets another run. Changing from one to another is a context switch: the registers of the old one are saved and those of the new one are loaded. The switch itself takes only microseconds, but the new thread often finds that its data is no longer in the processor's cache, which costs more. A thread that waits for the disk or network is taken off the core and uses no processor time. So a thousand waiting threads can be fine, while a hundred that all calculate on eight cores only slow each other down. Match the number of calculating threads to the number of cores.

```bash
nproc
vmstat 1 3                       # column cs: context switches per second
pidstat -w -p "$PID" 1 3
```

### Key points

- Only eight can run at once.

### Questions

Question: You start 200 threads for heavy calculation on 8 cores, and it gets slower than with 8 threads. Why?
Answer: Only eight can run at once. The rest cause context switches, lose cached data and use memory for their stacks, without adding any real capacity.

## Page faults, swap and running out of memory
When a program touches a page that is not in real memory, the processor stops it and calls the kernel. This is a page fault. It is often harmless: the kernel hands out a new page or finds it already loaded, and the program continues. A major fault must read from disk, which is thousands of times slower. When memory gets short, the kernel drops file pages it can read again and moves other pages to swap space on disk. If the active programs need more than there is, the system spends its time moving pages. This is called thrashing. On Linux, when nothing is left, the out of memory killer ends a process. The victim is often the largest one, which is not always the one with the leak.

```bash
free -m
ps -o pid,rss,maj_flt,cmd --sort=-rss | head -5
journalctl -k | grep -i "out of memory"
```

### Key points

- The kernel may have ended it because the system ran out of memory.

### Questions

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

### Key points

- If the program stops in the middle of writing over the file, the old content is gone and the new one is incomplete.

### Questions

Question: Why is it safer to write a new file and rename it than to write over the old one?
Answer: If the program stops in the middle of writing over the file, the old content is gone and the new one is incomplete. A rename happens in one step, so there is always either the full old file or the full new one.
