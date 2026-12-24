---
title: Correct, tested and secure C
level: advanced
---

## Undefined behavior and the optimizer
The C standard says what correct programs do. For certain mistakes it says nothing at all. This is **undefined behavior**. The program may crash, give a wrong result, seem to work, or delete a check that you wrote. No result is "wrong" for the compiler, because the standard has no opinion about it.

It is there for a reason. C runs on very different machines, and checking every addition and every index would cost time. So the language gives the duty to you, and the compiler may assume that you have done it.

### The compiler uses the assumption

```c
int first_or_zero(const int *p) {
    int value = *p;
    if (p == NULL) return 0;
    return value;
}
```

`*p` is undefined if `p` is null. The compiler concludes that `p` is not null, so the test below can never be true, and the optimizer may remove it. The program worked in the debug build, and in the release build the check has vanished. The compiler is right by the rules. The test had to come before the use.

Another example is a test for overflow after the fact: `if (x + 1 < x)` for a signed `x`. Signed overflow is undefined, so the compiler may treat the condition as always false.

### The list to know

| Mistake | How to avoid it |
|---|---|
| index outside the array | check the index, pass lengths |
| null, dangling or uninitialized pointer | clear ownership, give first values |
| reading an uninitialized variable | initialize at the declaration |
| signed integer overflow | test before the operation |
| division by zero, `INT_MIN / -1` | test the divisor |
| shift by a negative or too large count | test the count, use unsigned types |
| changing a string literal | `const char *` |
| changing one variable twice without order | one change per statement |
| wrong types in `printf` or `scanf` | `-Wall` |
| overlapping areas with `memcpy` | `memmove` |
| reading memory through an unrelated type | `memcpy` |
| two threads, one variable, no lock | mutex or atomic |
| missing `return` whose value is used | `-Wall` |

Two weaker terms are often confused with it. **Implementation-defined** behavior is chosen and documented by the compiler, such as the size of `long` or whether `char` is signed. **Unspecified** behavior is one of several allowed results without a document, such as the order in which arguments of a call are evaluated.

### Test first, then calculate

```c
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>

static bool add_checked(int a, int b, int *sum) {
    if (b > 0 && a > INT_MAX - b) return false;
    if (b < 0 && a < INT_MIN - b) return false;
    *sum = a + b;
    return true;
}

static bool multiply_checked(int a, int b, int *product) {
    long long wide = (long long)a * b;
    if (wide > INT_MAX || wide < INT_MIN) return false;
    *product = (int)wide;
    return true;
}

int main(void) {
    int sum = 0, product = 0;
    bool a = add_checked(INT_MAX, 1, &sum);
    bool b = add_checked(-5, 3, &sum);
    printf("%d %d %d\n", a, b, sum);
    bool c = multiply_checked(100000, 100000, &product);
    bool d = multiply_checked(-300, 7, &product);
    printf("%d %d %d\n", c, d, product);
    return 0;
}
```

Output:
```text
0 1 -2
0 1 -2100
```

`multiply_checked` calculates in a wider type, where the product always fits, and looks at the result there.

The calls stand on lines of their own for a reason. It is tempting to write this:

```c
printf("%d %d\n", add_checked(-5, 3, &sum), sum);
```

The order in which the arguments of a call are evaluated is unspecified. Many compilers would read `sum` before the function has changed it and print the old value. Never read a variable in the same call that changes it.

GCC and Clang also offer `__builtin_add_overflow(a, b, &sum)`, and C23 has `ckd_add` in `<stdckdint.h>`. They calculate and tell you whether the result fits.

### Undefined behavior reaches back

It is not limited to one line. If a run of the program contains undefined behavior, the standard gives no promise for the whole run, even for the output before it. So "it printed the right thing" proves nothing. Neither does "it worked for years". A new compiler version may use an assumption that the old one did not.

### How to find it

```bash
gcc -std=c17 -g -O1 -fsanitize=address,undefined app.c -o app
```

UndefinedBehaviorSanitizer adds a check to each risky operation and prints a line such as `runtime error: signed integer overflow: 2147483647 + 1 cannot be represented in type 'int'`. Use it together with AddressSanitizer in all tests. Compile also with a second compiler, since each finds different things.

There are options that define some cases, such as `-fwrapv`, which makes signed numbers wrap around. The Linux kernel uses several of them. But then your code depends on these options and is not portable C.

### Exercise

What is wrong with `int middle = (low + high) / 2;` in a search over a huge array, and with `abs(x)` for every `int`? Write a safe version for both.

### Solution

```c
#include <limits.h>
#include <stdio.h>

static int middle(int low, int high) {
    return low + (high - low) / 2;
}

static unsigned int magnitude(int x) {
    return x < 0 ? 0u - (unsigned int)x : (unsigned int)x;
}

int main(void) {
    printf("%d\n", middle(INT_MAX - 2, INT_MAX) == INT_MAX - 1);
    printf("%u %u\n", magnitude(-7), magnitude(INT_MIN));
    return 0;
}
```

Output:
```text
1
7 2147483648
```

`low + high` can overflow, while `high - low` cannot when both are at least 0. The negative range of `int` has one more value than the positive range, so `abs(INT_MIN)` has no valid result. The unsigned type has room for it, and unsigned arithmetic is always defined.

### Key points

- Undefined behavior removes every promise for the whole run.
- The optimizer assumes that it never happens and may delete late checks.
- Test before you calculate, and before you dereference.
- Unspecified and implementation-defined behavior are allowed but vary.
- Run all tests with the address and undefined behavior sanitizers.

### Questions

Question: Why does C have undefined behavior at all?
Answer: It lets compilers produce fast code on different machines without checks for every operation, and it lets them assume that programs are correct when they optimize. The price is that the programmer must avoid these cases, since no error is reported.

Question: A program works with -O0 and fails with -O2. Is it a compiler bug?
Answer: Rarely. Most of the time the program has undefined behavior, such as an uninitialized variable, an overflow or an access outside an array, and the optimizer uses the assumption that this never happens. Build with the sanitizers and all warnings before you suspect the compiler.

Question: How do you check for signed overflow correctly?
Answer: Before the operation, for example `if (b > 0 && a > INT_MAX - b)` for an addition. Or calculate in a wider type, or use the overflow functions of the compiler or of C23. Testing the result afterwards is too late, because the overflow is already undefined.

Question: What is the difference between undefined and implementation-defined behavior?
Answer: Undefined behavior has no rules, so anything may happen. Implementation-defined behavior is a choice that every compiler must document, such as the size of int. A program may rely on the second if it accepts that it is not portable.

## Conversions, aliasing and other quiet traps
Some bugs give no crash and, with the usual options, often no warning. The value is just wrong. This lesson collects the ones that catch experienced programmers.

### Sizes and signs

You know that an `int` turns unsigned when it meets an unsigned number. Look at what this does with sizes.

```c
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static int fits_wrong(int length, size_t room) {
    return length < room;
}

static int fits_right(int length, size_t room) {
    return length >= 0 && (size_t)length < room;
}

int main(void) {
    printf("%d %d\n", fits_wrong(-1, 100), fits_right(-1, 100));

    size_t used = 3, wanted = 5;
    printf("%d\n", used - wanted > 1000);

    uint32_t count = 0x40000001;
    uint32_t bytes = count * 4;
    printf("%u\n", bytes);

    uint8_t level = 0xFF;
    printf("%d %d\n", ~level == 0, (uint8_t)~level == 0);
    return 0;
}
```

Output:
```text
0 0
1
4
0 1
```

- In `fits_wrong`, -1 becomes a huge number. Here this gives the harmless answer "does not fit". In other places it is the other way round: a negative length passes a test `if (length > 100) return;` and is then used in `memcpy`, where it becomes a huge `size_t`.
- `used - wanted` cannot be negative. Compare `used < wanted` before you subtract.
- `count * 4` wraps around to 4. A block of 4 bytes would be allocated for a billion items.
- `~level` is computed as `int`, so its upper bits are ones, and the comparison fails without a cast.

The rule: check values from outside when they arrive, while they are still signed or still small, and then convert them once.

### char can be negative

Plain `char` is signed on most desktop systems. So `char c = getchar();` cannot tell byte 255 from `EOF`, and `table[c]` with a letter from another language reads before the table. Use `unsigned char` for bytes and as an index.

### Strict aliasing

The compiler assumes that two pointers of different types do not lead to the same memory. This is the **strict aliasing** rule. It lets it keep values in registers while writing through other pointers.

```c
void scale(float *data, int *count) {
    for (int i = 0; i < *count; i++) data[i] *= 2;
}
```

`data[i]` is a `float`, `*count` is an `int`. So the compiler may read `*count` once and keep it. If both could be the same memory, it would have to read it again in each round.

You break the rule when you cast a pointer and read through it, for example `*(uint32_t *)&some_float`. The compiler may then use an old value or change the order of the accesses. There are exceptions: `char`, `signed char` and `unsigned char` may look at anything, and the signed and unsigned forms of one type may be mixed. The correct way is `memcpy`, which compilers turn into a single instruction.

```c
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

static uint32_t load_u32(const unsigned char *bytes) {
    uint32_t value = 0;
    memcpy(&value, bytes, sizeof value);
    return value;
}

int main(void) {
    unsigned char message[9] = {0};
    uint32_t number = 123456;
    memcpy(message + 1, &number, sizeof number);
    printf("%" PRIu32 "\n", load_u32(message + 1));
    return 0;
}
```

Output:
```text
123456
```

`message + 1` is not a multiple of 4. A cast to `uint32_t *` would also break the alignment rule, which stops the program on some processors. `memcpy` has neither problem. Many projects compile with `-fno-strict-aliasing` because of old code. New code should not need it.

### Floating point

- `0.1 + 0.2 == 0.3` is false. Compare with a tolerance.
- Adding a small number to a very large one may change nothing. Add small numbers first, or use `double` in place of `float`.
- `x != x` is true only if `x` is **NaN**, "not a number", the result of `0.0 / 0.0`. Any comparison with NaN is false, and that breaks sorting.
- Converting a value that does not fit into an `int` is undefined. Check the range before the cast.

### Time bombs in comparisons

`if (a < b < c)` is `(a < b) < c`: it compares 0 or 1 with `c`. `if (!x == 3)` is `(!x) == 3`. `if (flags & 1 == 0)` is `flags & (1 == 0)`. `-Wall` finds these three. Assignments in conditions, a semicolon after `if (...)`, and misleading indentation are found too, when you read the warnings.

### Warnings worth adding

| Option | Finds |
|---|---|
| `-Wconversion` | conversions that may lose information |
| `-Wsign-conversion` | silent changes of signedness |
| `-Wshadow` | a name that hides another one |
| `-Wstrict-prototypes` | functions declared with empty parentheses |
| `-Wformat=2` | patterns that are not literals, and wrong types |
| `-Wcast-align` | casts to a stricter alignment |

`-Wconversion` gives many messages in old code. Turn it on for new projects from the first day.

### Exercise

`void copy_part(char *to, size_t room, const char *from, int length)` copies `length` bytes. `length` comes from a network message. Write the checks so that neither a negative nor a too large value does harm, and return whether it worked.

### Solution

```c
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

static bool copy_part(char *to, size_t room, const char *from, int length) {
    if (length < 0) return false;
    size_t size = (size_t)length;
    if (size > room) return false;
    memcpy(to, from, size);
    return true;
}

int main(void) {
    char target[4];
    bool a = copy_part(target, sizeof target, "abcdef", 4);
    bool b = copy_part(target, sizeof target, "abcdef", 5);
    bool c = copy_part(target, sizeof target, "abcdef", -1);
    printf("%d %d %d %.4s\n", a, b, c, target);
    return 0;
}
```

Output:
```text
1 0 0 abcd
```

The sign is tested first, then the value is converted once, and all later code uses `size_t`. A complete version must also know how many bytes `from` really has. A message that claims to be longer than it is leads to reading foreign memory.

### Key points

- Check signed values for being negative before you turn them into sizes.
- Compare before you subtract unsigned numbers.
- Read bytes as another type with `memcpy`, never with a pointer cast.
- Small types become `int` in every calculation, also with `~`.
- Turn on `-Wconversion` and `-Wshadow` in new projects.

### Questions

Question: What is the strict aliasing rule?
Answer: An object may be accessed only through its own type, a few closely related types, or a character type. The compiler uses this to assume that pointers of different types do not overlap. Reading a float through a uint32_t pointer breaks the rule. Copy the bytes with memcpy.

Question: A length field of type int is checked with `if (length > MAX) return;` and then passed to memcpy. What is the bug?
Answer: A negative length passes the check. memcpy takes a size_t, so the value becomes huge and the copy runs far past the buffers. Test for a negative value first, or read the field as an unsigned type and check the upper limit.

Question: Why is `for (unsigned i = n - 1; i >= 0; i--)` wrong, and what about n equal to 0?
Answer: i can never be negative, so the condition is always true and i wraps around after 0. With n equal to 0 the loop already starts at the largest value. Use for (unsigned i = n; i-- > 0;), which handles both cases.

Question: Why can comparing two doubles with == go wrong?
Answer: Many decimal fractions have no exact binary form, so calculations carry small rounding errors. Two values that should be equal differ in the last bits. Compare the absolute difference with a tolerance that fits the size of the numbers.

## Debugging and testing C programs
C gives few messages when something goes wrong. A segmentation fault says only that the program touched forbidden memory. With the right tools you find the place in minutes.

### First steps after a crash

Build with `-g -O0`, so that the debugger knows names and lines, and start `gdb ./app`.

| Command | Short | Effect |
|---|---|---|
| `run args` | `r` | start the program |
| `backtrace` | `bt` | show the chain of calls |
| `frame 2` | `f 2` | go to one of these calls |
| `print expr` | `p` | show a value, such as `p *node` or `p v[0]@5` for five items |
| `break file.c:40` | `b` | stop at a line or function |
| `break push if n > 100` | | stop only under a condition |
| `next`, `step` | `n`, `s` | next line, or into the call |
| `finish` | | run until the function returns |
| `watch count` | | stop when the value changes |
| `continue` | `c` | go on |

After a crash, type `bt` first. Then go up to the first function that is yours and print its variables. A pointer with the value `0x0` is null. A strange small number such as `0x18` often means that a member of a null struct pointer was used.

`watch` finds the line that changes a variable by surprise. When a program crashes at the user's place, a **core dump** can store its memory. After `ulimit -c unlimited` the system may write one, and `gdb ./app core` opens it.

`printf` debugging is fine for small questions. Write to `stderr` and print the name, the value and the function: `fprintf(stderr, "%s: n=%d\n", __func__, n);`.

### Which tool for which problem

| Symptom | Tool |
|---|---|
| crash with a clear place | `gdb`, `bt` |
| crash in a different place each time | AddressSanitizer or Valgrind |
| wrong numbers, different with `-O2` | UndefinedBehaviorSanitizer |
| memory grows | leak report of AddressSanitizer, Valgrind |
| hangs | `gdb -p PID`, then `bt` of all threads |
| wrong now and then with threads | ThreadSanitizer |
| too slow | `perf record`, `perf report` |
| what does it ask the system for? | `strace ./app` |

A static analyzer reads the code without running it. `gcc -fanalyzer` follows the paths of a function and reports leaks and null pointers, and `clang-tidy` finds suspicious patterns.

### Unit tests without a framework

A few lines are enough. Each check prints where it failed, and the program returns a value other than 0, so that `make test` stops.

```c
#include <stdio.h>
#include <string.h>

static int checks = 0;
static int failures = 0;

#define CHECK(condition)                                               \
    do {                                                               \
        checks++;                                                      \
        if (!(condition)) {                                            \
            failures++;                                                \
            printf("%s:%d: %s\n", __func__, __LINE__, #condition);     \
        }                                                              \
    } while (0)

static void trim_end(char *text) {
    size_t n = strlen(text);
    while (n > 0 && (text[n - 1] == ' ' || text[n - 1] == '\n')) n--;
    text[n] = '\0';
}

static void test_removes_spaces(void) {
    char text[] = "tea  \n";
    trim_end(text);
    CHECK(strcmp(text, "tea") == 0);
}

static void test_only_spaces(void) {
    char text[] = "   ";
    trim_end(text);
    CHECK(text[0] == '\0');
}

static void test_empty_and_inner(void) {
    char empty[] = "";
    char inner[] = "a b";
    trim_end(empty);
    trim_end(inner);
    CHECK(empty[0] == '\0');
    CHECK(strcmp(inner, "a b") == 0);
}

int main(void) {
    test_removes_spaces();
    test_only_spaces();
    test_empty_and_inner();
    printf("%d checks, %d failures\n", checks, failures);
    return failures == 0 ? 0 : 1;
}
```

Output:
```text
4 checks, 0 failures
```

The test text is an array and not a literal, because `trim_end` changes it. The cases with only spaces and with an empty text are the ones where the loop could run before the start.

### Making code testable

- Separate calculation from input and output. Let functions take a `FILE *` or a buffer.
- Pass in what varies: the time, the random seed, the allocator. A function pointer for the allocator lets a test simulate "out of memory" at the third call.
- For `static` functions, a test file can include the source file itself: `#include "parser.c"`. This is not pretty, but common in C.

### Fuzzing

A **fuzzer** feeds a function with millions of changed inputs and keeps those that reach new code. It is very good at finding crashes in parsers.

```c
int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size) {
    parse_message(data, size);
    return 0;
}
```

```bash
clang -g -fsanitize=fuzzer,address,undefined fuzz.c parser.c -o fuzz
./fuzz corpus/
```

When it finds a crash, it stores the input in a file. Make a test from that file, then fix the bug. Every function that reads foreign data should be fuzzed.

### Exercise

A teammate sends this: "It crashes in `free`, but the pointer is fine." Explain what probably happened and which two commands you would run.

### Solution

`free` found damaged notes of the allocator. Some earlier code wrote outside a block or freed something twice. The place of the crash is only where the damage was noticed. Build with `gcc -g -fsanitize=address,undefined` and run the same input again. The report shows the first wrong access and the place where the block was allocated. If a new build is not possible, `valgrind ./app` shows the same on the existing program, only slower.

### Key points

- `bt` first, then look at the variables of your own function.
- Use a sanitizer when crashes move around, and `watch` when a value changes by surprise.
- Tests return a status other than 0 on failure and cover empty and extreme input.
- Separate calculation from input and output, so that it can be tested.
- Fuzz every parser of foreign data.

### Questions

Question: What does a segmentation fault mean?
Answer: The program accessed memory that it may not use, such as address 0, freed and returned memory, or a constant area for writing. The operating system stops it with a signal. The access is often a late result of an earlier mistake, so check with a sanitizer where the pointer came from.

Question: What is the difference between Valgrind and AddressSanitizer?
Answer: Valgrind runs an unchanged program in a simulated processor and needs no special build, but is 10 to 50 times slower. AddressSanitizer is built into the program by the compiler, is about twice as slow as normal, and also finds errors on the stack and in global arrays. Valgrind can report the use of uninitialized values, which AddressSanitizer does not.

Question: How do you debug a program that hangs?
Answer: Attach the debugger to the running process with gdb -p and print the backtrace of all threads. A thread that waits for a lock suggests a deadlock, and one that is in the same function each time suggests an endless loop. strace shows whether it waits in a system call.

Question: How can you test what your code does when malloc fails?
Answer: Call the allocator through a function pointer or a wrapper, and let the test install one that fails at a chosen call. Run the operation once for each possible failing call and check that it reports the error, leaks nothing and leaves the data valid.

## Security holes in C and how to close them
A large part of the serious security problems in system software are memory errors in C and C++ code. An attacker does not need a password if a wrong length lets them write into your program's memory. You need not be a security expert, but you must know the classic holes, because closing them is part of writing C.

### How an overflow becomes an attack

A local array lies on the stack, near the return address of the function. If a program copies 200 bytes into an array of 64, it overwrites what follows. By choosing these bytes, an attacker can decide where the program continues when the function returns. On the heap, an overflow changes neighboring objects, for example a function pointer.

Reading too far is dangerous as well. If a server sends back "the first n bytes of your message" and trusts the n from the message, it hands out whatever lies behind the buffer: keys, passwords, data of others.

### The classic holes

| Hole | Example | Repair |
|---|---|---|
| buffer overflow | `strcpy(buf, input)` | `snprintf`, check lengths |
| reading too far | trusting a length field | compare with the bytes received |
| integer overflow in a size | `malloc(n * size)` | `calloc` or a check |
| format string | `printf(input)` | `printf("%s", input)` |
| use after free, double free | unclear ownership | one owner, sanitizers |
| command injection | `system(text)` with user input | `execv` with an argument array |
| path tricks | `"../../etc/passwd"` | refuse `..` and absolute paths |
| check, then use | `access()` followed by `open()` | open first, then check the open file |

### A parser that trusts nothing

This function reads a message of the form: one byte type, one byte length, then the data.

```c
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

typedef struct {
    uint8_t type;
    size_t length;
    char text[32];
} Message;

static bool parse_message(const uint8_t *data, size_t size, Message *out) {
    if (size < 2) return false;
    size_t length = data[1];
    if (length > size - 2) return false;
    if (length >= sizeof out->text) return false;
    out->type = data[0];
    out->length = length;
    memcpy(out->text, data + 2, length);
    out->text[length] = '\0';
    return true;
}

int main(void) {
    Message m;
    const uint8_t good[] = {1, 3, 'a', 'b', 'c'};
    const uint8_t lies[] = {1, 200, 'a', 'b', 'c'};
    const uint8_t cut[] = {1};
    printf("%d ", parse_message(good, sizeof good, &m));
    printf("%s\n", m.text);
    printf("%d %d\n", parse_message(lies, sizeof lies, &m),
           parse_message(cut, sizeof cut, &m));
    return 0;
}
```

Output:
```text
1 abc
0 0
```

There are three questions, each before the access it protects. Are the two header bytes there? Does the message really have as many bytes as it claims? Do they fit into our buffer, with room for the terminator? `size - 2` cannot wrap around, because `size < 2` was refused first.

### Secrets

- Overwrite passwords and keys after use. A plain `memset` before `free` may be removed by the optimizer, since nobody reads the memory again. Use `explicit_bzero` where it exists, or `memset_explicit` from C23.
- Compare secrets in constant time. `memcmp` stops at the first difference, and the time tells an attacker how much was right.
- `rand()` is not random enough for keys or tokens. Use the system, for example `getrandom` on Linux.
- Do not write your own encryption. Use a well-known library.

### Protection by the system

Compilers and operating systems make attacks harder. Switch these on for releases.

| Protection | Effect | Option |
|---|---|---|
| stack protector | a secret value before the return address is checked when the function returns | `-fstack-protector-strong` |
| fortify | checks copies with known sizes | `-D_FORTIFY_SOURCE=2` with `-O2` |
| address randomization | the program is placed at random addresses | `-fPIE -pie` |
| data is not executable | bytes in a buffer cannot run as code | normally on |

They reduce the damage. They do not repair the bug. Run a service with as few rights as possible, so that a successful attack gains little.

### Habits that prevent most of it

1. Pass a length with every buffer.
2. Treat all data from outside as hostile: network, files, arguments, environment.
3. Refuse what does not fit, and do not cut it silently when that changes the meaning.
4. Keep the parsing in one place and fuzz it.
5. Run the tests with sanitizers, and use a static analyzer.
6. Have code that handles foreign data reviewed by a second person.

New projects often write exactly this kind of code in a memory-safe language, and keep C where it is needed.

### Exercise

Find four problems: `void log_user(char *name, int len) { char buf[32]; memcpy(buf, name, len); printf(buf); }`. Write a safe version that takes a `size_t` length.

### Solution

```c
#include <stdio.h>
#include <string.h>

static int log_user(const char *name, size_t length) {
    char buffer[32];
    if (length >= sizeof buffer) return -1;
    memcpy(buffer, name, length);
    buffer[length] = '\0';
    printf("user: %s\n", buffer);
    return 0;
}

int main(void) {
    int first = log_user("Mina%x", 6);
    int second = log_user("x", 5000);
    printf("%d %d\n", first, second);
    return 0;
}
```

Output:
```text
user: Mina%x
0 -1
```

The problems were: no upper limit, a negative `len` becomes huge, the terminator was missing, and the user's text was used as a pattern. A simpler version is `printf("user: %.*s\n", (int)length, name);` after checking the length, without any copy.

### Key points

- Compare every length from outside with the bytes you really have and with the room you have.
- Never use foreign text as a format or as part of a shell command.
- `calloc` or an explicit check prevents overflow in sizes.
- Compiler protections limit the damage but do not replace correct code.
- Wipe secrets with a function that the optimizer cannot remove.

### Questions

Question: What is a buffer overflow, and how can it be used for an attack?
Answer: The program writes past the end of a buffer because a length was not checked. The extra bytes overwrite neighboring data, such as the return address on the stack or a function pointer. An attacker who controls them can redirect the program to code of their choice.

Question: How does a stack protector work, and what does it not prevent?
Answer: The compiler puts a random value between the local arrays and the return address and checks it before the function returns. If it was changed, the program stops. It does not prevent overflows on the heap, reading too far, or overwriting other local data before the check.

Question: Why is memset before free not enough to erase a password?
Answer: The memory is not read again before it is freed, so the optimizer may remove the memset as useless work. Use a function that is guaranteed to stay, such as explicit_bzero or memset_explicit in C23.

Question: What do you check when you review a function that parses network data?
Answer: That every read is preceded by a check of the remaining bytes, that length fields are compared with the real size and the target size, that calculations with sizes cannot wrap, that texts get a terminator, and that errors leave nothing allocated. I also ask for a fuzz test.
