---
title: Communication and synchronization
level: intermediate
---

## Pipes and signals
Processes cannot see each other's memory. That is good for safety, but programs still have to work together: a shell connects two commands, a browser talks to its page processes, a service manager stops a server. The ways to do this are called **inter-process communication** (IPC). Pipes carry data, and signals carry short notices.

### Pipes

A **pipe** is a small buffer in the kernel with two ends. One process writes at one end, and another reads at the other. Data comes out in the order in which it went in. The pipe carries bytes, not messages, so two writes may arrive as one read.

`pipe` creates both ends as file descriptors. A `fork` copies them, so the parent and the child can use the same pipe.

```c
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int ends[2];                       /* [0] read, [1] write */
    if (pipe(ends) < 0) return 1;
    if (fork() == 0) {
        close(ends[0]);
        write(ends[1], "42 files checked", 16);
        close(ends[1]);
        _exit(0);
    }
    close(ends[1]);                    /* important, see below */
    char text[64];
    ssize_t size;
    while ((size = read(ends[0], text, sizeof text)) > 0)
        printf("got %zd bytes: %.*s\n", size, (int)size, text);
    printf("end of data\n");
    wait(NULL);
    return 0;
}
```

Output:
```text
got 16 bytes: 42 files checked
end of data
```

The rules of a pipe explain most of its bugs:

- Reading from an empty pipe waits, as long as someone has the write end open.
- When all write ends are closed, a read returns 0. That means end of data. If the reader forgets to close its own copy of the write end, it waits forever.
- Writing to a full pipe waits. So a slow reader slows the writer down. On Linux, a pipe normally holds 64 KiB.
- Writing when all read ends are closed gives the signal SIGPIPE, which ends the writer by default. That is how `yes | head -1` stops.

When the shell runs `sort names.txt | uniq`, it creates a pipe and two children. Before exec, the first child makes its standard output the write end with `dup2`, and the second makes its standard input the read end. The programs know nothing about the pipe.

A plain pipe works only between related processes. A **named pipe** (FIFO) has a name in the file system, made with `mkfifo`, so that any program with the right permission can open it.

### Signals

A **signal** is a small notice to a process: only a number. The kernel, the user or another process sends it. The process can handle it with a function, ignore it, or accept the default action.

| Signal | Number | Usual cause | Default |
|---|---|---|---|
| SIGHUP | 1 | Terminal closed. Many servers read their configuration again | End |
| SIGINT | 2 | Ctrl+C | End |
| SIGKILL | 9 | Forced end | End, cannot be handled |
| SIGSEGV | 11 | Forbidden memory access | End, core dump |
| SIGPIPE | 13 | Write to a pipe without reader | End |
| SIGTERM | 15 | Polite request to end | End |
| SIGCHLD | 17 | A child ended | Ignored |
| SIGSTOP | 19 | Pause | Stop, cannot be handled |

The numbers are those of Linux on common processors. Use the names in your code.

A good server handles SIGTERM. It stops taking new work, finishes what it has begun, and ends. Service managers and container platforms send SIGTERM first and SIGKILL after a waiting time. A process killed with SIGKILL cannot clean up anything.

```python
import os
import signal

stopping = False


def on_term(number, frame):
    global stopping
    stopping = True


signal.signal(signal.SIGTERM, on_term)
for job in range(1, 6):
    if stopping:
        print("stopping before job", job)
        break
    print("job", job, "done")
    if job == 2:
        os.kill(os.getpid(), signal.SIGTERM)
```

Output:
```text
job 1 done
job 2 done
stopping before job 3
```

The handler only sets a flag. The main loop checks the flag at a safe place.

### Why handlers must be small

A signal can arrive between any two instructions, for example in the middle of `malloc` while its internal lists are half changed. If the handler calls `malloc` too, the program can hang or damage its memory. In C, a handler may call only functions that are marked **async-signal-safe**, such as `write`. `printf` is not one of them. Signals also do not queue: two SIGCHLD that arrive close together can appear as one, so a handler must collect all ended children in a loop.

> When a command ended because of a signal, the shell reports 128 plus the number. Exit code 137 is 128 + 9, SIGKILL, and 143 is SIGTERM. In containers, 137 often means that the memory limit was reached.

### Exercise

A parent creates a pipe and a child that writes one line and ends. The parent reads until end of data but hangs after the line. What did it forget, and why does it matter?

### Solution

The parent did not close its own write end. The kernel reports the end of data only when no process has the write end open. The parent itself holds it, so its read waits for data that nobody will send. Close unused ends right after the fork.

### Key points

- A pipe is a one-way byte buffer in the kernel. An empty pipe blocks readers and a full one blocks writers.
- The reader sees the end of data only when all write ends are closed.
- SIGTERM asks a process to end and can be handled. SIGKILL cannot.
- A signal handler should do very little, such as setting a flag.

### Questions

Question: What happens inside the shell when you run `a | b`?
Answer: The shell creates a pipe and forks two children. The first connects its standard output to the write end, and the second connects its standard input to the read end. Both close the ends they do not need and run exec. The shell closes its own copies and waits.

Question: What is the difference between SIGTERM and SIGKILL?
Answer: SIGTERM is a request that the process can handle, so it can finish its work and clean up. SIGKILL cannot be handled, blocked or ignored, and the kernel ends the process at once. Send SIGTERM first, and SIGKILL only if the process does not react.

Question: Why is it dangerous to call printf in a signal handler?
Answer: The signal may have interrupted printf or malloc in the main program while internal data or a lock was in use. Calling the same function again can hang or damage that data. Set a flag or use an async-signal-safe function such as write.

Question: A container ended with exit code 137. What does that tell you?
Answer: The code is 128 + 9, so the process was ended by SIGKILL. Often the kernel did this because the memory limit was exceeded, or the platform sent it because the process did not react to SIGTERM in time. The kernel log and the status of the container tell which one.

## Shared memory, message queues and sockets
A pipe copies the data twice: from the writer into the kernel and from the kernel to the reader. It also has one direction and no message borders. Other kinds of IPC solve these points in different ways.

### Shared memory

With **shared memory**, the kernel maps the same physical memory into the address spaces of two or more processes. After that, no system call is needed. One process writes, and the other sees it. So it is the fastest kind of IPC, and the most dangerous one, because nothing controls who writes when. The processes need their own rules, usually a lock or a semaphore in the same memory.

```c
#include <stdio.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int *shared = mmap(NULL, sizeof *shared, PROT_READ | PROT_WRITE,
                       MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    int private = 1;
    *shared = 1;
    if (fork() == 0) {
        *shared = 50;
        private = 50;
        _exit(0);
    }
    wait(NULL);
    printf("shared: %d, private: %d\n", *shared, private);
    munmap(shared, sizeof *shared);
    return 0;
}
```

Output:
```text
shared: 50, private: 1
```

`MAP_SHARED` tells the kernel that a write must be visible to all processes that use the mapping. With `MAP_PRIVATE`, the child would write to its own copy. Here `wait` gives the order: the parent reads only after the child has ended. Unrelated processes can share memory through a name, with `shm_open`, or by mapping the same file.

### Message queues

A **message queue** keeps whole messages. One send is one receive, and messages can have a priority. The sender and the receiver do not have to run at the same time, because the kernel keeps the messages. POSIX offers `mq_send` and `mq_receive`. Many applications today use a message broker over the network instead, but the idea is the same.

### Sockets

A **socket** is an end point for communication in both directions. A network socket reaches other machines. A **Unix domain socket** connects processes on one machine. It uses a path in the file system as its address, skips the network protocols, and can do two special things: it can tell the server which user is on the other side, and it can pass open file descriptors to another process. Databases and container tools often listen on such a socket.

```python
import socket
import threading


def serve(connection):
    with connection:
        while data := connection.recv(100):
            connection.sendall(data.upper())


left, right = socket.socketpair(socket.AF_UNIX, socket.SOCK_STREAM)
worker = threading.Thread(target=serve, args=(right,))
worker.start()
with left:
    left.sendall(b"backup finished")
    left.shutdown(socket.SHUT_WR)
    print(left.recv(100).decode())
worker.join()
```

Output:
```text
BACKUP FINISHED
```

`shutdown(SHUT_WR)` says "I will send no more". The other side then reads an empty result and leaves its loop, but the answer can still come back.

### Which one to choose

| Kind | Direction | Unit | Other machine | Good for |
|---|---|---|---|---|
| Pipe | One way | Bytes | No | Commands, parent and child |
| Named pipe | One way | Bytes | No | Simple local tools |
| Shared memory | All | Memory | No | Large data, very high speed |
| Message queue | One way | Messages | No | Jobs with priorities |
| Unix socket | Both | Bytes or messages | No | Local client and server |
| Network socket | Both | Bytes or messages | Yes | Services |
| Signal | One way | A number | No | Notices, ending a process |
| File | All | Bytes | Shared disk | Results that must stay |

Two basic models stand behind the table. In the **shared memory** model, processes read and write common data and must control the access. In the **message passing** model, they send copies, and the kernel controls the order. Message passing is easier to get right and works across machines. Shared memory is faster for large data.

> Start with sockets or pipes. Move to shared memory only when measurements show that copying is the problem, because its bugs are hard to find.

### Blocking and buffering

Message passing has two more choices. A **blocking send** waits until the message is accepted, and a non-blocking send returns at once. The buffer can have no space (sender and receiver must meet, called a rendezvous), limited space (the sender waits when it is full) or, in theory, unlimited space. A limited buffer is healthy: it slows down a producer that is too fast. This is called **back pressure**. An unlimited queue hides the problem until the memory is full.

### Exercise

Choose an IPC method and give a reason: (a) a camera process hands images of 20 MB, 30 times per second, to an analysis process on the same machine, (b) a web server sends requests to an application server that may move to another machine next year.

### Solution

(a) Shared memory. Copying 600 MB per second in and out of the kernel wastes time. A semaphore or a small socket message tells the analysis process which buffer is ready. (b) A network socket. The code does not change when the application server moves, and only the address does.

### Key points

- Shared memory is the fastest IPC, but the processes must synchronize the access themselves.
- Message queues keep message borders. Pipes and stream sockets carry only bytes.
- Unix domain sockets connect local processes in both directions and can identify the user on the other side.
- A buffer with a limit slows down a fast producer. An unlimited one fills the memory.

### Questions

Question: Why is shared memory faster than a pipe, and what do you pay for it?
Answer: After the mapping is set up, data moves without system calls and without copies through the kernel. The price is that the processes must control the access themselves with locks or semaphores. Mistakes lead to race conditions.

Question: When would you use a Unix domain socket instead of a TCP connection to localhost?
Answer: When both programs always run on the same machine. It avoids the work of the network protocols, access can be limited by file permissions, and the server can ask the kernel for the user of the client. TCP is better if one side may move to another machine.

Question: What is back pressure?
Answer: It is the effect that a slow consumer slows down the producer, normally through a buffer with limited space. The producer has to wait or gets an error when the buffer is full. Without it, the queue grows until memory runs out.

## Race conditions and critical sections
When two threads use the same data, the result can depend on which one is faster. Such a bug is called a **race condition**. It may appear once in a million runs, never on your laptop, and every day on a busy server.

### Why a simple line is not safe

Look at `counter = counter + 1`. The processor does three things: read the value from memory, add 1 in a register, write the result back. The kernel can switch threads between any of these steps.

```text
 time   thread A             thread B             counter
 1      reads 5                                   5
 2                           reads 5              5
 3                           adds 1, writes 6     6
 4      adds 1, writes 6                          6
```

Two additions ran, but the counter went up by one. This is called a **lost update**. The next program makes the switch happen at the worst moment, so that you can see the bug every time.

```python
import threading

balance = 100
both_have_read = threading.Barrier(2)


def withdraw(amount):
    global balance
    seen = balance
    both_have_read.wait()
    balance = seen - amount


threads = [threading.Thread(target=withdraw, args=(30,)) for _ in range(2)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(balance)
```

Output:
```text
70
```

Both threads took 30, so 40 should be left. A barrier makes each thread wait until both have reached the same line. Here it stands for an unlucky switch.

### Check, then act

Another common form is **check then act**. You test a condition and act on it, but the condition can change in between: `if seats > 0: seats -= 1` can sell the last seat twice. The same happens outside of threads. A program checks that a file does not exist and then creates it, and an attacker creates it in between. This case has its own name, **time of check to time of use** (TOCTOU). The cure is one operation that checks and acts together, such as opening the file with the option "create, and fail if it exists".

### The critical section

The code that uses the shared data is a **critical section**. Only one thread may be inside at a time. A correct solution must fulfil three conditions:

1. **Mutual exclusion**: at most one thread is in the critical section.
2. **Progress**: if nobody is inside and some want to enter, one of them can enter soon. A thread that is busy elsewhere must not block the others.
3. **Bounded waiting**: a thread that waits gets in after a limited number of others.

### Peterson's solution

Can two threads do this with nothing but normal variables? Yes, in theory. Each thread says that it wants to enter, and then politely gives the turn to the other.

```python
want = [False, False]
turn = 0


def enter(me):
    global turn
    other = 1 - me
    want[me] = True
    turn = other
    while want[other] and turn == other:
        pass


def leave(me):
    want[me] = False


enter(0)
print("thread 0 inside, want =", want, "turn =", turn)
leave(0)
enter(1)
print("thread 1 inside, want =", want, "turn =", turn)
```

Output:
```text
thread 0 inside, want = [True, False] turn = 1
thread 1 inside, want = [False, True] turn = 0
```

If both want to enter, both write `turn`, and one write is the last. The thread that wrote last waits, because `turn` names the other one. So exactly one gets in. All three conditions hold.

The method is taught because it shows how to argue about such code. On real machines, it fails without extra care. Compilers and processors change the order of memory operations when a single thread cannot notice the difference. A write to `want[me]` may become visible to the other core only after the read of `want[other]`. Then both threads can enter. You need special instructions that keep the order, called **memory barriers**. So in practice you use locks, which contain them.

### Switching off interrupts

On a single core, a kernel can protect a short section by switching off interrupts, because then no switch can happen. A user program may not do this, and on several cores it does not help, since the other cores continue to run.

> The absence of errors in a test proves nothing here. Look for shared data that at least one thread writes, and ask for each place which lock protects it. Tools such as thread sanitizers find many races while the program runs.

### Ways to avoid the problem

- Do not share. Give each thread its own data and combine the results at the end.
- Share only data that never changes.
- Pass messages through a queue instead of touching the same data.
- Use one atomic operation if it is enough, for example for a counter.
- Use a lock for everything else. The next lesson shows how.

### Exercise

Three threads each run `x = x + 1` once, without protection. x starts at 0. Which final values are possible?

### Solution

1, 2 and 3. If all three run one after another, the result is 3. If two of them read the same value, one update is lost, and the result is 2. If all three read 0 before anyone writes, each writes 1. The value 0 is impossible, because every thread writes at least 1.

### Key points

- A race condition is a result that depends on the timing of threads.
- Read, change and write are separate steps, so updates can be lost between them.
- A solution needs mutual exclusion, progress and bounded waiting.
- Peterson's method works in theory for two threads, but real hardware reorders memory operations.

### Questions

Question: What is a race condition? Give an example.
Answer: It is a bug in which the result depends on the order in which threads happen to run. Two threads that both read a balance of 100, subtract 30 and write 70 lose one withdrawal. The cure is to make read, change and write one step that nobody can interrupt.

Question: Which three conditions must a solution of the critical section problem meet?
Answer: Mutual exclusion, so that only one thread is inside. Progress, so that a free section can be entered and idle threads do not block others. Bounded waiting, so that no thread waits forever while others enter again and again.

Question: Why does Peterson's solution fail on modern processors if you write it with plain variables?
Answer: It relies on every thread seeing the writes in program order. Modern processors and compilers may move a read before an earlier write to another address. Then both threads can miss each other's wish and enter. Memory barriers or atomic operations with a strict order are needed.

Question: What is a time of check to time of use bug?
Answer: A program checks something, such as whether a file exists or who owns it, and acts later. In between, the situation can change, sometimes on purpose by an attacker. Use one operation that checks and acts at once, or act on an open file descriptor instead of a name.

## Atomic operations, spinlocks and mutexes
Software alone cannot build a good lock, so the processor helps. It offers **atomic** instructions. Atomic means that no other core can see or change the data in the middle of the operation.

### Instructions that build locks

- **Test and set**: write 1 and return the old value.
- **Compare and swap** (CAS): if the memory holds the expected value, replace it with a new one, and report whether that worked.
- **Fetch and add**: add a number and return the old value.

With compare and swap you can change data without a lock. Read the value, calculate the new one, and try to swap. If another thread was faster, the swap fails, and you try again. The next program counts in three ways that are all correct.

```c
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

enum { THREADS = 4, ROUNDS = 100000 };
atomic_int added, swapped;
int locked;
pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;

void *work(void *unused) {
    for (int i = 0; i < ROUNDS; i++) {
        atomic_fetch_add(&added, 1);

        int old = atomic_load(&swapped);
        while (!atomic_compare_exchange_weak(&swapped, &old, old + 1)) { }

        pthread_mutex_lock(&mutex);
        locked++;
        pthread_mutex_unlock(&mutex);
    }
    return unused;
}

int main(void) {
    pthread_t thread[THREADS];
    for (int i = 0; i < THREADS; i++)
        pthread_create(&thread[i], NULL, work, NULL);
    for (int i = 0; i < THREADS; i++)
        pthread_join(thread[i], NULL);
    printf("%d %d %d\n", atomic_load(&added), atomic_load(&swapped), locked);
    return 0;
}
```

Output:
```text
400000 400000 400000
```

When `atomic_compare_exchange_weak` fails, it stores the current value in `old`, so the loop tries again with fresh data.

### The spinlock

A **spinlock** is the simplest lock. A thread tries in a loop until it gets the lock.

```c
#include <stdatomic.h>
#include <stdio.h>

atomic_flag flag = ATOMIC_FLAG_INIT;

void lock(void) {
    while (atomic_flag_test_and_set_explicit(&flag, memory_order_acquire)) { }
}

void unlock(void) {
    atomic_flag_clear_explicit(&flag, memory_order_release);
}

int main(void) {
    lock();
    printf("already taken: %d\n", atomic_flag_test_and_set(&flag));
    unlock();
    printf("already taken: %d\n", atomic_flag_test_and_set(&flag));
    return 0;
}
```

Output:
```text
already taken: 1
already taken: 0
```

`acquire` and `release` are the memory barriers. They make sure that all changes made before the unlock are visible to the thread that takes the lock next.

A waiting thread burns processor time. On a single core, this is pure waste, because the owner cannot run while the other one spins. Spinlocks make sense only when the lock is held for a very short time, on several cores, and in places where sleeping is not allowed, such as interrupt handlers in the kernel.

### The mutex

A **mutex** (mutual exclusion lock) puts the waiting thread to sleep. The kernel wakes it when the lock is free. Only the thread that locked it may unlock it.

Sleeping and waking need system calls and context switches. A modern mutex avoids them when it can. On Linux it is built on a **futex**: the lock is a number in normal memory. If the lock is free, one atomic instruction takes it, with no system call at all. Only if it is taken does the thread ask the kernel to sleep. Many mutexes also spin for a moment before they sleep.

| Property | Spinlock | Mutex |
|---|---|---|
| While waiting | Uses the processor | Sleeps |
| Cost without competition | Very low | Very low |
| Good for | Very short sections | Everything else |
| Allowed in interrupt handlers | Yes | No |
| On one core | Poor | Good |

### Using locks well

- Decide which lock protects which data, and write it down next to the data.
- Hold a lock for a short time. Never wait for the network or a disk while you hold a lock that others need.
- Release it on every path, also after an error. In Python, `with lock:` does this for you.
- One big lock is simple but makes threads wait. Many small locks allow more parallel work and bring the danger of deadlock. Start simple and split only when measurements show a problem.

A **reentrant** (recursive) mutex can be locked again by its owner. A normal mutex would wait for itself forever. A **read-write lock** lets many readers in at once but only one writer. It pays off when reading takes long and writing is rare.

> A lock protects only if every thread uses it. One place that changes the data without the lock makes all the others useless.

### Lock-free code

Code with compare and swap has no owner that could stop in the middle, so it cannot deadlock. But it is hard to write. One famous trap is the **ABA problem**: a thread reads A, others change it to B and back to A, and the swap works although the world has changed. With pointers, A may even be new memory at the old address. A version number next to the value solves this. Use tested libraries for such structures.

### Exercise

You need a counter of requests, read once per minute. Threads on 16 cores increase it a million times per second. Would you use a mutex, a spinlock or an atomic counter? What could be even better?

### Solution

An atomic add is better than both locks, because it is one instruction. Still, all cores fight for the same piece of memory. Even better is one counter for each thread. Each thread changes only its own, and the reader adds them once per minute.

### Key points

- Atomic instructions such as compare and swap are the base of all locks.
- A spinlock waits actively and suits only very short sections on several cores.
- A mutex lets the waiting thread sleep, and it needs no system call when it is free.
- A lock works only if every access to the data uses it.

### Questions

Question: When is a spinlock better than a mutex?
Answer: When the lock is held for less time than a sleep and a wake-up would cost, and the owner runs on another core. It is also needed where sleeping is not allowed, such as in an interrupt handler. In normal application code, a mutex is almost always the better choice.

Question: How does compare and swap work, and how do you use it to add to a counter?
Answer: It replaces a value only if it still equals the value you expect, as one atomic step, and tells you whether it worked. To add, read the value, calculate the sum and try the swap. If another thread was faster, repeat with the new value.

Question: Does locking a mutex always need a system call?
Answer: No. On Linux, a free mutex is taken with one atomic instruction in user mode. Only when another thread holds it does the waiting thread call the kernel to sleep, and the owner calls it to wake a waiter.

Question: What is the ABA problem?
Answer: A thread reads a value A and later uses compare and swap to check that nothing has changed. In between, others changed it to B and back to A, so the swap succeeds although the structure is different. A version counter that is swapped together with the value detects it.

## Semaphores, condition variables and monitors
A mutex answers one question: may I enter? Often a thread needs something else: wait until there is work, until a place is free, or until three others have finished. A loop that checks again and again wastes time. Semaphores and condition variables let a thread sleep until the right moment.

### Semaphores

A **semaphore** is a counter with two atomic operations. `wait` (also called P or acquire) lowers the counter by one, and sleeps if it is already 0. `signal` (also called V or release) raises it by one and wakes a waiting thread.

- A **counting semaphore** starts with n and lets n threads pass at once. It fits a limited number of connections or licenses.
- A **binary semaphore** has only 0 and 1.
- A semaphore that starts with 0 gives an order: one thread waits until another one signals.

```python
import threading

report_ready = threading.Semaphore(0)
lines = []


def write_report():
    lines.append("report written")
    report_ready.release()


def send_report():
    report_ready.acquire()
    lines.append("report sent")


sender = threading.Thread(target=send_report)
writer = threading.Thread(target=write_report)
sender.start()
writer.start()
sender.join()
writer.join()
print(lines)
```

Output:
```text
['report written', 'report sent']
```

The sender starts first but waits until the report is there. The order is always the same.

### Mutex or binary semaphore?

They look alike, and interviewers love this question. A mutex has an **owner**: the thread that locked it must unlock it. So it is for protecting data. A semaphore has no owner. One thread can wait and another can signal. So it is for telling others that something has happened. Because a mutex knows its owner, the system can also offer extra help, such as priority inheritance or an error when the wrong thread unlocks it.

### Condition variables

Often the condition is not a simple count: "the queue is not empty and the program is not stopping". A **condition variable** works together with a mutex.

1. Lock the mutex.
2. While the condition is false, call `wait`. It releases the mutex and sleeps, as one atomic step. When it returns, it holds the mutex again.
3. Use the data, change it, and unlock.

The thread that makes the condition true changes the data under the same mutex and calls `signal` (wake one) or `broadcast` (wake all). In Python these are `notify` and `notify_all`.

```python
import threading


class BoundedBuffer:
    def __init__(self, size):
        self.size, self.items = size, []
        self.lock = threading.Lock()
        self.not_full = threading.Condition(self.lock)
        self.not_empty = threading.Condition(self.lock)

    def put(self, item):
        with self.lock:
            while len(self.items) == self.size:
                self.not_full.wait()
            self.items.append(item)
            self.not_empty.notify()

    def get(self):
        with self.lock:
            while not self.items:
                self.not_empty.wait()
            item = self.items.pop(0)
            self.not_full.notify()
            return item


buffer = BoundedBuffer(2)
producer = threading.Thread(target=lambda: [buffer.put(n) for n in range(6)])
producer.start()
print([buffer.get() for _ in range(6)])
producer.join()
```

Output:
```text
[0, 1, 2, 3, 4, 5]
```

The buffer never holds more than two items. The producer sleeps when it is full, and the consumer sleeps when it is empty.

### Why while and not if

Always check the condition in a loop. There are two reasons. First, between the signal and the moment when the thread gets the mutex, a third thread can take the item. Second, `wait` may return without any signal. This is called a **spurious wakeup**, and the standards allow it. With `if`, the thread would continue although the condition is false.

> Change the condition while you hold the mutex. If you set a flag without it, the other thread may have checked the flag already but not yet started to sleep. Your signal then hits nobody, and the thread sleeps forever. This is a **lost wakeup**.

A condition variable has no memory: a signal with nobody waiting is lost. A semaphore remembers: a `release` without a waiter raises the counter, and the next `acquire` passes.

### Monitors

A **monitor** puts the data, the mutex and the condition variables into one unit, and only its methods can touch the data. The class above is a monitor. In Java, every object has a built-in lock and one condition: `synchronized` methods lock it, and `wait`, `notify` and `notifyAll` use the condition. With a language feature like this, nobody can forget the lock, at least inside the class.

### Which tool?

| Need | Tool |
|---|---|
| Protect data | Mutex |
| Limit how many threads do something | Counting semaphore |
| Wait until a condition on data is true | Condition variable |
| Wait until n threads arrive | Barrier |
| Pass work to other threads | A finished blocking queue |
| Many readers, few writers | Read-write lock |

In daily work, a ready-made blocking queue solves most problems. You should still be able to build one, because interviews ask for it.

### Exercise

At most 3 threads may download at the same time. Sketch the solution with a semaphore and say what happens if a download raises an error.

### Solution

```python
import threading

slots = threading.BoundedSemaphore(3)


def download(name, results):
    with slots:
        results.append(name)


results = []
threads = [threading.Thread(target=download, args=(n, results)) for n in range(8)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(sorted(results))
```

Output:
```text
[0, 1, 2, 3, 4, 5, 6, 7]
```

`with` releases the slot also after an error. Without that, each failed download would lose a slot forever, and after three errors everything would stop. `BoundedSemaphore` also reports an error if you release too often.

### Key points

- A semaphore counts. It limits how many threads pass, or it signals that something has happened.
- A mutex has an owner and protects data. A semaphore has none and can be released by any thread.
- A condition variable releases the mutex and sleeps in one atomic step.
- Check the condition in a while loop, and change it only while you hold the mutex.

### Questions

Question: What is the difference between a mutex and a binary semaphore?
Answer: A mutex has an owner, and only that thread may unlock it, so it is made for protecting data. A binary semaphore has no owner, so one thread can wait and another can release it, which makes it a signal. Mutexes can also support priority inheritance.

Question: Why must you call wait on a condition variable inside a while loop?
Answer: Another thread may take the item between the signal and the moment the woken thread gets the mutex. The wait may also return without a signal, a spurious wakeup. The loop checks the condition again and sleeps again if it is false.

Question: What is a lost wakeup?
Answer: A thread checks a condition, finds it false and is about to sleep. Before it sleeps, another thread makes the condition true and signals, but nobody is waiting yet. The first thread then sleeps forever. Holding the same mutex for the check, the change and the wait prevents it.

Question: When do you use signal and when broadcast?
Answer: Signal wakes one waiting thread and is enough when any waiter can use the change and only one can go on, such as one new item. Broadcast wakes all and is needed when the change may concern several waiters or when they wait for different conditions, for example at shutdown.
