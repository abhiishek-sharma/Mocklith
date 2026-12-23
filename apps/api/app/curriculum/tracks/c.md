---
title: C
group: languages
summary: Learn pointers, memory and the build steps, then the rules that decide whether a C program is correct.
aliases: C language, C programming, ANSI C, Embedded C
---

# Basic

## From source file to program
Building a C program has clear steps. The preprocessor handles lines that start with `#`, such as pasting in a header. The compiler turns each `.c` file into an object file, one file at a time. The linker joins the object files and libraries into a program. This explains two kinds of error. A compiler error means one file is wrong by itself. "Undefined reference" comes from the linker: the function was declared, but no file provides its body. Headers hold declarations so other files know how to call a function. Turn on warnings from the first day, because C allows many mistakes silently.

```bash
gcc -std=c17 -Wall -Wextra -g -c main.c -o main.o
gcc -std=c17 -Wall -Wextra -g -c math_utils.c -o math_utils.o
gcc main.o math_utils.o -o app
./app
```

Question: Your file compiles, but the build ends with "undefined reference to add". Which step failed, and what is missing?
Answer: The linker failed. The compiler saw a declaration of add, so the file was accepted, but none of the object files or libraries given to the linker contains the function's body.

## Pointers hold addresses
A pointer is a variable that holds the address of another value. `&x` gives the address of `x`, and `*p` reads or writes the value at the address in `p`. C passes arguments by value, so a function gets copies. To let a function change your variable, pass its address. That is why `scanf` needs `&`. A pointer that leads nowhere valid is the main source of crashes: it may never have been set, it may be `NULL`, or the thing it pointed at may be gone. Never return the address of a local variable, because that variable ends when the function returns.

```c
#include <stdio.h>

void swap(int *a, int *b) {
    int old = *a;
    *a = *b;
    *b = old;
}

int main(void) {
    int x = 3, y = 8;
    swap(&x, &y);
    printf("%d %d\n", x, y);

    int *p = &x;
    *p = 20;
    printf("%d\n", x);
    return 0;
}
```

Output:
```text
8 3
20
```

Question: Why must swap receive the addresses of two variables instead of the variables themselves?
Answer: C copies arguments, so a function that receives the values would swap only its own copies. With the addresses, it can reach the caller's variables and change them.

## Arrays turn into pointers
An array is a row of items next to each other in memory. In most expressions its name turns into a pointer to its first item, and `a[i]` means the same as `*(a + i)`. When you pass an array to a function, only that pointer arrives. The function cannot know the length, so pass the length as well. `sizeof` shows the difference: on the array itself it gives the size of all items, but on the parameter it gives the size of a pointer. C does not check indexes. Reading or writing past the end may crash, or may quietly damage other data.

```c
#include <stdio.h>

int sum(const int *values, size_t count) {
    int total = 0;
    for (size_t i = 0; i < count; i++) {
        total += values[i];
    }
    return total;
}

int main(void) {
    int scores[] = {4, 6, 10};
    size_t count = sizeof scores / sizeof scores[0];
    printf("%zu %d\n", count, sum(scores, count));
    printf("%d\n", *(scores + 1) == scores[1]);
    return 0;
}
```

Output:
```text
3 20
1
```

Question: Why does a function that takes an array also need a length parameter in C?
Answer: Only a pointer to the first item is passed, so the size information is lost. The function cannot find the length with sizeof, and without it a loop could run past the end.

## Strings end with a zero byte
C has no real string type. A string is an array of characters that ends with a zero byte, written `'\0'`. Functions such as `strlen` walk through memory until they find it. So the text "cat" needs four bytes, and forgetting the extra one is a classic bug. If the zero byte is missing, functions read past the end. If the target is too small, `strcpy` writes past it, which is a common security hole. `snprintf` takes the size of the target and always ends the text when that size is above zero. Its return value tells you the length it needed, so you can notice when text was cut.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char word[] = "cat";
    printf("%zu %zu\n", strlen(word), sizeof word);

    char small[6];
    int needed = snprintf(small, sizeof small, "%s-%d", "order", 42);
    printf("%s %d\n", small, needed);
    printf("%s\n", needed >= (int)sizeof small ? "cut" : "complete");
    return 0;
}
```

Output:
```text
3 4
order 8
cut
```

Question: Why does the string "cat" need an array of at least four characters, and what can happen with only three?
Answer: The fourth byte holds the zero that marks the end. Without it, functions such as strlen and printf keep reading beyond the array until they meet some zero byte, which is undefined behavior.

# Intermediate

## Owning memory from malloc
Local variables disappear when their function returns. Use `malloc` when data must live longer or its size is known only at run time. Three rules keep you safe: check the result for `NULL`, free each block exactly once, and never use it after that. It helps to decide who owns each block and to write this next to the function. With `realloc`, keep the old pointer until you know the call worked, because on failure it returns `NULL` and the old block still exists. Tools find mistakes that reading cannot. Build with `-fsanitize=address`, or run the program under Valgrind.

```c
#include <stdio.h>
#include <stdlib.h>

/* The caller owns the result and must free it. */
int *squares(size_t count) {
    int *result = malloc(count * sizeof *result);
    if (result == NULL) {
        return NULL;
    }
    for (size_t i = 0; i < count; i++) {
        result[i] = (int)(i * i);
    }
    return result;
}

int main(void) {
    int *values = squares(4);
    if (values == NULL) {
        return 1;
    }
    printf("%d %d\n", values[2], values[3]);
    free(values);
    return 0;
}
```

Output:
```text
4 9
```

Question: Why is p = realloc(p, bigger) a bug when realloc fails?
Answer: On failure realloc returns NULL and leaves the old block in place. The assignment overwrites the only pointer to it, so the data is lost and the memory leaks. Store the result in a second pointer and check it first.

## Struct layout and padding
Many types must sit at an address that is a multiple of their alignment. A four byte `int` usually needs a multiple of four. The compiler adds unused bytes, called padding, between fields and at the end to make this work. It keeps the fields in the order you wrote, so order changes the size. Placing larger fields first often makes a struct smaller, which matters when you have millions of them. Padding bytes hold unknown values. So do not compare structs with `memcmp`, and do not write a raw struct to a file or a network. Another machine may use a different layout. The sizes below are for common desktop and server systems.

```c
#include <stdio.h>
#include <stddef.h>

struct Loose {
    char kind;
    int id;
    char flag;
};

struct Tight {
    int id;
    char kind;
    char flag;
};

int main(void) {
    printf("%zu %zu\n", sizeof(struct Loose), sizeof(struct Tight));
    printf("%zu\n", offsetof(struct Loose, id));
    return 0;
}
```

Output:
```text
12 8
4
```

Question: Two structs with the same fields in a different order have different sizes. Why?
Answer: Each field must start at an address that fits its alignment, so the compiler adds padding, and the amount depends on the order. Putting the larger fields first usually leaves fewer gaps.

## Headers, static and extern
Each `.c` file, together with the headers it includes, is compiled alone. A header should hold what others need: types, macros and function declarations. If you put a normal variable or function body in a header, every file that includes it gets its own definition and the linker reports duplicates. A global variable is declared with `extern` in the header and defined in exactly one `.c` file. `static` on a function or global makes it private to its file, so names cannot clash. Inside a function, `static` means something else: the variable keeps its value between calls. An include guard stops one file from reading the same header twice.

```c
/* counter.h */
#ifndef COUNTER_H
#define COUNTER_H
extern int max_count;   /* declared here */
int next_id(void);
#endif

/* counter.c */
#include "counter.h"
int max_count = 100;    /* defined once */
static int last = 0;    /* private to this file */
int next_id(void) {
    return ++last;
}
```

Question: What does static do to a function at file level, and why is that useful?
Answer: It makes the function visible only inside that .c file. Helper functions stay private, other files can use the same name without a clash, and you can change the helper without breaking other files.

## Function pointers as callbacks
A function also has an address, and a function pointer holds it. This lets you pass behavior into general code. `qsort` can sort any kind of array because you give it a function that compares two items. It passes `const void *`, a pointer with no type, so you convert it back to the real type inside. The compiler cannot check that you chose the right one. Function pointers also make tables of handlers, such as one function for each command. In a compare function, do not return `a - b` for integers. The subtraction can overflow and give the wrong order.

```c
#include <stdio.h>
#include <stdlib.h>

static int by_value(const void *left, const void *right) {
    int a = *(const int *)left;
    int b = *(const int *)right;
    return (a > b) - (a < b);
}

int main(void) {
    int values[] = {30, -5, 12};
    qsort(values, 3, sizeof values[0], by_value);
    printf("%d %d %d\n", values[0], values[1], values[2]);
    return 0;
}
```

Output:
```text
-5 12 30
```

Question: How can qsort sort an array of any type when it knows nothing about that type?
Answer: You tell it the number of items, the size of each and a function that compares two of them. It moves items as blocks of bytes and calls your function through a pointer to decide the order.

# Advanced

## Undefined behavior and the optimizer
Some actions have no defined result in C: signed integer overflow, reading outside an array, using freed memory, or following a null pointer. The standard then promises nothing about the whole run. The compiler assumes such things never happen and optimizes with that in mind. So a check written after the mistake may be removed. For example, `if (x + 1 < x)` can be deleted for a signed `x`, because overflow "cannot happen". This is why code can work in a debug build and fail in a release build. Test before the operation, as below, and run your tests with `-fsanitize=address,undefined`.

```c
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>

static bool add_checked(int a, int b, int *result) {
    if ((b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b)) {
        return false;
    }
    *result = a + b;
    return true;
}

int main(void) {
    int sum = 0;
    printf("%d\n", add_checked(INT_MAX, 1, &sum));
    printf("%d\n", add_checked(40, 2, &sum));
    printf("%d\n", sum);
    return 0;
}
```

Output:
```text
0
1
42
```

Question: A program works in a debug build and breaks when optimized. How can undefined behavior explain this?
Answer: The compiler may assume undefined behavior never happens, so it can remove checks or reorder code based on that. Without optimization the same mistake may seem harmless. Use the sanitizers to find the real error.

## Integer conversions that surprise you
When an operation mixes types, C converts the values first. Types smaller than `int` become `int`. When `int` meets `unsigned int`, the signed value is converted to unsigned, so `-1` becomes a very large number. This breaks comparisons and creates loops that never end, such as counting down with `size_t i` while `i >= 0`. Unsigned arithmetic wraps around by definition, while signed overflow is undefined. The risk is highest in size calculations: `count * size` can wrap to a small number, and then the buffer is too small. Current versions of `calloc` check that multiplication for you. Compile with `-Wextra` or `-Wsign-compare` to see mixed comparisons.

```c
#include <stdint.h>
#include <stdio.h>

int main(void) {
    int balance = -1;
    unsigned int limit = 10;
    printf("%d\n", balance < limit);
    printf("%d\n", balance < (int)limit);

    uint8_t small = 250;
    printf("%d\n", small + 10);
    small = (uint8_t)(small + 10);
    printf("%d\n", small);
    return 0;
}
```

Output:
```text
0
1
260
4
```

Question: Why is -1 not less than 10u in C, and how do you avoid this bug?
Answer: The signed value is converted to unsigned before the comparison, so -1 becomes a very large number. Compare values of the same type, for example by converting the unsigned one after checking its range, and turn on sign comparison warnings.

## Strict aliasing and reading raw bytes
The compiler assumes that pointers to different types do not lead to the same memory, apart from a few exceptions such as character types. This rule, called strict aliasing, lets it keep values in registers. If you convert a `float *` to a `uint32_t *` and read through it, you break the rule, and the optimizer may use an old value. The cast may also give an address with the wrong alignment. To look at the bytes of a value, copy them with `memcpy`. For small fixed sizes, compilers usually turn this into one simple instruction, so it costs little or nothing. The same method is right for reading numbers from a network or file buffer.

```c
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

static uint32_t float_bits(float value) {
    uint32_t bits;
    _Static_assert(sizeof bits == sizeof value, "sizes must match");
    memcpy(&bits, &value, sizeof bits);
    return bits;
}

int main(void) {
    printf("%08" PRIx32 "\n", float_bits(1.0f));
    return 0;
}
```

Output:
```text
3f800000
```

Question: Why should you use memcpy instead of a pointer cast to read a float as an integer?
Answer: The cast breaks strict aliasing, so the optimizer may assume the two pointers do not refer to the same memory and give a wrong result. It can also be misaligned. memcpy is always allowed and normally compiles to a simple move.

## Threads, atomics and volatile
When two threads use the same normal variable and at least one writes, without any ordering between them, you have a data race. That is undefined behavior, not just a wrong number. Protect shared data with a mutex, or use an atomic type for a simple counter or flag. `volatile` is not a tool for threads. It only makes the compiler perform every read and write, which is meant for hardware registers and similar cases. It gives no atomic updates and no ordering between threads. Atomics suit single values. When several values must change together, use a mutex. Take locks in the same order everywhere to avoid deadlock, and test with `-fsanitize=thread`.

```c
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

static atomic_int hits;

static void *work(void *unused) {
    (void)unused;
    for (int i = 0; i < 10000; i++) {
        atomic_fetch_add(&hits, 1);
    }
    return NULL;
}

int main(void) {
    pthread_t threads[4];
    for (int i = 0; i < 4; i++) {
        if (pthread_create(&threads[i], NULL, work, NULL) != 0) return 1;
    }
    for (int i = 0; i < 4; i++) {
        pthread_join(threads[i], NULL);
    }
    printf("%d\n", atomic_load(&hits));
    return 0;
}
```

Output:
```text
40000
```

Question: A teammate makes a shared counter volatile to fix a race. Why does that not work?
Answer: volatile only stops the compiler from skipping reads and writes. Adding one is still a separate read and write, so threads can lose updates, and it is still a data race. Use an atomic type or a mutex.
