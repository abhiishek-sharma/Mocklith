---
title: Dynamic memory, files and errors
level: intermediate
---

## Allocating memory with malloc
Local variables end with their block, and their size must be known in advance. What if a function should return a list whose length depends on a file? For this there is the **heap**, a memory area from which you can take blocks of any size at any time. A block stays yours until you give it back.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* The caller owns the result and must free it. */
static char *join(const char *a, const char *b) {
    size_t size = strlen(a) + strlen(b) + 1;
    char *result = malloc(size);
    if (result == NULL) return NULL;
    snprintf(result, size, "%s%s", a, b);
    return result;
}

int main(void) {
    char *full = join("data/", "users.txt");
    if (full == NULL) {
        fprintf(stderr, "out of memory\n");
        return 1;
    }
    printf("%s\n", full);
    free(full);
    return 0;
}
```

Output:
```text
data/users.txt
```

`malloc(size)` returns the address of a block with at least that many bytes, or `NULL` if there is none. The content is unknown, so write before you read. `free(p)` gives the block back. After that, `p` still holds the old address, but it must not be used any more. `free(NULL)` is allowed and does nothing.

The comment above `join` is part of the interface. In C nothing in the type says who must call `free`, so you have to write it down.

### The four functions

| Function | Does |
|---|---|
| `malloc(n)` | n bytes, content unknown |
| `calloc(count, size)` | room for count items, all bytes zero, checks the multiplication |
| `realloc(p, n)` | changes the size, may move the block, keeps the content |
| `free(p)` | gives the block back |

The usual way to write an allocation is `int *v = malloc(count * sizeof *v);`. `sizeof *v` is the size of the thing that `v` points at. If the type of `v` changes later, the line is still right. In C the `void *` converts by itself, so a cast is not needed. A cast could even hide that `<stdlib.h>` is missing in old code.

### Overflow in the size

`count * sizeof *v` is an unsigned multiplication. If `count` comes from a file and is huge, the product wraps around to a small number. `malloc` succeeds, and the program then writes far beyond the block. Attackers use exactly this. `calloc(count, sizeof *v)` checks the multiplication and returns `NULL`. Or test it yourself: `if (count > SIZE_MAX / sizeof *v) return NULL;`.

### Growing a block

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t capacity = 2, count = 0;
    int *values = malloc(capacity * sizeof *values);
    if (values == NULL) return 1;

    for (int n = 1; n <= 5; n++) {
        if (count == capacity) {
            size_t wanted = capacity * 2;
            int *bigger = realloc(values, wanted * sizeof *values);
            if (bigger == NULL) {
                free(values);
                return 1;
            }
            values = bigger;
            capacity = wanted;
        }
        values[count++] = n * n;
    }
    printf("%zu items, last %d, room for %zu\n", count, values[count - 1],
           capacity);
    free(values);
    return 0;
}
```

Output:
```text
5 items, last 25, room for 8
```

`realloc` may return a new address. All other pointers into the old block are then invalid. If it fails, it returns `NULL` and the old block still exists. So never write `values = realloc(values, ...)`: on failure you would lose the only pointer to the old block. Store the result in a second variable first.

Doubling the size, and not adding a fixed amount, keeps the number of moves small. A later lesson makes a reusable type of this.

### What happens inside

The allocator is a normal library that manages a large area. It keeps lists of free blocks and stores a little information next to each block, such as its size. That is how `free` knows how much to give back. It is also why writing beyond a block often crashes much later, in a completely different `malloc` or `free`: you damaged its notes.

`malloc` is much slower than a local variable, tens of nanoseconds or more. Many small blocks also cost extra bytes each and scatter the data. Prefer one large block to many small ones.

> On Linux, `malloc` often succeeds even if the memory is not really available. The system assigns real memory at the first access. Check for `NULL` anyway. It happens with absurd sizes, with limits, and on small systems.

### Exercise

Write `int *copy_if_positive(const int *v, size_t count, size_t *found)`. It returns a new array with the positive numbers and stores their number in `*found`. Test it with `{3, -1, 8, 0}`. What should it do if there are none?

### Solution

```c
#include <stdio.h>
#include <stdlib.h>

/* Returns a new array that the caller frees, or NULL if out of memory. */
static int *copy_if_positive(const int *v, size_t count, size_t *found) {
    int *result = malloc((count > 0 ? count : 1) * sizeof *result);
    if (result == NULL) return NULL;
    *found = 0;
    for (size_t i = 0; i < count; i++) {
        if (v[i] > 0) result[(*found)++] = v[i];
    }
    return result;
}

int main(void) {
    int v[] = {3, -1, 8, 0};
    size_t found = 0;
    int *positive = copy_if_positive(v, 4, &found);
    if (positive == NULL) return 1;
    for (size_t i = 0; i < found; i++) printf("%d ", positive[i]);
    printf("(%zu)\n", found);
    free(positive);
    return 0;
}
```

Output:
```text
3 8 (2)
```

With no matches it returns a valid block and a count of 0, so `NULL` always means a failure. `malloc(0)` may return `NULL` or a special pointer, depending on the system. Asking for at least one item avoids this unclear case.

### Key points

- Check the result of every allocation, and free each block exactly once.
- Write `malloc(count * sizeof *p)`, and use `calloc` when the count comes from outside.
- Store the result of `realloc` in a second pointer until it has succeeded.
- Say in a comment who owns the returned memory.
- `malloc` leaves the content unknown, and `calloc` sets it to zero.

### Questions

Question: What is the difference between malloc and calloc?
Answer: malloc takes one size in bytes and leaves the content unknown. calloc takes a count and an item size, checks that the product does not overflow, and sets all bytes to zero. calloc can be a little slower because of the zeroing.

Question: Why is `p = realloc(p, n)` a bug?
Answer: If realloc fails, it returns NULL but the old block is still allocated. The assignment overwrites the only pointer to it, so the data are lost and the memory leaks. Assign to a temporary pointer, check it, and only then update p.

Question: How does free know how many bytes to release?
Answer: The allocator stores the size with the block, often in a few bytes directly before it, or can look it up from the address. That is why free must get exactly the pointer that malloc returned, and why writing outside a block can damage the allocator.

Question: When do you use the heap and not the stack?
Answer: When the data must outlive the function, when the size is known only at run time, or when it is too large for the stack. For small data with a clear block, local variables are faster and need no cleanup.

## Ownership and memory bugs
Allocating is easy. Knowing who frees, and when, is the hard part of C. This lesson describes the typical bugs, the tools that find them and the habits that prevent them.

### The typical bugs

| Bug | What happens |
|---|---|
| leak | the block is never freed, memory use grows |
| double free | the allocator's lists are damaged, often an attack point |
| use after free | the program reads or changes memory that now belongs to somebody else |
| overflow | writing past the block |
| freeing the wrong address | `free(p + 1)` or `free` on a local array |
| uninitialized read | using the content of a new block before writing |

All but the leak are undefined behavior. They rarely crash at the place of the mistake. The crash comes later and points in a wrong direction.

### Letting a tool find them

Do not hunt these bugs by reading. Build with AddressSanitizer and run the program:

```bash
gcc -std=c17 -g -fsanitize=address,undefined app.c -o app
./app
```

For an access after `free` it prints something like this:

```text
ERROR: AddressSanitizer: heap-use-after-free on address ...
READ of size 4 at ... thread T0
    #0 in print_total app.c:31
freed by thread T0 here:
    #1 in close_order app.c:18
previously allocated by thread T0 here:
    #1 in open_order app.c:9
```

You see three places: where the memory was used, where it was freed and where it came from. At the end of the program it also lists leaks on Linux. Valgrind (`valgrind --leak-check=full ./app`) finds similar errors without a special build. It runs the program 10 to 50 times slower.

### Ownership rules

**Ownership** is a simple idea: every block has exactly one owner at any time, and the owner must free it. C does not know this idea, so you must keep to it yourself.

- A function that allocates and returns gives the ownership to the caller. Names like `create`, `new` or `copy` say so.
- For each `thing_create` there is one `thing_destroy` that frees everything inside.
- A function that only looks takes a `const` pointer and never frees it.
- If a struct stores a pointer, decide whether it owns the target or borrows it. Write the answer next to the member.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char *name;      /* owned */
    double *grades;  /* owned */
    size_t count;
} Student;

static void student_destroy(Student *s) {
    if (s == NULL) return;
    free(s->name);
    free(s->grades);
    free(s);
}

static Student *student_create(const char *name, size_t count) {
    Student *s = calloc(1, sizeof *s);
    if (s == NULL) return NULL;
    size_t size = strlen(name) + 1;
    s->name = malloc(size);
    s->grades = calloc(count, sizeof *s->grades);
    if (s->name == NULL || s->grades == NULL) {
        student_destroy(s);
        return NULL;
    }
    memcpy(s->name, name, size);
    s->count = count;
    return s;
}

int main(void) {
    Student *s = student_create("Lena", 3);
    if (s == NULL) return 1;
    s->grades[2] = 1.7;
    printf("%s %zu %.1f\n", s->name, s->count, s->grades[2]);
    student_destroy(s);
    return 0;
}
```

Output:
```text
Lena 3 1.7
```

`calloc` sets both pointers to null first (all common systems represent a null pointer with zero bytes). So `student_destroy` works even for a half-built student, because `free(NULL)` is harmless. The members are freed before the struct, since after `free(s)` you may no longer read `s->name`.

The caller of `student_create` may free or change its own `name` later, because the function made a copy.

### One exit for cleanup

When a function takes several resources, each step can fail. Jumping to one cleanup section keeps the code flat.

```c
int convert(const char *from, const char *to) {
    int result = -1;
    char *buffer = NULL;
    FILE *out = NULL;
    FILE *in = fopen(from, "r");
    if (in == NULL) goto done;
    out = fopen(to, "w");
    if (out == NULL) goto done;
    buffer = malloc(4096);
    if (buffer == NULL) goto done;
    /* ... the real work ... */
    result = 0;
done:
    free(buffer);
    if (out != NULL && fclose(out) != 0) result = -1;
    if (in != NULL) fclose(in);
    return result;
}
```

All variables have a first value before the first `goto`, so the cleanup knows what exists. This is a normal and respected use of `goto`.

### Small habits

- Set a pointer to `NULL` after `free` if the variable lives on. A second `free` is then harmless, and a later use crashes at once.
- Allocate and free on the same level: if `main` opens something, `main` closes it.
- Do not store pointers into a block that may be moved by `realloc`. Store an index.
- Run all tests with the sanitizer, always, not only when something is wrong.

### Exercise

Find the bugs: `char *name = malloc(strlen(input)); strcpy(name, input); char *alias = name; free(name); printf("%s", alias);`. Then write a correct function `char *text_copy(const char *input)`.

### Solution

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static char *text_copy(const char *input) {
    size_t size = strlen(input) + 1;
    char *copy = malloc(size);
    if (copy != NULL) memcpy(copy, input, size);
    return copy;
}

int main(void) {
    char *name = text_copy("Omar");
    if (name == NULL) return 1;
    printf("%s\n", name);
    free(name);
    return 0;
}
```

Output:
```text
Omar
```

The block was one byte too small for the terminator, the result of `malloc` was not checked, and `alias` was used after the block was freed. Setting `name` to `NULL` would not have helped `alias`. POSIX systems and C23 have this function as `strdup`.

### Key points

- Every block has one owner, and the owner frees it exactly once.
- Pair each create function with a destroy function that accepts `NULL` and half-built objects.
- Free the members before the struct.
- Use one cleanup section with `goto` when several steps can fail.
- AddressSanitizer or Valgrind shows where a block was allocated, freed and misused.

### Questions

Question: What is the difference between a memory leak and a dangling pointer?
Answer: A leak is memory that is still allocated although nobody can or will free it. The program stays correct but uses more and more memory. A dangling pointer still exists while its memory was freed, and using it is undefined behavior.

Question: How do you find a memory leak in a C program?
Answer: Run it with AddressSanitizer or under Valgrind with a full leak check. Both list the blocks that were not freed and the call chain that allocated them. For a long-running service, compare the memory use over time and use a heap profiler.

Question: Why does setting a pointer to NULL after free help, and why is it not a complete solution?
Answer: A second free of NULL does nothing, and a later use crashes immediately and visibly. But it changes only that one variable. Other copies of the address still dangle. Clear ownership is the real solution.

Question: Why can a program crash inside malloc although the call is correct?
Answer: An earlier write outside a block or a double free has damaged the allocator's own data. The crash shows up at the next allocation. The sanitizer reports the first wrong access and so shows the real cause.

## Growable arrays and arenas
You have seen how to grow a block with `realloc`. Real programs need this in many places, so it belongs in a small type with functions of its own. After that, you will meet a second way to handle memory that removes most calls of `free`.

### A dynamic array type

```c
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int *items;
    size_t count;
    size_t capacity;
} IntList;

static bool list_reserve(IntList *list, size_t wanted) {
    if (wanted <= list->capacity) return true;
    if (wanted > SIZE_MAX / sizeof *list->items) return false;
    int *bigger = realloc(list->items, wanted * sizeof *bigger);
    if (bigger == NULL) return false;
    list->items = bigger;
    list->capacity = wanted;
    return true;
}

static bool list_push(IntList *list, int value) {
    if (list->count == list->capacity) {
        size_t wanted = list->capacity == 0 ? 8 : list->capacity * 2;
        if (!list_reserve(list, wanted)) return false;
    }
    list->items[list->count++] = value;
    return true;
}

static void list_free(IntList *list) {
    free(list->items);
    *list = (IntList){0};
}

int main(void) {
    IntList list = {0};
    for (int i = 0; i < 20; i++) {
        if (!list_push(&list, i * 3)) return 1;
    }
    printf("%zu %zu %d\n", list.count, list.capacity, list.items[19]);
    list_free(&list);
    printf("%zu %d\n", list.count, list.items == NULL);
    return 0;
}
```

Output:
```text
20 32 57
0 1
```

The struct with all zeros is a valid empty list, so there is no special create function. That works because `realloc(NULL, n)` behaves like `malloc(n)`. `list_free` sets the list back to this state, so it can be used again.

`count` is the number of items in use, and `capacity` is the room. Doubling means that n insertions cause about n copies in total. So one insertion costs a constant time on average. If you grew by 10 places each time, n insertions would cost about n * n / 20 copies.

> Pointers into `list.items` become invalid after every `list_push` that grows the block. Keep indexes.

### The same for every type

C has no templates. For lists of other types there are three common ways.

- Copy the code and change the type. Simple, but every bug exists many times.
- Store `void *` items. One implementation for all, but every item needs its own block, and the compiler checks nothing.
- Store the size of an item and copy bytes with `memcpy`. A chapter on data structures shows this one.

### Arenas

Many programs work in phases: read a request, compute, answer, forget everything. Freeing hundreds of small blocks one by one is slow and easy to get wrong. An **arena** takes one large block and hands out pieces of it from front to back. At the end of the phase, everything is given back at once.

```c
#include <stdalign.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    unsigned char *memory;
    size_t size;
    size_t used;
} Arena;

static void *arena_alloc(Arena *arena, size_t size) {
    size_t align = alignof(max_align_t);
    size_t start = (arena->used + align - 1) / align * align;
    if (start > arena->size || size > arena->size - start) return NULL;
    arena->used = start + size;
    return arena->memory + start;
}

static char *arena_text(Arena *arena, const char *text) {
    size_t size = strlen(text) + 1;
    char *copy = arena_alloc(arena, size);
    if (copy != NULL) memcpy(copy, text, size);
    return copy;
}

int main(void) {
    Arena arena = {.memory = malloc(1024), .size = 1024};
    if (arena.memory == NULL) return 1;

    char *name = arena_text(&arena, "Mina");
    int *numbers = arena_alloc(&arena, 3 * sizeof *numbers);
    if (name == NULL || numbers == NULL) return 1;
    numbers[2] = 9;
    printf("%s %d\n", name, numbers[2]);
    printf("%d\n", arena_alloc(&arena, 5000) == NULL);

    arena.used = 0;
    free(arena.memory);
    return 0;
}
```

Output:
```text
Mina 9
1
```

An allocation is only an addition and a comparison, so it is very fast. `alignof(max_align_t)` is the strictest alignment that normal types need, and rounding `start` up to a multiple of it makes each piece usable for any type. Setting `used` to 0 frees everything in one step and lets you use the memory again.

The test `size > arena->size - start` is written so that it cannot overflow. `start + size > arena->size` could wrap around for a huge `size`.

An arena cannot give back single pieces. It fits objects that end together: the nodes of a parsed file, all data of one request, one frame of a game. For objects with different lifetimes use `malloc`.

### A pool of equal pieces

When you need many objects of one size that come and go in any order, a **pool** helps. It is an array of slots, and the free slots form a linked list inside the array itself. Taking and returning a slot takes constant time. Devices without a heap work this way, because the memory use is known in advance.

### Exercise

Write `bool list_remove_at(IntList *list, size_t index)` that removes one item, keeps the order, and returns false for a bad index. How would you do it if the order does not matter?

### Solution

```c
bool list_remove_at(IntList *list, size_t index) {
    if (index >= list->count) return false;
    size_t after = list->count - index - 1;
    memmove(&list->items[index], &list->items[index + 1],
            after * sizeof *list->items);
    list->count--;
    return true;
}
```

`memmove` is needed because the source and the target overlap. If the order does not matter, copy the last item into the gap and reduce the count: `list->items[index] = list->items[--list->count];`. That takes constant time, while shifting takes time in proportion to the items behind the gap.

### Key points

- A dynamic array needs a pointer, a count and a capacity, and all zeros is an empty one.
- Grow by a factor, so that appending is constant on average.
- An arena hands out pieces of one block and frees all of them at once.
- Write size checks as subtractions that cannot wrap around.
- Use an arena for objects that end together, and a pool for many objects of one size.

### Questions

Question: Why does a dynamic array double its capacity?
Answer: With a constant factor, the moves become rarer as the array grows, and the total number of copied items stays proportional to the number of insertions. So appending is constant time on average. Growing by a fixed amount would make n insertions quadratic.

Question: What is an arena allocator, and when is it useful?
Answer: It reserves a large block and serves requests by moving an offset forward. Single pieces cannot be freed, but the whole arena is reset at once. It is fast and prevents leaks when many objects share one lifetime, such as the data of one request.

Question: Why must an arena align its results?
Answer: Types such as double or pointers need addresses that are multiples of their alignment. If a 5-byte text comes first, the next free offset is 5, which is not valid for an int. Rounding the offset up to the strictest alignment makes every result safe for any type.

## Reading and writing files
The standard library treats a file as a **stream** of bytes. `fopen` opens it and returns a `FILE *`, a handle that you pass to all other functions. `fclose` ends the work with it.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *path = "course_demo.txt";
    FILE *out = fopen(path, "w");
    if (out == NULL) {
        perror(path);
        return 1;
    }
    fprintf(out, "Mina 81\nOmar 64\n\nLena 90\n");
    if (fclose(out) != 0) {
        perror(path);
        return 1;
    }

    FILE *in = fopen(path, "r");
    if (in == NULL) return 1;
    char line[80];
    int sum = 0, number = 0;
    while (fgets(line, sizeof line, in) != NULL) {
        char name[20];
        int score = 0;
        number++;
        if (sscanf(line, "%19s %d", name, &score) == 2) {
            sum += score;
        } else {
            printf("line %d skipped\n", number);
        }
    }
    if (ferror(in)) perror(path);
    fclose(in);
    printf("sum %d\n", sum);
    remove(path);
    return 0;
}
```

Output:
```text
line 3 skipped
sum 235
```

| Mode | Meaning |
|---|---|
| `"r"` | read, the file must exist |
| `"w"` | write, creates the file or empties it |
| `"a"` | write at the end only |
| `"r+"` | read and write, must exist |
| `"w+"` | read and write, creates or empties |
| add `b` | binary, important on Windows |
| add `x` to `w` | fail if the file already exists (C11) |

`perror(path)` prints the path and the reason, for example `course_demo.txt: Permission denied`.

### The end of the file

The reading functions tell you when nothing more came: `fgets` returns `NULL`, `fgetc` returns `EOF`, `fscanf` gives a smaller count. After that, `feof(f)` says "it was the end" and `ferror(f)` says "it was an error". Use them only **after** a read has failed. The loop `while (!feof(f))` is wrong, because the end is noticed only by a failed read, so the last line is processed twice.

`fgetc` returns an `int` and not a `char`. The result must hold all 256 byte values and also `EOF`, which is a negative number. If you store it in a `char`, either the loop ends too early at the byte 255, or it never ends.

### Why the result of fclose matters

Writing goes into a buffer first. Only when the buffer is full, or at `fflush` or `fclose`, do the bytes go to the operating system. If the disk is full, you may learn it only at `fclose`. For important data check the results of `fprintf` or `fwrite`, and of `fclose`. A file that you forget to close can lose its last part if the program crashes, and a program can have only a limited number of files open.

### Binary data

`fread` and `fwrite` move blocks of bytes. They return the number of complete items.

```c
#include <inttypes.h>
#include <stdio.h>

static int save(const char *path, const uint16_t *v, size_t count) {
    FILE *f = fopen(path, "wb");
    if (f == NULL) return -1;
    int ok = 1;
    for (size_t i = 0; i < count && ok; i++) {
        uint8_t bytes[2] = {(uint8_t)(v[i] >> 8), (uint8_t)v[i]};
        ok = fwrite(bytes, 1, 2, f) == 2;
    }
    return fclose(f) == 0 && ok ? 0 : -1;
}

int main(void) {
    const char *path = "course_demo.bin";
    uint16_t v[] = {1, 500, 65535};
    if (save(path, v, 3) != 0) return 1;

    FILE *f = fopen(path, "rb");
    if (f == NULL) return 1;
    fseek(f, 2, SEEK_SET);
    uint8_t bytes[2];
    while (fread(bytes, 1, 2, f) == 2) {
        printf("%d ", bytes[0] << 8 | bytes[1]);
    }
    printf("at %ld\n", ftell(f));
    fclose(f);
    remove(path);
    return 0;
}
```

Output:
```text
500 65535 at 6
```

The numbers are written byte by byte in a fixed order, as in the lesson on byte order. `fseek` jumps to a position: from the start (`SEEK_SET`), the current place (`SEEK_CUR`) or the end (`SEEK_END`). `ftell` tells the position. Here the first number was skipped.

For large files read blocks of several kilobytes, not single bytes. The buffer of the stream already helps, but each call has a price.

### Changing an important file

If you open a file with `"w"` and the program dies halfway, the old content is gone and the new one is incomplete. Write the new content to a second file in the same directory, close it, check for errors, and then call `rename(new_path, path)`. On POSIX systems this replaces the old file in one step. On Windows `rename` fails if the target exists, so another call is needed there.

Beneath `FILE *`, POSIX systems have the calls `open`, `read`, `write` and `close` with a plain number, the **file descriptor**. They are not buffered. You need them for pipes, sockets and devices.

### Exercise

Write a function `long count_lines(FILE *f)` that counts line breaks with `fgetc`, plus one more if the last line has no line break at its end. Test it with a file that you create with `tmpfile()`, which gives an open file that deletes itself.

### Solution

```c
#include <stdio.h>

static long count_lines(FILE *f) {
    long lines = 0;
    int last = '\n';
    int c;
    while ((c = fgetc(f)) != EOF) {
        if (c == '\n') lines++;
        last = c;
    }
    return last == '\n' ? lines : lines + 1;
}

int main(void) {
    FILE *f = tmpfile();
    if (f == NULL) return 1;
    printf("%ld ", count_lines(f));
    fputs("one\ntwo\nthree", f);
    rewind(f);
    printf("%ld\n", count_lines(f));
    fclose(f);
    return 0;
}
```

Output:
```text
0 3
```

`c` is an `int` for the reason given above. Starting with `last` as a line break makes the empty file count as 0. `rewind` goes back to the start. Between writing and reading the same stream, such a jump is required.

### Key points

- Check `fopen`, the writes and also `fclose`.
- Never loop on `!feof(f)`, and use the result of the read as the condition.
- `fgetc` returns an `int`, because `EOF` is not a character.
- Open binary files with `b`, and write numbers in a fixed byte order.
- Replace important files by writing a new one and renaming it.

### Questions

Question: Why must the result of fgetc be stored in an int?
Answer: It returns either a byte value from 0 to 255 or EOF, which is negative. A char cannot hold all these values. Depending on whether char is signed, the byte 255 would look like EOF, or EOF would never be recognized.

Question: What is wrong with `while (!feof(f))`?
Answer: feof becomes true only after a read has failed at the end. So the body runs once more after the last successful read and works with old data. Test the result of fgets, fread or fscanf in the loop condition.

Question: Why should you check the return value of fclose after writing?
Answer: The last bytes may still be in the buffer and are written during fclose. If the disk is full or the network drive is gone, this is the first place where the error appears. Without the check, the program reports success for an incomplete file.

Question: What is the difference between a FILE pointer and a file descriptor?
Answer: FILE * belongs to the C standard library, has a buffer and formatted functions, and works everywhere. A file descriptor is a small number from a POSIX system call such as open. It has no buffer in the program and is used for sockets, pipes and fine control.

## Error handling and program arguments
C has no exceptions. A function reports failure through its result, and the caller must look. It takes discipline, but it has one advantage: every place where something can fail is visible in the code.

### Ways to report an error

| Way | Example | Note |
|---|---|---|
| 0 or -1 | many POSIX functions | details in `errno` |
| `NULL` pointer | `malloc`, `fopen` | clear for functions that return a pointer |
| `bool` | your own checks | when only yes or no matters |
| an enum of error codes | libraries | tells the reason |
| special value | `EOF`, `SIZE_MAX` | only if it can never be a real result |

Choose one style per project. An enum with the reasons and a function that turns it into text is a good default for a library.

### errno

System functions store a reason in `errno`, a number from `<errno.h>`. `strerror(errno)` turns it into text, and `perror("text")` prints both.

```c
#include <errno.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    FILE *f = fopen("no_such_dir/no_such_file.txt", "r");
    if (f == NULL) {
        int reason = errno;
        printf("opening failed\n");
        printf("%d %s\n", reason == ENOENT, strerror(reason));
    }
    return 0;
}
```

Output:
```text
opening failed
1 No such file or directory
```

Three rules:

- Look at `errno` only after a function has reported a failure by its result. A successful call may leave any value in it.
- Save it at once. The next library call, even `printf`, can change it.
- For the few functions that report errors only through `errno`, such as `strtol`, set it to 0 before the call.

Each thread has its own `errno`.

### Passing errors up

```c
#include <stdio.h>

typedef enum { OK, ERR_EMPTY, ERR_FORMAT, ERR_RANGE } Error;

static const char *error_text(Error e) {
    switch (e) {
        case OK: return "ok";
        case ERR_EMPTY: return "empty input";
        case ERR_FORMAT: return "not a number";
        case ERR_RANGE: return "must be 1 to 100";
    }
    return "unknown error";
}

static Error read_percent(const char *text, int *result) {
    int value = 0;
    char rest = 0;
    if (text[0] == '\0') return ERR_EMPTY;
    if (sscanf(text, "%4d%c", &value, &rest) != 1) return ERR_FORMAT;
    if (value < 1 || value > 100) return ERR_RANGE;
    *result = value;
    return OK;
}

static Error read_pair(const char *a, const char *b, int *sum) {
    int first = 0, second = 0;
    Error e = read_percent(a, &first);
    if (e != OK) return e;
    e = read_percent(b, &second);
    if (e != OK) return e;
    *sum = first + second;
    return OK;
}

int main(void) {
    int sum = 0;
    printf("%s\n", error_text(read_pair("20", "30", &sum)));
    printf("%d\n", sum);
    printf("%s\n", error_text(read_pair("20", "3x", &sum)));
    printf("%s\n", error_text(read_pair("20", "300", &sum)));
    return 0;
}
```

Output:
```text
ok
50
not a number
must be 1 to 100
```

The result goes through a pointer and the return value is free for the error. The result is written only when everything has succeeded. So a caller never sees a half-finished value. The extra `%c` in `sscanf` notices text after the number.

Low-level functions report. The decision what to do, such as printing a message or ending the program, belongs to the top. A library must never call `exit` or print by itself.

### Mistakes and errors are different things

A missing file is an **error**: it will happen, and the program must handle it. A null pointer where the comment forbids it is a **mistake** in the program. For the second kind use `assert`. It stops the program at the place of the mistake, where a debugger shows the cause. Do not use `assert` for input, because release builds usually switch it off, and then nothing is checked at all.

### Arguments from the command line

```c
int main(int argc, char *argv[])
```

`argc` is the number of arguments, and `argv` is an array of strings. `argv[0]` is normally the name of the program, and the user's first argument is `argv[1]`. `argv[argc]` is `NULL`. All arguments are text, so convert and check them.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(int argc, char *argv[]) {
    int verbose = 0;
    const char *file = NULL;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "-v") == 0) {
            verbose = 1;
        } else if (file == NULL) {
            file = argv[i];
        } else {
            fprintf(stderr, "usage: %s [-v] file\n", argv[0]);
            return EXIT_FAILURE;
        }
    }
    if (file == NULL) {
        printf("no file given\n");
        return EXIT_SUCCESS;
    }
    if (verbose) printf("reading %s\n", file);
    return EXIT_SUCCESS;
}
```

Output:
```text
no file given
```

For more options, POSIX has `getopt`, which handles forms such as `-o name` and `-vx`. `getenv("HOME")` reads an environment variable and returns `NULL` if it is not set.

Error messages go to `stderr`, and the program returns a value other than 0. Scripts and build tools rely on both. `exit(code)` ends the program from any function. It writes out the buffers and runs the functions registered with `atexit`. `abort()` ends it at once, and is meant for states that should be impossible.

### Exercise

Write `Error parse_port(const char *text, int *port)` that accepts 1 to 65535. Reuse the pattern above, and print the result for `"8080"`, `"0"` and `"80a"`.

### Solution

```c
#include <stdio.h>
#include <stdlib.h>

typedef enum { OK, ERR_FORMAT, ERR_RANGE } Error;

static Error parse_port(const char *text, int *port) {
    char *end = NULL;
    long value = strtol(text, &end, 10);
    if (end == text || *end != '\0') return ERR_FORMAT;
    if (value < 1 || value > 65535) return ERR_RANGE;
    *port = (int)value;
    return OK;
}

int main(void) {
    int port = 0;
    int first = parse_port("8080", &port);
    int second = parse_port("0", &port);
    int third = parse_port("80a", &port);
    printf("%d %d %d %d\n", first, port, second, third);
    return 0;
}
```

Output:
```text
0 8080 2 1
```

A test of `errno` is not needed here. If the number is too large, `strtol` returns the largest `long`, which is outside the allowed range anyway.

### Key points

- Return a status, give the result through a pointer, and write it only on success.
- Read `errno` only after a failure, and save it at once.
- Messages for errors go to `stderr`, and the exit status is not 0.
- Libraries report errors and never end the program.
- `argv[1]` is the first argument of the user, and all arguments are text.

### Questions

Question: When is the value of errno meaningful?
Answer: Directly after a library or system function has reported a failure through its return value. Successful calls may change it or leave an old value. Copy it before calling anything else, because even output functions can overwrite it.

Question: Why should a library not call exit when an error happens?
Answer: Only the application knows what an error means for it. It may want to try again, show a message or save data first. A library that ends the process takes this decision away and makes testing hard. It should return an error code.

Question: What do argc and argv contain?
Answer: argc is the number of command line arguments including the program name. argv is an array of pointers to strings, where argv[0] is usually the program name, argv[1] the first real argument, and argv[argc] is NULL.

Question: What is the difference between exit and abort?
Answer: exit ends the program normally: it flushes and closes open streams, runs functions registered with atexit and returns a status. abort ends it abnormally with a signal, without this cleanup, and can produce a core dump for debugging.
