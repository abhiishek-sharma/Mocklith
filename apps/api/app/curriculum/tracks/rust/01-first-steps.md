---
title: First steps
level: basic
---

## Set up Rust and run a program
Languages such as C and C++ give you full control over memory, and with it the freedom to read memory that was already released. Languages such as Python and Java take that risk away with a **garbage collector**, a part of the program that looks for unused memory while the program runs. Rust takes a third way. The compiler checks how your code uses memory **before** the program runs. You get the speed of C without its most dangerous mistakes, and there is no collector. The price is that the compiler is strict, and you must learn its rules.

### Install the tools

Rust is installed with a small program called `rustup`. The official Rust site shows the one command for your system. It gives you three tools that you will use every day:

| Tool | What it does |
|---|---|
| `rustc` | the compiler, which turns source code into a program |
| `cargo` | creates projects, builds them, runs tests, downloads libraries |
| `rustup` | installs and updates Rust itself |

Check that it works, and update later with one command:

```bash
rustc --version
cargo --version
rustup update
```

A new stable version appears every six weeks. Old code keeps compiling. Larger changes to the language are collected in an **edition**, such as 2021 or 2024. Each project states its edition, and projects of different editions work together.

### Create a project

```bash
cargo new greeter
cd greeter
cargo run
```

`cargo new` makes a folder with this content:

```text
greeter/
  Cargo.toml      name, version, edition and dependencies
  src/
    main.rs       the program
```

`cargo run` builds the project and starts it. The finished program is in `target/debug/`. These are the commands you need at first:

| Command | Meaning |
|---|---|
| `cargo run` | build and run |
| `cargo check` | only look for errors, much faster than a build |
| `cargo build --release` | build with full optimization, into `target/release/` |
| `cargo test` | run the tests |
| `cargo fmt` | format the code in the standard style |
| `cargo clippy` | report likely mistakes and clumsy code |
| `cargo doc --open` | build the documentation and show it |

Use `cargo check` all the time while you write. A normal **debug build** compiles fast and runs slowly, with extra checks. A **release build** compiles slowly and runs fast. Never measure speed with a debug build.

### Read the first program

```rust
fn main() {
    let name = "Mina";
    let tasks = 3;
    println!("Hello, {name}!");
    println!("You have {} open tasks.", tasks);
    println!("Next week: {}", tasks * 2);
}
```

Output:
```text
Hello, Mina!
You have 3 open tasks.
Next week: 6
```

- `fn main()` declares a function without parameters. The program starts here.
- `let` gives a value a name. Rust works out the type.
- `println!` prints a line. The `!` says that it is a **macro**, which is code that writes code. It is needed here because a normal function cannot take a varying number of arguments.
- `{name}` inside the text prints a variable. `{}` prints the next argument, which can be any expression.
- Statements end with a semicolon.

A comment starts with `//` and goes to the end of the line. A comment with `///` before a function is documentation, and `cargo doc` turns it into a page.

### Useful forms in println!

```rust
fn main() {
    let price = 4.5;
    let items = [3, 5];
    println!("{price:.2}");
    println!("[{:>6}] [{:<6}] [{:06}]", 42, 42, 42);
    println!("{:?}", items);
    println!("{{}} {:x} {:b}", 255, 5);
}
```

Output:
```text
4.50
[    42] [42    ] [000042]
[3, 5]
{} ff 101
```

`.2` asks for two decimals. `>6` and `<6` set a width and the side. `{:?}` is the form for programmers, called **debug** output. It works for lists and most other values that the plain `{}` refuses. `{{` prints one brace. `eprintln!` works in the same way and writes to the error output.

### Exercise

Write a program that prints a line for a shop receipt: the product `Tea`, padded to 8 characters on the right side, then the price `3.5` with two decimals in a field of width 7. The result is `Tea        3.50`.

### Solution

```rust
fn main() {
    let product = "Tea";
    let price = 3.5;
    println!("{product:<8}{price:>7.2}");
}
```

Output:
```text
Tea        3.50
```

The part after the colon is read in this order: alignment, width, then the dot and the number of decimals.

### Key points

- Rust checks memory use at compile time, so it needs no garbage collector.
- `cargo` creates, builds, tests and documents projects, and `cargo check` is the fast way to find errors.
- Debug builds are slow and careful, and release builds are fast.
- `println!` is a macro, `{}` is for users and `{:?}` is for programmers.

### Questions

Question: How does Rust manage memory without a garbage collector?
Answer: The compiler follows fixed rules of ownership. It knows at compile time where each value ends its life and inserts the code that frees it there. So there are no pauses for collection and no manual free calls.

Question: What is the difference between cargo check, cargo build and cargo build --release?
Answer: check only looks for errors and produces no program, so it is the fastest. build makes a debug program with extra checks and little optimization. With --release, the compiler optimizes fully, so building takes longer and the program runs much faster.

Question: Why does println! have an exclamation mark?
Answer: It marks a macro call. A macro is expanded into code at compile time, so it can take any number of arguments and check the format text against them before the program runs.

## Variables, constants and number types
In many programs, a value changes at a place where nobody expected it. Rust makes change something that you ask for. A variable is **immutable** by default: once it has a value, it keeps that value.

```rust
fn main() {
    let limit = 10;
    let mut used = 7;
    used += 2;
    println!("{used} of {limit}");
}
```

Output:
```text
9 of 10
```

If you write `limit += 1`, the compiler refuses with "cannot assign twice to immutable variable". Add `mut` only where a value has to change. A reader then sees at once which names stay fixed.

### Shadowing

You may declare the same name again with `let`. The new variable **shadows** the old one. This is not a change of the old value. It is a second variable, and it can even have another type.

```rust
fn main() {
    let input = " 42 ";
    let input = input.trim();
    let input: i32 = input.parse().unwrap();
    {
        let input = input * 2;
        println!("inner {input}");
    }
    println!("outer {input}");
}
```

Output:
```text
inner 84
outer 42
```

This saves names such as `input_text` and `input_number`. The variable inside the braces ends with its block, so outside the old value is visible again. The text after the colon, `: i32`, states a type by hand. It is needed here, because `parse` can produce many types.

### Constants and statics

```rust
const MAX_RETRIES: u32 = 3;
static APP_NAME: &str = "greeter";

fn main() {
    println!("{APP_NAME} tries {MAX_RETRIES} times");
}
```

Output:
```text
greeter tries 3 times
```

A `const` needs a type, is written in capitals, and must be known at compile time. The compiler copies its value to each place of use. A `static` is one fixed place in memory that lives as long as the program. Prefer `const`.

### Integer types

| Size | Signed | Unsigned |
|---|---|---|
| 8 bit | `i8` | `u8` |
| 16 bit | `i16` | `u16` |
| 32 bit | `i32` | `u32` |
| 64 bit | `i64` | `u64` |
| 128 bit | `i128` | `u128` |
| pointer size | `isize` | `usize` |

Signed types hold negative numbers. A `u8` holds 0 to 255, an `i8` holds -128 to 127. Without other information, a whole number is an `i32`. Sizes and positions in lists are always `usize`. You can write `1_000_000`, `0xff`, `0b1010` and `7u8`.

Floating point types are `f64`, the default, and `f32`. `bool` is `true` or `false`. A `char` is one Unicode character in single quotes, such as `'a'` or `'é'`, and always takes four bytes.

### Overflow

What happens when a number no longer fits? In a debug build the program **panics**, which means it stops with a message. In a release build the number wraps around to the other end, unless you turn the check on in the build settings. Never build on either behavior. If overflow can happen, say what you want:

```rust
fn main() {
    let level: u8 = 250;
    println!("{:?}", level.checked_add(10));
    println!("{:?}", level.checked_add(5));
    println!("{}", level.saturating_add(10));
    println!("{}", level.wrapping_add(10));
}
```

Output:
```text
None
Some(255)
255
4
```

`checked_add` tells you whether it worked. `Some` and `None` are explained in a later lesson; read them as "a value" and "no value". `saturating_add` stops at the limit, and `wrapping_add` goes around on purpose.

### Converting between numbers

Rust never converts numbers silently. `let total: i64 = 5i32;` is an error. There are two ways.

- `i64::from(5i32)` works only where nothing can be lost. For the risky direction, `u8::try_from(300)` returns an error value when the number does not fit.
- `300 as u8` always does something. It cuts off the upper bits, so you get 44. From a float it drops the decimals and stops at the limits of the type.

Use `as` only when you are sure about the range. A silent cut is a classic source of bugs.

> `0.1 + 0.2 == 0.3` is false in Rust too, because floating point numbers are binary fractions. Keep money in whole cents, as an integer.

### Exercise

A storage counter is a `u8` with the value 200. Add 100 in three ways: checked, saturating and with a conversion to `u32` first. Print all three.

### Solution

```rust
fn main() {
    let stored: u8 = 200;
    println!("{:?}", stored.checked_add(100));
    println!("{}", stored.saturating_add(100));
    println!("{}", u32::from(stored) + 100);
}
```

Output:
```text
None
255
300
```

The third way is usually the right one for a sum: choose a type that is large enough for the result.

### Key points

- Variables are immutable unless you write `mut`.
- Shadowing with a second `let` makes a new variable, possibly with another type.
- Whole numbers default to `i32`, and list positions are `usize`.
- Overflow panics in debug builds and wraps in release builds, so use `checked_`, `saturating_` or `wrapping_` methods when it can happen.
- `as` cuts values silently, while `from` and `try_from` are safe.

### Questions

Question: What is the difference between shadowing and mut?
Answer: With mut, one variable changes its value and must keep its type. Shadowing uses let again and creates a new variable with the same name, which may have a different type. The old variable is untouched and becomes visible again when the inner block ends.

Question: What happens when an integer overflows in Rust?
Answer: In a debug build the program panics. In a release build it wraps around by default. If overflow is possible in the logic, use checked, saturating or wrapping methods to state the behavior, or a larger type.

Question: When would you use try_from in place of as?
Answer: Whenever the value might not fit into the target type. try_from returns an error in that case, so the problem is handled. as always produces a number, even if it had to cut off bits, so a bug can stay hidden.

Question: What is the difference between const and static?
Answer: A const is a value that is copied into each place where it is used. A static is one place in memory with a fixed address that lives for the whole program. Most fixed values should be a const.

## Functions, expressions, tuples and arrays
A program of any size is made of small functions. Rust asks you to write down the types of all parameters and of the result. Inside a function, the compiler works out most types alone. This is a deliberate split: the signature is a contract that people read, and the body is a detail.

```rust
fn area(width: u32, height: u32) -> u32 {
    width * height
}

fn main() {
    println!("{}", area(3, 4));
}
```

Output:
```text
12
```

The type after `->` is the type of the result. There is no `return`, and there is no semicolon after `width * height`. That is not an accident.

### Statements and expressions

An **expression** produces a value: `3 + 4`, a function call, even a block in braces. A **statement** does something and produces no value. `let x = 5;` is a statement.

A block has the value of its last expression, if that expression has **no semicolon**. A function body is a block, so its last expression is the result.

```rust
fn main() {
    let subtotal = 80;
    let total = {
        let shipping = 5;
        subtotal + shipping
    };
    println!("{total}");

    let nothing = {
        subtotal + 1;
    };
    println!("{nothing:?}");
}
```

Output:
```text
85
()
```

With a semicolon at the end, the block has the value `()`, called **unit**. It means "nothing of interest". A function without `->` returns unit. This explains a frequent beginner error. If you put a semicolon after the last line of a function that should return a number, the compiler says "expected `u32`, found `()`" and even points at the semicolon.

Use `return` for leaving early:

```rust
fn shipping(total: u32, member: bool) -> u32 {
    if member {
        return 0;
    }
    if total > 50 { 3 } else { 7 }
}

fn main() {
    println!("{} {}", shipping(20, true), shipping(60, false));
    println!("{}", shipping(20, false));
}
```

Output:
```text
0 3
7
```

### Tuples

A **tuple** groups a fixed number of values that may have different types. Functions use it to return several results.

```rust
fn min_and_max(a: i32, b: i32) -> (i32, i32) {
    if a < b { (a, b) } else { (b, a) }
}

fn main() {
    let pair = min_and_max(9, 4);
    println!("{} {}", pair.0, pair.1);
    let (low, high) = min_and_max(2, 7);
    println!("{low} {high}");
}
```

Output:
```text
4 9
2 7
```

You read a field with a dot and its number, or take the tuple apart with a pattern on the left side of `let`. If a tuple has more than two or three fields, a struct with named fields is clearer. You will meet structs in the third chapter.

### Arrays

An **array** has a fixed length, and all items have one type. The length is part of the type: `[i32; 3]` and `[i32; 4]` are different types.

```rust
fn main() {
    let days = ["Mon", "Tue", "Wed"];
    let mut counts = [0; 5];
    counts[1] = 8;
    println!("{} {}", days[0], days.len());
    println!("{counts:?}");
    let index = days.len() + 2;
    println!("{:?}", days.get(index));
}
```

Output:
```text
Mon 3
[0, 8, 0, 0, 0]
None
```

`[0; 5]` means five times the value 0. Each access is checked. `days[index]` with an index of 5 would panic with "index out of bounds", and it would never read foreign memory as in C. `get` returns `None` in place of a panic.

An array lives directly where it is declared, usually on the stack. For a list that grows, you use a **vector**, `Vec`, which a later lesson covers.

### Functions inside functions, and names

You can define a function inside another one when only that one needs it. The order of functions in a file does not matter. Names of functions and variables are written in `snake_case`, and types in `CamelCase`. The compiler warns when you do it differently. A name that starts with an underscore, like `_unused`, tells the compiler that you know it is not used.

### Exercise

Write `split_minutes(total: u32) -> (u32, u32)` that turns minutes into hours and minutes. `split_minutes(135)` gives `(2, 15)`. Print the result as `2h 15m`.

### Solution

```rust
fn split_minutes(total: u32) -> (u32, u32) {
    (total / 60, total % 60)
}

fn main() {
    let (hours, minutes) = split_minutes(135);
    println!("{hours}h {minutes}m");
}
```

Output:
```text
2h 15m
```

Dividing two integers drops the remainder, and `%` gives the remainder.

### Key points

- Function signatures state all types, and bodies mostly do not need them.
- The last expression of a block without a semicolon is its value.
- `()` is the unit value and means that there is no result.
- Tuples group different types, arrays hold a fixed number of items of one type.
- Array access is checked, and `get` returns `None` in place of a panic.

### Questions

Question: What does a semicolon change at the end of a function's last line?
Answer: Without it, the line is an expression and becomes the return value. With it, the line is a statement and the function returns unit. If the signature promises another type, the compiler reports a mismatch.

Question: What happens in Rust when you read an array past its end?
Answer: Every access by index is checked. If the index is too large, the program panics with a clear message and does not read foreign memory. Use get when a missing item is a normal case, because it returns an Option.

Question: When do you choose an array and when a vector?
Answer: An array has a length that is fixed at compile time and is part of the type, so it suits things like the 12 months or a buffer of known size. A vector can grow and shrink and keeps its items on the heap. For most lists of data you use a vector.

## Conditions, loops and labels
Programs decide and repeat. Rust has the usual tools, with one difference that you will soon like: most of them are expressions, so they can produce a value.

### if

```rust
fn main() {
    let stock = 4;
    if stock == 0 {
        println!("sold out");
    } else if stock < 5 {
        println!("only {stock} left");
    } else {
        println!("in stock");
    }
    let label = if stock > 0 { "open" } else { "closed" };
    println!("{label}");
}
```

Output:
```text
only 4 left
open
```

There are no parentheses around the condition, and the braces are always required. The condition must be a `bool`. `if stock { }` is an error, because Rust does not treat numbers as true or false. When `if` gives a value, both branches must have the same type, and an `else` is needed. This form replaces the `?:` operator of other languages.

The logical operators are `&&`, `||` and `!`. The first two stop early: in `a && b`, the part `b` is not evaluated when `a` is false.

### loop

`loop` repeats until you leave it with `break`. It can hand out a value:

```rust
fn main() {
    let mut attempts = 0;
    let result = loop {
        attempts += 1;
        if attempts * attempts > 20 {
            break attempts;
        }
    };
    println!("{result}");
}
```

Output:
```text
5
```

Use `loop` in place of `while true`. The compiler then knows that the code after the loop is reached only through `break`.

### while

`while` checks a condition before each round.

```rust
fn main() {
    let mut fuel = 7;
    while fuel > 0 {
        fuel -= 3;
        if fuel < 0 {
            println!("empty");
            continue;
        }
        println!("fuel {fuel}");
    }
}
```

Output:
```text
fuel 4
fuel 1
empty
```

`continue` jumps to the next round.

### for

`for` goes through the items of a collection or a range. It is the loop that you will use most.

```rust
fn main() {
    for n in 1..4 {
        print!("{n} ");
    }
    println!();
    for n in (0..=10).rev().step_by(5) {
        print!("{n} ");
    }
    println!();
    let days = ["Mon", "Tue"];
    for (index, day) in days.iter().enumerate() {
        println!("{index}: {day}");
    }
}
```

Output:
```text
1 2 3 
10 5 0 
0: Mon
1: Tue
```

`1..4` is a range without its end, and `0..=10` includes the end. `rev` goes backward, and `step_by` skips items. `enumerate` adds the position. If you do not need the variable, write `for _ in 0..3`.

Do not loop over positions, as in `for i in 0..days.len()`, just to read `days[i]`. The direct form is shorter, cannot be out of range, and needs no check for each access.

### Labels

`break` and `continue` act on the innermost loop. To leave an outer loop, give it a **label**, which is a name with a single quote in front.

```rust
fn main() {
    let grid = [[3, 8, 1], [6, 0, 4], [2, 5, 9]];
    let mut found = None;
    'rows: for (r, row) in grid.iter().enumerate() {
        for (c, value) in row.iter().enumerate() {
            if *value == 0 {
                found = Some((r, c));
                break 'rows;
            }
        }
    }
    println!("{found:?}");
}
```

Output:
```text
Some((1, 1))
```

`*value` is needed because `iter` hands out references to the items, and the star follows the reference to the number. The next chapter explains references.

### A first look at match

`match` compares a value with several patterns and runs the first that fits. It must cover all cases.

```rust
fn describe(code: u16) -> &'static str {
    match code {
        200 | 201 => "ok",
        300..=399 => "moved",
        404 => "not found",
        _ => "other",
    }
}

fn main() {
    println!("{} {} {}", describe(201), describe(301), describe(500));
}
```

Output:
```text
ok moved other
```

`|` means "or", `300..=399` is a range, and `_` fits everything else. Without the last line the program would not compile. `&'static str` is the type of a fixed text in the program. You will learn much more about `match` with enums.

### Exercise

Print the numbers from 1 to 15 on one line. Print `Fizz` for multiples of 3, `Buzz` for multiples of 5, and `FizzBuzz` for multiples of both. Use `match` on a tuple.

### Solution

```rust
fn main() {
    for n in 1..=15 {
        match (n % 3, n % 5) {
            (0, 0) => print!("FizzBuzz "),
            (0, _) => print!("Fizz "),
            (_, 0) => print!("Buzz "),
            _ => print!("{n} "),
        }
    }
    println!();
}
```

Output:
```text
1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz 
```

The patterns are tried from top to bottom, so the case for both comes first.

### Key points

- `if`, `match`, `loop` and blocks are expressions and can produce a value.
- A condition must be a `bool`. Numbers are never true or false.
- `for` over a collection is safer and often faster than counting positions.
- A label such as `'rows:` lets you leave an outer loop.
- `match` must cover every case.

### Questions

Question: Why does Rust have loop when while true does the same?
Answer: loop states clearly that the only way out is break, so the compiler can rely on it when it checks variables and types. It can also return a value with break, which while cannot, because a while loop may end without running at all.

Question: Why is iterating over a collection better than looping over its indexes?
Answer: The direct loop cannot use a wrong index, it is easier to read, and the compiler does not need a bounds check for every access. If you also need the position, use enumerate.

Question: How do you leave two nested loops at once?
Answer: Give the outer loop a label, such as 'rows, and write break 'rows inside the inner loop. Moving the loops into a function and using return is another clean way.
