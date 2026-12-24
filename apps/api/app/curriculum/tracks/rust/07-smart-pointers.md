---
title: Smart pointers and shared ownership
level: intermediate
---

## Box, Deref and Drop
A **smart pointer** is a struct that acts like a reference but also owns something or keeps extra information. `String` and `Vec` are smart pointers in this sense. The simplest one is `Box<T>`: it owns one value on the heap.

```rust
fn main() {
    let number = Box::new(41);
    println!("{}", *number + 1);
    let word = Box::new(String::from("oak"));
    println!("{} {}", word.len(), word);
    let inner: String = *word;
    println!("{inner}");
}
```

Output:
```text
42
3 oak
oak
```

The box itself is one pointer. When it is dropped, the value on the heap is dropped as well. `*word` moves the value out of the box.

### When you need a Box

Putting a number into a box is pointless. There are three real reasons:

1. **Recursive types.** A type that contains itself would have an endless size.
2. **Trait objects**, `Box<dyn Trait>`, when the concrete type is known only at run time.
3. **Large values** that you move often. Moving a box copies one pointer.

Here is the first one, a small expression tree:

```rust
enum Expr {
    Number(f64),
    Add(Box<Expr>, Box<Expr>),
    Multiply(Box<Expr>, Box<Expr>),
}

use Expr::*;

fn eval(expr: &Expr) -> f64 {
    match expr {
        Number(n) => *n,
        Add(a, b) => eval(a) + eval(b),
        Multiply(a, b) => eval(a) * eval(b),
    }
}

fn main() {
    let sum = Add(Box::new(Number(2.0)), Box::new(Number(3.0)));
    let expr = Multiply(Box::new(sum), Box::new(Number(4.0)));
    println!("{}", eval(&expr));
}
```

Output:
```text
20
```

Without `Box`, the compiler says "recursive type `Expr` has infinite size". With it, each variant holds pointers of a known size.

### Deref: how a pointer acts like its content

`word.len()` worked, although `Box` has no method `len`. The trait `Deref` tells the compiler how to get from the pointer to the value inside. When a method is not found, the compiler follows `Deref` step by step: `Box<String>`, then `String`, then `str`. The same happens when you pass a `&Box<String>` where a `&str` is expected. That is the **deref coercion** that you used for `&String` and `&Vec<T>`.

```rust
use std::ops::{Deref, DerefMut};

struct Tracked<T> {
    value: T,
    writes: u32,
}

impl<T> Deref for Tracked<T> {
    type Target = T;
    fn deref(&self) -> &T {
        &self.value
    }
}

impl<T> DerefMut for Tracked<T> {
    fn deref_mut(&mut self) -> &mut T {
        self.writes += 1;
        &mut self.value
    }
}

fn main() {
    let mut list = Tracked { value: vec![3, 1], writes: 0 };
    list.push(2);
    list.sort();
    println!("{:?} {} {}", list.value, list.len(), list.writes);
}
```

Output:
```text
[1, 2, 3] 3 2
```

`list.push(2)` needs a mutable reference, so the compiler called `deref_mut`, and the counter went up. `len` only reads and used `deref`.

> Implement `Deref` only for types that really are pointers. Using it to imitate inheritance, so that a `Manager` "derefs" to a `Person`, confuses readers and is considered bad style.

### Drop: cleaning up

When a value goes out of scope, Rust calls `drop` from the trait `Drop`, if there is one, and then drops the fields. This is how files close, locks open and memory is freed. You can use it for your own resources:

```rust
struct TempFolder(String);

impl TempFolder {
    fn new(name: &str) -> Self {
        println!("create {name}");
        TempFolder(name.to_string())
    }
}

impl Drop for TempFolder {
    fn drop(&mut self) {
        println!("remove {}", self.0);
    }
}

fn work(fail: bool) -> Result<(), String> {
    let _folder = TempFolder::new("tmp-1");
    if fail {
        return Err("no space".into());
    }
    println!("work done");
    Ok(())
}

fn main() {
    println!("{:?}", work(true));
    println!("{:?}", work(false));
}
```

Output:
```text
create tmp-1
remove tmp-1
Err("no space")
create tmp-1
work done
remove tmp-1
Ok(())
```

The cleanup runs on every way out, with an error or without. This pattern is called **RAII**: a resource belongs to a value, and the end of the value releases the resource. In other languages you need `finally` or `defer` for it, and you can forget it.

### Details that are asked in interviews

- You cannot call `value.drop()` yourself. Use the function `drop(value)`. It simply takes ownership and does nothing, so the value ends there.
- Variables are dropped in reverse order of declaration, and struct fields in the order in which they are written.
- `let _ = make();` drops the value **at once**. `let _guard = make();` keeps it until the end of the scope. For a lock, this difference is a real bug.
- A type with `Drop` cannot be `Copy`, and you cannot move single fields out of it.
- `drop` cannot return an error. If the end of the work can fail, offer a method such as `close(self) -> Result<...>`.
- `std::mem::forget` ends a value without its `drop`. Leaking memory is considered safe in Rust: it is a waste, but it does not break memory rules.

### Exercise

Write a struct `Timer` with a name that prints `start <name>` when it is created and `stop <name>` when it is dropped. Then print `middle` between the two, and end the timer before `after` is printed.

### Solution

```rust
struct Timer(&'static str);

impl Timer {
    fn start(name: &'static str) -> Self {
        println!("start {name}");
        Timer(name)
    }
}

impl Drop for Timer {
    fn drop(&mut self) {
        println!("stop {}", self.0);
    }
}

fn main() {
    let timer = Timer::start("load");
    println!("middle");
    drop(timer);
    println!("after");
}
```

Output:
```text
start load
middle
stop load
after
```

An inner block in braces would end the timer just as well.

### Key points

- `Box<T>` owns one value on the heap and is needed for recursive types and trait objects.
- `Deref` lets a pointer type act like its content and is the reason why `&String` fits `&str`.
- `Drop` runs at the end of a scope on every way out, which is the RAII pattern.
- `let _ = x()` drops at once, and `let _guard = x()` drops at the end of the scope.

### Questions

Question: When do you need a Box in Rust?
Answer: For recursive types, whose size would otherwise be endless. For trait objects, when the concrete type is chosen at run time. And sometimes for large values that are moved around. For ordinary values, the stack is simpler and faster.

Question: What is RAII, and how does Rust support it?
Answer: A resource such as a file, lock or memory belongs to a value, and it is released when the value ends. Rust calls Drop automatically at the end of the scope, also on early returns and during a panic that unwinds. So cleanup cannot be forgotten.

Question: What is deref coercion?
Answer: When a reference has the wrong type, the compiler follows the Deref trait to look for the right one. So &String becomes &str, and &Box<T> becomes &T. It happens at compile time, for function arguments and method calls.

Question: What is wrong with `let _ = mutex.lock().unwrap();`?
Answer: The underscore pattern does not bind the value, so the guard is dropped at once and the lock is released immediately. The following code would run without protection, and the compiler rejects this form for the standard locks. Use a name such as _guard to keep it until the end of the scope.

## Rc and Weak: several owners
Ownership with one owner fits most data. Sometimes there is no single owner. In a user interface, several windows show the same document. The document should disappear when the **last** window closes, and nobody knows which one that will be.

`Rc<T>`, short for "reference counted", solves this. It keeps a counter next to the value.

```rust
use std::rc::Rc;

fn main() {
    let document = Rc::new(String::from("plan"));
    let window_a = Rc::clone(&document);
    println!("{}", Rc::strong_count(&document));
    {
        let window_b = Rc::clone(&document);
        println!("{} {}", window_b, Rc::strong_count(&window_a));
    }
    println!("{}", Rc::strong_count(&document));
    println!("{}", Rc::ptr_eq(&document, &window_a));
}
```

Output:
```text
2
plan 3
2
true
```

`Rc::clone` does not copy the text. It makes a second pointer to the same value and adds one to the counter. Each drop of an `Rc` subtracts one. When the counter reaches zero, the value is dropped. Most people write `Rc::clone(&document)` and not `document.clone()`, so that a reader sees that the call is cheap.

An `Rc` gives only **shared** access. You cannot change the value through it, because others may look at it. The next lesson shows how to combine it with changes. Two methods help without that:

- `Rc::get_mut(&mut rc)` returns `Some` only if there is exactly one owner.
- `Rc::make_mut(&mut rc)` gives a mutable reference and first clones the value if it is shared. This is **copy on write**.

```rust
use std::rc::Rc;

fn main() {
    let mut mine = Rc::new(vec![1, 2]);
    let yours = Rc::clone(&mine);
    Rc::make_mut(&mut mine).push(3);
    println!("{mine:?} {yours:?}");
    println!("{:?}", Rc::try_unwrap(yours));
}
```

Output:
```text
[1, 2, 3] [1, 2]
Ok([1, 2])
```

`try_unwrap` takes the value out if you are the only owner.

### Only for one thread

The counter of an `Rc` is a plain number. If two threads changed it at the same time, it could get lost. So the compiler forbids moving an `Rc` to another thread. For threads there is `Arc`, with an atomic counter, which works in the same way and is a little slower. You will meet it in the chapter on threads.

### Cycles leak

If two values own each other through `Rc`, neither counter ever reaches zero. The memory is never freed. Rust does not prevent this.

`Weak<T>` is the answer. It is a pointer that does not count as an owner. Because the value may be gone, you must ask for it: `upgrade()` returns an `Option<Rc<T>>`.

Think of a tree. A parent owns its children. A child wants to find its parent but should not keep it alive.

```rust
use std::cell::RefCell;
use std::rc::{Rc, Weak};

struct Node {
    name: String,
    parent: RefCell<Weak<Node>>,
    children: RefCell<Vec<Rc<Node>>>,
}

fn node(name: &str) -> Rc<Node> {
    Rc::new(Node {
        name: name.to_string(),
        parent: RefCell::new(Weak::new()),
        children: RefCell::new(Vec::new()),
    })
}

fn add(parent: &Rc<Node>, child: Rc<Node>) {
    *child.parent.borrow_mut() = Rc::downgrade(parent);
    parent.children.borrow_mut().push(child);
}

fn main() {
    let leaf = node("leaf");
    {
        let branch = node("branch");
        add(&branch, Rc::clone(&leaf));
        let parent = leaf.parent.borrow().upgrade();
        println!("{:?}", parent.map(|p| p.name.clone()));
        println!("{} {}", Rc::strong_count(&branch), Rc::weak_count(&branch));
    }
    println!("{}", leaf.parent.borrow().upgrade().is_none());
}
```

Output:
```text
Some("branch")
1 1
true
```

`RefCell` allows a change through a shared reference. The next lesson explains it. `Rc::downgrade` makes a `Weak` from an `Rc`. After the inner block, the branch is gone, although the leaf still has its weak pointer. `upgrade` then returns `None`, and no freed memory is touched.

The rule: pointers in the direction of ownership are `Rc`, and pointers back are `Weak`.

### Do you need Rc at all?

Before you build a net of `Rc` values, consider an **index design**. Keep all items in one `Vec` or `HashMap`, and let them refer to each other by position or id:

```rust
struct Tree {
    names: Vec<String>,
    parents: Vec<Option<usize>>,
}

impl Tree {
    fn add(&mut self, name: &str, parent: Option<usize>) -> usize {
        self.names.push(name.to_string());
        self.parents.push(parent);
        self.names.len() - 1
    }

    fn path(&self, mut id: usize) -> String {
        let mut path = self.names[id].clone();
        while let Some(parent) = self.parents[id] {
            path = format!("{}/{path}", self.names[parent]);
            id = parent;
        }
        path
    }
}

fn main() {
    let mut tree = Tree { names: vec![], parents: vec![] };
    let root = tree.add("home", None);
    let docs = tree.add("docs", Some(root));
    let file = tree.add("a.txt", Some(docs));
    println!("{}", tree.path(file));
}
```

Output:
```text
home/docs/a.txt
```

There is one owner, no counters, no cycles and no `RefCell`. The data lies close together, which is fast. The price: an index can point to a removed item, so removing needs care. Many Rust programs use this design for graphs, games and editors.

### Exercise

What does this print, and why? `let a = Rc::new(5); let b = Rc::clone(&a); let w = Rc::downgrade(&a); drop(a); print w.upgrade().is_some(); drop(b); print w.upgrade().is_some();`

### Solution

```rust
use std::rc::Rc;

fn main() {
    let a = Rc::new(5);
    let b = Rc::clone(&a);
    let w = Rc::downgrade(&a);
    drop(a);
    println!("{}", w.upgrade().is_some());
    drop(b);
    println!("{}", w.upgrade().is_some());
}
```

Output:
```text
true
false
```

After `drop(a)`, `b` still owns the value. After `drop(b)` there is no owner, so the value is dropped, and the weak pointer finds nothing.

### Key points

- `Rc<T>` gives a value several owners in one thread and drops it with the last one.
- `Rc::clone` adds one to a counter and copies no data.
- Cycles of `Rc` leak, so pointers back to an owner should be `Weak`.
- Indexes into one `Vec` are often simpler than a graph of `Rc` values.

### Questions

Question: What is the difference between Rc and Arc?
Answer: Both count owners and drop the value with the last one. Rc uses a plain counter and is limited to one thread. Arc uses atomic operations, so it can be shared between threads, at a slightly higher cost for each clone and drop.

Question: How can safe Rust leak memory?
Answer: Two Rc values that own each other never reach a count of zero, so neither is dropped. Use Weak for one direction. You can also leak on purpose with mem::forget or Box::leak. Leaks waste memory but do not cause undefined behavior.

Question: How would you store a graph in Rust?
Answer: Usually as one Vec of nodes, with edges stored as indexes. There is a single owner, borrowing is simple and the data is compact. Rc with RefCell and Weak also works, but it is harder to use and has a cost at run time.

## Cell, RefCell and choosing a pointer
The borrowing rule says: a shared reference cannot change anything. Most of the time that is what you want. Sometimes it is too strict. A method that only answers a question wants to remember the answer in a cache. From outside nothing changes, so `&self` is the honest signature, but inside something is written.

Types that allow changes through a shared reference have **interior mutability**. The rules are not switched off. They are kept in another way.

### Cell

`Cell<T>` lets you replace the whole value and never gives out a reference to the inside. So no reference can become wrong.

```rust
use std::cell::Cell;

struct Page {
    title: String,
    views: Cell<u32>,
}

impl Page {
    fn show(&self) -> String {
        self.views.set(self.views.get() + 1);
        format!("{} ({})", self.title, self.views.get())
    }
}

fn main() {
    let page = Page { title: "Home".into(), views: Cell::new(0) };
    page.show();
    println!("{}", page.show());
}
```

Output:
```text
Home (2)
```

`get` works for `Copy` types. For others there are `take` and `replace`. `Cell` has no cost at run time.

### RefCell

`RefCell<T>` can lend a reference to the inside, and it checks the borrowing rules **while the program runs**. It counts how many borrows are active.

```rust
use std::cell::RefCell;
use std::collections::HashMap;

struct Prices {
    cache: RefCell<HashMap<String, usize>>,
    lookups: RefCell<u32>,
}

impl Prices {
    fn price(&self, name: &str) -> usize {
        if let Some(found) = self.cache.borrow().get(name) {
            return *found;
        }
        *self.lookups.borrow_mut() += 1;
        let price = name.len() * 10; // stands for a slow request
        self.cache.borrow_mut().insert(name.to_string(), price);
        price
    }
}

fn main() {
    let prices = Prices {
        cache: RefCell::new(HashMap::new()),
        lookups: RefCell::new(0),
    };
    println!("{} {}", prices.price("tea"), prices.price("tea"));
    println!("{} lookup", prices.lookups.borrow());
}
```

Output:
```text
30 30
1 lookup
```

`borrow()` gives a guard for reading, and `borrow_mut()` a guard for changing. The borrow ends when the guard is dropped. If you break the rule, the program panics:

```rust
use std::cell::RefCell;

fn main() {
    let list = RefCell::new(vec![1]);
    let reading = list.borrow();
    println!("{}", list.try_borrow_mut().is_err());
    drop(reading);
    list.borrow_mut().push(2);
    println!("{:?}", list.borrow());
}
```

Output:
```text
true
[1, 2]
```

With `borrow_mut()` in place of `try_borrow_mut()`, the third line would panic with an "already borrowed" message. So a mistake that the compiler normally finds shows up only at run time. Keep the borrows short, and do not call unknown code, such as a callback, while a guard is alive.

### Rc and RefCell together

`Rc` gives several owners, and `RefCell` gives changes. Together, `Rc<RefCell<T>>` is a value that several parts share and change, within one thread.

```rust
use std::cell::RefCell;
use std::rc::Rc;

fn main() {
    let log = Rc::new(RefCell::new(Vec::new()));
    let writer = Rc::clone(&log);
    let on_click = move |name: &str| writer.borrow_mut().push(name.to_string());
    on_click("save");
    on_click("close");
    println!("{:?}", log.borrow());
}
```

Output:
```text
["save", "close"]
```

This is right for callbacks and some graphs. If it is everywhere in your program, you have rebuilt a language where everybody changes everything. Look for one clear owner first.

### OnceCell and LazyLock

`OnceCell<T>` is written once and then only read. It is good for values that are calculated on first use. For global values that several threads use, there are `OnceLock` and `LazyLock`:

```rust
use std::sync::LazyLock;

static LIMITS: LazyLock<Vec<u32>> = LazyLock::new(|| {
    println!("built once");
    vec![10, 100]
});

fn main() {
    println!("start");
    println!("{} {}", LIMITS[0], LIMITS[1]);
}
```

Output:
```text
start
built once
10 100
```

### Cow: borrow if you can, own if you must

`Cow<str>` holds either a borrowed text or an owned `String`. It is useful when a function returns its input unchanged most of the time.

```rust
use std::borrow::Cow;

fn clean(name: &str) -> Cow<'_, str> {
    if name.contains(' ') {
        Cow::Owned(name.replace(' ', "_"))
    } else {
        Cow::Borrowed(name)
    }
}

fn main() {
    for name in ["report", "my report"] {
        let kind = matches!(clean(name), Cow::Borrowed(_));
        println!("{} borrowed: {kind}", clean(name));
    }
}
```

Output:
```text
report borrowed: true
my_report borrowed: false
```

Only the second name costs an allocation.

### Which one?

| Need | Type |
|---|---|
| one owner, on the heap | `Box<T>` |
| several owners, one thread | `Rc<T>` |
| several owners, many threads | `Arc<T>` |
| pointer back without ownership | `Weak<T>` |
| change a small value through `&` | `Cell<T>` |
| change any value through `&`, one thread | `RefCell<T>` |
| the same with threads | `Mutex<T>`, `RwLock<T>`, atomics |
| set once, then read | `OnceCell<T>`, `OnceLock<T>`, `LazyLock<T>` |
| maybe borrowed, maybe owned | `Cow<'_, T>` |

Read the nested types from outside to inside. `Rc<RefCell<Vec<T>>>` is a list that can change, with several owners. `RefCell<Vec<Rc<T>>>` is a list that can change, whose items may also be owned elsewhere.

### Exercise

A `Counter` is shared by two buttons. Each press calls `press(&self)`. Write it with `Rc` and `Cell`, press the first button twice and the second once, and print the total.

### Solution

```rust
use std::cell::Cell;
use std::rc::Rc;

struct Button {
    counter: Rc<Cell<u32>>,
}

impl Button {
    fn press(&self) {
        self.counter.set(self.counter.get() + 1);
    }
}

fn main() {
    let counter = Rc::new(Cell::new(0));
    let first = Button { counter: Rc::clone(&counter) };
    let second = Button { counter: Rc::clone(&counter) };
    first.press();
    first.press();
    second.press();
    println!("{}", counter.get());
}
```

Output:
```text
3
```

A number is `Copy`, so `Cell` is enough. It cannot panic as `RefCell` can.

### Key points

- Interior mutability allows changes through a shared reference while the rules are kept in another way.
- `Cell` replaces whole values and costs nothing. `RefCell` checks borrows at run time and panics on a conflict.
- `Rc<RefCell<T>>` is shared, changeable data for one thread, and a sign to check the design if it is everywhere.
- `Cow` avoids a copy when the input is usually returned unchanged.

### Questions

Question: What does RefCell change about the borrowing rules, and what is the risk?
Answer: The rules stay the same, but they are checked while the program runs. If you borrow mutably while another borrow is active, it panics. So a mistake that the compiler would find shows up later, maybe in production. Keep borrows short to avoid it.

Question: When do you choose Cell over RefCell?
Answer: When the value is small and Copy, such as a counter or a flag. Cell copies values in and out and never lends a reference, so it cannot panic and has no extra cost. RefCell is for larger values that you need to borrow.

Question: Why is Rc<RefCell<T>> not usable across threads, and what is the replacement?
Answer: Neither the counter of Rc nor the borrow counter of RefCell is atomic, so two threads could corrupt them. The compiler forbids it. The replacement is Arc<Mutex<T>> or Arc<RwLock<T>>.

Question: What problem does Cow solve?
Answer: A function that sometimes changes its input would have to return a new String every time. With Cow it returns the borrowed input when nothing changed and an owned value only when needed. That saves allocations and keeps one return type.
