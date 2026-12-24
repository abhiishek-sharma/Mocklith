---
title: In depth
level: advanced
---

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

### Key points

- Rc updates its owner count without atomic operations, so two threads could corrupt it.

### Questions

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

### Key points

- Nothing in its body runs.

### Questions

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

### Key points

- When one collection must hold different types, or when the type is chosen at run time, such as plugins.

### Questions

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

### Key points

- It must make sure that no input from safe code can break the rules the unsafe block depends on, usually by checking them first.

### Questions

Question: What makes a function with an unsafe block inside safe to call from normal Rust code?
Answer: It must make sure that no input from safe code can break the rules the unsafe block depends on, usually by checking them first. The caller then needs no special knowledge, and the reason should be written in a SAFETY comment.
