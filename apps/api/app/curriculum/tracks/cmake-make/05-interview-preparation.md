---
title: Interview preparation
level: advanced
---

## How build tools are asked and what to answer
In interviews for C and C++, embedded systems, games or infrastructure, build questions are a quick way to see experience. Someone who has only used the run button cannot answer them. In other jobs, Make appears as "what is this file in our repository?" This lesson orders the subject and gives you short, exact answers.

### What they look for

| Question | Behind it |
|---|---|
| "What happens between source code and program?" | do you know compiling and linking? |
| "What does `undefined reference` mean?" | have you repaired real builds? |
| "How does Make know what to build?" | do you understand the dependency graph? |
| "PUBLIC, PRIVATE, INTERFACE?" | do you know modern CMake? |
| "How do you handle libraries?" | have you worked in a team or alone? |
| "The build is slow. What do you do?" | do you measure before you act? |

### One idea, three tools

A good way to show understanding is to explain what all build tools share: **a graph of files, and the rule that a step runs only if something it depends on has changed.** Then you name the differences:

| Tool | How it is described | How it finds changes |
|---|---|---|
| Make | rules by hand in a Makefile | time of the files |
| Ninja | files written by a generator | times, and also the command itself |
| CMake | targets with their requirements | does not build, it generates for others |
| tools such as Bazel | targets, each step in a closed box | hash of the content |

The last kind compares content and not times, and isolates each step, so results can be shared between machines. It costs much more effort to introduce. If you have not used it, say that you know the idea only.

### Short answers to have ready

- **Compile or link error?** With a file and line, it is compiling. With a name and `ld`, it is linking.
- **`:=` and `=`** in Make: now, and at each use.
- **`$@`, `$<`, `$^`**: target, first prerequisite, all prerequisites.
- **Header changed, strange crash**: dependencies are missing, use `-MMD -MP`.
- **Works with one job, fails with eight**: a missing dependency, not a problem of `-j`.
- **Configure and build**: the first writes build files, and the second compiles.
- **Why a separate build folder**: clean source, several configurations, easy to delete.
- **PRIVATE, PUBLIC, INTERFACE**: for me, for me and my users, only for my users.
- **No build type given**: no optimization with Make and Ninja.
- **A changed option has no effect**: the cache.

### Tell a story

"Tell me about a build problem you solved." Prepare one, with four parts:

> Our nightly build failed about once a week, and people simply started it again. I saw that the missing file was always the same generated header. The rule for the object files did not name it, so with eight jobs the order was luck. I added the dependency, and I ran the build fifty times with random job numbers to prove it. Since then it has not failed for this reason.

Problem, observation, cause, and proof. It is a small story, and it shows more than ten definitions. If you have none, make one: take an open project of moderate size, build it, change a header, and look at what is compiled.

### If you are asked for a file at the whiteboard

They may say: "Write a Makefile for these three files." Write the small, right version first: variables, link rule, pattern rule, `clean` with `.PHONY`. Then say what you would add: `-MMD -MP`, a build folder, `-Wall`. Say aloud that the recipe begins with a tab.

For CMake, begin with the four lines that every project has, then a library, a program and a test that both use it. Avoid `include_directories`, `CMAKE_CXX_FLAGS` and `file(GLOB ...)`. If they ask about the last one: it collects files with a pattern at the configure step, so a new file is not noticed until CMake runs again. `CONFIGURE_DEPENDS` makes it check at each build, but the authors of CMake still advise writing the names.

### Exercise

Write, without looking anything up, a Makefile for `main.c`, `cart.c` and `cart.h` that has all points of the paragraph above. Then test it: change the header, and see whether both files are compiled.

### Solution

```bash
echo 'int total(int a, int b);' > cart.h
echo '#include "cart.h"
int total(int a, int b) { return a * b; }' > cart.c
echo '#include "cart.h"
int main(void) { return total(2, 3) != 6; }' > main.c

cat > Makefile <<'END'
CFLAGS := -Wall -Wextra -MMD -MP
OBJS := main.o cart.o

shop: $(OBJS)
	$(CC) $^ -o $@

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

.PHONY: clean
clean:
	rm -f shop $(OBJS) $(OBJS:.o=.d)

-include $(OBJS:.o=.d)
END
make -s && ./shop && echo "works"
touch cart.h
make -n | grep -c -- "-c"
```

Output:
```text
works
2
```

`make -n` shows what would run, and the last line counts the compile commands. Both files depend on the header, so the answer is 2.

### Key points

- All build tools use a graph and run a step only if its inputs changed.
- Make compares times, Ninja also commands, and some newer tools compare content.
- Prepare one story with problem, observation, cause and proof.
- At the whiteboard, write the small right version first, then name the improvements.

### Questions

Question: What happens from `main.cpp` to a running program?
Answer: The preprocessor inserts the headers and replaces macros, the compiler translates each source file into an object file, and the linker joins the objects and libraries and connects the names. At the start, the system loads the program and its shared libraries. Build tools decide which of these steps are needed after a change.

Question: How does Make decide what to rebuild, and what are the limits of this method?
Answer: It compares the times of files along the dependency graph and runs a recipe if the target is missing or older than a prerequisite. It does not see changed options, content that is the same with a new time, or dependencies that nobody wrote down.

Question: Why do many projects use CMake together with Ninja?
Answer: CMake describes the project in a way that works on many systems and finds compilers and libraries. Ninja only runs steps, but it is very fast at finding out what to do and works in parallel by default. Each does one thing well.

Question: Should you use `file(GLOB ...)` for source files?
Answer: I prefer to write the names. With a pattern, a new or deleted file is seen only when CMake configures again, so a colleague who pulls the change may get strange linker errors. `CONFIGURE_DEPENDS` reduces the problem at the cost of a check at each build.

## Build problems step by step
Each case here is a situation from work, in the form in which it is asked: "This happens. What do you do?" Answer aloud, then compare. Name the observation, what it rules out, and the next check.

### Case 1: undefined reference

```text
/usr/bin/ld: report.o: in function `make_report':
report.cpp:14: undefined reference to `format_date(int)'
```

All files compiled, so the declaration exists. The definition is missing at link time. Check in this order:

1. Is there a definition at all, with **exactly** these arguments? `format_date(long)` is another function in C++.
2. Is its source file part of a target, and does `report` link to this target?
3. With static libraries by hand: does the library stand **after** the object that needs it?
4. Is it a C function, called from C++? Then the declaration needs `extern "C"`, because C++ changes the names of functions to include their arguments.

`nm -C libdate.a | grep format_date` shows whether the library holds it: `T` means defined and `U` means needed.

### Case 2: "It builds on my machine only"

A new colleague gets `money/money.h: No such file or directory`. On your computer the header lies in `/usr/local/include`, from an installation that you did by hand last year. The project never said that it needs it. The repair is `find_package(Money REQUIRED)`, so that a missing library gives a clear message at configuration, and a note or a package file that says where it comes from. A build in a fresh container shows such hidden conditions at once, and the build server should do one for each change.

### Case 3: the old value

"I changed the default of an option from OFF to ON in `CMakeLists.txt`, and nothing happens."

`option` sets the default only if the cache has no value yet, and yours has one from the first run. `cmake -L build` shows it. Set it with `-D`, or use a fresh folder. For your colleagues the same is true, so a changed default does not reach them by itself. If it is important, say it in the message to the team.

### Case 4: red in release only

"The tests pass in debug and fail in release." The build type changes three things: optimization, `NDEBUG`, and debug information. So think of:

- code with an effect inside `assert`: `assert(queue.pop())` is **not run** in release,
- a variable without a first value, which happens to be zero in debug,
- access outside of memory, or other undefined behavior, which the optimizer treats differently.

Run the debug build with address and undefined sanitizers. They usually name the line. Then build `RelWithDebInfo` to debug with optimization. "The compiler has a bug" is the last explanation, not the first.

### Case 5: everything is always rebuilt

You change nothing, and still 300 files are compiled. With Make, `make --debug=b`, and with Ninja, `ninja -d explain` tell the reason. Usual ones:

- a header with the build time or commit is written anew at each build, and all files include it: write it only if its content changed, and include it in one `.cpp` file only,
- a custom command names an `OUTPUT` that it does not create,
- a build in a container copies the source each time and gives all files a new time.

### Case 6: moving an old project

"We have 40 handwritten Makefiles and want CMake." A good plan is slow on purpose:

1. Write down what is built today: programs, options, special steps. The output of `make -n` helps.
2. Begin with a library that does not depend on others. Build it with both systems for some time.
3. Go up the graph, one target after the other, with `target_` commands and without global options.
4. Let the build server run both, and compare the test results.
5. Remove the Makefiles when nobody needs them any more.

Say what the move is for: Windows support, IDE support, libraries, speed. If there is no reason, do not do it.

### Exercise

A shared library is found when you build, but the program ends with this message: `error while loading shared libraries: libmoney.so.2: cannot open shared object file`. Explain it, and name two repairs.

### Solution

Linking and starting are two moments. At link time, the linker found the library in the folder that CMake gave it. At the start, the **loader** of the system searches in its own places, and the folder is not one of them. `ldd ./shop` shows `not found` beside the library.

Repairs: install the library into a folder that the loader knows, and on Linux run `ldconfig`. Or write the place into the program, as a **run path**: in CMake, for installed programs, `set_target_properties(shop PROPERTIES INSTALL_RPATH "$ORIGIN/../lib")`, where `$ORIGIN` is the folder of the program. In the build folder, CMake sets a run path by itself, and this is why it works there and fails after the installation. The variable `LD_LIBRARY_PATH` helps for a quick test but is not a lasting solution. Or link statically, and the question does not arise.

### Key points

- `undefined reference`: exact signature, missing source or link, order, `extern "C"`.
- A build in a clean container shows what the project forgot to say.
- Failures only in release point to `assert` with effects, missing initial values or undefined behavior.
- Finding a library when linking and finding it when starting are two different things.

### Questions

Question: You get `undefined reference` to a function that you can see in the source. How is that possible?
Answer: The source file may not be part of the target, or the target that has it is not linked. In C++, the signature may differ in an argument or in `const`, or it is a C function without `extern "C"`. I look at the object or library with `nm -C` to see which names are really there.

Question: The program works in debug and crashes in release. What are your first steps?
Answer: I suspect undefined behavior or code inside `assert`. I run the debug build with the address and undefined sanitizers, since they find most of these errors with a line number. Then I use a build with optimization and debug information to look at the crash.

Question: Your team's incremental build compiles everything after each commit. What could be the reason?
Answer: Often a generated header with the commit id or the time, which all files include. I ask Ninja with `-d explain`. The repair is to write the file only when its content changes, and to put the value into one source file behind a function.

Question: How would you move a large project from Make to CMake?
Answer: Step by step along the dependency graph, starting with a library that needs no others, with both systems running side by side on the build server. I use targets with their own requirements from the beginning and do not copy global options. First I would ask what we want to gain, so that we can see whether it was worth it.
