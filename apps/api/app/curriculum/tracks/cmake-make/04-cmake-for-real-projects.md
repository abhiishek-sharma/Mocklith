---
title: CMake for real projects
level: advanced
---

## Using libraries that others wrote
C and C++ have no single package manager that comes with the language. So each project must answer: where do the libraries come from, and how do we make sure that everybody has the same? CMake offers two main ways, and package managers add a third.

### find_package: use what is installed

```cmake
find_package(Threads REQUIRED)
find_package(ZLIB 1.2 REQUIRED)
find_package(fmt CONFIG REQUIRED)

target_link_libraries(shop PRIVATE
  Threads::Threads
  ZLIB::ZLIB
  fmt::fmt
)
```

`find_package` searches the system for the library and creates **imported targets**, with names like `ZLIB::ZLIB`. You link to them like to your own, and they bring include folders and options. `REQUIRED` stops with an error if nothing is found. Without it, check `if(ZLIB_FOUND)`.

It works in two modes:

- **Module mode**: a file `FindZLIB.cmake`, which comes with CMake or lies in your project, knows how to search for headers and libraries.
- **Config mode**: the library itself installed a file such as `fmt-config.cmake`, which describes its targets. This is the better way, since the authors know their library.

If something is not found although it is installed, tell CMake where to look:

```bash
cmake -S . -B build -DCMAKE_PREFIX_PATH=/opt/libs
cmake -S . -B build -Dfmt_DIR=/opt/libs/lib/cmake/fmt
cmake -S . -B build --debug-find-pkg=fmt
```

The first names a folder in which libraries are installed, with `include` and `lib` below. The third shows every path that CMake tries. On Linux, remember the development packages: `libfoo` holds only the shared library, and headers and CMake files are in `libfoo-dev` or `foo-devel`.

### pkg-config

Many Linux libraries bring no CMake file but a `.pc` file for the tool `pkg-config`:

```cmake
find_package(PkgConfig REQUIRED)
pkg_check_modules(CAIRO REQUIRED IMPORTED_TARGET cairo)
target_link_libraries(shop PRIVATE PkgConfig::CAIRO)
```

### FetchContent: build it with your project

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

The source is downloaded at the configure step and becomes part of your build, as with `add_subdirectory`. Always name a fixed version: an archive with a hash, or for Git a full commit id in `GIT_TAG`. A branch name means that tomorrow's build is another one than today's.

Since version 3.24, `FIND_PACKAGE_ARGS` in the declaration connects both ways: CMake first looks for an installed version and downloads only if there is none.

### Which one?

| Question | find_package | FetchContent |
|---|---|---|
| build time | short | longer, it compiles the library too |
| same version for all | needs care | yes |
| same compiler options | not sure | yes |
| without network | yes | after the first download |
| large libraries | good | painful |
| name clashes | none | two projects may define the same target |

### Package managers

**vcpkg** and **Conan** download or build libraries in the versions that a file in your repository names, for your compiler and options. They work together with `find_package`, so your CMake files do not change. You only start CMake with an additional file, for example with a toolchain file from the package manager. With more than three or four libraries, or with Windows in the team, this is usually the best way.

### Libraries that do not fit together

A C++ library must be built in a way that fits your program: the same kind of standard library, compatible compiler versions, and on Windows the same runtime, where debug and release may not be mixed. Otherwise the linker complains about names that look right, or, worse, the program crashes. That is the real reason for building everything with one setup.

### Exercise

A program needs threads and a library `chart` that is not packaged anywhere, but whose source is in an archive. Write the lines, and say what you write into the README.

### Solution

```cmake
find_package(Threads REQUIRED)

include(FetchContent)
FetchContent_Declare(
  chart
  URL https://downloads.example.com/chart-1.4.2.tar.gz
  URL_HASH SHA256=${CHART_SHA256}
)
FetchContent_MakeAvailable(chart)

target_link_libraries(viewer PRIVATE Threads::Threads Chart::chart)
```

In a real file, the hash is written directly in place of the variable. The README says that the first configure needs a network, and how to use a local copy: `-DFETCHCONTENT_SOURCE_DIR_CHART=/path/to/chart`. This option is also good for working on both projects at once.

### Key points

- `find_package` uses installed libraries and gives imported targets such as `ZLIB::ZLIB`.
- `CMAKE_PREFIX_PATH` tells it where to look, and `--debug-find-pkg` shows the search.
- `FetchContent` builds the source with your project, always with a fixed version and hash.
- Package managers supply exact versions and work together with `find_package`.

### Questions

Question: When would you choose `find_package`, and when `FetchContent`?
Answer: `find_package` when the system or a package manager supplies the library, because builds stay short. `FetchContent` for small libraries, or when everyone must build the same version with the same options, and longer builds are acceptable. For many libraries I would use a package manager.

Question: `find_package(fmt)` fails, although the library is installed. What do you do?
Answer: I check whether the development package with headers and CMake files is there. Then I tell CMake the place with `CMAKE_PREFIX_PATH` and look at the search with `--debug-find-pkg=fmt`. An old failed result may be in the cache, so I configure in a fresh folder.

Question: Why is it risky to use a branch name in `GIT_TAG`?
Answer: The branch moves, so the same commit of my project builds with different code tomorrow. A failure then cannot be explained from my history, and a changed or attacked repository goes directly into my build. A full commit id or an archive with a hash is fixed.

## Generated files and generator expressions
Some source files are written by programs: a version header, code from a grammar, compiled shaders, a table from a data file. Such files must be made at the right time and again when their input changes. And some settings depend on things that are known only at build time.

### configure_file: fill in values

```bash
cat > version.h.in <<'END'
#pragma once
#define SHOP_VERSION "@PROJECT_VERSION@"
#cmakedefine01 SHOP_BETA
END
cat > main.cpp <<'END'
#include <iostream>
#include "version.h"
int main() { std::cout << SHOP_VERSION << " beta=" << SHOP_BETA << "\n"; }
END
cat > CMakeLists.txt <<'END'
cmake_minimum_required(VERSION 3.20)
project(shop VERSION 1.4.0 LANGUAGES CXX)
option(SHOP_BETA "Mark as beta" OFF)
configure_file(version.h.in generated/version.h @ONLY)
add_executable(shop main.cpp)
target_include_directories(shop PRIVATE
  ${CMAKE_CURRENT_BINARY_DIR}/generated)
END
cmake -S . -B build -DSHOP_BETA=ON > /dev/null
cmake --build build > /dev/null
./build/shop
```

Output:
```text
1.4.0 beta=1
```

`configure_file` copies a template at the **configure** step and puts in values between `@` signs. `#cmakedefine01` writes 1 or 0. The version now stands only in one place, in `project`. The result lies in the build folder and never in the source folder.

### add_custom_command: run a program while building

```bash
echo "tea,coffee,cake" > products.csv
cat > make_table.cmake <<'END'
file(READ ${IN} text)
string(STRIP "${text}" text)
string(REPLACE "," "\", \"" text "${text}")
file(WRITE ${OUT} "const char *products[] = {\"${text}\"};\n")
END
cat > main.cpp <<'END'
#include <iostream>
#include "table.h"
int main() { std::cout << products[1] << "\n"; }
END
cat > CMakeLists.txt <<'END'
cmake_minimum_required(VERSION 3.20)
project(table LANGUAGES CXX)
set(table ${CMAKE_CURRENT_BINARY_DIR}/table.h)
add_custom_command(
  OUTPUT ${table}
  COMMAND ${CMAKE_COMMAND} -DOUT=${table}
          -DIN=${CMAKE_CURRENT_SOURCE_DIR}/products.csv
          -P ${CMAKE_CURRENT_SOURCE_DIR}/make_table.cmake
  DEPENDS products.csv make_table.cmake
  VERBATIM
)
add_executable(show main.cpp ${table})
target_include_directories(show PRIVATE ${CMAKE_CURRENT_BINARY_DIR})
END
cmake -S . -B build > /dev/null
cmake --build build > /dev/null
./build/show
sed -i.bak 's/coffee/juice/' products.csv
cmake --build build > /dev/null
./build/show
```

Output:
```text
coffee
juice
```

This is a Make rule in CMake's language: `OUTPUT` is the target, `DEPENDS` the prerequisites, and `COMMAND` the recipe. The important points:

- `DEPENDS` must name the data **and** the generator script, or a change is not noticed.
- The rule runs only if somebody uses the `OUTPUT`. That is why `${table}` is in the list of sources.
- `VERBATIM` passes arguments correctly on every system.
- If the generator is a program of your own project, `COMMAND mygen` with the name of the target is enough. CMake builds it first.

`add_custom_target(name COMMAND ...)` is different: it has no output file and runs **every time** it is asked for, like a phony target. Use it for actions such as `format` or `docs`.

A typical fault is to use `execute_process` for generating. It runs at the configure step only, so a later change of the input has no effect.

### Generator expressions

Some values are not known when CMake reads the file, for example the build type in Visual Studio, or the final path of a program. A **generator expression**, `$<...>`, is evaluated later, when the build files are written.

| Expression | Value |
|---|---|
| `$<TARGET_FILE:shop>` | full path of the program |
| `$<$<CONFIG:Debug>:CHECKS=1>` | the text only in a debug build |
| `$<$<CXX_COMPILER_ID:MSVC>:/W4>` | the text only for this compiler |
| `$<BUILD_INTERFACE:path>` | only while building this project |
| `$<INSTALL_INTERFACE:include>` | only for users of the installed library |

```cmake
target_compile_definitions(shop PRIVATE
  $<$<CONFIG:Debug>:SHOP_CHECKS=1>
)
add_custom_command(TARGET shop POST_BUILD
  COMMAND ${CMAKE_COMMAND} -E copy_if_different
          ${CMAKE_CURRENT_SOURCE_DIR}/default.conf
          $<TARGET_FILE_DIR:shop>
)
```

Read `$<condition:text>` as "text, if the condition is 1". The inner `$<CONFIG:Debug>` gives 1 or 0. The second command copies a file beside the program after each link. `cmake -E` has small tools such as `copy`, `make_directory` and `rm`, which work on Windows too.

You cannot print such an expression with `message`, because it has no value yet. Use `file(GENERATE OUTPUT out.txt CONTENT "$<TARGET_FILE:shop>\n")` and read the file.

### Exercise

A Python script `tools/gen.py` reads `api.yaml` and writes `api.cpp`. A colleague called it with `execute_process`. What goes wrong, and how do you write it?

### Solution

```cmake
find_package(Python3 REQUIRED COMPONENTS Interpreter)

set(api ${CMAKE_CURRENT_BINARY_DIR}/api.cpp)
add_custom_command(
  OUTPUT ${api}
  COMMAND Python3::Interpreter
          ${CMAKE_CURRENT_SOURCE_DIR}/tools/gen.py
          ${CMAKE_CURRENT_SOURCE_DIR}/api.yaml ${api}
  DEPENDS api.yaml tools/gen.py
  VERBATIM
)
target_sources(server PRIVATE ${api})
```

With `execute_process`, the file is generated only when CMake configures. After a change in `api.yaml`, a build uses the old code. As a custom command, the generation is part of the graph.

### Key points

- `configure_file` fills templates at the configure step, for example with the version.
- `add_custom_command(OUTPUT ...)` is a build rule, and it needs a complete `DEPENDS`.
- `add_custom_target` always runs and suits actions, not files.
- Generator expressions are evaluated after configuring and express "only in debug" or "path of this target".

### Questions

Question: What is the difference between `add_custom_command` and `add_custom_target`?
Answer: `add_custom_command` with `OUTPUT` describes how a file is made, and it runs only when the file is needed and out of date. `add_custom_target` is a named action without an output file, so it is always considered out of date and runs each time it is built.

Question: Why is `execute_process` wrong for generating source code?
Answer: It runs during configuration, not during the build. If the input changes, nothing triggers it, and the build uses old code. A custom command with dependencies puts the step into the build graph.

Question: What are generator expressions for?
Answer: For values that are known only after configuration, such as the build type in Visual Studio, the final path of a target, or whether a library is used from the build or after installation. They are written as `$<...>` and evaluated when the build files are generated.

## Presets, toolchains and builds on a server
"Which options did you use?" In many teams this is answered with a line of 200 characters in a chat. **Presets** put it into the repository. **Toolchain files** do the same for the compiler, and both together make the build server simple.

### CMakePresets.json

```json
{
  "version": 6,
  "cmakeMinimumRequired": { "major": 3, "minor": 25, "patch": 0 },
  "configurePresets": [
    {
      "name": "base",
      "hidden": true,
      "generator": "Ninja",
      "binaryDir": "${sourceDir}/build/${presetName}"
    },
    {
      "name": "debug",
      "inherits": "base",
      "cacheVariables": { "CMAKE_BUILD_TYPE": "Debug" }
    },
    {
      "name": "ci",
      "inherits": "base",
      "cacheVariables": {
        "CMAKE_BUILD_TYPE": "Release",
        "CMAKE_COMPILE_WARNING_AS_ERROR": "ON"
      }
    }
  ],
  "buildPresets": [
    { "name": "debug", "configurePreset": "debug" },
    { "name": "ci", "configurePreset": "ci" }
  ],
  "testPresets": [
    {
      "name": "ci",
      "configurePreset": "ci",
      "output": { "outputOnFailure": true }
    }
  ]
}
```

Now everyone types the same short commands:

```bash
cmake --list-presets
cmake --preset debug
cmake --build --preset debug
ctest --preset ci
```

Each preset has its own build folder. A hidden preset holds common values, and `inherits` takes them over. VS Code, CLion and Visual Studio read this file and offer the presets in their menus. Personal presets go into `CMakeUserPresets.json`, which is not committed.

### Toolchain files

By default, CMake looks for a compiler of the system. For another compiler, for example for a small device, you write a toolchain file:

```cmake
set(CMAKE_SYSTEM_NAME Linux)
set(CMAKE_SYSTEM_PROCESSOR aarch64)

set(CMAKE_C_COMPILER aarch64-linux-gnu-gcc)
set(CMAKE_CXX_COMPILER aarch64-linux-gnu-g++)

set(CMAKE_FIND_ROOT_PATH /opt/sysroot-arm64)
set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_PACKAGE ONLY)
```

This is **cross-compiling**: the program runs on another machine than the one that builds it. The last lines say: take build tools such as code generators from this computer, but libraries and headers only from the folder with the files of the target system. If this is wrong, CMake finds a library of your own computer, and the linker fails with "incompatible" or "wrong format".

```bash
cmake -S . -B build-arm --toolchain cmake/arm64.cmake
cmake --build build-arm
file build-arm/shop
```

`file` shows for which processor the program is. The toolchain is fixed at the **first** configure of a folder. For another one, take a new folder.

To choose only another compiler for this machine, no file is needed: `-DCMAKE_CXX_COMPILER=clang++`, or the variable `CXX=clang++` at the first configure.

Tests of a cross build cannot run on your machine directly. With `CMAKE_CROSSCOMPILING_EMULATOR`, CTest starts them through an emulator such as QEMU.

### On the build server

```yaml
name: build
on: [push, pull_request]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: sudo apt-get update && sudo apt-get install -y ninja-build
      - run: cmake --preset ci
      - run: cmake --build --preset ci
      - run: ctest --preset ci
```

The server uses the same presets as the developers. So you can repeat a failure on your own machine with three commands. Good habits for such a build:

- Build with at least two compilers, since each has other warnings.
- Begin with a fresh build folder, and store only the compiler cache between runs. An old CMake cache hides errors.
- Run one build with sanitizers. The next lesson explains them.

### Which version do you require?

`cmake_minimum_required(VERSION 3.20...3.30)` says: at least 3.20, and the newer behavior up to 3.30 was tested. Choose the oldest version that your users have and that offers what you need. Newer CMake versions print a warning for very old numbers or refuse them, so raise the number from time to time.

### Exercise

Add a preset `asan` to the file above: a debug build with the option `-fsanitize=address` in its own folder. Which fields do you need?

### Solution

```json
{
  "name": "asan",
  "inherits": "debug",
  "cacheVariables": {
    "CMAKE_CXX_FLAGS": "-fsanitize=address -fno-omit-frame-pointer"
  }
}
```

It inherits generator, folder rule and build type from `debug`, and through that from `base`. The folder becomes `build/asan`, since `${presetName}` is the name of the preset in use. `CMAKE_CXX_FLAGS` is used for linking too, so the option reaches the linker. Here it is right to set this variable, because a preset stands for the person who builds and not for the project.

### Key points

- `CMakePresets.json` stores generator, folder and options under a name, for people, editors and servers.
- A toolchain file describes another compiler and target system, and it is fixed at the first configure.
- When cross-compiling, find programs on this machine but libraries only in the target's folder.
- The build server should run the same presets as the developers.

### Questions

Question: What problem do CMake presets solve?
Answer: They store the options of a configuration in the repository. Developers, IDEs and the build server use the same named settings, so a build can be repeated exactly. Without them, options live in scripts, wikis and memories and differ from person to person.

Question: What is a toolchain file, and when do you need one?
Answer: It names the compiler, the target system and where to look for its libraries. I need it for cross-compiling, such as building for an ARM device on a PC, and package managers use one to add their settings. It must be given at the first configure of a build folder.

Question: You set another compiler with `-DCMAKE_CXX_COMPILER`, but CMake keeps the old one or behaves strangely. Why?
Answer: The compiler is examined and stored at the first configure of the folder. Changing it later is not a clean way, because all results of the checks belong to the old one. I use a new build folder.

## Faster builds and tools that find bugs
A C++ build of half an hour changes how people work: they test less and lose their thread. The first part of this lesson makes builds faster. The second uses the build to find errors that no test shows.

### Measure first

There are two different numbers: a **full** build, important for the build server, and an **incremental** build after one change, important for you. Ask Ninja why it does something with `ninja -C build -d explain`. If a change in one header compiles 800 files, the header is the problem and not the machine.

### Ways to speed

| Step | Helps with | Cost |
|---|---|---|
| Ninja, enough jobs | all | none |
| `ccache` or `sccache` | full builds, changing branches | some disk space |
| fewer includes | incremental builds | work on the code |
| precompiled headers | full builds | hidden dependencies |
| unity build | full builds | name clashes, slower incremental builds |
| faster linker (`lld`, `mold`) | incremental builds | another tool |

**ccache** stores the results of the compiler. If the same source with the same options was compiled before, the stored result is used, even after you deleted the build folder:

```bash
cmake -S . -B build -G Ninja -DCMAKE_CXX_COMPILER_LAUNCHER=ccache
ccache --show-stats
```

**Precompiled headers** let the compiler read large headers once: `target_precompile_headers(shop PRIVATE <vector> <string>)`. The files then compile even if you forgot an include, so do one build without this from time to time.

A **unity build** joins several source files into one before compiling, with `-DCMAKE_UNITY_BUILD=ON`. Two files with a static function of the same name then clash.

**Fewer includes** help longest. In a header, `class Order;` as a forward declaration is enough if you only use a pointer or a reference. The full include goes into the `.cpp` file. C++ **modules** are the long-term answer to slow headers. Support in compilers and in CMake is growing, but check that all your tools have it before you build on it.

### One option for your tools

```bash
cmake -S . -B build -DCMAKE_EXPORT_COMPILE_COMMANDS=ON
```

This writes `build/compile_commands.json`, with the exact command for each file. Language servers such as clangd and checkers such as clang-tidy need it. If your editor marks correct includes as errors, this file is usually missing. Many people put a link to it into the source folder. It works with Make and Ninja generators.

### Sanitizers

A **sanitizer** is a set of checks that the compiler builds into the program. It finds errors in memory that otherwise stay silent:

```bash
cat > bug.cpp <<'END'
#include <vector>
int main() {
  std::vector<int> prices(3, 10);
  int *p = prices.data();
  return p[3] == 7;
}
END
c++ -std=c++20 -g -fsanitize=address bug.cpp -o bug
./bug 2>&1 | grep -o "heap-buffer-overflow" | head -n 1
```

Output:
```text
heap-buffer-overflow
```

The program reads the fourth element of three. Without the sanitizer it would simply end. The full report names the line and where the memory was allocated.

| Option | Finds |
|---|---|
| `-fsanitize=address` | access outside of memory, use after free, leaks (on Linux) |
| `-fsanitize=undefined` | overflow of signed numbers, wrong shifts, null pointers |
| `-fsanitize=thread` | data races between threads |

Address and undefined go together. Thread needs a build of its own. The program becomes two to ten times slower, so use them for tests and not for users. The option must be given for compiling **and** linking.

### Static checks and coverage

```bash
cmake -S . -B build -DCMAKE_CXX_CLANG_TIDY="clang-tidy;-checks=bugprone-*"
```

clang-tidy then runs for each file that is compiled. For coverage with GCC or Clang, compile with `--coverage`, run the tests, and make a report with `gcovr`. Keep each of these in a build folder and preset of its own.

### Exercise

After a change in `config.h`, 600 of 700 files are compiled. The header has 40 constants and includes five large headers. Suggest three steps, in the order of effect for effort.

### Solution

1. Look at which of the five includes the header really needs. With forward declarations, most may move to the `.cpp` files. This makes every compile faster, not only this one.
2. Split the header by topic: network, database, user interface. A file then includes only what it uses, and a change hits a part.
3. Move values that change often out of the header: declare `extern const int kTimeout;` and define it in one `.cpp`. A new value then compiles one file and links.

Buying a faster machine or using `ccache` helps with full builds, but not with this change, because the content of the header is really new for all 600 files.

### Key points

- Separate full builds from incremental ones, and measure before you change something.
- Ninja and `ccache` are cheap wins, and fewer includes are the lasting one.
- `CMAKE_EXPORT_COMPILE_COMMANDS` gives editors and checkers the exact commands.
- Run the tests in a separate build with address and undefined sanitizers.

### Questions

Question: How would you speed up a slow C++ build?
Answer: First I find out whether the full or the incremental build is the problem. For full builds, Ninja with enough jobs and `ccache` help at once. For incremental ones, I look at which headers cause many files to compile, remove includes, and split them. A faster linker helps when linking dominates.

Question: What does the address sanitizer find, and why not always use it?
Answer: It finds reads and writes outside of allocated memory, use after free, and on Linux leaks, with a report of the line. The program needs much more memory and time, so it is for tests. I run it in a separate build on the server for every change.

Question: What is `compile_commands.json`?
Answer: A list with the exact compiler command for each source file. CMake writes it when `CMAKE_EXPORT_COMPILE_COMMANDS` is on. Language servers and static checkers read it, so that they see the same include folders and macros as the build.

Question: What are the disadvantages of a unity build?
Answer: Files that were separate are now one unit, so static names and macros can clash, and missing includes are hidden. After a small change, a larger unit must be compiled. It is good for full builds, and one normal build should still run to find missing includes.

## Project: a library that others can install and use
You have written a useful library. Now another team wants to write `find_package(Money)` and use it. For this you must install it properly. This lesson goes through the whole way, from the folder to the user's program, and you can follow it on your machine.

### The library

```text
money/
  CMakeLists.txt
  include/money/money.h
  src/money.cpp
  cmake/MoneyConfig.cmake.in
```

The header lies in a folder with the name of the library, so users write `#include "money/money.h"`, and two libraries with a `util.h` cannot clash.

```cmake
cmake_minimum_required(VERSION 3.20)
project(Money VERSION 2.1.0 LANGUAGES CXX)

add_library(money src/money.cpp)
add_library(Money::money ALIAS money)
target_compile_features(money PUBLIC cxx_std_20)
target_include_directories(money PUBLIC
  $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/include>
  $<INSTALL_INTERFACE:include>
)

include(GNUInstallDirs)
install(TARGETS money EXPORT MoneyTargets)
install(DIRECTORY include/ DESTINATION ${CMAKE_INSTALL_INCLUDEDIR})
install(EXPORT MoneyTargets
  NAMESPACE Money::
  DESTINATION ${CMAKE_INSTALL_LIBDIR}/cmake/Money
)

include(CMakePackageConfigHelpers)
configure_package_config_file(cmake/MoneyConfig.cmake.in
  ${CMAKE_CURRENT_BINARY_DIR}/MoneyConfig.cmake
  INSTALL_DESTINATION ${CMAKE_INSTALL_LIBDIR}/cmake/Money
)
write_basic_package_version_file(
  ${CMAKE_CURRENT_BINARY_DIR}/MoneyConfigVersion.cmake
  COMPATIBILITY SameMajorVersion
)
install(FILES
  ${CMAKE_CURRENT_BINARY_DIR}/MoneyConfig.cmake
  ${CMAKE_CURRENT_BINARY_DIR}/MoneyConfigVersion.cmake
  DESTINATION ${CMAKE_INSTALL_LIBDIR}/cmake/Money
)
```

And the small template `cmake/MoneyConfig.cmake.in`:

```cmake
@PACKAGE_INIT@
include("${CMAKE_CURRENT_LIST_DIR}/MoneyTargets.cmake")
check_required_components(Money)
```

### What each part does

1. **Two include folders.** While you build, the headers are in your source folder. After installing, they are in `include` below the place of installation. `BUILD_INTERFACE` and `INSTALL_INTERFACE` give the right one for each case. A path of your computer in the installed files would break at every user.
2. **`install(TARGETS ... EXPORT)`** installs the library file and notes the target for the export.
3. **`install(DIRECTORY include/ ...)`** copies the headers. The slash at the end means the content of the folder.
4. **`install(EXPORT)`** writes `MoneyTargets.cmake`, which creates the imported target `Money::money` for the user, with all public settings.
5. **`MoneyConfig.cmake`** is the file that `find_package(Money)` looks for. If your library needs others publicly, find them here, with `include(CMakeFindDependencyMacro)` and `find_dependency(ZLIB)`.
6. **The version file** answers whether an asked version fits. `SameMajorVersion` means that 2.1.0 is right for a request for 2.0, but not for 1.0 or 3.0.

`GNUInstallDirs` gives the usual folder names of the system, such as `lib` or `lib64`.

### Install and use

```bash
cmake -S money -B money/build -DCMAKE_BUILD_TYPE=Release
cmake --build money/build
cmake --install money/build --prefix ~/libs
```

`--prefix` chooses the place. Without it, it would be a system folder such as `/usr/local`, which needs administrator rights. The user's project:

```cmake
cmake_minimum_required(VERSION 3.20)
project(shop LANGUAGES CXX)
find_package(Money 2.0 REQUIRED)
add_executable(shop main.cpp)
target_link_libraries(shop PRIVATE Money::money)
```

```bash
cmake -S shop -B shop/build -DCMAKE_PREFIX_PATH=$HOME/libs
cmake --build shop/build
```

Because of the alias at the beginning, `Money::money` is the right name in both cases: with an installed library, and when the project is included by `FetchContent` or `add_subdirectory`.

### Test what you ship

The library's own tests do not see mistakes in the installation: a header that is missing, or a path of your computer. So let the build server install into an empty folder and build a small user project like the one above. This ten-line test finds most of the faults before your users do.

**CPack** can go one step further and make archives or packages: `include(CPack)` at the end of the file, and then `cpack -G TGZ` in the build folder.

### Exercise

Version 2.2.0 of the library uses ZLIB, but only inside `money.cpp`, linked with `PRIVATE`. The library is static. A user's configure step now fails: the link interface of `Money::money` contains `ZLIB::ZLIB`, but the target was not found. Why, and how do you repair it?

### Solution

```cmake
@PACKAGE_INIT@
include(CMakeFindDependencyMacro)
find_dependency(ZLIB)
include("${CMAKE_CURRENT_LIST_DIR}/MoneyTargets.cmake")
check_required_components(Money)
```

A static library does not contain the code of ZLIB. The user's program must link it too, so the exported target names `ZLIB::ZLIB`, although the link is private. The configuration file must therefore find it first. With a shared library, this would not be necessary, because the link is already made. The test with a small user project would have shown the error.

### Key points

- Install the target, the headers, the export and a configuration file, and `find_package` works.
- Give include folders with `BUILD_INTERFACE` and `INSTALL_INTERFACE`, so that no local path is shipped.
- Offer the same name with `::` through an alias and through the export.
- Test the installed library with a small user project.

### Questions

Question: What must a library install so that others can use it with `find_package`?
Answer: The library file, the public headers, an exported targets file, a configuration file with the name of the package, and a version file. The targets file creates an imported target with include folders and options, and the configuration file also finds public dependencies.

Question: Why does a private dependency of a static library matter for its users?
Answer: A static library holds only its own object code. The final program must link the dependency as well, so CMake passes the link requirement on, although headers and options stay hidden. The package's configuration file has to find it with `find_dependency`.

Question: Your installed library works on your computer but fails for others with a missing include folder. What happened?
Answer: Probably the path of my source or build folder is in the exported target. The include folder must be split into `BUILD_INTERFACE` for my build and `INSTALL_INTERFACE:include` for the installed form. A test build against an installation in an empty folder finds this.
