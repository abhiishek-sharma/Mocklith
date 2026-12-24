---
title: Rust
group: languages
summary: Learn ownership and borrowing, then traits, smart pointers, async code and what unsafe really means.
aliases: Rust lang, Rustlang
---

# Basic

## Every value has one owner
Rust frees memory without a garbage collector, by a simple rule: each value has one owner, and it is dropped when the owner goes out of scope. Assigning a `String` to another variable, or passing it to a function, moves it. The old name can no longer be used, and the compiler reports it if you try. This makes it impossible for safe code to free the same memory twice. Small types such as `i32` and `bool` implement `Copy`, so they are copied instead of moved. Use `.clone()` when you truly need a second copy. If you add `clone` everywhere just to satisfy the compiler, you probably want to borrow instead.

```rust
fn shout(text: String) -> String {
    text.to_uppercase()
}

fn main() {
    let word = String::from("hello");
    let copy = word.clone();
    let loud = shout(word); // word is moved here and cannot be used again.
    println!("{copy} {loud}");

    let a = 5;
    let b = a; // i32 is Copy, so a still works.
    println!("{}", a + b);
}
```

Output:
```text
hello HELLO
10
```

Question: After you pass a String to a function, why can you not use the variable any more?
Answer: The call moved the value, so the function now owns it and it is dropped there or passed on. If the old name still worked, two owners could free or change the same memory. Pass a reference or a clone if you need it later.

## Borrowing with references
A reference lets you use a value without owning it. `&value` is a shared borrow for reading, and `&mut value` is an exclusive borrow for changing. At any moment you may have many shared references or one mutable reference, but not both. This rule stops a whole class of bugs, such as changing a list while you loop over it, and it stops data races between threads. A borrow ends after its last use, not at the end of the block. When the compiler complains, often you only need to finish reading before you start to change. Take `&str` and `&[T]` as parameters, because they accept more kinds of input.

```rust
fn count_long(words: &[String]) -> usize {
    words.iter().filter(|word| word.len() > 3).count()
}

fn add_word(words: &mut Vec<String>, word: &str) {
    words.push(word.to_string());
}

fn main() {
    let mut words = vec!["cat".to_string(), "horse".to_string()];
    let before = count_long(&words);
    add_word(&mut words, "zebra");
    println!("{before} {} {}", count_long(&words), words.len());
}
```

Output:
```text
1 2 3
```

Question: Why does Rust not let you push to a vector while you hold a reference to one of its items?
Answer: The push needs a mutable borrow, which cannot exist together with a shared one. The push may also move the items to new memory, and the old reference would then point at freed memory.

## Enums, match and Option
A Rust enum can hold different data in each variant, so it can describe exactly the states that are possible. `match` runs code for the variant you have, and the compiler insists that you cover every one. Normal Rust references are never null. A value that may be missing is an `Option<T>`, which is `Some(value)` or `None`, so you cannot forget to check. Use `if let` or `let else` when only one case matters. `unwrap` stops the program with a panic on `None`, so keep it for tests and for cases you can prove. Be careful with a `_` arm: it also hides variants added later.

```rust
enum Payment {
    Cash(u32),
    Card { amount: u32, digits: String },
}

fn describe(payment: &Payment) -> String {
    match payment {
        Payment::Cash(amount) => format!("{amount} in cash"),
        Payment::Card { amount, digits } => format!("{amount} by card {digits}"),
    }
}

fn main() {
    println!("{}", describe(&Payment::Cash(8)));
    let card = Payment::Card { amount: 15, digits: "0042".into() };
    println!("{}", describe(&card));

    let first_even = [3, 5, 6].iter().find(|n| *n % 2 == 0);
    if let Some(n) = first_even {
        println!("found {n}");
    }
}
```

Output:
```text
8 in cash
15 by card 0042
found 6
```

Question: How does Option protect you from the mistakes that null causes in other languages?
Answer: The type itself says that a value may be missing, and you cannot use the inside until you handle None. The compiler checks this, so you cannot forget the empty case and fail at run time by accident.

## Result and the question mark operator
Functions that can fail return `Result<T, E>`: either `Ok(value)` or `Err(error)`. The `?` operator keeps the code short. On `Ok` it gives you the value. On `Err` it returns early from the function, converting the error with `From` when the types differ. The function itself must return a `Result` or a similar type for this to work. Use `Result` for problems you expect, such as bad input or a missing file. Use `panic!` for bugs, where going on makes no sense. In a library, prefer returning errors, because a caller cannot easily handle your panic. Turning every error into a plain string loses the detail that callers need.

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

Question: What does the ? operator do when the value is an Err, and what must be true of the function around it?
Answer: It returns early with that error, converting it to the function's error type if needed. The function must return a compatible type, such as Result, so there is a way to pass the error to the caller.

# Intermediate

## Traits and generic functions
A trait lists methods that a type can provide, and it may include default versions. A generic function states what it needs with a trait bound, such as `T: Summary`. The compiler makes a separate version for each type used, so the call is as fast as hand-written code. The cost is longer builds and a larger program. You can `derive` common traits such as `Debug`, `Clone` and `PartialEq`. One rule surprises people, often called the orphan rule: you may implement a trait for a type only if the trait or the type is from your own crate. To get around it, wrap the outside type in a small struct of your own.

```rust
trait Summary {
    fn title(&self) -> String;
    fn line(&self) -> String {
        format!("* {}", self.title())
    }
}

#[derive(Debug, Clone, PartialEq)]
struct Book {
    name: String,
}

impl Summary for Book {
    fn title(&self) -> String {
        self.name.clone()
    }
}

fn print_all<T: Summary>(items: &[T]) {
    for item in items {
        println!("{}", item.line());
    }
}

fn main() {
    let book = Book { name: "Maps".into() };
    print_all(&[book.clone(), book]);
}
```

Output:
```text
* Maps
* Maps
```

Question: Why is calling a trait method in a generic function normally as fast as calling the method directly?
Answer: The compiler creates a separate copy of the function for each real type, so it knows exactly which method is called and can even inline it. The price is longer builds and more machine code.

## Lifetimes describe how long references live
A lifetime such as `'a` is a name for how long a reference is valid. You write one when the compiler cannot tell by itself how the output of a function relates to its inputs. The signature `fn longest<'a>(x: &'a str, y: &'a str) -> &'a str` says that the result is valid only while both inputs are. Lifetimes never make a value live longer. They only describe what is already true, so the compiler can check each caller. Most of the time you can leave them out, since simple cases follow fixed rules. A struct that holds a reference needs one too, and often it is easier to let the struct own its data.

```rust
fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
    if x.len() >= y.len() { x } else { y }
}

struct Parser<'a> {
    text: &'a str,
}

impl<'a> Parser<'a> {
    fn first_word(&self) -> &'a str {
        self.text.split(' ').next().unwrap_or("")
    }
}

fn main() {
    let line = String::from("order 42 shipped");
    let word = Parser { text: &line }.first_word();
    println!("{word} {}", longest("pen", "lamp"));
}
```

Output:
```text
order lamp
```

Question: Does adding a lifetime annotation make a value live longer? What is it for?
Answer: No. It only describes how references are related, for example that a result is valid no longer than the inputs it came from. The compiler uses it to reject callers that would keep a reference too long.

## Iterators and closures
Iterator methods such as `map` and `filter` are lazy. They build a description, and nothing happens until something consumes it, such as `collect`, `sum` or a `for` loop. The compiler usually turns such a chain into code as fast as a loop you write by hand. `iter()` borrows the items, `iter_mut()` lets you change them, and `into_iter()` on a vector takes ownership. Closures can use variables around them, and borrow them in the lightest way that works. Add `move` to give the closure ownership, which you need when it outlives the current function, for example in a new thread. `collect` often needs a type to tell it what to build.

```rust
fn main() {
    let prices = vec![4, 25, 40];
    let limit = 20;
    let costly: Vec<i32> = prices.iter().copied().filter(|p| *p > limit).collect();
    println!("{costly:?} {}", prices.iter().sum::<i32>());

    let parsed: Result<Vec<i32>, _> = "1 2 x".split(' ').map(|s| s.parse::<i32>()).collect();
    println!("{}", parsed.is_err());

    let _lazy = prices.iter().map(|p| println!("never printed {p}"));

    let handle = std::thread::spawn(move || prices.len());
    println!("{}", handle.join().unwrap());
}
```

Output:
```text
[25, 40] 69
true
3
```

Question: You wrote items.iter().map(...) with a print inside, but nothing is printed. Why?
Answer: Iterator adapters are lazy, so map only describes the work. Nothing runs until a consumer such as a for loop, collect or sum asks for the items. For a side effect, a for loop is clearer.

## Box, Rc, Arc and RefCell
Plain ownership covers most code, and these types cover the rest. `Box<T>` puts one owned value on the heap, for example in a recursive type. `Rc<T>` lets several parts of one thread share a value by counting owners, and `Arc<T>` does the same across threads with atomic counting. Both normally give read access only. `RefCell<T>` moves the borrow check to run time, so you can change a value behind a shared reference, and it panics if you break the rule. Between threads, use `Mutex` or `RwLock` instead. Two `Rc` values that point at each other are never freed, so make one link a `Weak`. Many uses of `Rc<RefCell<T>>` often mean the design needs clearer ownership.

```rust
use std::cell::RefCell;
use std::rc::Rc;

fn main() {
    let log = Rc::new(RefCell::new(Vec::new()));
    let writer = Rc::clone(&log);
    writer.borrow_mut().push("started");
    log.borrow_mut().push("finished");
    println!("{:?} owners {}", log.borrow(), Rc::strong_count(&log));

    let reading = log.borrow();
    println!("{}", writer.try_borrow_mut().is_err());
    drop(reading);
    println!("{}", writer.try_borrow_mut().is_ok());
}
```

Output:
```text
["started", "finished"] owners 2
true
true
```

Question: What does RefCell change about the borrowing rules, and what is the risk?
Answer: The rules stay the same but are checked while the program runs instead of by the compiler. If you borrow mutably while another borrow is active, the program panics, so a mistake shows up later than usual.

# Advanced

## Send, Sync and sharing between threads
Two marker traits let the compiler check thread safety. A type is `Send` if you can move it to another thread, and `Sync` if a shared reference to it can be used from several threads. The compiler works both out from the fields. `Rc` is not `Send`, because its counter is not atomic, so passing one to `thread::spawn` is a compile error and not a hidden bug. To share changing data, use `Arc<Mutex<T>>`. The lock guard unlocks when it is dropped. Safe Rust prevents data races, but not deadlocks or wrong ordering of steps. If a thread panics while it holds a standard `Mutex`, the lock becomes poisoned, and later `lock` calls return an error.

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let total = Arc::new(Mutex::new(0));
    let mut handles = Vec::new();
    for _ in 0..4 {
        let total = Arc::clone(&total);
        handles.push(thread::spawn(move || {
            for _ in 0..1000 {
                *total.lock().unwrap() += 1;
            }
        }));
    }
    for handle in handles {
        handle.join().unwrap();
    }
    println!("{}", *total.lock().unwrap());
}
```

Output:
```text
4000
```

Question: Why does Rust refuse to move an Rc into another thread, and which concurrency problems can still happen in safe Rust?
Answer: Rc updates its owner count without atomic operations, so two threads could corrupt it. It is therefore not Send, and you use Arc. Safe Rust rules out data races, but deadlocks and logic that depends on timing are still possible.

## Futures do nothing until polled
Calling an `async fn` runs none of its body. It returns a future, a state machine that remembers where it stopped. An executor from a library polls it. The future returns `Ready` with a value, or `Pending` after arranging to be woken later. So you must `.await` a future or give it to the executor. Between two awaits, a task keeps its thread, so a blocking call or a long calculation holds up other tasks. Run such work on a separate blocking pool. Dropping a future cancels it at the await where it stopped, so half-finished work must be safe to leave. Avoid holding a standard `Mutex` guard across an await. `Pin` exists because a future may contain references into itself and must not move once polled.

```rust
use std::future::Future;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

async fn load() -> u32 {
    println!("running");
    42
}

fn main() {
    let mut future = pin!(load());
    println!("created");
    let mut context = Context::from_waker(Waker::noop());
    if let Poll::Ready(value) = future.as_mut().poll(&mut context) {
        println!("value {value}");
    }
}
```

Output:
```text
created
running
value 42
```

Question: You call an async function and do not await it. What happens, and why?
Answer: Nothing in its body runs. The call only creates a future, and a future makes progress only when it is polled, which happens when you await it or hand it to an executor.

## Generics or trait objects
Rust offers two ways to write code for many types. Generics are resolved by the compiler, which makes one version per type. Calls can be inlined, but the program grows and one list can hold only one type. A trait object, `dyn Trait`, is resolved at run time. The reference holds two pointers, one to the data and one to a table of methods. Now one `Vec<Box<dyn Shape>>` can hold different types and there is one copy of the code, at the price of an indirect call that usually cannot be inlined. Not every trait can be used this way. For example, a method with its own type parameters blocks it, unless you limit that method with `where Self: Sized`. Use an enum when the set of types is fixed.

```rust
trait Shape {
    fn area(&self) -> f64;
}
struct Square(f64);
struct Strip;

impl Shape for Square {
    fn area(&self) -> f64 { self.0 * self.0 }
}
impl Shape for Strip {
    fn area(&self) -> f64 { 2.5 }
}

fn double_area(shape: &impl Shape) -> f64 {
    shape.area() * 2.0
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> = vec![Box::new(Square(3.0)), Box::new(Strip)];
    let total: f64 = shapes.iter().map(|shape| shape.area()).sum();
    println!("{total} {}", double_area(&Square(2.0)));
}
```

Output:
```text
11.5 8
```

Question: When would you choose a trait object instead of a generic parameter?
Answer: When one collection must hold different types, or when the type is chosen at run time, such as plugins. It also keeps the program smaller. You accept an indirect call through a method table, which is a little slower.

## What unsafe really means
`unsafe` does not switch off the borrow checker. It unlocks a few extra actions, such as following a raw pointer, calling an unsafe function, or using a `static mut`. In exchange, you promise what the compiler cannot check. If the promise is wrong, the result is undefined behavior, and the failure may appear far away in safe code. So keep the block small, put it behind a safe function that checks every condition, and write a `SAFETY` comment that says why it is correct. Common reasons are calling C libraries and building low-level data structures. "The compiler refused my code" is not a good reason. Test with Miri, a tool that detects many kinds of undefined behavior.

```rust
fn middle(values: &[i32]) -> Option<i32> {
    if values.is_empty() {
        return None;
    }
    let index = values.len() / 2;
    // SAFETY: the slice is not empty, so len / 2 is always less than len.
    Some(unsafe { *values.get_unchecked(index) })
}

fn main() {
    println!("{:?} {:?}", middle(&[4, 8, 15]), middle(&[]));
}
```

Output:
```text
Some(8) None
```

Question: What makes a function with an unsafe block inside safe to call from normal Rust code?
Answer: It must make sure that no input from safe code can break the rules the unsafe block depends on, usually by checking them first. The caller then needs no special knowledge, and the reason should be written in a SAFETY comment.
