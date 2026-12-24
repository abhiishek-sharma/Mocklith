---
title: Closures, iterators, files and tests
level: intermediate
---

## Closures and the Fn traits
Sorting by price, retrying an action, reacting to a click: often you want to hand a piece of code to a function. A **closure** is a small function without a name that you write in place, and it can use the variables around it.

```rust
fn main() {
    let limit = 20;
    let is_cheap = |price: u32| price < limit;
    println!("{} {}", is_cheap(5), is_cheap(50));

    let mut words = vec!["pear", "fig", "apple"];
    words.sort_by_key(|word| word.len());
    println!("{words:?}");
}
```

Output:
```text
true false
["fig", "pear", "apple"]
```

The parameters stand between bars. Types are usually left out, because the compiler finds them. If the body has several statements, put it in braces. A normal function `fn` could not use `limit`. The closure **captures** it.

### How variables are captured

The compiler looks at the body and captures each variable in the lightest way that works:

1. by shared reference, if the body only reads it
2. by mutable reference, if the body changes it
3. by value, if the body moves it away

```rust
fn main() {
    let mut log = Vec::new();
    let mut note = |text: &str| log.push(text.to_string());
    note("open");
    note("close");
    println!("{log:?}");

    let name = String::from("Mia");
    let greet = move || format!("hi {name}");
    println!("{} {}", greet(), greet());
}
```

Output:
```text
["open", "close"]
hi Mia hi Mia
```

`note` holds a mutable borrow of `log`, so you cannot read `log` until `note` is used for the last time. The variable `note` must be `mut`, because calling it changes something.

`move` forces the closure to take ownership of everything that it uses. You need it when the closure lives longer than the current function, for example when you return it or give it to a new thread.

### Three traits

Every closure has its own type without a name. What you can say about it are three traits:

| Trait | How it may be called | Which closures |
|---|---|---|
| `FnOnce` | once, it may use up what it captured | all |
| `FnMut` | many times, it may change what it captured | all that do not give captures away |
| `Fn` | many times, only reads, also from several places | all that only read |

Every `Fn` is also `FnMut`, and every `FnMut` is also `FnOnce`. When you write a function that takes a closure, ask for the least you need. `FnOnce` if you call it once, `FnMut` if you call it in a loop, `Fn` if you need to call it through a shared reference.

```rust
fn retry<T>(times: u32, mut action: impl FnMut(u32) -> Option<T>) -> Option<T> {
    for attempt in 1..=times {
        if let Some(value) = action(attempt) {
            return Some(value);
        }
    }
    None
}

fn main() {
    let mut calls = 0;
    let result = retry(5, |attempt| {
        calls += 1;
        (attempt == 3).then_some("done")
    });
    println!("{result:?} after {calls}");
}
```

Output:
```text
Some("done") after 3
```

`move` does not decide which trait a closure gets. That depends only on what the body does with the captured values. `greet` above is `move` and still `Fn`, since it only reads `name`.

### Return and store closures

A function returns a closure as `impl Fn(...)`. To store closures of different types in one list or one struct field, put them in a box as trait objects, `Box<dyn Fn(...)>`.

```rust
fn adder(step: i32) -> impl Fn(i32) -> i32 {
    move |n| n + step
}

fn main() {
    let steps: Vec<Box<dyn Fn(i32) -> i32>> =
        vec![Box::new(adder(5)), Box::new(|n| n * n)];
    let result = steps.iter().fold(2, |n, step| step(n));
    println!("{result}");
}
```

Output:
```text
49
```

Without `move`, the closure in `adder` would borrow `step`, which ends with the function. The compiler says so. `fold` carries a value through the list: 2, then 7, then 49.

### Function pointers

A function name can be used in place of a closure: `words.iter().map(String::len)`. The type `fn(i32) -> i32`, in lower case, is a **function pointer**. A closure that captures nothing can be turned into one.

### Speed

A closure passed through a generic parameter is compiled like a normal call and usually inlined. So `sort_by_key(|w| w.len())` is as fast as a loop written by hand. `Box<dyn Fn>` adds an indirect call, which matters only in very hot code.

### Exercise

Write `compose(f, g)` that returns a closure which first calls `f` and then `g`. Both take and return `i32`. Compose "add 3" and "double", and call the result with 4.

### Solution

```rust
fn compose(
    f: impl Fn(i32) -> i32,
    g: impl Fn(i32) -> i32,
) -> impl Fn(i32) -> i32 {
    move |n| g(f(n))
}

fn main() {
    let both = compose(|n| n + 3, |n| n * 2);
    println!("{}", both(4));
}
```

Output:
```text
14
```

`move` is needed, because `f` and `g` are local to `compose` and must live inside the returned closure.

### Key points

- A closure captures variables by shared reference, by mutable reference or by value, whichever is enough.
- `move` makes it own its captures, which is needed for threads and returned closures.
- `Fn` only reads, `FnMut` may change, and `FnOnce` may use up its captures.
- Accept closures with `impl Fn...`, and store mixed ones as `Box<dyn Fn...>`.

### Questions

Question: What is the difference between Fn, FnMut and FnOnce?
Answer: They describe what a closure does with its captured values. Fn only reads them and can be called many times through a shared reference. FnMut may change them and needs exclusive access. FnOnce may move them out, so it is guaranteed to be callable only once.

Question: What does the move keyword do on a closure?
Answer: It makes the closure take ownership of the variables that it uses, instead of borrowing them. This is needed when the closure outlives the current scope, such as in thread::spawn or as a return value. For Copy types, the closure gets a copy.

Question: Why can a function not simply have "the closure type" as its return type?
Answer: Each closure has a unique type that has no name you could write. So you return impl Fn(...), which hides one concrete type, or Box<dyn Fn(...)>, when different closures may be returned.

## Iterators from start to finish
Working through a list often mixes three things: how to walk, what to keep and what to calculate. An **iterator** separates them. It is a value that gives the next item each time you ask.

```rust
fn main() {
    let prices = vec![4, 25, 40];
    let mut walker = prices.iter();
    println!("{:?} {:?}", walker.next(), walker.next());
    println!("{:?} {:?}", walker.next(), walker.next());

    let costly: Vec<i32> =
        prices.iter().filter(|p| **p > 20).map(|p| p * 2).collect();
    println!("{costly:?}");
}
```

Output:
```text
Some(4) Some(25)
Some(40) None
[50, 80]
```

`next` returns `Some(item)` and at the end `None`. The whole trait needs only this one method. `filter`, `map` and about 70 others are built on it. A `for` loop calls `next` for you until `None`.

### Three ways to start

| Call | Items | The collection afterwards |
|---|---|---|
| `v.iter()` | `&T` | untouched |
| `v.iter_mut()` | `&mut T` | possibly changed |
| `v.into_iter()` | `T` | consumed |

`iter` gives references, so the closure of `filter` gets a reference to a reference, which explains `**p`. With small numbers, `.copied()` right after `iter()` gives plain values and removes the stars. For types that need it, `.cloned()` does the same with `clone`.

### Lazy adapters and consumers

Methods such as `map` and `filter` are **adapters**. They only build a new iterator and do nothing else. A **consumer** such as `collect`, `sum` or `for` starts the work.

```rust
fn main() {
    let numbers = [1, 2, 3, 4, 5, 6];
    let lazy = numbers.iter().map(|n| {
        println!("map {n}");
        n * 10
    });
    println!("nothing yet");
    let first_large = lazy.into_iter().find(|n| *n > 15);
    println!("{first_large:?}");
}
```

Output:
```text
nothing yet
map 1
map 2
Some(20)
```

Only two items were touched. Each item goes through the whole chain before the next one starts, and no list is built in between. If you forget the consumer, the compiler warns: "unused `Map` that must be used".

### The most useful methods

| Adapter | Gives |
|---|---|
| `map(f)`, `filter(f)` | changed items, chosen items |
| `filter_map(f)` | the values from results that are `Some` |
| `enumerate()` | `(position, item)` |
| `zip(other)` | pairs from two iterators |
| `take(n)`, `skip(n)`, `step_by(n)` | a part |
| `take_while(f)`, `skip_while(f)` | until or from a condition |
| `chain(other)` | one after the other |
| `flat_map(f)`, `flatten()` | nested items in one row |
| `rev()` | backward |
| `peekable()` | lets you look at the next item |

| Consumer | Gives |
|---|---|
| `collect()` | a collection |
| `sum()`, `product()`, `count()` | a number |
| `min()`, `max()`, `max_by_key(f)` | an Option |
| `any(f)`, `all(f)` | a bool, stops early |
| `find(f)`, `position(f)` | the first that fits |
| `fold(start, f)` | whatever you build up |
| `partition(f)` | two collections |

```rust
fn main() {
    let names = ["Ada", "Lin", "Bo"];
    let ages = [41, 30, 17];
    let adults: Vec<String> = names
        .iter()
        .zip(ages)
        .filter(|(_, age)| *age >= 18)
        .map(|(name, age)| format!("{name}:{age}"))
        .collect();
    println!("{adults:?}");
    println!("{}", ages.iter().any(|a| *a < 18));
    let (small, large): (Vec<i32>, Vec<i32>) =
        ages.iter().partition(|a| **a < 35);
    println!("{small:?} {large:?}");
    let pages: Vec<u32> = vec![1..3, 7..9].into_iter().flatten().collect();
    println!("{pages:?}");
}
```

Output:
```text
["Ada:41", "Lin:30"]
true
[30, 17] [41]
[1, 2, 7, 8]
```

### collect can build many things

The target type decides what `collect` makes: a `Vec`, a `String`, a `HashMap` from pairs, a set. State the type at the variable or with `collect::<Vec<_>>()`. The underscore lets the compiler fill in the item type.

Very useful is collecting `Result` values. You get either all values or the first error:

```rust
fn main() {
    let good: Result<Vec<i32>, _> =
        "1 2 3".split(' ').map(str::parse::<i32>).collect();
    let bad: Result<Vec<i32>, _> =
        "1 x 3".split(' ').map(str::parse::<i32>).collect();
    println!("{good:?} {}", bad.is_err());
    let known: Vec<i32> =
        "1 x 3".split(' ').filter_map(|s| s.parse().ok()).collect();
    println!("{known:?}");
}
```

Output:
```text
Ok([1, 2, 3]) true
[1, 3]
```

The last form throws errors away. Do that only if you really want to ignore bad items.

### Write your own iterator

Give a type a `next` method in `impl Iterator`, and it gets all adapters:

```rust
struct Countdown(u32);

impl Iterator for Countdown {
    type Item = u32;

    fn next(&mut self) -> Option<u32> {
        if self.0 == 0 {
            return None;
        }
        self.0 -= 1;
        Some(self.0 + 1)
    }
}

fn main() {
    println!("{:?}", Countdown(5).step_by(2).collect::<Vec<_>>());
    let powers = std::iter::successors(Some(1), |n| Some(n * 3));
    println!("{:?}", powers.take(4).collect::<Vec<_>>());
}
```

Output:
```text
[5, 3, 1]
[1, 3, 9, 27]
```

`successors` and `std::iter::from_fn` build an iterator from a closure, without a struct.

### Loop or chain?

In a release build, a chain is usually as fast as a loop, and sometimes faster, because no index has to be checked. Choose by reading. A chain is good for "filter, change, collect". A `for` loop is better for side effects, for early returns with errors and for complicated steps.

### Exercise

From lines such as `"tea,4"` and `"rice,2"`, calculate the total of the numbers. If a line is broken, return `None`. Use an iterator chain.

### Solution

```rust
fn total(lines: &[&str]) -> Option<u32> {
    lines
        .iter()
        .map(|line| line.split_once(',')?.1.parse::<u32>().ok())
        .sum()
}

fn main() {
    println!("{:?}", total(&["tea,4", "rice,2"]));
    println!("{:?}", total(&["tea,4", "rice"]));
}
```

Output:
```text
Some(6)
None
```

`sum` works on items of type `Option<u32>` too. Like `collect`, it stops at the first `None`.

### Key points

- An iterator has one required method, `next`, which returns `Some(item)` or `None`.
- Adapters are lazy, and only a consumer starts the work.
- `iter`, `iter_mut` and `into_iter` lend, lend for changing, and give away.
- `collect` builds what the type asks for, also `Result<Vec<T>, E>`.
- Chains compile to code about as fast as a loop.

### Questions

Question: You wrote items.iter().map(...) with a print inside, but nothing is printed. Why?
Answer: Iterator adapters are lazy, so map only describes the work. Nothing runs until a consumer such as a for loop, collect or sum asks for items. For a pure side effect, a for loop is clearer.

Question: What is the difference between iter, iter_mut and into_iter on a Vec?
Answer: iter gives shared references, so the vector stays usable. iter_mut gives mutable references, so you can change the items in place. into_iter takes the vector and gives out the items themselves.

Question: How do you turn a list of texts into numbers and stop at the first error?
Answer: Map each text with parse and collect into Result<Vec<i32>, _>. collect stops at the first Err and returns it, and otherwise returns all values in Ok. Then use ? or match on the result.

Question: Are iterator chains slower than loops in Rust?
Answer: Normally not. The adapters are generic structs that the compiler inlines, so the machine code is close to a loop written by hand, and bounds checks often disappear. This holds for release builds. In debug builds the chain can be clearly slower.

## Files, input and command line arguments
Most useful programs read something and write something. The parts for it are in `std::fs`, `std::io`, `std::path` and `std::env`. Every one of these operations can fail, so they return `io::Result<T>`, which is short for `Result<T, io::Error>`.

### Whole files

For small files, use the simple functions:

```rust
use std::fs;
use std::io;

fn main() -> io::Result<()> {
    let path = std::env::temp_dir().join("tasks_demo_1.txt");
    fs::write(&path, "wash\niron\n")?;
    let text = fs::read_to_string(&path)?;
    for (number, line) in text.lines().enumerate() {
        println!("{} {line}", number + 1);
    }
    fs::remove_file(&path)?;
    println!("{}", path.exists());
    Ok(())
}
```

Output:
```text
1 wash
2 iron
false
```

`fs::write` creates the file or replaces its content. `fs::read` returns bytes, for files that are not text. `read_to_string` returns an error if the content is not valid UTF-8.

There is no close function. A file is closed when its variable is dropped.

### Large files

Reading a file of 20 gigabytes into memory is a bad idea. Read it line by line through a **buffer**:

```rust
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, BufWriter, Write};

fn main() -> io::Result<()> {
    let path = std::env::temp_dir().join("numbers_demo_2.txt");
    let mut out = BufWriter::new(File::create(&path)?);
    for n in 1..=1000 {
        writeln!(out, "{n}")?;
    }
    out.flush()?;

    let mut sum = 0;
    for line in BufReader::new(File::open(&path)?).lines() {
        sum += line?.parse::<u32>().unwrap_or(0);
    }
    println!("{sum}");
    fs::remove_file(&path)
}
```

Output:
```text
500500
```

A plain `File` asks the operating system at every small read or write, which is slow. `BufReader` and `BufWriter` collect data in memory and make few large calls. Call `flush` at the end. When a `BufWriter` is dropped, it also writes the rest, but an error at that point is lost.

Two traits stand behind this: `Read` and `Write`. Files, network connections, and a `Vec<u8>` in memory all implement them where it makes sense. A function that takes `impl Write` can write to a file in production and to a vector in a test:

```rust
use std::io::{self, Write};

fn report(mut out: impl Write, names: &[&str]) -> io::Result<()> {
    for name in names {
        writeln!(out, "- {name}")?;
    }
    Ok(())
}

fn main() -> io::Result<()> {
    let mut buffer = Vec::new();
    report(&mut buffer, &["Ada", "Bo"])?;
    println!("{:?}", String::from_utf8_lossy(&buffer));
    report(io::stdout(), &["Lin"])
}
```

Output:
```text
"- Ada\n- Bo\n"
- Lin
```

### Open with options

`File::open` reads, and `File::create` empties the file first. For everything else there is `OpenOptions`:

```rust
use std::fs::OpenOptions;
use std::io::Write;

fn add_line(path: &str, line: &str) -> std::io::Result<()> {
    let mut file = OpenOptions::new().append(true).create(true).open(path)?;
    writeln!(file, "{line}")
}
```

`create_new(true)` fails if the file exists. That is the safe way to create a file only once.

### Paths

Do not build paths by joining texts with `/`. `Path` and `PathBuf` relate like `str` and `String`, and they know the rules of the system.

```rust
use std::path::Path;

fn main() {
    let path = Path::new("data").join("2026").join("report.csv");
    println!("{:?}", path.file_name());
    println!("{:?} {:?}", path.extension(), path.file_stem());
    println!("{}", path.with_extension("bak").ends_with("report.bak"));
}
```

Output:
```text
Some("report.csv")
Some("csv") Some("report")
true
```

File names are not always valid UTF-8, so these methods return an `OsStr`. Use `path.display()` to print one, and `to_str()`, which gives an `Option`, to get text. `fs::read_dir(path)?` goes through a folder, and `fs::create_dir_all` makes a folder with its parents.

### React to the kind of error

```rust
use std::fs;
use std::io::ErrorKind;

fn load_or_default(path: &str) -> Result<String, String> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(text),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok("empty".into()),
        Err(e) => Err(format!("{path}: {e}")),
    }
}

fn main() {
    println!("{:?}", load_or_default("no/such/file.txt"));
}
```

Output:
```text
Ok("empty")
```

An `io::Error` does not contain the path. Add it yourself, or the message "No such file or directory" helps nobody.

### Input from the user

`std::env::args()` gives the command line arguments. The first is the name of the program. `std::env::var("PORT")` reads an environment variable. For input that somebody types or pipes in, use standard input:

```rust
use std::io;

fn main() -> io::Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    eprintln!("{} arguments", args.len());
    let mut count = 0;
    for line in io::stdin().lines() {
        count += line?.split_whitespace().count();
    }
    println!("{count} words");
    Ok(())
}
```

Write results to standard output and messages to the error output. Then your program works in a pipe. For options such as `--limit 5`, most projects use the `clap` crate, which reads them into a struct and writes the help text.

### Exercise

Write `count_matches(input: impl BufRead, word: &str) -> io::Result<usize>` that counts the lines with the word. Test it without a file.

### Solution

```rust
use std::io::{self, BufRead};

fn count_matches(input: impl BufRead, word: &str) -> io::Result<usize> {
    let mut count = 0;
    for line in input.lines() {
        if line?.contains(word) {
            count += 1;
        }
    }
    Ok(count)
}

fn main() -> io::Result<()> {
    let text = "error: disk\nok\nerror: net\n";
    println!("{}", count_matches(text.as_bytes(), "error")?);
    Ok(())
}
```

Output:
```text
2
```

A byte slice implements `BufRead`, so a text can play the file. In production, pass `BufReader::new(File::open(path)?)` or `io::stdin().lock()`.

### Key points

- File functions return `io::Result`, and files close when they are dropped.
- Use `BufReader` and `BufWriter` for many small reads or writes, and flush the writer.
- Take `impl BufRead` or `impl Write` as parameters, so tests need no files.
- Build paths with `Path::join`, and add the path to your error messages.

### Questions

Question: Why wrap a File in a BufReader or BufWriter?
Answer: Each read or write on a plain File is a call to the operating system. A buffer collects many small operations into a few large ones, which can be many times faster. BufReader also gives methods such as lines.

Question: How do you close a file in Rust?
Answer: You do not call anything. The file is closed when its value is dropped, usually at the end of the scope. If you need it earlier, call drop. With a BufWriter, call flush first, because errors during drop are ignored.

Question: How do you test a function that writes a report to a file?
Answer: Let it take a parameter of type impl Write. In production you pass a file, and in the test a Vec<u8>, and then compare the bytes. The function does not need to know the difference.

## Unit, integration and documentation tests
The compiler proves that types and borrows are right. It does not prove that your formula is right. Tests do that, and Rust has them built in. There are three kinds, and `cargo test` runs them all.

### Unit tests

Unit tests are in the same file as the code, in a module that is compiled only for tests.

```rust
pub fn shipping(total: u32) -> Result<u32, String> {
    match total {
        0 => Err("empty order".to_string()),
        1..=49 => Ok(7),
        _ => Ok(0),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn small_orders_pay_shipping() {
        assert_eq!(shipping(49), Ok(7));
    }

    #[test]
    fn large_orders_are_free() {
        assert_eq!(shipping(50), Ok(0));
    }

    #[test]
    fn empty_order_is_an_error() {
        let error = shipping(0).unwrap_err();
        assert!(error.contains("empty"), "unexpected: {error}");
    }
}
```

`#[cfg(test)]` leaves the module out of normal builds. `use super::*` brings in everything from the outer module, **private functions included**. Each function with `#[test]` is one test. A test fails when it panics.

- `assert!(condition)` checks a bool.
- `assert_eq!(left, right)` and `assert_ne!` print both values when they fail, so the types need `Debug` and `PartialEq`.
- More arguments are a message, as with `println!`.

For code that must panic, write `#[should_panic(expected = "part of the message")]`. A test may also return `Result<(), E>`, so you can use `?` inside.

### Run them

```bash
cargo test                       # everything
cargo test shipping              # names that contain "shipping"
cargo test -- --nocapture        # show printed text of passing tests
cargo test -- --test-threads=1   # one after the other
cargo test -- --ignored          # those marked #[ignore]
```

Tests run in parallel, in several threads. So they must not share a file, a port or an environment variable. Give each test its own temporary folder.

### Integration tests

Files in the folder `tests/`, next to `src/`, are compiled as separate crates. They see only the public parts of your library, exactly like a user.

```rust
// tests/orders.rs
use invoices::shipping;

#[test]
fn free_shipping_starts_at_fifty() {
    assert_eq!(shipping(50), Ok(0));
}
```

Helpers for several such files go into `tests/common/mod.rs`. If a program has only a `main.rs`, integration tests cannot import it. That is one more reason to put the logic into `lib.rs`.

### Documentation tests

Code in a documentation comment is compiled and run too. So examples cannot get old without anybody noticing.

```rust
/// Returns the shipping cost in cents.
///
/// # Errors
///
/// Fails when the order is empty.
///
/// # Examples
///
///     assert_eq!(invoices::shipping(80), Ok(0));
pub fn shipping(total: u32) -> Result<u32, String> {
    if total == 0 { Err("empty order".into()) } else { Ok(0) }
}
```

Code that is indented by four spaces inside the comment is an example. Most projects put it between two lines of three backticks instead, as in any Markdown text. By custom, sections named `Errors`, `Panics` and `Safety` tell the reader what can go wrong.

### Many cases in a table

```rust
fn slug(title: &str) -> String {
    title
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

fn main() {
    let cases = [
        ("Hello World", "hello-world"),
        ("  A  b ", "a-b"),
        ("C & D!", "c-d"),
        ("", ""),
    ];
    for (input, want) in cases {
        assert_eq!(slug(input), want, "input {input:?}");
    }
    println!("{} cases passed", cases.len());
}
```

Output:
```text
4 cases passed
```

The message names the input, so a failure tells you which row broke.

### Replace the outside world

A test should not call a real payment service or wait for a real clock. Put a trait at the border, and give the test its own version:

```rust
trait Clock {
    fn hour(&self) -> u8;
}

struct FixedClock(u8);

impl Clock for FixedClock {
    fn hour(&self) -> u8 {
        self.0
    }
}

fn greeting(clock: &impl Clock) -> &'static str {
    if clock.hour() < 12 { "good morning" } else { "good day" }
}

fn main() {
    println!("{} / {}", greeting(&FixedClock(8)), greeting(&FixedClock(15)));
}
```

Output:
```text
good morning / good day
```

The real program has a `SystemClock` with the same trait.

### Beyond examples

- **Property tests** (crates `proptest` or `quickcheck`) create hundreds of random inputs and check a rule, such as "decode(encode(x)) equals x". When one fails, they look for a smaller input that still fails.
- **Fuzzing** with `cargo fuzz` feeds random bytes to a parser for hours and looks for panics.
- **Benchmarks** with the `criterion` crate measure speed carefully. `std::hint::black_box` keeps the optimizer from removing the code that you measure.

### Exercise

Write tests for `fn clamp_percent(value: i32) -> u8`, which limits a value to 0 to 100. Which inputs do you choose, and why?

### Solution

```rust
fn clamp_percent(value: i32) -> u8 {
    value.clamp(0, 100) as u8
}

fn main() {
    let cases = [
        (i32::MIN, 0), (-1, 0), (0, 0), (1, 1),
        (99, 99), (100, 100), (101, 100), (i32::MAX, 100),
    ];
    for (input, want) in cases {
        assert_eq!(clamp_percent(input), want, "input {input}");
    }
    println!("ok");
}
```

Output:
```text
ok
```

Errors sit at the borders, so test the value before, at and after each limit, and the extremes of the type. In a project, put the loop into a `#[test]` function.

### Key points

- Unit tests are in a `#[cfg(test)]` module and can test private functions.
- Integration tests in `tests/` see only the public interface.
- Code in documentation comments is compiled and run by `cargo test`.
- Tests run in parallel, so they must not share state.
- Traits at the border let a test replace clocks, stores and services.

### Questions

Question: What is the difference between unit tests and integration tests in Rust?
Answer: Unit tests are in the source file, in a module with #[cfg(test)], and can reach private items. Integration tests are in the tests folder, are compiled as separate crates and see only public items, so they test the library as a user would.

Question: Two tests pass alone and sometimes fail together. What do you suspect?
Answer: They run in parallel threads and share something, such as a file, a port, an environment variable or a global. Running with --test-threads=1 confirms it. The real repair is to give each test its own resources.

Question: What are documentation tests good for?
Answer: The examples in the comments are compiled and run with the other tests. So the documentation is guaranteed to work with the current code, and the reader sees tested usage.

Question: How do you test code that depends on the current time?
Answer: Do not read the clock inside the logic. Pass the time in as a value, or define a small Clock trait with a real version and a fixed one for tests. The result is then the same on every run.
