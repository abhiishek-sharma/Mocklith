---
title: From source files to a first Makefile
level: basic
---

## What compiling and linking do
A C or C++ program starts as text in many files, and it ends as one file that the machine can run. Build tools such as Make and CMake only organize this way. If you know the steps, their rules and their error messages become clear.

### Two steps

```text
main.c  --compile-->  main.o  \
                               link -->  shop
cart.c  --compile-->  cart.o  /
```

1. The **compiler** translates each source file on its own into an **object file**, `.o` (on Windows `.obj`). It holds machine code, but calls to functions from other files are still open places with a name.
2. The **linker** joins the object files and libraries, and connects each open name with the place where it is defined. The result is the program.

Before the compiler proper, the **preprocessor** replaces each `#include` with the text of that file. A **header**, such as `cart.h`, holds the declarations: "there is a function `total` that takes these arguments". So `main.c` can call it without seeing its code.

### By hand

```bash
cat > cart.h <<'END'
int total(int price, int count);
END
cat > cart.c <<'END'
#include "cart.h"
int total(int price, int count) { return price * count; }
END
cat > main.c <<'END'
#include <stdio.h>
#include "cart.h"
int main(void) { printf("%d\n", total(250, 4)); return 0; }
END
cc -Wall -c main.c -o main.o
cc -Wall -c cart.c -o cart.o
cc main.o cart.o -o shop
./shop
```

Output:
```text
1000
```

`cc` is the usual name for the C compiler of the system, which is `gcc` or `clang`. For C++, it is `c++` or `g++`.

| Option | Meaning |
|---|---|
| `-c` | only compile, do not link |
| `-o name` | name of the result |
| `-Wall -Wextra` | switch on useful warnings |
| `-g` | add information for the debugger |
| `-O2` | make the code fast |
| `-Iinclude` | look for headers in the folder `include` too |
| `-DNAME=1` | define a macro |
| `-Llib` | look for libraries in the folder `lib` |
| `-lm` | link the library `libm` |

`-L` and `-l` belong to linking, `-o` to both steps, and the others to compiling.

### Why two steps?

You could write `cc main.c cart.c -o shop`. With two files that is fine. With two thousand, each change would mean hours. With object files you compile only what changed and link again. This is the whole reason for build tools: they decide **what is out of date**.

### Two kinds of errors

Knowing which step complains saves much time.

```text
main.c:3:33: error: implicit declaration of function 'totl'
```

This is the **compiler**. It names file and line. Something in this file is wrong, or a header is missing.

```text
/usr/bin/ld: main.o: in function `main':
main.c:(.text+0x13): undefined reference to `total'
collect2: error: ld returned 1 exit status
```

This is the **linker**, `ld`. `undefined reference` means: a file calls `total`, and none of the files given to the linker defines it. The source is fine. You forgot an object file or a library. The opposite, `multiple definition of 'total'`, means that two object files define it, often because a function was written into a header.

### Libraries

A **static library**, `.a` or `.lib`, is a box of object files. The linker copies what it needs into the program. A **shared library**, `.so`, `.dylib` or `.dll`, stays a separate file that is loaded when the program starts. The program is smaller, and several programs share the library, but the file must be there on the user's machine. `ldd shop` on Linux and `otool -L shop` on macOS list what a program needs.

```bash
ar rcs libcart.a cart.o
cc main.o -L. -lcart -o shop
```

`-lcart` stands for a file `libcart.a` or `libcart.so`. With static libraries, **order matters** for many linkers: a library must come after the objects that use it.

### Exercise

Build the example above, but leave `cart.o` out of the link command. Which message do you get, and from which step? Show it with a command that prints only the important word.

### Solution

```bash
echo 'int total(int a, int b);
int main(void) { return total(1, 2); }' > main.c
cc -c main.c -o main.o && echo "compiled"
cc main.o -o shop 2>&1 | grep -o "undefined reference" | head -n 1
```

Output:
```text
compiled
undefined reference
```

Compiling succeeds, since the declaration is enough. The linker fails, because no file defines `total`. On macOS the words are "Undefined symbols".

### Key points

- Compiling turns each source file into an object file, and linking joins them into a program.
- Headers hold declarations, and `#include` copies their text into the file.
- `undefined reference` is a linker error: an object file or library is missing.
- Object files exist so that only changed files are compiled again.

### Questions

Question: What is the difference between a compiler error and a linker error?
Answer: A compiler error concerns one source file, such as a wrong type or a missing declaration, and names a line. A linker error comes after all files compiled and concerns names between files: `undefined reference` when no definition is found, or `multiple definition` when there are two.

Question: You get `undefined reference to sqrt`, although you included `math.h`. Why?
Answer: The header only declares the function. Its code is in the math library, which on many systems must be linked with `-lm`. The option goes after the files that use it.

Question: What is the difference between a static and a shared library?
Answer: Code from a static library is copied into the program at link time, so the program is larger and needs no extra file. A shared library is loaded at run time, so it can be updated and shared, but it must be present in a fitting version.

Question: Why should a normal function not be defined in a header?
Answer: Each source file that includes the header would get its own definition, and the linker reports multiple definitions. The header should hold the declaration only, or the function must be `static inline` in C or `inline` in C++.

## Rules, targets and what Make rebuilds
You could write the three commands into a script. It would work, and it would compile everything each time. **Make** does better: you describe which file is made from which, and it runs only what is needed. It is from the 1970s, it is on nearly every Unix system, and the idea behind it is in all later build tools.

### A rule

```makefile
target: prerequisites
	recipe
```

"To make the **target**, these **prerequisites** must be there and up to date, and then run this **recipe**." The recipe line must begin with a **tab** character, not with spaces. This is the most common beginner's error, and the message is `missing separator`. Set your editor to keep tabs in Makefiles.

### A first Makefile

```bash
echo 'int total(int price, int count);' > cart.h
echo '#include "cart.h"
int total(int price, int count) { return price * count; }' > cart.c
echo '#include "cart.h"
int main(void) { return total(1, 2) != 2; }' > main.c

cat > Makefile <<'END'
shop: main.o cart.o
	cc main.o cart.o -o shop

main.o: main.c cart.h
	cc -c main.c

cart.o: cart.c cart.h
	cc -c cart.c

.PHONY: clean
clean:
	rm -f shop *.o
END

make
echo "--- again"
make
echo "--- after a change in cart.c"
touch cart.c
make
```

Output:
```text
cc -c main.c
cc -c cart.c
cc main.o cart.o -o shop
--- again
make: 'shop' is up to date.
--- after a change in cart.c
cc -c cart.c
cc main.o cart.o -o shop
```

`make` alone builds the **first** target of the file. `make cart.o` or `make clean` builds the one you name. Make prints each command before it runs it.

### How it decides

Make reads all rules and draws a **graph**: `shop` needs `main.o` and `cart.o`, and those need the sources. Then it goes through the graph from the leaves up. For each target it asks:

1. Does the file exist? If not, run the recipe.
2. Is a prerequisite **newer** than the target? If so, run the recipe.
3. Otherwise do nothing.

It compares only the **time** of the last change, not the content. That is why `touch`, which sets the time to now, causes a build. In the example, `cart.o` is made again and is then newer than `shop`, so the program is linked again. `main.o` stays.

Two consequences:

- If a prerequisite is missing in the rule, Make does not know about it, and you get an old result. A later lesson solves this for headers.
- If the clock of the machine is wrong, or files come from another machine, the times can mislead. `make -B` builds everything regardless.

### Targets that are not files

`clean` creates no file with that name. It is a command with a name. If a file called `clean` ever appears in the folder, Make thinks that the target exists and does nothing. `.PHONY: clean` tells it that this target is not a file, so the recipe always runs. Do this for `all`, `test`, `install` and similar names.

By convention, `all` is the first target and builds everything:

```makefile
.PHONY: all
all: shop report
```

### Useful options

| Option | Effect |
|---|---|
| `make -n` | show the commands, run nothing |
| `make -j8` | up to eight commands at once |
| `make -B` | build everything |
| `make -k` | go on with other targets after an error |
| `make -C dir` | go into this folder first |
| `make -f file` | use another file |
| `make -s` | do not print the commands |

A recipe stops at the first command that fails, and Make stops with an error. A minus sign before a command ignores its failure, and an `@` hides the printing of the line.

### Exercise

Add a target `run` to the Makefile, which builds the program if needed and starts it. Then predict what `make run` prints directly after `make clean`.

### Solution

```makefile
.PHONY: run
run: shop
	./shop
```

`run` depends on `shop`, so Make first compiles both files, links them, and then starts `./shop`. The four commands appear in this order. At a second `make run`, only `./shop` is shown, because everything is up to date. `run` is phony, so it runs each time.

### Key points

- A rule has a target, prerequisites and a recipe that begins with a tab.
- Make runs a recipe if the target is missing or older than a prerequisite, by file times only.
- `make` builds the first target, and `make name` the one you name.
- Mark targets that are not files as `.PHONY`.

### Questions

Question: You change only `cart.c`. Which commands does Make run, and how does it know?
Answer: It compiles `cart.c` and links the program. `cart.c` is newer than `cart.o`, so that object is made again. Now `cart.o` is newer than the program, so it links. `main.o` is still newer than its own sources, so it stays.

Question: What is `.PHONY` for?
Answer: It says that a target is not a file. Without it, a file that happens to be named `clean` or `test` would make the target look up to date, and the recipe would never run. With it, the recipe runs every time.

Question: Make says `missing separator`. What is wrong?
Answer: Usually a recipe line begins with spaces and not with a tab. An editor that replaces tabs is the common cause. `cat -et Makefile` shows tabs as `^I`, so I can see it.

Question: How does Make differ from a shell script that runs the same commands?
Answer: The script always runs all steps in a fixed order. Make knows which file depends on which, so it runs only what is out of date and can run independent steps in parallel. For a sequence without files, a script is simpler.

## Variables and pattern rules
Our Makefile names each file three times. With thirty files nobody wants to write that. Variables and patterns let you say things once.

### Variables

```makefile
CC := gcc
CFLAGS := -Wall -Wextra -O2
OBJS := main.o cart.o

shop: $(OBJS)
	$(CC) $(OBJS) -o shop
```

A variable is set with a name and read with `$(NAME)`. The usual names are fixed by custom, and Make's own rules use them too:

| Variable | Meaning |
|---|---|
| `CC`, `CXX` | the C and the C++ compiler |
| `CPPFLAGS` | preprocessor options, such as `-I` and `-D` |
| `CFLAGS`, `CXXFLAGS` | compiler options for C and C++ |
| `LDFLAGS` | linker options, such as `-L` |
| `LDLIBS` | libraries, such as `-lm` |

Keep to these names, and users can change them from outside: `make CC=clang CFLAGS="-O0 -g"`. A value on the command line wins over the one in the file.

### Four ways to assign

| Form | Meaning |
|---|---|
| `A := text` | computed once, now |
| `A = text` | computed each time it is used |
| `A ?= text` | only if it has no value yet |
| `A += text` | add to the value |

The difference between the first two matters:

```bash
cat > Makefile <<'END'
NAME = tea
LATE = I like $(NAME)
NOW := I like $(NAME)
NAME = coffee

show:
	@echo "$(LATE)"
	@echo "$(NOW)"
END
make show
```

Output:
```text
I like coffee
I like tea
```

`=` stores the text and looks up `$(NAME)` when it is used, at which point it is coffee. `:=` takes the value at this line. Use `:=` normally, because it is easier to follow, and it does not run a costly command again and again. `?=` is good for defaults that the environment may set.

### Automatic variables

Inside a recipe, Make fills in some short names:

| Variable | Meaning |
|---|---|
| `$@` | the target |
| `$<` | the first prerequisite |
| `$^` | all prerequisites, without doubles |
| `$?` | the prerequisites that are newer than the target |
| `$*` | the part that matched `%` in a pattern |
| `$(@D)` | the folder of the target |

### Pattern rules

A **pattern rule** describes many files at once. `%` stands for the same text on both sides:

```bash
echo 'int main(void) { return 0; }' > main.c
echo 'int total(int a) { return a; }' > cart.c

cat > Makefile <<'END'
CC := cc
CFLAGS := -Wall -O2
OBJS := main.o cart.o

shop: $(OBJS)
	$(CC) $^ -o $@

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@
END
make
```

Output:
```text
cc -Wall -O2 -c main.c -o main.o
cc -Wall -O2 -c cart.c -o cart.o
cc main.o cart.o -o shop
```

For `main.o`, `%` is `main`, so the rule needs `main.c`. `$<` is that file and `$@` is `main.o`. A new source file now means one more word in `OBJS`.

### Built-in rules

Make knows many such rules already. In a folder with only `hello.c` and **no** Makefile, `make hello` runs `cc hello.c -o hello`. This is handy for tests, but in a real project a rule that you wrote yourself is easier to understand. `make -r` switches the built-in ones off.

### The dollar sign

Make uses `$` for its variables. If the **shell** should see one, write `$$`:

```makefile
list:
	@for f in *.c; do echo "file: $$f"; done
```

With a single `$f`, Make would look for a variable named `f`, find nothing, and the shell would print empty names.

### Exercise

You have `a.txt` and `b.txt`. Write a pattern rule that makes `a.up` and `b.up` with the same text in capital letters, and a first target that builds both. Use automatic variables.

### Solution

```bash
echo "one" > a.txt
echo "two" > b.txt

cat > Makefile <<'END'
FILES := a.up b.up

.PHONY: all
all: $(FILES)

%.up: %.txt
	tr a-z A-Z < $< > $@
END
make
cat a.up b.up
```

Output:
```text
tr a-z A-Z < a.txt > a.up
tr a-z A-Z < b.txt > b.up
ONE
TWO
```

Make is not only for C. Any task that makes files from files fits: pictures, documents, data.

### Key points

- Use the customary names `CC`, `CFLAGS`, `LDFLAGS` and `LDLIBS`, so that users can override them.
- `:=` takes the value now, and `=` each time it is used.
- `$@` is the target, `$<` the first prerequisite and `$^` all of them.
- A pattern rule with `%` covers all files of one kind, and the shell's own `$` is written `$$`.

### Questions

Question: What is the difference between `=` and `:=` in Make?
Answer: With `=`, the right side is stored as text and expanded each time the variable is used, so later changes of other variables count. With `:=`, it is expanded once at this line. I prefer `:=`, because it is predictable and a shell call in it runs only once.

Question: What do `$@`, `$<` and `$^` mean?
Answer: `$@` is the target, `$<` the first prerequisite and `$^` all prerequisites. In a pattern rule for object files, `$<` is the source and `$@` the object file. In a link rule, `$^` is the list of objects.

Question: A loop in a recipe prints empty names. Why?
Answer: Make replaces `$f` before the shell sees the line, and there is no Make variable with that name. In a recipe, a dollar sign for the shell is written twice, `$$f`.

Question: How can a user build your project with another compiler without changing the Makefile?
Answer: If the recipes use `$(CC)` and `$(CFLAGS)`, a value on the command line replaces the one in the file: `make CC=clang CFLAGS="-O0 -g"`. That is why these names should not be written directly into the recipes.
