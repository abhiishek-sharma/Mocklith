---
title: Interview preparation
level: advanced
---

## How operating system questions are asked
Interviewers use operating systems to see how deep your understanding goes. The first question is often simple. The next ones follow your answer: "And what happens then?" You need clear short answers and the ability to go one or two levels deeper.

### The four kinds of questions

1. **Definitions and comparisons**: process and thread, mutex and semaphore, paging and segmentation.
2. **Mechanisms**: what happens at a page fault, a system call, a context switch.
3. **Calculations**: scheduling charts, address translation, page faults, disk time.
4. **Situations**: a server is slow, a program hangs, a process was killed.

For entry-level jobs, the first three are common. For backend, platform and system jobs, the fourth decides.

### A structure for every answer

- Start with one sentence that answers the question.
- Explain the mechanism in the order in which it happens.
- Add the reason or the price: why is it done this way, what does it cost?
- Give a small example, if possible one from your own work.

Compare two answers to "What is a semaphore?" A weak one is: "It is something for synchronization between processes." A strong one is: "It is a counter with two atomic operations. Wait lowers it and sleeps at zero, and signal raises it and wakes a waiter. I use it to limit how many threads do something at once, for example five downloads. For protecting data, I would use a mutex, because it has an owner."

### Comparisons to know by heart

| Pair | The main difference |
|---|---|
| Process, thread | Own address space, or shared with the others in the process |
| Program, process | A file, or a running instance |
| User mode, kernel mode | Limited instructions, or all |
| System call, interrupt | Asked for by the program, or caused by a device |
| Preemptive, cooperative | The kernel can take the processor, or the task gives it up |
| Mutex, semaphore | Has an owner and protects data, or counts and signals |
| Spinlock, mutex | Waits actively, or sleeps |
| Deadlock, starvation | A circle that never ends, or one that is never chosen |
| Paging, segmentation | Fixed size and no external fragmentation, or logical parts |
| Page, frame | Virtual piece, or physical piece |
| TLB miss, page fault | Translation not cached, or page not present or not allowed |
| Hard link, symlink | Another name for the inode, or a file with a path |
| Zombie, orphan | Ended and not collected, or running without its parent |
| VM, container | Own kernel, or shared kernel |

### Typical follow-up questions

| First question | What often comes next |
|---|---|
| What is a process? | What is in its memory? What is in the control block? |
| What is a context switch? | Why is it expensive? Why cheaper between threads? |
| What is virtual memory? | What happens at a page fault? What is thrashing? |
| What is a deadlock? | Which conditions? How do you prevent it in your code? |
| What does fork do? | Is all memory copied? What about threads and open files? |
| How does epoll work? | Why is it better than one thread per client? What must a handler not do? |

Prepare the right column too. If you answer the first question well, you will surely get there.

### When you do not know

Do not guess with confidence. Say what you know and reason from there: "I have not used huge pages, but I know that the TLB has few entries. Larger pages would cover more memory with the same entries, so I expect fewer misses for a large random workload." This shows understanding, and interviewers value it more than a memorized line.

### Draw it

Many topics become easy with a small picture: the states of a process, the levels of a page table, a Gantt chart, the wait-for graph. In a remote interview, use plain text. Say what each part means while you draw.

> Never invent experience. If you say "I tuned the scheduler", the next question is how, and what you measured. A small true example is better than a large invented one.

### Exercise

Answer in at most four sentences: "What happens when you type `ls` in a shell and press Enter?" Then name three points at which the interviewer could go deeper.

### Solution

"The shell reads the line, finds the program ls in the folders of PATH, and forks. The child runs exec, which loads ls into its address space, while the shell waits. ls opens the current directory, reads the names with system calls, and writes them to descriptor 1, which leads to the terminal. It exits, the shell collects the exit code and shows the prompt again."

Deeper points: copy on write at fork, how exec maps the program and loads pages on demand, and how the terminal and its descriptors work. Others are zombies, or how the key press reached the shell (interrupt, driver, terminal).

### Key points

- Give a one-sentence answer first, then the mechanism, then the reason or price, then an example.
- Prepare the follow-up questions, not only the definitions.
- If you do not know something, reason aloud from what you know.
- Never claim experience that you do not have.

### Questions

Question: Explain virtual memory to a colleague in under a minute.
Answer: Each process uses its own virtual addresses, and the hardware translates them to physical memory page by page with tables from the kernel. So processes are protected from each other, memory need not be in one piece, and pages are loaded only when they are used. If a page is missing, a page fault lets the kernel load it. The price is the translation, which the TLB makes cheap.

Question: What is the most important difference between a process and a thread, and when does it matter in practice?
Answer: Threads share the address space, and processes do not. So threads exchange data quickly but need locks, and one crash ends them all. I choose processes when I need isolation, such as for foreign code, and threads for work on common data.

Question: Why do interviewers ask what happens when you run a command?
Answer: The question touches nearly every part of an operating system: processes, memory, files, descriptors, scheduling and terminals. The candidate can show depth where they are strong, and the interviewer can go deeper at any point.

## Numerical problems with full solutions
Calculation tasks give safe points if you follow a fixed method. Write down the units, state your assumptions, and check the result at the end. This lesson has one task of each common type, with new numbers.

### Scheduling

Jobs: P1 (arrival 0, burst 6), P2 (1, 4), P3 (3, 2). Round robin with a quantum of 2. New arrivals enter the queue before an interrupted job.

| Time | Runs | Queue afterwards |
|---|---|---|
| 0 to 2 | P1 (4 left) | P2, P1 |
| 2 to 4 | P2 (2 left) | P1, P3, P2 |
| 4 to 6 | P1 (2 left) | P3, P2, P1 |
| 6 to 8 | P3 done | P2, P1 |
| 8 to 10 | P2 done | P1 |
| 10 to 12 | P1 done | empty |

Turnaround: 12 - 0 = 12, 10 - 1 = 9, 8 - 3 = 5. Waiting: 12 - 6 = 6, 9 - 4 = 5, 5 - 2 = 3. The average waiting time is 14 / 3 = 4.67. Check: the finish time of the last job equals the sum of all bursts, 12, because there was no gap.

### Address translation

Virtual addresses have 20 bits, pages have 2 KiB, and an entry has 4 bytes. Page 5 is in frame 12. Translate 0x02A7C.

- Offset: 2 KiB = 2^11, so 11 bits. Page number: 20 - 11 = 9 bits, so 512 pages.
- Table: 512 * 4 = 2 KiB. It fits exactly into one page.
- 0x02A7C = 10,876. 10,876 / 2,048 = 5, rest 636.
- Physical: 12 * 2,048 + 636 = 25,212 = 0x627C.

With an offset of 11 bits, you cannot simply keep the last three hexadecimal digits. Do it with a division or in binary.

### Two-level tables

Virtual addresses have 32 bits, pages 4 KiB, entries 4 bytes. Each table should fill one page. One table then has 4096 / 4 = 1024 entries, so 10 bits per level. The split is 10 + 10 + 12. A process uses 3 MiB of code at the start and 1 MiB of stack at the end of its address space. How much memory do its tables need?

One second-level table covers 1024 * 4 KiB = 4 MiB. The code needs one, and the stack needs one. With the top table, there are 3 tables = 12 KiB, compared with 4 MiB for a flat table. (This assumes that both regions lie inside one aligned range of 4 MiB each.)

### Effective access time with page faults

TLB 2 ns, hit rate 95 percent, memory 90 ns, one-level table. One of 200,000 accesses causes a page fault of 6 ms.

- Without faults: 0.95 * 92 + 0.05 * 182 = 87.4 + 9.1 = 96.5 ns.
- Faults add 6,000,000 / 200,000 = 30 ns.
- Total: about 126.5 ns.

One fault in 200,000 accesses already costs a third more.

### Checking with a program

You can verify your work with a few lines. In an interview, do the same check in your head with rounded numbers.

```python
def physical(virtual, page_size, frames):
    page, offset = divmod(virtual, page_size)
    return hex(frames[page] * page_size + offset)


def access_time(tlb, hit, memory, fault_every, fault_ns):
    base = hit * (tlb + memory) + (1 - hit) * (tlb + 2 * memory)
    return round(base + fault_ns / fault_every, 1)


def largest(block, pointer, direct, levels):
    per_block = block // pointer
    count = direct + sum(per_block**n for n in range(1, levels + 1))
    return count * block


print(physical(0x02A7C, 2048, {5: 12}))
print(access_time(2, 0.95, 90, 200_000, 6_000_000), "ns")
print(largest(1024, 4, 8, 2) / 2**20, "MiB")
```

Output:
```text
0x627c
126.5 ns
64.2578125 MiB
```

### File size

Blocks of 1 KiB, pointers of 4 bytes, 8 direct pointers, one single and one double indirect pointer. A block holds 256 pointers. Blocks: 8 + 256 + 65,536 = 65,800. The largest file is 65,800 KiB, about 64.3 MiB.

### Disk time

A disk turns 10,000 times per minute, the average seek takes 4 ms, and a track holds 500 sectors of 512 bytes. How long does it take to read one random sector?

One turn takes 6 ms, so the average delay is 3 ms. One sector passes in 6 / 500 = 0.012 ms. In total: 4 + 3 + 0.012 = 7.012 ms. A full track, read after one seek and one delay, takes 4 + 3 + 6 = 13 ms for 250 KB. So 500 times more data takes only twice as long.

### Formulas

| Task | Formula |
|---|---|
| Waiting time | finish - arrival - burst |
| Offset bits | log2(page size) |
| Flat table | 2^(address bits - offset bits) * entry size |
| Access time | h * (tlb + m) + (1 - h) * (tlb + (levels + 1) * m) |
| Rotation delay | 30,000 / rpm in ms |
| Parallel speedup | 1 / ((1 - p) + p / n) |
| Processes after n forks | 2^n |

> State your assumptions about ties, about the order of new arrivals and about whether the first page loads count as faults. If the expected answer differs, the interviewer sees that your method is right.

### Exercise

A system has 3 processes, and each needs at most 4 units of the same resource. What is the smallest number of units for which a deadlock is impossible?

### Solution

In the worst case, each process holds one unit less than its maximum: 3 * 3 = 9 units, and all wait. With one unit more, 10, at least one process can finish and release its units. In general: n * (max - 1) + 1.

### Key points

- Write units and powers of two first, then calculate.
- Check scheduling results: without gaps, the last finish time is the sum of the bursts.
- The offset never changes in a translation.
- A deadlock is impossible with n * (max - 1) + 1 units of one resource.

### Questions

Question: A system has 48-bit virtual addresses, 4 KiB pages and 8-byte entries. How many levels does the page table need if each table fills one page?
Answer: The offset takes 12 bits, so 36 bits remain. A table holds 4096 / 8 = 512 = 2^9 entries, so each level covers 9 bits. 36 / 9 = 4 levels.

Question: How long is the average rotational delay of a disk with 15,000 turns per minute?
Answer: One turn takes 60,000 ms / 15,000 = 4 ms. On average, half a turn is needed, so 2 ms.

Question: Five processes each need up to 3 units of a resource. How many units rule out a deadlock?
Answer: In the worst case each holds 2 and waits for a third, which is 10 units. With 11 units, one process can always finish, so 11 are enough.

Question: How many times is "A" printed by `fork(); fork(); printf("A\n");` and by `fork() && fork(); printf("A\n");`?
Answer: The first prints it four times, because two calls in a row give four processes. In the second, the child of the first fork gets 0, so it skips the second fork. Only the parent runs it, which makes three processes and three lines.

## Tricky cases and common wrong ideas
Some statements are repeated so often that they sound true. Interviewers use them to separate understanding from memorized lines. For each one below, try to say what is wrong before you read on.

### Processes and threads

**"A thread that waits uses processor time."** A blocked thread is not in the run queue and uses none. It only uses memory. A thousand waiting threads can be fine, while a hundred calculating threads on eight cores are too many.

**"More threads make a program faster."** Only until the cores, the memory bandwidth, a lock or the database is the limit. After that, more threads make it slower.

**"A system call is a context switch."** It is a change of the mode. The same thread continues in the kernel. A context switch follows only if the call has to wait or the scheduler decides so.

**"volatile makes a variable safe for threads" (in C).** It stops the compiler from removing or caching accesses. It gives neither atomic operations nor an order between threads. Use atomics or locks. In Java, `volatile` does give order and visibility, but `count++` is still not atomic.

**"One processor core means no race conditions."** The timer can interrupt between reading and writing. So races are possible with one core too.

### Memory

**"Virtual memory means swap."** Swap is one possible use. Virtual memory is the separate address space of each process with its translation, and it exists without any swap.

**"A page fault is an error."** It is a normal event. Only an access to a forbidden address becomes an error.

**"Free memory is good."** Memory that nobody uses helps nobody. A healthy Linux server shows little free memory and much cache.

**"malloc returned a pointer, so the memory exists."** With overcommit, the frames come only with the first access. The program can be killed later, in a completely innocent line.

**"The stack is faster memory than the heap."** Both are in the same memory. The stack is faster to **give out**, because it moves only one register, and its top is usually in the cache.

### Files

**"rm frees the space."** Only if it was the last name and no process has the file open.

**"write returned, so the data is safe."** It is in the page cache. Only fsync brings it to the device.

**"close writes the data to the disk."** It does not. It gives the descriptor back. The kernel still writes the data later.

### A small test with code

What does this program print? Think first, then read on.

```c
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int value = 5;
    int *place = &value;
    if (fork() == 0) {
        *place = 99;
        _exit(*place == 99 ? 0 : 1);
    }
    int status;
    wait(&status);
    printf("child saw 99: %s\n", WEXITSTATUS(status) == 0 ? "yes" : "no");
    printf("parent still has %d\n", *place);
    return 0;
}
```

Output:
```text
child saw 99: yes
parent still has 5
```

Both processes use the same virtual address, but it leads to different frames after the write. This is the answer to the question "two processes print the same address and different values, how can that be?"

### Synchronization

**"Reading does not need a lock."** It does if somebody else writes at the same time. The reader can see a half-changed structure. Reading without a lock is safe only if nobody writes, or with atomic values.

**"Semaphore with 1 is the same as a mutex."** It works in simple cases, but it has no owner. Another thread can release it by mistake, and there is no priority inheritance.

**"sleep(1) solves the race."** It makes the bug rarer and harder to find. Only a real synchronization guarantees an order.

**"Double-checked locking is always safe."** Checking a variable without the lock, then locking and checking again, works only if the variable is atomic with the right order. Otherwise a thread can see the pointer before the object behind it is complete.

### Signals and ending

**"kill ends a process."** It sends a signal. By default it is SIGTERM, which a process can handle or ignore.

**"kill -9 always works."** Not on a zombie, which has ended already, and not while a process is in an uninterruptible wait.

> If a question contains "always" or "never", look for the exception. It is often the point of the question.

### Exercise

A colleague says: "Our counter is only one line, `total += amount`, so it is atomic. Also, we run on a single core." Write a reply of three sentences.

### Solution

"The line consists of three steps: read, add and write. Even on a single core, the scheduler can switch between them, and then an update is lost. Please use an atomic add, or protect the counter with the lock that also protects the other fields."

### Key points

- A system call changes the mode, and only a switch of threads is a context switch.
- Virtual memory is more than swap, and a page fault is not an error.
- write, close and rm do less than many people think.
- Races exist on a single core too, and reading can need a lock.

### Questions

Question: Two processes print the same pointer value but different content. How is this possible?
Answer: The value is a virtual address. Each process has its own page table, so the same address leads to different frames. After a fork, this is normal as soon as one of them writes.

Question: Is `count++` safe if only one thread writes and others read?
Answer: No update is lost, because there is a single writer. But in C or C++, a normal variable is still a data race, so the behavior is undefined, and readers may see old values. Declare it atomic. If several values belong together, readers also need a lock to see a consistent set.

Question: Why does adding a sleep before reading a shared result not fix a race?
Answer: It only makes the wrong order less likely. Under load, the other thread can take longer than the sleep. Use join, a condition variable or a semaphore, which guarantee that the result is ready.

Question: A process ignores `kill 4321`. What are the possible reasons?
Answer: The command sends SIGTERM, which the process may handle, ignore or block. It may also be stopped, in an uninterruptible wait, or already a zombie. Check the state with ps before you use SIGKILL.

## Long scenarios with complete answers
In these questions, there is no single right word. The interviewer wants to see how you collect facts, form a guess and test it. Read the situation, plan your steps, and compare with the answer.

### Scenario 1: the service that dies at night

**The situation.** A service on a Linux server disappears about every third night. Its own log ends in the middle of normal work.

A program that ends without a last line was probably killed from outside, or it crashed hard.

1. I look at how it ended. `systemctl status` shows the exit code or the signal. SIGKILL points to the OOM killer or to an operator. SIGSEGV points to a memory error.
2. For SIGKILL, I search the kernel log around that time: `journalctl -k --since "02:00"`. The report of the OOM killer lists all processes with their memory.
3. The victim is not always the guilty one. I compare the list with a normal day. Perhaps a backup starts at two and needs 6 GB.
4. If our service grows by itself, I record its RSS over some days and take heap profiles.
5. Short term, I set a memory limit for the backup and `Restart=on-failure` for the service. Long term, I fix the leak or plan the memory properly. I also add an alarm for memory pressure, so that we hear about it before the service dies.

### Scenario 2: the program that stands still

**The situation.** An application with 50 threads stops answering. The processor use is zero. After a restart, it works for some days.

Zero use means that all threads wait. This suggests a deadlock or an exhausted pool.

1. Before the restart, I take stacks of all threads, twice, ten seconds apart. For Java, I use `jstack`, for native code `gdb`, for Python `py-spy dump`.
2. I look for threads inside a lock call and note who holds which lock. If two wait for each other, it is a deadlock.
3. If all threads wait for a connection from a pool, I look for the holder: perhaps a query without a time limit, or a path that does not give a connection back.
4. The fix depends on the finding: one global order for locks, time limits for all remote calls, returning connections with a construct that also works after an error.
5. I add a health check that does real work, so that the platform restarts a frozen instance.

### Scenario 3: fast on the laptop, slow in the container

**The situation.** A job takes 2 minutes on a laptop and 15 minutes in a container with a limit of 2 cores and 1 GB.

1. I compare the resources: cores, memory, disk. The laptop may have 10 cores.
2. I check throttling in `cpu.stat`. If the program starts 32 threads because it sees 32 cores of the host, the quota is used up at the start of each period. I set the number of threads to the limit.
3. I check the memory: near 1 GB, the kernel drops the file cache of the group again and again, so the same files are read many times. `memory.stat` and `iostat` show this.
4. I check the storage. Many small writes in the overlay layer or on a network volume cost time. I move temporary files to a proper volume.
5. I measure after each change to know which one helped.

### Scenario 4: design question

**The situation.** Design a program that reads a 200 GB log file on a machine with 16 GB of memory and counts requests per user.

- Read the file in order with a large buffer. The kernel's read-ahead then works well. Reading the whole file into memory is impossible and not needed.
- Split it into ranges for the cores. A range begins after the next line end, so that no line is cut.
- Each worker counts in its own table, so no locks are needed, and the results are joined at the end.
- If the number of users is so large that the table does not fit, divide the lines by a hash of the user into, say, 100 temporary files. All lines of one user are in the same file, so each file can be counted alone.
- The limit is probably the disk. At 2 GB per second, reading alone takes 100 seconds. More workers do not help beyond that point.

This toy version shows the last idea:

```python
from collections import Counter

lines = ["ana /a", "raj /b", "ana /c", "mei /a", "raj /a", "ana /b"]


def part_of(user, parts):
    return sum(user.encode()) % parts


parts = [[] for _ in range(2)]
for line in lines:
    user = line.split()[0]
    parts[part_of(user, 2)].append(user)

totals = {}
for part in parts:
    totals.update(Counter(part))
print([len(part) for part in parts])
print(sorted(totals.items()))
```

Output:
```text
[3, 3]
[('ana', 3), ('mei', 1), ('raj', 2)]
```

### What these answers have in common

They start with facts and not with a solution. They say what each finding would mean. They separate the quick help from the real fix. And they end with something that prevents the next surprise.

> Ask one or two questions before you begin: How many users are affected? What changed? This is what you would do at work, and it shows that you know it.

### Exercise

After an update, a server handles only half of the usual requests. The system time went from 8 to 45 percent. Write your first four steps.

### Solution

1. Confirm that the update is the cause: compare the times, and go back to the old version on one machine. If the numbers are good there, it is confirmed, and going back everywhere helps the users at once.
2. High system time means many or expensive system calls. Count them for a few seconds with `strace -c` on one process or with `perf trace -s`, for the old and the new version.
3. Look at the difference. Typical findings: a buffer was removed and there are tiny writes, connections are opened for each request instead of being reused, or a new process is started for each request.
4. Fix the cause, measure with a load test, and add the number of system calls or the system time per request to the monitoring.

### Key points

- Collect evidence before a restart, because it destroys the state.
- The exit code or signal of a dead process tells you where to look first.
- In a container, compare the limits with what the program believes it has.
- Separate quick help from the lasting fix, and name how you would verify both.

### Questions

Question: A production service is frozen, and your manager wants a restart at once. What do you do first?
Answer: I take the evidence that a restart would destroy: the stacks of all threads, the list of open connections and the memory numbers. This takes less than a minute. If there are several instances, I restart the others first and keep one out of traffic for the analysis.

Question: How would you sort a 100 GB file with 8 GB of memory?
Answer: External sorting. I read pieces that fit into memory, sort each and write it to disk. Then I merge the sorted pieces and read a buffer from each at a time. All access is sequential, so the disk works at full speed.

Question: One of ten identical servers is slow. How do you use the other nine?
Answer: They are a perfect comparison. I run the same commands on a good and on the bad machine and look for the difference: hardware errors, a full disk, another kernel version, a noisy neighbor or a stuck job. In the meantime, I take the bad one out of the load balancer.

Question: What do you do after an incident is solved?
Answer: I write down the timeline, the cause and what helped, without blaming people. Then we choose a few actions with an owner: a fix for the cause, an alarm that would have warned earlier, and a limit that contains the damage next time.
