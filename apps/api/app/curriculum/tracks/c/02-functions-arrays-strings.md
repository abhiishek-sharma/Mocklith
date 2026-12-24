---
title: Functions, arrays and strings
level: basic
---

## Functions and scope
A function gives a name to a piece of work. You can use it many times, test it alone, and read the program as a list of steps.

```c
#include <stdio.h>

static double rectangle_area(double width, double height);
static void print_area(const char *label, double area);

int main(void) {
    double floor = rectangle_area(4, 5.5);
    print_area("floor", floor);
    return 0;
}

static double rectangle_area(double width, double height) {
    return width * height;
}

static void print_area(const char *label, double area) {
    printf("%s: %.1f\n", label, area);
}
```

Output:
```text
floor: 22.0
```

The compiler reads from top to bottom, so it must know a function before it is called. The first two lines are **prototypes**: name, result type and parameter types, followed by a semicolon. The bodies can then stand anywhere, even in another file. If you call a function without a prototype, old compilers guess that it returns `int`, which can give wrong results. Modern ones report an error.

`static` before a function makes it private to this file. Use it for every function that other files do not need. `void` as result type means that nothing is returned. For a function without parameters write `(void)`. Before C23, empty parentheses meant "parameters unknown", and the compiler did not check the arguments.

### Arguments are copied

C passes every argument **by value**. The parameter is a new variable with a copy.

```c
#include <stdio.h>

static void try_to_change(int number) {
    number = 99;
}

static int next_number(void) {
    static int last = 0;
    last++;
    return last;
}

static unsigned long long factorial(unsigned int n) {
    if (n < 2) return 1;
    return n * factorial(n - 1);
}

int main(void) {
    int value = 5;
    try_to_change(value);
    next_number();
    next_number();
    printf("%d %d %llu\n", value, next_number(), factorial(10));
    return 0;
}
```

Output:
```text
5 3 3628800
```

`value` is still 5, since the function changed its own copy. To change a variable of the caller, a function needs its address. That is what pointers are for, in the next chapter.

### Where a name is known and how long a variable lives

The **scope** of a name is the part of the text where you can use it. A variable declared in a block is known until the closing brace. The **storage duration** is how long the variable exists in memory. These are two different things.

| Written | Known in | Exists | First value |
|---|---|---|---|
| local variable | its block | until the block ends | unknown |
| `static` local | its block | whole program | zero, or the given value, set once |
| global variable | the rest of the file, other files with `extern` | whole program | zero |
| `static` global | this file only | whole program | zero |

`last` in `next_number` is a static local. It keeps its value from call to call. Such a function is not safe with several threads, and tests influence each other. The same is true for global variables that change. Pass values as parameters where you can.

An inner name hides an outer one with the same name. This is legal and confusing. `-Wshadow` warns about it.

### Recursion

`factorial` calls itself with a smaller number. This is **recursion**. Each call has its own `n` on the **stack**, a memory area for active function calls. There must be a case that stops, here `n < 2`. If the depth is large, a million calls for example, the stack is used up and the program crashes. Some problems, such as walking through a tree, are natural for recursion. For simple counting use a loop.

### Good functions

- They do one thing, and the name says which.
- They report failure through the result. Common habits are 0 for success and -1 for an error, or a `bool`.
- They check what comes from outside. For mistakes of the programmer use `assert(count > 0);` from `<assert.h>`. It stops the program when the condition is false, and it vanishes when `NDEBUG` is defined. So never put work into it.

### Exercise

Write `int digit_sum(int n)` that adds the decimal digits of a number that is not negative, once with a loop and once with recursion. For 4096 the result is 19.

### Solution

```c
#include <stdio.h>

static int digit_sum(int n) {
    int sum = 0;
    while (n > 0) {
        sum += n % 10;
        n /= 10;
    }
    return sum;
}

static int digit_sum_recursive(int n) {
    if (n < 10) return n;
    return n % 10 + digit_sum_recursive(n / 10);
}

int main(void) {
    printf("%d %d %d\n", digit_sum(4096), digit_sum_recursive(4096),
           digit_sum(0));
    return 0;
}
```

Output:
```text
19 19 0
```

`n % 10` is the last digit and `n / 10` removes it. Changing the parameter in the loop is fine, because it is a copy.

### Key points

- Give a prototype before the first call, and write `(void)` for no parameters.
- Arguments are copied, so a function cannot change the caller's variables directly.
- `static` on a function hides it from other files, and on a local variable it keeps the value between calls.
- Recursion needs a stop case and uses stack for each level.

### Questions

Question: Does C pass arguments by value or by reference?
Answer: Always by value. The function gets copies. To let it change a caller's variable, you pass the address, and even then the address itself is copied. Arrays look different only because their name turns into a pointer.

Question: What are the meanings of static in C?
Answer: On a function or global variable it limits the name to its source file. On a local variable it changes the lifetime: the variable exists for the whole program and keeps its value between calls. In both cases uninitialized values start at zero.

Question: What is a prototype and why is it needed?
Answer: It declares the name, result type and parameter types of a function before its body is seen. The compiler can then check calls and convert arguments. Prototypes in headers let many source files call a function that is defined once.

Question: What can go wrong with deep recursion?
Answer: Each call takes space on the stack for its variables and return address. The stack is limited, often to 8 MB or less, so a very deep recursion overflows it and the program crashes. Use a loop or keep the pending work in a data structure of your own.

## Arrays
An **array** is a row of values of one type, side by side in memory. The positions start at 0, so an array with 5 items has the positions 0 to 4.

```c
#include <stdio.h>

int main(void) {
    int rain[7] = {3, 0, 12, 7, 0, 0, 5};
    int counts[4] = {1, 2};
    int sparse[6] = {[2] = 9, [5] = 4};

    size_t days = sizeof rain / sizeof rain[0];
    int total = 0;
    int wettest = 0;
    for (size_t i = 0; i < days; i++) {
        total += rain[i];
        if (rain[i] > rain[wettest]) wettest = (int)i;
    }
    printf("%zu days, %d mm, most on day %d\n", days, total, wettest);
    printf("%d %d %d %d\n", counts[1], counts[3], sparse[2], sparse[3]);
    return 0;
}
```

Output:
```text
7 days, 27 mm, most on day 2
2 0 9 0
```

Places that you do not name are filled with zero, as soon as there is a list at all. So `int a[100] = {0};` sets everything to zero. Without a list, a local array holds unknown values. `[2] = 9` sets one position by name. If you leave out the size, the compiler counts the items.

`sizeof rain` is the size of the whole array in bytes. Divided by the size of one item, it gives the number of items. This works only where the array itself is visible, not in a function that received it.

### C does not check the index

`rain[7]` or `rain[-1]` compiles. The program then reads or writes memory next to the array. It may crash, may show nonsense, or may quietly change another variable. This is a **buffer overflow**, the most common security problem in C. You are responsible for every index. An index that comes from a user or a file must be tested against the size before use.

### Arrays and functions

When you pass an array to a function, no copy is made. The function gets the address of the first item. So it can change the caller's items, and it does not know how many there are. Pass the count as a second argument, always.

```c
#include <stdio.h>

static int sum(const int values[], size_t count) {
    int total = 0;
    for (size_t i = 0; i < count; i++) total += values[i];
    return total;
}

static void add_to_all(int values[], size_t count, int extra) {
    for (size_t i = 0; i < count; i++) values[i] += extra;
}

int main(void) {
    int v[] = {1, 2, 3, 4};
    size_t n = sizeof v / sizeof v[0];
    add_to_all(v, n, 10);
    printf("%d %d\n", sum(v, n), sum(v + 2, 2));
    return 0;
}
```

Output:
```text
50 27
```

`const` promises that `sum` does not change the items. `sum(v + 2, 2)` passes only the last two. The next chapter explains why this works.

An array cannot be assigned: `a = b;` does not compile. Copy with a loop, or with `memcpy(a, b, sizeof a);` from `<string.h>`. `a == b` compares two addresses and not the contents. Use a loop or `memcmp`. A function cannot return an array. The caller creates it and passes it in.

### Two dimensions

`int grid[2][3]` is an array of 2 rows, and each row is an array of 3 numbers. In memory the rows follow each other.

```c
#include <stdio.h>

enum { ROWS = 2, COLUMNS = 3 };

static void print_grid(int grid[][COLUMNS], int rows) {
    for (int r = 0; r < rows; r++) {
        for (int c = 0; c < COLUMNS; c++) printf("%3d", grid[r][c]);
        printf("\n");
    }
}

int main(void) {
    int grid[ROWS][COLUMNS] = {{1, 2, 3}, {4, 5, 6}};
    grid[1][0] = 40;
    print_grid(grid, ROWS);
    return 0;
}
```

Output:
```text
  1  2  3
 40  5  6
```

A function needs the number of columns in the parameter, because the position in memory is `row * COLUMNS + column`. The number of rows may stay open. Go through the rows in the outer loop and the columns in the inner one. This follows the order in memory and is much faster for large tables.

### Size at run time

`int a[n];` with a variable `n` is a **variable length array**. It lives on the stack. If `n` is large, the stack overflows without any chance to handle it. C11 made this feature optional. Avoid it. Use a fixed limit, or memory from `malloc`, which comes in a later chapter. Large arrays of several megabytes do not belong on the stack either. Make them `static` or allocate them.

### Exercise

Write `void reverse(int values[], size_t count)` that turns the order around in place, without a second array. Test it with 5 items and with 0 items.

### Solution

```c
#include <stdio.h>

static void reverse(int values[], size_t count) {
    for (size_t i = 0; i < count / 2; i++) {
        int old = values[i];
        values[i] = values[count - 1 - i];
        values[count - 1 - i] = old;
    }
}

int main(void) {
    int v[] = {1, 2, 3, 4, 5};
    reverse(v, 5);
    reverse(v, 0);
    for (int i = 0; i < 5; i++) printf("%d ", v[i]);
    printf("\n");
    return 0;
}
```

Output:
```text
5 4 3 2 1
```

Each round exchanges a pair, one from the front and one from the back. Going only to `count / 2` is essential. If the loop ran over all items, everything would be exchanged twice. For 0 items, `count / 2` is 0, so `count - 1` is never computed.

### Key points

- Valid positions are 0 to size minus 1, and C never checks them.
- A function receives only the address of the first item, so pass the count too.
- `sizeof a / sizeof a[0]` works only where the real array is declared.
- Arrays cannot be assigned or compared with operators.
- Visit two-dimensional arrays row by row.

### Questions

Question: Why does sizeof give the wrong length for an array parameter?
Answer: A parameter written as int a[] is really a pointer, so sizeof gives the size of a pointer, usually 8 bytes. The array's length is not passed. Compute the length where the array is declared and pass it as a separate argument.

Question: What happens when you write outside an array?
Answer: The behavior is undefined. The write may hit another variable, the return address of the function or memory that does not belong to the program. It can crash, corrupt data silently or be used by an attacker. The language does no check, so the program must.

Question: How is a two-dimensional array stored, and why does the loop order matter?
Answer: Row after row in one block. If the inner loop runs over the columns, the program reads neighboring memory, which the processor cache delivers quickly. If the inner loop runs over the rows, each step jumps by a whole row, and large tables become much slower.

## Strings in C
C has no string type. A **string** is an array of characters that ends with the character `'\0'`, whose code is zero. This character is called the terminator. Every string function walks through memory until it finds it.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char word[] = "cat";
    char room[10] = "cat";
    const char *fixed = "cat";

    printf("%zu %zu %zu\n", strlen(word), sizeof word, sizeof room);
    word[0] = 'b';
    printf("%s %s\n", word, fixed);
    printf("%d %d\n", word[3], room[9]);

    for (const char *p = word; *p != '\0'; p++) printf("%c-", *p);
    printf("\n");
    return 0;
}
```

Output:
```text
3 4 10
bat cat
0 0
b-a-t-
```

`"cat"` needs 4 bytes: three letters and the terminator. Forgetting the extra byte is a classic error. `strlen` counts the letters up to the terminator. `sizeof` gives the size of the array.

`word` is an array of your own, filled with a copy of the text, and you may change it. `fixed` is a pointer to a **string literal**. Literals must not be changed. An attempt is undefined behavior and often crashes. So write `const char *` for pointers to literals, and the compiler guards you.

If the terminator is missing, for example in `char bad[3] = {'c', 'a', 't'};`, then `strlen(bad)` and `printf("%s", bad)` run on into foreign memory.

### Comparing and searching

`==` on two strings compares addresses, not letters. Use `strcmp`. It returns 0 when the texts are equal, which is easy to read wrongly: `if (strcmp(a, b))` means "if they are different".

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *path = "logs/app.2026.txt";
    printf("%d %d\n", strcmp("tea", "tea") == 0, strcmp("ant", "bee") < 0);
    printf("%d\n", strncmp(path, "logs/", 5) == 0);

    const char *dot = strrchr(path, '.');
    const char *app = strstr(path, "app");
    if (dot != NULL && app != NULL) {
        printf("%s %td\n", dot + 1, app - path);
    }
    printf("%zu\n", strcspn(path, "/."));
    return 0;
}
```

Output:
```text
1 1
1
txt 5
4
```

| Function | Does |
|---|---|
| `strlen(s)` | number of characters before the terminator |
| `strcmp(a, b)` | 0 if equal, below or above 0 for the order |
| `strncmp(a, b, n)` | the same for the first n characters |
| `strchr(s, c)`, `strrchr(s, c)` | pointer to the first or last c, or `NULL` |
| `strstr(s, t)` | pointer to the first t in s, or `NULL` |
| `strspn(s, set)`, `strcspn(s, set)` | length of the start made only of, or free of, these characters |
| `strcpy`, `strcat` | copy, append, without any limit |
| `memcpy(to, from, n)` | copy n bytes, the areas must not overlap |
| `memmove(to, from, n)` | the same, overlap allowed |
| `memset(p, value, n)` | fill n bytes |

A pointer difference such as `app - path` is the position. It has the type `ptrdiff_t`, printed with `%td`.

`strlen` takes time in proportion to the length. A loop `for (i = 0; i < strlen(s); i++)` may count the whole string in every round. Store the length first.

### Copying safely

`strcpy(target, source)` copies until the terminator, whatever the size of the target. If the source is longer, it writes past the end. `strncpy` looks like the safe version, but it is not made for this: if the source is too long, it writes no terminator at all.

Use `snprintf`. It takes the size of the target, always ends the text when that size is not zero, and returns the length that would have been needed.

```c
#include <stdio.h>

int main(void) {
    char label[12];
    int needed = snprintf(label, sizeof label, "%s-%d", "order", 1234567);
    if (needed < 0 || (size_t)needed >= sizeof label) {
        printf("cut: %s (needs %d)\n", label, needed);
    }
    needed = snprintf(label, sizeof label, "%s-%d", "order", 42);
    printf("%s %d\n", label, needed);
    return 0;
}
```

Output:
```text
cut: order-12345 (needs 13)
order-42 8
```

`needed` does not count the terminator, so the text fits only if `needed` is smaller than the size.

### Letters

`<ctype.h>` has tests and conversions for single characters: `isdigit`, `isalpha`, `isspace`, `toupper`, `tolower`. Their argument must be a value from 0 to 255 or `EOF`. A plain `char` can be negative for letters like the German u with dots, so write `toupper((unsigned char)c)`. In UTF-8 such letters take several bytes, and these functions do not handle them.

### Exercise

Write your own `size_t my_length(const char *s)` and `bool ends_with(const char *text, const char *end)`. `ends_with("photo.png", ".png")` is true, and `ends_with("ng", ".png")` is false.

### Solution

```c
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

static size_t my_length(const char *s) {
    size_t n = 0;
    while (s[n] != '\0') n++;
    return n;
}

static bool ends_with(const char *text, const char *end) {
    size_t a = my_length(text);
    size_t b = my_length(end);
    return b <= a && strcmp(text + a - b, end) == 0;
}

int main(void) {
    printf("%zu %d %d\n", my_length("photo"), ends_with("photo.png", ".png"),
           ends_with("ng", ".png"));
    return 0;
}
```

Output:
```text
5 1 0
```

The test `b <= a` must come first. Otherwise `text + a - b` would point before the start of the text. `text + a - b` skips to the last `b` characters, and what is left there is compared as a whole.

### Key points

- A string ends with `'\0'`, so it needs one byte more than its letters.
- Compare with `strcmp`, where 0 means equal.
- Never change a string literal, and point to it with `const char *`.
- Copy and build text with `snprintf` and check its result.
- `strncpy` may leave the text without a terminator.

### Questions

Question: What is the difference between `char a[] = "hi";` and `char *p = "hi";`?
Answer: The first creates an array of three characters that belongs to you and may be changed. The second is a pointer to a string literal, which must not be changed, so it should be const char *. sizeof a is 3, and sizeof p is the size of a pointer.

Question: Why is strncpy not a safe strcpy?
Answer: If the source has n or more characters, strncpy writes no terminator, and later functions read past the end. If the source is short, it fills the rest with zeros, which costs time. snprintf with the size of the target always terminates the text and tells you if it was cut.

Question: What is the difference between memcpy and memmove?
Answer: Both copy a number of bytes. For memcpy the two areas must not overlap, otherwise the behavior is undefined. memmove handles overlap correctly, for example when items are shifted by one place in the same array.

Question: Why must you cast to unsigned char before calling isalpha or toupper?
Answer: These functions accept only values that fit in an unsigned char, or EOF. On systems where char is signed, characters above 127 are negative, and passing them is undefined behavior. The implementation may use the value as an index into a table.

## Parsing text and numbers
Input arrives as text: a line from a user, a configuration file, an argument on the command line. Turning it into numbers and words sounds easy, but in C each of the short ways has a hole. This lesson shows the ways that report errors.

### Text to number

`atoi("42")` gives 42. But `atoi("abc")` gives 0, the same as for `"0"`, and a number that is too large is undefined behavior. So you never know whether it worked. `strtol` tells you everything. It takes the text, the address of a pointer that will mark where it stopped, and the base.

```c
#include <errno.h>
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

static bool parse_int(const char *text, int *result) {
    char *end = NULL;
    errno = 0;
    long value = strtol(text, &end, 10);
    if (end == text) return false;
    if (*end != '\0') return false;
    if (errno == ERANGE || value < INT_MIN || value > INT_MAX) return false;
    *result = (int)value;
    return true;
}

int main(void) {
    const char *tests[] = {"42", "-7", "", "12abc", "99999999999999999999"};
    for (int i = 0; i < 5; i++) {
        int n = 0;
        if (parse_int(tests[i], &n)) {
            printf("%d ", n);
        } else {
            printf("bad ");
        }
    }
    printf("\n");
    return 0;
}
```

Output:
```text
42 -7 bad bad bad
```

There are three ways to fail, and each has its test.

- Nothing was read: `end` is still at the start.
- Something is left over: `end` does not point at the terminator.
- The number is too large: `errno` is `ERANGE`. `errno` is a variable of the system for error codes. Set it to 0 before the call, because functions do not reset it.

`strtol` skips spaces at the start. Base 16 reads hexadecimal numbers. Base 0 decides by the prefix, so `0x1F` and `010` work, and the second one surprises people. The relatives are `strtoul`, `strtoll` and, for floating point, `strtod`. Note that `strtoul` accepts `-1` and turns it into a huge number.

`parse_int` gives its result through the pointer `result` and its success as the return value. This is the usual C pattern for "a value or a failure".

### Splitting a line

`strtok` cuts a string into parts. It is in the standard library, and it has two traps. It writes terminators **into your string**, so it cannot work on a literal. And it remembers its position in a hidden static variable, so two uses at the same time disturb each other. It also treats several separators in a row as one, so empty fields disappear. POSIX has `strtok_r`, which solves the second problem.

You can walk through the text yourself with `strcspn`, without changing it.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *line = "17,Mina,,Oslo";
    const char *p = line;
    for (;;) {
        size_t length = strcspn(p, ",");
        printf("[%.*s]", (int)length, p);
        if (p[length] == '\0') break;
        p += length + 1;
    }
    printf("\n");

    char name[16] = "";
    int age = 0;
    if (sscanf("name=Omar;age=31", "name=%15[^;];age=%d", name, &age) == 2) {
        printf("%s %d\n", name, age);
    }
    return 0;
}
```

Output:
```text
[17][Mina][][Oslo]
Omar 31
```

`strcspn(p, ",")` gives the number of characters before the next comma, or the rest of the text if there is none. `%.*s` prints exactly that many. The empty field is kept. This shape, a pointer and a length, is called a **slice** or a view. It avoids copies.

`%15[^;]` in `sscanf` means "at most 15 characters that are not a semicolon". `sscanf` is good for lines with a fixed form.

### Reading lines completely

`fgets(line, size, file)` reads one line, but if the line is longer than the buffer, you get only the first part. The next call gives the rest as if it were a new line. You notice it because the line break is missing. The usual way to remove the line break is one line: `line[strcspn(line, "\n")] = '\0';`. It also works when there is none.

For lines of any length, POSIX systems offer `getline`, which allocates memory as needed and which you must free. Decide on a limit anyway. A program that accepts endless lines can be made to use all memory.

### Rules for input

1. Check every return value.
2. Check the range as well as the form. An age of 4000 is a number, too.
3. Check a length before you copy.
4. Refuse input that is wrong, and do not repair it silently.
5. Say in the message what was wrong and where.

### Exercise

Write `int parse_time(const char *text)` that turns `"07:45"` into minutes since midnight. It returns -1 for anything that is not a valid time, such as `"24:00"`, `"7:5x"` or `"noon"`.

### Solution

```c
#include <stdio.h>

static int parse_time(const char *text) {
    int hours = 0, minutes = 0, used = 0;
    if (sscanf(text, "%2d:%2d%n", &hours, &minutes, &used) != 2) return -1;
    if (text[used] != '\0') return -1;
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return -1;
    return hours * 60 + minutes;
}

int main(void) {
    printf("%d %d %d %d\n", parse_time("07:45"), parse_time("24:00"),
           parse_time("7:5x"), parse_time("noon"));
    return 0;
}
```

Output:
```text
465 -1 -1 -1
```

`%n` stores how many characters have been read so far and does not count as a value. With it you can test whether something is left over. The form is checked first and the range second.

### Key points

- `atoi` cannot report errors, so use `strtol` with an end pointer and `errno`.
- `strtok` changes your string, uses hidden state and drops empty fields.
- `strcspn` finds the next separator without changing the text.
- After `fgets`, check for the line break to see if the whole line was read.
- Return success or failure, and give the value through a pointer.

### Questions

Question: Why is strtol better than atoi?
Answer: atoi returns 0 for text that is not a number, so you cannot tell an error from a real zero, and its behavior for values out of range is undefined. strtol tells you where it stopped and sets errno to ERANGE on overflow, so all failures can be found.

Question: What are the problems of strtok?
Answer: It overwrites the separators in the original string, so it cannot be used on literals or shared data. It keeps its position in static storage, so nested or parallel use fails. It also skips empty fields. strtok_r fixes the static state, and strcspn allows a scan without changes.

Question: How do you read a line of user input safely?
Answer: Use fgets with the size of the buffer. Check for NULL, which means end of input or an error. Check whether the line break is there, and if not, treat the line as too long. Then remove the line break and parse the text with strtol or sscanf, checking the results.
