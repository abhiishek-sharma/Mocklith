---
title: Preprocessor, headers and building
level: intermediate
---

## The preprocessor and macros
Before the compiler reads your program, the **preprocessor** changes the text. It knows nothing about C. It copies files, replaces words and removes parts. All its commands start with `#` and end at the end of the line.

### What it does

| Command | Effect |
|---|---|
| `#include "file.h"` | put the text of the file here |
| `#define NAME text` | replace NAME by the text from here on |
| `#define F(x) text` | the same with a parameter |
| `#undef NAME` | forget it |
| `#if`, `#elif`, `#else`, `#endif` | keep a part only if a condition is true |
| `#ifdef NAME`, `#ifndef NAME` | is it defined, or not? |
| `#error text` | stop with a message |

`gcc -E file.c` shows the result. This helps when a macro does something strange.

### Macros with parameters

A **macro** looks like a function, but it is pure text replacement. This causes three famous traps.

```c
#include <stdio.h>

#define BAD_SQUARE(x) x * x
#define SQUARE(x) ((x) * (x))
#define ARRAY_SIZE(a) (sizeof (a) / sizeof (a)[0])

static int calls = 0;
static int next(void) { return ++calls; }

int main(void) {
    printf("%d %d\n", BAD_SQUARE(1 + 2), SQUARE(1 + 2));
    printf("%d\n", 100 / SQUARE(5));

    int product = SQUARE(next());
    printf("called %d times\n", calls);
    (void)product;

    int v[] = {1, 2, 3, 4};
    printf("%zu\n", ARRAY_SIZE(v));
    return 0;
}
```

Output:
```text
5 9
4
called 2 times
4
```

- `BAD_SQUARE(1 + 2)` becomes `1 + 2 * 1 + 2`, which is 5. Put parentheses around every parameter and around the whole result.
- `SQUARE(next())` becomes `((next()) * (next()))`. The argument is evaluated twice. No parentheses can repair this. Never pass something with an effect, such as `i++`, to a macro.
- A macro has no types, so mistakes appear as strange errors at the place of use.

So prefer a function: `static inline int square(int x) { return x * x; }`. It is checked, evaluates its argument once, and is just as fast after optimization. For constants prefer `enum` or `static const`. Macros are still right for things that functions cannot do: `ARRAY_SIZE`, file and line information, and code that depends on the platform.

### Macros with several statements

If a macro contains several statements, wrap them in `do { ... } while (0)`. Then it acts like one statement and works in an `if` without braces.

```c
#include <stdio.h>

#define CHECK(condition)                                         \
    do {                                                         \
        if (!(condition)) {                                      \
            printf("line %d: %s failed\n", __LINE__, #condition); \
            failures++;                                          \
        }                                                        \
    } while (0)

#define MAKE_COUNTER(name) static int name##_count = 0

MAKE_COUNTER(error);

int main(void) {
    int failures = 0;
    if (failures == 0)
        CHECK(2 + 2 == 5);
    else
        CHECK(1);
    error_count += failures;
    printf("%d\n", error_count);
    return 0;
}
```

Output:
```text
line 18: 2 + 2 == 5 failed
1
```

A backslash at the end continues the line. `#condition` turns the argument into a string. `name##_count` glues two words together. `__LINE__` and `__FILE__` are filled in by the preprocessor, and `__func__` gives the name of the current function. This is how `assert` and small test tools are built.

### Conditional compilation

```c
#if defined(_WIN32)
#define PATH_SEPARATOR '\\'
#else
#define PATH_SEPARATOR '/'
#endif

#ifdef DEBUG
#define LOG(...) fprintf(stderr, __VA_ARGS__)
#else
#define LOG(...) ((void)0)
#endif
```

You can define a name from outside: `gcc -DDEBUG app.c`. `...` and `__VA_ARGS__` accept any number of arguments. Keep such parts small and in one header. Code with `#ifdef` in every function is hard to read, and the branches that you do not build become broken without anybody noticing.

In `#if`, an unknown name counts as 0. So a typing error in `#if DEBGU` silently switches the part off. `-Wundef` warns about it.

### One list, two uses

Suppose you have error codes and a text for each. In two separate lists, one is forgotten sooner or later. A trick known as **X macro** keeps a single list and expands it twice, each time with another meaning for `X`.

```c
#include <stdio.h>

#define ERROR_LIST \
    X(ERR_NONE, "no error") \
    X(ERR_DISK, "disk full") \
    X(ERR_NET, "no network")

#define X(name, text) name,
enum { ERROR_LIST ERR_COUNT };
#undef X

#define X(name, text) text,
static const char *const messages[] = { ERROR_LIST };
#undef X

int main(void) {
    printf("%d %s\n", ERR_COUNT, messages[ERR_NET]);
    return 0;
}
```

Output:
```text
3 no network
```

The enum and the table can never disagree. The price is that readers must know the trick, so use it only where such lists change often.

### Exercise

Write a macro `MAX(a, b)` that is safe with expressions like `MAX(x & 1, 2)`, and an inline function `max_int`. Show with `i++` that only the function evaluates its argument once.

### Solution

```c
#include <stdio.h>

#define MAX(a, b) ((a) > (b) ? (a) : (b))

static inline int max_int(int a, int b) { return a > b ? a : b; }

int main(void) {
    int i = 5;
    int from_macro = MAX(i++, 3);
    printf("%d %d\n", from_macro, i);
    i = 5;
    int from_function = max_int(i++, 3);
    printf("%d %d\n", from_function, i);
    return 0;
}
```

Output:
```text
6 7
5 6
```

The macro becomes `((i++) > (3) ? (i++) : (3))`. The comparison uses 5 and increases `i`, then the result is 6 and `i` is increased again. The function gets the value 5 once.

### Key points

- The preprocessor replaces text and knows nothing about types.
- Put parentheses around macro parameters and results.
- A macro may evaluate its argument several times, so prefer inline functions.
- Wrap macros with several statements in `do { } while (0)`.
- `gcc -E` shows what the compiler really sees.

### Questions

Question: What is the difference between a macro and an inline function?
Answer: A macro is text replacement without type checks, and it may evaluate its arguments several times. An inline function is real code with typed parameters that are evaluated once, and a debugger can step into it. Macros remain for things that need the text itself, such as line numbers or array sizes.

Question: Why do people write do { ... } while (0) in macros?
Answer: It turns several statements into one that needs a semicolon at the end. Without it, only the first statement would belong to an if without braces, and an else after the macro could cause a syntax error.

Question: What do # and ## do in a macro?
Answer: # turns the argument into a string literal with its text. ## joins two pieces into one name. They are used for messages that show the tested expression and for generating names.

## Headers, static and extern
A program of 200 lines fits into one file. Larger programs are split, so that several people can work on them and only changed files are compiled again. Each `.c` file with its included headers is a **translation unit** and is compiled alone. The parts meet in the linker.

### The pair of header and source

```c
/* stock.h */
#ifndef STOCK_H
#define STOCK_H

#include <stdbool.h>

enum { STOCK_MAX = 100 };

extern int stock_warnings;

bool stock_add(int id, int amount);
int stock_get(int id);

#endif
```

```c
/* stock.c */
#include "stock.h"

int stock_warnings = 0;
static int amounts[STOCK_MAX];

static bool valid(int id) {
    return id >= 0 && id < STOCK_MAX;
}

bool stock_add(int id, int amount) {
    if (!valid(id) || amounts[id] + amount < 0) {
        stock_warnings++;
        return false;
    }
    amounts[id] += amount;
    return true;
}

int stock_get(int id) {
    return valid(id) ? amounts[id] : 0;
}
```

The header is the public part: types, constants and prototypes. The source file has the bodies and the private data. `stock.c` includes its own header, so the compiler can check that both agree.

The three lines with `STOCK_H` are an **include guard**. When a header is included twice in one translation unit, the second copy is skipped. Without it, types would be defined twice. `#pragma once` does the same in all common compilers but is not in the standard.

### Declaration and definition

A **declaration** says that something exists. A **definition** creates it. A program may declare a function or variable many times, but it must define it exactly once.

| Text | Is |
|---|---|
| `int stock_get(int id);` | declaration of a function |
| `int stock_get(int id) { ... }` | definition of a function |
| `extern int stock_warnings;` | declaration of a variable |
| `int stock_warnings = 0;` | definition of a variable |

If you write `int stock_warnings = 0;` in the header, every file that includes it creates its own variable, and the linker reports `multiple definition`. If you only write the declaration and forget the definition, the linker reports `undefined reference`.

### Linkage

Names at the outer level have a **linkage** that says who can see them.

- **External linkage**: visible in the whole program. This is the default for functions and global variables.
- **Internal linkage**: visible only in this file. This is what `static` gives.

Make everything `static` that is not in the header, like `amounts` and `valid`. Another file may then have its own function named `valid` without a clash. You can change private parts without breaking others, and the compiler can optimize better and warn about unused functions. With `-Wmissing-prototypes` the compiler reports functions that are neither `static` nor declared in a header.

Remember that `static` inside a function has the other meaning: the variable keeps its value between calls.

`inline` functions are special in C. The simple and safe form for a header is `static inline`. Each file then gets its own copy, if it needs one.

### Hiding the inside of a struct

You can go one step further and keep the members of a struct secret. The header only says that the type exists.

```c
/* queue.h */
typedef struct Queue Queue;

Queue *queue_create(size_t capacity);
void queue_destroy(Queue *queue);
bool queue_push(Queue *queue, int value);
```

This is an **opaque type**. Only `queue.c` contains `struct Queue { ... };`. Users can hold a pointer but cannot create a `Queue` by themselves or touch its members. You may change the struct later, and the users need not even be compiled again. The price is that every object must be allocated by the library. `FILE` works in this way.

### Rules for headers

- A header must work alone. Include in it everything that it needs, here `<stdbool.h>` for `bool`.
- Include only what you need, because each include costs compile time.
- Use `<name.h>` for the system and `"name.h"` for your own files.
- Never put a normal function body or variable definition into a header.
- Give all names of a module the same prefix.
- If a header will be used from C++, wrap the prototypes in `extern "C"` under `#ifdef __cplusplus`.

### Exercise

Three files include `config.h`, which contains `int max_users = 50;`. The build fails. Which step fails, what is the message, and what are two ways to repair it?

### Solution

Each file compiles. The linker fails with `multiple definition of 'max_users'`, because three object files define the same variable. An include guard does not help, since it works only inside one translation unit. First way: write `extern int max_users;` in the header and `int max_users = 50;` in one `.c` file. Second way, if the value never changes: write `enum { MAX_USERS = 50 };` in the header. This creates no variable at all, and the value can be used as an array size.

### Key points

- A header holds declarations, and exactly one source file holds each definition.
- Include guards prevent double inclusion within one translation unit.
- `static` at file level makes functions and variables private to the file.
- `extern` declares a variable that is defined elsewhere.
- An opaque type hides the members of a struct behind a pointer.

### Questions

Question: What is the difference between a declaration and a definition?
Answer: A declaration tells the compiler the name and type of something, such as a prototype or an extern variable. A definition creates it, with a function body or storage. Declarations may be repeated, but a program must have exactly one definition of each external function or variable that it uses.

Question: What does static do to a function, and why should you use it?
Answer: It gives the function internal linkage, so only its own source file can call it. This avoids name clashes, shows readers that the function is a private detail, and lets the compiler optimize it more freely.

Question: What is an opaque pointer?
Answer: The header declares a struct type without its members, and users only handle pointers to it. The definition is in the source file. This hides the implementation, prevents wrong use and lets the library change the struct without breaking its users.

Question: Does an include guard prevent multiple definition errors from the linker?
Answer: No. It only stops a header from being read twice in the same translation unit. If a header defines a variable or a normal function, each source file that includes it still creates its own definition, and the linker complains.

## Object files, libraries and linking
You know that the linker joins the parts. A closer look helps you with the most confusing build errors, and it explains how libraries work.

### What is in an object file

`gcc -c stock.c` makes `stock.o`. It contains machine code, data and a table of **symbols**, the names of functions and variables. `nm stock.o` lists them.

```text
0000000000000000 b amounts
0000000000000030 T stock_add
0000000000000080 T stock_get
0000000000000000 B stock_warnings
0000000000000000 t valid
                 U printf
```

`T` is a function that others may use, and `t` is a `static` one. `D` or `B` are global variables. `U` means undefined: this file uses the name, and somebody else must provide it. The linker searches for an owner for each `U`. If there is none, it reports an undefined reference. If there are two owners, it reports a multiple definition.

### Libraries

A **static library** is an archive of object files. The linker copies only those object files that are needed into the program.

```bash
gcc -std=c17 -Wall -c stock.c -o stock.o
gcc -std=c17 -Wall -c report.c -o report.o
ar rcs libshop.a stock.o report.o
gcc -std=c17 main.c -L. -lshop -o app
```

A **shared library** stays outside. The program only remembers its name, and the **loader** brings it into memory at the start.

```bash
gcc -std=c17 -fPIC -shared stock.c report.c -o libshop.so
gcc -std=c17 main.c -L. -lshop -o app
LD_LIBRARY_PATH=. ./app
```

| Question | Static `.a` | Shared `.so` |
|---|---|---|
| Is it in the program file? | yes | no |
| Extra files needed to run? | no | yes |
| Update without building the program again? | no | yes, if it stays compatible |
| Shared by several programs in memory? | no | yes |

`-lshop` means "find `libshop.so` or `libshop.a`", and `-L.` adds a directory to the search. `-fPIC` creates code that works at any address.

### Order matters

The GNU linker reads its arguments from left to right. From a static library it takes only what is needed at that moment. So libraries come after the files that use them: `gcc main.o -lshop -lm`, not `gcc -lshop -lm main.o`. If library A uses library B, write A first. The functions from `<math.h>` are in a library of their own on Linux, which is why you need `-lm` there.

### Errors and what they mean

| Message | Likely reason |
|---|---|
| `undefined reference to 'f'` | the source file is not in the build, a library is missing or in the wrong order, or a typing error |
| `multiple definition of 'f'` | a definition in a header, or two functions with the same name |
| `cannot find -lshop` | wrong directory for `-L`, or the library is not installed |
| `cannot open shared object file` | at start: the loader does not find the `.so` |
| `file.h: No such file` | the compiler, not the linker: `-I` is missing |

A header and a library are two separate things. Including `<math.h>` only declares `sqrt`. The body comes with `-lm`. When you call C code from C++, the prototypes must stand in `extern "C"`, because C++ changes the names of its functions in the object file.

`ldd ./app` shows which shared libraries a program needs and where they are found.

### Compatibility of shared libraries

If a new version of a library changes the parameters of a function or the layout of a public struct, old programs break. They were compiled with the old layout. The set of these binary details is called the **ABI**. This is one more reason for opaque types: if users never know the size of a struct, you can add members. Libraries carry a number in their file name, such as `libshop.so.2`, that changes when compatibility is lost.

### What the optimizer can see

The compiler sees only one translation unit at a time, so it cannot insert the body of a function from another file. With `-flto`, link time optimization, the object files carry extra information, and the optimizer runs over the whole program during linking.

### Exercise

`main.c` calls `rate()` from `libbank.a`, and `rate()` calls `pow` from the math library. The command `gcc -lm -lbank main.c -L.` fails. Correct it and explain the order.

### Solution

```bash
gcc main.c -L. -lbank -lm -o app
```

`main.c` comes first, so the linker knows that `rate` is missing when it reaches `-lbank`. It takes the object file with `rate` from the archive, which brings a new missing name, `pow`. This is found in `-lm`, which stands after it. In the first command the libraries were read when nothing was missing yet, so on many systems nothing was taken from them.

### Key points

- An object file has defined and undefined symbols, and the linker connects them.
- Put libraries after the files that use them.
- A header declares, and a library delivers the code, so you need both.
- Static libraries are copied into the program, and shared ones are loaded at start.
- `nm` shows symbols, and `ldd` shows needed shared libraries.

### Questions

Question: The compiler accepts `#include <math.h>` and `sqrt(x)`, but the build ends with an undefined reference to sqrt. Why?
Answer: The header only declares the function. On Linux the code is in the separate math library, which must be linked with -lm, after the source or object files that use it.

Question: What is the difference between static and shared libraries at run time?
Answer: Code from a static library is part of the executable, so no other file is needed. A shared library is found and mapped by the loader when the program starts, several processes share its code in memory, and it can be updated separately. The program does not start if it is missing.

Question: Why does the order of libraries on the command line matter?
Answer: The traditional linker goes from left to right and takes from a static library only the objects that resolve names missing at that point. If the library comes before the file that needs it, nothing is taken, and the reference stays undefined.

Question: What is an ABI, and how can you break it?
Answer: It is the binary contract between compiled parts: sizes and layouts of structs, function names, and how arguments are passed. Changing a public struct or a function's parameters breaks programs that were compiled against the old version, even if their source would still compile.

## Building with make
Typing compiler commands by hand is slow and leads to mistakes. Building everything again after each change wastes time. `make` solves both. You describe what depends on what, and it runs only the commands that are needed.

### Rules

A `Makefile` consists of rules. A rule names a **target**, the files it depends on, and the commands that create it.

```make
app: main.o stock.o
	gcc main.o stock.o -o app

main.o: main.c stock.h
	gcc -std=c17 -Wall -Wextra -g -c main.c -o main.o

stock.o: stock.c stock.h
	gcc -std=c17 -Wall -Wextra -g -c stock.c -o stock.o
```

`make` without arguments builds the first target. It compares the times of the files. If `stock.c` is newer than `stock.o`, the object file is built again, and then `app`, because it depends on `stock.o`. `main.o` is left alone. If `stock.h` changes, both object files are built.

> The command lines must start with a tab character and not with spaces. The message `missing separator` nearly always means that the tab is missing.

### Variables and patterns

The same options in every line are hard to maintain. Variables and pattern rules make the file short.

```make
CC = gcc
CFLAGS = -std=c17 -Wall -Wextra -g -MMD -MP
LDLIBS = -lm
OBJECTS = main.o stock.o report.o

app: $(OBJECTS)
	$(CC) $(LDFLAGS) $^ $(LDLIBS) -o $@

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

-include $(OBJECTS:.o=.d)

.PHONY: clean test
clean:
	rm -f app $(OBJECTS) $(OBJECTS:.o=.d)

test: app
	./app --self-test
```

| Symbol | Meaning |
|---|---|
| `$@` | the target |
| `$<` | the first dependency |
| `$^` | all dependencies |
| `%` | the same part of a name on both sides |
| `$(NAME)` | the value of a variable |

`%.o: %.c` says how to make any object file from a source file with the same name.

What about the headers? Writing them by hand for each file is forgotten sooner or later. Then a changed header does not trigger a new build, and the program consists of parts with different ideas of a struct. This gives the strangest crashes. The options `-MMD -MP` make the compiler write a small `.d` file with the headers that were really used. The line `-include ...` reads these files. The minus sign says that it is no error if they do not exist yet.

`.PHONY` marks targets that are not files. Without it, `make clean` would do nothing if a file named `clean` existed.

### Using it

```bash
make
make -j4
make clean
make CFLAGS="-std=c17 -O2 -DNDEBUG"
make -n
```

`-j4` runs up to 4 commands at the same time. Variables on the command line replace those in the file. `-n` prints the commands without running them, which is the best way to understand an unknown Makefile. After you change options, run `make clean`, because `make` looks only at file times and not at the options.

### Builds for different purposes

| Build | Options |
|---|---|
| daily work | `-g -O0 -Wall -Wextra` |
| tests | `-g -O1 -fsanitize=address,undefined` |
| release | `-O2 -DNDEBUG`, often also `-g` with the symbols stored apart |

Keep them in separate directories. Object files from a normal build and a sanitizer build must not be mixed.

### Beyond make

For larger projects, and for those that must also build on Windows, people use CMake or Meson. They read a description of the project and create files for `make` or for Ninja, a faster tool of the same kind. The ideas are the same: targets, dependencies and commands. For a small project on Linux, a Makefile of 20 lines is enough.

### Exercise

You change `stock.h` and run `make`. Only `stock.o` is built again, and the program crashes. What is wrong with the Makefile, and how do you repair it for good?

### Solution

The rule for `main.o` does not name `stock.h`, so `make` does not know that `main.o` is outdated. `main.c` was compiled with the old version of the header, for example with an old struct layout, and the two parts no longer fit. Quick repair: `make clean` and build again. Real repair: add `-MMD -MP` to the options and include the `.d` files. Then the compiler itself keeps the list of headers up to date.

### Key points

- A rule has a target, its dependencies and commands that start with a tab.
- `make` compares file times and runs only what is needed.
- `$@` is the target, `$<` the first dependency and `$^` all of them.
- Let the compiler write the header dependencies with `-MMD -MP`.
- Mark targets that are not files with `.PHONY`.

### Questions

Question: How does make decide what to build?
Answer: It follows the dependencies from the requested target. A target is built if it does not exist or if any of its dependencies has a newer modification time. It does this from the bottom up, so a changed source file leads to a new object file and then to a new program.

Question: Why are missing header dependencies in a Makefile dangerous?
Answer: When the header changes, files that include it are not compiled again. The program is then linked from parts that disagree about struct layouts or function parameters. This gives crashes that vanish after a clean build. Generated dependency files prevent it.

Question: What does .PHONY mean?
Answer: It declares that a target is a name for a set of commands and not a file. make then always runs the commands. Without it, a file with the same name, such as clean, would make the target look up to date.
