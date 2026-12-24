---
title: Generics, traits and lifetimes
level: intermediate
---

## Generic functions and types
A function that finds the largest number in a list of `i32` looks exactly like the one for `f64` or `char`. Copying it for every type means repairing every bug many times. A **generic** function has a placeholder for the type.

```rust
fn largest<T: PartialOrd + Copy>(items: &[T]) -> Option<T> {
    let mut best = *items.first()?;
    for &item in items {
        if item > best {
            best = item;
        }
    }
    Some(best)
}

fn main() {
    println!("{:?}", largest(&[3, 9, 4]));
    println!("{:?}", largest(&[2.5, 0.5]));
    println!("{:?}", largest(&['x', 'b']));
}
```

Output:
```text
Some(9)
Some(2.5)
Some('x')
```

`<T>` declares the placeholder. After the colon stand the **trait bounds**: what the type must be able to do. `PartialOrd` allows `>`, and `Copy` allows us to copy an item out of the slice. Without the bounds, the compiler refuses the body, because not every type can be compared. So a generic function is checked once, when you write it, and not only when somebody uses it with a bad type.

Usually Rust finds `T` from the arguments. If it cannot, you say it with the **turbofish** `::<>`:

```rust
fn main() {
    let a = "5".parse::<u8>().unwrap();
    let b: u8 = "6".parse().unwrap();
    let list = Vec::<u8>::from([a, b]);
    println!("{list:?} {}", std::mem::size_of::<u64>());
}
```

Output:
```text
[5, 6] 8
```

### Generic types

Structs and enums can have type parameters as well. You already use `Vec<T>`, `Option<T>` and `Result<T, E>`.

```rust
#[derive(Debug)]
struct Pair<A, B> {
    left: A,
    right: B,
}

impl<A, B> Pair<A, B> {
    fn swap(self) -> Pair<B, A> {
        Pair { left: self.right, right: self.left }
    }
}

impl Pair<f64, f64> {
    fn sum(&self) -> f64 {
        self.left + self.right
    }
}

fn main() {
    println!("{:?}", Pair { left: 1, right: "one" }.swap());
    println!("{}", Pair { left: 1.5, right: 2.0 }.sum());
}
```

Output:
```text
Pair { left: "one", right: 1 }
3.5
```

`impl<A, B> Pair<A, B>` holds methods for every pair. The first `<A, B>` declares the names, and the second uses them. `impl Pair<f64, f64>` holds methods for one special case only.

### Where clauses

When there are many bounds, move them behind the signature:

```rust
use std::collections::HashMap;
use std::hash::Hash;

fn count_all<I, T>(items: I) -> HashMap<T, usize>
where
    I: IntoIterator<Item = T>,
    T: Eq + Hash,
{
    let mut counts = HashMap::new();
    for item in items {
        *counts.entry(item).or_insert(0) += 1;
    }
    counts
}

fn main() {
    let counts = count_all("banana".chars());
    println!("{} {}", counts[&'a'], counts[&'n']);
}
```

Output:
```text
3 2
```

`IntoIterator<Item = T>` means "anything that you can loop over, with items of type `T`".

### impl Trait

For simple cases there is a shorter form. `fn show(item: impl Display)` is a generic function whose type parameter has no name. As a result type, `impl Trait` means "one certain type that implements this trait, and I do not tell you which". That is useful for closures and iterators, whose types are long or have no name at all.

```rust
fn evens(limit: u32) -> impl Iterator<Item = u32> {
    (0..limit).filter(|n| n % 2 == 0)
}

fn main() {
    println!("{:?}", evens(7).collect::<Vec<_>>());
}
```

Output:
```text
[0, 2, 4, 6]
```

All paths of the function must return the same hidden type.

### What generics cost

The compiler makes a separate copy of the function for each type that is used. This is called **monomorphization**. The machine code is the same as if you had written each version by hand, so there is no cost at run time. You pay with longer builds and a larger program. If a large generic function is used with many types, move the part that does not depend on `T` into a normal function.

### Const generics

A parameter can also be a number. That is how one function handles arrays of all lengths:

```rust
fn total<const N: usize>(row: [u32; N]) -> u32 {
    println!("{N} values");
    row.iter().sum()
}

fn main() {
    println!("{}", total([1, 2, 3]));
}
```

Output:
```text
3 values
6
```

### Exercise

Write a struct `Stack<T>` around a `Vec<T>` with `new`, `push`, `pop` and `peek`. `peek` returns `Option<&T>`. Then use it with texts.

### Solution

```rust
struct Stack<T> {
    items: Vec<T>,
}

impl<T> Stack<T> {
    fn new() -> Self {
        Self { items: Vec::new() }
    }
    fn push(&mut self, item: T) {
        self.items.push(item);
    }
    fn pop(&mut self) -> Option<T> {
        self.items.pop()
    }
    fn peek(&self) -> Option<&T> {
        self.items.last()
    }
}

fn main() {
    let mut plates = Stack::new();
    plates.push("small");
    plates.push("large");
    println!("{:?}", plates.peek());
    println!("{:?} {:?}", plates.pop(), plates.pop());
}
```

Output:
```text
Some("large")
Some("large") Some("small")
```

No bounds are needed, because the stack never compares or copies its items. Ask only for what you use.

### Key points

- A type parameter with trait bounds lets one function serve many types, checked when it is written.
- The compiler makes one copy per type, so generics have no cost at run time but increase build time and size.
- The turbofish `::<T>` states a type that cannot be found.
- `impl Trait` as a result hides one concrete type.

### Questions

Question: What is monomorphization?
Answer: The compiler creates a separate version of a generic function or type for each set of concrete types. Calls are direct and can be inlined, so the code is as fast as a version written by hand. The price is longer compile time and more machine code.

Question: Why does a generic function that uses > need a trait bound?
Answer: Rust checks the body for all possible types when the function is written. Without PartialOrd, a type might have no comparison, so the compiler refuses. The bound is also documentation for the caller.

Question: What does impl Trait mean as a parameter and as a return type?
Answer: As a parameter it is a short form of a generic with that bound, and the caller chooses the type. As a return type, the function chooses one concrete type and hides its name. It is not a trait object, so there is no indirect call.

## Traits: shared behavior
Invoices, books and users are different types, but a report wants to print one line for each of them. A **trait** describes behavior: a set of methods that a type promises to have. It is similar to an interface in other languages.

```rust
trait Summary {
    fn title(&self) -> String;

    fn line(&self) -> String {
        format!("* {}", self.title())
    }
}

struct Book {
    name: String,
}

struct Invoice {
    number: u32,
    cents: u32,
}

impl Summary for Book {
    fn title(&self) -> String {
        self.name.clone()
    }
}

impl Summary for Invoice {
    fn title(&self) -> String {
        format!("invoice {}", self.number)
    }
    fn line(&self) -> String {
        format!("$ {} for {}", self.title(), self.cents / 100)
    }
}

fn print_all<T: Summary>(items: &[T]) {
    for item in items {
        println!("{}", item.line());
    }
}

fn main() {
    print_all(&[Book { name: "Maps".into() }]);
    print_all(&[Invoice { number: 7, cents: 900 }]);
}
```

Output:
```text
* Maps
$ invoice 7 for 9
```

`title` has no body, so each type must write it. `line` has a **default** body, which a type may replace. `impl Summary for Book` connects the two. A type gets a trait only through such a block. Having a method with the right name is not enough.

In `print_all`, all items of one call have the same type `T`. For a list that mixes books and invoices you need trait objects, `Box<dyn Summary>`. They have their own lesson in the advanced part.

### A trait must be in scope

You can call a trait's methods only where the trait is imported. If the compiler says "no method named `write_all` found" and adds "trait `Write` which provides it is implemented but not in scope", add the `use` line that it suggests.

### Who may implement what

You may write `impl Trait for Type` only if the trait or the type belongs to your crate. This is the **orphan rule**. Without it, two libraries could both define how a `Vec` is displayed, and nobody could decide which one is right.

The way around is a newtype: wrap the foreign type in your own struct.

```rust
use std::fmt;

struct Tags(Vec<String>);

impl fmt::Display for Tags {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "[{}]", self.0.join(", "))
    }
}

fn main() {
    let tags = Tags(vec!["new".into(), "red".into()]);
    println!("{tags}");
}
```

Output:
```text
[new, red]
```

### Traits for existing types

If the trait is yours, you can give it even to types from the standard library. Such **extension traits** add methods to `str` or `Vec`:

```rust
trait Shorten {
    fn shorten(&self, limit: usize) -> String;
}

impl Shorten for str {
    fn shorten(&self, limit: usize) -> String {
        if self.chars().count() <= limit {
            return self.to_string();
        }
        let start: String = self.chars().take(limit).collect();
        format!("{start}...")
    }
}

fn main() {
    println!("{}", "a long description".shorten(6));
    println!("{}", "short".shorten(6));
}
```

Output:
```text
a long...
short
```

### Associated functions, types and constants

A trait can also contain functions without `self`, constants and types that each implementation fills in.

```rust
trait Storage {
    const NAME: &'static str;
    type Key;

    fn empty() -> Self;
    fn save(&mut self, text: &str) -> Self::Key;
}

struct Memory(Vec<String>);

impl Storage for Memory {
    const NAME: &'static str = "memory";
    type Key = usize;

    fn empty() -> Self {
        Memory(Vec::new())
    }
    fn save(&mut self, text: &str) -> usize {
        self.0.push(text.to_string());
        self.0.len() - 1
    }
}

fn main() {
    let mut store = Memory::empty();
    store.save("a");
    println!("{} {}", Memory::NAME, store.save("b"));
}
```

Output:
```text
memory 1
```

An **associated type** such as `Key` is chosen once per implementation. A type parameter, as in `From<T>`, allows many implementations for one type. `Iterator` has the associated type `Item`, because a certain iterator always gives one kind of item.

### Traits that need other traits

`trait Report: Display { }` says that only types with `Display` can implement `Report`. `Display` is then a **supertrait**, and the methods of `Report` can use it.

A **blanket implementation** covers all types with a certain ability: `impl<T: Display> Shout for T { ... }`. The standard library uses this. Every type with `Display` automatically has `to_string`, because of a blanket `impl<T: Display> ToString for T`.

### The same method name twice

If two traits give a type the same method name, a plain call is ambiguous. Then write the full form: `Summary::line(&book)` or `<Book as Summary>::line(&book)`. A method in the type's own `impl` block wins over trait methods.

### Exercise

Define a trait `Area` with `fn area(&self) -> f64` and a default method `is_larger_than(&self, other: &impl Area) -> bool`. Implement it for `Square(f64)` and `Circle(f64)`. Is a square with side 2 larger than a circle with radius 1?

### Solution

```rust
trait Area {
    fn area(&self) -> f64;
    fn is_larger_than(&self, other: &impl Area) -> bool {
        self.area() > other.area()
    }
}

struct Square(f64);
struct Circle(f64);

impl Area for Square {
    fn area(&self) -> f64 {
        self.0 * self.0
    }
}

impl Area for Circle {
    fn area(&self) -> f64 {
        std::f64::consts::PI * self.0 * self.0
    }
}

fn main() {
    println!("{}", Square(2.0).is_larger_than(&Circle(1.0)));
}
```

Output:
```text
true
```

4 is larger than about 3.14. The default method works for every pair of types that implement the trait.

### Key points

- A trait lists methods that a type promises, and it can contain default bodies.
- A type implements a trait explicitly with `impl Trait for Type`.
- The orphan rule: the trait or the type must be from your crate, and a newtype gets around it.
- An associated type is fixed per implementation, and a type parameter allows several implementations.

### Questions

Question: What is the orphan rule, and why does it exist?
Answer: You may implement a trait for a type only if at least one of them is defined in your crate. Otherwise two crates could implement the same trait for the same type in different ways, and adding a dependency could break a program. A newtype wrapper is the usual way around it.

Question: How do Rust traits differ from interfaces in Java?
Answer: A trait can be implemented for a type later and for types that you did not write, as long as the orphan rule holds. It can have constants, associated types and blanket implementations. Calls through generics are resolved at compile time, and dynamic calls happen only when you ask for them with dyn.

Question: When do you use an associated type and when a generic parameter in a trait?
Answer: Use an associated type when each implementing type has exactly one sensible choice, such as the Item of an iterator. Use a parameter when a type may implement the trait several times, such as From<i32> and From<&str>.

Question: Why does calling to_string work on your type after you implement Display?
Answer: The standard library has a blanket implementation of ToString for every type that implements Display. So you implement Display, and to_string and format! work without more code.

## Standard traits you use every day
Much of Rust works through a small set of traits from the standard library. `==`, `+`, `{}`, `for` and `?` all call trait methods. If your type implements the right ones, it behaves like a built-in type.

### Traits that derive can write

```rust
use std::collections::HashSet;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
enum Size {
    Small,
    Large,
}

#[derive(Debug, Clone, Default, PartialEq)]
struct Order {
    id: u32,
    note: String,
    paid: bool,
}

fn main() {
    println!("{}", Size::Small < Size::Large);
    println!("{:?}", [Size::Large, Size::Small].iter().min());
    println!("{}", HashSet::from([Size::Small, Size::Small]).len());
    let order = Order { id: 7, ..Default::default() };
    println!("{order:?} {}", order == order.clone());
}
```

Output:
```text
true
Some(Small)
1
Order { id: 7, note: "", paid: false } true
```

| Trait | Gives you |
|---|---|
| `Debug` | `{:?}` |
| `Clone` | an explicit copy with `clone()` |
| `Copy` | silent copies on assignment, for small plain data |
| `PartialEq`, `Eq` | `==`; `Eq` adds that every value equals itself |
| `Hash` | keys in `HashMap` and `HashSet` |
| `PartialOrd`, `Ord` | `<`, sorting, `min`, `max` |
| `Default` | a start value with `T::default()` |

A derived order compares fields from top to bottom, and variants of an enum in the order in which they are written. A derive needs the same trait on all fields. If your struct has an `f64`, you cannot derive `Eq`, `Ord` or `Hash`.

### Display

`Display` is the text for users. It is never derived, because the compiler cannot know what users should see. You saw it in the lessons on errors and newtypes. If you honor the width that the caller asked for, use `f.pad(...)`.

### From and Into

`From` describes a conversion that always works. Implement `From`, and you get `Into` for free.

```rust
#[derive(Debug)]
struct Celsius(f64);
struct Fahrenheit(f64);

impl From<Fahrenheit> for Celsius {
    fn from(value: Fahrenheit) -> Self {
        Celsius((value.0 - 32.0) / 1.8)
    }
}

fn greet(name: impl Into<String>) -> String {
    let mut text: String = name.into();
    text.push('!');
    text
}

fn main() {
    let warm: Celsius = Fahrenheit(212.0).into();
    println!("{warm:?} {:?}", Celsius::from(Fahrenheit(32.0)));
    println!("{} {}", greet("Bo"), greet(String::from("Mia")));
}
```

Output:
```text
Celsius(100.0) Celsius(0.0)
Bo! Mia!
```

A parameter `impl Into<String>` is friendly to callers: a `&str` is converted, and a `String` is moved without a copy. For conversions that can fail, implement `TryFrom`, which returns a `Result`. For parsing text, implement `FromStr`, and `"...".parse()` works with your type.

### AsRef, Borrow and Deref

`AsRef<T>` means "I can give you a `&T` cheaply". File functions take `impl AsRef<Path>`, so you can pass a `&str`, a `String` or a `PathBuf`. `Deref` is the trait behind the star operator. It belongs to smart pointers and has its own lesson.

### Operators

Each operator belongs to a trait in `std::ops`:

```rust
use std::ops::{Add, AddAssign, Index, Neg};

#[derive(Debug, Clone, Copy, PartialEq)]
struct Point {
    x: i32,
    y: i32,
}

impl Add for Point {
    type Output = Point;
    fn add(self, other: Point) -> Point {
        Point { x: self.x + other.x, y: self.y + other.y }
    }
}

impl AddAssign for Point {
    fn add_assign(&mut self, other: Point) {
        *self = *self + other;
    }
}

impl Neg for Point {
    type Output = Point;
    fn neg(self) -> Point {
        Point { x: -self.x, y: -self.y }
    }
}

struct Path(Vec<Point>);

impl Index<usize> for Path {
    type Output = Point;
    fn index(&self, position: usize) -> &Point {
        &self.0[position]
    }
}

fn main() {
    let mut p = Point { x: 1, y: 2 } + Point { x: 3, y: 3 };
    p += Point { x: 1, y: 0 };
    let path = Path(vec![p, -p]);
    println!("{:?} {:?}", path[0], path[1]);
}
```

Output:
```text
Point { x: 5, y: 5 } Point { x: -5, y: -5 }
```

Implement an operator only when its meaning is obvious. Adding points is clear. Adding users is not.

### Ordering by hand

To sort by several fields, chain comparisons with `then_with`:

```rust
use std::cmp::Reverse;

fn main() {
    let mut team = vec![("Lin", 30), ("Ada", 41), ("Bo", 30)];
    team.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
    println!("{team:?}");
    team.sort_by_key(|(name, age)| (*age, Reverse(name.len())));
    println!("{team:?}");
}
```

Output:
```text
[("Ada", 41), ("Bo", 30), ("Lin", 30)]
[("Lin", 30), ("Bo", 30), ("Ada", 41)]
```

`Reverse` turns the order of one part around.

> `Hash` and `Eq` must agree: equal values need equal hashes. If you write `PartialEq` by hand, for example to ignore upper and lower case, write `Hash` by hand as well. Otherwise a `HashMap` will lose entries.

### Exercise

Implement `FromStr` for a struct `Rgb { r, g, b }` of `u8`, so that `"255,128,0".parse::<Rgb>()` works. Use `String` as the error type, and return an error if there are not three parts.

### Solution

```rust
use std::str::FromStr;

#[derive(Debug)]
struct Rgb {
    r: u8,
    g: u8,
    b: u8,
}

impl FromStr for Rgb {
    type Err = String;

    fn from_str(text: &str) -> Result<Self, String> {
        let parts: Result<Vec<u8>, _> =
            text.split(',').map(|p| p.trim().parse::<u8>()).collect();
        match parts.map_err(|e| e.to_string())?[..] {
            [r, g, b] => Ok(Rgb { r, g, b }),
            _ => Err("expected three numbers".to_string()),
        }
    }
}

fn main() {
    println!("{:?}", "255,128,0".parse::<Rgb>());
    println!("{:?}", "1,2".parse::<Rgb>());
    println!("{:?}", "1,2,300".parse::<Rgb>());
}
```

Output:
```text
Ok(Rgb { r: 255, g: 128, b: 0 })
Err("expected three numbers")
Err("number too large to fit in target type")
```

`collect` can gather into a `Result`: it stops at the first error. The slice pattern `[r, g, b]` fits only three items.

### Key points

- `derive` writes `Debug`, `Clone`, `Copy`, `PartialEq`, `Eq`, `Hash`, `PartialOrd`, `Ord` and `Default`.
- Implement `From`, and `Into` and the conversion in `?` come for free. Use `TryFrom` or `FromStr` when it can fail.
- Operators are traits from `std::ops`, to be used only where the meaning is obvious.
- `Hash` and `Eq` must agree.

### Questions

Question: What is the difference between Clone and Copy?
Answer: Copy means that a plain copy of the bytes is a valid second value, and it happens silently on assignment. Clone is an explicit call that may do anything, such as allocating memory. Every Copy type is also Clone, but a type that owns a resource can only be Clone.

Question: What is the difference between PartialEq and Eq?
Answer: PartialEq gives ==. Eq adds the promise that every value equals itself. Floats do not keep this promise, since NaN is not equal to NaN, so they have only PartialEq. HashMap keys need Eq.

Question: Should you implement From or Into?
Answer: Implement From. The standard library then provides Into automatically through a blanket implementation. In function parameters, impl Into<T> is the more flexible bound.

Question: Why can you not derive Display?
Answer: Debug output can follow the structure of the type, so the compiler can write it. Display is meant for users, and only the author knows the right text, so it must be written by hand.

## Lifetimes describe how long references live
You have used references for a while, and the compiler always knew when they were valid. Sometimes it cannot know by itself, and then it asks for a **lifetime**.

```rust
fn longest(x: &str, y: &str) -> &str {
    if x.len() >= y.len() { x } else { y }
}
```

This does not compile: "missing lifetime specifier". The result is a borrow, but from which argument? The caller must know, because it decides how long the arguments have to stay alive. The compiler looks only at signatures, never into the body of the function that you call. So the signature must say it:

```rust
fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
    if x.len() >= y.len() { x } else { y }
}

fn main() {
    let first = String::from("lamp");
    let result;
    {
        let second = String::from("pen");
        result = longest(&first, &second).to_string();
    }
    println!("{result}");
}
```

Output:
```text
lamp
```

Read `'a` as a name for a stretch of the program. The signature says: there is some stretch `'a` in which both inputs are valid, and the result is valid in the same stretch. In practice, the result may be used only while **both** inputs are alive. If you remove `.to_string()`, the example fails, because `second` is dropped before the last use of `result`:

```text
error[E0597]: `second` does not live long enough
```

A lifetime never makes a value live longer. It only describes what is already so, and the compiler checks callers against it.

### Different lifetimes

If the result comes from only one argument, say so. The caller then has more freedom:

```rust
fn after<'a>(text: &'a str, marker: &str) -> &'a str {
    match text.find(marker) {
        Some(at) => &text[at + marker.len()..],
        None => "",
    }
}

fn main() {
    let line = String::from("total=42");
    let value = {
        let marker = String::from("=");
        after(&line, &marker)
    };
    println!("{value}");
}
```

Output:
```text
42
```

`marker` is gone before `value` is used, and this is fine, because the signature ties the result only to `text`.

### Elision: why you rarely write them

The compiler fills in lifetimes with three simple rules:

1. Each reference in the parameters gets its own lifetime.
2. If there is exactly one, the result gets the same.
3. If one of the parameters is `&self` or `&mut self`, the result gets the lifetime of `self`.

So `fn first_word(text: &str) -> &str` needs nothing. Only if no rule gives an answer, you must write it. Rule 3 can be too strict: if a method returns something that comes from another parameter, write the lifetimes by hand.

### Structs that hold references

```rust
struct Parser<'a> {
    text: &'a str,
}

impl<'a> Parser<'a> {
    fn next_word(&mut self) -> Option<&'a str> {
        let rest = self.text.trim_start();
        if rest.is_empty() {
            return None;
        }
        let end = rest.find(' ').unwrap_or(rest.len());
        let (word, tail) = rest.split_at(end);
        self.text = tail;
        Some(word)
    }
}

fn main() {
    let line = String::from("order 42 shipped");
    let mut parser = Parser { text: &line };
    let first = parser.next_word();
    let second = parser.next_word();
    println!("{first:?} {second:?}");
}
```

Output:
```text
Some("order") Some("42")
```

`Parser<'a>` cannot outlive the text that it points into. Look at the result of `next_word`. It is `&'a str`, the lifetime of the text. If it were `&str`, rule 3 would tie it to `&mut self`. Then `first` would keep the parser borrowed, and the second call would fail.

Such structs are good for short work, such as parsing. For data that lives long, let the struct own a `String`. Newcomers often reach for a reference in a struct to save a copy, and then lifetimes spread through the whole program.

### 'static

`&'static str` is a reference that is valid for the whole program, like a text literal.

As a **bound**, `T: 'static` means something else: the type contains no borrowed data with a shorter life. A `String` satisfies it, because it owns everything. Threads ask for this bound. When the compiler demands `'static`, the answer is nearly always to pass owned data, and not to look for a way to make a reference live forever.

### Exercise

Write `common_start<'a>(a: &'a str, b: &str) -> &'a str` that returns the common beginning of two texts as a part of `a`. For `"concert"` and `"concrete"` the result is `"conc"`.

### Solution

```rust
fn common_start<'a>(a: &'a str, b: &str) -> &'a str {
    let mut end = 0;
    for ((position, x), y) in a.char_indices().zip(b.chars()) {
        if x != y {
            break;
        }
        end = position + x.len_utf8();
    }
    &a[..end]
}

fn main() {
    println!("{}", common_start("concert", "concrete"));
    println!("[{}]", common_start("tea", "milk"));
}
```

Output:
```text
conc
[]
```

The result borrows only from `a`, so `b` has its own, unnamed lifetime. `len_utf8` keeps the cut at the border of a character.

### Key points

- A lifetime names how long a reference is valid and connects outputs to inputs in a signature.
- It describes and never extends the life of a value.
- Three elision rules fill in most lifetimes.
- A struct with a reference needs a lifetime parameter, and owning the data is often simpler.
- `T: 'static` means that the type borrows nothing short-lived.

### Questions

Question: Does adding a lifetime annotation make a value live longer?
Answer: No. It only describes how references are related, for example that a result is valid no longer than the input that it came from. The compiler uses it to reject callers that would keep a reference too long.

Question: Why does the compiler not work out the lifetimes from the function body?
Answer: The signature is the contract between a function and its callers. If lifetimes came from the body, a small change inside could break code far away, and each call would need an analysis of the whole program. With explicit signatures, each function is checked on its own.

Question: What does the bound T: 'static mean? Does the value have to live forever?
Answer: It means that the type holds no references that could end early, so it is safe to keep the value as long as you like. Owned types such as String and Vec<u32> satisfy it, and they can still be dropped at any time.

Question: When should a struct hold a &str and when a String?
Answer: Hold a &str when the struct is a short-lived view, such as a parser over a text that clearly lives longer. Hold a String when the struct is stored, sent to a thread or returned far up. Owning costs an allocation and saves a lot of complexity.

## Choose good function and type designs
You now know structs, enums, traits, generics and lifetimes. This lesson is about putting them together so that code is easy to use and hard to use wrongly. Interviewers often ask for exactly this under the name "API design".

### Make wrong states impossible

Look at this struct for a file upload:

```rust
struct Upload {
    started: bool,
    finished: bool,
    error: Option<String>,
    url: Option<String>,
}
```

What does it mean if `finished` is true, `url` is `None` and `error` is `None`? Every function has to think about combinations that should not exist. With an enum there are no such combinations:

```rust
enum Upload {
    Waiting,
    Running { percent: u8 },
    Done { url: String },
    Failed { reason: String },
}

fn status(upload: &Upload) -> String {
    match upload {
        Upload::Waiting => "waiting".into(),
        Upload::Running { percent } => format!("{percent}%"),
        Upload::Done { url } => format!("see {url}"),
        Upload::Failed { reason } => format!("failed: {reason}"),
    }
}

fn main() {
    println!("{}", status(&Upload::Running { percent: 40 }));
    println!("{}", status(&Upload::Done { url: "/f/1".into() }));
}
```

Output:
```text
40%
see /f/1
```

The rule in short: if two fields are only valid in certain combinations, they want to be an enum.

### Parse, then trust

Check data once, at the border of the program, and turn it into a type that can only hold valid values. After that, no function needs to check again.

```rust
#[derive(Debug, Clone, PartialEq)]
struct Email(String);

impl Email {
    fn parse(text: &str) -> Result<Email, String> {
        let text = text.trim().to_lowercase();
        match text.split_once('@') {
            Some((user, host)) if !user.is_empty() && host.contains('.') => {
                Ok(Email(text))
            }
            _ => Err(format!("not an email: {text}")),
        }
    }

    fn as_str(&self) -> &str {
        &self.0
    }
}

fn send_welcome(to: &Email) -> String {
    format!("mail to {}", to.as_str())
}

fn main() {
    let email = Email::parse(" Ada@Example.com ").unwrap();
    println!("{}", send_welcome(&email));
    println!("{:?}", Email::parse("nobody"));
}
```

Output:
```text
mail to ada@example.com
Err("not an email: nobody")
```

`send_welcome` cannot be called with an unchecked text. In a real project, `Email` is in its own module, so its field is private and `parse` is the only way in.

### Parameters

| You need to | Take |
|---|---|
| read text | `&str` |
| read a list | `&[T]` |
| read a file path | `impl AsRef<Path>` |
| keep text | `String`, or `impl Into<String>` |
| go through items once | `impl IntoIterator<Item = T>` |
| read a small number or enum | the value itself |

Avoid `bool` parameters when a call gets hard to read. `resize(image, true, false)` says nothing. An enum such as `Fit::Crop` explains itself.

If a function would `clone` its borrowed argument in any case, take the owned value. The caller then decides whether a copy is needed.

### Results

- Return owned values from functions that create something, and `&T` or `&str` from methods that look inside `self`.
- Return `Option` for "may be absent" and `Result` for "may fail". Never use special values such as -1 or an empty text.
- Mark a result that must not be ignored with `#[must_use]`.

### Names

Rust has firm habits for method names, and readers rely on them:

| Prefix | Meaning | Example |
|---|---|---|
| `as_` | a cheap view, borrows | `as_str`, `as_bytes` |
| `to_` | makes a new value, may cost | `to_string`, `to_vec` |
| `into_` | consumes `self` | `into_iter`, `into_bytes` |
| `is_`, `has_` | gives a `bool` | `is_empty` |
| `with_` | a constructor or setter with a detail | `with_capacity` |
| `try_` | can fail or does not wait | `try_from`, `try_lock` |

Getters have no `get_`: the field `name` is read with `name()`.

### Generic or not

Start with concrete types. Make a function generic when a second type really appears. A signature with five type parameters is hard to read and slow to compile. Traits are useful at borders where you want to exchange a part, such as a clock or a store in tests.

### Exercise

Improve this signature and explain each change: `fn find(users: &Vec<User>, name: &String, exact: bool) -> i32`. It returns the position of a user, or -1.

### Solution

```rust
struct User {
    name: String,
}

enum Match {
    Exact,
    Prefix,
}

fn find(users: &[User], name: &str, how: Match) -> Option<usize> {
    users.iter().position(|user| match how {
        Match::Exact => user.name == name,
        Match::Prefix => user.name.starts_with(name),
    })
}

fn main() {
    let users = [User { name: "ada".into() }, User { name: "adam".into() }];
    println!("{:?}", find(&users, "adam", Match::Exact));
    println!("{:?}", find(&users, "ad", Match::Prefix));
    println!("{:?}", find(&users, "bo", Match::Prefix));
}
```

Output:
```text
Some(1)
Some(0)
None
```

A slice and a `&str` accept more kinds of input. The enum makes calls readable and leaves room for a third way. `Option<usize>` cannot be confused with a valid position, so nobody can use -1 as an index by accident.

### Key points

- Use an enum when fields are valid only in certain combinations.
- Turn raw input into checked types at the border, and trust the types inside.
- Take borrowed general types, return owned new values, and avoid special values.
- `as_`, `to_` and `into_` tell the reader about cost and ownership.

### Questions

Question: What does "make invalid states unrepresentable" mean in Rust?
Answer: You design types so that a wrong combination cannot be written down. An enum with data per state replaces several flags and optional fields. The compiler then rules out whole classes of bugs, and functions need fewer checks.

Question: What do the prefixes as_, to_ and into_ tell you about a method?
Answer: as_ gives a cheap borrowed view. to_ creates a new value and may allocate, and self stays usable. into_ consumes self and usually reuses its memory. The names tell the caller what happens to ownership and cost.

Question: Why is a newtype such as Email better than passing a String around?
Answer: The type proves that the value was checked, because the only way to create it is the parse function. Functions that take an Email need no checks of their own. The compiler also stops you from passing a name or a phone number by mistake.
