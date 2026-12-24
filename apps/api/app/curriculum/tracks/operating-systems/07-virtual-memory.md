---
title: Virtual memory in practice
level: intermediate
---

## Page faults, demand paging and copy on write
A program of 200 MB often uses only a small part of its code in one run. Loading everything at the start would waste time and memory. With **virtual memory**, the kernel makes a promise: these addresses belong to you. It fills in real memory only when the program touches a page. This is **demand paging**.

### What happens at a page fault

When a program uses a page whose entry is not valid, the processor stops the instruction, raises a **page fault**, and enters the kernel.

1. The kernel looks up the address in its list of memory regions for this process.
2. If the address belongs to no region, or the access is not allowed, the process gets SIGSEGV.
3. Otherwise the access is legal. The kernel finds a free frame. If there is none, it must take one from somewhere.
4. It fills the frame: with zeros for new memory, or with data from a file or the swap space.
5. It writes the frame number into the page table and marks the entry as present.
6. The process runs the same instruction again, and this time it works.

If the data must come from the disk, the process waits, and the scheduler runs another one in the meantime.

### Minor and major faults

- A **minor fault** needs no disk. The page is new, or the data is already in memory because another process or the file cache has it. The cost is around a microsecond or less.
- A **major fault** reads from a disk. The cost goes from about 0.1 ms on a fast SSD to several ms on a hard disk.

This program shows that memory arrives only when it is touched.

```python
import mmap
import resource

SIZE = 1000 * mmap.PAGESIZE


def minor_faults():
    return resource.getrusage(resource.RUSAGE_SELF).ru_minflt


memory = mmap.mmap(-1, SIZE)
memory.madvise(mmap.MADV_NOHUGEPAGE)
before = minor_faults()
for start in range(0, SIZE, mmap.PAGESIZE):
    memory[start] = 1
print("first touch:", minor_faults() - before >= 1000)

before = minor_faults()
for start in range(0, SIZE, mmap.PAGESIZE):
    memory[start] = 2
print("second touch:", minor_faults() - before < 50)
```

Output:
```text
first touch: True
second touch: True
```

The first loop causes a fault for each of the 1000 pages. The second loop finds them all in place. `madvise` switches huge pages off here, because one huge page would cover many small ones.

### The price of a major fault

The effective access time shows why faults must be rare. Let memory need 100 ns and a major fault 8 ms = 8,000,000 ns. With a fault rate p, the time is (1 - p) * 100 + p * 8,000,000.

If only one access in 1000 faults, the average is about 8,100 ns, which is 80 times slower. To stay below 10 percent slowdown, p must be below 10 / 8,000,000, so about one fault in 800,000 accesses.

### Copy on write

After `fork`, parent and child have the same content in memory. The kernel does not copy it. Both page tables point to the same frames, and all entries are marked read only. When one of them writes, a fault occurs. The kernel sees that the region is allowed to be written, copies only this page, and lets the writer continue. So a page is copied only when it is needed.

This makes `fork` fast and allows useful tricks. A database can fork a child that writes a snapshot of the memory to disk. The child sees the state at the moment of the fork, while the parent goes on with changes. The hidden cost is memory. If the parent changes most of its pages during the snapshot, most pages exist twice.

### Memory-mapped files

With `mmap`, a file appears as a part of memory. Reading the memory reads the file, page by page, through page faults. Writing changes the pages, and the kernel writes them back later. Programs and shared libraries are loaded this way: starting a large program only maps its file. If two processes run it, they share the frames.

```python
import mmap
import tempfile

with tempfile.TemporaryFile() as file:
    file.write(b"status=slow;" + b"." * 5000)
    file.flush()
    with mmap.mmap(file.fileno(), 0) as view:
        print(view.find(b"slow"), len(view))
        view[7:11] = b"fast"
        view.flush()
    file.seek(0)
    print(file.read(11))
```

Output:
```text
7 5012
b'status=fast'
```

Mapping is good for random access to large files and for sharing data. It has drawbacks too. An error of the disk arrives as a signal and not as an error code, and you cannot control when a page is read.

> Asking for memory is not the same as getting it. On Linux, `malloc` of a very large block often works, because the kernel gives more promises than it has memory (**overcommit**). The problem appears later, when the program touches the pages.

### Exercise

Memory access takes 200 ns, and a page fault 5 ms on average. Which fault rate gives an effective access time of 250 ns?

### Solution

(1 - p) * 200 + p * 5,000,000 = 250. That is 200 + p * 4,999,800 = 250, so p = 50 / 4,999,800, about 0.00001. That is one fault in about 100,000 accesses.

### Key points

- With demand paging, a page gets a frame only when it is touched for the first time.
- A page fault is normal. It becomes a crash only if the access is not allowed.
- Minor faults need no disk, and major faults do and are thousands of times slower.
- Copy on write shares pages after a fork until one side writes.

### Questions

Question: Describe what the kernel does when a page fault occurs.
Answer: It checks whether the address belongs to a valid region and whether the access is allowed. If not, it sends SIGSEGV. If yes, it finds a free frame, fills it with zeros or with data from the disk, updates the page table and lets the program repeat the instruction.

Question: What is the difference between a minor and a major page fault?
Answer: A minor fault is solved without the disk, because the page only needs a fresh frame or is already in memory. A major fault must read data from the disk or swap, which takes thousands of times longer. Many major faults are a sign of too little memory.

Question: A process with 10 GB of memory forks to write a snapshot. Why does this not need 20 GB, and when could it come close?
Answer: Both processes share all pages until one of them writes, and only changed pages are copied. If the parent changes most of its memory while the snapshot runs, most pages exist twice, and the use comes close to 20 GB.

Question: What are the benefits of mapping a file into memory instead of reading it?
Answer: The program uses the file like an array, only the touched pages are loaded, and several processes share the same frames without extra copies into their buffers. The drawbacks are less control over when reading happens and errors that arrive as signals.

## Page replacement and thrashing
When all frames are in use and a new page is needed, one page must go. If the kernel chooses a page that is needed again soon, it causes another fault. A **page replacement algorithm** makes this choice.

### Four algorithms

- **FIFO** removes the page that was loaded first. It is simple, but it may remove a page that is in constant use.
- **Optimal** (OPT) removes the page that will not be used for the longest time. It has the fewest faults possible, but nobody knows the future. It serves as a measure for the others.
- **LRU** (least recently used) removes the page that was not used for the longest time. It uses the past to guess the future and works well for most programs.
- **Clock** (second chance) comes close to LRU at a low cost. More about it below.

You count the faults on a **reference string**, the list of pages in the order of use.

```python
def count_faults(references, frames, method):
    memory, last_use, faults = [], {}, 0
    for time, page in enumerate(references):
        if page not in memory:
            faults += 1
            if len(memory) == frames:
                if method == "FIFO":
                    victim = memory[0]
                elif method == "LRU":
                    victim = min(memory, key=last_use.get)
                else:
                    rest = references[time + 1:]
                    victim = max(memory, key=lambda p: rest.index(p)
                                 if p in rest else len(rest))
                memory.remove(victim)
            memory.append(page)
        last_use[page] = time
    return faults


pages = [1, 2, 3, 2, 4, 1, 5, 2, 1, 3, 4, 1, 2, 5]
for method in ("FIFO", "LRU", "OPT"):
    print(method, [count_faults(pages, n, method) for n in (3, 4)])

odd = [3, 2, 1, 0, 3, 2, 4, 3, 2, 1, 0, 4]
print("FIFO", [count_faults(odd, n, "FIFO") for n in (3, 4)])
```

Output:
```text
FIFO [12, 7]
LRU [11, 8]
OPT [8, 6]
FIFO [9, 10]
```

To do it by hand, draw one column for each reference with the pages in memory, and mark the faults. Remember that the first loads count as faults too.

The last line is a surprise: with FIFO, four frames cause more faults than three. This is **Belady's anomaly**. It cannot happen with LRU or OPT. With them, the pages held by n frames are always also among the pages held by n + 1 frames. Algorithms with this property are called **stack algorithms**.

### Why real systems do not use exact LRU

Exact LRU would need a time stamp or a list update on every memory access. That is impossible at full speed. The hardware offers only one thing: the **accessed bit**, which it sets when a page is used.

The **clock algorithm** uses it. All frames form a circle with a hand. When a frame is needed, look at the page under the hand. If its bit is 1, set it to 0 and move on: the page gets a second chance. If its bit is 0, replace the page. A page in constant use gets its bit set again before the hand returns.

An improved version also looks at the dirty bit. The best victim is a page that was neither used nor changed, because it can be dropped without writing.

Linux keeps lists of more and less active pages and moves pages between them with the help of the accessed bit. Newer kernels can sort pages into several generations by age. A page that is read once, for example during a backup, should not push out pages that are in constant use.

### Local or global

With **global replacement**, the kernel may take a frame from any process. With **local replacement**, each process has its own set of frames and replaces only its own pages. Global use of memory is better on the whole, but one greedy process can slow down the others. Memory limits for containers add a local border.

### The working set and thrashing

Programs show **locality**. They use a small set of pages for a while (temporal and spatial locality) and then move to another set. The pages used in the last period form the **working set**.

If the working sets of all active processes fit into memory, faults are rare. If they do not fit, each process steals frames that another one needs at once. All processes wait for the disk, and nearly no work gets done. This is **thrashing**.

```text
 useful
 work     |            ______
          |        ___/      \
          |     __/           \
          |   _/               \____  thrashing
          +------------------------------> number of active processes
```

An old trap made it worse: the processor use falls, the system thinks it has room, starts more programs, and the situation gets worse still.

What helps against thrashing: run fewer processes at the same time, add memory, give a process a limit, or fix a program that uses more memory than it needs. More processor power does not help.

> When a machine is very slow, the disk is busy, and the processors mostly wait, check paging before anything else. In `vmstat 1`, the columns `si` and `so` show the pages that move between memory and swap. Constant values above zero in both are a clear sign.

### Exercise

Count the faults for the reference string 7, 1, 2, 7, 3, 1, 7, 4 with three frames, for FIFO and for LRU.

### Solution

FIFO: 7, 1, 2 (3 faults), 7 hit, 3 replaces 7 (4), 1 hit, 7 replaces 1 (5), 4 replaces 2 (6). That is 6 faults.

LRU: 7, 1, 2 (3 faults), 7 hit, 3 replaces 1, because 1 is the oldest use (4), 1 replaces 2 (5), 7 hit, 4 replaces 3 (6). That is 6 faults too. The two methods fail at different places: LRU kept page 7, which is used often.

### Key points

- OPT is the best possible and only a measure. LRU guesses the future from the past.
- With FIFO, more frames can cause more faults. This is Belady's anomaly.
- The clock algorithm comes close to LRU with one accessed bit for each page.
- Thrashing begins when the working sets of the active processes do not fit into memory.

### Questions

Question: Why is exact LRU not used for pages in a real kernel?
Answer: It would have to record the order of every single memory access, which is far too expensive. The hardware only sets an accessed bit. Kernels use approximations such as the clock algorithm or lists by age, which need little work and behave similarly.

Question: What is Belady's anomaly?
Answer: With some algorithms, such as FIFO, giving a process more frames can cause more page faults. LRU and the optimal algorithm cannot show it, because the pages they keep with n frames are always a subset of those with n + 1 frames.

Question: How does the clock algorithm work?
Answer: The frames form a circle with a pointer. If the page at the pointer has its accessed bit set, the bit is cleared and the pointer moves on. The first page with a cleared bit is replaced. So a page that was used since the last round survives.

Question: What is thrashing, and how do you stop it?
Answer: The active processes need more pages than there are frames, so they spend their time on page faults and not on work. Reduce the number of active processes, add memory or lower the memory use of the program. A faster processor does not help, because the time goes into waiting for the disk.

## How memory is given out: malloc, buddy and slab
Two different parts of the system give out memory. The **kernel** gives whole pages to processes and uses memory for its own objects. The **allocator** in your process, such as `malloc`, cuts these pages into the small pieces that programs ask for. Knowing both explains leaks, waste and slow programs.

### The buddy system

The kernel needs groups of pages that lie next to each other. The **buddy system** keeps free blocks in sizes of powers of two: 1, 2, 4, 8 pages and so on. For a request, it takes the next larger power of two. If only a larger block is free, it is split into two halves, the buddies. One half is used or split further. When a block is freed and its buddy is free too, both are joined again.

Finding the buddy is simple. For a block of size s at address a, the buddy is at `a XOR s`.

```python
class Buddy:
    def __init__(self, order):
        self.free = {n: set() for n in range(order + 1)}
        self.free[order].add(0)
        self.top = order

    def take(self, pages):
        order = max(pages - 1, 0).bit_length()
        size = next((n for n in range(order, self.top + 1) if self.free[n]), None)
        if size is None:
            return None
        block = min(self.free[size])
        self.free[size].remove(block)
        while size > order:
            size -= 1
            self.free[size].add(block + 2**size)
        return block, order

    def give(self, block, order):
        while order < self.top and block ^ 2**order in self.free[order]:
            self.free[order].remove(block ^ 2**order)
            block = min(block, block ^ 2**order)
            order += 1
        self.free[order].add(block)


memory = Buddy(4)
a, b = memory.take(3), memory.take(1)
print(a, b, memory.free)
memory.give(*a)
memory.give(*b)
print(memory.free)
```

Output:
```text
(0, 2) (4, 0) {0: {5}, 1: {6}, 2: set(), 3: {8}, 4: set()}
{0: set(), 1: set(), 2: set(), 3: set(), 4: {0}}
```

The memory has 16 pages. The request for 3 pages gets a block of 4 at page 0, and the request for 1 page gets page 4. After both are given back, all buddies join, and one block of 16 is left. Joining is fast, and that is the strength of the method. The weakness is internal fragmentation: 3 pages use 4, and 33 pages would use 64.

### The slab allocator

The kernel often needs many small objects of the same type, such as process records. A **slab allocator** keeps a cache for each type. It takes some pages from the buddy system and cuts them into slots of exactly the right size. A freed object goes back to the list of its type and is used again at once. There is almost no waste, and no search. You can see the caches in `/proc/slabinfo`.

### malloc in user space

A call of `malloc(100)` normally makes no system call. The allocator has a stock of memory from the kernel and looks in its lists of free pieces, sorted by size. Only when nothing fits does it ask the kernel for more, with `brk` (move the end of the heap) or `mmap` (a new region, used for large requests).

Before each block, a typical allocator stores its size. So `free` needs only the address. Neighbors that are free are joined.

Several facts follow from this:

- `free` often does not return memory to the kernel. The allocator keeps it for the next request. So a process can stay large after its work is done.
- One small block that is still in use at the end of the heap can keep a large free area from going back.
- A write beyond the end of a block destroys the allocator's own data. The crash comes later, at an innocent `malloc` or `free`.
- Allocators for programs with many threads give each thread its own small stock, so that threads do not wait for one lock.

### Common memory errors

| Error | What happens | How to find it |
|---|---|---|
| Leak | Memory is never freed, and use grows | Leak checker, heap profile |
| Use after free | Data was given to someone else | Address sanitizer |
| Double free | Allocator data is damaged, or it is exploited | Address sanitizer |
| Overflow of a buffer | Neighbors are overwritten | Address sanitizer |
| Reading memory that was never set | Random behavior | Memory sanitizer, valgrind |

```bash
gcc -g -fsanitize=address,undefined app.c -o app && ./app
valgrind --leak-check=full ./app
```

The sanitizer adds checks when the program is compiled, so it is much faster than valgrind, which simulates the processor.

### Garbage collection

Languages such as Java, Go, Python and JavaScript free memory by themselves. The programmer cannot free too early, but leaks are still possible: an object that a global list still holds is never collected. The usual reasons are caches without a limit and listeners that nobody removes.

### Stack or heap?

| Property | Stack | Heap |
|---|---|---|
| Speed | One register change | Search in lists, sometimes a lock |
| Lifetime | Until the function returns | Until it is freed |
| Size | Small limit | Up to the memory limit |
| Order | Last in, first out | Any |
| Typical error | Overflow | Leak, fragmentation |

> Never return the address of a local variable in C. The stack space is used again by the next function call, and the pointer then leads to other data.

### Exercise

A buddy system with blocks from 1 to 64 pages is completely free. Requests come for 5, 20 and 9 pages. Which blocks do they get, and how many pages are lost inside the blocks?

### Solution

5 needs 8, 20 needs 32, and 9 needs 16. The 64 pages are split into 32 + 32, the first 32 into 16 + 16, and the first 16 into 8 + 8. The 5 pages get pages 0 to 7. The 20 pages get the second half, 32 to 63. The 9 pages get 16 to 31. The waste is 3 + 12 + 7 = 22 pages.

### Key points

- The buddy system gives out powers of two and joins free neighbors quickly.
- A slab allocator keeps slots of the exact size for objects of one type.
- malloc usually works without a system call, and free often keeps the memory in the process.
- Use sanitizers in tests to find overflows, use after free and leaks.

### Questions

Question: Does free return memory to the operating system?
Answer: Often not at once. The allocator keeps the memory for later requests, and it can return only certain areas, such as large mapped blocks or a free end of the heap. So the size of a process may stay high although the program has freed its data.

Question: Why does the kernel use a slab allocator on top of the buddy system?
Answer: The buddy system gives out whole pages in powers of two, which would waste a lot for objects of some hundred bytes. The slab allocator cuts pages into slots of exactly the needed size and reuses freed objects at once, so it is fast and wastes little.

Question: How can a program in a language with garbage collection have a memory leak?
Answer: The collector frees only objects that nothing refers to. If a growing global map, a cache without a limit or a registered listener still refers to objects that are no longer needed, they stay forever. A heap profile shows which references keep them alive.

Question: A C program crashes inside malloc. Is malloc broken?
Answer: Almost certainly not. Earlier code probably wrote past the end of a block or freed a block twice and damaged the allocator's lists. Run the program with an address sanitizer, which stops at the first wrong access.

## Reading memory numbers on Linux
"How much memory does this program use?" sounds simple, but Linux gives several answers. Reading them wrongly leads to false alarms and to missed problems.

### The numbers of a process

| Name | Meaning |
|---|---|
| **VSZ** (virtual size) | All mapped addresses, also pages that were never touched |
| **RSS** (resident set size) | Pages that are in physical memory now, shared ones included |
| **PSS** (proportional) | Like RSS, but a shared page is divided among its users |
| **USS** (unique) | Pages that only this process has |

VSZ is often huge and says little. RSS is useful, but the sum over all processes is too high, because shared libraries are counted several times. PSS can be added up. USS is what you would gain by ending the process.

```bash
ps -o pid,vsz,rss,cmd -p 4321
grep -E 'Rss|Pss|Private' /proc/4321/smaps_rollup
```

This program shows the difference between a promise and real memory.

```python
import mmap


def resident_mib():
    with open("/proc/self/statm") as file:
        pages = int(file.read().split()[1])
    return pages * mmap.PAGESIZE / 2**20


start = resident_mib()
memory = mmap.mmap(-1, 64 * 2**20)
after_mapping = resident_mib() - start
memory.write(b"x" * (64 * 2**20))
after_writing = resident_mib() - start
print("mapped 64 MiB, resident grew by less than 1:", after_mapping < 1)
print("wrote 64 MiB, resident grew by 60 or more:", after_writing >= 60)
```

Output:
```text
mapped 64 MiB, resident grew by less than 1: True
wrote 64 MiB, resident grew by 60 or more: True
```

### The numbers of the machine

```text
$ free -m
               total        used        free      shared  buff/cache   available
Mem:           15800        5200         600         300       10000       10100
Swap:           2047           0        2047
```

Only 600 MiB are free, but nothing is wrong. Linux uses memory that nobody needs for the **page cache**, which keeps file data for later reads. When programs need more, the kernel drops clean cache pages at once. So look at **available**, the estimate of what new programs can get without swapping. Here it is 10,100 MiB.

### Swap

**Swap** is space on disk for pages that belong to no file, such as heap and stack. (Pages of files are simply written back or dropped.) A little use of swap is normal: pages that were not touched for hours are better off on the disk. Constant traffic in both directions is bad. The setting `vm.swappiness` controls how the kernel weighs dropping file cache against swapping. Some systems use compressed memory as swap (zram), which is much faster than a disk.

### When nothing is left

If the kernel cannot find memory for a request, the **OOM killer** (out of memory) chooses a process and ends it with SIGKILL. It gives points mainly by memory use. A service can lower its risk with `oom_score_adj`. The victim is often the largest process, for example the database, and not always the one with the leak.

```bash
journalctl -k | grep -i -E 'out of memory|oom'
cat /proc/4321/oom_score
```

With a memory limit for a control group, the same thing happens inside the group, even if the machine has plenty of free memory. The kernel first tries to free cache of that group. The files that a container reads and writes count toward its limit too, but clean cache is easy to drop.

### Finding a leak

1. Watch RSS over hours. A cache that fills and then stays level is no leak. A steady climb is.
2. Compare it with the load. Does the memory go down after the traffic goes down? If it stays high but does not grow, the allocator may just keep it.
3. Take two heap profiles some time apart and compare them. The type that grew is your suspect.
4. Check things outside of the heap: threads (each has a stack), open files, mapped files.

### Pressure instead of size

Newer kernels report **pressure stall information** in `/proc/pressure/memory`. It shows in percent how much time tasks lost while waiting for memory. This is a better alarm than "95 percent used", because it measures the harm.

> Do not empty the page cache in regular jobs because "memory is full". The next reads must then come from the disk, and the system gets slower.

### Exercise

A server has 16 GB. `free` shows 300 MB free, 9 GB buff/cache and 9.2 GB available. Swap is not used. A colleague wants to add memory. What do you say?

### Solution

There is no shortage. Programs use about 6.5 GB, and the rest is file cache that the kernel gives back when needed. The value to look at is available, 9.2 GB. More memory would help only if the cache is too small for the files in use, which you would see as many disk reads.

### Key points

- VSZ counts promises, RSS counts pages in memory, and PSS divides shared pages fairly.
- Low free memory is normal on Linux. Look at available.
- Steady traffic to and from swap is a problem, but a filled swap alone is not.
- The OOM killer ends a process with SIGKILL, so the reason is in the kernel log and not in the log of the program.

### Questions

Question: What is the difference between VSZ and RSS?
Answer: VSZ is the size of all mapped addresses, including pages that were never touched or are on disk. RSS is the part that is in physical memory now. A program can have a VSZ of many gigabytes and a small RSS.

Question: `free` shows only 2 percent free memory. Is the server in trouble?
Answer: Not necessarily. Linux uses idle memory as a cache for files and gives it back when programs need it. Look at the available column and at swap traffic. Only if available is low and pages move in and out constantly is there a shortage.

Question: Your database process disappeared without a message in its own log. What do you check?
Answer: The kernel log for a line of the OOM killer. A process killed with SIGKILL cannot write a last message. Then find out which process really used the memory, because the victim is often just the largest one, and check the limits of its control group.

Question: Why is the sum of the RSS of all processes larger than the physical memory in use?
Answer: Pages that several processes share, such as the code of the C library, are counted in the RSS of each of them. PSS divides each shared page by the number of its users, so its sum is meaningful.
