---
title: Processes and threads
level: basic
---

## What a process is made of
A program is a file on the disk. It does nothing. A **process** is a program that is running: its code, its data in memory, its open files and its current position. If you start the same editor twice, there is one program and two processes. Each has its own memory, and a crash of one does not touch the other.

### The memory of a process

Every process sees its own range of memory addresses, the **address space**. It has a typical layout.

| Region | Content | Grows |
|---|---|---|
| Text | The machine code, read only | no |
| Data | Global variables with a start value | no |
| BSS | Global variables that start as zero | no |
| Heap | Memory that the program asks for with malloc or new | upward |
| Mapped area | Shared libraries, mapped files | as needed |
| Stack | Local variables, return addresses of function calls | downward |

The BSS region takes no space in the program file, because the file only needs to store its size. The stack has a limit, often 8 MB for the main thread on Linux. Endless recursion fills it, touches the forbidden page behind it and ends with a segmentation fault.

```c
#include <stdio.h>
#include <stdlib.h>

int table[1000];        /* BSS */
int limit = 7;          /* data */

int main(void) {
    int local = 1;                      /* stack */
    int *heap = malloc(sizeof *heap);   /* heap */
    *heap = 5;
    printf("%d %d %d %d\n", table[999], limit, local, *heap);
    printf("stack above heap: %d\n", (char *)&local > (char *)heap);
    free(heap);
    return 0;
}
```

Output:
```text
0 7 1 5
stack above heap: 1
```

The last line prints 1, which means true: on Linux, the stack lies near the top of the address space, above the heap.

### What the kernel stores

For each process, the kernel keeps a record called the **process control block** (PCB). On Linux it is a structure named `task_struct`. It holds everything that is needed to stop the process and continue it later:

- the process number (**PID**) and the number of its parent
- the state, the priority and the processor time used so far
- the saved registers, including the program counter, which is the address of the next instruction
- a pointer to its memory map
- the table of open files
- user and group, limits, and waiting signals

### The states of a process

A process moves between a few states.

```text
 new -> READY  <----- time slice over ----- RUNNING -> ended (zombie)
          |  ----- scheduler picks it --->    |
          |                                   | waits for disk, lock, input
          <--- event arrived --- WAITING <----
```

- **Ready**: it could run, but no processor is free.
- **Running**: it is on a processor now.
- **Waiting** (blocked): it cannot continue until something happens, such as data from the disk.

A waiting process never goes straight to running. The event makes it ready, and the scheduler then decides when it runs. This is a common question.

The tools on Linux show letters for the states:

| Letter | Meaning |
|---|---|
| R | Running or ready to run |
| S | Sleeping, can be woken by a signal |
| D | Sleeping, cannot be interrupted, usually waiting for a disk |
| T | Stopped, for example with Ctrl+Z |
| Z | Zombie: ended, but the parent has not read the exit code |

A process in state D does not react even to `kill -9` until its wait is over. Many processes in this state point to a slow or broken disk or network file system.

### Looking at processes

```bash
ps -eo pid,ppid,stat,rss,etime,cmd --sort=-rss | head   # who uses memory
top                                                     # live view
pstree -p 1 | head                                      # parents and children
cat /proc/4321/status                                   # one process in detail
```

The folder `/proc` is not on a disk. The kernel creates the content when you read it. This program reads some facts about itself there.

```python
import os

facts = {}
with open("/proc/self/status") as file:
    for line in file:
        name, _, value = line.partition(":")
        facts[name] = value.strip()

print(int(facts["Pid"]) == os.getpid())
print(int(facts["PPid"]) == os.getppid())
print(facts["State"])
```

Output:
```text
True
True
R (running)
```

The state is R, because the process must be running to read the file.

> A process number is used again after a process ended. A script that saves a PID in a file and later sends a signal to it can hit a completely different process. Service managers such as systemd avoid this by tracking the process themselves.

### Exercise

A program waits for a line from the keyboard. Name the states that it goes through from the moment you press Enter until it prints its answer.

### Solution

The key press causes an interrupt. The kernel stores the line and moves the program from waiting to ready. When the scheduler picks it, it is running and prints. It then waits for the next line, so it is waiting again. There is never a direct step from waiting to running.

### Key points

- A program is a file, and a process is a running instance with its own memory and resources.
- The address space has text, data, BSS, heap, mapped area and stack.
- The process control block holds all that is needed to pause and continue a process.
- Waiting leads to ready, and only the scheduler moves a process from ready to running.

### Questions

Question: What is the difference between a program and a process?
Answer: A program is a passive file with instructions. A process is a running instance of it, with its own address space, registers, open files and state. Several processes can run the same program at the same time.

Question: What does the kernel keep in a process control block?
Answer: The process number, state and priority, the saved registers with the program counter, a reference to the memory map, the open files, the owner and accounting data. With this information, the kernel can stop a process and continue it later as if nothing had happened.

Question: Can a process go directly from waiting to running?
Answer: No. When the event arrives, the process becomes ready, because the processor may be busy with something else. The scheduler then decides when it runs.

Question: `kill -9` does not end a process on Linux, and `ps` shows the state D. What is going on?
Answer: The process is in an uninterruptible sleep inside the kernel, usually waiting for a disk or a network file system. The signal is stored and acts only when the wait ends. Look for the storage problem instead of sending more signals.

## fork, exec, wait and zombies
Unix-like systems start programs in two steps. **fork** makes a copy of the current process. **exec** replaces the program inside a process with another one. This looks strange at first, but the gap between the two steps is useful. In that gap, the new process can change its own settings, such as where its output goes, before the new program starts.

### fork returns twice

After `fork`, two processes run the same code at the same place. They differ in the return value. The parent gets the PID of the child, and the child gets 0. A negative value means that no child was created.

```c
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int count = 10;
    pid_t child = fork();
    if (child < 0) {
        perror("fork");
        return 1;
    }
    if (child == 0) {
        count++;
        printf("child: count = %d\n", count);
        return 3;
    }
    int status;
    waitpid(child, &status, 0);
    printf("parent: count = %d\n", count);
    printf("exit code of child: %d\n", WEXITSTATUS(status));
    return 0;
}
```

Output:
```text
child: count = 11
parent: count = 10
exit code of child: 3
```

The child has its own copy of `count`, so the parent still sees 10. Copying all memory would be slow. Therefore the kernel lets both share the same memory pages and copies a page only when one of them writes to it. This is called **copy on write**. The open files are shared too: both processes use the same position in a file.

### Counting processes

A classic question: how many processes exist after `n` calls of `fork` in a row? Each call doubles the number, because every existing process runs the next call. So there are 2^n processes, and 2^n - 1 of them are new.

```c
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    fork();
    fork();
    fork();
    write(1, "x", 1);
    while (wait(NULL) > 0) { }
    return 0;
}
```

Output:
```text
xxxxxxxx
```

There are eight letters. With `printf("x")` before the calls, you may see eight letters too, although the line runs only once. The text waits in the buffer of the C library, `fork` copies this buffer, and each process writes its copy when it ends. Flush the buffers before you fork.

### exec replaces the program

`exec` loads a new program into the current process. The PID and the open files stay. The code, the data, the heap and the stack are new. If it works, it never returns, because the code that called it no longer exists. So any line after it runs only on failure.

```c
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    if (fork() == 0) {
        execlp("echo", "echo", "hello from a new program", (char *)NULL);
        perror("exec failed");
        _exit(127);
    }
    wait(NULL);
    printf("the parent continues\n");
    return 0;
}
```

Output:
```text
hello from a new program
the parent continues
```

This is what a shell does for every command. It forks, the child runs exec, and the parent waits. The first `echo` is the file to run and the second is the name that the program sees as its first argument.

### Zombies and orphans

When a process ends, the kernel frees its memory and files but keeps a small record with its exit code, so that the parent can ask for it. Until the parent calls **wait**, the ended process is a **zombie**. It uses no processor time and almost no memory. But it holds a process number, and a program that never waits can use up all numbers.

An **orphan** is the opposite case: the parent ended first. The kernel gives the orphan a new parent, normally process 1, which waits for it. An orphan is not a problem. Background services were often started this way on purpose.

| Question | Zombie | Orphan |
|---|---|---|
| Who has ended? | The child | The parent |
| Does it still run? | No | Yes |
| Danger | Uses up process numbers | None by itself |
| Fix | The parent must wait, or must end | Process 1 adopts it |

You cannot kill a zombie, because it is already dead. Fix the parent so that it waits, or end the parent. Then process 1 adopts the zombie and collects it.

> In a container, your program is often process 1 of its own process list. If it starts children and never waits for the adopted ones, zombies collect there. Use a small init program as process 1 in such a container.

### Other ways to start a process

Windows has no fork. `CreateProcess` creates a process and loads a program in one step, with many parameters. POSIX also has `posix_spawn`, which combines both steps. In Python, use the `subprocess` module. In a program with many threads, avoid a plain fork: only the calling thread exists in the child, and a lock that another thread held stays locked forever.

### Exercise

How many processes does this code create, and how many lines does it print? `if (fork() == 0) { fork(); } puts("done");`

### Solution

The first `fork` gives a parent and a child. Only the child runs the second `fork`, which creates one grandchild. So two new processes are created, three exist, and each prints one line: three lines.

### Key points

- fork copies the process and returns 0 in the child and the PID of the child in the parent.
- exec replaces the program, keeps the PID and the open files, and returns only on failure.
- n calls of fork in a row give 2^n processes.
- A zombie has ended and waits for its parent to read the exit code. An orphan still runs without its first parent.

### Questions

Question: Why does Unix split the start of a program into fork and exec?
Answer: Between the two calls, the child can change its own environment with normal system calls, such as redirecting output, closing files, changing the user or setting limits. The new program then starts with these settings and needs to know nothing about them. One combined call needs a parameter for each such option.

Question: What is a zombie process, and how do you get rid of it?
Answer: It is a process that ended but whose exit code was not read by its parent, so its record stays in the process table. Killing it has no effect. The parent must call wait, and if it has a bug, ending the parent lets process 1 adopt and collect the zombie.

Question: Why does a program sometimes print a line twice after fork, although the print ran before it?
Answer: The text was still in the buffer of the C library when fork copied the memory of the process. Both processes then wrote their copy of the buffer. Flush the output before fork, or leave the child with _exit, which does not write the buffers.

Question: Is fork slow for a process that uses 8 GB?
Answer: It does not copy the 8 GB. Parent and child share the pages, and a page is copied only when one of them writes to it. The kernel must still copy the page tables, so a very large process has a noticeable cost, and many writes afterwards use more memory.

## Threads and what they share
A process can do only one thing at a time if it has one line of execution. A server would stop for all clients while it waits for one disk read. You could start more processes, but they do not share memory. A **thread** is a line of execution inside a process. One process can have many threads. They run independently and see the same memory.

### Shared and private parts

| Shared by all threads of a process | Private to each thread |
|---|---|
| Code, global variables, heap | Stack |
| Open files and sockets | Registers, program counter |
| Process number, user, current folder | Thread number, errno, signal mask |

Each thread has its own stack, so local variables do not mix. But all stacks are in the same address space. A thread that has a pointer to another thread's local variable can use it. The kernel does not protect threads from each other.

```python
import multiprocessing
import threading

box = []


def add_item():
    box.append("x")


if __name__ == "__main__":
    thread = threading.Thread(target=add_item)
    thread.start()
    thread.join()
    print("after the thread:", len(box))

    context = multiprocessing.get_context("fork")
    child = context.Process(target=add_item)
    child.start()
    child.join()
    print("after the process:", len(box))
```

Output:
```text
after the thread: 1
after the process: 1
```

The thread changed the list that the main program sees. The child process changed only its own copy. `join` waits until the thread or process has ended.

### Threads or processes?

| Question | Threads | Processes |
|---|---|---|
| Cost to start | Low | Higher |
| Sharing data | Direct, but needs locks | Through pipes, sockets or shared memory |
| One of them crashes | The whole process ends | The others continue |
| Security border | None | Yes |
| Use more machines later | Hard | Easier |

Use threads when tasks work on the same data and trust each other. Use processes for isolation. Browsers give each site its own process, so that a crash or an attack in one page does not reach the others.

### Who manages the threads

There are three models of how the threads of a program relate to the threads that the kernel knows.

- **One to one**: each program thread is a kernel thread. A blocked thread does not stop the others, and they can run on many processors. Linux, Windows and macOS work this way.
- **Many to one**: a library switches between many threads on one kernel thread. A switch is very cheap, but only one runs at a time, and one blocking system call stops them all.
- **Many to many**: a runtime spreads many light threads over a few kernel threads. Go does this with goroutines, and Java with virtual threads. When a light thread waits for the network, the runtime puts another one on the same kernel thread.

On Linux, the kernel does not make a big difference between a process and a thread. Both are tasks, created with the call `clone`. Its flags say what the new task shares with the old one: memory, open files and so on. `fork` shares nothing and `pthread_create` shares almost everything.

### Concurrency and parallelism

**Concurrency** means that several tasks are in progress and take turns. **Parallelism** means that they run at the same instant on different processors. A single processor can offer only concurrency. In the standard build of Python, a global lock lets only one thread at a time run Python code, so threads help with waiting but not with calculating. For calculations, use processes, or libraries that release the lock.

### Thread pools

Starting a thread for each small task wastes time, and ten thousand clients would mean ten thousand threads. A **thread pool** starts a fixed number of threads once. Tasks go into a queue, and each free thread takes the next one.

```python
from concurrent.futures import ThreadPoolExecutor


def count_words(text):
    return len(text.split())


pages = ["one two", "a b c d", "just three words"]
with ThreadPoolExecutor(max_workers=2) as pool:
    print(list(pool.map(count_words, pages)))
```

Output:
```text
[2, 4, 3]
```

How many threads? For calculations, about one per processor core. More only adds switching. For tasks that wait, a common estimate is: cores * (1 + waiting time / calculating time). With 8 cores and tasks that wait 90 ms and calculate 10 ms, that gives 8 * (1 + 9) = 80 threads. Measure and adjust, because the database behind it may allow fewer connections.

> A pool can block itself. If a task waits for the result of another task in the same pool, and all threads wait like that, no thread is left to run the tasks they wait for.

### Exercise

A service on 4 cores handles requests that need 5 ms of calculation and 45 ms of waiting for a database. Estimate a good pool size and the highest number of requests per second that 4 cores allow.

### Solution

The size is 4 * (1 + 45 / 5) = 40 threads. Each request needs 5 ms of a core, so one core can handle 200 per second and four cores 800 per second. With 40 threads and 50 ms per request, the pool delivers 40 / 0.05 = 800 per second, which matches.

### Key points

- Threads of a process share code, heap and open files, and each has its own stack and registers.
- Threads are cheaper and share data easily. Processes give isolation.
- In the one to one model, the kernel schedules every thread. Runtimes such as Go put many light threads on a few kernel threads.
- Use a pool, with about one thread per core for calculations and more for tasks that wait.

### Questions

Question: What do threads of the same process share, and what does each have for itself?
Answer: They share the address space with code, globals and heap, and also open files and the process number. Each has its own stack, registers, program counter and thread-local data such as errno.

Question: When would you choose several processes over several threads?
Answer: When you need isolation. A crash or a security problem in one process does not reach the others. Processes also help when the language runtime allows only one thread to calculate at a time. The price is higher start cost and explicit communication.

Question: You start 200 threads for heavy calculation on 8 cores, and it runs slower than with 8 threads. Why?
Answer: Only eight threads can run at once. The others add context switches, push each other's data out of the caches and use memory for stacks. For calculations, use about as many threads as cores.

Question: Why are goroutines and virtual threads cheaper than kernel threads?
Answer: The runtime manages them in user mode, with small stacks that grow as needed, and it switches between them without entering the kernel. When one waits for the network, the runtime uses the same kernel thread for another. So hundreds of thousands can exist at once.

## What a context switch costs
There are usually many more threads than processor cores. The kernel gives each a short time and then changes to another one. Replacing the running thread with a different one is a **context switch**. The new thread must find everything exactly as it left it.

### Step by step

1. The kernel gets control through a timer interrupt, another interrupt or a system call that has to wait.
2. It saves the registers of the old thread, including the program counter and the stack pointer, in the kernel's record of that thread.
3. The scheduler picks the next thread.
4. If the next thread belongs to another process, the kernel loads the address of that process's page table into a special register. From then on, the same addresses lead to other memory.
5. It restores the registers of the new thread and returns to user mode at the place where that thread had stopped.

A switch between two threads of the same process skips step 4. That is one reason why it is cheaper.

### Direct and indirect cost

The **direct cost** is the time for these steps, usually around one microsecond or a few. The **indirect cost** can be larger. The new thread finds its data no longer in the processor caches, because the others filled them. The **TLB**, a small cache for address translations, may also hold nothing useful after a change of the address space. So the thread runs slowly at first until its data is loaded again. Newer processors tag the entries in the TLB with the process, so that not all of them must be thrown away.

### Voluntary and involuntary switches

- A **voluntary** switch happens when a thread cannot continue: it waits for a disk, a lock or a message.
- An **involuntary** switch happens when the kernel takes the processor away, because the time slice is over or a more important thread is ready.

The numbers tell you what a program does. Many voluntary switches mean a lot of waiting or many fights over locks. Many involuntary ones mean that there are more busy threads than cores. This program counts its own voluntary switches.

```python
import resource
import time


def voluntary():
    return resource.getrusage(resource.RUSAGE_SELF).ru_nvcsw


before = voluntary()
total = sum(range(100_000))
while_calculating = voluntary() - before

before = voluntary()
for _ in range(50):
    time.sleep(0.001)
while_sleeping = voluntary() - before

print("calculating:", while_calculating < 10)
print("sleeping:", while_sleeping >= 50)
```

Output:
```text
calculating: True
sleeping: True
```

Each sleep gives the processor away, so there is at least one switch for each. The calculation has no reason to wait.

```bash
vmstat 1 5                       # column cs: switches per second, whole system
pidstat -w -p 4321 1 5           # cswch/s and nvcswch/s for one process
grep ctxt /proc/4321/status      # totals since the process started
```

### How much time is lost

Suppose a switch costs 5 microseconds in total and each thread runs 100 microseconds before the next switch. Then 5 of every 105 microseconds are lost, which is about 4.8 percent. With a time slice of 4 milliseconds, only 0.12 percent is lost. So a longer slice wastes less but lets the other threads wait longer. The scheduler must find a middle way.

```python
def lost_share(slice_us, switch_us):
    return 100 * switch_us / (slice_us + switch_us)


for time_slice in (20, 100, 1000, 4000):
    print(f"{time_slice:>5} us slice: {lost_share(time_slice, 5):.2f} % lost")
```

Output:
```text
   20 us slice: 20.00 % lost
  100 us slice: 4.76 % lost
 1000 us slice: 0.50 % lost
 4000 us slice: 0.12 % lost
```

### Hyper-threading is not a context switch

Many processors show two logical cores for each physical core. This is called **simultaneous multithreading**, or hyper-threading. The core holds the registers of two threads at once and uses its calculation units for whichever can continue. When one thread waits for memory, the other uses the units. The kernel sees two processors, but they share caches and units. So the gain is well below double, and for some programs there is none.

### How to have fewer switches

- Do not start more busy threads than cores.
- Handle many waiting connections with one thread and an event loop instead of one thread each.
- Hold locks only for a short time, so that others do not have to sleep.
- Take work in batches: read ten messages at once instead of one.

> A high number of switches is not a problem by itself. A busy network server has many. It is a problem when the processor time in the kernel is high and the useful work goes down.

### Exercise

A machine has one core, a time slice of 10 ms, a switch cost of 0.1 ms and five threads that always calculate. How long does a thread wait between two of its turns, and which share of time is lost?

### Solution

A thread waits for the other four slices and for five switches: 4 * 10 + 5 * 0.1 = 40.5 ms. Of every 10.1 ms, 0.1 ms is lost, so the share is about 1 percent.

### Key points

- A context switch saves the registers of one thread and loads those of another. Between processes, the address space changes too.
- Cold caches after the switch often cost more than the switch.
- Voluntary switches mean waiting. Involuntary ones mean competition for the processor.
- A short time slice reacts faster but wastes a larger share.

### Questions

Question: What happens during a context switch?
Answer: The kernel gets control, saves the registers of the running thread, picks another thread and restores the registers of that one. If the new thread belongs to another process, the kernel also changes the page table, so the address space changes. Then the new thread continues where it had stopped.

Question: Why is a switch between two threads of one process cheaper than between two processes?
Answer: The address space stays the same, so the page table is not changed and the cached address translations stay valid. The threads also often use the same data, so more of the cache is still useful.

Question: You see a very high number of voluntary context switches for one service. What do you look for?
Answer: The threads often stop to wait. Typical reasons are many small reads or writes, locks that many threads want, or many tiny messages. Look at which system calls are slow or frequent, then use batches, larger buffers or shorter locked sections.

Question: Does hyper-threading double the performance of a core?
Answer: No. Two threads share the calculation units and caches of one core. The gain comes from using the time when one thread waits for memory. It depends on the program, and two threads that both use the same units fully may gain nothing.
