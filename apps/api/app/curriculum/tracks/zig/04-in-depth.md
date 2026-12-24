---
title: Compile time, safety and threads
level: advanced
---

## Running code at compile time
Zig can run ordinary Zig code while it compiles. This one idea replaces templates, macros, generics and much of what other languages do with reflection. You need no second language for it.

### comptime

A call with `comptime` in front must be finished during compilation. Its result is stored in the program as a constant.

```zig
const std = @import("std");

fn squares() [5]u32 {
    var result: [5]u32 = undefined;
    for (&result, 0..) |*place, i| {
        place.* = @intCast(i * i);
    }
    return result;
}

const table = squares();

test "the table exists before the program starts" {
    try std.testing.expectEqual(@as(u32, 16), table[4]);
    comptime {
        if (table.len != 5) @compileError("wrong size");
    }
}
```

Constants outside of functions are always computed at compile time, so `squares()` needs no extra word there. The same function can also be called at run time. `@compileError` stops the build with your own message.

Typical uses are tables for checksums or for character classes, checking that settings fit together, and including a file with `@embedFile("help.txt")`. The work is done once, on the machine of the developer, and the program only reads the result. On a small device the table can stay in read-only memory.

### Generic types

A parameter that is marked `comptime` must be known during compilation. Types are values at that time and have the type `type`. So a function can take a type and return a new one. That is how generics work.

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

        pub fn pop(self: *Self) ?T {
            if (self.len == 0) return null;
            self.len -= 1;
            return self.items[self.len];
        }
    };
}

test "a stack with a fixed size" {
    var stack = Stack(u8, 1){};
    try stack.push(7);
    try std.testing.expectError(error.Full, stack.push(8));
    try std.testing.expectEqual(@as(?u8, 7), stack.pop());
    try std.testing.expectEqual(@as(?u8, null), stack.pop());
}
```

`Stack(u8, 1)` is a call that gives a type. `@This()` is the type that is being defined. By custom, functions that return a type have a name with a capital letter. `std.ArrayList` is such a function.

The capacity is a compile-time parameter too, so the array sits inside the struct and no allocator is needed. If the size should be known only at run time, make it a normal argument of `init` and allocate the memory there.

### Generic functions

`fn max(comptime T: type, a: T, b: T) T` takes the type as its first argument. With `anytype`, the compiler takes the type from the call:

```zig
const std = @import("std");

fn sum(items: anytype) @TypeOf(items[0]) {
    var total: @TypeOf(items[0]) = 0;
    for (items) |item| total += item;
    return total;
}

test "one function for several types" {
    const whole = [_]u32{ 1, 2, 3 };
    const parts = [_]f64{ 0.5, 0.25 };
    try std.testing.expectEqual(@as(u32, 6), sum(whole));
    try std.testing.expectEqual(@as(f64, 0.75), sum(parts));
}
```

`anytype` is short, but the signature no longer says what is allowed. State it in a comment, or check it and use `@compileError` for a clear message. If a caller passes something that has no `len` or cannot be added, the error appears inside `sum`, far from the call that caused it.

### Looking into types

`@typeInfo(T)` describes a type as data. `std.meta.fields(T)` gives the list of fields, and `@field(value, name)` reads a field by a name that is known at compile time. `inline for` repeats the body once for each item, during compilation.

```zig
const std = @import("std");

fn countTextFields(comptime T: type) usize {
    var count: usize = 0;
    inline for (std.meta.fields(T)) |field| {
        if (field.type == []const u8) count += 1;
    }
    return count;
}

test "count the text fields of a struct" {
    const User = struct { name: []const u8, city: []const u8, age: u8 };
    try std.testing.expectEqual(@as(usize, 2), countTextFields(User));
}
```

In the same way, the library prints any struct with `{any}` and turns structs into JSON. In a language without this, such code reads the types while the program runs, which is slower.

### The limits

- Each set of arguments creates its own code, so the program grows.
- Compile-time code cannot make system calls or read the clock.
- Very long loops stop with a message about branches. `@setEvalBranchQuota` raises the limit.
- A generic function is checked only for the types it is used with, so test it with several.
- Heavy use makes builds slower and code hard to read. A normal function is better when it does the job.

### Exercise

Write `Pair(comptime A: type, comptime B: type) type`, a struct with the fields `first` and `second` and a function `swap`, which returns a `Pair(B, A)`.

### Solution

```zig
const std = @import("std");

fn Pair(comptime A: type, comptime B: type) type {
    return struct {
        first: A,
        second: B,

        pub fn swap(self: @This()) Pair(B, A) {
            return .{ .first = self.second, .second = self.first };
        }
    };
}

test "swap a pair" {
    const pair = Pair(u8, bool){ .first = 5, .second = true };
    const other = pair.swap();
    try std.testing.expectEqual(true, other.first);
    try std.testing.expectEqual(@as(u8, 5), other.second);
}
```

A second call `Pair(u8, bool)` with the same arguments gives the **same** type, because the compiler remembers the result. That is why the return type `Pair(B, A)` fits.

### Key points

- Ordinary Zig code can run while the program is compiled.
- Generic types are functions that take a type and return a type.
- `anytype` takes the type from the call, so document what is allowed.
- `std.meta.fields`, `@field` and `inline for` work with the fields of any struct.
- Each set of compile-time arguments creates its own code.

### Questions

Question: How does Zig support generic types without a template language?
Answer: Types are ordinary values during compilation, so a normal function can take a type as a comptime argument and return a new struct type. The compiler creates the code for each set of arguments that is used.

Question: What is the difference between comptime and inline for?
Answer: `comptime` says that a value or call must be finished during compilation. `inline for` unrolls a loop, so that each round is its own piece of code with its item known at compile time. The body itself can still work with run-time values.

Question: What are the drawbacks of anytype?
Answer: The signature does not say which types work, so errors appear inside the function and are harder to read. Editors can help less. A named type parameter, a check with a clear compile error or a good comment improves it.

Question: What can compile-time code not do?
Answer: It cannot make system calls, for example read the clock, and it cannot use values that exist only at run time. Files can be included only with `@embedFile`. There is also a limit on the number of steps, which you can raise.

## Safety checks and build modes
Zig calls some mistakes **illegal behavior**: an index past the end, a number that does not fit, or reaching code that you marked as `unreachable`. What happens then depends on how you build the program. This is one of the most asked topics, because it decides how safe a shipped program is.

### The four modes

| Mode | Checks | Speed | Use |
|---|---|---|---|
| `Debug` | on | slow, builds fast | daily work |
| `ReleaseSafe` | on | fast | servers, tools, foreign input |
| `ReleaseFast` | off | fastest | measured and well tested code |
| `ReleaseSmall` | off | small file | small devices, browsers |

Choose with `-O ReleaseSafe` for a single file or `-Doptimize=ReleaseSafe` in a project.

With the checks on, the program stops with a message and a trace. With the checks off, the result can be anything, as with undefined behavior in C. The compiler assumes that the mistake never happens and uses this to make the code faster. So an overflow found in tests may pass silently in a fast build and turn into a wrong number or damaged memory.

### What is checked

- an index outside an array or slice
- overflow in `+`, `-`, `*` and in `@intCast`
- `.?` on `null`, and `unreachable`
- the wrong form of a tagged union
- division by zero
- wrong alignment in a pointer cast

Not every memory error is found. Use after free, a pointer to a local value that has ended, and two threads that change the same data are not checked in general. The debug allocators help with some of these cases.

### Say what overflow should do

```zig
const std = @import("std");

test "say what overflow should do" {
    const level: u8 = 255;
    try std.testing.expectEqual(@as(u8, 0), level +% 1);
    try std.testing.expectEqual(@as(u8, 255), level +| 1);

    const result = @addWithOverflow(level, 1);
    try std.testing.expectEqual(@as(u8, 0), result[0]);
    try std.testing.expectEqual(@as(u1, 1), result[1]);

    try std.testing.expectError(error.Overflow, std.math.add(u8, level, 1));
    try std.testing.expect(std.math.cast(u8, @as(u32, 300)) == null);
}
```

| Form | On overflow |
|---|---|
| `a + b` | stops, or undefined in fast modes |
| `a +% b` | wraps around |
| `a +\| b` | stays at the limit |
| `@addWithOverflow(a, b)` | returns the wrapped value and a bit |
| `std.math.add(T, a, b)` | returns `error.Overflow` |
| `std.math.cast(T, x)` | returns `null` if `x` does not fit |

Use `+%` for hashes and counters that may wrap, `+|` for things such as volume or brightness, and `std.math.add` for numbers that come from outside.

### Checks in one place

`@setRuntimeSafety(false)` in a block switches the checks off there, and `true` keeps them on, even in a fast build. So you can ship `ReleaseFast` and still protect the code that reads foreign data, or ship `ReleaseSafe` and free one hot loop. The second way is the better default.

### Input is not a programming mistake

A check that stops the program is good against bugs. It is not a way to handle input. If a user can make your server stop by sending a large number, that is a weakness too. Compare these two:

```zig
const std = @import("std");

fn unsafeRow(table: []const u32, text: []const u8) !u32 {
    const row = try std.fmt.parseInt(usize, text, 10);
    return table[row]; // a large number stops the program
}

fn safeRow(table: []const u32, text: []const u8) !u32 {
    const row = try std.fmt.parseInt(usize, text, 10);
    if (row >= table.len) return error.NoSuchRow;
    return table[row];
}

test "a wrong row is an error" {
    const table = [_]u32{ 10, 20 };
    try std.testing.expectEqual(@as(u32, 20), try safeRow(&table, "1"));
    try std.testing.expectError(error.NoSuchRow, safeRow(&table, "9"));
}
```

### Speed

Checks cost little in most programs, because the processor predicts them well, and memory access matters more. Measure before you give them up. Things that help more often: fewer and larger allocations, an arena for each task, small data that lies close together, and doing work at compile time. `std.MultiArrayList` stores each field of a struct in its own array. This helps when a loop reads only one field of many items.

### Exercise

A function computes the size of an image as `width * height * 4` with `u32` values from a file. Then it allocates that many bytes and copies the pixels. Explain the danger in `ReleaseFast` and write a safe version of the size.

### Solution

With large values the product can overflow. In `ReleaseFast` there is no check, so the size can become a small number. The buffer is then too small, and copying the pixels writes outside of it. An attacker chooses the values in the file.

```zig
const std = @import("std");

fn imageSize(width: u32, height: u32) error{Overflow}!usize {
    const pixels = try std.math.mul(usize, width, height);
    return std.math.mul(usize, pixels, 4);
}

test "size of an image" {
    try std.testing.expectEqual(@as(usize, 800), try imageSize(20, 10));
}
```

A real program should also refuse sizes above a sensible limit, so that a small file cannot ask for all memory.

### Key points

- `Debug` and `ReleaseSafe` check, `ReleaseFast` and `ReleaseSmall` do not.
- Without checks, a mistake can have any effect, as in C.
- `+%` wraps, `+|` stays at the limit, and `std.math.add` returns an error.
- Use after free and data races are not found in general.
- Check input with errors, not with safety stops.

### Questions

Question: When would you ship ReleaseSafe instead of ReleaseFast?
Answer: When a clean stop is better than wrong results or memory damage, such as in a server that reads data from outside. ReleaseFast removes the checks, so choose it only where the speed matters and the code is well tested.

Question: What happens on integer overflow in Zig?
Answer: For the normal operators, the program stops in Debug and ReleaseSafe. In ReleaseFast and ReleaseSmall it is undefined. If you want wrapping, write `+%`, and if you want the limit, write `+|`.

Question: Is Zig a memory-safe language?
Answer: Not fully. Slices, optionals and checks prevent many errors of C, but use after free and data races are possible. It gives tools to find them, such as leak-checking allocators, and leaves the responsibility to the programmer.

Question: How can you keep checks in one critical function while the rest is built for speed?
Answer: Write `@setRuntimeSafety(true)` at the start of the block. The checks then stay on there in every mode. The opposite works too, for one hot loop in a safe build.

## Threads, atomics and waiting for input
Zig programs use the threads of the operating system. The language adds no scheduler and no runtime. This keeps programs small, and it means that you must protect shared data yourself.

### Starting threads

`std.Thread.spawn` takes options, a function and a tuple with its arguments. `join` waits until the thread has ended.

```zig
const std = @import("std");

fn work(counter: *std.atomic.Value(u32)) void {
    for (0..1000) |_| {
        _ = counter.fetchAdd(1, .monotonic);
    }
}

test "four threads count together" {
    var counter = std.atomic.Value(u32).init(0);
    var threads: [4]std.Thread = undefined;
    for (&threads) |*thread| {
        thread.* = try std.Thread.spawn(.{}, work, .{&counter});
    }
    for (threads) |thread| thread.join();
    try std.testing.expectEqual(@as(u32, 4000), counter.load(.monotonic));
}
```

The counter lives in the test function. That is safe only because `join` runs before the function ends. A thread that still used `counter` after that would write into dead memory. So decide for every thread who joins it, or use `detach` and give it only data that lives long enough.

`std.Thread.getCpuCount()` tells how many threads can really run at once.

### Atomics

With a plain `u32` and `counter.* += 1`, updates would be lost. The step is a read, an addition and a write, and two threads can read the same old value. This is a **data race**, and it is illegal behavior in Zig as in C.

`std.atomic.Value(T)` makes single steps whole. Each call states a memory order:

| Order | Promise | Use |
|---|---|---|
| `.monotonic` | only this value is consistent | counters |
| `.release` on store | everything before it is visible to who reads it | "the data is ready" |
| `.acquire` on load | sees everything before the matching release | wait for ready data |
| `.acq_rel` | both, for read and write in one step | locks, reference counts |
| `.seq_cst` | one common order for all | when in doubt |

A common pattern: one thread fills a buffer and then does `ready.store(true, .release)`. The other waits until `ready.load(.acquire)` is true and may then read the buffer. With `.monotonic` in both places, the second thread could see `true` and still read old data, on ARM processors for example.

### Locks

When several values must change together, one atomic value is not enough. A **mutex** lets only one thread in at a time. The pattern in Zig is always the same: lock, `defer` the unlock on the next line, and do little in between.

> The place and form of mutexes and other waiting tools in the standard library have changed between releases, because the library is moving to a common interface for input, output and waiting. Look them up in the documentation of your version. The rules in this lesson do not depend on it.

Rules that hold everywhere:

- Put the lock and the data that it protects into one struct, so that nobody forgets it.
- If you need two locks, always take them in the same order. Otherwise two threads can wait for each other forever, a **deadlock**.
- Do not call unknown functions or do slow input and output while you hold a lock.
- Containers such as `ArrayList` and the hash maps have no lock inside. Most allocators for general use can be shared by threads, but an arena or a fixed buffer normally cannot.

### Share less

The best lock is none. Give each thread its own part of the data and its own result, and combine the results after `join`:

```zig
const std = @import("std");

fn sumInto(part: []const u32, result: *u64) void {
    var total: u64 = 0;
    for (part) |value| total += value;
    result.* = total;
}

test "each thread has its own part" {
    const values = [_]u32{ 1, 2, 3, 4, 5, 6 };
    var left: u64 = 0;
    var right: u64 = 0;
    const thread = try std.Thread.spawn(.{}, sumInto, .{ values[0..3], &left });
    sumInto(values[3..], &right);
    thread.join();
    try std.testing.expectEqual(@as(u64, 21), left + right);
}
```

The function adds into a local variable and writes the result once. If each thread wrote to its result in every round, and both results lay in the same cache line, the processor cores would fight for it. This effect is called **false sharing**, and it can make a parallel program slower than a simple one.

### Many waiting tasks

A thread for each network connection works for hundreds of connections, but not for tens of thousands. Then one thread must watch many connections. The system offers `epoll` and `io_uring` on Linux and `kqueue` on macOS. The new input and output interface of the standard library is meant to hide these. You pass it to a function like an allocator, and the caller decides whether the work runs with threads or in an event loop. Older articles show the keywords `async` and `await`. They were removed, so ignore such examples.

### Exercise

Two threads run this function on the same `Account`. Describe what can go wrong and why making `balance` atomic is not enough.

```zig
fn withdraw(account: *Account, amount: u32) bool {
    if (account.balance < amount) return false;
    account.balance -= amount;
    return true;
}
```

### Solution

Both threads can see a balance of 100, both find it large enough for 80, and both subtract. The second subtraction goes below zero, which stops the program or gives a wrong number.

An atomic load and an atomic subtraction are each whole, but another thread can still come between them. The test and the change must be one step. Hold a mutex around both lines, or use a loop with `cmpxchgWeak`, which writes the new balance only if the old one has not changed since it was read.

### Key points

- `spawn` starts a thread of the system, and every thread needs a `join` or a plan for its data.
- A plain change from two threads is illegal behavior. Use atomics or a lock.
- Release and acquire hand finished data from one thread to another.
- Put the lock beside the data, and take several locks in a fixed order.
- Splitting the data is better than sharing it.

### Questions

Question: Why is `counter += 1` from two threads wrong even on x86?
Answer: The addition is a read, a change and a write. Two threads can read the same value, and one update is lost. The compiler may also assume that no other thread touches a plain variable. An atomic add solves both problems.

Question: What do release and acquire do?
Answer: A release store makes all earlier writes of its thread visible to a thread that reads the value with acquire. So a flag can announce that data is ready. Without them, the flag may be seen before the data.

Question: What is false sharing?
Answer: Two threads write to different variables that lie in the same cache line. The cores must pass the line back and forth, although no data is shared in the logic. Local variables or enough distance between the values fix it.

Question: How do you avoid a deadlock with two mutexes?
Answer: All threads take them in the same order. It also helps to hold locks for a short time and never to call foreign code while holding one. If possible, one lock protects both pieces of data.

## Project: a settings parser with good errors
Nearly every program reads settings. In this project you write a parser for a simple text format, with checks, clear error positions and clean memory. It joins the topics of the course: slices, enums, errors, allocators and tests. The parser works only on a slice of bytes. Reading the file is the job of the caller, so every test can pass its text directly.

The format has one setting per line. Empty lines and lines that start with `#` are ignored.

```text
# web server
port = 8080
level = debug
name = shop
```

### Step 1: the types

```zig
const Level = enum { debug, info, warning };

const Settings = struct {
    port: u16 = 80,
    level: Level = .info,
    name: []const u8 = "app",
};

const ParseError = error{
    MissingEquals,
    UnknownKey,
    BadPort,
    BadLevel,
};
```

Default values make every setting optional. The error set is part of the promise to the caller. `BadPort` says more than a general `InvalidCharacter` from the number parser.

### Step 2: the parser

An error is only a name. So the parser also takes a pointer to a struct where it writes the line number.

```zig
const std = @import("std");

const Level = enum { debug, info, warning };
const Settings = struct {
    port: u16 = 80,
    level: Level = .info,
    name: []const u8 = "app",
};
const ParseError = error{ MissingEquals, UnknownKey, BadPort, BadLevel };
const Problem = struct { line: usize = 0 };

fn clean(text: []const u8) []const u8 {
    return std.mem.trim(u8, text, " \t\r");
}

/// The text fields of the result point into `text`.
fn parse(text: []const u8, problem: *Problem) ParseError!Settings {
    var settings = Settings{};
    var lines = std.mem.splitScalar(u8, text, '\n');
    problem.line = 0;
    while (lines.next()) |raw| {
        problem.line += 1;
        const line = clean(raw);
        if (line.len == 0 or line[0] == '#') continue;

        var parts = std.mem.splitScalar(u8, line, '=');
        const key = clean(parts.first());
        const value = clean(parts.next() orelse return error.MissingEquals);

        if (std.mem.eql(u8, key, "port")) {
            settings.port = std.fmt.parseInt(u16, value, 10) catch
                return error.BadPort;
        } else if (std.mem.eql(u8, key, "level")) {
            settings.level = std.meta.stringToEnum(Level, value) orelse
                return error.BadLevel;
        } else if (std.mem.eql(u8, key, "name")) {
            settings.name = value;
        } else {
            return error.UnknownKey;
        }
    }
    return settings;
}

test "a complete file" {
    var problem = Problem{};
    const text = "# web\nport = 8080\n\nlevel=debug\nname = shop\n";
    const settings = try parse(text, &problem);
    try std.testing.expectEqual(@as(u16, 8080), settings.port);
    try std.testing.expectEqual(Level.debug, settings.level);
    try std.testing.expectEqualStrings("shop", settings.name);
}

test "the line of a mistake is known" {
    var problem = Problem{};
    const result = parse("port = 80\nport = 99999\n", &problem);
    try std.testing.expectError(error.BadPort, result);
    try std.testing.expectEqual(@as(usize, 2), problem.line);
}
```

The function goes through the text once, from line to line. For each line it removes spaces, skips what has no meaning, cuts at the first equals sign and then looks at the key. Every exit with an error is visible as a `return`. Some decisions are worth a look:

- `line[0]` is safe, because the length was tested first. `or` stops at the first true part.
- Trimming `\r` makes files from Windows work.
- `parseInt` with `u16` refuses 99999 by itself, so no separate range check is needed.
- An unknown key is an error. Ignoring it would hide spelling mistakes in the file.
- Only the first part after `=` is taken. If values may contain an equals sign, use `parts.rest()`.

### Step 3: who owns the name

`settings.name` is a slice of `text`. The parser allocates nothing, which is fast and cannot fail. But the settings are valid only as long as the text lives. If the program reads the file into a buffer and frees it, the name is dead.

For settings that live as long as the program, make a copy. An own type shows the ownership:

```zig
const OwnedSettings = struct {
    allocator: std.mem.Allocator,
    port: u16,
    level: Level,
    name: []u8,

    fn init(allocator: std.mem.Allocator, from: Settings) !OwnedSettings {
        return .{
            .allocator = allocator,
            .port = from.port,
            .level = from.level,
            .name = try allocator.dupe(u8, from.name),
        };
    }

    fn deinit(self: *OwnedSettings) void {
        self.allocator.free(self.name);
        self.* = undefined;
    }
};
```

The program can now read the file, parse it, call `OwnedSettings.init`, and free the text at once. There is only one allocation, so no `errdefer` is needed. If you add a second text field, the first copy must be protected.

### Step 4: remove the repeated tests

The chain of `if` grows with every setting. Compile-time code can walk through the fields and do it once for all types:

```zig
fn setField(settings: *Settings, key: []const u8, value: []const u8) !void {
    inline for (std.meta.fields(Settings)) |field| {
        if (std.mem.eql(u8, field.name, key)) {
            @field(settings, field.name) = switch (field.type) {
                u16 => std.fmt.parseInt(u16, value, 10) catch
                    return error.BadNumber,
                Level => std.meta.stringToEnum(Level, value) orelse
                    return error.BadLevel,
                []const u8 => value,
                else => @compileError("no parser for this type"),
            };
            return;
        }
    }
    return error.UnknownKey;
}
```

A new field of a known type now works without any change in the parser. A field of a new type stops the build with your message. Is this better? For three settings, the simple chain is easier to read. For thirty, this version wins.

### Exercise

Add a rule: the same key must not appear twice. Which data do you need, and which error do you add? Describe it without a full program.

### Solution

Add `DuplicateKey` to the error set. The keys are fixed, so no hash map is needed. Three `bool` values in a small struct are enough, one per setting. Before you set the port, test `seen.port`, return the error if it is true, and set it to true. For the version with `inline for`, use an array of `bool` with one place per field and the position from the loop.

A test needs two lines with the same key and checks that `problem.line` is the second one.

### Key points

- A narrow error set and a line number make errors useful.
- A parser that returns slices of its input allocates nothing, but the input must live on.
- Say in a comment what the result points to.
- Compile-time loops over fields remove repeated code when there are many fields.
- Test the wrong inputs as carefully as the right ones.

### Questions

Question: Why does the parser take a pointer to a Problem struct?
Answer: Zig errors carry no data, only a name. The struct gives the caller the line where the error happened. It is filled on every line, so it is right at the moment when an error is returned.

Question: What is the advantage and the danger of returning slices of the input text?
Answer: No memory is allocated and nothing must be freed, so the parser is fast and simple. The result becomes invalid when the input text is freed or overwritten. The comment must say this, and long-lived data needs a copy.

Question: When would you use inline for over struct fields in place of a chain of ifs?
Answer: When there are many fields, or when the same code should work for several structs. A new field then needs no change in the parser. For a few fields, plain code is easier to read and to debug.
