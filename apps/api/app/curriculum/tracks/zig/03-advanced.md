---
title: In depth
level: advanced
---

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

### Key points

- Types are ordinary values during compilation, so a normal function can take a type as a comptime argument and return a new struct type.

### Questions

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

### Key points

- When a clean stop is better than wrong results or memory damage, such as in a server that reads data from outside.

### Questions

Question: When would you ship ReleaseSafe instead of ReleaseFast?
Answer: When a clean stop is better than wrong results or memory damage, such as in a server that reads data from outside. ReleaseFast removes the checks, so choose it only where the speed matters and the code is well tested.
