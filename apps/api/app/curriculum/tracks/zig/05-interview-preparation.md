---
title: Interview preparation
level: advanced
---

## Tricky questions about the language
Zig interviews are usually for system work, so the questions mix the language with memory, processors and C. The interviewer knows that Zig is young. A good answer explains the idea and says where versions differ. This lesson collects the typical traps.

### Find the mistakes

Read each piece and name the problem before you go on.

```zig
fn first(allocator: std.mem.Allocator) ![]u8 {
    const text = try allocator.alloc(u8, 3);
    defer allocator.free(text);
    @memcpy(text, "abc");
    return text;
}
```

The `defer` frees the memory that is returned. It must be `errdefer`, or nothing at all here, because no later step can fail.

```zig
var list: std.ArrayList(u32) = .empty;
try list.append(allocator, 1);
const head = &list.items[0];
try list.append(allocator, 2);
head.* = 5;
```

The second `append` may move the items. `head` then leads to freed memory. Reserve the room first, or keep the position 0.

```zig
fn isLast(items: []const u8, i: usize) bool {
    return i == items.len - 1;
}
```

With an empty slice, `items.len - 1` goes below zero for a type without a sign. That stops the program in checked builds and gives a huge number or worse in fast ones. Write `i + 1 == items.len`.

### Words that sound alike

| Pair | The difference |
|---|---|
| `error` and `panic` | a value that the caller handles, against the end of the program |
| `undefined` and `null` | no meaningful value yet, against "nothing" as a valid value |
| `defer` and `errdefer` | at the end of the block always, against only on an error |
| `const` and `comptime` | does not change, against known during compilation |
| `[]const u8` and `[:0]const u8` | bytes with a length, against the same with a promised zero |
| `@as` and `@intCast` | states a type without risk, against a promise that a value fits |
| `unreachable` and `@panic` | undefined in fast builds, against a stop in every mode |

### How do you write an interface?

Zig has no keyword for interfaces. This question comes up often, and there are three answers:

1. **`anytype` or a type parameter.** The compiler creates code for each type. It is the fastest way, and a missing function is a compile error. All types must be known when the program is built.
2. **A tagged union** with one form per type. The `switch` picks the right function. It fits a closed set of types that you own.
3. **A struct with a pointer and function pointers.** This is what `std.mem.Allocator` does: `ptr: *anyopaque` leads to the object, and a table of functions knows how to use it. It works for types that are added later and costs an indirect call.

```zig
const std = @import("std");

const Shape = struct {
    ptr: *const anyopaque,
    areaFn: *const fn (*const anyopaque) u32,

    fn area(self: Shape) u32 {
        return self.areaFn(self.ptr);
    }
};

const Square = struct {
    side: u32,

    fn area(raw: *const anyopaque) u32 {
        const self: *const Square = @ptrCast(@alignCast(raw));
        return self.side * self.side;
    }

    fn shape(self: *const Square) Shape {
        return .{ .ptr = self, .areaFn = area };
    }
};

test "call through the interface" {
    const square = Square{ .side = 4 };
    try std.testing.expectEqual(@as(u32, 16), square.shape().area());
}
```

Say when you would use each one. The first is the default, the second is for data, and the third is for plugins and for borders between large parts.

### Zig, C and Rust

| Topic | C | Zig | Rust |
|---|---|---|---|
| Null pointers | possible everywhere | only with `?` | only with `Option` |
| Bounds checks | none | in checked modes | on by default in every mode |
| Use after free | possible | possible, tools help | refused by the compiler in safe code |
| Errors | by habit | error unions | `Result` |
| Generics | macros | compile-time code | traits and generics |
| Hidden behavior | macros can hide much | none by design | destructors run by themselves |
| State | very stable | changes before 1.0 | stable |

A fair summary: Zig fixes the everyday problems of C and stays simple. Rust proves more at compile time and asks for more thought about ownership.

### Exercise

Explain in a few sentences why this test can pass although the function is wrong, and how you would notice.

```zig
fn middle(low: u32, high: u32) u32 {
    return (low + high) / 2;
}

test "middle" {
    try std.testing.expectEqual(@as(u32, 5), middle(0, 10));
}
```

### Solution

The sum overflows for large values, for example two numbers above 2,147,483,648. The test uses only small ones. In a checked build such a call stops the program, and in a fast one the result is undefined.

Write `low + (high - low) / 2`, which stays in range when `low <= high`. A test with the largest `u32` value for both arguments would have found it. Say in the interview that limits belong into every table of test cases.

### Key points

- Look for `defer` on returned memory, pointers into growing lists and `len - 1`.
- `unreachable` is undefined in fast builds, while `@panic` always stops.
- Interfaces are written with type parameters, tagged unions or function pointers.
- Zig leaves lifetimes to the programmer, and Rust checks them.
- Mention the version when an answer depends on it.

### Questions

Question: What is wrong with the condition `i < items.len - 1` in Zig?
Answer: If the slice is empty, the length is 0 and the type usize has no negative numbers. The subtraction stops the program in checked builds and is undefined in fast ones. Write `i + 1 < items.len`.

Question: How does std.mem.Allocator work inside?
Answer: It is a small struct with a pointer to the real allocator and a pointer to a table of functions. A call goes through that table. So any allocator can be passed as the same type, at the cost of an indirect call.

Question: What is the difference between unreachable and @panic?
Answer: Both stop the program in checked builds. In ReleaseFast and ReleaseSmall, reaching `unreachable` is undefined, and the compiler uses it to make code smaller. `@panic` stops the program in every mode.

Question: Why would a team choose Zig over Rust for a small device?
Answer: Zig gives exact control of memory with few concepts, works directly with C headers, and cross-compiles without extra tools. The team accepts that lifetimes are not checked and that the language still changes. If safety proofs matter most, Rust is the better fit.

## Scenario questions with full answers
The longer questions describe a situation at work. Say first how you confirm the problem, then the likely causes in order, then the fix, and last how you prevent it. Here are five that fit Zig.

### Scenario 1: memory grows in a server

*A service written in Zig uses more memory every hour.*

Confirm it with the numbers of the operating system, and find out whether growth follows the number of requests. Then run the service with the debug allocator of the standard library and stop it after some requests. It prints each allocation that was never freed, with the place where it was made.

The likely causes, in order:

1. A `free` is missing on an error path, so look for `errdefer`.
2. One arena is used for the whole life of the server. It never gives anything back.
3. A cache or list has no limit. This is not a leak in the strict sense, and the allocator will not report it if `deinit` runs at the end.

The usual design against all of this is an arena for each request. Everything that the request needs goes there, and the arena is reset at the end. `arena.reset(.retain_capacity)` keeps the blocks for the next request, so the system is not asked again. Things that live longer go through a different allocator, by a clear decision.

### Scenario 2: it crashes only in the release

*All tests pass. The program built with `ReleaseFast` gives wrong results on real data.*

First build the same code as `ReleaseSafe` and run it with the same data. If the cause is an overflow, a wrong index or a wrong cast, the program now stops with the exact line. If it does not stop, look for what the checks cannot see: reading `undefined` memory, use after free, or a data race. Valgrind or a thread sanitizer helps there.

Prevention: run the tests in several modes on the build server, `zig build test` with `-Doptimize=Debug` and with `ReleaseSafe`. Feed the parser with random bytes, which is called **fuzzing**. Ship `ReleaseSafe` unless measurements demand something else.

### Scenario 3: design a cache with a size limit

*Design a cache with a limit that drops the entry that was not used for the longest time.*

Say the parts: a hash map from the key to a node, and a doubly linked list of the nodes in order of use. A lookup finds the node in the map and moves it to the front. When the cache is full, the last node is removed from the list and the map. All steps take constant time.

Then name the points that are special in Zig:

- The nodes must have fixed addresses, because the list points at them. Allocate each with `create`, or take them from an array of fixed size that is allocated once. The second is better: there are no allocations while running, and `init` is the only function that can fail.
- The cache owns copies of its text keys and frees them when an entry goes.
- `getOrPut` and an allocation that fails after it can leave an entry without a value. Allocate first, or remove the entry in an `errdefer`.
- With threads, a lookup also changes the list, so even reading needs the lock.

### Scenario 4: a team wants to adopt Zig

*Your manager asks whether the next tool should be written in Zig.*

Give both sides. For it speak: simple language, great work with C, easy builds for many systems, small programs without a runtime. Against it: no version 1.0 yet, so upgrades cost time. There are fewer libraries, fewer developers, and no compiler checks for lifetimes.

Then propose a small step: use it for one tool with a clear border, fix the compiler version in the repository, and plan an upgrade once or twice a year. Decide again with that experience. For a public service that handles hostile data, name safer options too.

### Scenario 5: review this function

```zig
fn readName(allocator: std.mem.Allocator, input: []const u8) []const u8 {
    const end = std.mem.indexOfScalar(u8, input, ',') orelse unreachable;
    const name = allocator.alloc(u8, end) catch unreachable;
    @memcpy(name, input[0..end]);
    return name;
}
```

A strong review says:

- A missing comma is normal in input, so `unreachable` is wrong. In a fast build it is undefined behavior that a stranger can trigger. Return an error.
- Running out of memory is an error too. Use `try`, and let the return type be `![]u8`.
- `alloc` with `@memcpy` is the same as `allocator.dupe(u8, input[0..end])`.
- Nothing says who frees the result. Add a comment.
- Perhaps no copy is needed. Returning `input[0..end]` would allocate nothing, if the caller keeps the input alive.

```zig
/// The result points into `input`.
fn readName(input: []const u8) error{MissingComma}![]const u8 {
    const end = std.mem.indexOfScalar(u8, input, ',') orelse
        return error.MissingComma;
    return input[0..end];
}
```

### Exercise

You get two minutes: *"Our Zig program must run on a device with 64 kilobytes of memory. How do you design its memory use?"* Write the answer in four points.

### Solution

1. No general heap. All buffers have a fixed size and are declared at the start, so the use of memory is known when the program is built.
2. Where a library needs an allocator, it gets a fixed buffer allocator over one of these arrays. When it is full, the call returns an error that the program handles.
3. Structs are kept small: `packed` for flags, small integer types, positions of 16 bits in place of pointers, and tables computed at compile time that stay in the read-only memory.
4. Build with `ReleaseSmall`, but keep the checks on in the code that reads from outside, with `@setRuntimeSafety(true)`. Watch the depth of the stack, and avoid recursion.

### Key points

- Rebuild a failing release with `ReleaseSafe` before you guess.
- One arena per request makes leaks nearly impossible.
- Nodes that others point at need fixed addresses.
- Input errors are errors, never `unreachable`.
- Give both sides when you are asked whether to use Zig.

### Questions

Question: Your Zig service leaks memory only when requests fail. Where do you look?
Answer: At functions that allocate something and then do another step that can fail. If they lack an errdefer, the first allocation is lost when the second step returns an error. A test with a failing allocator shows each such place.

Question: Why is an arena per request a good design for a server?
Answer: All memory of the request is freed in one step at the end, on success and on error. Single frees are not needed, so none can be forgotten. It is also fast, because allocation in an arena is mostly moving a position.

Question: What do you do when a program works in Debug but not in ReleaseFast?
Answer: I build it as ReleaseSafe and run the same input, because the checks then stop at overflow, wrong indexes and bad casts. If nothing is found, I search for undefined memory, use after free and data races with other tools. The bug is almost always in the program and was hidden before.

Question: How do you keep a Zig project stable while the language still changes?
Answer: I fix the compiler version in the repository and on the build server, so everybody uses the same one. Dependencies are fixed by their hash. Upgrades are done as separate work, with the full test suite, and not mixed with new features.
