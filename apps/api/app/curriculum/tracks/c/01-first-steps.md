---
title: First steps in C
level: basic
---

## Compiling and running your first program
C is a small language that stays close to the machine. Operating systems, databases, language interpreters and the software in cars and washing machines are written in it. It has few features, and you can learn them all. In return, C does very little for you. It does not check array indexes, does not free memory by itself and does not stop you from reading the wrong address. This course teaches the language and, just as much, the habits that keep C programs correct.

### The first program

```c
#include <stdio.h>

int main(void) {
    printf("Hello from C\n");
    return 0;
}
```

Output:
```text
Hello from C
```

- `#include <stdio.h>` makes the functions for input and output known. A file like `stdio.h` is called a **header**.
- `int main(void)` is where the program starts. `int` is the type of the result and `void` says that it takes no arguments.
- `printf` prints text. `\n` is the character for a new line.
- `return 0;` tells the operating system that everything went well. Any other value means failure. If you leave this line out in `main`, 0 is returned.

Each statement ends with a semicolon. Comments are written `/* like this */` or `// to the end of the line`.

### From text to program

The processor cannot run C text. A **compiler** translates it into machine code. The usual compilers are GCC (`gcc`) and Clang (`clang`), and they accept nearly the same options. Save the text as `hello.c` and type:

```bash
gcc -std=c17 -Wall -Wextra -g hello.c -o hello
./hello
echo $?
```

The last command prints the value that `main` returned.

| Option | Meaning |
|---|---|
| `-std=c17` | use the 2017 version of the language |
| `-Wall -Wextra` | show most useful warnings |
| `-g` | add names and line numbers for the debugger |
| `-O2` | optimize for speed |
| `-o hello` | name of the result, without it the file is called `a.out` |
| `-c` | make an object file only |
| `-fsanitize=address,undefined` | add checks that report memory errors at run time |

> C accepts many mistakes with nothing but a warning, and without `-Wall` you do not even see it. Treat every warning as an error. `-Werror` makes the compiler do so.

### What happens inside

The one command runs four steps.

1. The **preprocessor** handles lines that start with `#`. It replaces `#include` with the text of the header.
2. The **compiler** translates the C text to assembly language, a readable form of machine code.
3. The **assembler** makes an **object file** such as `hello.o`.
4. The **linker** joins the object files and the libraries into one program.

The steps explain the messages. A message like `expected ';' before 'return'` is from the compiler, and it gives file and line. The real mistake is often on the line before. `undefined reference to 'sum'` is from the linker: some code calls `sum`, but no file contains it. A message like `Segmentation fault` appears while the program runs. It means that the program touched memory that does not belong to it.

When there are many errors, repair the first and compile again. The others are often only a consequence.

### Which version of C

C89 is the oldest standard and is still used in some places. C99 added `//` comments, variables declared anywhere, `bool` and types with an exact size. C11 added threads and atomics. C17 only repaired details. C23 is the newest one, with `nullptr`, `true` and `false` as keywords, and attributes such as `[[nodiscard]]`. This course uses C17 and says so where C23 differs.

C is not a subset of C++. Most C programs are nearly valid C++, but the rules differ in details, and good code looks different in the two languages.

### Exercise

Write a program that prints your city on one line and `Ready` on the next, with a single call of `printf`. Then remove the semicolon after the call and read the error message. Which line does the compiler name?

### Solution

```c
#include <stdio.h>

int main(void) {
    printf("Oslo\nReady\n");
    return 0;
}
```

Output:
```text
Oslo
Ready
```

`\n` can stand in the middle of the text. Without the semicolon, GCC reports the end of the `printf` line. Other compilers may name the next line, because the mistake is noticed only when `return` appears where `;` was expected.

### Key points

- The steps are preprocess, compile, assemble, link.
- An undefined reference is a linker error: the body of a function was not found.
- Always compile with `-Wall -Wextra` and fix every warning.
- `main` returns 0 for success and another value for failure.

### Questions

Question: What are the steps from a C source file to an executable?
Answer: The preprocessor expands includes and macros, the compiler translates the result to assembly, the assembler makes an object file, and the linker joins object files and libraries into the executable. Each step gives its own kind of error message.

Question: What is the difference between a compiler error and a linker error?
Answer: A compiler error means that one source file breaks a rule of the language, and it names a line. A linker error appears after all files compiled, for example when a function is declared and called but no object file or library contains its body, or when two files define the same function.

Question: What does the value returned by main mean?
Answer: It is the exit status that the operating system gives to the program that started this one. Zero means success and any other value means failure. Shell scripts and build tools use it to decide whether to go on.

## Variables and basic types
A **variable** is a named place in memory with a fixed type. The type says how many bytes it has and how the bits are read. You must declare a variable before you use it.

```c
#include <stdbool.h>
#include <stdio.h>

int main(void) {
    int apples = 12;
    double price = 0.75;
    char grade = 'A';
    bool fresh = true;
    const int box_size = 6;

    double total = apples * price;
    apples = apples + 1;

    printf("%d apples, total %.2f\n", apples, total);
    printf("%c %d %d\n", grade, fresh, box_size);
    printf("%d %d\n", 'A', '7' - '0');
    return 0;
}
```

Output:
```text
13 apples, total 9.00
A 1 6
65 7
```

`const` says that the variable must not be changed after its first value. A character in single quotes is really a small number, its code. In nearly all systems this is the ASCII code, where `'A'` is 65. The digits follow each other, so `'7' - '0'` is 7. This is the standard way to turn a digit into a number.

`bool`, `true` and `false` come from `<stdbool.h>`. In C23 they are built in.

> A local variable without a first value holds whatever was in memory before. Reading it is a serious error, and the program may do anything. Write `int count = 0;` always. Global variables and `static` ones start with zero.

### The number types

The standard gives only the smallest size of each type. These are the usual sizes on 64-bit systems.

| Type | Usual bytes | Range or precision |
|---|---|---|
| `char` | 1 | one character or a small number |
| `short` | 2 | -32768 to 32767 |
| `int` | 4 | about -2.1 to 2.1 billion |
| `long` | 8 on Linux and macOS, 4 on Windows | depends |
| `long long` | 8 | about -9.2 * 10^18 to 9.2 * 10^18 |
| `float` | 4 | about 7 digits |
| `double` | 8 | about 15 digits |
| `size_t` | 8 | sizes and counts, never negative |

`unsigned` in front of a whole number type gives up the negative half and doubles the largest value. `unsigned char` goes from 0 to 255. Whether plain `char` can be negative depends on the system. Use it only for text. For small numbers write `signed char` or `unsigned char`.

### Types with an exact size

When a file format or a device demands 32 bits, `int` is not a promise. `<stdint.h>` has names that are: `int8_t`, `uint8_t`, `int16_t`, `int32_t`, `uint32_t`, `int64_t` and so on. `<inttypes.h>` gives the matching pieces for `printf`.

```c
#include <inttypes.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint8_t level = 200;
    int64_t distance = INT64_C(5000000000);
    printf("%" PRIu8 " %" PRId64 "\n", level, distance);

    printf("%zu %zu %zu\n", sizeof(char), sizeof level, sizeof(int32_t));
    printf("%d %d\n", CHAR_BIT, INT_MAX > 32000);

    unsigned int counter = 0;
    counter = counter - 1;
    printf("%d\n", counter == UINT_MAX);
    return 0;
}
```

Output:
```text
200 5000000000
1 1 4
8 1
1
```

`sizeof` gives the size in bytes, of a type in parentheses or of an expression. Its result is a `size_t`, printed with `%zu`. `sizeof(char)` is 1 by definition. `<limits.h>` has the smallest and largest values, such as `INT_MAX`.

An unsigned number that goes below zero starts again at its largest value. This is defined. A signed number that goes past its limit is not. It is **undefined behavior**: the language promises nothing. You will see later why this matters so much.

### Constants

`100` is an `int`, `100L` a `long`, `100u` an `unsigned int`, `1.5` a `double` and `1.5f` a `float`. `0x1F` is a number in base 16. A leading zero means base 8, so `010` is eight. Do not write leading zeros to line up numbers.

For a constant with a name there are three ways. `const int limit = 10;` is a variable that you cannot change. In C17 it is not a true constant, so it cannot be the size of a global array or a `case` value. `#define LIMIT 10` replaces text before the compiler sees it. `enum { LIMIT = 10 };` creates a real `int` constant and is a good choice for whole numbers.

### Floating point

`double` stores numbers in base 2, so 0.1 cannot be stored exactly. `0.1 + 0.2 == 0.3` is false. Compare with a tolerance: `fabs(a - b) < 1e-9` with `<math.h>`, and choose the tolerance to fit your numbers. Keep money in whole cents.

### Exercise

Given `char text = '8';` and `int step = 5;`, print the number that the character shows plus the step. Then print which character comes three places after `'A'`.

### Solution

```c
#include <stdio.h>

int main(void) {
    char text = '8';
    int step = 5;
    int number = text - '0';
    printf("%d %c\n", number + step, 'A' + 3);
    return 0;
}
```

Output:
```text
13 D
```

Without `- '0'` you would add the code 56. `%c` prints the character for a code. The standard guarantees that digits follow each other. For letters this is true in ASCII.

### Key points

- Give every local variable a first value.
- Sizes of `int` and `long` depend on the system, so use `int32_t` and friends when the size matters.
- Unsigned numbers wrap around, and signed overflow is undefined behavior.
- `sizeof` counts bytes and gives a `size_t`, printed with `%zu`.
- A character is a small number, and `c - '0'` turns a digit into its value.

### Questions

Question: What is the value of an uninitialized local variable?
Answer: It is indeterminate, whatever was in that memory or register. Using it can be undefined behavior, so the program may act differently in each build. Global and static variables are different: they start at zero.

Question: How large is an int?
Answer: The standard only demands at least 16 bits. On today's desktop and server systems it has 32 bits. When the exact size matters, use int32_t from stdint.h, and use sizeof to check.

Question: What is the difference between signed and unsigned overflow?
Answer: Unsigned arithmetic is defined to wrap around, so 0u - 1 gives the largest value. Signed overflow is undefined behavior, and the compiler may assume that it never happens. So you must check before a signed operation.

Question: Why use size_t for array indexes and sizes?
Answer: It is the type that sizeof and functions like strlen return, and it is large enough for any object. Because it is unsigned, take care when counting down, since a condition like `i >= 0` is always true.

## Operators and conversions
Operators combine values to new values. Most work like in school. Three points need care: whole number division, conversions that happen in silence, and precedence.

```c
#include <stdio.h>

int main(void) {
    int a = 17, b = 5;
    printf("%d %d %.1f\n", a / b, a % b, a / (double)b);
    printf("%d %d\n", -17 / 5, -17 % 5);

    int n = 10;
    int before = n++;
    int after = ++n;
    printf("%d %d %d\n", before, after, n);

    n += 5;
    n *= 2;
    printf("%d %d\n", n, n > 20 && n < 100);
    return 0;
}
```

Output:
```text
3 2 3.4
-3 -2
10 12 12
34 1
```

`/` between two whole numbers cuts toward zero. `%` gives the rest and has the sign of the left side. `(double)b` is a **cast**, an explicit conversion. One `double` operand is enough to make the division exact.

`n++` gives the old value and then adds one. `++n` adds first. Used alone on a line they are the same. Comparisons give an `int`: 1 for true and 0 for false. In a condition, every value other than zero is true.

### Conversions you do not see

When two types meet in one expression, C converts them to a common type before it calculates.

1. Types smaller than `int` become `int`. This is called **integer promotion**.
2. If one side is floating point, the other becomes floating point.
3. If both are whole numbers of the same sign type, the smaller becomes the larger.
4. If an `int` meets an `unsigned int`, the `int` becomes unsigned.

The last rule causes real bugs.

```c
#include <stdio.h>

int main(void) {
    int balance = -1;
    unsigned int limit = 10;
    if (balance < (int)limit) printf("compared as int: smaller\n");
    if ((unsigned int)balance > limit) printf("as unsigned: larger\n");

    unsigned char x = 200, y = 100;
    int sum = x + y;
    unsigned char stored = (unsigned char)(x + y);
    printf("%d %d\n", sum, stored);

    double exact = 7 / 2;
    printf("%.1f %d\n", exact, (int)3.99);
    return 0;
}
```

Output:
```text
compared as int: smaller
as unsigned: larger
300 44
3.0 3
```

Written without casts, `balance < limit` is false, because -1 becomes a huge unsigned number. `-Wextra` warns about such a comparison. `x + y` is computed as `int`, so it can be 300. Stored in one byte, only the rest after dividing by 256 stays. In `double exact = 7 / 2;` the division has already lost the fraction before the result becomes a `double`.

Converting a floating point number to a whole number cuts the fraction. If the result does not fit into the type, the behavior is undefined.

### Precedence

| Order | Operators |
|---|---|
| 1 | `()` `[]` `->` `.` `x++` `x--` |
| 2 | `!` `~` `++x` `--x` `-x` `*p` `&x` `sizeof` casts |
| 3 | `*` `/` `%` |
| 4 | `+` `-` |
| 5 | `<<` `>>` |
| 6 | `<` `<=` `>` `>=` |
| 7 | `==` `!=` |
| 8 | `&`, then `^`, then `\|` |
| 9 | `&&`, then `\|\|` |
| 10 | `?:`, then `=` `+=` and so on, then `,` |

You need not learn it by heart. Remember one trap: `&` and `|` bind less tightly than `==`. So `flags & 4 == 4` means `flags & (4 == 4)`. Write `(flags & 4) == 4`. When you are in doubt, use parentheses.

### Order of evaluation

Precedence says how operators are grouped. It does not say which part is computed first. In `f() + g()` either function may run first. `i = i++ + 1` and `a[i] = i++` change and read the same variable without a fixed order. That is undefined behavior. The operators `&&`, `||`, `?:` and `,` are the exceptions: their left side is always finished first. And `&&` and `||` do not evaluate the right side at all when the left side decides. So `n != 0 && total / n > 3` is safe.

### Exercise

A file has 1850 bytes and is sent in packets of 512 bytes. Compute, with whole numbers only, how many packets are needed and how many bytes are in the last one.

### Solution

```c
#include <stdio.h>

int main(void) {
    int bytes = 1850, packet = 512;
    int packets = (bytes + packet - 1) / packet;
    int last = bytes - (packets - 1) * packet;
    printf("%d packets, last has %d\n", packets, last);
    return 0;
}
```

Output:
```text
4 packets, last has 314
```

Adding `packet - 1` before the division rounds up. This works for positive numbers and is used everywhere in C code. `bytes % packet` would also give 314, but 0 when the file fits exactly.

### Key points

- Division of whole numbers cuts the fraction, and casting the result afterwards is too late.
- Small types become `int` before a calculation.
- A signed number that meets an unsigned one becomes unsigned.
- `&` and `|` bind less tightly than `==`, so use parentheses.
- Never change a variable twice, or change and read it, in one expression.

### Questions

Question: What does `if (-1 < 10u)` do and why?
Answer: The condition is false. The int -1 is converted to unsigned int before the comparison and becomes the largest unsigned value. Compare values of the same signedness, and compile with -Wextra to get a warning.

Question: What is integer promotion?
Answer: In an expression, values of types smaller than int, such as char and short, are first converted to int, or to unsigned int if int cannot hold all their values. So the sum of two unsigned char values can be larger than 255. The value is cut only when it is stored in a small type again.

Question: What is wrong with `a[i] = i++;`?
Answer: The expression reads and changes i without a defined order between the two. This is undefined behavior, so compilers may use the old or the new value for the index, or do something else. Split it into two statements.

Question: How do you round up when dividing two positive integers?
Answer: Compute (a + b - 1) / b. The added part pushes every result with a remainder over the next whole number, and leaves exact results unchanged. Check that the addition cannot overflow.

## Printing and reading input
`printf` prints values according to a pattern. The pattern is normal text with places that start with `%`. Each place takes the next argument.

```c
#include <stdio.h>

int main(void) {
    int id = 42;
    double ratio = 2.0 / 3;
    const char *name = "lamp";

    printf("[%5d] [%-5d] [%05d]\n", id, id, id);
    printf("[%.3f] [%8.2f] [%e]\n", ratio, ratio, 15000.0);
    printf("[%s] [%8s] [%-8s] [%.2s]\n", name, name, name, name);
    printf("%x %o %c %%\n", 255, 8, 'z');
    printf("%*d\n", 6, id);
    return 0;
}
```

Output:
```text
[   42] [42   ] [00042]
[0.667] [    0.67] [1.500000e+04]
[lamp] [    lamp] [lamp    ] [la]
ff 10 z %
    42
```

A number after `%` is the least width. A minus sign puts the text to the left. A zero fills with zeros. A dot and a number give the decimals, or for text the largest number of characters. `*` takes the width from the arguments.

| Type | printf | scanf |
|---|---|---|
| `int` | `%d` | `%d` |
| `unsigned int` | `%u`, `%x` | `%u`, `%x` |
| `long`, `long long` | `%ld`, `%lld` | `%ld`, `%lld` |
| `size_t` | `%zu` | `%zu` |
| `float` | `%f` | `%f` |
| `double` | `%f`, `%g`, `%e` | `%lf` |
| `char` | `%c` | `%c` with a space in front |
| text | `%s` | `%Ns` with a width |
| address | `%p` | `%p` |

If the pattern and the type do not match, the behavior is undefined. `-Wall` warns about it. Never pass text from outside as the pattern: `printf(user_text)` lets an attacker use `%n` and `%x` to read and write memory. Write `printf("%s", user_text)`.

### Reading with scanf

`scanf` does the reverse. It needs the address of each variable, written with `&`, because it must store a value there. It returns how many values it could read. Always look at this result.

The example uses `sscanf`, which reads from a text and not from the keyboard. Otherwise both behave the same.

```c
#include <stdio.h>

int main(void) {
    const char *line = "lamp 3 12.50";
    char name[20];
    int count = 0;
    double price = 0;

    int found = sscanf(line, "%19s %d %lf", name, &count, &price);
    if (found == 3) {
        printf("%s: %.2f\n", name, count * price);
    }
    printf("%d\n", sscanf("abc", "%d", &count));
    return 0;
}
```

Output:
```text
lamp: 37.50
0
```

`%19s` reads at most 19 characters and adds the zero that ends a text in C. Without the number, a long word would be written past the end of `name`. This is one of the oldest security holes. `name` has no `&`, because the name of an array already gives an address.

### Why scanf is a poor choice for users

If a user types `abc` for `%d`, `scanf` leaves the text in the input. The next call sees the same text again, and a loop runs forever. `%s` stops at a space. A line break stays behind and surprises the next `%c`.

The better way is to read a whole line with `fgets` and then take it apart.

```c
char line[100];
int age = 0;
while (fgets(line, sizeof line, stdin) != NULL) {
    if (sscanf(line, "%d", &age) == 1 && age >= 0) break;
    printf("Please type a number: ");
}
```

`fgets` reads at most 99 characters here and always ends the text with a zero. It returns `NULL` at the end of the input. The line break is part of the text if it fitted. The old function `gets` had no limit and was removed from the language. Never use it.

### Output that does not appear

`printf` first collects text in a **buffer**. To a terminal it is usually written out at each line break, to a file only when the buffer is full. So before a crash, the last lines may be lost. `fflush(stdout)` writes at once. Error messages belong to another stream, `stderr`: `fprintf(stderr, "cannot open file\n")`. It is not buffered in this way, and it stays visible when the user sends the normal output to a file.

### Exercise

Print a small table with the names `tea` and `coffee` and the prices 2.5 and 13.25. The names are left-aligned in 10 places and the prices right-aligned in 8 places with two decimals.

### Solution

```c
#include <stdio.h>

int main(void) {
    const char *names[] = {"tea", "coffee"};
    double prices[] = {2.5, 13.25};
    for (int i = 0; i < 2; i++) {
        printf("%-10s%8.2f|\n", names[i], prices[i]);
    }
    return 0;
}
```

Output:
```text
tea           2.50|
coffee       13.25|
```

`%-10s` fills with spaces on the right and `%8.2f` on the left. The `|` only shows where the column ends. The loop is explained in the next lesson.

### Key points

- The pattern of `printf` must match the types of the arguments.
- `double` is `%f` in `printf` and `%lf` in `scanf`.
- Always check the number that `scanf` returns, and give `%s` a width.
- For user input read a line with `fgets` and then use `sscanf` or `strtol`.
- Never use foreign text as the pattern.

### Questions

Question: Why does scanf need & before a variable, and why not before an array?
Answer: C passes arguments by value, so scanf must receive the address to store something in the caller's variable. The name of an array turns into the address of its first element by itself, so no & is needed.

Question: What is dangerous about `scanf("%s", name)`?
Answer: There is no limit. A longer word is written past the end of the array and overwrites other memory, which attackers can use. Give a width one smaller than the array, such as %19s for 20 characters, or read lines with fgets.

Question: What is a format string vulnerability?
Answer: It arises when text from outside is used as the pattern, as in printf(input). Placeholders in that text make printf read values that were never passed, and %n even writes to memory. Always use a fixed pattern, as in printf("%s", input).

Question: Your program crashes, and the last printf before the crash shows nothing. Does that prove that the crash happened earlier?
Answer: No. The text may still have been in the output buffer when the program died. End debug messages with a line break and call fflush, print them to stderr, or use a debugger.

## Decisions and loops
A program follows the statements from top to bottom. `if` and `switch` choose between ways, and loops repeat.

```c
#include <stdio.h>

int main(void) {
    int scores[] = {91, 58, 74, 40};
    for (int i = 0; i < 4; i++) {
        int s = scores[i];
        if (s >= 90) {
            printf("%d top\n", s);
        } else if (s >= 60) {
            printf("%d pass\n", s);
        } else {
            printf("%d fail\n", s);
        }
    }
    return 0;
}
```

Output:
```text
91 top
58 fail
74 pass
40 fail
```

The `for` line has three parts: `int i = 0` runs once at the start, `i < 4` is tested before every round, and `i++` runs after every round. The variable `i` exists only in the loop.

Two typing errors are famous. `if (x = 5)` stores 5 and is always true, but `==` was meant. `-Wall` warns. And `if (x > 5);` with a semicolon ends the `if` at once, so the block after it always runs. Use braces even for a single line. Later somebody will add a second one.

### switch

`switch` compares one whole number with constants.

```c
#include <stdio.h>

static int days_in_month(int month, int leap) {
    switch (month) {
        case 4: case 6: case 9: case 11:
            return 30;
        case 2:
            return leap ? 29 : 28;
        default:
            return (month >= 1 && month <= 12) ? 31 : 0;
    }
}

int main(void) {
    printf("%d %d %d %d\n", days_in_month(6, 0), days_in_month(2, 1),
           days_in_month(12, 0), days_in_month(13, 0));
    return 0;
}
```

Output:
```text
30 29 31 0
```

Without `break` or `return`, a case runs on into the next one. That is called **fall through**. Here it is used to share one line between four months. If you do it with code in between, write a comment, or `[[fallthrough]];` in C23. `condition ? a : b` gives `a` or `b` and is useful for short choices.

`switch` cannot compare text or floating point numbers. The case values must be constants.

### Three loops

- `while (condition) { ... }` tests first. It may run zero times.
- `do { ... } while (condition);` runs at least once. It fits a menu that must be shown before the answer can be tested.
- `for (start; condition; step)` is for counting, and everything about the counter is on one line.

`break` leaves the innermost loop or `switch`. `continue` jumps to the next round. `for (;;)` or `while (1)` runs without end, until a `break` or `return`.

Look closely at loops that count down with an unsigned type: `for (size_t i = n - 1; i >= 0; i--)` never ends, because `i` cannot be below zero. It wraps around to a huge number, and the program reads far outside the array. The correct form is:

```c
for (size_t i = n; i > 0; i--) {
    use(array[i - 1]);
}
```

It also works for `n` equal to 0.

### goto

`goto label;` jumps to `label:` in the same function. It has a bad name, because programs full of jumps cannot be understood. In C it has one good use: a single place for cleanup at the end of a function, when several steps can fail. You will see this pattern in the lessons on memory and errors. It also leaves two nested loops at once, though a separate function with `return` is usually clearer.

### Finding mistakes at the edges

Most loop errors are **off by one**. Test three cases in your head: zero rounds, one round, and the last round. The usual form `for (i = 0; i < n; i++)` makes exactly `n` rounds and visits 0 to `n - 1`, which are the valid positions of an array with `n` items. If you write `<=`, ask yourself why.

### Exercise

Print the numbers from 1 to 15. For multiples of 3 print `fizz`, for multiples of 5 print `buzz`, for multiples of both print `fizzbuzz`. Put them on one line with spaces.

### Solution

```c
#include <stdio.h>

int main(void) {
    for (int n = 1; n <= 15; n++) {
        if (n % 15 == 0) {
            printf("fizzbuzz ");
        } else if (n % 3 == 0) {
            printf("fizz ");
        } else if (n % 5 == 0) {
            printf("buzz ");
        } else {
            printf("%d ", n);
        }
    }
    printf("\n");
    return 0;
}
```

Output:
```text
1 2 fizz 4 buzz fizz 7 8 fizz buzz 11 fizz 13 14 fizzbuzz
```

The strictest test must come first. If `n % 3` were tested first, 15 would print only `fizz`.

### Key points

- Use braces for every `if` and loop body.
- `=` stores and `==` compares.
- A case falls through into the next one unless you stop it.
- Never count an unsigned variable down with `>= 0`.
- `i < n` starting at 0 gives exactly n rounds.

### Questions

Question: What is the difference between while and do while?
Answer: while tests its condition before the first round, so the body may never run. do while tests after the body, so it runs at least once. The second fits input that must be asked for before it can be checked.

Question: Why does `for (size_t i = n - 1; i >= 0; i--)` never end?
Answer: size_t is unsigned, so i can never be negative and the condition is always true. After 0 it wraps around to the largest value, and the loop reads outside the array. Start at n, test i > 0 and use i - 1 as the index.

Question: Is goto ever acceptable in C?
Answer: Yes, for one cleanup section at the end of a function that acquires several resources. When a step fails, the code jumps to the label that releases what was already acquired. This avoids repeated cleanup code. Jumps backward or into blocks make code hard to follow.

Question: What happens if you forget break in a switch case?
Answer: Execution goes on into the statements of the next case, although its value does not match. Sometimes this is wanted, for example to share code between labels. Compilers can warn with -Wimplicit-fallthrough.
