---
title: Pointers
level: basic
---

## Pointers and addresses
Memory is a long row of bytes, and each byte has a number, its **address**. Every variable starts at some address. A **pointer** is a variable that holds an address. With pointers a function can change a variable of its caller, pass large data without copying it, and build structures such as lists and trees. Pointers are the central idea of C.

```c
#include <stdio.h>

int main(void) {
    int stock = 5;
    int *p = &stock;

    printf("%d %d\n", *p, p == &stock);
    *p = 8;
    printf("%d\n", stock);

    int other = 100;
    p = &other;
    *p += 1;
    printf("%d %d\n", stock, other);
    return 0;
}
```

Output:
```text
5 1
8
8 101
```

- `int *p` declares `p` as a pointer to an `int`.
- `&stock` is the address of `stock`.
- `*p` is the thing at the address in `p`. This is called **dereferencing**. You can read it and assign to it.
- `p = &other` changes the pointer itself. It now leads to another variable.

Keep the two actions apart: `p = ...` changes where the pointer leads, and `*p = ...` changes the thing it leads to.

The star belongs to the name and not to the type. `int *a, b;` declares one pointer and one plain `int`. Declare one variable per line to avoid this trap.

### Letting a function change your variable

C copies arguments. If you pass an address, the function gets a copy of the address, but the copy leads to the same variable.

```c
#include <stdbool.h>
#include <stdio.h>

static void swap(int *a, int *b) {
    int old = *a;
    *a = *b;
    *b = old;
}

static bool divide(int total, int parts, int *each, int *rest) {
    if (parts == 0) return false;
    *each = total / parts;
    *rest = total % parts;
    return true;
}

int main(void) {
    int x = 1, y = 2;
    swap(&x, &y);
    printf("%d %d\n", x, y);

    int each = 0, rest = 0;
    if (divide(17, 5, &each, &rest)) printf("%d rest %d\n", each, rest);
    printf("%d\n", divide(1, 0, &each, &rest));
    return 0;
}
```

Output:
```text
2 1
3 rest 2
0
```

`divide` shows how C functions give back more than one result: the return value says whether it worked, and the results go through pointers. That is also why `scanf` needs `&`.

### The null pointer

`NULL` is a pointer that leads nowhere. It is the usual way to say "no object" or "not found". C23 adds the keyword `nullptr` for it. In a condition a null pointer counts as false, so `if (p)` and `if (p != NULL)` mean the same.

Dereferencing a null pointer is undefined behavior. On systems with an operating system the program usually stops with a segmentation fault. On small devices without memory protection it may silently damage something. So decide for each pointer parameter whether `NULL` is allowed, write it in the comment, and check it if it is.

### Pointers that lead to nothing useful

| Kind | How it arises |
|---|---|
| uninitialized | `int *p;` without a value, then `*p = 1;` |
| null | a failed search or allocation that nobody checked |
| dangling | the target no longer exists |

The third kind is the hardest to find, because the address looks normal. The most common form in the beginning is this one:

```c
int *make_number(void) {
    int number = 42;
    return &number;   /* wrong: number ends here */
}
```

`number` lives on the stack until the function returns. After that, the memory is used for other calls. The program may even print 42 once and fail later. Compilers warn about this simple form. Return the value itself, let the caller pass in the variable, or allocate memory with `malloc`.

Set a pointer to `NULL` if it has no target yet. A null pointer fails loudly and at once, while an uninitialized one fails anywhere.

### Printing and sizes

`printf("%p\n", (void *)p);` prints an address. It differs from run to run, because modern systems place programs at random addresses for security. All data pointers have the same size on common systems, 8 bytes on 64-bit machines, no matter how large the target is. The type of the pointer tells the compiler how many bytes to read at the target and how to interpret them.

### Exercise

Write `void min_max(const int *values, size_t count, int *min, int *max)`. Test it with `{4, -2, 9}`. The caller promises that `count` is at least 1. Allow `NULL` for a result that the caller does not need.

### Solution

```c
#include <stdio.h>

static void min_max(const int *values, size_t count, int *min, int *max) {
    int low = values[0];
    int high = values[0];
    for (size_t i = 1; i < count; i++) {
        if (values[i] < low) low = values[i];
        if (values[i] > high) high = values[i];
    }
    if (min != NULL) *min = low;
    if (max != NULL) *max = high;
}

int main(void) {
    int v[] = {4, -2, 9};
    int low = 0, high = 0;
    min_max(v, 3, &low, &high);
    min_max(v, 2, NULL, &high);
    printf("%d %d\n", low, high);
    return 0;
}
```

Output:
```text
-2 4
```

The second call looks only at the first two items and changes only `high`. The function works with local variables and writes the results once at the end. That is easier to read and to optimize than `*min` and `*max` in the loop.

### Key points

- `&x` is the address of x, and `*p` is the thing at the address in p.
- To change a caller's variable, a function needs its address.
- Never dereference a null, uninitialized or dangling pointer.
- Never return the address of a local variable.
- `int *a, b;` declares only one pointer.

### Questions

Question: What is the difference between `p = q` and `*p = *q` for two pointers to int?
Answer: `p = q` copies the address, so both pointers lead to the same int afterwards. `*p = *q` copies the int that q leads to into the int that p leads to. The pointers themselves stay unchanged and may still lead to different variables.

Question: What is a dangling pointer? Name two ways to create one.
Answer: It is a pointer whose target no longer exists. Returning the address of a local variable creates one, and so does using a pointer after free was called on its memory. A null check does not detect it, because the address looks valid.

Question: Why do all data pointers have the same size, although their targets differ?
Answer: A pointer holds only an address, and the size of an address depends on the machine, usually 8 bytes on 64-bit systems. The type is used by the compiler to know how many bytes to read and how far to move in pointer arithmetic.

Question: How does a C function return two results?
Answer: Usually it returns a status and writes the results through pointer parameters. Another way is to return a struct with both values. Global variables would also work but make the function hard to reuse and unsafe with threads.

## Pointer arithmetic and arrays
Arrays and pointers are close relatives in C. In almost every expression, the name of an array turns into a pointer to its first item. This is called **decay**. If you understand this one rule, most of the confusion disappears.

### Moving a pointer

If `p` points at an item of an array, `p + 1` points at the next item. The compiler multiplies by the size of the item for you. So for an `int` of 4 bytes the address grows by 4.

```c
#include <stdio.h>

int main(void) {
    int v[] = {10, 20, 30, 40, 50};
    int *p = v;

    printf("%d %d %d\n", *p, *(p + 2), p[2]);
    p += 3;
    printf("%d %d\n", *p, p[-1]);

    int *end = v + 5;
    printf("%td %td\n", end - v, end - p);

    int sum = 0;
    for (const int *q = v; q != end; q++) sum += *q;
    printf("%d\n", sum);
    return 0;
}
```

Output:
```text
10 30 30
40 30
5 2
150
```

`a[i]` is only another way to write `*(a + i)`. That is the definition in the standard. It holds for arrays and for pointers.

The difference of two pointers into the same array is the number of **items** between them, not the number of bytes. Comparing with `<` also makes sense only inside one array.

You may point one place past the last item, as `end` does. It is a legal address for comparing, but you must not read it. Any address further out, or before the start, is undefined behavior even if you never read it.

### The common walk

Many C functions move a pointer through a string or array. `*p++` is a short form that you will meet everywhere. It means: use the item at `p`, then move `p` on. The `++` belongs to the pointer and not to the item. `(*p)++` would increase the item.

```c
#include <stdio.h>

static void copy_text(char *to, const char *from) {
    while ((*to++ = *from++) != '\0') {
    }
}

static size_t count_char(const char *text, char wanted) {
    size_t count = 0;
    for (; *text != '\0'; text++) {
        if (*text == wanted) count++;
    }
    return count;
}

int main(void) {
    char target[20];
    copy_text(target, "banana");
    printf("%s %zu\n", target, count_char(target, 'a'));
    return 0;
}
```

Output:
```text
banana 3
```

`copy_text` is a classic interview example. The assignment copies a character and has that character as its value. The loop ends after the terminator has been copied. Like `strcpy`, it trusts that the target is large enough. In your own programs write the longer and clearer form.

### An array is not a pointer

The two behave alike in many expressions, but they are different things. An array **is** the row of items. A pointer is one variable that leads somewhere.

| Expression | `int a[10]` | `int *p = a` |
|---|---|---|
| `sizeof` | 40 bytes, the whole array | 8 bytes, the pointer |
| `x = ...` | not allowed | leads elsewhere |
| `&x` | pointer to an array of 10 | pointer to a pointer |
| memory | 10 numbers | one address |

There are three places where an array does not decay: as the operand of `sizeof`, as the operand of `&`, and a string literal that fills a `char` array.

A function parameter is the opposite case. `void f(int a[10])` is read by the compiler as `void f(int *a)`. The 10 is ignored. So `sizeof a` inside gives the size of a pointer.

### Ranges with two pointers

Many functions take a start and an end, and not a start and a count. The end points past the last item. The empty range is simply `start == end`, and splitting a range needs no arithmetic with lengths.

```c
#include <stdio.h>

static const int *find_sorted(const int *first, const int *last, int wanted) {
    while (first < last) {
        const int *middle = first + (last - first) / 2;
        if (*middle < wanted) {
            first = middle + 1;
        } else if (*middle > wanted) {
            last = middle;
        } else {
            return middle;
        }
    }
    return NULL;
}

int main(void) {
    int v[] = {3, 8, 15, 22, 40};
    const int *hit = find_sorted(v, v + 5, 22);
    if (hit != NULL) printf("at %td\n", hit - v);
    printf("%d\n", find_sorted(v, v + 5, 9) == NULL);
    return 0;
}
```

Output:
```text
at 3
1
```

This is a **binary search**: each round halves the range, so a million sorted items need about 20 rounds. Two pointers cannot be added, so the middle is computed as start plus half of the difference.

### Exercise

Write `int is_palindrome(const char *text)` with two pointers that move toward each other. `"level"` and `""` give 1, and `"ab"` gives 0.

### Solution

```c
#include <stdio.h>
#include <string.h>

static int is_palindrome(const char *text) {
    size_t length = strlen(text);
    if (length == 0) return 1;
    const char *left = text;
    const char *right = text + length - 1;
    while (left < right) {
        if (*left != *right) return 0;
        left++;
        right--;
    }
    return 1;
}

int main(void) {
    printf("%d %d %d\n", is_palindrome("level"), is_palindrome(""),
           is_palindrome("ab"));
    return 0;
}
```

Output:
```text
1 1 0
```

The empty text needs its own line. Without it, `right` would point before the start of the string, which is not allowed. The pointers meet in the middle, and a single middle letter needs no partner.

### Key points

- An array name turns into a pointer to the first item in most expressions.
- `a[i]` means `*(a + i)`, and arithmetic counts items, not bytes.
- One past the end may be formed and compared, but not read.
- `sizeof` shows that an array and a pointer are different things.
- `*p++` reads the item and then moves the pointer.

### Questions

Question: What is the difference between an array and a pointer?
Answer: An array is a block of items with a fixed size known to sizeof. A pointer is a variable with an address that can be changed. The array's name converts to a pointer to its first item in most expressions, which is why both can be used with brackets. As a function parameter, an array is always a pointer.

Question: What does `*p++` do?
Answer: The postfix ++ applies to p. The expression gives the item that p pointed to before the change, and p then points to the next item. To increase the item itself, write `(*p)++`.

Question: If p is an int pointer with address 1000 and int has 4 bytes, what is p + 3?
Answer: Address 1012. Pointer arithmetic moves by whole items, so 3 is multiplied by the size of int. A pointer to char would move to 1003.

Question: May a pointer point outside of an array?
Answer: Only to the place directly after the last item, and that address must not be read or written. Computing any other address outside is undefined behavior, even if it is never used. That is why a loop should not run a pointer to before the start.

## Const, void pointers and pointers to pointers
Real C interfaces are full of declarations such as `const char *const *argv` or `void (*done)(void *)`. They can be read step by step, and each part tells you something about the promise that the function makes.

### const and pointers

There are two things that can be constant: the target and the pointer.

| Declaration | Change `*p`? | Change `p`? |
|---|---|---|
| `int *p` | yes | yes |
| `const int *p` | no | yes |
| `int *const p` | yes | no |
| `const int *const p` | no | no |

Read from the name outward: `const int *p` is "p is a pointer to an int that is constant". Everything left of the star describes the target, and everything right of it describes the pointer.

`const char *text` as a parameter is a promise: "I will not change your text". Write it on every pointer parameter that is only read. The compiler checks you, and callers can pass literals and constant data. A `char *` converts to `const char *` by itself, but not back.

### Pointers to pointers

A pointer is a variable, so it has an address too. `int **pp` holds the address of an `int *`. You need it in two cases: when a function must change a pointer of its caller, and for arrays of pointers.

```c
#include <stdio.h>
#include <string.h>

static void skip_spaces(const char **cursor) {
    while (**cursor == ' ') (*cursor)++;
}

static const char *longest(const char *const *words, size_t count) {
    const char *best = "";
    for (size_t i = 0; i < count; i++) {
        if (strlen(words[i]) > strlen(best)) best = words[i];
    }
    return best;
}

int main(void) {
    const char *position = "   start here";
    skip_spaces(&position);
    printf("[%s]\n", position);

    const char *words[] = {"tea", "coffee", "milk"};
    printf("%s\n", longest(words, 3));
    return 0;
}
```

Output:
```text
[start here]
coffee
```

In `skip_spaces`, `cursor` is the address of the caller's pointer. `*cursor` is that pointer, and `**cursor` is the character it leads to. The parentheses in `(*cursor)++` matter, as in the last lesson. This pattern is used in nearly every parser written in C.

`words` is an array of pointers. In the call it decays to a pointer to its first item, and this item is a pointer to `const char`. So the parameter has two stars. `int main(int argc, char *argv[])` works the same way.

> `int grid[2][3]` is not an `int **`. It is one block of six numbers and decays to a pointer to a row, `int (*)[3]`. Passing it as `int **` is an error.

### void pointers

`void *` is a pointer without information about its target. Any data pointer converts to it and back without a cast. You cannot dereference it or do arithmetic with it, because the size of the target is unknown. It is C's tool for functions that work with any type.

```c
#include <stdio.h>
#include <string.h>

static void swap_any(void *a, void *b, size_t size) {
    unsigned char *x = a;
    unsigned char *y = b;
    for (size_t i = 0; i < size; i++) {
        unsigned char old = x[i];
        x[i] = y[i];
        y[i] = old;
    }
}

int main(void) {
    double first = 1.5, second = 2.5;
    swap_any(&first, &second, sizeof first);

    char left[4] = "abc", right[4] = "xyz";
    swap_any(left, right, sizeof left);
    printf("%.1f %.1f %s %s\n", first, second, left, right);
    return 0;
}
```

Output:
```text
2.5 1.5 xyz abc
```

The function handles bytes through `unsigned char *`, which may look at any object. The price of `void *` is that the compiler can no longer check anything. If you pass a wrong size or convert back to a wrong type, nobody warns you. `malloc`, `memcpy` and `qsort` all use it.

### Reading any declaration

Start at the name. Go right as long as you can, then left. `[]` means "array of", `()` means "function returning", and `*` means "pointer to". Parentheses group.

| Declaration | Read as |
|---|---|
| `int *a[5]` | a is an array of 5 pointers to int |
| `int (*a)[5]` | a is a pointer to an array of 5 int |
| `int *f(void)` | f is a function that returns a pointer to int |
| `int (*f)(void)` | f is a pointer to a function that returns int |
| `char **p` | p is a pointer to a pointer to char |

If a declaration takes you more than a few seconds, give a part of it a name with `typedef`. The next lesson shows this for functions.

### restrict

`restrict` on a pointer is a promise by the programmer: during this function, the data behind it are reached only through this pointer. The compiler can then keep values in registers. `memcpy` has it in its declaration, which is why its areas must not overlap. If the promise is broken, the behavior is undefined. Use it only in measured hot spots.

### Exercise

Write `int next_number(const char **cursor, int *value)`. It reads the next whole number from a text like `"10 -4  7"`, moves the cursor behind it, and returns 1, or 0 when no number is left. Add all numbers of the text.

### Solution

```c
#include <stdio.h>
#include <stdlib.h>

static int next_number(const char **cursor, int *value) {
    char *end = NULL;
    long number = strtol(*cursor, &end, 10);
    if (end == *cursor) return 0;
    *value = (int)number;
    *cursor = end;
    return 1;
}

int main(void) {
    const char *position = "10 -4  7";
    int value = 0, sum = 0;
    while (next_number(&position, &value)) sum += value;
    printf("%d\n", sum);
    return 0;
}
```

Output:
```text
13
```

The function changes two things of the caller: the number and the position. Both need an address, and because the position is itself a pointer, its parameter has two stars. `strtol` skips the spaces. For untrusted input, add the range check from the lesson on parsing.

### Key points

- `const int *p` protects the target, and `int *const p` protects the pointer.
- Put `const` on every pointer parameter that is only read.
- A function that must change a caller's pointer takes a pointer to a pointer.
- `void *` accepts any data pointer but gives up type checks.
- Read declarations from the name outward, first right and then left.

### Questions

Question: What is the difference between `const char *p` and `char *const p`?
Answer: In the first, the characters cannot be changed through p, but p may point elsewhere. In the second, p always points to the same place, and the characters there may be changed. What stands left of the star describes the target.

Question: When do you need a pointer to a pointer?
Answer: When a function must change a pointer that belongs to its caller, for example to advance a parsing position or to return newly allocated memory through a parameter. Also for arrays of pointers such as argv, because the array decays to a pointer to its first pointer.

Question: Why can you not dereference a void pointer?
Answer: It has no information about the type of the target, so the compiler does not know how many bytes to read or how to interpret them. You must first convert it to a pointer of the real type. For looking at raw bytes, convert it to unsigned char *.

Question: What does restrict promise?
Answer: That for the lifetime of the pointer, the data it points to are accessed only through it, if they are changed. The compiler may then reorder and cache accesses. If two restrict pointers overlap in practice, the behavior is undefined.

## Function pointers and callbacks
Code is in memory too, so a function has an address. A **function pointer** holds it, and you can call the function through it. This lets you pass behavior to another function, for example "sort these items, and here is how to compare two of them". The function you pass is called a **callback**.

```c
#include <stdio.h>

static int add(int a, int b) { return a + b; }
static int larger(int a, int b) { return a > b ? a : b; }

static int combine(const int *values, size_t count, int start,
                   int (*step)(int, int)) {
    int result = start;
    for (size_t i = 0; i < count; i++) result = step(result, values[i]);
    return result;
}

int main(void) {
    int v[] = {4, 9, 2};
    printf("%d %d\n", combine(v, 3, 0, add), combine(v, 3, v[0], larger));

    int (*chosen)(int, int) = add;
    printf("%d\n", chosen(20, 3));
    return 0;
}
```

Output:
```text
15 9
23
```

`int (*step)(int, int)` is "a pointer to a function that takes two `int` and returns an `int`". The parentheses around `*step` are needed. Without them it would be a function that returns a pointer. The name of a function turns into its address by itself, so `&add` and `add` are the same here. Calling works as `step(a, b)`, without a star.

`typedef` makes such types readable:

```c
typedef int (*BinaryStep)(int, int);
int combine(const int *values, size_t count, int start, BinaryStep step);
```

### Sorting with qsort

The library function `qsort` from `<stdlib.h>` sorts any array. It needs the address, the number of items, the size of one item, and a function that compares two items.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char name[12];
    int age;
} Person;

static int by_age(const void *left, const void *right) {
    const Person *a = left;
    const Person *b = right;
    return (a->age > b->age) - (a->age < b->age);
}

static int by_text(const void *left, const void *right) {
    const char *const *a = left;
    const char *const *b = right;
    return strcmp(*a, *b);
}

int main(void) {
    Person people[] = {{"Mina", 41}, {"Omar", 25}, {"Lena", 33}};
    qsort(people, 3, sizeof people[0], by_age);
    printf("%s %s %s\n", people[0].name, people[1].name, people[2].name);

    const char *words[] = {"pear", "apple", "fig"};
    qsort(words, 3, sizeof words[0], by_text);
    printf("%s %s %s\n", words[0], words[1], words[2]);
    return 0;
}
```

Output:
```text
Omar Lena Mina
apple fig pear
```

`Person` is a struct, a group of values with names. The next chapter covers them. `a->age` is the member `age` of the thing that `a` points at.

The compare function gets the **addresses of two items** as `const void *`. First convert them to the real type. In the second case the items are themselves pointers to characters, so the parameters are pointers to pointers. This is the most common mistake with `qsort`.

The result must be below zero, zero or above zero. `(x > y) - (x < y)` gives -1, 0 or 1. The popular `x - y` is wrong for large numbers, because the subtraction can overflow. `qsort` need not keep the order of equal items. If that matters, compare a second field, such as the original position.

`bsearch` finds an item in a sorted array and uses the same kind of compare function.

### Giving a callback some data

A function pointer carries no data. If the callback needs some, for example a limit or a file, the usual solution is one extra `void *` parameter that is passed through untouched.

```c
#include <stdio.h>

typedef void (*Visitor)(int value, void *context);

static void visit_all(const int *values, size_t count, Visitor visit,
                      void *context) {
    for (size_t i = 0; i < count; i++) visit(values[i], context);
}

struct Limit { int limit; int over; };

static void count_over(int value, void *context) {
    struct Limit *state = context;
    if (value > state->limit) state->over++;
}

int main(void) {
    int v[] = {5, 12, 30, 7};
    struct Limit state = {.limit = 10, .over = 0};
    visit_all(v, 4, count_over, &state);
    printf("%d\n", state.over);
    return 0;
}
```

Output:
```text
2
```

`visit_all` knows nothing about limits. The context makes a global variable unnecessary, so the code can be used twice at the same time. If you design an interface with a callback, always include this parameter.

### Tables of functions

An array of function pointers replaces a long `switch`. Each command has a name and a handler, and adding a command means adding one line to the table. Interpreters, device drivers and state machines are built like this. A struct with several function pointers acts like an interface in other languages: the operating system describes each kind of file system in this way.

Check a function pointer for `NULL` before the call if it may be missing. And never call through a pointer of a different function type. That is undefined behavior.

### Exercise

Build a small calculator table. A struct holds a character and a function pointer. `calculate(char op, int a, int b, int *result)` looks up the operator in the table and returns 0 if it is unknown. Support `+`, `-` and `*`.

### Solution

```c
#include <stdio.h>

static int add(int a, int b) { return a + b; }
static int subtract(int a, int b) { return a - b; }
static int multiply(int a, int b) { return a * b; }

static const struct {
    char symbol;
    int (*apply)(int, int);
} table[] = {{'+', add}, {'-', subtract}, {'*', multiply}};

static int calculate(char op, int a, int b, int *result) {
    for (size_t i = 0; i < sizeof table / sizeof table[0]; i++) {
        if (table[i].symbol == op) {
            *result = table[i].apply(a, b);
            return 1;
        }
    }
    return 0;
}

int main(void) {
    int r = 0;
    calculate('*', 6, 7, &r);
    int known = calculate('/', 1, 2, &r);
    printf("%d %d\n", r, known);
    return 0;
}
```

Output:
```text
42 0
```

The table is constant data, separate from the logic. A division would need a check for zero, so its handler would need a way to report failure.

### Key points

- `int (*f)(int)` is a pointer to a function, and the parentheses are required.
- `qsort` passes the addresses of two items, so convert them to pointers to the item type.
- Compare numbers with `(x > y) - (x < y)`, never with a subtraction.
- Give callbacks a `void *` context parameter.
- A table of function pointers replaces a long `switch`.

### Questions

Question: What are function pointers used for?
Answer: To pass behavior as data: callbacks for sorting or events, tables that map commands to handlers, and structs of function pointers that act as an interface for drivers or plugins. The caller decides at run time which function is used.

Question: Why is `return a - b;` a bad compare function for qsort?
Answer: The subtraction of two ints can overflow, for example with a large positive and a large negative value. That is undefined behavior and in practice gives the wrong sign, so the order is wrong. Use (a > b) - (a < b).

Question: You sort an array of `char *` with qsort and pass strcmp directly. Why does it fail?
Answer: qsort passes pointers to the items. The items are of type char *, so the compare function gets char ** values. strcmp would treat the bytes of the pointers as text. Write a small function that dereferences once and then calls strcmp.

Question: Why do C callbacks often have an extra void * parameter?
Answer: A function pointer carries no state. The void * lets the caller pass any data to its own callback, without global variables. The library hands it through without looking at it. This keeps the code reusable and safe to use from several threads.
