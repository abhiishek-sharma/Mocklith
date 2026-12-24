---
title: In depth
level: advanced
---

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

### Key points

- The rules do not name every real dependency, so the right order was only luck in a single job.

### Questions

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

### Key points

- Use find_package when the system or a package manager supplies the library, which keeps builds short.

### Questions

Question: When would you choose find_package, and when FetchContent?
Answer: Use find_package when the system or a package manager supplies the library, which keeps builds short. Use FetchContent when everyone must build the same version with the same flags, and accept longer builds for it.
