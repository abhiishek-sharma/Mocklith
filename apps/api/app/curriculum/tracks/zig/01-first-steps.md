---
title: Values, control flow and errors
level: basic
---

## Your first Zig program and its types
Zig is a language for the same jobs as C: operating systems, games, embedded devices, databases and fast tools. You control memory yourself, and there is no garbage collector. What Zig changes is clarity. There are no hidden function calls, no hidden memory use and no separate macro language. If a line does not look like a call, it is not one.

### Install and run

Zig is one archive with a compiler, a standard library and a build tool. Unpack it, put it on your path and check it with `zig version`.

> Zig has not reached version 1.0. Names in the standard library still change between releases. Choose one release for each project, write it down, and read the documentation of that release. This course teaches the ideas that stay, and it says where versions differ.

```zig
const std = @import("std");

pub fn main() void {
    const name = "Asha";
    var count: u32 = 3;
    count += 1;
    std.debug.print("{s} has {d} items\n", .{ name, count });
}
```

Save it as `main.zig` and run it with `zig run main.zig`. It prints `Asha has 4 items`.

- `@import("std")` loads the standard library. Names that start with `@` are built into the compiler.
- `pub` makes the function visible outside the file, and `main` is where the program starts. `void` means that it returns nothing.
- `std.debug.print` writes to the error stream. Its second argument is a list of values in `.{ ... }`. `{s}` prints text, `{d}` a number and `{any}` anything.

| Command | Use |
|---|---|
| `zig run file.zig` | build and start |
| `zig test file.zig` | run the tests in the file |
| `zig build-exe file.zig` | create a program |
| `zig fmt file.zig` | format the code in the one common style |
| `zig init` | create a project |

### const and var

`const` is a name for a value that never changes. `var` can change. The compiler insists on `const` when you never change a `var`. It also reports an error if a local value is not used at all. If you leave one unused on purpose, write `_ = value;`.

A name may not hide another name from an outer scope. This avoids a whole group of mistakes.

`undefined` as a value means "I will fill this in later". Reading it before that is a bug.

### Number types

| Type | Meaning |
|---|---|
| `u8`, `u16`, `u32`, `u64` | whole numbers without a sign |
| `i8` to `i64` | whole numbers with a sign |
| `u7`, `i24` | any width from 0 to 65535 bits |
| `usize` | the size of an address, for lengths and positions |
| `f32`, `f64` | numbers with a fraction |
| `bool` | `true` or `false` |
| `comptime_int` | the type of a plain number such as `42` in the source |

A literal such as `42` has no size yet. It takes the type of the place where you put it, and the compiler checks that it fits. `const small: u8 = 300;` does not compile.

### Conversions

Zig converts by itself only when nothing can be lost, for example from `u8` to `u32`. Everything else is written out.

```zig
const std = @import("std");

test "conversions are visible" {
    const small: u8 = 200;
    const wide: u32 = small;
    const back: u8 = @intCast(wide);
    const low: u8 = @truncate(@as(u32, 0x1234));
    const half = @as(f64, @floatFromInt(wide)) / 2.0;

    try std.testing.expectEqual(small, back);
    try std.testing.expectEqual(@as(u8, 0x34), low);
    try std.testing.expectEqual(@as(f64, 100.0), half);
}
```

- `@intCast` says "this value fits". In a checked build, the program stops if it does not.
- `@truncate` keeps the low bits on purpose.
- `@as(T, value)` states a type.
- `test "name" { ... }` is a block that `zig test` runs. This course uses tests to show what code does.

### Arithmetic

`+`, `-` and `*` stop the program in checked builds if the result does not fit. A later lesson shows how to ask for another behavior. For integers with a sign, `/` and `%` are not allowed on values that are known only at run time, because languages disagree about negative numbers. You choose: `@divTrunc(-7, 2)` is -3, and `@divFloor(-7, 2)` is -4. `@rem` and `@mod` belong to them.

There is no operator overloading. `a + b` is always a machine addition.

### Exercise

Write a function `average(a: u8, b: u8) u8` that never overflows, and a test with 250 and 100. The result is 175.

### Solution

```zig
const std = @import("std");

fn average(a: u8, b: u8) u8 {
    const sum = @as(u16, a) + b;
    return @intCast(sum / 2);
}

test "the sum does not have to fit into eight bits" {
    try std.testing.expectEqual(@as(u8, 175), average(250, 100));
}
```

`@as(u16, a)` makes the addition happen with 16 bits. The average of two `u8` values always fits again, so the cast is safe.

### Key points

- Zig has no hidden calls, no hidden memory use and no garbage collector.
- `const` is the normal case, and unused values are an error.
- Only conversions that lose nothing happen by themselves.
- `@intCast` promises that the value fits, and `@truncate` cuts bits off.
- Fix the version of Zig for each project.

### Questions

Question: What does it mean that Zig has no hidden control flow?
Answer: Everything that can call a function or leave a block is visible in the code. There are no overloaded operators, no exceptions and no destructors that run by themselves. So `a + b` is only an addition, and a reader can follow the path of the program.

Question: What is the difference between @intCast and @truncate?
Answer: `@intCast` states that the value fits into the smaller type, and a checked build stops if that is wrong. `@truncate` always keeps the low bits and drops the rest. Use the second only when you want to lose bits.

Question: Why does `const x: u8 = 300;` fail to compile?
Answer: A literal has the type comptime_int, and the compiler knows its value. It checks that the value fits into u8, whose largest value is 255. So the mistake is found before the program runs.

Question: What does undefined mean in Zig?
Answer: The memory is reserved but has no meaningful value yet. You must write to it before you read it. Debug builds fill it with a pattern, so that a wrong read is easier to notice.

## Control flow and functions
Zig has `if`, `while`, `for` and `switch`. They look familiar, but most of them can also give a value, and `switch` must cover every case.

### if and while

```zig
const std = @import("std");

fn digits(number: u32) u32 {
    var rest = number;
    var count: u32 = 1;
    while (rest >= 10) : (rest /= 10) {
        count += 1;
    }
    return count;
}

test "count digits" {
    try std.testing.expectEqual(@as(u32, 1), digits(7));
    try std.testing.expectEqual(@as(u32, 4), digits(4096));
    const label = if (digits(12) == 2) "two" else "other";
    try std.testing.expectEqualStrings("two", label);
}
```

The part after the colon runs after each round, also when `continue` is used. It is the usual place for the step of the loop. An `if` is an expression, so there is no special short form. The condition must be a `bool`. A number or a pointer does not count as true.

Parameters cannot be changed. `digits` therefore copies `number` into a `var`. This is a rule of the language: a parameter behaves like a `const`.

### for

`for` goes through arrays and slices, and through ranges of numbers. You can walk through several at once, and they must have the same length.

```zig
const std = @import("std");

test "for with values and positions" {
    const prices = [_]u32{ 5, 9, 2 };
    var total: u32 = 0;
    var best: usize = 0;
    for (prices, 0..) |price, i| {
        total += price;
        if (price > prices[best]) best = i;
    }
    try std.testing.expectEqual(@as(u32, 16), total);
    try std.testing.expectEqual(@as(usize, 1), best);

    var sum: usize = 0;
    for (1..5) |n| sum += n;
    try std.testing.expectEqual(@as(usize, 10), sum);
}
```

The names between the bars receive the current values. `0..` counts along from 0. `1..5` gives 1, 2, 3 and 4, because the end is not included. `[_]u32{...}` is an array whose length the compiler counts.

`break` leaves a loop, and `continue` starts the next round. A label lets you leave an outer loop: `outer: for (...) |x| { ... break :outer; }`.

Loops can have an `else`. It runs when the loop ends without `break`. Together with `break value`, this gives a search a value:

```zig
const position = for (items, 0..) |item, i| {
    if (item == wanted) break i;
} else items.len;
```

### switch

```zig
const std = @import("std");

fn shipping(kilograms: u32) u32 {
    return switch (kilograms) {
        0 => 0,
        1...5 => 9,
        6, 7 => 12,
        else => 20,
    };
}

test "each weight has a price" {
    try std.testing.expectEqual(@as(u32, 9), shipping(5));
    try std.testing.expectEqual(@as(u32, 20), shipping(8));
}
```

`1...5` with three dots includes both ends. Two dots, as in `for` and in slices, leave the end out. Mixing them up is a common beginner error, but the compiler reports it.

A `switch` must handle every possible value. For an integer you need `else`. For an enum, you list all names, and the compiler tells you when one is missing. There is no falling through to the next case, so you need no `break`.

### Blocks with a value

A labeled block can compute a value in several steps:

```zig
const limit = blk: {
    const base = cores * 2;
    break :blk if (base > 16) 16 else base;
};
```

The names inside, such as `base`, are not visible outside. So a value that needs several steps can still be a `const`.

### Functions

`fn name(parameter: Type) ReturnType`. Types are always written. There are no default arguments and no overloading. When a function needs many settings, pass a struct with default values, as a later lesson shows.

Order in the file does not matter. You can call a function that is defined further down. A function may also call itself, but each open call needs stack space, and Zig does not grow the stack for you. Prefer a loop when the depth depends on input.

A function that never returns, such as one that ends the process, has the type `noreturn`.

You must use every result. A call of a function that returns a number, written alone on a line, does not compile. Write `_ = function();` if you truly do not need the result.

### Exercise

Write `isPrime(n: u32) bool`, using a `while` loop with a step. Test 1, 2, 9 and 13.

### Solution

```zig
const std = @import("std");

fn isPrime(n: u32) bool {
    if (n < 2) return false;
    var divisor: u32 = 2;
    while (divisor <= n / divisor) : (divisor += 1) {
        if (n % divisor == 0) return false;
    }
    return true;
}

test "small primes" {
    try std.testing.expect(!isPrime(1));
    try std.testing.expect(isPrime(2));
    try std.testing.expect(!isPrime(9));
    try std.testing.expect(isPrime(13));
}
```

The condition `divisor <= n / divisor` means the same as `divisor * divisor <= n`, but the multiplication could overflow for large numbers.

### Key points

- `if`, `switch` and blocks with a label can give a value.
- `while (condition) : (step)` runs the step after each round.
- `1...5` includes the end, and `1..5` does not.
- A `switch` must cover every value.
- Parameters cannot be changed, and results cannot be ignored by accident.

### Questions

Question: What does the part after the colon in a while loop do?
Answer: It runs after each round, also when the body used continue. It is the normal place for the step. In C, a while loop with continue can skip the step by accident, and this form prevents it.

Question: Why must a switch in Zig be complete?
Answer: Every possible value needs an answer, so no case can be forgotten. When someone adds a value to an enum, each switch without else stops compiling. The compiler then shows all places that must be updated.

Question: How do you change a parameter inside a function?
Answer: You cannot, because parameters are constant. Copy it into a local var. If the caller should see the change, pass a pointer.

Question: What does the else branch of a for loop do?
Answer: It runs when the loop reaches its end without a break. With `break value`, the loop becomes an expression, and else gives the value for "not found".

## Arrays, slices and optional values
In C, a pointer does not say how many items it points at, and it may be null. Many security bugs come from these two facts. Zig separates the ideas and gives each its own type.

### Arrays

`[4]u8` is an array of exactly four bytes. The length is part of the type and is known when the program is compiled. An array is a value: assigning it copies all items.

```zig
const std = @import("std");

test "arrays are values" {
    var a = [_]u8{ 1, 2, 3 };
    const b = a;
    a[0] = 9;
    try std.testing.expectEqual(@as(u8, 1), b[0]);
    try std.testing.expectEqual(@as(usize, 3), a.len);
}
```

### Slices

A **slice**, written `[]const u8`, is a pointer together with a length. It is a view of items that live somewhere else. Functions normally take slices, because they then work with any length.

```zig
const std = @import("std");

fn sum(values: []const u32) u32 {
    var total: u32 = 0;
    for (values) |value| total += value;
    return total;
}

fn clear(values: []u32) void {
    for (values) |*value| value.* = 0;
}

test "a slice is a view" {
    var numbers = [_]u32{ 1, 2, 3, 4 };
    try std.testing.expectEqual(@as(u32, 10), sum(&numbers));

    const middle = numbers[1..3];
    try std.testing.expectEqual(@as(usize, 2), middle.len);
    clear(middle);
    try std.testing.expectEqual(@as(u32, 5), sum(&numbers));
}
```

- `&numbers` is a pointer to the array, and it turns into a slice by itself.
- `numbers[1..3]` contains positions 1 and 2. The end is not included.
- `[]const u32` can only be read. `[]u32` can also be changed.
- `|*value|` gives a pointer to each item, and `value.*` is the item itself.
- `clear` changed the array, because the slice only looks at it.

In checked builds, an index outside the slice stops the program with a message.

A slice does not own its memory. If the memory behind it is freed or its function has ended, the slice leads to nothing useful. The compiler does not find this mistake.

### Text

Zig has no string type. Text is a slice of bytes, usually in UTF-8. `"cat"` is a constant with three bytes, and a zero byte after them for C code. You pass it as `[]const u8`.

The length counts bytes, not letters. Compare text with `std.mem.eql(u8, a, b)`. The operator `==` does not work on slices, since it would not be clear whether you mean the address or the content.

| Function in `std.mem` | Work |
|---|---|
| `eql(u8, a, b)` | same content? |
| `startsWith(u8, text, "ab")` | does it begin so? |
| `trim(u8, text, " \n")` | without these characters at both ends |
| `splitScalar(u8, text, ',')` | an iterator over the parts |
| `tokenizeScalar(u8, text, ' ')` | the same, but skips empty parts |

### Optional values

A normal pointer or number in Zig always has a value. If one may be missing, the type starts with a question mark: `?usize` is a number or `null`. You must unwrap it before use.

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

    if (indexOf("cat", 't')) |i| {
        try std.testing.expectEqual(@as(usize, 2), i);
    }
}
```

| Form | Meaning |
|---|---|
| `x orelse 0` | the value, or a default |
| `x orelse return null` | the value, or leave the function |
| `if (x) \|value\| { ... } else { ... }` | one branch for each case |
| `while (next()) \|value\| { ... }` | repeat until `null` |
| `x.?` | the value, and a stop in checked builds if it is `null` |

`x.?` is a promise that the value is there. Use it only when you can say why.

The loop form fits **iterators**, which are objects with a function `next` that returns an optional:

```zig
var parts = std.mem.splitScalar(u8, "red,green", ',');
while (parts.next()) |part| {
    std.debug.print("{s}\n", .{part});
}
```

### Exercise

Write `largest(values: []const i32) ?i32`, which returns the largest value, or `null` for an empty slice.

### Solution

```zig
const std = @import("std");

fn largest(values: []const i32) ?i32 {
    if (values.len == 0) return null;
    var best = values[0];
    for (values[1..]) |value| {
        if (value > best) best = value;
    }
    return best;
}

test "largest value" {
    try std.testing.expectEqual(@as(?i32, -1), largest(&.{ -5, -1, -9 }));
    try std.testing.expect(largest(&.{}) == null);
}
```

Starting with 0 in place of `values[0]` would give a wrong answer for negative numbers. `&.{ ... }` creates a constant array and passes a slice of it.

### Key points

- An array has its length in the type and is copied on assignment.
- A slice is a pointer with a length, and it does not own the memory.
- Text is a slice of bytes. Compare it with `std.mem.eql`.
- `?T` says that a value may be missing, and you must unwrap it.
- `orelse` gives a default or leaves the function.

### Questions

Question: What two problems of C pointers do slices and optionals solve?
Answer: A slice carries its length, so an index can be checked against it. An optional shows in the type that a value may be missing, so you must handle null before you use it.

Question: What is the difference between `[4]u8` and `[]u8`?
Answer: The first is an array of four bytes, and the length is part of the type. The second is a slice: a pointer and a length that is known only at run time. Assigning an array copies the bytes, while assigning a slice copies only the view.

Question: Why can you not compare two strings with == in Zig?
Answer: A string is a slice, and the operator is not defined for slices, because it could mean the address or the content. `std.mem.eql(u8, a, b)` compares length and bytes. This also makes the cost visible.

Question: A function returns a slice of a local array. What happens?
Answer: The array lives on the stack of the function and ends when it returns. The slice then leads to memory that is used for other things. The compiler does not always find this, so return a copy from an allocator or let the caller pass a buffer.

## Errors are values you must handle
Zig has no exceptions. A function that can fail says so in its return type, and the caller must deal with it. This keeps the path of the program visible.

### Error sets and error unions

`error{ Empty, OutOfRange }` is an **error set**, a list of names. `PortError!u16` is an **error union**: either one of these errors or a number.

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

You cannot use the number until you have dealt with the error, and you cannot ignore the result by accident.

### try and catch

| Form | Meaning |
|---|---|
| `try f()` | the value, or return the error from the current function |
| `f() catch 8080` | the value, or a default |
| `f() catch \|err\| { ... }` | run a block that sees the error |
| `if (f()) \|value\| { ... } else \|err\| { ... }` | one branch for each case |
| `f() catch unreachable` | "this cannot fail", and a stop in checked builds if it does |

`try` is by far the most common. It is only short for `f() catch |err| return err`. Because the word stands in the code, you see every place where a function may leave early. In a review you can point at each one and ask what must be cleaned up there.

```zig
const std = @import("std");

const Command = enum { start, stop };
const ReadError = error{UnknownCommand};

fn readCommand(text: []const u8) ReadError!Command {
    if (std.mem.eql(u8, text, "start")) return .start;
    if (std.mem.eql(u8, text, "stop")) return .stop;
    return error.UnknownCommand;
}

fn describe(text: []const u8) []const u8 {
    const command = readCommand(text) catch |err| switch (err) {
        error.UnknownCommand => return "please type start or stop",
    };
    return switch (command) {
        .start => "starting",
        .stop => "stopping",
    };
}

test "each input has an answer" {
    try std.testing.expectEqualStrings("starting", describe("start"));
    try std.testing.expectEqualStrings("please type start or stop", describe("go"));
}
```

A `switch` on an error must be complete, like any other. If `readCommand` gets a second error later, `describe` stops compiling until you handle it.

### Letting the compiler collect the errors

If you write only `!u16`, the compiler collects all errors that can come out of the function. This is convenient inside a program. For a public function, write the set, because it is part of the promise to the caller. Two sets can be joined with `ReadError || PortError`.

`anyerror` is the set of all errors. Avoid it, because the caller no longer knows what can happen.

`main` may return an error too: `pub fn main() !void`. The program then prints the error name and, in debug builds, a **trace** of the path that the error took through the functions.

### Errors carry no data

An error is only a name, stored as a small number. It has no message, no line number and no file name. If the caller needs details, return them another way. The usual pattern is a pointer to a struct that the function fills before it returns the error:

```zig
const Problem = struct { line: usize = 0 };

fn parse(text: []const u8, problem: *Problem) !void {
    var line: usize = 0;
    var lines = std.mem.splitScalar(u8, text, '\n');
    while (lines.next()) |content| {
        line += 1;
        if (content.len > 80) {
            problem.line = line;
            return error.LineTooLong;
        }
    }
}
```

### Error, null or stop

- Missing is normal: an optional such as `?usize`.
- Something failed, and the caller can react: an error.
- The program itself is wrong: `unreachable` or `@panic("text")`, which end it.

Do not write `catch unreachable` to save work. In a fast build there is no check behind it, and the program continues with nonsense if you were wrong.

### Exercise

Write `parsePair(text: []const u8) !u32` for texts such as `4x5`, which returns 20. A missing `x` gives `error.MissingMark`. Errors from reading the numbers are passed on. Use `std.fmt.parseInt(u32, part, 10)`.

### Solution

```zig
const std = @import("std");

fn parsePair(text: []const u8) !u32 {
    var parts = std.mem.splitScalar(u8, text, 'x');
    const left = parts.first();
    const right = parts.next() orelse return error.MissingMark;
    const width = try std.fmt.parseInt(u32, left, 10);
    const height = try std.fmt.parseInt(u32, right, 10);
    return std.math.mul(u32, width, height);
}

test "pairs" {
    try std.testing.expectEqual(@as(u32, 20), try parsePair("4x5"));
    try std.testing.expectError(error.MissingMark, parsePair("45"));
    try std.testing.expectError(error.InvalidCharacter, parsePair("4xa"));
    try std.testing.expectError(error.Overflow, parsePair("65536x65536"));
}
```

`std.math.mul` returns `error.Overflow` when the result does not fit. A plain `*` would stop the program in a checked build, and input from outside should never be able to do that.

### Key points

- `E!T` is an error or a value, and you must handle both.
- `try` passes the error on, and `catch` handles it here.
- A `switch` on an error set must be complete.
- Errors are names without data, so return details another way.
- Use `unreachable` only for what truly cannot happen.

### Questions

Question: What is the difference between try and catch in Zig?
Answer: try passes the error to the caller and leaves the function, while catch handles it on the spot, for example with a default value. In both cases the error cannot be ignored by accident.

Question: How do errors in Zig differ from exceptions?
Answer: An error is a normal return value, and its possibility shows in the type. Nothing jumps over functions in a hidden way, since each step has a try or a catch. They cost about as much as returning a number.

Question: How can a function tell the caller in which line an error happened?
Answer: The error itself carries no data. The function takes a pointer to a struct for details and fills in the line before it returns the error. The caller reads the struct only when it got an error.

Question: When is `catch unreachable` acceptable?
Answer: Only when you can prove that the call cannot fail, for example printing a number into a buffer that is surely large enough. In checked builds a mistake stops the program. In fast builds the behavior is undefined.
