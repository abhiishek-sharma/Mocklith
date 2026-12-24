---
title: Structs, pointers and memory
level: intermediate
---

## Structs, enums and tagged unions
Three tools describe your data. A **struct** groups values that belong together. An **enum** is one of a list of names. A **tagged union** is one of several forms, each with its own data.

### Structs

```zig
const std = @import("std");

const Item = struct {
    name: []const u8,
    cents: u32,
    count: u32 = 1,

    fn total(self: Item) u32 {
        return self.cents * self.count;
    }

    fn add(self: *Item, amount: u32) void {
        self.count += amount;
    }
};

test "a struct with functions" {
    var pen = Item{ .name = "pen", .cents = 200 };
    pen.add(2);
    try std.testing.expectEqual(@as(u32, 600), pen.total());

    const cup: Item = .{ .name = "cup", .cents = 500, .count = 2 };
    try std.testing.expectEqual(@as(u32, 1000), cup.total());
}
```

- Fields without a default must be given.
- `.{ ... }` leaves out the type name when the compiler knows it.
- A function inside a struct is an ordinary function in its namespace. `pen.total()` is short for `Item.total(pen)`.
- `self: Item` can only read. `self: *Item` can change the object, so `pen` must be a `var`. Zig takes the address for you in the call `pen.add(2)`.
- Assigning a struct copies all its fields. A slice inside is copied as a view, so both structs then look at the same bytes.

There are no classes, no inheritance and no constructors. By custom, a function named `init` returns a new value, and `deinit` frees what it holds. Every file is also a struct: `@import("cart.zig")` gives you a struct with its public declarations.

A struct with default values is the way to pass many settings: `open(path, .{ .create = true })`.

### Memory layout

The compiler may reorder the fields of a normal struct to save space, so never rely on the order. For two special needs there are other forms:

| Form | Layout | Use |
|---|---|---|
| `struct` | chosen by the compiler | everything normal |
| `extern struct` | same as in C | talking to C code |
| `packed struct` | fields sit bit by bit, in order | hardware registers, flags |

```zig
const std = @import("std");

const Rights = packed struct(u8) {
    read: bool = false,
    write: bool = false,
    rest: u6 = 0,
};

test "flags in one byte" {
    const rights = Rights{ .read = true, .write = true };
    const byte: u8 = @bitCast(rights);
    try std.testing.expectEqual(@as(u8, 3), byte);
}
```

The first field is the lowest bit. In C you would write shifts and masks for this.

### Enums

```zig
const State = enum {
    draft,
    paid,
    sent,

    fn isOpen(self: State) bool {
        return self != .sent;
    }
};
```

`.paid` is enough when the type is known. `enum(u8) { a = 1, b = 2 }` fixes the numbers. `@intFromEnum` gives the number, and `@enumFromInt` goes the other way, for numbers that you have checked. `std.meta.stringToEnum(State, "paid")` returns an optional, which is handy for reading text, and `@tagName(state)` gives the name as text.

Prefer an enum over several `bool` values. Three flags allow eight mixes, and most of them have no meaning. An enum with four names allows exactly four states.

### Tagged unions

```zig
const std = @import("std");

const Payment = union(enum) {
    cash,
    card: struct { last_digits: u16, fee: u32 },
    voucher: u32,

    fn cost(self: Payment, amount: u32) u32 {
        return switch (self) {
            .cash => amount,
            .card => |card| amount + card.fee,
            .voucher => |value| amount -| value,
        };
    }
};

test "each form has its own rule" {
    const card: Payment = .{ .card = .{ .last_digits = 1234, .fee = 30 } };
    try std.testing.expectEqual(@as(u32, 1030), card.cost(1000));
    const voucher: Payment = .{ .voucher = 1500 };
    try std.testing.expectEqual(@as(u32, 0), voucher.cost(1000));
    try std.testing.expectEqual(@as(u32, 1000), (Payment{ .cash = {} }).cost(1000));
}
```

`union(enum)` stores which form is active, the **tag**, together with the data. The `switch` gives you the data of the active form between the bars. If you add a form, every `switch` without `else` stops compiling, and you see what to change. `-|` subtracts and stops at zero.

Reading `payment.card` while another form is active stops the program in checked builds.

The size of a union is that of its largest form plus the tag. If one form is much larger than the others, store a pointer to it.

Tagged unions are the right model for "one of these": messages, commands, parts of a syntax tree. With separate optional fields, you could build states that make no sense.

### Exercise

Model a message that is either `quit`, `move` with `x` and `y` as `i32`, or `say` with text. Write a function `size` that returns the length of the text for `say` and 0 for all others.

### Solution

```zig
const std = @import("std");

const Message = union(enum) {
    quit,
    move: struct { x: i32, y: i32 },
    say: []const u8,

    fn size(self: Message) usize {
        return switch (self) {
            .say => |text| text.len,
            .quit, .move => 0,
        };
    }
};

test "only text has a size" {
    const hello: Message = .{ .say = "hello" };
    try std.testing.expectEqual(@as(usize, 5), hello.size());
    const step: Message = .{ .move = .{ .x = 1, .y = -1 } };
    try std.testing.expectEqual(@as(usize, 0), step.size());
}
```

Naming `.quit` and `.move` is better than `else`. A new form then forces you to decide about its size.

### Key points

- Functions in a struct are ordinary functions, and `self` is a normal parameter.
- Take `*Self` only when the function changes the object.
- The layout of a normal struct is not fixed. Use `extern` for C and `packed` for bits.
- `union(enum)` holds one of several forms with its data.
- Leave out `else` on your own enums and unions, so that new cases are found.

### Questions

Question: Does Zig have classes and inheritance?
Answer: No. It has structs with functions, and no inheritance. Shared parts are fields of the struct, and code that works with several types uses a tagged union, compile-time parameters or function pointers.

Question: When do you use a packed struct and when an extern struct?
Answer: `packed` places the fields bit by bit, which fits hardware registers and flag bytes. `extern` has the layout that a C compiler would choose, for data that crosses into C code. For all other data a normal struct is best, because the compiler can order it well.

Question: What is the advantage of a tagged union over a struct with several optional fields?
Answer: Exactly one form is active, so impossible mixes cannot be built. The switch gives access only to the data of the active form. The compiler also checks that all forms are handled.

Question: Why should you not write else in a switch over your own union?
Answer: `else` also covers forms that are added later. The compiler can then no longer show you the places that need a decision. Listing the forms keeps this help.

## Pointers and who may change what
You met slices, which are pointers with a length. This lesson shows the other pointer types and the rules that make them safer than in C.

### A pointer to one thing

`*T` points at exactly one `T`. `&x` takes the address, and `p.*` is the thing itself.

```zig
const std = @import("std");

fn addTax(cents: *u32) void {
    cents.* += cents.* / 5;
}

fn swap(a: *u32, b: *u32) void {
    const old = a.*;
    a.* = b.*;
    b.* = old;
}

test "change the values of the caller" {
    var price: u32 = 100;
    addTax(&price);
    try std.testing.expectEqual(@as(u32, 120), price);

    var other: u32 = 7;
    swap(&price, &other);
    try std.testing.expectEqual(@as(u32, 7), price);
}
```

A field of a struct behind a pointer is reached with a normal dot: `item.count`, not `item.*.count`. You cannot do arithmetic on `*T`, because one thing has no next one.

### All pointer types

| Type | Leads to | Length known? |
|---|---|---|
| `*T` | exactly one item | yes, one |
| `*[4]T` | an array | yes, in the type |
| `[]T` | several items | yes, stored beside the pointer |
| `[*]T` | several items | no |
| `[:0]const u8` | bytes with a zero at the end | yes, and the zero is promised |
| `[*:0]const u8` | bytes up to a zero, like a C string | no, search for the zero |
| `?*T` | one item or `null` | yes |
| `*anyopaque` | something of unknown type | no |

None of the types without `?` can be null. `?*T` takes no more space than a plain pointer, because the address 0 is used for `null`.

`[*]T` allows arithmetic and has no check. You see it at the border to C. Turn it into a slice as early as you can: `many[0..count]`.

### const belongs to the target

`*const u32` means that the number cannot be changed through this pointer. `const p: *u32` means that `p` always leads to the same place. The two are independent.

A pointer to something that can change turns into a pointer to const by itself. The other way is not allowed. So write `[]const u8` for every parameter that you only read. Then both constant text and buffers can be passed.

### Arguments: value or pointer

Zig passes arguments as constants. For a large struct, the compiler may pass an address behind the scenes, so you need not take `*const T` for speed. This has one consequence: do not change the original through another pointer while a function works with it.

Rule of thumb: take the value to read, take `*T` to change, take a slice for several items.

### Pointers that lead nowhere

The compiler does not track how long things live. These are the classic mistakes:

```zig
fn makeName() []const u8 {
    var buffer = [_]u8{ 'a', 'b' };
    return &buffer; // wrong: buffer ends with the function
}
```

- **A pointer to a local value** that outlives the function, as above.
- **A pointer into a list that grew.** A growing list may move its items to a new place. A pointer from before then leads to freed memory. Keep the position and not the pointer.
- **Use after free.** The memory was given back, but some struct still holds the address.
- **A struct that contains a pointer to itself** and is then copied. The copy points into the old one.

Two habits help: let one place own each piece of memory, and set a pointer to `undefined` or `null` after freeing.

### Casts

`@ptrCast` changes the type of the target, and `@alignCast` promises a stricter **alignment**. Alignment means that the address must be a multiple of some number, for example 4 for a `u32`. `std.mem.readInt(u32, bytes[0..4], .little)` is the better way to read a number from raw bytes. It has no alignment rule and states the byte order.

`@fieldParentPtr` goes from a pointer to a field back to its struct. It is used for lists whose links sit inside your own struct.

### Exercise

This function should return the first word of a text. Say whether it is safe, and why. Then say when it would become unsafe.

```zig
fn firstWord(text: []const u8) []const u8 {
    for (text, 0..) |byte, i| {
        if (byte == ' ') return text[0..i];
    }
    return text;
}
```

### Solution

It is safe. The result is a slice of the same memory that the caller passed, so it lives as long as the text of the caller. Nothing is copied and nothing must be freed.

It becomes unsafe if the caller frees or changes the text and goes on using the word. State this in the comment: "The result points into `text`." If the word must live longer, copy it with `allocator.dupe(u8, word)`.

### Key points

- `*T` leads to one item, `[]T` to several with a length, and `[*]T` has no length.
- A pointer is never null unless its type says `?`.
- Write `const` for every target that you only read.
- Pointers into a list become invalid when the list grows.
- The compiler does not check lifetimes, so document who owns the memory.

### Questions

Question: What is the difference between `*u8`, `[]u8` and `[*]u8`?
Answer: `*u8` leads to exactly one byte. `[]u8` leads to several and knows how many, so access can be checked. `[*]u8` leads to several without a length, as in C, and nothing is checked.

Question: Why is a pointer into a growing list dangerous?
Answer: When the list needs more room, it may allocate a new block, move the items and free the old one. The pointer still holds the old address. Store the index instead, or reserve enough room before you take pointers.

Question: Does Zig prevent use after free like Rust does?
Answer: No. Zig has no rules about lifetimes that the compiler checks. It offers help in debug builds, such as an allocator that reports leaks and double frees. The programmer must keep ownership clear.

Question: Why is `?*T` as small as `*T`?
Answer: A normal pointer can never be zero, so the address zero is free to stand for null. The optional needs no extra flag. This also makes it fit for C functions that may return null.

## Allocators are passed in
Local variables live on the **stack** and disappear when their function ends. For data whose size you do not know in advance, or that must live longer, you need the **heap**. In Zig, you ask an **allocator** for heap memory, and nothing in the language does it behind your back.

A function that needs heap memory takes an allocator as an argument. So you see from its signature that it allocates, and the caller chooses how.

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

`defer` runs a line when the block ends. The next lesson covers it.

| Call | Work |
|---|---|
| `alloc(T, n)` and `free(slice)` | several items |
| `create(T)` and `destroy(pointer)` | one item |
| `dupe(T, slice)` | a copy of a slice |
| `realloc(slice, n)` | another size, perhaps at another place |

Allocation can fail, so these functions return `error.OutOfMemory`. You handle it like any other error, and usually `try` is right. New memory is not cleared.

### Which allocator

| Allocator | Behavior | Fits |
|---|---|---|
| arena | frees everything in one step | one request, one file, a short tool |
| fixed buffer | hands out parts of an array that you own | small devices, code that must not touch the heap |
| debug allocator of the standard library | finds leaks and double frees, slow | development |
| page allocator | asks the system for whole pages | as a base for others |
| C allocator | uses `malloc` | programs that link the C library |
| testing allocator | reports leaks as failed tests | tests |

The general-purpose debug allocator has had different names in different releases, so check yours.

### Arena

Many tasks end all at once. When a request is answered, all memory for it can go. An **arena** collects allocations and frees them together.

```zig
const std = @import("std");

fn countLong(parent: std.mem.Allocator, words: []const []const u8) !usize {
    var arena = std.heap.ArenaAllocator.init(parent);
    defer arena.deinit();
    const allocator = arena.allocator();

    var count: usize = 0;
    for (words) |word| {
        const line = try std.fmt.allocPrint(allocator, "<{s}>", .{word});
        if (line.len > 5) count += 1;
    }
    return count;
}

test "no single free is needed" {
    const words = [_][]const u8{ "tea", "sugar", "milk" };
    const result = try countLong(std.testing.allocator, &words);
    try std.testing.expectEqual(@as(usize, 2), result);
}
```

Inside the function nobody frees a line, and nothing leaks. It is also faster than many single frees. The price is that memory is kept until the end, so do not use one arena for a server that runs forever. Use one for each request.

Never return something from the arena to a caller that lives longer. Copy it with the parent allocator.

### Fixed buffer

```zig
var storage: [256]u8 = undefined;
var fixed = std.heap.FixedBufferAllocator.init(&storage);
const allocator = fixed.allocator();
const small = try allocator.alloc(u8, 100);
```

When the 256 bytes are used up, it returns `error.OutOfMemory`. The program never needs more memory than you planned. The array lives on the stack here, so the results must not leave the function.

If you only need to format some text, an allocator is not needed at all: `std.fmt.bufPrint(&buffer, "{d}", .{number})` writes into your array and returns the used part.

### Who frees it

The compiler does not track ownership. So write it into the comment above each function, as with `repeat`. Common agreements:

- A function that returns new memory says "caller owns the result".
- A struct with an `init` and a `deinit` owns what it holds.
- A function that only looks at a slice frees nothing.

Free with the **same** allocator that gave the memory. Freeing with another one is a serious bug.

### Exercise

Write `join(allocator, a, b)`, which returns a new text with both parts. Use `@memcpy(target, source)`, which copies items between slices of equal length. Test that it does not leak.

### Solution

```zig
const std = @import("std");

/// The caller owns the result.
fn join(allocator: std.mem.Allocator, a: []const u8, b: []const u8) ![]u8 {
    const result = try allocator.alloc(u8, a.len + b.len);
    @memcpy(result[0..a.len], a);
    @memcpy(result[a.len..], b);
    return result;
}

test "join two texts" {
    const allocator = std.testing.allocator;
    const text = try join(allocator, "tea", "pot");
    defer allocator.free(text);
    try std.testing.expectEqualStrings("teapot", text);
}
```

If you remove the `defer` line, the test fails with a message about leaked memory. Try it once, so you know what it looks like.

### Key points

- Nothing in Zig allocates in a hidden way, and allocators are arguments.
- Allocation can fail and returns an error.
- An arena frees everything at once and fits work with a clear end.
- Free memory with the allocator that gave it.
- State in a comment who owns the result.

### Questions

Question: Why do Zig functions take an allocator as an argument instead of using one global heap?
Answer: The signature then shows that the function allocates, and the caller can choose a strategy, such as an arena or a fixed buffer. In tests you can pass an allocator that reports leaks.

Question: When is an arena a good choice, and when is it not?
Answer: It fits work that ends at one point, such as a request or the parsing of one file. All memory goes in one fast step. It does not fit long-running code that creates and drops objects all the time, because nothing is returned before the end.

Question: How can you prove that a function uses no heap memory?
Answer: It takes no allocator and returns no owned memory, so its signature already tells you. If it needs scratch space, pass a fixed buffer allocator. That can never use more than the array behind it.

Question: What does the testing allocator do for you?
Answer: It remembers every allocation of a test. If something is not freed, or freed twice, the test fails and shows where the memory came from. So leaks are found by normal tests and not in production.

## Cleanup with defer and errdefer
Zig has no destructors, so nothing is freed on its own. If you open a file, take a lock or allocate memory, you must give it back on every path out of the block, also on the error paths. Two keywords make this easy to get right.

### defer

`defer` runs a line when the current **block** ends, whichever way it ends. Write it directly after you got the resource, so the two stay together.

```zig
const std = @import("std");

test "defer runs in reverse order" {
    var order: [3]u8 = undefined;
    var used: usize = 0;
    {
        defer {
            order[used] = 'a';
            used += 1;
        }
        defer {
            order[used] = 'b';
            used += 1;
        }
        order[used] = 'c';
        used += 1;
    }
    try std.testing.expectEqualStrings("cba", order[0..used]);
}
```

Several `defer` lines run in reverse order. That is what you want, because later things often depend on earlier ones.

Without `defer`, you would have to repeat the cleanup before every `return` and after every call that can fail. The next person who adds a `try` in the middle would forget it. With `defer`, the new exit is covered without any thought.

Two details matter:

- It belongs to the block and not to the function. A `defer` inside a loop body runs at the end of each round.
- It does not run if the process ends at once, for example through `@panic` or an exit call.

You cannot leave a function with `return` or `try` from inside a `defer`. If closing can fail, call it on the normal path with `try`, or handle the error in the deferred block.

### errdefer

`errdefer` runs only if the function returns an error. You need it when a function builds something and gives it to the caller: on success the caller owns it, and on failure you must free the part you already have.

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

Look at the three cases:

| What happens | `defer` for input | `errdefer` for input | nothing |
|---|---|---|---|
| both allocations work | freed too early, a bug | kept, right | kept, right |
| the second one fails | freed, right | freed, right | leaked, a bug |

Only `errdefer` is right in both rows. No `errdefer` is needed for `output`, because nothing after it can fail. If you add another step later, you must add one. A good habit is to write it at once, even for the last allocation, so that the next change is safe.

### The init and deinit pattern

A struct that owns memory has a pair of functions:

```zig
const Log = struct {
    allocator: std.mem.Allocator,
    name: []u8,
    data: []u8,

    fn init(allocator: std.mem.Allocator, name: []const u8) !Log {
        const own_name = try allocator.dupe(u8, name);
        errdefer allocator.free(own_name);
        const data = try allocator.alloc(u8, 1024);
        return .{ .allocator = allocator, .name = own_name, .data = data };
    }

    fn deinit(self: *Log) void {
        self.allocator.free(self.data);
        self.allocator.free(self.name);
        self.* = undefined;
    }
};
```

The user writes two lines that belong together:

```zig
var log = try Log.init(allocator, "main");
defer log.deinit();
```

The name is copied, so the caller may change or free its own text. `self.* = undefined` marks the struct as dead. A later use then fails more visibly in debug builds.

### Testing the failure

The error path runs almost never, so bugs hide there. The standard library can make each allocation fail in turn: `std.testing.checkAllAllocationFailures` runs a function again and again, lets the first, second, third allocation fail, and checks that nothing leaks. With it, a forgotten `errdefer` is found by a test.

### Exercise

Find the two bugs in this function and correct it.

```zig
fn load(allocator: std.mem.Allocator) ![][]u8 {
    const rows = try allocator.alloc([]u8, 2);
    defer allocator.free(rows);
    rows[0] = try allocator.dupe(u8, "first");
    rows[1] = try allocator.dupe(u8, "second");
    return rows;
}
```

### Solution

`defer` frees `rows` on success too, so the caller gets freed memory. And if the second `dupe` fails, the first copy leaks.

```zig
fn load(allocator: std.mem.Allocator) ![][]u8 {
    const rows = try allocator.alloc([]u8, 2);
    errdefer allocator.free(rows);
    rows[0] = try allocator.dupe(u8, "first");
    errdefer allocator.free(rows[0]);
    rows[1] = try allocator.dupe(u8, "second");
    return rows;
}
```

The two `errdefer` lines run in reverse order: first the row, then the list that holds it. For a longer list, keep a count of the rows that are done and free them in a loop inside one `errdefer`. An arena would avoid all of this.

### Key points

- `defer` runs at the end of the block, and `errdefer` only when an error leaves the function.
- Write the cleanup directly after you got the resource.
- Several of them run in reverse order.
- Use `errdefer` for things that you hand to the caller on success.
- Test the failure paths, because they rarely run by themselves.

### Questions

Question: A function allocates two buffers and returns both. Why does the first one need errdefer and not defer?
Answer: If the second allocation fails, errdefer frees the first one so it does not leak. On success the caller needs both, and defer would free the buffer before returning it.

Question: When does a defer inside a loop body run?
Answer: At the end of each round, because it belongs to the block and not to the function. So a file opened in the loop is closed before the next one is opened.

Question: How do defer and destructors in C++ or Rust compare?
Answer: A destructor is tied to the type and runs without a visible line. defer is written at each use, so you see what happens, but you can forget it. Zig prefers visible code and helps with leak checks in tests.

Question: In which order do three defer lines run, and why does it make sense?
Answer: In reverse order, the last one first. Later resources often use earlier ones, for example a buffer inside a struct. So the newest must be released before the thing it depends on.

## Lists, maps and text with the standard library
The standard library has the containers that you know from other languages. They follow the rules from the last lessons: they take an allocator, their functions can fail, and you free them.

### A growing list

`std.ArrayList(T)` is a list that grows. In current releases the list does not store the allocator. You pass it to each call that may need memory.

```zig
const std = @import("std");

test "a list that grows" {
    const allocator = std.testing.allocator;
    var numbers: std.ArrayList(u32) = .empty;
    defer numbers.deinit(allocator);

    try numbers.append(allocator, 5);
    try numbers.appendSlice(allocator, &.{ 7, 9 });
    try std.testing.expectEqual(@as(usize, 3), numbers.items.len);
    try std.testing.expectEqual(@as(u32, 7), numbers.items[1]);

    _ = numbers.orderedRemove(0);
    try std.testing.expectEqual(@as(u32, 7), numbers.items[0]);
}
```

> Up to version 0.14, the usual list stored the allocator. You wrote `std.ArrayList(u32).init(allocator)`, then `list.append(5)` and `list.deinit()`. The form above was called `ArrayListUnmanaged` there. Older code and articles show the old form.

- `numbers.items` is a slice of the current items. Use it for loops, sorting and access.
- `append` is cheap on average. When the room is used up, the list takes a larger block and moves the items. A pointer or slice from before is then invalid.
- `orderedRemove` moves all later items down. `swapRemove` puts the last item into the gap, which is fast but changes the order.
- `toOwnedSlice(allocator)` gives you the memory as a slice that you must free, and leaves the list empty.
- `ensureTotalCapacity` reserves room, and `appendAssumeCapacity` then cannot fail.

### Maps

`std.StringHashMap(V)` finds a value by text. `std.AutoHashMap(K, V)` works for keys such as numbers and simple structs.

```zig
const std = @import("std");

test "count words" {
    const allocator = std.testing.allocator;
    var counts = std.StringHashMap(u32).init(allocator);
    defer counts.deinit();

    var words = std.mem.tokenizeScalar(u8, "tea milk tea", ' ');
    while (words.next()) |word| {
        const entry = try counts.getOrPut(word);
        if (!entry.found_existing) entry.value_ptr.* = 0;
        entry.value_ptr.* += 1;
    }
    try std.testing.expectEqual(@as(?u32, 2), counts.get("tea"));
    try std.testing.expectEqual(@as(?u32, null), counts.get("salt"));
}
```

`getOrPut` searches once and gives a pointer to the place. For a new key the place holds no value yet, so you must fill it. `get` returns an optional.

> A `StringHashMap` does not copy the keys. It stores the slices that you give it. If the text behind a key is freed or overwritten, the map is broken. In the test the text is a constant, so it is safe. When you read lines into one buffer that is used again, copy each new key with `dupe` and free all keys at the end.

`std.AutoHashMap` refuses slices as keys, because it is not clear whether you mean the address or the content. The order of a hash map is not defined. If you need the order of insertion, use one of the array hash maps.

### Sorting

```zig
const std = @import("std");

const Item = struct { name: []const u8, cents: u32 };

fn cheaper(_: void, a: Item, b: Item) bool {
    return a.cents < b.cents;
}

test "sort by price" {
    var items = [_]Item{
        .{ .name = "cup", .cents = 500 },
        .{ .name = "pen", .cents = 200 },
    };
    std.mem.sort(Item, &items, {}, cheaper);
    try std.testing.expectEqualStrings("pen", items[0].name);
}
```

The function answers "does a come before b?". The third argument is a context that your function gets as its first parameter. `{}` is the empty value of type `void`, for "no context". For plain numbers, use `std.sort.asc(u32)` as the function. `std.mem.sort` keeps the order of equal items.

### Text and numbers

| Call | Work |
|---|---|
| `std.fmt.parseInt(u32, text, 10)` | text to integer, may fail |
| `std.fmt.parseFloat(f64, text)` | text to float |
| `std.fmt.bufPrint(&buffer, "{d}", .{n})` | formatted text in your buffer |
| `std.fmt.allocPrint(allocator, "{s}", .{x})` | formatted text in new memory |
| `std.ascii.toLower(byte)` | one ASCII letter |
| `std.unicode` | functions for UTF-8 |

Format details stand after a colon: `{d:0>3}` fills with zeros to a width of three, `{d:.2}` prints two digits after the point, and `{x}` prints hexadecimal. The compiler checks the format string and the number of arguments.

### Files and output

Reading files and writing to the standard output has changed most between releases, so look at the documentation of your version. Three ideas stay the same. Output goes through a buffer that you provide, and you must **flush** it at the end, or the last part is lost. Closing is your job, with `defer`. And reading a whole file takes an allocator and a limit for the size.

Write your own functions so that they take a slice of bytes or a general reader and writer. Then tests need no files.

### Exercise

Write `unique(allocator, values: []const u32) ![]u32`, which returns the different values in the order of their first appearance. Use a list and a map.

### Solution

```zig
const std = @import("std");

/// The caller owns the result.
fn unique(allocator: std.mem.Allocator, values: []const u32) ![]u32 {
    var seen = std.AutoHashMap(u32, void).init(allocator);
    defer seen.deinit();
    var result: std.ArrayList(u32) = .empty;
    errdefer result.deinit(allocator);

    for (values) |value| {
        const entry = try seen.getOrPut(value);
        if (!entry.found_existing) try result.append(allocator, value);
    }
    return result.toOwnedSlice(allocator);
}

test "unique values keep their order" {
    const allocator = std.testing.allocator;
    const result = try unique(allocator, &.{ 4, 2, 4, 9, 2 });
    defer allocator.free(result);
    try std.testing.expectEqualSlices(u32, &.{ 4, 2, 9 }, result);
}
```

A map with values of type `void` is a set. `seen` is always freed, so it gets `defer`. `result` goes to the caller on success, so it gets `errdefer`.

### Key points

- `ArrayList` grows, and its `items` field is a slice.
- Growing can move the items, so do not keep pointers into the list.
- `getOrPut` searches a map only once.
- A string map stores your slices as keys and does not copy them.
- Flush buffered output before the program ends.

### Questions

Question: Your StringHashMap returns wrong results after you read the next line of a file. Why?
Answer: The map stores the key slices and not copies. They point into the line buffer, which now holds other text. Copy each new key with the allocator before you store it, and free the keys at the end.

Question: What is the difference between orderedRemove and swapRemove?
Answer: `orderedRemove` keeps the order and moves all later items, so its cost grows with the length. `swapRemove` moves the last item into the gap in constant time but changes the order. Use the second when the order does not matter.

Question: Why does AutoHashMap not accept []const u8 as a key type?
Answer: A slice could be compared by address or by content, and the automatic choice would surprise somebody. Zig makes you decide. For text, StringHashMap compares the content.

Question: What does toOwnedSlice do, and who frees the result?
Answer: It hands the memory of the list to you as a slice of the exact length and leaves the list empty. The caller then owns the slice and frees it with the same allocator. A later deinit of the list is still harmless.
