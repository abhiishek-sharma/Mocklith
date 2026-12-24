---
title: Memory, speed, threads and crashes
level: advanced
---

## Finding a memory leak
A service needs 200 MB after the start, 600 MB after a day, and on the third day the system kills it. People add a nightly restart, and the problem seems to be gone. But why does it happen at all, if the language has a **garbage collector** that frees unused memory?

### What a leak is in such a language

The collector frees only what nobody can reach any more. A leak means that something still **refers** to objects that you no longer need. The usual holders:

- A cache or dictionary without a limit.
- Lists that only grow, for example for statistics.
- Event listeners and callbacks that are never removed.
- Timers and background tasks that keep their data.
- Closures that hold a large object because of one small value in it.
- Data that is tied to a thread or a request and never cleared.

### Is it a leak at all?

A rising curve alone proves nothing. Many programs load things step by step, fill a cache up to its limit, and stay there. The collector may also run late. The right question is: under **constant** load, does the memory **after** each collection keep rising? If the line becomes flat, the program simply needs that much. If it rises without end, something is held.

Also ask **which** memory grows. The memory of the process can grow although the objects of the language do not. Then look at libraries in C, at threads, each of which has its own stack, and at memory that the system has given out and not received back.

### Compare two snapshots

The method is the same in every language: take a picture of the memory, create load, take another one, and compare **what has become more**.

```python
import gc
import tracemalloc

listeners = []


class Page:
    def __init__(self, number):
        self.number = number
        self.content = bytes(10_000)
        listeners.append(self.refresh)

    def refresh(self):
        pass


def open_pages(count):
    for number in range(count):
        Page(number)


tracemalloc.start()
open_pages(10)
gc.collect()
before = tracemalloc.take_snapshot()
open_pages(100)
gc.collect()
after = tracemalloc.take_snapshot()

top = after.compare_to(before, "lineno")[0]
print("line", top.traceback[0].lineno, "objects", top.count_diff)
print("kB", round(top.size_diff / 1000))
print("pages alive", sum(isinstance(o, Page) for o in gc.get_objects()))
```

Output:
```text
line 10 objects 100
kB 1003
pages alive 110
```

First ten pages are opened, so that everything that is created only once is already there. Then the first picture is taken. After 100 more pages there are exactly 100 more objects from line 10. The round number is typical: one leaked object for each operation. Nobody uses the pages any more, and yet all 110 are alive.

### Who holds it?

The snapshot shows **what** grows and where it was created. Now you need the chain that keeps it alive. In Python, `gc.get_referrers(obj)` returns the objects that point to it. Heap tools for Java, JavaScript and C# show the "path to the root". Here the chain is: the global list `listeners` holds the method `refresh`, and a bound method holds its object. That is the unexpected part. Whoever registers a callback hands over the whole object.

The repairs: remove the listener when the page is closed, use weak references, which do not keep an object alive, or give a cache a limit and a lifetime.

### Tools

| Language | Tool |
|---|---|
| Python | `tracemalloc`, and memory profilers |
| JavaScript | heap snapshots in the developer tools, `node --inspect` |
| Java | `jcmd <pid> GC.heap_dump file`, then a heap analyzer |
| Go | `pprof` with the heap profile |
| C, C++ | `valgrind --leak-check=full`, LeakSanitizer |

A heap dump contains **all** data of the process, including passwords and personal data. Treat it like a copy of the database. Creating it stops the program for some time.

### Out of memory in a container

If a container ends with code 137, the system has killed it, usually because it went over its memory limit. There is no error message in your log, since the program had no chance to write one. Look at the state of the container for `OOMKilled`. The reason may be a leak, a limit that is too small, or one single request that loads a million rows.

### Exercise

A chat server keeps `last_seen = {}` with one entry for each connection, by connection ID. The memory grows by about 40 MB a day. The number of users is constant. Explain, and suggest two repairs.

### Solution

Each new connection has a new ID. Users connect again many times a day, so the dictionary grows with the number of connections and not with the number of users. Nothing removes old entries. First repair: delete the entry when the connection closes, in a `finally` block, so that it also happens after an error. Second: use the user ID as the key, and the size is limited by the number of users. As a safety net, count the entries as a metric. A number that only rises is seen long before the memory is full.

### Key points

- In a language with garbage collection, a leak is a reference that somebody still holds.
- Look at the memory after a collection under constant load, not at a rising line alone.
- Compare two snapshots, look at what has increased, and follow the chain that holds it.
- Typical holders are caches without limits, listeners, timers and global collections.
- Exit code 137 usually means that the system killed the process for its memory.

### Questions

Question: How do you tell a real memory leak from a program that simply uses a lot of memory?
Answer: I watch the memory after garbage collection under a steady load. If it levels off, the program just needs that much. If it keeps rising, objects are being kept alive, and comparing two heap snapshots shows which ones.

Question: How can there be a memory leak although the language has a garbage collector?
Answer: The collector frees only objects that nobody can reach. If a cache, a global list or an event listener still refers to them, they stay, although the program will never use them again.

Question: You found that objects of the class Session pile up. What is the next step?
Answer: I follow the references that keep one of them alive, up to a global object, with the heap tool or gc.get_referrers. That names the holder, for example a dictionary without a limit. Then I decide when an entry should be removed.

Question: A container restarts regularly with exit code 137 and no error in the log. What do you think of?
Answer: The process received a kill signal, usually because it went over the memory limit. I check the state for OOMKilled and look at the memory curve before it. A slow rise suggests a leak, a sudden jump a single large operation.

## Finding out why it is slow
"The page is slow." Many people now look for code that looks slow and rewrite a loop. Afterward the page is just as slow, because the loop took two of 1800 milliseconds. Guessing about speed fails nearly always. So **measure first**, change the largest item, and measure again.

### Waiting or working?

The first question divides all cases in two. Is the processor busy, or does the program wait?

- **Busy** (CPU bound): calculations, large loops, converting data. A profiler shows the function.
- **Waiting** (I/O bound): database, network, files, locks. The processor is idle. A trace or timing around the calls shows it.

In most web applications it is waiting. `time` gives a first hint for a program: if `real` is much larger than `user` plus `sys`, it waited.

### The profiler

A **profiler** measures how much time each function takes.

```python
import cProfile
import pstats


def is_known(name, names):
    return name in names


def count_known(orders, names):
    return sum(is_known(order, names) for order in orders)


names = [f"user{i}" for i in range(2000)]
orders = [f"user{i % 4000}" for i in range(4000)]
profiler = cProfile.Profile()
result = profiler.runcall(count_known, orders, names)

stats = pstats.Stats(profiler)
slowest = max(stats.stats.items(), key=lambda entry: entry[1][2])
(_, _, function), (_, calls, own_time, total_time, _) = slowest
print(result, "known;", function, "is slowest with", calls, "calls")
```

Output:
```text
2000 known; is_known is slowest with 4000 calls
```

Normally you print the table with `stats.sort_stats("tottime").print_stats(10)`:

```text
   ncalls  tottime  percall  cumtime  percall filename:lineno(function)
     4000    0.027    0.000    0.027    0.000 prof.py:5(is_known)
     4001    0.001    0.000    0.028    0.000 prof.py:10(<genexpr>)
```

**tottime** is the time in the function itself, and **cumtime** includes everything that it calls. Look first at `tottime` for the place of the work, and at `cumtime` to see which branch leads there. The table says: 4000 calls, and all the time is in `name in names`. `names` is a list, so each search looks at up to 2000 entries. With `names = set(names)`, one look is enough, and the time nearly disappears.

A **flame graph** shows the same as a picture: the wider a box, the more time. **Sampling** profilers look at the running program some hundred times per second and hardly slow it down. With them you can look at a process in production.

### Usual reasons

| Reason | Sign | Repair |
|---|---|---|
| N+1 queries | many equal, short queries in one request | one query with a join or `IN` |
| Missing index | one slow query, slower with more data | look at the plan, add an index |
| Quadratic loop | twice the data, four times the time | dictionary or set |
| Calls one after the other | the times add up | at the same time, or in one batch |
| Too much data | large answers, much memory | load less, use pages |
| Waiting for a lock or a connection | processor idle, many waiting | shorter transactions, larger pool |
| Repeated work | the same result again and again | cache, with a plan for updates |

### Test how it grows

Count the work instead of the time, and you get exact numbers:

```python
def pairs_checked(n):
    checks = 0
    for i in range(n):
        for j in range(i + 1, n):
            checks += 1
    return checks


for n in (100, 200, 400):
    print(n, pairs_checked(n))
```

Output:
```text
100 4950
200 19900
400 79800
```

Twice the data means four times the work. With 100 entries in a test nobody notices it. With 100,000 real entries it is five billion checks.

### Measure honestly

- Measure with data and load as in production. A cache that is always warm on your laptop tells you nothing about the first call.
- Repeat, and take the median or percentiles.
- Change one thing and compare with the same conditions.
- Know when to stop. If a page should answer in 300 milliseconds and does it in 200, turn to something else.
- If one part takes 20 percent of the time, making it infinitely fast saves only these 20 percent.

### Exercise

A report takes 60 seconds. The profiler shows 57 seconds in `cursor.execute` with 12,000 calls. What do you conclude, and what do you do?

### Solution

60 seconds of which 57 are spent in the database, but in 12,000 calls. Each one takes less than 5 milliseconds, so no single query is slow. The number is the problem: probably one query for each row of a list, so N+1. An index would not help. Load the data for all rows with one join, or collect the IDs and ask with `IN` in blocks. Then maybe ten queries are left, and most of the time is gone. Afterward measure again, because now another part is the largest.

### Key points

- Measure before you change anything, and work on the largest part.
- First decide whether the program works or waits.
- `tottime` shows where the work is, and `cumtime` the way to it.
- Many short queries are as bad as one slow query, and need another repair.
- Look at how the time grows with the data.

### Questions

Question: How do you approach a slow request?
Answer: I measure where the time goes, with a trace or a profiler, and check first whether the program works or waits. Then I improve the largest part and measure again. In web applications it is often the database: too many queries, or one without an index.

Question: What is the N+1 problem, and how do you notice it?
Answer: One query loads a list, and then one more query runs for each entry. In a trace or query log I see many equal queries with different IDs. I replace them by a join or one query with all IDs. A test that counts the queries prevents its return.

Question: What is the difference between tottime and cumtime in a profile?
Answer: tottime is the time spent in the function itself, without the functions that it calls. cumtime includes them. A function with high cumtime and low tottime only leads to the expensive part, and high tottime marks the place of the work.

Question: The processor is at 5 percent, but requests take two seconds. What do you look for?
Answer: The program waits. I look at queries, calls to other services, locks and the pool of connections. A trace shows which step takes the time. If many requests wait for a free connection, long transactions or a pool that is too small are the cause.

## Races, deadlocks and bugs that come and go
A test fails once in 200 runs. In the debugger everything is fine. After adding a log line, the failure is gone. Such faults drive people mad, but their behavior already tells you something: if watching the program changes the result, then **timing** matters.

### The lost update

```python
import threading


class Stock:
    def __init__(self, count):
        self.count = count
        self.barrier = threading.Barrier(2)

    def sell(self):
        if self.count > 0:
            self.barrier.wait()
            self.count -= 1


stock = Stock(1)
buyers = [threading.Thread(target=stock.sell) for _ in range(2)]
for buyer in buyers:
    buyer.start()
for buyer in buyers:
    buyer.join()
print("left:", stock.count)
```

Output:
```text
left: -1
```

One item was there, and two were sold. Both threads check, both see 1, and then both take one away. This is called **check then act**. Without the barrier, the fault would appear only when the second thread runs exactly between the two lines of the first, perhaps once in a million sales. The barrier makes both wait at the critical point until both are there, and the rare case happens every time.

This is the most useful trick for races: do not wait for bad luck, **build it**. Put a barrier or a pause at the suspicious place. If the failure then appears always, your hypothesis is confirmed.

The repair is to make check and change one step that cannot be divided: a lock around both, or in a database one statement such as `UPDATE stock SET count = count - 1 WHERE id = 7 AND count > 0`, and then look at the number of changed rows. A pause is never the repair. It only moves the bad moment.

### Tools that find races

Go, C, C++ and Rust programs can be built with a detector that watches every access to memory. `go test -race` or `clang -fsanitize=thread` report two accesses without protection, **even if nothing went wrong in this run**:

```text
WARNING: DATA RACE
Read at 0x00c00011c028 by goroutine 8:
  main.main.func1()
      /work/race.go:12 +0x2e
Previous write at 0x00c00011c028 by goroutine 11:
  main.main.func1()
      /work/race.go:12 +0x44
```

Both places are named. The program becomes several times slower, so use this in tests and not in normal operation. A run without a report proves only that this run touched no unprotected access.

### A program that stands still

If nothing moves any more and the processor is idle, think of a **deadlock**: two parts each hold what the other one needs. You need the stacks of **all** threads:

| Language | Command |
|---|---|
| Python | `faulthandler.dump_traceback_later(10)` in the code, or a tool such as py-spy |
| Java | `jstack <pid>`, which even says "Found one Java-level deadlock" |
| Go | send SIGQUIT with `kill -QUIT <pid>`, and it prints all goroutines and ends |
| C, C++ | `gdb -p <pid>`, then `thread apply all bt` |

```text
Thread 0x00007f74c3fff6c0 (most recent call first):
  File "dead.py", line 18 in second
Thread 0x00007f74c899c6c0 (most recent call first):
  File "dead.py", line 11 in first
```

One thread waits in line 18, the other in line 11. Both lines take a second lock. A look at the code shows that `first` takes lock A and then B, and `second` takes B and then A. The repair is a fixed order for all: always A before B. In databases, the server finds the deadlock itself and ends one transaction. Your program must then try it again.

If the processor is **busy** and nothing gets done, it is an endless loop or a livelock. Take three stack dumps, some seconds apart. What is the same in all of them is the place.

### Faults in time order without threads

Web pages have races too, with a single thread: a user types "pe" and then "pen". The answer for "pe" arrives **later** and overwrites the right results. Test it by delaying the first answer. Repair it by cancelling the old request, or by ignoring answers that do not belong to the newest one.

### Exercise

An order is sometimes sent twice. Two workers read `SELECT * FROM orders WHERE sent = 0 LIMIT 1`, send the order, and then write `sent = 1`. How do you prove the fault, and how do you repair it?

### Solution

Proof: put a pause of one second between reading and writing in a test system and start two workers. Both get the same order, every time. Repair: the worker must first **take** the order in one step, for example `UPDATE orders SET worker = 'w1' WHERE id = 5 AND worker IS NULL`, and go on only if one row was changed. PostgreSQL and MySQL also offer `SELECT ... FOR UPDATE SKIP LOCKED` inside a transaction. Also think about a worker that dies after sending and before writing. Then the order is sent again. So the receiver should recognize a repeated message by its ID.

### Key points

- If a fault disappears while you watch, suspect timing.
- Make a rare race certain with a barrier or a pause at the critical place.
- The repair is one indivisible step, not a pause.
- For a standstill, look at the stacks of all threads, and for deadlocks fix the order of the locks.
- Race detectors report unprotected access even when the run went well.

### Questions

Question: A bug disappears whenever you step through the code with a debugger. What does that suggest, and what do you do next?
Answer: It suggests a timing problem such as a race, because pausing changes the order of events. I look for shared data that is checked and then changed, make the bad order certain with a barrier or a pause, and use a race detector if there is one. Then I make both steps one atomic operation.

Question: What is a check then act race? Give an example.
Answer: A program checks a condition and acts on it later, while something else can change it in between. Two buyers both see one item left, and both buy it. The check and the action must be one step, with a lock or a single conditional update in the database.

Question: A service does not answer any more, and its processor load is zero. How do you find the reason?
Answer: I take a dump of all thread stacks before I restart it. If threads wait for locks that other waiting threads hold, it is a deadlock. If all wait for a connection or for an answer from another service, a missing time limit is the likely cause.

Question: How do you prevent deadlocks?
Answer: All code takes several locks in the same fixed order, holds them only for a short time and does not call foreign code or the network while holding one. Where possible I use a time limit for taking a lock, or only one lock.

## Crashes in native code
A program in C, C++ or an extension for Python ends with `Segmentation fault`. No message, no line, no exception. Such crashes come from memory that was used in a wrong way. This looks like magic at first, but with three tools the place is usually found within minutes: a debugger, a core dump and a sanitizer.

### What a segmentation fault is

Each process may use only certain parts of the memory. If it reads or writes elsewhere, the system stops it with the signal SIGSEGV. Usual reasons are a null pointer, access after the memory was freed, writing past the end of an array, and a recursion without end that uses up the stack.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct user { char name[16]; };

static struct user *find(int id) {
    return id == 1 ? calloc(1, sizeof(struct user)) : NULL;
}

static void greet(int id) {
    struct user *u = find(id);
    strcpy(u->name, "Ana");
    printf("Hello %s\n", u->name);
    free(u);
}

int main(void) {
    greet(1);
    greet(2);
    return 0;
}
```

### The debugger shows the place

Build with `-g`, so that the program contains names and line numbers, and with `-O0`, so that the compiler does not move code around. Then:

```bash
gcc -g -O0 crash.c -o crash
gdb -batch -ex run -ex bt -ex "print u" ./crash
```

```text
Program received signal SIGSEGV, Segmentation fault.
greet (id=2) at crash.c:13
13	    strcpy(u->name, "Ana");
#0  greet (id=2) at crash.c:13
#1  0x0000555555555223 in main () at crash.c:20
$1 = (struct user *) 0x0
```

`bt` stands for backtrace. `u` is `0x0`, a null pointer, because `find(2)` found nobody. The address tells you a lot: `0x0` or a very small number means a null pointer, perhaps plus the position of a field. A strange large number points to memory that was overwritten or freed.

### Core dumps

If the crash happens on a server, let the system write the memory of the dying process into a file, the **core dump**. `ulimit -c unlimited` allows it, and on systems with systemd `coredumpctl list` and `coredumpctl gdb` find and open it. With `gdb ./crash core` you then look at the crash as if you had been there. You need the same program file and its debug information. Keep both for every release. A core dump contains everything that was in memory, so treat it as secret.

### Sanitizers find the true cause

The crash is often far away from the mistake. This program writes one element too far, and usually **nothing** happens:

```c
#include <stdlib.h>

int main(void) {
    int *days = malloc(7 * sizeof(int));
    for (int i = 0; i <= 7; i++)
        days[i] = i;
    free(days);
    return 0;
}
```

The write damages something that belongs to somebody else, and the crash comes later or never. The compiler can add checks to each access:

```bash
gcc -g -fsanitize=address over.c -o over && ./over
```

```text
ERROR: AddressSanitizer: heap-buffer-overflow on address 0x50300000005c
WRITE of size 4 at 0x50300000005c thread T0
    #0 0x557e0f101237 in main over.c:6
0x50300000005c is located 0 bytes after 28-byte region
allocated by thread T0 here:
    #1 0x557e0f1011de in main over.c:4
```

It names the line of the write, the size, and where the memory came from: 28 bytes are 7 numbers, and the write is directly behind them. The mistake is `<=` instead of `<`.

| Tool | Finds |
|---|---|
| `-fsanitize=address` | out of bounds, use after free, double free, leaks on Linux |
| `-fsanitize=undefined` | signed integer overflow, wrong shifts, null pointers |
| `-fsanitize=thread` | races |
| `valgrind ./program` | similar, without building again, but much slower |

Run your tests with these in the build, not only after a crash.

### From higher languages

Python, Java and Node can also crash in this way, usually through an extension in C or a wrong call into a library. `python -X faulthandler app.py` prints the Python stack when a signal arrives, so you see which call led into the native code. Java writes a file `hs_err_pid*.log`. The line "Problematic frame" names the library. Then look for a known fault in that version, and try the previous one.

### Exercise

A server written in C++ crashes about once a day, always in `malloc` or `free`, each time called from another function. What does this tell you, and how do you go on?

### Solution

`malloc` and `free` are almost never wrong themselves. They crash because their own management data was **overwritten** before, by a write past the end of some block or by freeing twice. The place of the crash is only where the damage was noticed. That it changes each time fits. Reading the backtraces will not lead to the cause. Build the server with the address sanitizer and let the tests, or a copy with real traffic on a test system, run against it. It stops at the first wrong write and names the line and the block.

### Key points

- A segmentation fault is an access to memory that the program may not use.
- Build with `-g`, and look at the backtrace and the pointer values.
- Core dumps let you examine a crash afterward, but they contain secrets.
- The crash is often far from the mistake, and sanitizers stop at the mistake itself.
- Crashes inside `malloc` or `free` mean that memory was damaged earlier.

### Questions

Question: What are the usual causes of a segmentation fault?
Answer: Using a null pointer, using memory after it was freed, reading or writing beyond the end of an array, and a stack overflow through endless recursion. A debugger shows the place of the access, and a sanitizer shows the original mistake.

Question: What is a core dump, and what do you need to use it?
Answer: It is a file with the memory of a process at the moment of its crash. I open it in gdb together with exactly the same program file and its debug information, and then see the stack and the variables. It may contain passwords and personal data, so access must be limited.

Question: Why can a program with a buffer overflow run without any visible problem?
Answer: The write lands in memory that belongs to the process, such as the next block or unused space, so the system sees nothing wrong. The damage shows later, somewhere else, or never. The behavior is undefined and may change with each compiler or input.

Question: How does AddressSanitizer help more than a debugger?
Answer: It checks each memory access at run time and stops at the first wrong one, with the line, the kind of mistake and the place where the memory was allocated or freed. A debugger only shows where the program finally crashed, which may be far away from the cause.
