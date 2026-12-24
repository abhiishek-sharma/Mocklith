---
title: Interview preparation
level: advanced
---

## Core Rust questions and how to answer them
A Rust interview nearly always starts with ownership. Many candidates can recite the rules. What sets you apart is the reason behind each rule and an example from practice. This lesson gives you a structure for answers and a map of what is asked.

### The shape of a good answer

1. **One sentence that answers the question.** "A move passes the ownership to a new variable."
2. **What it prevents or costs.** "Only the small head on the stack is copied. The old name is dead, so nothing is freed twice."
3. **What you do in practice.** "If I still need the value, I borrow, and I clone only when both sides must own it."

Then stop. The interviewer will ask further if they want more.

### The map of topics

| Topic | What you should be able to explain |
|---|---|
| Ownership | move, copy, clone, drop order |
| Borrowing | the two rules, and which bug each one prevents |
| Lifetimes | what an annotation says and does not do, elision, `'static` |
| Strings | `String`, `&str`, UTF-8, why no index |
| Enums | data in variants, exhaustive match, `Option`, `Result` |
| Errors | `?` and `From`, panic or Result, library or application |
| Traits | orphan rule, associated types, static and dynamic dispatch |
| Closures | capture modes, `Fn`, `FnMut`, `FnOnce`, `move` |
| Iterators | lazy, three ways to start, `collect` into `Result` |
| Pointers | `Box`, `Rc`, `Arc`, `Weak`, `RefCell` |
| Concurrency | `Send`, `Sync`, `Mutex`, channels, what is still possible |
| Async | futures are lazy, no blocking, cancel by dropping |
| Unsafe | the five abilities, soundness |

Speak about each line for one minute without notes. Where you stop, read the lesson again.

### Compare Rust with other languages

"Why Rust?" is a fair question. Give both sides.

- **For it:** memory safety without a collector, predictable speed, no data races in safe code, errors in the types, very good tools.
- **Against it:** a steep start, slow builds, fewer libraries in some fields, async with sharp edges, and fewer experienced people on the market.

Then say where you would use it: services with strict limits on latency or memory, tools, parsers, embedded devices, parts of a larger program that must be fast. And where not: a quick prototype, or a normal web page where the team knows another language well.

Two comparisons come up all the time:

- **C++** has the same speed and level of control. RAII and moves exist there too. But in C++ a moved value can still be used by mistake, and lifetimes are checked by people. In Rust the compiler does it.
- **Go** is simpler, compiles faster and has cheap goroutines. It has a garbage collector, nil, and data races are possible. Choose Go for typical network services in a mixed team, and Rust when limits are tight or correctness must be checked by the compiler.

### One program, many topics

Interviewers like a short program that they can discuss for ten minutes:

```rust
fn process(items: Vec<String>, limit: &usize) -> Vec<String> {
    items.into_iter().filter(|s| s.len() > *limit).collect()
}

fn main() {
    let words = vec!["a".to_string(), "tree".to_string()];
    let limit = 2;
    let long = process(words, &limit);
    println!("{long:?} {limit}");
}
```

Output:
```text
["tree"] 2
```

Be ready for these: Why can `words` not be used afterwards? It moved. Is any text copied? No, `into_iter` hands over the strings, and only the small heads move. What does the closure capture? `limit`, by reference. Would you change the signature? Yes: `limit: usize`, because a number is `Copy`. And if the caller still needs the list, take `&[String]` and return `Vec<&str>`, or clone inside. What does `s` in the closure have as type? `&String`, because `filter` only looks.

### Honest limits

You may be asked something that you do not know, such as the exact rules for `Pin`. Say what you do know, and how you would find the rest: "I know that it stops a value from moving, and that async needs it. I would look up the details of projection before I wrote such code." That is a much better sign than a guess.

### Key points

- Answer with the point, the reason and your practice.
- Explain which bug each borrowing rule prevents.
- Name the weak sides of Rust as well as its strengths.
- Be ready to discuss moves, borrows and signatures of a ten-line program.

### Questions

Question: How does Rust guarantee memory safety without a garbage collector?
Answer: Every value has one owner and is freed when the owner goes out of scope, so there are no leaks by forgetting and no double free. References are checked at compile time: they cannot outlive the value, and changing access is exclusive. Array access is checked at run time, and null does not exist for references.

Question: What is the difference between Box, Rc, Arc and RefCell in one sentence each?
Answer: Box owns one value on the heap. Rc counts several owners within one thread. Arc does the same across threads. RefCell allows changes through a shared reference by checking the borrowing rules at run time.

Question: When would you not choose Rust for a project?
Answer: When speed of development matters more than run time cost, when the team has no experience and the deadline is short, or when the field lacks libraries. A garbage-collected language is often the better choice for a normal business application.

Question: What are the most common beginner mistakes that you see in Rust code?
Answer: Cloning everywhere to silence the compiler, unwrap on input, &String and &Vec as parameters, references in structs that should own their data, Rc<RefCell> in place of a clear owner, and measuring the speed of a debug build.

## Tricky Rust code
For each program, decide first whether it compiles and what it prints. Then read on. Say the reason aloud, because the reason is what counts in an interview.

### Six programs that compile

```rust
use std::rc::Rc;

#[derive(Debug, Clone)]
struct Noisy(&'static str);

impl Drop for Noisy {
    fn drop(&mut self) {
        print!("[{}]", self.0);
    }
}

fn main() {
    // 1: underscore and drop order
    {
        let _ = Noisy("a");
        let _b = Noisy("b");
        let _c = Noisy("c");
        print!("end ");
    }
    println!();

    // 2: shadowing does not drop
    {
        let x = Noisy("old");
        let x = Noisy(if x.0 == "old" { "new" } else { "?" });
        print!("{} ", x.0);
    }
    println!();

    // 3: a new value drops the old one at once
    {
        let mut y = Noisy("first");
        print!("{} ", y.0);
        y = Noisy("second");
        print!("{} ", y.0);
    }
    println!();

    // 4: what does clone on a &Rc do?
    let a = Rc::new(5);
    let b = &a;
    let c = b.clone();
    println!("{} {}", Rc::strong_count(&a), c);
}
```

Output:
```text
[a]end [c][b]
new [new][old]
first [first]second [second]
2 5
```

1. `let _ =` does not bind, so `a` is dropped at once. The others are dropped in reverse order.
2. Shadowing hides the name, but the old value lives until the end of the block.
3. Assigning to an existing variable drops the old value immediately.
4. Method calls look for the best match. `b.clone()` clones the `Rc`, not the reference and not the number.

### Integers and floats

```rust
fn main() {
    let a: u8 = 255;
    println!("{:?} {}", a.checked_add(1), a.wrapping_add(2));
    println!("{} {}", -7 / 2, -7 % 2);
    println!("{} {}", (-7i32).div_euclid(2), (-7i32).rem_euclid(2));
    println!("{} {} {}", 300i32 as u8, -1i32 as u32, 3.99f64 as i32);
    println!("{} {}", f64::NAN as i32, 1e20 as i32);
    println!("{}", f64::NAN == f64::NAN);
}
```

Output:
```text
None 1
-3 -1
-4 1
44 4294967295 3
0 2147483647
false
```

Division cuts toward zero, and the remainder has the sign of the left side. For "minus one hour on a clock" you want `rem_euclid`. The conversion with `as` cuts integers to the lower bits, but limits floats to the range of the target.

### Closures and iterators

```rust
fn main() {
    let mut count = 0;
    let mut add = || {
        count += 1;
        count
    };
    add();
    let second = add();
    println!("{second} {count}");

    let mut n = 1;
    let mut own = move || {
        n += 1;
        n
    };
    println!("{} {} {}", own(), own(), n);

    let v = vec![1, 2, 3, 4];
    let (a, b): (Vec<i32>, Vec<i32>) = v.iter().partition(|x| **x > 2);
    println!("{a:?} {b:?} {:?}", v.iter().rev().skip(1).step_by(2).max());
}
```

Output:
```text
2 2
2 3 1
[3, 4] [1, 2] Some(3)
```

The second part surprises many people. `n` is `Copy`, so `move` gives the closure its **own copy**. The original stays 1.

### Programs that do not compile

What is the error, and what is the smallest repair?

```rust
fn longest(list: &[String]) -> &str {
    let mut best = String::new();
    for item in list {
        if item.len() > best.len() {
            best = item.clone();
        }
    }
    &best
}
```

It returns a reference to a local variable. Keep a reference to the input in place of a copy: `let mut best = "";` and `best = item;`. The clone disappears as well.

```rust
let mut map = std::collections::HashMap::new();
map.insert("a", 1);
let first = map.get("a").unwrap();
map.insert("b", 2);
println!("{first}");
```

`first` borrows from the map, and `insert` may move everything inside. Copy the number with `*map.get("a").unwrap()`.

```rust
struct Cache { hits: u32, items: Vec<String> }
impl Cache {
    fn hit(&mut self) { self.hits += 1; }
    fn scan(&mut self) {
        for item in &self.items {
            if item.len() > 3 { self.hit(); }
        }
    }
}
```

The loop borrows `self.items`, and `self.hit()` wants all of `self`. Write `self.hits += 1` directly, because the compiler knows that the fields are separate. Or count first: `let n = self.items.iter().filter(...).count();` and add `n` afterwards.

### Exercise

Does this compile, and what does it print? `let s = String::from("hi"); let f = move || println!("{s}"); f(); f();` Which trait does `f` have? What changes if the body is `drop(s)`?

### Solution

It compiles and prints `hi` twice. `move` puts `s` into the closure, but the body only reads it, so `f` is `Fn`. With `drop(s)`, the body gives the text away. Then `f` is only `FnOnce`, and the second call is an error: "use of moved value: `f`".

```rust
fn main() {
    let s = String::from("hi");
    let f = move || println!("{s}");
    f();
    f();
}
```

Output:
```text
hi
hi
```

### Key points

- `let _ =` drops at once, shadowing does not drop, and assigning drops the old value.
- `move` copies a `Copy` value into the closure, so changes do not show outside.
- Integer division cuts toward zero, and `as` cuts integers but limits floats.
- Typical compile errors are a reference to a local, a borrow during an insert, and a method call that borrows all of `self`.

### Questions

Question: What is the difference between `let _ = f();` and `let _x = f();`?
Answer: The first does not bind the value, so it is dropped right away. The second binds it to a variable that is only marked as unused, so it lives until the end of the scope. This matters for guards such as locks.

Question: A move closure changes a captured integer, but the variable outside keeps its value. Why?
Answer: Integers are Copy, so move puts a copy into the closure. The closure changes its own copy. Without move, it would borrow the variable mutably, and the change would be visible.

Question: What does -7 % 3 give in Rust, and how do you get a result that is never negative?
Answer: It gives -1, because the remainder takes the sign of the left operand. rem_euclid(3) gives 2, which is what you want for things like positions in a ring or hours on a clock.

## Live tasks and scenario questions
In the last part of an interview you write code, or you discuss a system. For live coding, start with the signature. Say what is borrowed and what is owned, name the edge cases, write the simple version, and test it with a small input.

### Task 1: reverse a linked list

Linked lists are a favorite, because they force you to move values around with `take`.

```rust
struct Node {
    value: i32,
    next: Option<Box<Node>>,
}

fn build(values: &[i32]) -> Option<Box<Node>> {
    values.iter().rev().fold(None, |next, &value| {
        Some(Box::new(Node { value, next }))
    })
}

fn reverse(mut head: Option<Box<Node>>) -> Option<Box<Node>> {
    let mut done = None;
    while let Some(mut node) = head {
        head = node.next.take();
        node.next = done;
        done = Some(node);
    }
    done
}

fn main() {
    let mut list = reverse(build(&[1, 2, 3]));
    while let Some(node) = list {
        print!("{} ", node.value);
        list = node.next;
    }
    println!();
}
```

Output:
```text
3 2 1 
```

Each round takes one node off the front, remembers the rest, and puts the node before the finished part. `take` leaves `None` behind, so ownership is always clear. No node is copied. Mention that a very long list of boxes can overflow the stack when it is dropped, because each node drops the next. A loop that takes the nodes off one by one avoids it.

### Task 2: a cache with a limit

"Write a cache that forgets the entry that was not used for the longest time." The perfect solution needs a doubly linked list, which is hard with one owner. Offer a simple version first and name its cost:

```rust
use std::collections::HashMap;

struct Cache {
    limit: usize,
    clock: u64,
    items: HashMap<String, (u64, i32)>,
}

impl Cache {
    fn new(limit: usize) -> Self {
        Self { limit, clock: 0, items: HashMap::new() }
    }

    fn get(&mut self, key: &str) -> Option<i32> {
        self.clock += 1;
        let (used, value) = self.items.get_mut(key)?;
        *used = self.clock;
        Some(*value)
    }

    fn put(&mut self, key: &str, value: i32) {
        self.clock += 1;
        if !self.items.contains_key(key) && self.items.len() >= self.limit {
            let oldest = self.items.iter().min_by_key(|(_, v)| v.0);
            if let Some(key) = oldest.map(|(key, _)| key.clone()) {
                self.items.remove(&key);
            }
        }
        self.items.insert(key.to_string(), (self.clock, value));
    }
}

fn main() {
    let mut cache = Cache::new(2);
    cache.put("a", 1);
    cache.put("b", 2);
    cache.get("a");
    cache.put("c", 3);
    println!("{:?} {:?} {:?}", cache.get("a"), cache.get("b"), cache.get("c"));
}
```

Output:
```text
Some(1) None Some(3)
```

`get` is fast, and `put` looks at all entries when the cache is full. For constant time, keep the entries in a `Vec` and link them by index, or use an existing crate. The key is cloned before the removal, because it borrows from the map.

### Task 3: a parallel word count

Say the plan first: divide the lines among scoped threads, let each thread count into its own map, and merge the maps at the end. A shared `Mutex<HashMap>` would work, but every word would wait for the lock.

```rust
use std::collections::BTreeMap;
use std::thread;

fn count(lines: &[&str], workers: usize) -> BTreeMap<String, u32> {
    let size = lines.len().div_ceil(workers).max(1);
    let parts: Vec<BTreeMap<String, u32>> = thread::scope(|scope| {
        let handles: Vec<_> = lines
            .chunks(size)
            .map(|chunk| scope.spawn(move || {
                let mut counts = BTreeMap::new();
                for word in chunk.iter().flat_map(|l| l.split(' ')) {
                    *counts.entry(word.to_string()).or_insert(0) += 1;
                }
                counts
            }))
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });
    let mut total = BTreeMap::new();
    for (word, n) in parts.into_iter().flatten() {
        *total.entry(word).or_insert(0) += n;
    }
    total
}

fn main() {
    println!("{:?}", count(&["a b a", "b c", "a"], 2));
}
```

Output:
```text
{"a": 3, "b": 2, "c": 1}
```

### Scenarios

**A Rust service uses more memory every day. The language is memory safe, so how can that be?** Memory safety does not prevent leaks or growth. Look for collections that only grow, such as a cache without a limit, unbounded channels, tasks that never end, and cycles of `Rc` or `Arc`. Compare heap profiles taken a few hours apart. Also check whether the memory is really in use or only kept by the allocator.

**A team wants to rewrite a slow Python service in Rust. What do you advise?** Measure first where the time goes. If it waits for a database, a new language changes little. If one calculation is the bottleneck, replace only this part with a Rust module through `pyo3`, and keep the rest. If you rewrite, do it in slices behind the same interface, and compare results with the old service on real traffic.

**The build takes 15 minutes.** Look at `cargo build --timings`. Remove unused dependencies and features, split large crates, cache the target folder in CI, use `cargo check` for quick feedback, and avoid full link-time optimization outside releases.

**A library function takes `&mut self`, but two tasks need it at once.** Options, from simple to complex: give each task its own instance if it is cheap; put it behind a `Mutex` if calls are short; let one task own it and send commands over a channel; or use a pool of several instances.

### Exercise

You get this task: "Write a function that returns the first character that appears only once in a text." State the signature, the edge cases and a solution.

### Solution

The signature is `fn first_unique(text: &str) -> Option<char>`. The input is only read, and there may be no answer. Edge cases are an empty text, no unique character, and letters outside ASCII.

```rust
use std::collections::HashMap;

fn first_unique(text: &str) -> Option<char> {
    let mut counts = HashMap::new();
    for c in text.chars() {
        *counts.entry(c).or_insert(0) += 1;
    }
    text.chars().find(|c| counts[c] == 1)
}

fn main() {
    println!("{:?}", first_unique("banana bread"));
    println!("{:?} {:?}", first_unique("aabb"), first_unique("éàé"));
}
```

Output:
```text
Some(' ')
None Some('à')
```

Two passes over the text make this linear. The second pass goes through the text and not the map, because a map has no order. The first result is a good moment to ask whether spaces should count.

### Key points

- Start live tasks with the signature, and say what is borrowed, owned and optional.
- `take`, `while let` and `Option<Box<Node>>` are the tools for linked lists.
- Offer a simple correct version, name its cost, and then improve it.
- In scenarios, measure first and propose the smallest change that solves the problem.

### Questions

Question: Your Rust service leaks memory although it has no unsafe code. Name possible causes.
Answer: Leaks are possible in safe Rust. Typical causes are caches or maps without a limit, unbounded channels with a slow receiver, tasks that never finish, and cycles of Rc or Arc. I would compare heap profiles over time and look at the sizes of queues and maps.

Question: Why is a doubly linked list hard in Rust, and what do you use in its place?
Answer: Each node would have two owners, its neighbors, and changing one needs exclusive access to several nodes. You can use Rc with RefCell and Weak, or raw pointers. In practice a VecDeque, or a Vec with indexes as links, is simpler and faster.

Question: How would you introduce Rust into an existing system?
Answer: Start with one small, well-defined part that needs speed or safety, such as a parser or an image step. Call it through FFI or as a separate service, and compare its results with the old one. Expand only if the gain is real and the team can maintain it.

Question: How do you approach a live coding task in Rust?
Answer: I write the signature first and explain ownership and edge cases. Then I write a simple version that compiles, test it with a small input, and state its complexity. After that I remove needless clones or improve the algorithm if there is time.
