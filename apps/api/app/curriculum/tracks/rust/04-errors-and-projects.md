---
title: Errors, modules and Cargo
level: intermediate
---

## Panic, Result and the question mark
Things go wrong in two different ways. A user types letters where a number belongs: that is expected, and the program should react. Or the code itself has a mistake, such as an index past the end: going on makes no sense. Rust has a separate tool for each.

- A **panic** stops the thread with a message. It is for bugs.
- `Result<T, E>` is a normal value that is either `Ok(value)` or `Err(error)`. It is for failures that you expect.

There are no exceptions. If a function can fail, you see it in its signature.

```rust
fn parse_age(text: &str) -> Result<u8, String> {
    match text.trim().parse::<u8>() {
        Ok(age) if age >= 1 => Ok(age),
        Ok(_) => Err("age must be at least 1".to_string()),
        Err(error) => Err(format!("not an age: {error}")),
    }
}

fn main() {
    for text in ["34", "0", "old"] {
        match parse_age(text) {
            Ok(age) => println!("age {age}"),
            Err(message) => println!("{message}"),
        }
    }
}
```

Output:
```text
age 34
age must be at least 1
not an age: invalid digit found in string
```

If you ignore a `Result`, the compiler warns: "unused `Result` that must be used". When you really do not care, write `let _ = ...`.

### Pass errors on with ?

Most functions cannot repair a failure. They pass it to their caller. The `?` operator does that:

```rust
use std::num::ParseIntError;

fn total(text: &str) -> Result<i32, ParseIntError> {
    let mut sum = 0;
    for part in text.split(',') {
        let number: i32 = part.trim().parse()?;
        sum += number;
    }
    Ok(sum)
}

fn main() {
    println!("{:?}", total("4, 6, 10"));
    match total("4, six") {
        Ok(sum) => println!("sum {sum}"),
        Err(error) => println!("error: {error}"),
    }
}
```

Output:
```text
Ok(20)
error: invalid digit found in string
```

On `Ok`, `?` gives you the inner value. On `Err`, the function returns at once with that error. Before it returns, it converts the error to the error type of the function, using the trait `From`. The next lesson uses this. The function must return a `Result` (or `Option`), otherwise `?` does not compile.

### Methods of Result

`Result` has the same family of methods as `Option`:

| Method | Effect |
|---|---|
| `map(f)` | changes the value, keeps an error |
| `map_err(f)` | changes the error, keeps a value |
| `and_then(f)` | the next step that can also fail |
| `unwrap_or(d)`, `unwrap_or_else(f)` | a replacement for an error |
| `ok()` | an `Option`, the error is thrown away |
| `is_ok()`, `is_err()` | a test |
| `unwrap()`, `expect("text")` | the value, or a panic |

```rust
fn main() {
    let port = "80x".parse::<u16>().unwrap_or(8080);
    println!("{port}");
    let half = "10".parse::<i32>().map(|n| n / 2);
    println!("{half:?}");
    let checked = "7".parse::<i32>()
        .map_err(|e| e.to_string())
        .and_then(|n| if n % 2 == 0 { Ok(n) } else { Err("odd".into()) });
    println!("{checked:?}");
}
```

Output:
```text
8080
Ok(5)
Err("odd")
```

### Panics

`panic!("text")`, `unwrap` on an error, an index out of range and a division by zero all panic. The thread then **unwinds**: it walks back through its functions and drops their values. If it was the main thread, the program ends with exit code 101. Set `RUST_BACKTRACE=1` to see which calls led there.

Some macros say what a panic means:

- `assert!(x > 0, "x was {x}")` and `assert_eq!(a, b)` check a condition that must hold.
- `unreachable!()` marks a place that cannot be reached.
- `todo!()` marks code that is not written yet, and still compiles.

### Which one to choose

| Situation | Use |
|---|---|
| bad input, missing file, network down | `Result` |
| a value may simply be absent | `Option` |
| a broken rule inside your own code | panic or `assert!` |
| tests and small examples | `unwrap` is fine |

In a library, return errors. The caller knows better whether the program can go on. `std::panic::catch_unwind` exists, but it is for special borders such as a thread pool, not for normal error handling. It does not even work when the project is built to abort on panic.

### An error from main

`main` may return a `Result`. On an error the program prints it in debug form and ends with exit code 1.

```rust
use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    let count: u32 = "12".parse()?;
    println!("{count}");
    Ok(())
}
```

Output:
```text
12
```

`Box<dyn Error>` means "any kind of error". That is practical in small programs.

### Exercise

Write `ratio(line: &str) -> Result<f64, String>` for input such as `"10/4"`. Errors are `"missing /"`, `"not a number"` and `"division by zero"`. Use `?`.

### Solution

```rust
fn ratio(line: &str) -> Result<f64, String> {
    let (a, b) = line.split_once('/').ok_or("missing /")?;
    let a: f64 = a.trim().parse().map_err(|_| "not a number")?;
    let b: f64 = b.trim().parse().map_err(|_| "not a number")?;
    if b == 0.0 {
        return Err("division by zero".to_string());
    }
    Ok(a / b)
}

fn main() {
    for line in ["10/4", "10", "x/2", "1/0"] {
        println!("{:?}", ratio(line));
    }
}
```

Output:
```text
Ok(2.5)
Err("missing /")
Err("not a number")
Err("division by zero")
```

`ok_or` turns the `Option` into a `Result`. The error is a `&str`, and `?` converts it to `String`.

### Key points

- `Result` is for failures that you expect, and a panic is for bugs.
- `?` returns early with the error and converts it with `From`.
- `map_err` changes the error, and `ok_or` turns an Option into a Result.
- Libraries should return errors and not panic.

### Questions

Question: What does the ? operator do, and what must be true of the function around it?
Answer: On Ok it gives the inner value. On Err it returns from the function with that error, converted to the function's error type through From. The function must return a compatible type, such as a Result, or an Option when ? is used on an Option.

Question: When should code panic, and when should it return a Result?
Answer: Panic for bugs and broken assumptions, where continuing would be wrong. Return a Result for everything that can happen in normal operation, such as bad input or missing files, so the caller can decide. Libraries should almost always return errors.

Question: Why does Rust have no exceptions?
Answer: A failure is part of the signature, so callers see it and the compiler reminds them to handle it. There are no hidden exits from a function, and the ? operator keeps the code nearly as short as with exceptions.

Question: What happens to local values when a thread panics?
Answer: By default the stack unwinds, and each value is dropped, so files are closed and locks are released. A project can choose to abort on panic. Then the process ends at once without running these steps.

## Design your own error types
`Result<T, String>` is easy, but a caller can do little with a text. Should the program retry? Show a message? Answer with "not found"? It would have to search the text for words. An error type of your own tells the caller exactly what happened.

### An enum for the cases

Each variant is one thing that can go wrong, with the data that belongs to it.

```rust
use std::fmt;
use std::num::ParseIntError;

#[derive(Debug)]
enum ConfigError {
    MissingKey(String),
    BadNumber { key: String, source: ParseIntError },
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            ConfigError::MissingKey(key) => write!(f, "missing key {key}"),
            ConfigError::BadNumber { key, .. } => {
                write!(f, "{key} is not a number")
            }
        }
    }
}

impl std::error::Error for ConfigError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            ConfigError::BadNumber { source, .. } => Some(source),
            _ => None,
        }
    }
}

fn read(text: &str, key: &str) -> Result<u32, ConfigError> {
    let value = text
        .lines()
        .filter_map(|line| line.split_once('='))
        .find(|(name, _)| *name == key)
        .map(|(_, value)| value)
        .ok_or_else(|| ConfigError::MissingKey(key.to_string()))?;
    value.parse().map_err(|source| ConfigError::BadNumber {
        key: key.to_string(),
        source,
    })
}

fn main() {
    let text = "port=8080\nworkers=many";
    println!("{:?}", read(text, "port").unwrap());
    for key in ["workers", "host"] {
        println!("{}", read(text, key).unwrap_err());
    }
}
```

Output:
```text
8080
workers is not a number
missing key host
```

Three things make a full error type:

1. `Debug`, for programmers. The derive writes it.
2. `Display`, a short text for people. Write it in lower case without a full stop, because it is often placed inside a longer sentence.
3. The trait `std::error::Error`. Its method `source` returns the error that caused this one, if there is one.

### Convert with From

If one function uses several operations with different errors, `map_err` at every line gets tiring. Implement `From`, and `?` converts by itself:

```rust
use std::num::{ParseFloatError, ParseIntError};

#[derive(Debug)]
enum OrderError {
    Count(ParseIntError),
    Price(ParseFloatError),
}

impl From<ParseIntError> for OrderError {
    fn from(error: ParseIntError) -> Self {
        OrderError::Count(error)
    }
}

impl From<ParseFloatError> for OrderError {
    fn from(error: ParseFloatError) -> Self {
        OrderError::Price(error)
    }
}

fn cost(count: &str, price: &str) -> Result<f64, OrderError> {
    let count: u32 = count.parse()?;
    let price: f64 = price.parse()?;
    Ok(count as f64 * price)
}

fn main() {
    println!("{:?}", cost("3", "1.5"));
    println!("{}", matches!(cost("x", "1.5"), Err(OrderError::Count(_))));
    println!("{}", matches!(cost("3", "?"), Err(OrderError::Price(_))));
}
```

Output:
```text
Ok(4.5)
true
true
```

`From` fits when the source error alone says enough. If the reader needs to know **which** key or **which** file, use `map_err` and add that information, as in the first example.

### Any error in a box

An application often only wants to report an error and stop. Then `Box<dyn Error>` is enough. It can hold every type that implements `Error`, and `?` converts to it. The price is that a caller can no longer match on variants. It can still test with `downcast_ref::<ConfigError>()`.

Two libraries are very common for this work. `thiserror` writes the `Display`, `Error` and `From` code for your enum from short attributes. `anyhow` gives applications one error type that holds any error and adds context:

```rust
use anyhow::{Context, Result};

fn load(path: &str) -> Result<String> {
    std::fs::read_to_string(path)
        .with_context(|| format!("cannot read {path}"))
}
```

The usual rule is: an enum with exact variants in a library, and a box with context in an application.

### Print the whole chain

An error message should say what failed and why. Walk through the sources when you report:

```rust
use std::error::Error;

fn report(error: &dyn Error) -> String {
    let mut text = error.to_string();
    let mut cause = error.source();
    while let Some(inner) = cause {
        text += &format!(": {inner}");
        cause = inner.source();
    }
    text
}

fn main() {
    let error = "x".parse::<i32>().unwrap_err();
    println!("{}", report(&error));
}
```

Output:
```text
invalid digit found in string
```

Handle an error once. Either pass it on, perhaps with more context, or log it and react. Code that logs at every level fills the log with the same problem five times.

### Exercise

A function `withdraw(balance: u32, amount: u32)` returns the new balance, or one of two errors: the amount is zero, or money is missing. The second error carries how much is missing. Write the enum with `Display` and test both errors.

### Solution

```rust
use std::fmt;

#[derive(Debug, PartialEq)]
enum WithdrawError {
    ZeroAmount,
    Missing(u32),
}

impl fmt::Display for WithdrawError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Self::ZeroAmount => write!(f, "amount is zero"),
            Self::Missing(sum) => write!(f, "{sum} missing"),
        }
    }
}

impl std::error::Error for WithdrawError {}

fn withdraw(balance: u32, amount: u32) -> Result<u32, WithdrawError> {
    if amount == 0 {
        return Err(WithdrawError::ZeroAmount);
    }
    balance
        .checked_sub(amount)
        .ok_or_else(|| WithdrawError::Missing(amount - balance))
}

fn main() {
    println!("{:?}", withdraw(50, 20));
    println!("{}", withdraw(50, 0).unwrap_err());
    println!("{}", withdraw(50, 70).unwrap_err());
}
```

Output:
```text
Ok(30)
amount is zero
20 missing
```

`ok_or_else` takes a closure. With `ok_or`, the subtraction `amount - balance` would run even in the good case and overflow.

### Key points

- An enum of errors lets the caller react to each case.
- Implement `Debug`, `Display` and `std::error::Error`, and return the cause from `source`.
- `From` makes `?` convert errors, and `map_err` adds context.
- Libraries offer exact error types, and applications often use a boxed error with context.

### Questions

Question: What does a good error type need in Rust?
Answer: It implements Debug and Display and the trait std::error::Error. It has a variant for each case that a caller may treat differently, carries useful data such as the key or path, and gives the underlying error through source.

Question: How does ? convert between error types?
Answer: On an Err, it calls From::from on the error, with the error type of the function as the target. So if you implement From<ParseIntError> for your enum, a parse error becomes your enum without any extra code at the call.

Question: When is Box<dyn Error> a good choice, and when not?
Answer: It is good in applications, scripts and tests, where errors are mostly reported. It is poor for a library, because callers cannot see from the type what can go wrong and must downcast to react to a certain case.

## Modules, crates and visibility
When a file has a thousand lines, nobody finds anything in it. **Modules** divide code into named parts and decide what other parts may use.

First three words that are easy to mix up:

- A **crate** is what the compiler builds in one go: a program (binary crate) or a library (library crate).
- A **package** is a folder with a `Cargo.toml`. It holds at most one library crate and any number of programs.
- A **module** is a part inside a crate.

### Modules in one file

```rust
mod store {
    pub struct Item {
        pub name: String,
        price: u32,
    }

    impl Item {
        pub fn new(name: &str, price: u32) -> Option<Item> {
            if price == 0 {
                return None;
            }
            Some(Item { name: name.to_string(), price })
        }

        pub fn label(&self) -> String {
            format!("{} {}", self.name, format::money(self.price))
        }
    }

    mod format {
        pub fn money(cents: u32) -> String {
            format!("{}.{:02}", cents / 100, cents % 100)
        }
    }
}

use store::Item;

fn main() {
    if let Some(item) = Item::new("Tea", 405) {
        println!("{}", item.label());
    }
    println!("{}", store::Item::new("Air", 0).is_none());
}
```

Output:
```text
Tea 4.05
true
```

Everything is **private** by default. Private means: usable in the same module and in the modules inside it. `pub` opens an item to the outside.

- `price` is private, so code outside `store` can neither read it nor build an `Item` with `Item { ... }`. The only way is `new`, which checks the price. That is how you protect a rule.
- `format` has no `pub`, so it is a detail of `store`.
- For an enum, `pub` opens all variants. For a struct, each field needs its own `pub`.

### Paths and use

You reach an item by its path. `crate::store::Item` starts at the root of the crate, `super::` goes one module up, and `self::` is the current one. `use` makes a short name for a path.

| Form | Meaning |
|---|---|
| `use std::fmt;` | then write `fmt::Display` |
| `use std::collections::{HashMap, HashSet};` | several names |
| `use std::io::{self, Write};` | the module and a name in it |
| `use crate::store::Item as Product;` | another name |
| `pub use store::Item;` | offer the name from here too |
| `use super::*;` | everything, usual in test modules |

By habit, people import types directly and functions through their module: `HashMap::new()`, but `fs::read(...)`. The reader then sees where a function comes from.

`pub use` is called a **re-export**. A library can have a deep structure inside and still offer its main types at the top.

### Modules in files

In a real project, each module has its own file. You declare it once, and the compiler looks for the file:

```text
src/
  main.rs            mod store;
  store.rs           pub mod format;   and the code of store
  store/
    format.rs        the code of store::format
```

`mod store;` with a semicolon means "the content is in `store.rs`". It is not an import. Write it once, in the parent. All other files use `use crate::store::Item;`. A common beginner error is to write `mod store;` in several files, which tries to create several modules. You will also meet an older layout, where the file is `store/mod.rs`. It works in the same way.

### Library and program in one package

If the package has a `src/lib.rs` and a `src/main.rs`, there are two crates. Put the logic in the library, and keep `main.rs` small. It uses the library by the name of the package:

```rust
use invoices::store::Item;

fn main() {
    // read arguments, call the library, print the result
}
```

This makes the logic easy to test, because tests can import a library but not a program. More programs can go into `src/bin/`, one file each.

### Finer visibility

`pub(crate)` opens an item to the whole crate but not to its users. That is right for helpers that several modules need. In a library, every `pub` item is a promise. If you change it later, you break the code of others. So start private, open to `pub(crate)` when needed, and use `pub` on purpose.

### The prelude

You never import `Vec`, `Option`, `String` or `Clone`. They are in the **prelude**, a short list of names that every module gets automatically.

### Exercise

Write a module `clock` with a struct `Time` whose fields `hour` and `minute` are private. `Time::new(h, m)` returns `None` for an invalid time. Add a method `text` that gives `09:05`. Why can code outside not create 25 o'clock?

### Solution

```rust
mod clock {
    pub struct Time {
        hour: u8,
        minute: u8,
    }

    impl Time {
        pub fn new(hour: u8, minute: u8) -> Option<Time> {
            (hour < 24 && minute < 60).then_some(Time { hour, minute })
        }

        pub fn text(&self) -> String {
            format!("{:02}:{:02}", self.hour, self.minute)
        }
    }
}

fn main() {
    println!("{:?}", clock::Time::new(9, 5).map(|t| t.text()));
    println!("{}", clock::Time::new(25, 0).is_none());
}
```

Output:
```text
Some("09:05")
true
```

The fields are private to the module, so `Time { hour: 25, minute: 0 }` does not compile outside. `new` is the only door. `then_some` gives `Some` when the condition is true.

### Key points

- Items are private by default and visible in their module and the modules below it.
- `mod name;` declares a module once, and `use` only makes a short name.
- Private fields with a checking `new` protect the rules of a type.
- Put logic in `lib.rs` and keep `main.rs` thin.
- `pub(crate)` shares inside the crate without a promise to users.

### Questions

Question: What is the difference between mod and use?
Answer: mod declares that a module exists and where its code is, either in braces or in a file. It is written once, in the parent. use creates a short local name for something that already exists.

Question: What is the difference between a crate, a package and a module?
Answer: A crate is one unit of compilation, a library or a program. A package is a folder with a Cargo.toml that contains one or more crates. A module is a named part inside a crate that groups code and controls visibility.

Question: How do you make sure that a struct is always valid?
Answer: Keep its fields private in a module and offer an associated function that checks the input and returns a Result or Option. Code outside the module cannot build or change the struct in any other way.

Question: What does pub(crate) mean, and why use it?
Answer: The item is visible everywhere in the same crate but not for users of the crate. It lets modules share helpers without making them part of the public interface, so you stay free to change them.

## Cargo in depth
Cargo is more than a build command. It downloads libraries, keeps versions the same for the whole team, runs tests and prepares releases. In Rust, libraries are crates, and the public registry for them is crates.io.

### Cargo.toml

```toml
[package]
name = "invoices"
version = "0.3.0"
edition = "2024"
rust-version = "1.85"

[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"

[dev-dependencies]
tempfile = "3"

[profile.release]
lto = true
```

`cargo add serde --features derive` writes such a line for you. `[dev-dependencies]` are used only for tests and examples. `[build-dependencies]` are for a `build.rs` file, a small program that runs before the build, for example to generate code.

### Versions

Crates follow **semantic versioning**: `major.minor.patch`. A new major number may break your code. The minor number adds features, and the patch number repairs. The text `"1.4.2"` in `Cargo.toml` does not mean exactly this version. It means "1.4.2 or any later version that is compatible".

| Written | Allowed |
|---|---|
| `"1.4.2"` | from 1.4.2 up to, not including, 2.0.0 |
| `"0.4.2"` | from 0.4.2 up to, not including, 0.5.0 |
| `"~1.4.2"` | from 1.4.2 up to, not including, 1.5.0 |
| `"=1.4.2"` | only this one |

Before 1.0, the second number plays the role of the major number.

The versions that were really chosen are stored in `Cargo.lock`. Commit this file for programs, so that every machine builds the same thing. `cargo update` moves to newer compatible versions and rewrites it. In CI, use `cargo build --locked`, which fails if the lock file would have to change.

Two different major versions of a crate can live in one program. The compiler treats their types as different. A strange error such as "expected `Url`, found `Url`" usually means exactly that. `cargo tree --duplicates` shows it.

### Features

A **feature** is a named switch that turns on optional code.

```toml
[features]
default = ["text"]
text = []
json = ["dep:serde_json"]

[dependencies]
serde_json = { version = "1", optional = true }
```

In the code, `#[cfg(feature = "json")]` before an item includes it only when the feature is on. Users write `cargo build --features json` or `--no-default-features`. If two crates in one build ask for different features of the same crate, Cargo builds it with **all** of them. So a feature must only add things and never remove or change behavior.

`cfg` has other uses: `#[cfg(test)]` for tests, `#[cfg(windows)]` for one system, and `#[cfg(debug_assertions)]` for debug builds.

### Profiles

| Setting | Debug build | Release build |
|---|---|---|
| `opt-level` | 0 | 3 |
| debug information | yes | no |
| overflow checks | on | off |
| `debug_assert!` | on | off |

You can change each one under `[profile.release]`. `lto = true` optimizes across crates and builds longer. `codegen-units = 1` gives the optimizer a larger view. `panic = "abort"` makes the program smaller and ends the process at the first panic. `strip = true` removes symbols from the file.

### Workspaces

A larger project has several packages that belong together, for example a library, a server and a command line tool. A **workspace** builds them with one `Cargo.lock` and one `target` folder.

```toml
[workspace]
members = ["core", "server", "cli"]
resolver = "3"

[workspace.dependencies]
serde = { version = "1", features = ["derive"] }
```

A member then writes `serde = { workspace = true }` and `core = { path = "../core" }`. Splitting also helps build time, because Cargo compiles crates in parallel and rebuilds only what changed.

### Commands worth knowing

```bash
cargo test -p core            # tests of one package
cargo clippy -- -D warnings   # fail on every warning, for CI
cargo fmt --check             # fail if the format is wrong
cargo tree                    # who depends on what
cargo install --path .        # install your program
cargo doc --no-deps --open    # documentation of your code
cargo publish --dry-run       # check before a release
```

`cargo install cargo-audit` adds a command that reports dependencies with known security problems. Run it regularly. Every dependency is code that you ship and must trust, and its `build.rs` runs on your machine. Before you add one, look at how old it is, who maintains it and how many other crates it brings along.

> A published version cannot be deleted. `cargo yank` only stops new projects from choosing it. So never publish a crate that contains a secret.

### Exercise

Your colleague's build uses a newer version of a library than yours, although both of you have `"1.2"` in `Cargo.toml`. How can this happen, and what do you change?

### Solution

`"1.2"` allows every version from 1.2.0 up to 2.0.0. Each machine picked the newest one that was available at its first build. Commit `Cargo.lock`, so that both use the same versions, and build with `--locked` in CI. Update on purpose with `cargo update`, and review the change like other code.

### Key points

- `Cargo.toml` states the allowed versions, and `Cargo.lock` records the chosen ones.
- `"1.4.2"` means any compatible version from 1.4.2 on.
- Features must only add, because Cargo combines the features that all users ask for.
- Release builds optimize and switch off overflow checks and `debug_assert!`.
- A workspace shares one lock file and one target folder between packages.

### Questions

Question: What is the difference between Cargo.toml and Cargo.lock?
Answer: Cargo.toml is written by people and says which version ranges are acceptable. Cargo.lock is written by Cargo and records the exact versions of all direct and indirect dependencies. Committing it makes builds repeatable.

Question: Why must a Cargo feature be additive?
Answer: Cargo normally builds each crate version once per target, with the union of all requested features. If a feature removed or changed something, one crate that switches it on would break another crate that did not ask for it.

Question: What is a workspace, and when do you use it?
Answer: A group of packages that share a lock file and a target folder. Use it when a project has several crates that are developed together, such as a core library with a server and a tool. It keeps versions equal and avoids building the same dependency twice.

Question: The compiler says "expected Config, found Config" although the names are equal. What is a likely cause?
Answer: Two versions of the same crate are in the build, and each has its own Config type. Check with cargo tree --duplicates and bring both users to the same version.

## Find problems in a running program
The compiler catches a lot, but not a wrong formula. This lesson shows how to find out what a program is really doing.

### dbg!

`dbg!` prints the file, the line, the expression and its value to the error output. Then it hands the value back, so you can put it into the middle of an expression.

```rust
fn average(values: &[i32]) -> i32 {
    let sum: i32 = values.iter().sum();
    dbg!(sum) / dbg!(values.len() as i32)
}

fn main() {
    println!("{}", average(&[4, 5, 6]));
}
```

Output:
```text
5
```

On the error output you see, for example:

```text
[src/main.rs:3:5] sum = 15
[src/main.rs:3:16] values.len() as i32 = 3
```

`dbg!` moves its argument, so write `dbg!(&list)` for a value that you still need. Remove these calls before you commit. Clippy has a rule that finds them.

### Read a panic

```text
thread 'main' panicked at src/stock.rs:41:18:
called `Option::unwrap()` on a `None` value
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
```

The first line gives the place. If the place is inside a helper that is called from everywhere, you need the way there. With `RUST_BACKTRACE=1`, the program prints the list of calls. Look for the first lines from your own `src/` folder.

Good messages save this work. `expect("stock file was loaded at start")` tells more than `unwrap()`. For your own helpers that panic, put `#[track_caller]` before the function. The message then shows the line of the caller.

### Common messages and their meaning

| Panic message | Likely cause |
|---|---|
| `index out of bounds: the len is 3 but the index is 3` | off by one |
| `attempt to subtract with overflow` | an unsigned number below 0 |
| `byte index 1 is not a char boundary` | text cut inside a character |
| `already borrowed` | two borrows of a `RefCell` |
| `called Result::unwrap() on an Err value` | the error follows in the text |
| `thread main has overflowed its stack` | endless or very deep recursion |

The second one is very common. `list.len() - 1` on an empty list is not -1. Lengths are `usize`, which cannot be negative. In a release build it even wraps to a huge number.

```rust
fn last_index(list: &[u8]) -> Option<usize> {
    list.len().checked_sub(1)
}

fn main() {
    println!("{:?} {:?}", last_index(&[7, 8]), last_index(&[]));
}
```

Output:
```text
Some(1) None
```

### Logs in place of prints

In a service you cannot remove and add `println!` all day. Use the `log` or `tracing` crate. You write `info!`, `warn!`, `error!` and `debug!` with data, and choose at start which level and which module is shown, often with a variable such as `RUST_LOG=invoices=debug,info`. `tracing` also knows **spans**: a request gets a span, and every line that is written during it carries the request's id.

### A debugger

`rust-gdb` and `rust-lldb` come with Rust and understand its types. Most editors can start a debugger with a click, through the extension for Rust. Set a breakpoint, run, and look at the variables. Use a debug build. In a release build, variables and functions may have been optimized away.

### Tools that find problems for you

- `cargo clippy` knows several hundred typical mistakes. Take its advice seriously.
- `cargo test` with a small test that repeats the bug is the fastest loop. Write the test first and repair then.
- **Miri**, started with `cargo +nightly miri test`, runs your tests in an interpreter and finds wrong memory use in `unsafe` code.
- `cargo expand`, an extra tool, shows what a macro turned into.

### A method that works

1. Make the error repeatable with one command, best with a test.
2. Read the message completely and find the first line in your code.
3. Write down what you believe, for example "the list is sorted here".
4. Check the belief with `dbg!`, an `assert!` or the debugger.
5. Halve the area: is the data still right in the middle?
6. After the repair, keep the test.

`debug_assert!` helps with step 3 for the long term. It checks in debug builds and tests and costs nothing in release builds.

### Exercise

This function panics for one kind of input. Find it, and return `None` for it.

```rust
fn spread(values: &[u32]) -> u32 {
    let mut sorted = values.to_vec();
    sorted.sort();
    sorted[sorted.len() - 1] - sorted[0]
}
```

### Solution

For an empty slice, `sorted.len() - 1` subtracts below zero and panics.

```rust
fn spread(values: &[u32]) -> Option<u32> {
    let low = values.iter().min()?;
    let high = values.iter().max()?;
    Some(high - low)
}

fn main() {
    println!("{:?} {:?}", spread(&[4, 9, 6]), spread(&[]));
}
```

Output:
```text
Some(5) None
```

`min` and `max` return `None` for an empty list, so the `Option` comes for free, and the sorting is not needed at all.

### Key points

- `dbg!` prints an expression with its place and returns the value.
- `RUST_BACKTRACE=1` shows the calls that led to a panic.
- `usize` cannot be negative, so check a length before you subtract from it.
- Use `tracing` or `log` in services, and Clippy, tests and Miri to find mistakes early.

### Questions

Question: Your service panics with "attempt to subtract with overflow" in tests, but in production it shows huge numbers. Explain.
Answer: Unsigned integers cannot go below zero. Debug and test builds check for overflow and panic. Release builds do not check by default, so the value wraps around to a very large number. Use checked_sub or saturating_sub, or compare first.

Question: How do you find the place that caused a panic in a helper function?
Answer: Run with RUST_BACKTRACE=1 and look for the first line in your own code. For helpers that you own, add #[track_caller], so the message shows the line of the caller, and use expect with a reason.

Question: What is the difference between assert! and debug_assert!?
Answer: assert! checks in every build. debug_assert! checks only when debug assertions are on, which is the default for debug builds and tests. Use the second for expensive checks, and never let correct behavior in production depend on it.
