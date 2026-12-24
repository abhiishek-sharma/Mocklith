---
title: Interview preparation for C
level: advanced
---

## How C is asked and what the versions added
C interviews are different from interviews for other languages. The language is small, so the questions go deep. The interviewer wants to know whether you have a correct picture of memory, whether you see bugs, and whether you can write twenty lines without a library.

### Typical parts

- **Short questions** about pointers, arrays, `static`, `const`, `volatile`, undefined behavior, `malloc` and linking.
- **What does this print?** A few lines with a trap.
- **Write a function**: copy a string, reverse a list, count bits, a ring buffer.
- **Find the bug** in a function with 20 lines.
- **System questions**: what happens at `fork`, what is a page, how do two threads share data. In embedded jobs: registers, interrupts, timing and memory limits.

Kernel and system jobs ask about virtual memory, locks and system calls. Embedded jobs ask about `volatile`, bit operations, interrupts and protocols. Database and network jobs ask about files, sockets, threads and performance.

### Answering well

Give the rule, the reason and an example of what goes wrong. For "What is a dangling pointer?" say: "A pointer to memory that is no longer valid, for example after `free` or after the return of a function with a local variable. The address looks normal, so a null check does not help. I avoid it with clear ownership and find it with AddressSanitizer."

Separate three things in your words: what the standard guarantees, what common compilers do, and what your machine did. "An `int` has 4 bytes" is only the second. "At least 16 bits, 32 on common systems" shows that you know the difference.

### When you write code on a board

1. Ask: may the pointer be `NULL`? May the input be empty? Who owns the memory? How large can it be?
2. Write the signature first, with `const` and `size_t`.
3. Write the simple case, then the edges.
4. Say aloud how much memory you allocate, including the terminator.
5. Walk through the code with a tiny example.
6. Mention what you left out, such as checks for overflow.

### The versions

| Standard | What people ask about |
|---|---|
| C89 / C90 | the first standard, declarations at the start of a block |
| C99 | `//` comments, `stdint.h`, `stdbool.h`, designated initializers, `inline`, `restrict`, flexible array members, variable length arrays |
| C11 | atomics, threads, `_Generic`, `_Static_assert`, anonymous structs and unions |
| C17 | corrections only |
| C23 | `nullptr`, `bool` as a keyword, `constexpr` objects, attributes, binary constants, `typeof`, checked arithmetic |

Many embedded projects stay on C99 or C11, because their compiler or their rules demand it.

### Facts to have ready

| Question | Answer |
|---|---|
| `sizeof(char)` | 1, always |
| `sizeof "abc"` | 4, with the terminator |
| `sizeof` of an array parameter | the size of a pointer |
| type of `sizeof` | `size_t`, unsigned |
| type of `'a'` | `int` in C, `char` in C++ |
| result of `strlen("ab\0cd")` | 2 |
| `NULL` passed to `free` | allowed, does nothing |
| local variable without a value | unknown content |
| global without a value | zero |
| `i++` on a shared variable | three steps, not atomic |

### Exercise

Answer aloud in under a minute: "What happens from the moment you type `gcc main.c -o app` until `./app` prints its first line?" Then compare.

### Solution

"The preprocessor pastes in the headers and expands macros. The compiler translates the result to assembly and the assembler makes an object file. The linker joins it with the start code and the C library. When I run the program, the shell creates a process with `fork` and loads the file with `exec`. The system maps the code and data into memory and sets up the stack with the arguments. If shared libraries are used, the loader maps them and connects the symbols. Then the start code runs, sets up the library, and calls `main`. `printf` puts the text into a buffer, which is written with the `write` system call at the line break if the output is a terminal." Each sentence is an invitation for a deeper question, so be ready for the parts that you mention.

### Key points

- Give the rule, the reason and the failure for each topic.
- Say what the standard promises and what only common systems do.
- Ask about `NULL`, empty input, ownership and size before you write.
- Know which version added the features that you use.

### Questions

Question: Why is C still used today?
Answer: It gives direct control over memory and hardware, has a small run-time system, and exists for nearly every processor. Its binary interface is the common ground between languages. Kernels, drivers, databases and embedded systems build on it. The price is that memory safety is the programmer's task.

Question: What are the main differences between C and C++ for daily work?
Answer: C has no classes, templates, overloading, exceptions or destructors, so cleanup and generic code are done by hand. C++ adds these and a large library. Some code means different things in the two, for example a character constant has type int in C, and void * converts without a cast only in C.

Question: What do you do to keep a C project reliable?
Answer: All warnings on and treated as errors, sanitizer builds for the tests, static analysis, and a clear ownership rule in every header. Input parsing sits in one place with length checks and a fuzz test. Reviews look at error paths, because they are tested least.

Question: What is new in C23 that you would use?
Answer: nullptr in place of NULL, bool as a normal keyword, attributes such as nodiscard for functions whose result must be checked, the checked arithmetic functions in stdckdint.h, and binary constants for masks. Before using them I would check that all compilers of the project support them.

## Functions you should be able to write
Some functions are asked again and again, because they show how you think about pointers, sizes and edge cases. Write each of these by hand until it is easy.

The function is only half of the task. The other half is the talk around it. Before you write, state the contract: what the parameters mean, what is returned, who owns the memory, what happens with empty input. After you have written it, test it aloud with three inputs: a normal one, an empty one and one at a limit. An interviewer forgives a missing semicolon. They do not forgive a loop that reads one place too far and was never checked.

### memmove: copying with overlap

```c
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static void *my_memmove(void *to, const void *from, size_t n) {
    unsigned char *d = to;
    const unsigned char *s = from;
    if ((uintptr_t)d < (uintptr_t)s) {
        for (size_t i = 0; i < n; i++) d[i] = s[i];
    } else {
        for (size_t i = n; i > 0; i--) d[i - 1] = s[i - 1];
    }
    return to;
}

int main(void) {
    char a[] = "abcdef";
    my_memmove(a + 2, a, 4);
    char b[] = "abcdef";
    my_memmove(b, b + 2, 4);
    printf("%s %s\n", a, b);
    return 0;
}
```

Output:
```text
ababcd cdefef
```

If the target lies behind the source, a copy from the front would overwrite bytes that it still has to read. So the direction depends on the positions. Comparing two unrelated pointers with `<` is undefined, so the code compares them as numbers of the type `uintptr_t`. This is the usual practical answer. The loop that counts down is written for an unsigned type.

### Text functions

```c
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

static const char *find_text(const char *text, const char *wanted) {
    for (;; text++) {
        size_t i = 0;
        while (wanted[i] != '\0' && text[i] == wanted[i]) i++;
        if (wanted[i] == '\0') return text;
        if (text[i] == '\0') return NULL;
    }
}

static bool to_int(const char *text, int *result) {
    bool negative = *text == '-';
    if (*text == '-' || *text == '+') text++;
    if (*text == '\0') return false;
    int value = 0;
    for (; *text != '\0'; text++) {
        if (*text < '0' || *text > '9') return false;
        int digit = *text - '0';
        if (value < (INT_MIN + digit) / 10) return false;
        value = value * 10 - digit;
    }
    if (!negative && value == INT_MIN) return false;
    *result = negative ? value : -value;
    return true;
}

static void reverse_part(char *left, char *right) {
    while (left < right) {
        char old = *left;
        *left++ = *right;
        *right-- = old;
    }
}

static void reverse_words(char *text) {
    size_t length = strlen(text);
    if (length == 0) return;
    reverse_part(text, text + length - 1);
    char *word = text;
    while (*word != '\0') {
        size_t n = strcspn(word, " ");
        if (n > 0) reverse_part(word, word + n - 1);
        word += n;
        if (*word == ' ') word++;
    }
}

int main(void) {
    printf("%s\n", find_text("a banana", "nan"));
    int a = 0, b = 0;
    bool ok = to_int("-2147483648", &a);
    bool bad = to_int("2147483648", &b);
    printf("%d %d %d\n", ok, a == INT_MIN, bad);
    char line[] = "to be or not";
    reverse_words(line);
    printf("%s\n", line);
    return 0;
}
```

Output:
```text
nana
1 1 0
not or be to
```

- `find_text` takes O(n * m) time in the worst case. Say so, and name a faster method, such as the Knuth-Morris-Pratt algorithm, if you are asked.
- `to_int` collects the number as a **negative** value. The negative range has one more number, so `INT_MIN` needs no special case. The test for overflow comes before the multiplication.
- `reverse_words` first turns the whole line around and then each word. This changes the order of the words without extra memory.

### Your own malloc, in words and in small

"How would you write `malloc`?" is a popular question in system interviews. Start with the simple form: a large array and an offset that only grows. Nothing can be freed. Then add a **header** in front of each block with its size and a flag "free". `malloc` walks through the blocks and takes the first free one that is large enough (**first fit**), splitting it if much is left. `free` sets the flag and joins the block with free neighbors, so that memory does not break into small pieces. Then talk about improvements: separate lists for each size class, so that no long search is needed, and one arena per thread, to avoid waiting for a lock. Do not forget alignment: every result must fit any type.

### Counting set bits, swapping, testing

These short ones are asked as warm-up. Count bits with `x &= x - 1` in a loop. Test for a power of two with `x && !(x & (x - 1))`. Swapping two variables with xor is a trick without use: it is not faster, and it sets the value to zero if both are the same variable. Use a third variable.

### Exercise

Write `char *text_join(const char *const *parts, size_t count, const char *separator)`. It returns a new string that the caller frees. For `{"a", "b", "c"}` and `", "` the result is `a, b, c`. Also handle a count of 0.

### Solution

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* The caller frees the result. NULL means out of memory. */
static char *text_join(const char *const *parts, size_t count,
                       const char *separator) {
    size_t gap = strlen(separator);
    size_t size = 1;
    for (size_t i = 0; i < count; i++) {
        size += strlen(parts[i]) + (i > 0 ? gap : 0);
    }
    char *result = malloc(size);
    if (result == NULL) return NULL;
    char *out = result;
    for (size_t i = 0; i < count; i++) {
        if (i > 0) {
            memcpy(out, separator, gap);
            out += gap;
        }
        size_t n = strlen(parts[i]);
        memcpy(out, parts[i], n);
        out += n;
    }
    *out = '\0';
    return result;
}

int main(void) {
    const char *parts[] = {"a", "b", "c"};
    char *all = text_join(parts, 3, ", ");
    char *none = text_join(parts, 0, ", ");
    if (all == NULL || none == NULL) return 1;
    printf("[%s] [%s]\n", all, none);
    free(all);
    free(none);
    return 0;
}
```

Output:
```text
[a, b, c] []
```

The first pass computes the exact size, the second one copies. Both use the same rule for the separator. Building the text with `strcat` in a loop would search for the end again in each step and take quadratic time.

### Key points

- In `memmove` the direction of the copy depends on which area comes first.
- Check for overflow before the calculation, and use the negative range for parsing.
- Compute the needed size first, then allocate once and copy.
- An allocator needs headers, free lists, joining of neighbors and alignment.
- Tell the interviewer the complexity and the cases that you left out.

### Questions

Question: Why does memmove sometimes copy from the end?
Answer: If the target begins inside the source area, copying from the front would overwrite source bytes before they are read. Copying from the end reads them first. If the target lies before the source, the front direction is the safe one.

Question: How would you design a simple malloc and free?
Answer: Manage a large region as a sequence of blocks with a header that stores the size and whether the block is free. malloc looks for a free block that is large enough, splits it if needed and returns an aligned address after the header. free marks the block and merges it with free neighbors. Lists per size class make it fast.

Question: Why is building a long string with repeated strcat slow?
Answer: Each strcat walks from the start to the terminator before it appends. With n pieces the walks add up to quadratic time. Keep a pointer to the current end, or compute the total length first and copy with memcpy.

## Bug hunting and longer scenarios
In this last lesson you practice what you will do most as a C programmer: read code, find what is wrong, and explain a plan.

### What does it print?

```c
#include <stdio.h>
#include <string.h>

#define DOUBLE(x) x + x

static void change(int a[], int *p) {
    a[0] = 7;
    p = &a[1];
    *p = 8;
}

int main(void) {
    int v[3] = {1, 2, 3};
    int other = 5;
    change(v, &other);
    printf("%d %d %d\n", v[0], v[1], other);

    printf("%d\n", 3 * DOUBLE(4));

    char s[] = "hello\0world";
    printf("%zu %zu\n", strlen(s), sizeof s);

    int x = 10;
    int y = sizeof(x++);
    printf("%d %d\n", x, y == sizeof(int));

    unsigned char c = 255;
    c++;
    printf("%d %d\n", c, 5 / 2 * 2.0 == 4.0);

    int grid[2][3] = {{1, 2, 3}, {4, 5, 6}};
    printf("%d %d\n", *(*(grid + 1) + 2), grid[0][0] + **grid);
    return 0;
}
```

Output:
```text
7 8 5
16
5 12
10 1
0 1
6 2
```

- `p` in `change` is a copy. After `p = &a[1]` it leads into the array, so `other` stays 5.
- `3 * 4 + 4` is 16, since the macro has no parentheses.
- `strlen` stops at the first zero. The array has 11 characters plus the terminator.
- The operand of `sizeof` is not evaluated, so `x` stays 10. The exception is a variable length array.
- `5 / 2` is done in whole numbers first and gives 2.
- `*(*(grid + 1) + 2)` is `grid[1][2]`.

### Find the bugs

```c
char *read_name(FILE *f) {
    char name[50];
    fscanf(f, "%s", name);
    return name;
}

int *load(int n) {
    int *data = malloc(n);
    for (int i = 0; i <= n; i++) data[i] = 0;
    return data;
}
```

`read_name`: returns the address of a local array, has no width for `%s`, and does not check the result of `fscanf`. `load`: allocates `n` bytes and not `n` ints, does not check `malloc`, accepts a negative `n`, and writes one item too far. In an interview, name the bug, its effect and the repair. Start with the most dangerous one.

More patterns to recognize:

| Code | Problem |
|---|---|
| `if (p != NULL & p->count > 0)` | `&` evaluates both sides, `&&` is needed |
| `while (c = getchar() != EOF)` | stores the result of the comparison, parentheses are missing |
| `char buf[10]; buf[sizeof buf] = 0;` | writes one place too far |
| `free(list); list = list->next;` | reads after `free` |
| `strncpy(a, b, sizeof a);` | may leave no terminator |
| `memset(p, 0, sizeof p);` | clears only the size of a pointer |
| `return strcmp(a, b) == 0 ? "same" : NULL;` | fine, the literal lives for the whole program |

### Scenario: a device restarts once a week

A sensor device runs for days and then restarts. What do you do? First, find out who restarts it. If the chip keeps the reason in a register, store it: watchdog, supply voltage or a fault. If it was the watchdog, some loop took too long. Look for waits without a time limit, such as waiting for an answer from another chip. If it was a fault, save the address of the instruction in a small memory area that survives the restart, and find the line with the map file.

Then the usual suspects for "after days": a counter of milliseconds that overflows after 49.7 days in 32 bits, a heap that breaks into pieces, a slow leak, or a stack that is too small for a rare chain of interrupts. Fill the stack with a known pattern at the start and look later how much is left. To save time, set the counter close to its limit in a test and do not wait for weeks. Compare times as `now - start >= limit` with unsigned numbers, which stays right across the overflow.

### Scenario: make a log parser ten times faster

The program reads a 5 gigabyte file with `fgetc` and stores each line in its own `malloc` block. Measure first with a profiler. Then: read blocks of 64 kilobytes or map the file into memory. Find line ends with `memchr`, which is highly optimized. Keep pointer and length into the block and not a copy of each line. Allocate from an arena what must be kept. If the processor is still the limit, split the file at line borders among several threads, each with its own counters, and add these at the end. After each step, measure and compare the results with those of the old version.

### Exercise

This function should count words. Find all problems and write a correct version: `int words(char *s) { int n = 0; while (*s++) if (*s == ' ') n++; return n + 1; }`.

### Solution

```c
#include <ctype.h>
#include <stdio.h>

static size_t count_words(const char *s) {
    size_t count = 0;
    int inside = 0;
    for (; *s != '\0'; s++) {
        if (isspace((unsigned char)*s)) {
            inside = 0;
        } else if (!inside) {
            inside = 1;
            count++;
        }
    }
    return count;
}

int main(void) {
    printf("%zu %zu %zu %zu\n", count_words("two words"), count_words(""),
           count_words("  a   b  "), count_words("one"));
    return 0;
}
```

Output:
```text
2 0 2 1
```

The old version moves on before it looks, so it skips the first character. It counts spaces and not words, so several spaces, spaces at the ends and the empty text give wrong numbers. It ignores tabs and line breaks. The parameter should be `const`. The new version counts the changes from "outside a word" to "inside a word". This small state machine is the right idea for many text tasks.

### Key points

- Parameters are copies, `sizeof` does not evaluate, and macros replace text.
- When you review code, name the bug, the effect and the repair, the most dangerous first.
- Compare timer values with an unsigned subtraction, so that an overflow does no harm.
- For speed: measure, read large blocks, avoid copies and allocations, then use threads.

### Questions

Question: What does sizeof(x++) do to x?
Answer: Nothing. The operand of sizeof is only used for its type and is not evaluated, except when it is a variable length array. So x keeps its value. Never put work into a sizeof expression.

Question: A program uses a 32-bit millisecond counter and fails after about 49 days. Why, and how do you write the comparison correctly?
Answer: 2 to the power of 32 milliseconds are about 49.7 days, after which the counter starts at zero again. A test such as now >= start + limit then fails. With unsigned values, now - start >= limit works across the wrap, as long as the interval itself is shorter than the full range.

Question: You inherit a large C program without tests that crashes now and then. What are your first steps?
Answer: Make it build with all warnings and with the address and undefined behavior sanitizers, and run it on real input. Collect core dumps from the crashes. Then add tests around the part that fails and around its interface, and fix the first memory error reported, since later ones are often consequences. Large changes come only after that.

Question: Your function gets a pointer and a length from another team's code. What do you check?
Answer: Whether NULL is allowed and what length 0 means, and that the length is not larger than what the function can handle, before any calculation with it. The function cannot check that the pointer really has that many bytes, so the comment must state it. In debug builds, an assert documents the rule.

Question: How would you add an unknown number of plugins to a C program?
Answer: Define a struct with function pointers and a version number as the interface. Each plugin offers one function that returns a pointer to such a struct. Load the shared library with dlopen, look up the function with dlsym, check the version, and then call through the struct. Keep the struct opaque where possible, so that it can grow later.
