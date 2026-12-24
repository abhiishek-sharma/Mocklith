---
title: C close to the system
level: advanced
---

## How a program lies in memory and why speed depends on it
Every running program has the impression that it owns the whole memory. This is **virtual memory**: the processor and the operating system translate each address of the program to a place in the real memory, in pieces called **pages**, usually 4 kilobytes. Two programs can use the same address and mean different places. An address without a translation leads to a segmentation fault.

### The areas

From low to high addresses, a typical program on Linux looks like this.

| Area | Holds | Changes while running |
|---|---|---|
| text | machine code, read only | no |
| read-only data | string literals, `const` globals | no |
| data | globals and statics with a first value | content only |
| bss | globals and statics that start at zero | content only |
| heap | blocks from `malloc` | grows upward |
| mapped area | shared libraries, very large blocks, mapped files | grows |
| stack | local variables, return addresses | grows downward on most systems |

```c
#include <stdio.h>
#include <stdlib.h>

static int table[1000];
static int limit = 5;

static int count_calls(void) {
    static int calls;
    return ++calls;
}

int main(void) {
    const char *text = "fixed";
    int local = 1;
    int *block = malloc(sizeof *block);
    if (block == NULL) return 1;
    *block = 2;
    count_calls();
    printf("%d %d %d %d %c\n", table[999], limit, count_calls(),
           local + *block, text[0]);
    free(block);
    return 0;
}
```

Output:
```text
0 5 2 3 f
```

`table` and `calls` are in the bss area. It takes no space in the program file, since only its size is stored. `limit` is in the data area. `text` is a variable on the stack, but the characters are in read-only memory. `block` is on the stack, and what it points at is on the heap. Interviewers like to ask exactly this. The command `size app` prints the sizes of the first areas.

### The stack in detail

Each function call creates a **stack frame** with the return address, saved registers and local variables. Returning only moves the stack pointer back. Nothing is erased. That is why the value of a dead local variable can still be there for a while, and why the bug "returning the address of a local" sometimes seems to work.

The limit is usually 8 megabytes for the main thread on Linux. A local array of 10 megabytes or an endless recursion crosses it and gives a segmentation fault. `ulimit -s` shows the limit.

### The cache decides the speed

Reading from the main memory takes about 100 nanoseconds. In that time a processor could do some hundred calculations. So it keeps copies of recently used memory in small fast memories, the **caches**. Data move in **cache lines** of usually 64 bytes. After you have read one `int`, its 15 neighbors are there too.

```c
#include <stdio.h>

enum { N = 512 };
static int grid[N][N];

static long sum_rows(void) {
    long sum = 0;
    for (int r = 0; r < N; r++)
        for (int c = 0; c < N; c++) sum += grid[r][c];
    return sum;
}

static long sum_columns(void) {
    long sum = 0;
    for (int c = 0; c < N; c++)
        for (int r = 0; r < N; r++) sum += grid[r][c];
    return sum;
}

int main(void) {
    for (int r = 0; r < N; r++)
        for (int c = 0; c < N; c++) grid[r][c] = r ^ c;
    printf("%d\n", sum_rows() == sum_columns());
    return 0;
}
```

Output:
```text
1
```

Both functions give the same sum. The first reads the memory in order. The second jumps by 2048 bytes in every step, so nearly every access needs another line. For tables that are larger than the cache, the second form is several times slower. An optimizer can sometimes exchange the loops, but do not count on it.

What follows from this:

- Go through arrays in the order of memory.
- Prefer arrays to linked structures.
- Keep together what is used together, and move rarely used members of a struct to another place.
- Make structs small, as in the lesson on padding.

### How to make a program faster

1. Build with `-O2`. This alone often brings a factor of 3 to 5 over `-O0`.
2. Measure with a profiler such as `perf`. Your guess about the slow place is often wrong.
3. Improve the algorithm first. A hash table in place of a nested loop beats any trick.
4. Then reduce allocations and system calls, for example by reading larger blocks.
5. Then look at the memory layout.
6. Measure again after each step, on realistic data.

Do not use `register` or replace multiplications with shifts. The compiler does this better.

### Exercise

Say for each of these where it lies: `int a = 3;` outside of functions, `static char buf[4096];`, the array `v` in `void f(void) { int v[10]; }`, the text in `char *s = "hi";`, the text in `char t[] = "hi";` inside `main`, and the block from `calloc(10, 4)`.

### Solution

`a` is in the data area, because it has a first value other than zero. `buf` is in the bss area. `v` is on the stack while `f` runs. The characters of `s` are in read-only data, and `s` itself is wherever it was declared. `t` is an array of three characters on the stack, filled with a copy, so it may be changed. The block from `calloc` is on the heap, or in a separate mapping if it is very large.

### Key points

- Code and literals are read only, globals are in data or bss, locals on the stack, `malloc` blocks on the heap.
- Returning from a function erases nothing, it only gives the stack space free.
- Memory travels in cache lines of usually 64 bytes, so order and closeness decide the speed.
- Improve the algorithm first, then allocations, then layout, and measure each step.

### Questions

Question: Describe the memory layout of a C program.
Answer: The text area holds the machine code, read-only data holds literals and constants, the data area holds initialized globals, and bss holds those that start at zero. The heap holds blocks from malloc, and the stack holds call frames with local variables. Shared libraries and mapped files have their own areas between them.

Question: What is the bss section, and why does it exist?
Answer: It holds global and static variables without an initial value or with zero. The program file only records its size, and the system provides zeroed memory at the start. So a large zero array does not make the file larger.

Question: Two loops add up the same matrix, one by rows and one by columns. Why is one much faster?
Answer: C stores a matrix row by row. The row loop reads neighboring memory, so one cache line serves many accesses. The column loop jumps a whole row each time and needs a new line nearly every time, which means waiting for slow memory when the matrix is larger than the cache.

Question: What happens on a stack overflow?
Answer: The stack grows beyond its limit into memory that is not mapped, and the program gets a segmentation fault. Typical causes are endless recursion and very large local arrays. Use a loop, static memory or the heap.

## Processes, pipes and signals
A **process** is a running program with its own memory. On Unix systems such as Linux and macOS, a process starts another one with `fork` and `exec`. Shells, web servers and build tools are built on these calls. They belong to POSIX and not to the C standard, and Windows uses other functions.

### fork, exec, wait

`fork()` makes a copy of the current process. Both go on after the call. The return value tells them apart: 0 in the child, and the process number of the child in the parent. `execvp` replaces the program in a process with another one and returns only if it failed. `waitpid` waits for a child and collects its exit status.

```c
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int counter = 1;
    printf("before\n");
    fflush(stdout);

    pid_t child = fork();
    if (child < 0) {
        perror("fork");
        return 1;
    }
    if (child == 0) {
        counter += 100;
        char *args[] = {"sh", "-c", "exit 7", NULL};
        execvp(args[0], args);
        perror("execvp");
        _exit(127);
    }

    int status = 0;
    if (waitpid(child, &status, 0) < 0) return 1;
    if (WIFEXITED(status)) {
        printf("child gave %d, counter is %d\n", WEXITSTATUS(status), counter);
    }
    return 0;
}
```

Output:
```text
before
child gave 7, counter is 1
```

`counter` is still 1 in the parent, because each process has its own memory. The system does not copy all memory at the `fork`. Both share the pages until one of them writes, and only then that page is copied. This is called **copy on write**.

`fflush` before `fork` matters. Text that is still in the output buffer would be copied too and printed twice. The child uses `_exit`, which ends the process without writing out the copied buffers.

A child that has ended but was not collected by `waitpid` stays in the process table as a **zombie**. A server that forgets to wait fills this table. If the parent ends first, the child becomes an **orphan** and is adopted by a system process.

### Pipes

A **pipe** is a one-way channel with two file descriptors: one to read, one to write. Create it before the `fork`, and both processes have it.

```c
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int ends[2];
    if (pipe(ends) != 0) return 1;

    pid_t child = fork();
    if (child < 0) return 1;
    if (child == 0) {
        close(ends[0]);
        const char *text = "result 42";
        ssize_t n = write(ends[1], text, strlen(text));
        close(ends[1]);
        _exit(n < 0 ? 1 : 0);
    }

    close(ends[1]);
    char buffer[64];
    size_t used = 0;
    ssize_t n;
    while ((n = read(ends[0], buffer + used, sizeof buffer - 1 - used)) > 0) {
        used += (size_t)n;
    }
    buffer[used] = '\0';
    close(ends[0]);
    waitpid(child, NULL, 0);
    printf("parent read: %s\n", buffer);
    return 0;
}
```

Output:
```text
parent read: result 42
```

Each side closes the end that it does not use. This is not just tidy. `read` reports the end of the data (0) only when **all** write ends are closed. If the parent kept its own write end open, it would wait forever.

`read` and `write` may handle fewer bytes than you asked for. So they belong in a loop. The same is true for network sockets. The shell connects two programs with `|` by putting the ends of a pipe in the place of standard output and standard input, with `dup2`.

### Signals

A **signal** interrupts a process: Ctrl+C sends `SIGINT`, `kill` sends `SIGTERM`, a bad memory access causes `SIGSEGV`. `SIGKILL` cannot be handled. You can install a function that runs when a signal arrives.

```c
#define _POSIX_C_SOURCE 200809L
#include <signal.h>
#include <stdio.h>
#include <string.h>

static volatile sig_atomic_t stop_requested = 0;

static void on_signal(int number) {
    (void)number;
    stop_requested = 1;
}

int main(void) {
    struct sigaction action;
    memset(&action, 0, sizeof action);
    action.sa_handler = on_signal;
    sigemptyset(&action.sa_mask);
    if (sigaction(SIGTERM, &action, NULL) != 0) return 1;

    int rounds = 0;
    while (!stop_requested) {
        rounds++;
        if (rounds == 3) raise(SIGTERM);
    }
    printf("stopped after %d rounds, cleaning up\n", rounds);
    return 0;
}
```

Output:
```text
stopped after 3 rounds, cleaning up
```

The handler can run between any two instructions, even in the middle of `malloc` or `printf`. If it called the same function, that function's data could be destroyed. So a handler does almost nothing: it sets a flag of the type `volatile sig_atomic_t`, and the main loop does the work. The manual lists the few functions that are allowed in a handler, the **async-signal-safe** ones. `write` is among them, `printf` and `malloc` are not.

A system call that was waiting can return early with the error `EINTR` when a signal arrives. Try it again, or set the flag `SA_RESTART` in `sa_flags`.

### Processes or threads?

| Property | Processes | Threads |
|---|---|---|
| memory | separate | shared |
| crash of one | the others live on | all end |
| exchange of data | pipes, sockets, shared memory | directly, with locks |
| cost to create | higher | lower |

### Exercise

What does this program print, and how many processes exist at the end: `fork(); fork(); printf("x\n");`?

### Solution

It prints `x` four times. The first `fork` turns one process into two. Both run the second `fork`, which makes four. Each prints one line. In general, n calls in a row give 2 to the power of n processes. The order of the lines is not fixed, but here they all look the same. The original process does not wait for the others, so some of them may print after it has ended.

### Key points

- `fork` returns 0 in the child and the child's number in the parent, and memory is not shared.
- `execvp` replaces the program and returns only on failure.
- Collect every child with `waitpid`, or it stays as a zombie.
- Close unused pipe ends, or the reader never sees the end.
- A signal handler should only set a `volatile sig_atomic_t` flag.

### Questions

Question: What does fork do, and how do parent and child differ?
Answer: It creates a copy of the process that goes on from the same point. The child gets 0 as the return value, and the parent gets the child's process id. Each has its own memory, copied only when one of them writes, while open file descriptors are shared.

Question: What is a zombie process?
Answer: A process that has ended, but whose parent has not yet read its exit status with wait. It uses no memory or processor time, but keeps an entry in the process table. A parent that starts many children must collect them, or handle SIGCHLD.

Question: Why must you not call printf in a signal handler?
Answer: The signal may arrive while the program is in the middle of printf or malloc, with internal data half changed or a lock held. Calling it again can corrupt data or deadlock. Set a flag and let the main program react, or use an async-signal-safe function such as write.

Question: Why does a parent sometimes hang when it reads from a pipe, although the child has ended?
Answer: read returns 0 only when every write end is closed. If the parent, or another child, still has a copy of the write end open, the system expects more data. Close the unused ends directly after fork.

## Threads, mutexes and atomics in C
Threads run at the same time inside one process and share its memory. In C there are two interfaces: the POSIX functions with the prefix `pthread_`, found on all Unix systems, and `<threads.h>` from C11, which is optional and less common. This lesson uses the first. Compile with `-pthread`.

```c
#include <pthread.h>
#include <stdio.h>

typedef struct {
    const int *values;
    size_t count;
    long sum;
} Part;

static void *add_part(void *argument) {
    Part *part = argument;
    long sum = 0;
    for (size_t i = 0; i < part->count; i++) sum += part->values[i];
    part->sum = sum;
    return NULL;
}

int main(void) {
    enum { N = 1000 };
    static int values[N];
    for (int i = 0; i < N; i++) values[i] = i + 1;

    Part parts[2] = {{values, N / 2, 0}, {values + N / 2, N / 2, 0}};
    pthread_t threads[2];
    for (int i = 0; i < 2; i++) {
        if (pthread_create(&threads[i], NULL, add_part, &parts[i]) != 0) return 1;
    }
    for (int i = 0; i < 2; i++) pthread_join(threads[i], NULL);
    printf("%ld\n", parts[0].sum + parts[1].sum);
    return 0;
}
```

Output:
```text
500500
```

The function of a thread takes and returns a `void *`. Pass the address of a struct with everything that it needs. `pthread_join` waits for the end of a thread. The struct must live until then. A common mistake is to pass `&i` from the loop: all threads would read the same variable while it changes.

Each thread has its own `Part`, so nothing is shared for writing. This is the simplest and fastest design. Prefer it.

How many threads make sense? For pure calculation, about as many as the machine has processor cores. More threads only take turns and push each other's data out of the cache. A thread also costs time to create and memory for its stack, often 8 megabytes of address space. So programs with many small jobs create a few threads once and give them jobs through a queue. The next example shows such a queue.

### Data races and mutexes

If two threads use the same variable without order and one of them writes, this is a **data race**, which is undefined behavior. `count++` is a read, an addition and a write. Two threads can read the same old value, and one increase is lost. A **mutex** lets only one thread at a time into a section.

```c
#include <pthread.h>
#include <stdio.h>

typedef struct {
    pthread_mutex_t lock;
    pthread_cond_t not_empty;
    int items[64];
    int count;
    int closed;
} Box;

static void box_put(Box *box, int item) {
    pthread_mutex_lock(&box->lock);
    if (box->count < 64) box->items[box->count++] = item;
    pthread_cond_signal(&box->not_empty);
    pthread_mutex_unlock(&box->lock);
}

static void box_close(Box *box) {
    pthread_mutex_lock(&box->lock);
    box->closed = 1;
    pthread_cond_broadcast(&box->not_empty);
    pthread_mutex_unlock(&box->lock);
}

static int box_take(Box *box, int *item) {
    pthread_mutex_lock(&box->lock);
    while (box->count == 0 && !box->closed) {
        pthread_cond_wait(&box->not_empty, &box->lock);
    }
    int found = box->count > 0;
    if (found) *item = box->items[--box->count];
    pthread_mutex_unlock(&box->lock);
    return found;
}

static void *consumer(void *argument) {
    static long sum = 0;
    int item = 0;
    while (box_take(argument, &item)) sum += item;
    return &sum;
}

int main(void) {
    Box box = {.lock = PTHREAD_MUTEX_INITIALIZER,
               .not_empty = PTHREAD_COND_INITIALIZER};
    pthread_t thread;
    if (pthread_create(&thread, NULL, consumer, &box) != 0) return 1;
    for (int i = 1; i <= 50; i++) box_put(&box, i);
    box_close(&box);
    void *result = NULL;
    pthread_join(thread, &result);
    printf("%ld\n", *(long *)result);
    return 0;
}
```

Output:
```text
1275
```

`pthread_cond_wait` puts the thread to sleep until another one signals. While it sleeps, the mutex is free, and when it returns, the mutex is held again. The condition must be tested in a **loop** and not with `if`. A thread may wake up without a signal, or another one may have taken the item first.

To keep the listing short, `box_put` drops an item when the box is full. A real version would wait on a second condition variable or report the failure.

Every path out of the function must unlock. With several `return` statements it is easy to forget one. Use a single exit, as shown in the lesson on cleanup.

### Deadlock

Thread 1 holds lock A and wants B, thread 2 holds B and wants A. Both wait forever. The remedy is a fixed order: everybody takes A before B. Do not call unknown functions while you hold a lock, and hold it as short as possible.

### Atomics

For one counter or flag, `<stdatomic.h>` from C11 is enough.

```c
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

static atomic_int hits;

static void *work(void *unused) {
    (void)unused;
    for (int i = 0; i < 10000; i++) atomic_fetch_add(&hits, 1);
    return NULL;
}

int main(void) {
    pthread_t threads[4];
    for (int i = 0; i < 4; i++) {
        if (pthread_create(&threads[i], NULL, work, NULL) != 0) return 1;
    }
    for (int i = 0; i < 4; i++) pthread_join(threads[i], NULL);
    printf("%d\n", atomic_load(&hits));
    return 0;
}
```

Output:
```text
40000
```

`atomic_fetch_add` is one indivisible step. The default order of atomics is the strictest and the easiest to understand. There are weaker orders: a store with `memory_order_release`, read by a load with `memory_order_acquire`, makes everything visible that was written before the store. Use them only with a measured reason.

### Functions that are not safe

Some old functions keep hidden state: `strtok`, `localtime`, `rand`, and your own functions with `static` variables. In threads use `strtok_r` and `localtime_r`. `errno` is separate for each thread. A variable marked `_Thread_local` exists once per thread.

Run threaded tests with `-fsanitize=thread`. It reports data races even when the result happened to be right.

### Exercise

A teammate writes `if (box->count == 0) pthread_cond_wait(...)` and it "works in all tests". Describe a sequence of events with two consumers in which it fails.

### Solution

The box is empty, and consumer A waits. The producer puts one item and signals. Before A gets the mutex back, consumer B arrives, locks the mutex, sees one item and takes it. Now A returns from the wait. With `if`, it does not look again and takes an item from an empty box, so it reads `items[-1]`. With `while`, it sees that the box is empty and waits again. Unprompted wakeups lead to the same error with only one consumer.

### Key points

- Give each thread its own data where possible, and join before you read results.
- Never pass the address of a loop variable to a thread.
- Protect shared data with a mutex in every access, reads included.
- Wait on a condition variable in a `while` loop.
- Use atomics for single values, and never `volatile` for this purpose.

### Questions

Question: Why must pthread_cond_wait be called in a loop?
Answer: The condition may be false when the thread wakes up. Another thread may have consumed the item first, or the wakeup may be spurious. The loop checks the condition again while holding the mutex and waits again if needed.

Question: What is wrong with passing &i from a for loop to pthread_create?
Answer: All threads get the address of the same variable, which the loop keeps changing and which may end before they read it. This is a data race, and several threads may see the same number. Give each thread its own element of an array or struct.

Question: How do you avoid deadlocks?
Answer: Define one order for all locks and always take them in this order. Hold as few locks as possible at a time and for a short time, and do not call callbacks or slow functions while holding one. Tools such as the thread sanitizer can report an inconsistent order.

Question: What does thread-safe mean for a function, and which standard functions are not?
Answer: It can be called from several threads at once without wrong results. Functions with hidden static state are not, such as strtok, localtime and often rand. Use the variants that take the state as a parameter, such as strtok_r, or protect the calls with a lock.

## volatile, registers and embedded C
Much C code runs without an operating system, on small chips in sensors, machines and cars. The language is the same, but some rules get a new weight: there is little memory, there is often no disk or screen, and the hardware is controlled by reading and writing special addresses.

### Registers and volatile

A device shows its state in **registers**, which appear at fixed memory addresses. Reading such an address asks the device. Writing gives it an order.

```c
#include <stdint.h>

#define UART_STATUS (*(volatile uint32_t *)0x40001000u)
#define UART_DATA   (*(volatile uint32_t *)0x40001004u)
#define UART_READY  (1u << 5)

void uart_send(uint8_t byte) {
    while ((UART_STATUS & UART_READY) == 0) {
    }
    UART_DATA = byte;
}
```

The addresses come from the manual of the chip and are only examples here. Without `volatile`, the compiler sees a loop in which nothing changes the variable. It would read the address once and then loop forever, or not at all.

`volatile` tells the compiler: every read and write in the program must really happen, in this order, as far as volatile accesses among themselves are concerned. Use it in three cases.

- registers of hardware
- a variable that an interrupt or signal handler changes
- a local variable that must keep its value across `setjmp` and `longjmp`

### What volatile does not do

It does not make an operation atomic: `counter++` on a volatile variable is still a read, an addition and a write. It does not order the access against normal variables. It does not order accesses of several processor cores. So it is no tool for threads. Use atomics or a mutex there. This is the most asked question about `volatile`.

A pointer can be `const volatile`: the program may not write, but the value can change by itself. A status register that can only be read is declared like this.

### Interrupts

An **interrupt** stops the program and runs a short function, the interrupt service routine. The rules are like those for signal handlers.

```c
static volatile uint32_t ticks;

void timer_interrupt(void) {
    ticks++;
}

uint32_t ticks_now(void) {
    uint32_t first, second;
    do {
        first = ticks;
        second = ticks;
    } while (first != second);
    return first;
}
```

- Keep the routine short: take the data, put it into a ring buffer, set a flag, leave.
- Do not wait, allocate or print in it.
- If a value is larger than the processor can read in one step, the interrupt may arrive between the two halves, and you get a mixed value. Reading twice until both agree, as above, is one solution. Switching interrupts off for a moment is another one.

On a 32-bit processor a `uint32_t` is normally read in one step, so the loop is only needed on 8-bit and 16-bit chips.

### Living with little memory

Typical chips have between a few and a few hundred kilobytes of memory. That changes the style.

| Habit | Reason |
|---|---|
| no `malloc` after the start, or none at all | the heap can break into small pieces, and nobody can handle a failure |
| fixed arrays, ring buffers and pools | the memory use is known while linking |
| no recursion | the stack is small, and its use must be computed |
| `const` tables | they stay in the flash memory and use no RAM |
| exact types such as `uint8_t` | small and clear |
| whole numbers in place of `float` | many chips have no unit for floating point |

A fraction can be stored as a scaled whole number, called **fixed point**.

```c
#include <stdint.h>
#include <stdio.h>

static int32_t multiply_q8(int32_t a, int32_t b) {
    return (int32_t)(((int64_t)a * b) / 256);
}

static uint8_t checksum(const uint8_t *data, size_t size) {
    uint8_t sum = 0;
    for (size_t i = 0; i < size; i++) sum = (uint8_t)(sum + data[i]);
    return (uint8_t)(0u - sum);
}

int main(void) {
    int32_t speed = 640;
    int32_t factor = 384;
    int32_t result = multiply_q8(speed, factor);
    printf("%d.%02d\n", (int)(result / 256), (int)(result % 256 * 100 / 256));

    const uint8_t frame[] = {0x10, 0x20, 0xF0};
    printf("%02X\n", checksum(frame, sizeof frame));
    return 0;
}
```

Output:
```text
3.75
E0
```

The numbers are stored times 256: 640 is 2.5 and 384 is 1.5. After a multiplication the scale is there twice, so one is divided away. The product needs 64 bits for a moment.

The checksum is chosen so that all bytes and the checksum add up to 0. The receiver adds everything and compares with 0. Simple checks like this find most errors on a wire. A CRC finds more.

### The start and the main loop

There is no operating system that calls `main`. A small start routine copies the data area from flash to RAM, sets the bss area to zero, and then calls it. The program usually never ends:

```c
int main(void) {
    hardware_init();
    for (;;) {
        watchdog_reset();
        read_sensors();
        update_outputs();
        sleep_until_interrupt();
    }
}
```

A **watchdog** is a timer in the chip that restarts it if the program does not report in time. It rescues a device that hangs. Larger systems use a small real-time operating system with tasks and priorities.

Safety rules such as MISRA C forbid parts of the language, among them dynamic memory, recursion and most casts. Cars and medical devices follow such rules, and tools check them.

### Exercise

Test logic without the hardware: write `int read_level(const volatile uint32_t *status)` that returns bits 8 to 15 of a register. Call it with the address of a normal variable. Why is it good to pass the address and not to use a fixed macro?

### Solution

```c
#include <stdint.h>
#include <stdio.h>

static int read_level(const volatile uint32_t *status) {
    return (int)((*status >> 8) & 0xFFu);
}

int main(void) {
    uint32_t fake_register = 0x00032A01u;
    printf("%d\n", read_level(&fake_register));
    return 0;
}
```

Output:
```text
42
```

`0x2A` is 42. With the address as a parameter, the test runs on your own computer with a normal variable as a fake device. The real program passes the address from the manual. The register is read exactly once, which matters because some registers change when they are read.

### Key points

- `volatile` forces every access to happen, for registers and for data changed by handlers.
- It gives neither atomic operations nor order between threads.
- Keep interrupt routines short, and hand data over through a ring buffer or flag.
- Without a heap, use fixed arrays, pools and ring buffers.
- Pass register addresses as parameters, so that the logic can be tested without the device.

### Questions

Question: What does volatile mean, and when do you need it?
Answer: The compiler must perform every read and write of the object as written and may not cache or remove it. It is needed for hardware registers, for variables that are changed by an interrupt or signal handler, and around setjmp. It is not a tool for synchronizing threads.

Question: Can a variable be both const and volatile?
Answer: Yes. const says that this program does not write to it, and volatile says that it can change by other means. A read-only status register of a device is the usual example.

Question: Why is malloc often forbidden in embedded software?
Answer: The time it takes is not predictable, the heap can break into pieces so that a request fails after weeks, and there is often no sensible reaction to a failure. With fixed arrays and pools, the memory need is known when the program is built.

Question: An interrupt increments a 32-bit counter on a 16-bit processor. Why can the main program read a wrong value?
Answer: The processor reads the counter in two steps. If the interrupt comes between them, the halves belong to different values. Switch the interrupt off during the read, or read twice until both values agree. volatile alone does not solve it.
