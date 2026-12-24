---
title: The basics
level: basic
---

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

### Key points

- try passes the error to the caller and leaves the function, while catch handles it on the spot, for example with a default value.

### Questions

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

### Key points

- A slice carries its length, so an index can be checked against it.

### Questions

Question: What two problems of C pointers do slices and optionals solve?
Answer: A slice carries its length, so an index can be checked against it. An optional shows in the type that a value may be missing, so you must handle null before you use it.
