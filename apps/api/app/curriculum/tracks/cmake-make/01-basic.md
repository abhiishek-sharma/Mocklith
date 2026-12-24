---
title: The basics
level: basic
---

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

### Key points

- It compiles cart.c again and then links the app.

### Questions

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

### Key points

- Configuring reads CMakeLists.txt, finds the compiler and writes files for a build tool such as Ninja or Make.

### Questions

Question: What is the difference between configuring and building with CMake?
Answer: Configuring reads CMakeLists.txt, finds the compiler and writes files for a build tool such as Ninja or Make. Building then runs that tool to compile and link the program.
