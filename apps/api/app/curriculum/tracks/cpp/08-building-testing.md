---
title: Building, testing and debugging
level: intermediate
---

## Headers, linking and the one definition rule
A real program has many source files. The compiler handles each `.cpp` file alone. The file, together with everything it includes, is called a **translation unit**. While compiling `main.cpp`, the compiler knows nothing about `shop.cpp`. The two meet only in the linker. Most build problems become clear once you keep this in mind.

### What belongs where

```cpp
// shop.h
#pragma once
#include <string>

namespace shop {
inline constexpr int max_items = 50;
int total_price(int unit_price, int quantity);
inline int square(int n) { return n * n; }
class Order {
public:
    explicit Order(std::string id);
    const std::string& id() const { return id_; }
private:
    std::string id_;
};
}
```

```cpp
// shop.cpp
#include "shop.h"
#include <utility>

namespace {
int apply_rounding(int cents) { return cents / 5 * 5; }
}

namespace shop {
int total_price(int unit_price, int quantity) {
    return apply_rounding(unit_price * quantity);
}
Order::Order(std::string id) : id_(std::move(id)) {}
}
```

The header holds what others need: declarations, class definitions, templates and small `inline` functions. The source file holds the bodies.

`#pragma once` prevents a header from being read twice in one translation unit. Without it, a second inclusion would define `Order` twice, which is an error. The classic form is an **include guard**: `#ifndef SHOP_H`, `#define SHOP_H`, and `#endif` at the end. `#pragma once` is not in the standard, but all common compilers have it.

`#include "shop.h"` looks first near the current file. `#include <string>` looks in the directories for system and library headers.

### The one definition rule

The **one definition rule**, or ODR, has two parts.

- A normal function or variable must have exactly one definition in the whole program. If you put a function body in a header without `inline` and include it in two files, the linker reports `multiple definition`.
- Classes, templates, and `inline` functions and variables may be defined in many translation units, but all definitions must be the same. If they differ, the behavior is undefined, and usually nobody warns you.

So `inline` today means "may be defined in several files, the linker keeps one". It is hardly related to speed any more. Functions defined inside a class are inline by themselves, and so are `constexpr` functions.

### Linkage

**Linkage** says who can see a name.

| Kind | Visible | How |
|---|---|---|
| external | in all files | normal functions and global variables |
| internal | only in this file | `static` at file level, unnamed namespace, `const` globals |
| none | only in its block | local variables |

Put helpers into an unnamed namespace, like `apply_rounding`. Then a function of the same name in another file cannot clash with it. To share a global variable, write `extern int counter;` in the header and define it in one source file, or define it `inline` in the header.

Global objects in different files are set up in an unknown order. If one uses another in its constructor, it may meet an object that does not exist yet. This is called the static initialization order problem. A function with a static local variable solves it, because the object is created at the first call.

### Shorter compile times

An include copies text. A header that includes twenty others slows down every file that uses it, and a change in it makes all of them compile again.

- Include in each file what this file uses, and nothing else.
- When a header only needs a pointer or reference to a class, use a **forward declaration**: `class Order;`. The full definition is needed only to create an object, use its members or know its size.
- Hide the private data behind a pointer: the class holds `std::unique_ptr<Impl>`, and `Impl` is defined only in the source file. This is the **pimpl** idiom. Changes to the data then do not touch the users. The cost is an extra allocation and one more step for each call. The destructor must be defined in the source file too, where `Impl` is complete.

Two headers that include each other cannot work, since one is always read first. Break the circle with a forward declaration.

### Modules

C++20 adds **modules**. A file starts with `export module shop;` and marks what others may use with `export`. The user writes `import shop;`. The module is compiled once, its macros and helpers do not leak out, and the order of imports has no effect. Compilers and build tools support them to different degrees, so most code still uses headers. Know the idea for interviews.

### Exercise

A project has `util.h` with `int doubled(int n) { return 2 * n; }` and two source files that include it. The compiler accepts both files, but the build fails. Explain why, and give two ways to repair it.

### Solution

Both object files contain a definition of `doubled`, so the linker reports a multiple definition. An include guard does not help, since it works only within one translation unit. First way: write `inline int doubled(int n)` in the header. Second way: keep only the declaration `int doubled(int n);` in the header and move the body to `util.cpp`. Choose the second for long functions, because users need not compile again when the body changes.

### Key points

- Each source file is compiled alone, and the linker joins the results.
- Headers hold declarations, classes, templates and inline functions, and source files hold bodies.
- `inline` allows the same definition in several files, and has little to do with speed.
- Use an unnamed namespace for helpers that belong to one file.
- A forward declaration is enough for pointers and references.

### Questions

Question: What is the one definition rule?
Answer: A normal function or variable must be defined exactly once in the program. Classes, templates and inline entities may be defined in several translation units, but the definitions must be identical. The first kind of violation gives a linker error, and the second is undefined behavior that often goes unnoticed.

Question: What does inline mean in modern C++?
Answer: It allows a function or variable to be defined in several translation units, usually through a header, and tells the linker to keep one. Whether a call is really expanded in place is decided by the optimizer, with or without the keyword.

Question: When is a forward declaration enough?
Answer: When the code only names pointers or references to the class or uses it in a function declaration. The full definition is needed to create an object, to access members, to inherit from it or to know its size. Forward declarations reduce includes and break include cycles.

Question: What is the static initialization order problem?
Answer: Global objects in different translation units are initialized in an unspecified order. If one depends on another, it may use it before it exists. Replace the global with a function that returns a reference to a static local, which is created on first use.

## Libraries and building with CMake
Typing one long compiler command works for three files. For a hundred files you need a tool that knows what depends on what and builds only what changed. And you will use code from others, which comes as a library.

### Static and shared libraries

A **static library** (`.a` on Linux and macOS, `.lib` on Windows) is an archive of object files. The linker copies the needed parts into your program. The result is larger but complete. A **shared library** (`.so`, `.dylib`, `.dll`) stays a separate file. It is loaded when the program starts.

| Question | Static | Shared |
|---|---|---|
| Size of the program | larger | smaller |
| Several programs share one copy in memory | no | yes |
| Fix a bug in the library | build the program again | replace the library file |
| Problem at start: library missing | cannot happen | possible |

```bash
g++ -std=c++20 -c shop.cpp -o shop.o
ar rcs libshop.a shop.o
g++ -std=c++20 main.cpp -L. -lshop -o app

g++ -std=c++20 -fPIC -shared shop.cpp -o libshop.so
```

`-L.` adds a directory to search, and `-lshop` asks for `libshop.so` or `libshop.a`. With the GNU linker, libraries come after the files that use them, because it reads from left to right. `-fPIC` produces code that can be loaded at any address.

If a program does not start and says `cannot open shared object file`, the loader cannot find the library. `ldd ./app` lists what it looks for.

### Name mangling and extern "C"

C++ allows overloads, so the object file needs different names for `area(int)` and `area(int, int)`. The compiler encodes the parameter types in the name. This is **name mangling**. C does not do it. To call a function from a C library, or to offer one to C or Python, declare it with `extern "C"`.

```cpp
extern "C" int checksum(const unsigned char* data, int size);
```

Such functions cannot be overloaded. The binary details of calls, object layout and name mangling together are called the **ABI**. Libraries built with different compilers may have different ABIs. So a shared library with a C++ interface normally has to be built with a compatible compiler and standard library.

### CMake

CMake is the most used build tool for C++. It does not compile anything itself. It reads `CMakeLists.txt` and writes files for another tool, such as Ninja, Make or an IDE.

```text
shop/
  CMakeLists.txt
  include/shop/shop.h
  src/shop.cpp
  app/main.cpp
  tests/shop_test.cpp
```

```cmake
cmake_minimum_required(VERSION 3.20)
project(shop LANGUAGES CXX)

add_library(shop src/shop.cpp)
target_include_directories(shop PUBLIC include)
target_compile_features(shop PUBLIC cxx_std_20)
target_compile_options(shop PRIVATE -Wall -Wextra)

add_executable(app app/main.cpp)
target_link_libraries(app PRIVATE shop)

enable_testing()
add_executable(shop_test tests/shop_test.cpp)
target_link_libraries(shop_test PRIVATE shop)
add_test(NAME shop_test COMMAND shop_test)
```

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
ctest --test-dir build --output-on-failure
```

Modern CMake is about **targets**: libraries and executables. Every setting belongs to a target. `PRIVATE` means "I need this to build myself". `PUBLIC` means "I need it, and so does everybody who links to me". `INTERFACE` means "only the users need it". Because the include directory of `shop` is `PUBLIC`, `app` finds the header without another line.

The build happens in its own directory, here `build`, so the source stays clean and you can delete the build at any time. Keep one directory for each kind of build: Debug with `-g`, Release with optimization, and one with sanitizers.

> Older tutorials use global commands such as `include_directories` and set `CMAKE_CXX_FLAGS`. They change every target at once. Use the `target_` commands.

### Other people's code

C++ has no single official package manager. Common ways are a package manager for C++ (vcpkg and Conan are the best known), the packages of the operating system, or `FetchContent` in CMake, which downloads the source and builds it with your project. `find_package(fmt REQUIRED)` looks for an installed library and gives you a target to link. Fix the exact version of each dependency, so that everybody builds the same program.

### Exercise

`app` links to `net`, and `net` uses the library `ssl` only inside its source files. Its own headers mention only standard types. Which keyword belongs in `target_link_libraries(net ??? ssl)`, and what changes if a header of `net` starts to include a header of `ssl`?

### Solution

Use `PRIVATE`, because the users of `net` never see `ssl` in any header. If a header of `net` includes one from `ssl`, every user of `net` needs the include directories of `ssl` too. Then the keyword must be `PUBLIC`. With a wrong `PRIVATE`, `net` still builds, but `app` fails with a header that is not found.

### Key points

- A static library is copied into the program, and a shared library is loaded at start.
- `extern "C"` switches off name mangling, so that C and other languages can call a function.
- CMake generates build files, and you describe targets with `PUBLIC` and `PRIVATE` requirements.
- Build in a separate directory, with one directory for each configuration.

### Questions

Question: What is the difference between a static and a shared library?
Answer: The linker copies the used parts of a static library into the executable, so the program is larger and needs no extra file. A shared library is loaded at run time, can be shared by several programs and updated alone, but the program fails to start if it is missing or incompatible.

Question: Why is extern "C" needed?
Answer: C++ compilers encode parameter types in the symbol names to support overloading, and C compilers do not. extern "C" makes the function use the plain C name and calling convention, so that C code or other languages can link to it. Such functions cannot be overloaded.

Question: What do PUBLIC, PRIVATE and INTERFACE mean in CMake?
Answer: PRIVATE requirements are used only to build the target itself. INTERFACE requirements are used only by targets that link to it. PUBLIC means both. A dependency that appears in the headers of a library should be PUBLIC.

Question: The program compiles, but at start it reports that a shared library cannot be opened. What do you check?
Answer: The dynamic loader did not find the library. List the dependencies with ldd on Linux, check that the file is installed and has the right version, and check the search paths, such as the run path stored in the program or LD_LIBRARY_PATH.

## Testing, debugging and profiling
C++ gives you little help at run time, so good teams let tools do the watching. A normal setup has unit tests, a build with sanitizers, a static analyzer, and a debugger for the rest.

### A unit test

A **unit test** calls a small piece of code and compares the result with what it should be. Popular frameworks are GoogleTest and Catch2. They find the tests by themselves, print the values that differ and can run one test alone. The idea fits in a few lines, so here it is without a framework.

```cpp
#include <iostream>
#include <string>
#include <string_view>

int failures = 0;

template <typename A, typename B>
void check_equal(const A& got, const B& want, std::string_view name) {
    if (got == want) {
        std::cout << "ok   " << name << "\n";
    } else {
        ++failures;
        std::cout << "FAIL " << name << ": got " << got << ", want "
                  << want << "\n";
    }
}

std::string shorten(const std::string& text, std::size_t limit) {
    if (text.size() <= limit) return text;
    if (limit <= 3) return text.substr(0, limit);
    return text.substr(0, limit - 3) + "...";
}

int main() {
    check_equal(shorten("hello", 10), "hello", "short text stays");
    check_equal(shorten("hello world", 8), "hello...", "long text is cut");
    check_equal(shorten("hello", 5), "hello", "exact length stays");
    check_equal(shorten("hello", 2), "he", "tiny limit");
    std::cout << failures << " failures\n";
    return failures == 0 ? 0 : 1;
}
```

Output:
```text
ok   short text stays
ok   long text is cut
ok   exact length stays
ok   tiny limit
0 failures
```

In GoogleTest the second case would look like this:

```cpp
TEST(Shorten, CutsLongText) {
    EXPECT_EQ(shorten("hello world", 8), "hello...");
}
```

Good tests check the edges: empty input, one item, exactly at the limit, one past it, errors. The name says what is expected. A test must not depend on the time, the network or another test. Code that is hard to test usually does too much at once. Give it its clock, its file or its database from outside, as in the lesson on interfaces.

### The debugger

A **debugger** stops the running program and lets you look inside. On Linux the usual one is `gdb`, with `lldb` as the partner of Clang. Build with `-g -O0`, so that lines and variables match the source.

| Command in gdb | Effect |
|---|---|
| `break shop.cpp:42` | stop at this line |
| `break total_price if quantity < 0` | stop only when the condition is true |
| `run`, `continue` | start, go on |
| `next`, `step`, `finish` | next line, into a call, out of the function |
| `backtrace` | the chain of calls that led here |
| `print order.id_`, `info locals` | show values |
| `watch balance_` | stop when this value changes |

After a crash, the first command is `backtrace`. It often shows the cause at once. A crash on a server can leave a **core dump**, a copy of the memory. `gdb ./app core` opens it, and `backtrace` works there too. `watch` is the best tool for "who changes this value?".

### Tools and what they find

| Tool | Finds |
|---|---|
| warnings (`-Wall -Wextra`) | many simple mistakes, at no cost |
| AddressSanitizer | use after free, out of bounds, leaks |
| UndefinedBehaviorSanitizer | overflow, bad shifts, null pointers |
| ThreadSanitizer | data races |
| Valgrind memcheck | similar to the first, without a new build, but much slower |
| clang-tidy | suspicious patterns, old style, missing `override` |
| clang-format | nothing, but it ends discussions about layout |
| fuzzing (`-fsanitize=fuzzer` in Clang) | inputs that crash a parser |

ThreadSanitizer cannot be combined with AddressSanitizer in one build. Run them as separate jobs.

### Finding slow code

Do not guess. Build with `-O2 -g` and use a **profiler**. On Linux, `perf record ./app` followed by `perf report` shows in which functions the time is spent. Look first at the few functions at the top. For a small piece of code, a **benchmark** library runs it many times and handles the noise. Three mistakes are common: measuring a debug build, measuring once, and measuring code whose result is never used, which the optimizer removes completely.

Then change one thing, measure again and keep the change only if it helps. The usual wins are a better algorithm, fewer allocations, and fewer cache misses, which a later chapter explains.

### Exercise

A teammate reports: "The program crashes sometimes, but never in the debugger." Write down the steps you would take, in order.

### Solution

A crash that comes and goes suggests uninitialized memory, a use after free or a data race. The debugger changes the timing, and debug builds change the layout. First, get a core dump from a failing run and look at the `backtrace`. Second, build with `-fsanitize=address,undefined` and run the tests and the failing case. Third, if threads are involved, build with `-fsanitize=thread`. Fourth, when the cause is found, write a test that fails without the fix, and keep the sanitizer build in the automatic checks.

### Key points

- Test the edges, and give each test a name that states the expectation.
- `backtrace` is the first command after a crash, and `watch` finds who changes a value.
- Run the tests under sanitizers on every change, with a separate build for threads.
- Measure an optimized build with a profiler before you change anything for speed.

### Questions

Question: How do you find a memory leak or a use after free in C++?
Answer: Build with AddressSanitizer and run the tests. It reports the line of the bad access and where the memory was allocated and freed, and on Linux it lists leaks at the end. Valgrind finds similar problems without a special build but runs much slower. Then remove the cause, usually with a smart pointer or container.

Question: What does ThreadSanitizer find that AddressSanitizer does not?
Answer: Data races: two threads that access the same memory without synchronization, where at least one writes. AddressSanitizer looks for invalid memory accesses. The two cannot be used in the same build, so they run as separate jobs.

Question: Your service crashed in production and left a core dump. How do you use it?
Answer: Open it in gdb together with the exact executable and its debug symbols, and run backtrace to see the call chain. Then look at the frames, variables and other threads. If the state looks corrupted, reproduce the case with a sanitizer build, since the real damage may have happened earlier.

Question: Why should you not measure performance in a debug build?
Answer: Without optimization, small functions are not inlined and library code such as iterators and vectors is far slower. The slow spots are then in different places than in the program your users run. Measure a build with -O2 and debug symbols.
