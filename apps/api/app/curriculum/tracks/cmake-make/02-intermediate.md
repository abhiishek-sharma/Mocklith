---
title: Going further
level: intermediate
---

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

### Key points

- The object files do not depend on the header, so some were not compiled again and still use the old layout.

### Questions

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

### Key points

- Look at the public headers.

### Questions

Question: How do you decide between PUBLIC and PRIVATE when you link one library to another?
Answer: Look at the public headers. If they use types or headers from the other library, users need it too, so the link is PUBLIC. If only the source files use it, PRIVATE keeps it out of their build.
