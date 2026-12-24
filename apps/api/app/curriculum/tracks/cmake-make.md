---
title: CMake and Make
group: tools
summary: Build C and C++ projects correctly, from a small Makefile to CMake targets.
aliases: CMake, GNU Make, Makefile, CMakeLists.txt
---

# Basic

## Make rebuilds only what is old
Make reads a `Makefile` with rules. A rule has a target, the files it depends on, and the commands that create it. Make compares file times. If a dependency is newer than the target, or the target does not exist, it runs the commands. Otherwise it does nothing. That saves much time in large C projects, because only changed files are compiled. Command lines must begin with a tab, and spaces give the error "missing separator". Some targets, such as `clean`, are not files. Mark them as `.PHONY`. If you do not and a file named `clean` exists one day, Make thinks the work is already done.

```makefile
app: main.o cart.o
	cc main.o cart.o -o app

main.o: main.c cart.h
	cc -c main.c

cart.o: cart.c cart.h
	cc -c cart.c

.PHONY: clean
clean:
	rm -f app *.o
```

Question: You change only cart.c. Which commands does Make run for the app target, and how does it know?
Answer: It compiles cart.c again and then links the app. The source is newer than cart.o, and the new cart.o is newer than app, while main.o is still newer than its own files.

## CMake writes the build files
CMake does not compile anything itself. You describe your project in `CMakeLists.txt`, and CMake creates files for a real build tool: Makefiles, Ninja files or a Visual Studio project. So one description works on Linux, macOS and Windows. The work has two steps. The configure step finds the compiler and writes the build files. The build step runs the tool. Always build in a separate folder, so generated files never mix with your source. Choices from the first configure, such as the compiler, are stored in `CMakeCache.txt` in that folder. If a change has no effect, the old cached value is often the reason. Delete the build folder and configure again.

```cmake
cmake_minimum_required(VERSION 3.20)
project(shop LANGUAGES CXX)

add_executable(shop main.cpp cart.cpp)
target_compile_features(shop PRIVATE cxx_std_20)

# cmake -S . -B build
# cmake --build build
```

Question: What is the difference between configuring and building with CMake?
Answer: Configuring reads CMakeLists.txt, finds the compiler and writes files for a build tool such as Ninja or Make. Building then runs that tool to compile and link the program.

# Intermediate

## Pattern rules and header dependencies
Writing one rule for each source file does not scale. A pattern rule such as `%.o: %.c` covers all of them. Automatic variables fill in the names: `$@` is the target, `$<` is the first dependency and `$^` is all of them. The hard part is headers. If `main.c` includes `cart.h` and the rule does not say so, a change in the header does not rebuild `main.o`. The program is then made of parts that disagree about a struct, and it may crash in strange ways. Do not list headers by hand. The compiler can write the lists: with `-MMD -MP` it creates a `.d` file beside each object, and the Makefile includes those files.

```makefile
CFLAGS := -Wall -O2 -MMD -MP
OBJS := main.o cart.o

app: $(OBJS)
	$(CC) $^ -o $@

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

-include $(OBJS:.o=.d)
```

Question: A program crashes after you add a field to a struct in a header, but a clean build works. What is missing in the Makefile?
Answer: The object files do not depend on the header, so some were not compiled again and still use the old layout. Let the compiler write dependency files and include them in the Makefile.

## Targets carry their own requirements
In modern CMake you think in targets, which are your libraries and programs. Each target states what it needs, and others that link to it receive those needs. The keyword decides how far a setting travels. `PRIVATE` is only for building the target itself. `INTERFACE` is only for those who use it. `PUBLIC` is both. If a library's public header includes a header from another library, that link must be `PUBLIC`. Otherwise `PRIVATE` is right. Older commands such as `include_directories` and `link_libraries` act on everything that comes after them in the folder. In a large project nobody can then say why a file compiles, or why it stopped, so use the versions that start with `target_`.

```cmake
add_library(cart cart.cpp)
target_include_directories(cart PUBLIC include)
target_link_libraries(cart
  PUBLIC money      # its types appear in cart.h
  PRIVATE sqlite    # used only inside cart.cpp
)

add_executable(shop main.cpp)
target_link_libraries(shop PRIVATE cart)  # also gets include and money
```

Question: How do you decide between PUBLIC and PRIVATE when you link one library to another?
Answer: Look at the public headers. If they use types or headers from the other library, users need it too, so the link is PUBLIC. If only the source files use it, PRIVATE keeps it out of their build.

# Advanced

## Parallel builds reveal missing dependencies
`make -j8` runs up to eight commands at the same time, in any order that the rules allow. If the rules leave out a dependency, a build in one thread may still work by luck, because the needed file happens to be made first. In parallel, it fails sometimes. Typical cases are a generated header that no rule mentions, or two rules that write the same file. The fix is to state the real dependency, not to go back to one job. A folder that must exist is an order-only dependency, written after a `|`, because the time of a folder changes whenever a file is added to it.

Another cause is recursive Make, where each folder has its own Makefile and is started as a separate process. No single process sees the whole graph, so the order between folders is written by hand and is often wrong. One graph for the whole project is more reliable. Ninja, a common tool behind CMake, always works from one graph and runs in parallel by default. So it reveals such mistakes sooner.

```makefile
OBJS := build/main.o build/cart.o

app: $(OBJS)
	$(CC) $^ -o $@

build/%.o: %.c version.h | build
	$(CC) -c $< -o $@

version.h: VERSION
	echo "#define VERSION \"$$(cat VERSION)\"" > $@

build:
	mkdir -p $@
```

Question: A build works with plain make but fails now and then with make -j8. What does that tell you?
Answer: The rules do not name every real dependency, so the right order was only luck in a single job. Find the file that is used before it is made and add it as a dependency.

## Bringing in other libraries
CMake offers two main ways to use a library. `find_package` looks for one that is already installed and gives you imported targets with names like `Money::money`. It keeps builds short and suits systems with a package manager, but each computer must supply a fitting version. `FetchContent` downloads the source during configure and builds it as part of your project. Everyone gets the same version with the same compiler flags, at the price of longer builds and possible clashes of target names. Name an exact commit or an archive with a hash, not a branch, so the build does not change from one day to the next. Tools such as Conan and vcpkg manage larger sets and work together with `find_package`.

Compatibility is the deeper problem. C++ libraries that were built with a different standard library, a different build type on Windows or other important flags may link and still crash. When you publish a library, export its targets, so that users get the right flags by linking and do not have to copy them from a page.

```cmake
include(FetchContent)

FetchContent_Declare(
  money
  URL https://downloads.example.com/money-2.1.0.tar.gz
  URL_HASH SHA256=${MONEY_SHA256}
)
FetchContent_MakeAvailable(money)

target_link_libraries(shop PRIVATE Money::money)
```

Question: When would you choose find_package, and when FetchContent?
Answer: Use find_package when the system or a package manager supplies the library, which keeps builds short. Use FetchContent when everyone must build the same version with the same flags, and accept longer builds for it.
