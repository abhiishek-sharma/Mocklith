---
title: Zig
group: languages
summary: Write low-level code with explicit memory, clear errors and code that runs while compiling.
aliases: Ziglang, Zig language
---

# Basic

## Errors are values you must handle
Zig has no exceptions. A function that can fail has a return type with `!`, such as `PortError!u16`. This means it gives either an error or a number. You cannot use the number until you deal with the error, and the compiler does not let you ignore it. `try` passes the error up to the caller. `catch` gives a default value or runs a block. You can also `switch` on the error to handle each case. Nothing jumps out of a function in a hidden way, so you can see from the code where it may leave. An error is only a name. It carries no message or data, so return details in another way when callers need them.

```zig
const std = @import("std");

const PortError = error{ Empty, OutOfRange };

fn checkPort(value: u32) PortError!u16 {
    if (value == 0) return error.Empty;
    if (value > 65535) return error.OutOfRange;
    return @intCast(value);
}

test "a bad port falls back to a default" {
    const port = checkPort(70000) catch 8080;
    try std.testing.expectEqual(@as(u16, 8080), port);
}

test "the error can be checked" {
    try std.testing.expectError(error.Empty, checkPort(0));
}
```

Question: What is the difference between try and catch in Zig?
Answer: try passes the error to the caller and leaves the function, while catch handles it on the spot, for example with a default value. In both cases the error cannot be ignored by accident.

## Slices and optional values
In C, a pointer does not say how many items it points at, and it may be null. Zig separates these ideas. A slice, written `[]const u8`, is a pointer together with a length, so an index can be checked. A normal pointer cannot be null. When a value may be missing, the type says so with a question mark: `?usize` is a number or `null`. You must unwrap it with `if`, `orelse` or `.?` before you use it. Text is just a slice of bytes, so its length counts bytes, not letters. A slice does not own its memory. If the memory behind it is freed, using the slice is a bug that the compiler does not find.

```zig
const std = @import("std");

fn indexOf(items: []const u8, wanted: u8) ?usize {
    for (items, 0..) |item, i| {
        if (item == wanted) return i;
    }
    return null;
}

test "find a letter" {
    try std.testing.expectEqual(@as(?usize, 1), indexOf("cat", 'a'));
    try std.testing.expect(indexOf("cat", 'z') == null);

    const position = indexOf("cat", 'z') orelse 0;
    try std.testing.expectEqual(@as(usize, 0), position);
}
```

Question: What two problems of C pointers do slices and optionals solve?
Answer: A slice carries its length, so an index can be checked against it. An optional shows in the type that a value may be missing, so you must handle null before you use it.

# Intermediate

## Allocators are passed in
Zig has no hidden memory allocation. A function that needs heap memory takes an allocator as an argument, so you see from its signature that it allocates, and the caller chooses how. An arena fits work that ends all at once, such as one request: you free everything in a single step. A fixed buffer allocator uses memory you already have and never asks the system. The testing allocator fails a test when memory is not freed, so leaks show up early. Allocation can fail, so it returns an error that you must handle. Write down who frees the result. The compiler does not track that for you.

```zig
const std = @import("std");

/// The caller owns the result and must free it.
fn repeat(allocator: std.mem.Allocator, byte: u8, count: usize) ![]u8 {
    const buffer = try allocator.alloc(u8, count);
    @memset(buffer, byte);
    return buffer;
}

test "repeat a byte without a leak" {
    const allocator = std.testing.allocator;
    const text = try repeat(allocator, 'x', 3);
    defer allocator.free(text);
    try std.testing.expectEqualStrings("xxx", text);
}
```

Question: Why do Zig functions take an allocator as an argument instead of using one global heap?
Answer: The signature then shows that the function allocates, and the caller can choose a strategy, such as an arena or a fixed buffer. In tests you can pass an allocator that reports leaks.

## Cleanup with defer and errdefer
Zig has no destructors, so nothing is freed on its own. `defer` runs a line when the current block ends, whichever way it ends. Write it right after you get the resource, so the two stay together. Several `defer` lines run in reverse order. `errdefer` runs only if the function returns an error. You need it when a function builds something and gives it to the caller: on success the caller owns it, and on failure you must free the part you already have. Without `errdefer`, a failure in the second step leaks the first. Using `defer` there is also wrong, because it would free memory that you are about to return.

```zig
const std = @import("std");

const Buffers = struct { input: []u8, output: []u8 };

fn makeBuffers(allocator: std.mem.Allocator, size: usize) !Buffers {
    const input = try allocator.alloc(u8, size);
    errdefer allocator.free(input);

    const output = try allocator.alloc(u8, size);
    return .{ .input = input, .output = output };
}

test "both buffers can be freed" {
    const allocator = std.testing.allocator;
    const buffers = try makeBuffers(allocator, 16);
    defer allocator.free(buffers.input);
    defer allocator.free(buffers.output);
    try std.testing.expectEqual(@as(usize, 16), buffers.output.len);
}
```

Question: A function allocates two buffers and returns both. Why does the first one need errdefer and not defer?
Answer: If the second allocation fails, errdefer frees the first one so it does not leak. On success the caller needs both, and defer would free the buffer before returning it.

# Advanced

## Running code at compile time
Zig can run ordinary Zig code while it compiles. An argument marked `comptime` must be known at that time. Types are values during compilation, so a function can take a type and return a new one. That is how generics work: there is no separate template or macro language. `if` and `inline for` over type information let you write one function that handles many structs, for example to print their fields. Mistakes can be reported with `@compileError`. The limits: each set of arguments produces its own code, so the program grows, and compile-time code cannot make system calls. A generic function is checked only for the types it is used with, so test it with several.

```zig
const std = @import("std");

fn Stack(comptime T: type, comptime capacity: usize) type {
    return struct {
        items: [capacity]T = undefined,
        len: usize = 0,

        const Self = @This();

        pub fn push(self: *Self, item: T) error{Full}!void {
            if (self.len == capacity) return error.Full;
            self.items[self.len] = item;
            self.len += 1;
        }
    };
}

test "a stack with a fixed size" {
    var stack = Stack(u8, 1){};
    try stack.push(7);
    try std.testing.expectError(error.Full, stack.push(8));
}
```

Question: How does Zig support generic types without a template language?
Answer: Types are ordinary values during compilation, so a normal function can take a type as a comptime argument and return a new struct type. The compiler creates the code for each set of arguments that is used.

## Safety checks and build modes
Zig calls some mistakes illegal behavior: an index past the end, an integer overflow, or reaching code marked `unreachable`. What happens depends on the build mode. `Debug` and `ReleaseSafe` check for many of these mistakes and stop the program with a message. `ReleaseFast` and `ReleaseSmall` remove the checks, and then the result can be anything, as with undefined behavior in C. So an overflow found in tests may pass silently in a fast build. When you want overflow, say so with `+%` to wrap around or `+|` to stop at the limit. Zig does not detect every memory error, and use after free is still possible. The language has not reached version 1.0, so fix the compiler version in your project and expect work when you upgrade.

```zig
const std = @import("std");

test "say what overflow should do" {
    const level: u8 = 255;
    try std.testing.expectEqual(@as(u8, 0), level +% 1);
    try std.testing.expectEqual(@as(u8, 255), level +| 1);
}
```

Question: When would you ship ReleaseSafe instead of ReleaseFast?
Answer: When a clean stop is better than wrong results or memory damage, such as in a server that reads data from outside. ReleaseFast removes the checks, so choose it only where the speed matters and the code is well tested.
