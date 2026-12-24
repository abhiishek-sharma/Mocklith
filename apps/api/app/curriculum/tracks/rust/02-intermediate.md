---
title: Going further
level: intermediate
---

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

### Key points

- The compiler creates a separate copy of the function for each real type, so it knows exactly which method is called and can even inline it.

### Questions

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

### Key points

- No.

### Questions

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

### Key points

- Iterator adapters are lazy, so map only describes the work.

### Questions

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

### Key points

- The rules stay the same but are checked while the program runs instead of by the compiler.

### Questions

Question: What does RefCell change about the borrowing rules, and what is the risk?
Answer: The rules stay the same but are checked while the program runs instead of by the compiler. If you borrow mutably while another borrow is active, the program panics, so a mistake shows up later than usual.
