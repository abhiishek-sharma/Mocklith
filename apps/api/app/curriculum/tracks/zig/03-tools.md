---
title: Tests, builds and C code
level: intermediate
---

## Testing and debugging Zig code
Tests are part of the language. You have used them in every lesson, and here you learn to use them as a tool for finding bugs, together with the messages that Zig gives you.

### Where tests live

A `test` block can stand in any file, next to the code that it checks. It can also reach private functions. Normal builds leave tests out completely.

```zig
const std = @import("std");
const testing = std.testing;

fn slug(buffer: []u8, text: []const u8) []const u8 {
    var used: usize = 0;
    for (text) |byte| {
        const lower = std.ascii.toLower(byte);
        const good = std.ascii.isAlphanumeric(lower);
        if (good) {
            buffer[used] = lower;
            used += 1;
        } else if (used > 0 and buffer[used - 1] != '-') {
            buffer[used] = '-';
            used += 1;
        }
    }
    return buffer[0..used];
}

test slug {
    var buffer: [32]u8 = undefined;
    try testing.expectEqualStrings("hello-zig", slug(&buffer, "Hello  Zig"));
    try testing.expectEqualStrings("", slug(&buffer, ""));
}
```

`test slug` uses the name of the function, so the test also serves as an example in the documentation. `zig test file.zig` runs all tests of a file, and `--test-filter slug` only those whose name contains the text.

In a project, tests in other files run only if the test root reaches these files. A common line in the main file is `test { _ = @import("parser.zig"); }`.

| Function | Checks |
|---|---|
| `expect(condition)` | that it is true |
| `expectEqual(expected, actual)` | equal values |
| `expectEqualStrings(a, b)` | text, and shows the first difference |
| `expectEqualSlices(T, a, b)` | items of slices |
| `expectError(error.X, value)` | a certain error |
| `expectApproxEqAbs(a, b, 0.001)` | floats within a distance |

`expectEqual` on two slices compares pointers and lengths, not the content. That is why there are separate functions for text and slices.

### Tests that find memory bugs

Always pass `std.testing.allocator` in tests. It reports leaks with the place where the memory was allocated. For error paths, use `std.testing.checkAllAllocationFailures`, as shown with `errdefer`.

### Tests for many inputs

Write a table and loop over it:

```zig
const std = @import("std");

fn grade(points: u8) u8 {
    return switch (points) {
        90...100 => 'A',
        50...89 => 'B',
        else => 'C',
    };
}

test "limits of each grade" {
    const Case = struct { points: u8, want: u8 };
    const cases = [_]Case{
        .{ .points = 100, .want = 'A' },
        .{ .points = 90, .want = 'A' },
        .{ .points = 89, .want = 'B' },
        .{ .points = 49, .want = 'C' },
    };
    for (cases) |case| {
        errdefer std.debug.print("failed for {d}\n", .{case.points});
        try std.testing.expectEqual(case.want, grade(case.points));
    }
}
```

The `errdefer` line prints which case failed. It stays silent when all is well. This is a nice small use of the keyword.

Test the limits: the first and last value of each range, zero, the empty slice and the largest number.

### Reading a crash

In a checked build, a mistake stops the program with a **panic**. The message names the reason, such as "integer overflow" or "index out of bounds", and a stack trace shows the file and line of each call. Read it from the top and stop at the first line that is your own code.

When an error leaves `main`, you see an **error return trace**. It is different from a stack trace: it lists the places through which the error was passed on, so you find where it began, even if many functions used `try`.

### Printing and debugging

- `std.debug.print("{any}\n", .{value})` prints any value, also structs.
- `std.debug.assert(condition)` states what must be true. In checked builds it stops the program. In fast builds the compiler may assume that it is true, so never use it to check input.
- `std.log.info("...", .{})` writes messages with a level that can be set for the whole program.
- `@breakpoint()` stops in the debugger. Programs from Zig work with `gdb` and `lldb`.
- `@src()` gives the current file and line.
- Tools such as Valgrind also work on Linux.

### Learning from compile errors

Zig compiles only code that is used. A function with a mistake in its body may stay unnoticed until something calls it. So a library needs a test that calls each public function. `std.testing.refAllDecls(@This())` in a test makes the compiler look at all declarations of a file.

Common messages for beginners:

| Message | Meaning |
|---|---|
| unused local constant | use it, or write `_ = name;` |
| local variable is never mutated | write `const` |
| error is ignored | add `try` or `catch` |
| expected type `u8`, found `u32` | convert with `@intCast` if you know that it fits |

### Exercise

A test does `try std.testing.expectEqual("tea", name)` where `name` is a `[]const u8` with the text tea. Why is this the wrong check, and what do you write?

### Solution

The two values have different types, a pointer to a constant array and a slice, and even with equal types only the address and the length would be compared. The text itself would not be looked at. Write `try std.testing.expectEqualStrings("tea", name)`. If it fails, it also shows the position of the first difference.

### Key points

- Tests stand next to the code and are left out of normal builds.
- Pass the testing allocator to find leaks.
- Use the string and slice checks for content.
- An error return trace shows the way of an error through the functions.
- Zig checks only code that is used, so call every function in a test.

### Questions

Question: Why can a Zig library with a type error in a function still compile?
Answer: Zig analyzes functions only when something uses them. An unused function is hardly checked. Tests that call each public function, or refAllDecls, make sure that everything is analyzed.

Question: What is an error return trace?
Answer: It lists the places where an error was returned and passed on with try, from the origin to the end. A normal stack trace shows only the calls that are active now. The return trace helps because the function where the error began has already ended.

Question: Why must you not check user input with std.debug.assert?
Answer: In fast builds the check is gone, and the compiler may assume that the condition holds. A wrong input then leads to undefined behavior. Input needs an if with an error, and assert is for facts that only a programming mistake could break.

Question: How do you find a missing errdefer with a test?
Answer: Let the allocations fail one after another, with checkAllAllocationFailures or a failing allocator, and use the testing allocator below it. If an early allocation is not freed when a later one fails, the leak is reported.

## The build system, packages and C code
`zig run` is enough for one file. A project has several files, options, tests and libraries, perhaps in C. Zig describes the build in Zig itself, in the file `build.zig`. You need no other tool.

### Several files

`@import("cart.zig")` returns the file as a struct. Only declarations with `pub` are visible.

```zig
const cart = @import("cart.zig");
const Item = cart.Item;
```

### build.zig

`zig init` creates a project with examples. A small build file looks like this:

```zig
const std = @import("std");

pub fn build(b: *std.Build) void {
    const target = b.standardTargetOptions(.{});
    const optimize = b.standardOptimizeOption(.{});

    const root = b.createModule(.{
        .root_source_file = b.path("src/main.zig"),
        .target = target,
        .optimize = optimize,
    });
    const exe = b.addExecutable(.{ .name = "shop", .root_module = root });
    b.installArtifact(exe);

    const run = b.addRunArtifact(exe);
    b.step("run", "Start the program").dependOn(&run.step);

    const tests = b.addTest(.{ .root_module = root });
    const run_tests = b.addRunArtifact(tests);
    b.step("test", "Run the tests").dependOn(&run_tests.step);
}
```

The function does not build anything. It describes a graph of **steps** and what each one needs. Zig then runs the steps that you ask for, several at a time, and skips what has not changed.

> The exact field names in `build.zig` changed in several releases. Older files give `root_source_file` directly to `addExecutable`. If a build file fails after an upgrade, compare it with the one that `zig init` of your version creates.

```bash
zig build
zig build run
zig build test
zig build -Doptimize=ReleaseSafe
zig build -Dtarget=aarch64-linux
```

The last line builds for another processor and system. This is **cross-compiling**, and it works without extra tools, because Zig brings what it needs for many targets. A program built with `-Dtarget=x86_64-linux-musl` contains its C library and runs on every Linux of that processor type.

### Packages

There is no central registry. A dependency is an address with a hash, listed in `build.zig.zon`. `zig fetch --save` with the address of an archive adds it. The hash makes sure that everybody gets exactly the same content. In `build.zig` you take the module with `b.dependency(...)` and add it to yours with `addImport`.

Keep dependencies few. Each one must work with your version of Zig.

### Calling C

Zig can call C functions directly, without wrapper code. You declare the function, or let Zig read the header.

```zig
extern "c" fn strlen(text: [*:0]const u8) usize;

fn lengthInC(text: [:0]const u8) usize {
    return strlen(text.ptr);
}
```

The program must be linked with the C library: `zig run main.zig -lc`, or `link_libc = true` in the options of the module.

For whole headers, `zig translate-c header.h` prints the Zig form of the declarations. Many projects use the built-in `@cImport` with `@cInclude("sqlite3.h")`. Newer versions move this work into the build file, as a step that translates the header into a module. Either way, you then call `c.function_name(...)`.

| C | Zig |
|---|---|
| `int`, `long` | `c_int`, `c_long` |
| `char *` that ends with zero | `[*:0]u8` |
| `void *` | `?*anyopaque` |
| `struct` | `extern struct` |
| a function that may return `NULL` | a return type with `?` |

At the border you are responsible. C does not know lengths, errors or allocators. Good practice is one Zig file that wraps the library: it checks return codes and turns them into errors, turns pointers with lengths into slices, and offers `init` and `deinit`. The rest of the program never sees C types.

### Being called from C

`export fn` makes a function visible with a C name and the C calling rules:

```zig
export fn shop_total(prices: [*]const u32, count: usize) u32 {
    var total: u32 = 0;
    for (prices[0..count]) |price| total +%= price;
    return total;
}
```

`zig build-lib` then creates a library that C, Python and others can load. An exported function cannot return a Zig error, so use number codes.

### Zig as a C compiler

`zig cc` works like a C compiler, and `zig c++` like one for C++. A build file can compile C files with `addCSourceFiles`. Some teams use only this part: it gives an existing C project cross-compiling and one tool on all systems. It is also a way to move to Zig slowly, file by file.

### Exercise

You wrap a C function `int db_open(const char *path, db **out)`, which returns 0 on success. Write the Zig function `open` that callers should use. Assume the declarations below.

```zig
const Db = opaque {};
extern "c" fn db_open(path: [*:0]const u8, out: *?*Db) c_int;
```

### Solution

```zig
fn open(path: [:0]const u8) error{OpenFailed}!*Db {
    var db: ?*Db = null;
    if (db_open(path.ptr, &db) != 0) return error.OpenFailed;
    return db orelse error.OpenFailed;
}
```

The parameter type `[:0]const u8` promises the zero at the end. The code number becomes an error, and the pointer that may be null becomes one that cannot be. `opaque {}` is a type whose inside is unknown, so nobody can copy it by accident.

### Key points

- `build.zig` describes steps, and `zig build` runs them.
- Cross-compiling needs only a target option.
- Packages are addresses with a hash in `build.zig.zon`.
- C functions can be called directly, and one wrapper file should hide them.
- `export fn` and `zig cc` let Zig and C live in one project.

### Questions

Question: How does Zig make cross-compiling easy?
Answer: The compiler can produce code for many processors and systems, and it brings the files that are needed to link C programs for them. You give a target such as aarch64-linux and get a program for it. No separate toolchain must be installed.

Question: Why wrap a C library in one Zig file and not call it everywhere?
Answer: The wrapper turns return codes into errors, pointers with lengths into slices and possible nulls into optionals. The rest of the program then has the checks of Zig. If the library changes, only one file must change.

Question: What does the hash of a package in build.zig.zon protect against?
Answer: It identifies the exact content of the dependency. If the file behind the address changes, by accident or by an attack, the hash no longer fits and the build stops. Everybody builds with the same code.

Question: How would you bring Zig into a large C project?
Answer: I would first build the existing code with `zig cc` or a build file, without changing it. Then I would write new parts in Zig and export functions for the C side. After that, single C files can be replaced one by one, with tests at the border.
