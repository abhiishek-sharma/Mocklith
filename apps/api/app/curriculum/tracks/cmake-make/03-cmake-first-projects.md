---
title: CMake from the first project to tests
level: intermediate
---

## Your first CMake project
A Makefile for Linux does not help a colleague who uses Visual Studio on Windows. Compilers have other names and options, libraries lie elsewhere, and the finished program ends in `.exe`. **CMake** solves this one level higher. You describe the project, and CMake writes the build files for the tool that is used on this machine.

### Two steps

```text
CMakeLists.txt --configure--> build/ (Makefiles, Ninja files,
                                      Visual Studio project)
               --build------> program
```

1. **Configure**: CMake reads `CMakeLists.txt`, finds the compiler, checks what it can do, and generates build files.
2. **Build**: Make, Ninja or Visual Studio compiles and links.

CMake itself does not compile anything. The kind of build files it writes is called the **generator**.

### A small project

```bash
cat > cart.h <<'END'
int total(int price, int count);
END
cat > cart.cpp <<'END'
#include "cart.h"
int total(int price, int count) { return price * count; }
END
cat > main.cpp <<'END'
#include <iostream>
#include "cart.h"
int main() { std::cout << total(250, 4) << "\n"; }
END
cat > CMakeLists.txt <<'END'
cmake_minimum_required(VERSION 3.20)
project(shop VERSION 1.0.0 LANGUAGES CXX)

add_executable(shop main.cpp cart.cpp)
target_compile_features(shop PRIVATE cxx_std_20)
END
cmake -S . -B build > configure.log
cmake --build build > build.log
./build/shop
```

Output:
```text
1000
```

Line by line:

- `cmake_minimum_required` must be the first command. It also decides which behavior CMake uses: newer versions change some rules, called **policies**, and a project keeps the rules of the version that it names here.
- `project` gives a name, a version and the languages. `CXX` is C++, `C` is C.
- `add_executable` defines a program, its name first and then its source files. The program is a **target**.
- `target_compile_features` asks for at least C++20 for this target. CMake translates this into the right option for the compiler.

Headers do not have to be listed for the build, because CMake lets the compiler write the dependencies, as you know from `-MMD`. Many people list them anyway, so that IDEs show them.

### The commands

| Command | Meaning |
|---|---|
| `cmake -S . -B build` | configure: source here, results in `build` |
| `cmake --build build` | build |
| `cmake --build build -j 8` | with eight jobs |
| `cmake --build build --target cart` | only one target |
| `cmake --build build --verbose` | show the compiler commands |
| `cmake --build build --clean-first` | build everything again |
| `cmake -G Ninja -S . -B build` | choose the generator |

Use `cmake --build` in instructions and scripts, not `make`, because it works with every generator.

### Always a separate folder

With `-B build`, all generated files are in one folder. This is called an **out-of-source build**. You can have several, `build-debug` and `build-release`, and you delete one without fear. Put `build*/` into `.gitignore`. If you once ran `cmake .` in the source folder, remove the files `CMakeCache.txt` and `CMakeFiles` that it left there, or later runs behave strangely.

### Changing CMakeLists.txt

You do not have to configure again after a change. `cmake --build` notices that the file is newer and does it by itself. You need the configure command again only to pass new options, or after you deleted the folder.

### Which generator?

On Linux and macOS the default is Makefiles, and on Windows it is Visual Studio if that is installed. **Ninja** is a small, fast tool that was made to be used by generators. It works in parallel by default and finds out faster that there is nothing to do. For large projects it is the usual choice.

### Exercise

Add a second program `tax` with its own `tax.cpp`, which prints `total(100, 1) / 5` and uses `cart.cpp` too. Which lines do you add? What is not nice about it?

### Solution

```cmake
add_executable(tax tax.cpp cart.cpp)
target_compile_features(tax PRIVATE cxx_std_20)
```

`cart.cpp` is now compiled twice, once for each program, and the settings are repeated. With the third program it gets worse. The solution is a library that both use, and this is the subject of the next lesson.

### Key points

- CMake reads `CMakeLists.txt` and writes build files for Make, Ninja, Visual Studio or others.
- `cmake -S . -B build` configures, and `cmake --build build` builds.
- `cmake_minimum_required` comes first and also selects CMake's behavior.
- Keep all results in a build folder that you can delete at any time.

### Questions

Question: What is the difference between configuring and building with CMake?
Answer: Configuring reads `CMakeLists.txt`, examines the compiler and writes files for a build tool. Building runs this tool, which compiles and links. After a change in source files, only the second is needed, and a change in `CMakeLists.txt` starts the first automatically.

Question: How is CMake different from Make?
Answer: Make runs commands according to rules in a Makefile. CMake is one level above: it describes targets without fixed commands and generates Makefiles or files for other tools. So the same project builds with different compilers and systems.

Question: Why should you build in a separate folder?
Answer: Generated files stay apart from the source, so nothing gets into version control by accident, and cleaning up means deleting one folder. I can also keep several configurations side by side, for example debug and release.

## Targets and what they pass on
Old CMake files are long lists of variables and folders that apply to everything. Nobody can say why something compiles. Modern CMake has one idea that brings order: **a target knows what it needs, and passes on what its users need.**

### A library as a target

```bash
mkdir -p cart/include app
cat > cart/include/cart.h <<'END'
int total(int price, int count);
END
cat > cart/cart.cpp <<'END'
#include "cart.h"
int total(int price, int count) { return price * count; }
END
cat > cart/CMakeLists.txt <<'END'
add_library(cart cart.cpp)
target_include_directories(cart PUBLIC include)
target_compile_features(cart PUBLIC cxx_std_20)
END
cat > app/main.cpp <<'END'
#include <iostream>
#include "cart.h"
int main() { std::cout << total(5, 3) << "\n"; }
END
cat > app/CMakeLists.txt <<'END'
add_executable(shop main.cpp)
target_link_libraries(shop PRIVATE cart)
END
cat > CMakeLists.txt <<'END'
cmake_minimum_required(VERSION 3.20)
project(shop LANGUAGES CXX)
add_subdirectory(cart)
add_subdirectory(app)
END
cmake -S . -B build > /dev/null
cmake --build build > /dev/null
./build/app/shop
```

Output:
```text
15
```

`add_subdirectory` reads the `CMakeLists.txt` in that folder. Look at `app/CMakeLists.txt`: it does not say where `cart.h` is. It says only "I use `cart`", and the include folder, the language level and the library come along. `target_link_libraries` means more than linking. It means **using** a target with all that belongs to it.

### PRIVATE, PUBLIC, INTERFACE

Each setting of a target has a word that says who gets it:

| Word | For building the target itself | For those who use it |
|---|---|---|
| `PRIVATE` | yes | no |
| `INTERFACE` | no | yes |
| `PUBLIC` | yes | yes |

How do you decide? Look at the **public headers** of the library:

- Does a header of `cart` include a header of `money`? Then users of `cart` need `money` as well: `PUBLIC`.
- Is `sqlite` used only inside `cart.cpp`? Then nobody outside needs to know: `PRIVATE`.
- Is it a library of only headers, without any source file? It has nothing to build itself: `INTERFACE`.

```cmake
add_library(cart cart.cpp)
target_link_libraries(cart
  PUBLIC money       # its types appear in cart.h
  PRIVATE storage    # used only in cart.cpp
)

add_library(units INTERFACE)
target_include_directories(units INTERFACE include)
```

If you write `PUBLIC` everywhere, it works, but each program then sees every header of every library, builds get slower, and nobody can remove a dependency any more. If you write `PRIVATE` too often, the users' code does not compile, because a header is not found. The compiler tells you about the second error. The first stays silent.

### The commands to know

| Command | Sets |
|---|---|
| `target_sources` | more source files |
| `target_include_directories` | folders for headers |
| `target_link_libraries` | used targets and libraries |
| `target_compile_definitions` | macros, without `-D` |
| `target_compile_options` | options of a certain compiler |
| `target_compile_features` | the language level |
| `set_target_properties` | other properties, such as the output name |

Avoid the forms without `target_`: `include_directories`, `link_libraries`, `add_definitions`, `link_directories`. They apply to everything that is defined afterwards in the folder and below.

### Kinds of libraries

`add_library(cart STATIC ...)` makes a static library, `SHARED` a shared one, and `OBJECT` only object files without a library. Without a word, the variable `BUILD_SHARED_LIBS` decides, so the person who builds can choose.

An **alias** gives a library a second name with a namespace: `add_library(Shop::cart ALIAS cart)`. Names with `::` have an advantage: CMake checks that such a target exists. A plain name that is misspelled, `target_link_libraries(shop PRIVATE catr)`, is passed to the linker as `-lcatr`, and you get an unclear error much later.

### Exercise

`report.h` of the library `report` includes `cart.h`. `report.cpp` uses a library `pdf` that appears in no header. A program `tool` includes only `report.h`. Write the lines for `report` and `tool`.

### Solution

```cmake
add_library(report report.cpp)
target_include_directories(report PUBLIC include)
target_link_libraries(report
  PUBLIC cart
  PRIVATE pdf
)

add_executable(tool main.cpp)
target_link_libraries(tool PRIVATE report)
```

`tool` finds `cart.h` through `report`, because the link is public. It does not see the headers of `pdf`. With static libraries, CMake still links `pdf` into the final program, because its code is needed there. `PRIVATE` hides the headers and settings, not the code.

### Key points

- A target carries its include folders, options and libraries, and passes them on to its users.
- `PRIVATE` is for the target itself, `INTERFACE` for users only, and `PUBLIC` for both.
- Decide by the public headers: what appears there must be `PUBLIC`.
- Use the `target_` commands and names with `::`.

### Questions

Question: How do you decide between PUBLIC and PRIVATE when you link one library to another?
Answer: I look at the public headers. If they use types or headers of the other library, users need it too, so the link is `PUBLIC`. If only the source files use it, `PRIVATE` keeps it out of the users' build. I begin with `PRIVATE` and widen it when it is necessary.

Question: Why is `include_directories` considered bad style today?
Answer: It applies to all targets that are defined afterwards in this folder and below. One cannot see any more which target needs which folder, and a target may compile only by accident. `target_include_directories` ties the setting to one target and passes it on in a controlled way.

Question: What is an INTERFACE library?
Answer: A target without own source files. It carries only what users need: include folders, definitions, options or other libraries. It fits header-only libraries, and also a common set of warnings that all targets of a project link to.

## Variables, options, build types and warnings
A project is built in different ways: for debugging, for release, with or without tests, with strict warnings on the build server. You need values that can be set from outside, and conditions. This is where CMake's own small language comes in.

### Variables and lists

```bash
cat > demo.cmake <<'END'
set(name "shop")
set(files main.cpp cart.cpp)
list(APPEND files tax.cpp)
list(LENGTH files count)
message("${name} has ${count} files: ${files}")

foreach(file IN LISTS files)
  if(file MATCHES "^t")
    message("starts with t: ${file}")
  endif()
endforeach()

function(double value result)
  math(EXPR answer "${value} * 2")
  set(${result} ${answer} PARENT_SCOPE)
endfunction()

double(21 total)
message("total ${total}")
END
cmake -P demo.cmake 2>&1
```

Output:
```text
shop has 3 files: main.cpp;cart.cpp;tax.cpp
starts with t: tax.cpp
total 42
```

`cmake -P` runs a file as a script, which is good for trying things. All values are text. A **list** is text with `;` between the parts. `${name}` reads a variable, and in `if` you write the name alone. A `function` has its own variables, and `PARENT_SCOPE` sets one in the caller. `message(STATUS "...")` prints during configuration, `message(WARNING ...)` warns, and `message(FATAL_ERROR ...)` stops.

A folder that you enter with `add_subdirectory` gets copies of the variables. Changes there do not come back.

### The cache

Some values are kept between runs in `build/CMakeCache.txt`. They are set from the command line with `-D`:

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DSHOP_TESTS=OFF
cmake -L build
cmake -S . -B build -USHOP_TESTS
```

`-L` lists the cached values, and `-U` removes one. `ccmake` and `cmake-gui` show them in a form that you can edit.

The cache is the most common reason for "my change has no effect". The compiler and the results of searches are stored at the **first** run. If you want another compiler or have installed a library in between, start with a fresh folder. Since version 3.24, `cmake --fresh -B build` does this.

### Options

```cmake
option(SHOP_TESTS "Build the tests" ON)

if(SHOP_TESTS)
  enable_testing()
  add_subdirectory(tests)
endif()
```

`option` defines a cached value that is on or off. Begin its name with the name of the project, because a larger project may include yours.

### Build types

| Type | Typical options | Use |
|---|---|---|
| `Debug` | `-g`, no optimization | debugger |
| `Release` | `-O3 -DNDEBUG` | for users |
| `RelWithDebInfo` | `-O2 -g -DNDEBUG` | speed and a readable crash report |
| `MinSizeRel` | `-Os -DNDEBUG` | small devices |

`NDEBUG` switches `assert` off, so a check in an `assert` does not exist in a release.

With Make and Ninja, one build folder has **one** type, given at the configure step by `CMAKE_BUILD_TYPE`. If you give none, neither debug information nor optimization is on, and many people measure a slow program for this reason. Visual Studio, Xcode and "Ninja Multi-Config" hold all types in one folder, and there you choose at the build: `cmake --build build --config Release`. `CMAKE_BUILD_TYPE` has no effect with them.

### Conditions for systems and compilers

```cmake
add_library(shop_warnings INTERFACE)
if(MSVC)
  target_compile_options(shop_warnings INTERFACE /W4)
else()
  target_compile_options(shop_warnings INTERFACE -Wall -Wextra)
endif()

target_link_libraries(shop PRIVATE shop_warnings)

if(WIN32)
  target_sources(shop PRIVATE console_windows.cpp)
else()
  target_sources(shop PRIVATE console_posix.cpp)
endif()
```

The warnings are an interface library that your own targets use, but not the libraries of others. Do not write "treat warnings as errors" firmly into the file. A newer compiler with a new warning would break the build for your users. Set `-DCMAKE_COMPILE_WARNING_AS_ERROR=ON` on the build server, which works since version 3.24.

Do not change `CMAKE_CXX_FLAGS` in the project. It belongs to the person who builds.

### Exercise

Add an option `SHOP_FAST_MATH`, off by default, that defines the macro `USE_FAST_MATH=1` for the target `cart` and prints a status line. How does a user switch it on?

### Solution

```cmake
option(SHOP_FAST_MATH "Use the approximate formulas" OFF)

if(SHOP_FAST_MATH)
  message(STATUS "Fast math is on")
  target_compile_definitions(cart PRIVATE USE_FAST_MATH=1)
endif()
```

The user runs `cmake -S . -B build -DSHOP_FAST_MATH=ON`. The value stays in the cache, so later builds keep it until the user sets it to `OFF` or deletes the folder. `PRIVATE` is right if the macro is used only in `cart.cpp`. If a header of `cart` checks it, it must be `PUBLIC`, or two parts of the program see different code.

### Key points

- All values are text, and lists are separated by `;`.
- `-DNAME=value` sets a cached value, which stays in the build folder until you change it.
- With Make and Ninja, set `CMAKE_BUILD_TYPE`, or you get a build without optimization.
- Put warnings into an interface library, and leave `CMAKE_CXX_FLAGS` to the user.

### Questions

Question: You changed a value in `CMakeLists.txt`, but the build still uses the old one. What is the likely reason?
Answer: The value is in the cache. A cached value from the first run or from `-D` wins over the default in the file. I look at it with `cmake -L build`, set it with `-D`, or configure in a fresh folder.

Question: A colleague says that the program is ten times slower than on your machine. What do you ask first?
Answer: Which build type was used. With Make or Ninja and no `CMAKE_BUILD_TYPE`, there is no optimization, and a debug build is slow as well. I ask for a configure with `-DCMAKE_BUILD_TYPE=Release`.

Question: What is the difference between a normal variable and a cache variable?
Answer: A normal variable exists during one run, in its folder and those below. A cache variable is stored in `CMakeCache.txt` and keeps its value for later runs, and users can set it with `-D`. Options are cache variables.

Question: Why should a project not put `-Werror` firmly into its build file?
Answer: Other compilers and newer versions bring new warnings, so the build would break for people who only want to use the project. The strict setting belongs in the build of the maintainers, for example on the build server.

## Tests with CTest
A build that succeeds says only that the code compiles. **CTest** is part of CMake and runs your tests. It does not care how a test is written. A test is any program that ends with status 0 for success.

### The first test

```bash
cat > cart.h <<'END'
int total(int price, int count);
END
cat > cart.cpp <<'END'
#include "cart.h"
int total(int price, int count) { return price * count; }
END
cat > test_cart.cpp <<'END'
#include <iostream>
#include "cart.h"

int main() {
  if (total(5, 3) != 15) {
    std::cerr << "total(5, 3) is wrong\n";
    return 1;
  }
  return total(5, 0) == 0 ? 0 : 1;
}
END
cat > CMakeLists.txt <<'END'
cmake_minimum_required(VERSION 3.20)
project(shop LANGUAGES CXX)
enable_testing()
add_library(cart cart.cpp)
add_executable(test_cart test_cart.cpp)
target_link_libraries(test_cart PRIVATE cart)
add_test(NAME cart.total COMMAND test_cart)
END
cmake -S . -B build > /dev/null
cmake --build build > /dev/null
ctest --test-dir build | grep "tests passed"
```

Output:
```text
100% tests passed, 0 tests failed out of 1
```

- `enable_testing()` must be in the **top** `CMakeLists.txt`, or `ctest` finds nothing.
- `add_test` gives a name and a command. If the command is the name of a program target, CMake puts in the right path.
- `ctest` does **not build**. Run `cmake --build` first, or you test an old program.

This also shows why code belongs in a library: the program and the tests link to the same `cart`. If all code were in `main.cpp`, no test could reach it.

### Options of ctest

| Command | Effect |
|---|---|
| `ctest --test-dir build` | run all |
| `--output-on-failure` | show what failed tests printed |
| `-R cart` | only names that match this pattern |
| `-E slow` | leave these out |
| `-L unit` | only tests with this label |
| `-j 8` | eight at the same time |
| `--rerun-failed` | only those that failed last time |
| `-C Debug` | the configuration, for Visual Studio and others |
| `-N` | list them, run nothing |

Always use `--output-on-failure` on the build server. Otherwise you read only "Failed" and nothing about the reason.

### Properties of tests

```cmake
add_test(NAME import.large COMMAND shop --import large.csv)
set_tests_properties(import.large PROPERTIES
  TIMEOUT 30
  LABELS "slow"
  WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/data"
  ENVIRONMENT "SHOP_MODE=test"
)

add_test(NAME cli.bad_option COMMAND shop --nonsense)
set_tests_properties(cli.bad_option PROPERTIES WILL_FAIL TRUE)
```

A test without a time limit can block the build server for a long time, since CTest's default is 1500 seconds. `WILL_FAIL` turns the meaning around: the test succeeds when the program reports an error. If tests use the same port or file, give them the property `RESOURCE_LOCK "port8080"`, and they do not run at the same time.

### With a test framework

For more than a few checks, use a framework such as GoogleTest or Catch2. It gives good messages, and with a helper command, each test case becomes its own CTest test:

```cmake
find_package(GTest REQUIRED)

add_executable(cart_tests cart_test.cpp tax_test.cpp)
target_link_libraries(cart_tests PRIVATE cart GTest::gtest_main)

include(GoogleTest)
gtest_discover_tests(cart_tests)
```

```cpp
#include <gtest/gtest.h>
#include "cart.h"

TEST(Cart, MultipliesPriceAndCount) {
  EXPECT_EQ(total(5, 3), 15);
}

TEST(Cart, IsZeroForNoItems) {
  EXPECT_EQ(total(5, 0), 0);
}
```

`gtest_main` brings a `main` function. `gtest_discover_tests` asks the finished program for its list of tests, so a new test case appears without a change to the build file. The next chapter shows where `find_package` gets the library from.

### Tests only when wanted

If others include your project as a part of theirs, they do not want your tests. Use this form:

```cmake
include(CTest)
if(PROJECT_IS_TOP_LEVEL AND BUILD_TESTING)
  add_subdirectory(tests)
endif()
```

`include(CTest)` calls `enable_testing` and defines the option `BUILD_TESTING`. `PROJECT_IS_TOP_LEVEL` is true only if this project was configured directly, and it exists since version 3.21.

### Exercise

A program `shop --version` should print `shop 1.0.0`. Test this without writing a test program.

### Solution

```cmake
add_test(NAME cli.version COMMAND shop --version)
set_tests_properties(cli.version PROPERTIES
  PASS_REGULAR_EXPRESSION "^shop 1\\.0\\.0"
)
```

With `PASS_REGULAR_EXPRESSION`, the test passes if the output matches the pattern. The status of the program is then not looked at, so if it matters, add a second test for it. The backslash is doubled, because CMake reads the text first and the pattern second.

### Key points

- A CTest test is any command, and status 0 means success.
- `enable_testing()` stands in the top file, and `ctest` does not build.
- Put the code into a library, so that the program and the tests can use it.
- Use `--output-on-failure`, time limits and labels.

### Questions

Question: `ctest` says "No tests were found". What do you check?
Answer: Whether `enable_testing()` is in the top `CMakeLists.txt`, whether the tests were switched off by an option, and whether I am in the right build folder. With discovered GoogleTest cases, the test program must also have been built.

Question: How should you organize code so that it can be tested?
Answer: The logic goes into a library target, and `main.cpp` is thin and only starts it. The program and the test program both link to the library. So the tests use exactly the code that is shipped, and it is compiled only once.

Question: What is the relationship between CTest and GoogleTest?
Answer: GoogleTest is a library for writing test cases with checks and messages. CTest is a runner that starts programs, collects results, and offers filters, time limits and parallel runs. `gtest_discover_tests` connects them, so that each case can be started alone by CTest.
