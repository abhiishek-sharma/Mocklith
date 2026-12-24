---
title: Going further
level: intermediate
---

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

### Key points

- The signature then shows that the function allocates, and the caller can choose a strategy, such as an arena or a fixed buffer.

### Questions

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

### Key points

- If the second allocation fails, errdefer frees the first one so it does not leak.

### Questions

Question: A function allocates two buffers and returns both. Why does the first one need errdefer and not defer?
Answer: If the second allocation fails, errdefer frees the first one so it does not leak. On success the caller needs both, and defer would free the buffer before returning it.
