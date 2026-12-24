---
title: Make in practice
level: intermediate
---

## Header dependencies, file lists and build folders
A program crashes in a strange way after you added a field to a struct. You search for two hours. Then you run `make clean` and `make`, and everything works. The cause was the Makefile. This lesson repairs that for good and turns the small example into a form that carries real projects.

### The bug

With the pattern rule `%.o: %.c`, Make knows that `main.o` depends on `main.c`. It does **not** know that `main.c` includes `cart.h`. When you change the struct in the header, `main.o` is not compiled again and still uses the old layout, while `cart.o` uses the new one. Two parts of a program disagree about where the data lies.

Writing headers by hand into each rule does not work for long, because everybody forgets one. The compiler reads the headers anyway, so let it write the list:

```bash
mkdir demo && cd demo
echo 'struct item { int price; };' > cart.h
echo '#include "cart.h"
int main(void) { struct item i = {0}; return i.price; }' > main.c

cat > Makefile <<'END'
CFLAGS := -Wall -MMD -MP
OBJS := main.o

shop: $(OBJS)
	$(CC) $^ -o $@

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

-include $(OBJS:.o=.d)
END
make -s
cat main.d
touch cart.h
make
```

Output:
```text
main.o: main.c cart.h
cart.h:
cc -Wall -MMD -MP -c main.c -o main.o
cc main.o -o shop
```

- `-MMD` lets the compiler write a file `main.d` beside each object, in the form of a Make rule, with all headers of your project. `-MD` would list system headers as well.
- `-MP` adds an empty rule for each header, `cart.h:`. Without it, Make would stop when you delete a header, because the old list still names it.
- `$(OBJS:.o=.d)` turns each `.o` at the end into `.d`.
- `-include` reads these files. The minus sign says: no error if they are not there yet, as in the first build. At that time everything is compiled anyway.

These four lines belong in every Makefile for C or C++.

### Lists of files

| Function | Result |
|---|---|
| `$(wildcard src/*.c)` | all existing files with this pattern |
| `$(patsubst src/%.c,build/%.o,$(SRCS))` | change the form of each word |
| `$(SRCS:.c=.o)` | short form for the ending |
| `$(notdir src/a.c)`, `$(dir src/a.c)` | `a.c`, `src/` |
| `$(filter-out src/old.c,$(SRCS))` | without these words |
| `$(shell git describe)` | the output of a command |

`$(wildcard ...)` saves you from naming each file. The price is that a forgotten test file is built too, and a deleted one disappears silently. Both ways are in use.

### A separate build folder

Keep generated files out of the source folder. Then `clean` is simple, and several kinds of builds can exist side by side.

```bash
mkdir -p src
echo 'int total(int a, int b) { return a * b; }' > src/cart.c
echo '#include <stdio.h>
int total(int a, int b);
int main(void) { printf("%d\n", total(6, 7)); return 0; }' > src/main.c

cat > Makefile <<'END'
BUILD := build
SRCS := $(sort $(wildcard src/*.c))
OBJS := $(patsubst src/%.c,$(BUILD)/%.o,$(SRCS))
CFLAGS := -Wall -O2 -MMD -MP

$(BUILD)/shop: $(OBJS)
	$(CC) $^ -o $@

$(BUILD)/%.o: src/%.c | $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD):
	mkdir -p $@

.PHONY: clean
clean:
	rm -rf $(BUILD)

-include $(OBJS:.o=.d)
END
make
./build/shop
```

Output:
```text
mkdir -p build
cc -Wall -O2 -MMD -MP -c src/cart.c -o build/cart.o
cc -Wall -O2 -MMD -MP -c src/main.c -o build/main.o
cc build/cart.o build/main.o -o build/shop
42
```

The bar `|` is new. What stands behind it is an **order-only** prerequisite: it must exist before, but its time does not count. The time of a folder changes whenever a file is added to it. As a normal prerequisite, it would cause a new build of all objects again and again.

### When flags change

You build with `-O2`, then with `make CFLAGS="-g"`, and Make says that all is up to date. It does not compare flags, only times. Use a folder for each kind of build, such as `BUILD := build/$(MODE)`, or make everything depend on the Makefile itself. Tools such as Ninja, which you will meet with CMake, compare the command as well.

### Exercise

In the project above, add a header `src/cart.h` with the declaration of `total`, and include it in both files. Which changes does the Makefile need?

### Solution

None. The pattern rule covers both source files, and `-MMD` writes the new header into both `.d` files at the next build. From then on, a change in `cart.h` compiles both again. That is the test for a good Makefile: adding a file is not an occasion to change it. Only if the header were in another folder, such as `include`, would you add `-Iinclude` to `CPPFLAGS` and use this variable in the compile rule.

### Key points

- Missing header dependencies lead to programs whose parts do not fit together.
- `-MMD -MP` and `-include $(OBJS:.o=.d)` let the compiler write the dependencies.
- Put results into a build folder, with the folder as an order-only prerequisite after `|`.
- Make does not notice changed flags, so use one folder for each configuration.

### Questions

Question: A program crashes after you added a field to a struct in a header, but a clean build works. What is missing in the Makefile?
Answer: The object files do not depend on the header, so some were not compiled again and use the old layout. The compiler should write dependency files with `-MMD -MP`, and the Makefile includes them.

Question: What is an order-only prerequisite, and when do you need one?
Answer: It stands after a `|` and must exist before the recipe runs, but a newer time does not trigger a rebuild. It is needed for folders, because their time changes with every file that is created in them.

Question: Why is there a minus sign before `include`?
Answer: On the first build, the dependency files do not exist yet. The minus sign tells Make to go on without an error. All objects are built then anyway, and this creates the files for the next time.

## Make as a menu for project commands
Many repositories without a line of C have a Makefile. There it is a menu: `make test`, `make lint`, `make deploy`. It is on most machines, everybody knows how to start it, and it shows what the project can do. This use has its own rules and traps.

### A typical file

```makefile
SHELL := bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := help
PORT ?= 8000

.PHONY: help setup lint test serve

help: ## Show this list
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | sort | \
	  awk -F ':.*## ' '{printf "%-10s %s\n", $$1, $$2}'

setup: .venv ## Install everything

.venv: requirements.txt
	python3 -m venv .venv
	.venv/bin/pip install -r requirements.txt
	touch .venv

lint: setup ## Check the code
	.venv/bin/ruff check .

test: setup ## Run the tests
	.venv/bin/python -m pytest -q $(ARGS)

serve: setup ## Start the server on PORT
	.venv/bin/python -m app --port $(PORT)
```

- `help` reads the Makefile itself and prints each target with the comment after `##`. As the default goal, it answers a plain `make`.
- `.venv` is a **real** target: the folder is made again only if `requirements.txt` is newer. `touch` sets its time after the installation. So `make test` is quick when nothing changed.
- `PORT ?= 8000` can be changed with `make serve PORT=9000`, or by an environment variable.
- `$(ARGS)` passes options on: `make test ARGS="-k cart -x"`. You cannot write them directly behind the target, since Make would read them itself.

### Each line is a new shell

This is the trap that everyone meets:

```bash
mkdir -p project/docs && cd project
cat > Makefile <<'END'
wrong:
	@cd docs
	@basename "$$PWD"

right:
	@cd docs && basename "$$PWD"
END
make wrong
make right
```

Output:
```text
project
docs
```

Make starts a **new shell for every line** of a recipe. The `cd` in the first line is forgotten in the second. Join lines that belong together with `&&` and a backslash at the line end. The same is true for variables and for `source`. The setting `.ONESHELL:` runs a whole recipe in one shell, but the old version of Make that comes with macOS does not know it.

### Which shell?

By default, Make uses `/bin/sh`, not your Bash or Zsh. So `[[ ... ]]` and `pipefail` may be missing. The two lines `SHELL` and `.SHELLFLAGS` at the top select Bash and strict options. Without `pipefail`, a recipe such as `run-tests | tee log.txt` counts as a success even if the tests fail.

### Versions of Make

macOS has GNU Make 3.81 from 2006. It lacks some newer features. BSD systems have another Make under this name, and the GNU one is called `gmake` there. For a shared menu, use only simple features, or say in the README which version is needed. On Windows, Make is not there by default, so teams use WSL or another tool.

### When not to use Make

| Situation | Better |
|---|---|
| the ecosystem has its own scripts (`npm run`, Gradle, Cargo) | those |
| long recipes with loops and conditions | a script file, called by a short target |
| only commands, no files, many arguments | a modern command runner such as `just`, or scripts |
| large C++ project on several systems | CMake |

Keep recipes to a few lines. A Makefile with fifty lines of shell in it is hard to read and to test, because it is two languages in one file.

> Do not hide dangerous things behind friendly names. If `make deploy` goes to production, let it ask, or demand a variable: `make deploy TARGET=production`.

### Checking inputs

```makefile
deploy: ## Deploy to TARGET
	@test -n "$(TARGET)" || { echo "set TARGET=test or production"; exit 1; }
	./scripts/deploy.sh "$(TARGET)"
```

`test -n` succeeds if the text is not empty. Otherwise the message is printed, and `exit 1` makes the target fail.

### Exercise

Write a Makefile with a target `greet` that prints `Hello, NAME`, with `World` as the default, and prints an error if `NAME` is set to an empty text.

### Solution

```bash
cat > Makefile <<'END'
NAME ?= World

.PHONY: greet
greet:
	@test -n "$(NAME)" || { echo "NAME must not be empty"; exit 1; }
	@echo "Hello, $(NAME)"
END
make greet
make greet NAME=Ana
make -s greet NAME= 2> /dev/null || echo "failed"
```

Output:
```text
Hello, World
Hello, Ana
NAME must not be empty
failed
```

`NAME=` on the command line sets an empty value, and it wins over `?=`. Make ends with a failure status, so a script that calls it notices.

### Key points

- A Makefile can be the menu of a project, with a `help` target that documents itself.
- Each recipe line runs in a new shell, so join `cd` and the next command with `&&`.
- Set `SHELL` and strict options if recipes contain pipes.
- Keep recipes short and move longer logic into scripts.

### Questions

Question: A recipe has `cd frontend` in one line and `npm install` in the next, and the packages land in the wrong folder. Why?
Answer: Each line of a recipe runs in its own shell, so the change of folder ends with the first line. The commands must be joined: `cd frontend && npm install`. `npm --prefix frontend install` avoids the change of folder.

Question: Why do projects in Python or JavaScript use a Makefile?
Answer: As one well-known entry to all commands. A new person types `make` and sees what exists, and the build server calls the same targets. It also skips steps when files are unchanged. If the ecosystem's own scripts are enough, a Makefile is one more layer without use.

Question: `make test` reports success, although the tests failed. The recipe is `run-tests | tee log.txt`. What is wrong?
Answer: The status of a pipeline is the one of its last command, and `tee` succeeded. I set Bash as the shell with `pipefail` in `.SHELLFLAGS`, so that the failure of the first command counts.

## Finding faults in a Makefile and building in parallel
Make does not say much. When it builds too much, too little, or fails only sometimes, you need to ask it the right questions.

### Asking Make

| Command | Answers |
|---|---|
| `make -n` | what would you run? |
| `make --trace` | which rule runs, and why? (version 4.0 and later) |
| `make --debug=b` | which prerequisite is newer? |
| `make -p` | all variables and rules, also built-in ones |
| `make -r` | how does it behave without built-in rules? |
| `make --warn-undefined-variables` | where do I read a variable that is not set? |

To look at one variable, print it while the file is read:

```bash
cat > Makefile <<'END'
SRCS := $(wildcard src/*.c)
$(info SRCS is [$(SRCS)])

all:
	@echo "target: $@"
END
make
```

Output:
```text
SRCS is []
target: all
```

The brackets show that the list is empty: the folder is missing or has another name. `$(warning text)` also prints the line number, and `$(error text)` stops. Many "it does nothing" problems are an empty list.

### Messages and their causes

| Message | Cause |
|---|---|
| `missing separator` | spaces in place of a tab |
| `No rule to make target 'x.h', needed by 'main.o'` | the file does not exist: spelling, or an old `.d` file |
| `Nothing to be done for 'all'` | the target has no recipe, or everything is current |
| `'test' is up to date` | a file or folder with this name exists: use `.PHONY` |
| `Circular x <- y dependency dropped` | two targets need each other |
| `Error 1` at the end | the command failed, and its message is **above** |

The last line of Make's output is seldom the interesting one. Go up to the first error. With `-j`, the outputs of several commands are mixed. `make -j8 -O` (from version 4.0) keeps the text of each command together.

### Half-written files

If a recipe such as `generate > data.c` fails in the middle, a broken `data.c` stays behind. It is newer than its sources, so the next `make` believes that it is fine. Put this line in the file, and Make deletes the target of a failed recipe:

```makefile
.DELETE_ON_ERROR:
```

### Parallel builds

`make -j8` runs up to eight recipes at once. A plain `-j` without a number has no limit and can bring a machine down. A usual choice is the number of processor cores, from `nproc` on Linux or `sysctl -n hw.ncpu` on macOS.

Make may run rules in **any order that the prerequisites allow**. If your rules leave out a dependency, a build with one job works by luck, because the files happen to be made in the order of the list. With `-j`, it fails now and then. Look at this:

```makefile
app: version.h main.o
	$(CC) main.o -o $@

version.h: VERSION
	echo "#define VERSION \"$$(cat VERSION)\"" > $@

main.o: main.c
	$(CC) -c $< -o $@
```

With one job, `version.h` is made first, because it stands first. With several, `main.o` starts at the same time and does not find the header. The repair is the truth: `main.o: main.c version.h`. Going back to one job hides the error.

A second kind of fault is a rule that makes two files. If you write `a.c b.c: grammar.y` with a recipe that creates both, Make sees two separate targets and may run the recipe twice at once. From version 4.3, `a.c b.c &: grammar.y` says that one run makes both.

### Make that calls Make

Large old projects often have a Makefile in each folder, and the top one starts them:

```makefile
.PHONY: lib app
lib:
	$(MAKE) -C lib
app: lib
	$(MAKE) -C app
```

Use `$(MAKE)` and not `make`, so that options such as `-j` and `-n` are passed on and the jobs share one limit. The weak point is that no process sees the whole graph. The line `app: lib` must be written by hand, and `lib` runs every time. One graph for the project, by including the parts with `include`, is more exact. CMake with Ninja always works this way.

### Exercise

This Makefile sometimes fails with `make -j4` with the message that `out/a.txt` cannot be created. Find the reason and repair it.

```makefile
all: out out/a.txt out/b.txt
out:
	mkdir out
out/%.txt:
	echo $* > $@
```

### Solution

```bash
cat > Makefile <<'END'
.PHONY: all
all: out/a.txt out/b.txt

out:
	@mkdir -p out

out/%.txt: | out
	@echo $* > $@
END
make -j4
cat out/a.txt out/b.txt
```

Output:
```text
a
b
```

In the original, `all` needs the folder and the files, but nothing says that the files need the **folder first**. With one job the order of the list helps. Now each file has the folder as an order-only prerequisite. The folder no longer has to be in the list of `all`.

### Key points

- `make -n`, `--trace` and `--debug=b` show what runs and why, and `$(info ...)` prints variables.
- Read the first error, not the last line.
- A build that fails only with `-j` has a missing dependency. State it, do not reduce the jobs.
- `.DELETE_ON_ERROR:` prevents half-written files from counting as finished.

### Questions

Question: A build works with plain `make` but fails now and then with `make -j8`. What does that tell you?
Answer: The rules do not name every real dependency, and the order was only luck with one job. I look for the file that is missing in the error, find who makes it, and add it as a prerequisite. Two rules that write the same file are another possible cause.

Question: Make rebuilds a file every time, although nothing changed. How do you find out why?
Answer: `make --debug=b` or `--trace` names the reason. Typical ones are a recipe that does not create the file with the name of the target, a phony target as a prerequisite, or a folder as a normal prerequisite whose time changes.

Question: What is the problem with recursive Make?
Answer: Each folder is built by its own process, which sees only its part of the graph. Dependencies between folders must be written by hand as an order and are often wrong or too strict, so builds are slow or incomplete. A single graph avoids this.

Question: Why should a Makefile contain `.DELETE_ON_ERROR:`?
Answer: If a command fails after it has begun to write its target, the broken file is newer than its sources, and the next run takes it as finished. With this line, Make deletes the target when its recipe fails, so it is made again.
