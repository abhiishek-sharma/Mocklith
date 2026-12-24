---
title: Trait objects, macros, unsafe and speed
level: advanced
---

## Generics or trait objects
A drawing program has circles, squares and texts in one list and wants to call `draw` on each. With generics, one list holds only one type. For a mix, Rust has **trait objects**, written `dyn Trait`.

```rust
trait Shape {
    fn area(&self) -> f64;
    fn name(&self) -> String {
        "shape".to_string()
    }
}

struct Square(f64);
struct Strip;

impl Shape for Square {
    fn area(&self) -> f64 {
        self.0 * self.0
    }
    fn name(&self) -> String {
        format!("square {}", self.0)
    }
}

impl Shape for Strip {
    fn area(&self) -> f64 {
        2.5
    }
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> =
        vec![Box::new(Square(3.0)), Box::new(Strip)];
    for shape in &shapes {
        println!("{} {}", shape.name(), shape.area());
    }
}
```

Output:
```text
square 3 9
shape 2.5
```

### What a trait object is

`dyn Shape` has no fixed size, because shapes differ. So you always hold it behind a pointer: `&dyn Shape`, `Box<dyn Shape>` or `Arc<dyn Shape>`. This pointer is a **fat pointer**. It has two parts: the address of the value, and the address of a **vtable**. The vtable is a list of the methods for this concrete type, plus its size and its `drop`.

```rust
use std::mem::size_of;

trait Shape {}

fn main() {
    let word = size_of::<usize>();
    println!("{}", size_of::<&u8>() / word);
    println!("{}", size_of::<&dyn Shape>() / word);
    println!("{} {}", size_of::<&str>() / word, size_of::<&[u8]>() / word);
}
```

Output:
```text
1
2
2 2
```

A call `shape.area()` reads the address from the vtable and jumps there. That is **dynamic dispatch**. With generics, the compiler knows the function at build time, which is **static dispatch**.

| Point | Generics, `impl Trait` | `dyn Trait` |
|---|---|---|
| decided | at compile time | at run time |
| mixed types in one list | no | yes |
| inlining | yes | usually not |
| program size | one copy per type | one copy |
| compile time | longer | shorter |

The indirect call costs a few nanoseconds at most. It matters only in very hot loops, mostly because the optimizer cannot look inside.

### Not every trait can be dyn

The compiler must be able to fill a vtable. A trait that allows this is called **dyn compatible** (older texts say "object safe"). These things break it:

- a method with its own type parameters, such as `fn add<T>(&self, item: T)`, because the vtable would need endless entries
- a method that returns `Self` or takes another `Self`, because the size is unknown. So `Clone` is not dyn compatible.
- a function without `self`
- `async fn` in the trait

If only one method causes the problem, exclude it with `where Self: Sized`. It can then not be called on the trait object, but the rest works.

```rust
trait Plugin {
    fn run(&self) -> String;
    fn repeat<const N: usize>(&self) -> [String; N]
    where
        Self: Sized,
    {
        std::array::from_fn(|_| self.run())
    }
}

struct Hello;

impl Plugin for Hello {
    fn run(&self) -> String {
        "hello".into()
    }
}

fn main() {
    let boxed: Box<dyn Plugin> = Box::new(Hello);
    println!("{} {:?}", boxed.run(), Hello.repeat::<2>());
}
```

Output:
```text
hello ["hello", "hello"]
```

### Bounds on trait objects

A `Box<dyn Error>` cannot be sent to another thread, because nothing says that the hidden type is `Send`. Write `Box<dyn Error + Send + Sync>`. If the trait object should be stored in a struct without a lifetime, the hidden type must not borrow; for `Box<dyn Trait>` that is the default. When it may borrow, write `Box<dyn Trait + 'a>`.

### Get the concrete type back

Usually you should not need it. If you do, the trait `Any` helps:

```rust
use std::any::Any;

fn describe(value: &dyn Any) -> String {
    if let Some(n) = value.downcast_ref::<i32>() {
        format!("number {n}")
    } else if let Some(s) = value.downcast_ref::<&str>() {
        format!("text {s}")
    } else {
        "something else".into()
    }
}

fn main() {
    println!("{} / {} / {}", describe(&5), describe(&"hi"), describe(&2.5));
}
```

Output:
```text
number 5 / text hi / something else
```

If you downcast often, the set of types is probably fixed. Then an enum is the better design.

### Choosing

1. The set of types is fixed and yours: use an **enum**. It is fast, and `match` checks that every case is handled.
2. One type per call, speed matters: use **generics**.
3. A mix at run time, plugins, callbacks, or a dependency that you want to swap: use **trait objects**.

### Exercise

A game has `Player` and `Monster`, both with `fn hit(&mut self, damage: u32) -> bool`, which says whether the target is defeated. Put both into one `Vec`, hit each with 5 and print the results. The player has 10 points, the monster has 4.

### Solution

```rust
trait Target {
    fn hit(&mut self, damage: u32) -> bool;
}

struct Player {
    points: u32,
}
struct Monster {
    points: u32,
}

impl Target for Player {
    fn hit(&mut self, damage: u32) -> bool {
        self.points = self.points.saturating_sub(damage);
        self.points == 0
    }
}

impl Target for Monster {
    fn hit(&mut self, damage: u32) -> bool {
        self.points = self.points.saturating_sub(damage);
        self.points == 0
    }
}

fn main() {
    let mut targets: Vec<Box<dyn Target>> =
        vec![Box::new(Player { points: 10 }), Box::new(Monster { points: 4 })];
    for target in &mut targets {
        println!("{}", target.hit(5));
    }
}
```

Output:
```text
false
true
```

`for target in &mut targets` gives `&mut Box<dyn Target>`, and the method call looks through both pointers.

### Key points

- A trait object is a fat pointer: one address for the data and one for the vtable.
- Generics decide at compile time and are fast. Trait objects decide at run time and allow mixed types.
- A trait is dyn compatible if its methods have no own type parameters and do not return `Self`.
- For a fixed set of types, an enum is usually best.

### Questions

Question: When would you choose a trait object over a generic parameter?
Answer: When one collection must hold different types, or when the type is chosen at run time, as with plugins or swappable services. It also keeps the program smaller and builds faster. The price is an indirect call that usually cannot be inlined.

Question: What is stored in a &dyn Trait?
Answer: Two pointers. One points at the value, and the other at a vtable with the addresses of the trait's methods for the concrete type, its size, its alignment and its drop function.

Question: Why is Clone not dyn compatible?
Answer: clone returns Self, whose size is not known behind a trait object, so the caller cannot reserve room for the result. A common way around is a method clone_box that returns Box<dyn Trait>.

Question: Enum or trait object for a fixed set of five message types?
Answer: An enum. The set is known, so match can check that each message is handled, there is no allocation per message, and data can be taken out directly. Trait objects are for sets that others can extend.

## Macros: code that writes code
`println!`, `vec!` and `#[derive(Debug)]` are macros. A macro runs during compilation. It takes a piece of source code and produces other source code. Use one when a function cannot do the job: for a varying number of arguments, for new syntax, or to write the same `impl` for many types.

### macro_rules!

```rust
macro_rules! hash_map {
    ($($key:expr => $value:expr),* $(,)?) => {{
        let mut map = std::collections::BTreeMap::new();
        $( map.insert($key, $value); )*
        map
    }};
}

fn main() {
    let prices = hash_map! {
        "tea" => 4,
        "rice" => 1 + 1,
    };
    println!("{prices:?}");
}
```

Output:
```text
{"rice": 2, "tea": 4}
```

The macro is like a `match` on source code. On the left is a pattern, on the right the code that replaces the call.

- `$key:expr` fits any expression and gives it the name `$key`.
- `$( ... ),*` means: this part, repeated any number of times, separated by commas.
- `$(,)?` allows one comma at the end.
- On the right, `$( ... )*` repeats once for each match.
- The outer braces belong to the macro, and the inner ones make a block, so that the result is one expression.

Common kinds of pieces are `expr` (an expression), `ident` (a name), `ty` (a type), `literal`, `pat` (a pattern), `block` and `tt` (any single token or bracketed group).

### Several rules

The rules are tried from top to bottom. A macro may call itself.

```rust
macro_rules! smallest {
    ($only:expr) => { $only };
    ($first:expr, $($rest:expr),+) => {{
        let a = $first;
        let b = smallest!($($rest),+);
        if a < b { a } else { b }
    }};
}

fn main() {
    let a = 10;
    println!("{}", smallest!(7, a, 3 + 1));
}
```

Output:
```text
4
```

The first `a` here is interesting. The macro has a variable `a`, and so does `main`. They do not get mixed up. Names that a macro creates are separate from names at the call. This is called **hygiene**.

Storing `$first` in a variable is also on purpose. If the macro wrote `$first` twice, an argument such as `next_id()` would run twice.

### Implement a trait for many types

This is the most common reason for a macro in ordinary projects:

```rust
trait Double {
    fn double(self) -> Self;
}

macro_rules! impl_double {
    ($($kind:ty)*) => {
        $( impl Double for $kind {
            fn double(self) -> Self {
                self + self
            }
        } )*
    };
}

impl_double!(u8 u32 i64 f64);

fn main() {
    println!("{} {}", 4u8.double(), 1.5f64.double());
}
```

Output:
```text
8 3
```

### Use macros in other modules

A macro must be defined before it is used in the file. To use it in other modules, put `#[macro_export]` before it, which places it at the root of the crate, or write `pub(crate) use hash_map;` after its definition. Inside an exported macro, refer to your own items with `$crate::path`, so that it also works in other crates.

### Procedural macros

The second kind is a function that receives tokens and returns tokens. It lives in its own crate with `proc-macro = true`. There are three forms:

| Form | Looks like | Example |
|---|---|---|
| derive | `#[derive(Serialize)]` | writes an `impl` from the fields |
| attribute | `#[tokio::main]` | changes the item below it |
| function-like | `sql!(...)` | your own small language |

They are normally written with the crates `syn`, which reads Rust code into a structure, and `quote`, which builds code from a template:

```rust
use proc_macro::TokenStream;
use quote::quote;
use syn::{parse_macro_input, DeriveInput};

#[proc_macro_derive(TypeName)]
pub fn type_name(input: TokenStream) -> TokenStream {
    let input = parse_macro_input!(input as DeriveInput);
    let name = &input.ident;
    quote! {
        impl #name {
            pub fn type_name() -> &'static str {
                stringify!(#name)
            }
        }
    }
    .into()
}
```

After `#[derive(TypeName)] struct User;`, the call `User::type_name()` returns `"User"`.

Procedural macros are real programs that run on your machine during the build. They make builds slower, and they are one more reason to check dependencies.

### When not to write a macro

A macro is harder to read, harder to debug, and editors help less with it. Try a function, then a generic function, then a trait. Only if none of them can express it, write a macro. `cargo expand` shows the produced code when something goes wrong.

### Exercise

Write a macro `check!(condition, "text")` that returns `Err("text".to_string())` from the surrounding function if the condition is false. Why can this not be a function?

### Solution

```rust
macro_rules! check {
    ($condition:expr, $message:literal) => {
        if !$condition {
            return Err($message.to_string());
        }
    };
}

fn register(name: &str, age: u8) -> Result<String, String> {
    check!(!name.is_empty(), "name is empty");
    check!(age >= 16, "too young");
    Ok(format!("{name} registered"))
}

fn main() {
    println!("{:?}", register("Lin", 20));
    println!("{:?}", register("Lin", 9));
}
```

Output:
```text
Ok("Lin registered")
Err("too young")
```

The macro puts `return` into the body of `register`. A function could only return from itself.

### Key points

- Macros turn source code into source code at compile time.
- `macro_rules!` matches patterns such as `$x:expr` and repeats parts with `$( ... )*`.
- Evaluate each argument once by storing it in a variable.
- Procedural macros are separate crates that power derives and attributes.
- Prefer functions, generics and traits when they can do the job.

### Questions

Question: What can a macro do that a function cannot?
Answer: It can take a varying number and form of arguments, create items such as structs and impl blocks, use return in the surrounding function, and check things like format strings at compile time. A function only works with values.

Question: What is the difference between declarative and procedural macros?
Answer: Declarative macros use macro_rules! and replace patterns of code by templates. Procedural macros are Rust functions in their own crate that receive tokens and return tokens. They are more powerful and are used for derives and attributes.

Question: What does macro hygiene mean?
Answer: Local variables that a macro introduces do not collide with variables of the same name at the call. So a macro can use a temporary name without breaking the caller's code.

## Unsafe Rust and calling C
Some things the compiler cannot check: memory that a C library gave you, a register of a device, or a data structure whose correctness depends on a clever argument. For these cases there is `unsafe`. It is needed rarely, but interviewers ask about it, because it shows whether you understand what Rust guarantees.

### What unsafe allows

`unsafe` does **not** switch off the borrow checker. It allows five more things:

1. follow a raw pointer
2. call an `unsafe` function, including functions from C
3. read or write a `static mut`
4. implement an `unsafe` trait such as `Send`
5. read a field of a `union`

In exchange, **you** promise that the rules are kept. If the promise is wrong, you have **undefined behavior**: the program may crash, calculate something wrong, or seem to work until the next compiler version. The failure can show up far away, in safe code.

### Raw pointers

`*const T` and `*mut T` are pointers without guarantees. They may be null, may point at freed memory, and several `*mut` may exist. Creating one is safe. Following it is not.

```rust
fn main() {
    let mut numbers = [10, 20, 30];
    let start: *mut i32 = numbers.as_mut_ptr();
    // SAFETY: the array has three items, so start + 1 is inside it,
    // and no other reference is used while we write.
    unsafe {
        *start.add(1) += 5;
    }
    println!("{numbers:?}");
}
```

Output:
```text
[10, 25, 30]
```

`start.add(1)` moves by one **item**, not one byte.

### A safe function around unsafe code

Good unsafe code is small and hidden. A safe function checks every condition, and its users cannot do anything wrong. The standard library works like this: `Vec`, `split_at_mut` and `Mutex` contain unsafe code behind safe functions.

```rust
fn middle(values: &[i32]) -> Option<i32> {
    if values.is_empty() {
        return None;
    }
    let index = values.len() / 2;
    // SAFETY: the slice is not empty, so len / 2 is less than len.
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

Write a `SAFETY` comment at each block that says why it is correct. If a function itself puts conditions on the caller, mark it `unsafe fn` and describe them under `# Safety` in its documentation.

### What you must never do

- Follow a null, dangling or wrongly aligned pointer.
- Have two `&mut` to the same data, or a `&mut` next to a `&`, even for a moment.
- Create an invalid value, such as a `bool` with the value 3, or a `&str` with broken UTF-8.
- Read memory that was never written.
- Cause a data race.

`std::mem::transmute` reinterprets the bytes of one type as another. It is the most dangerous function of all, and there is nearly always something better, such as `f32::to_bits` or `u32::from_le_bytes`.

Test unsafe code with **Miri**. It runs your tests in an interpreter and reports most violations of these rules.

### Calling C

Rust can call C functions and be called from C. This border is called **FFI**, for foreign function interface.

```rust
use std::ffi::{c_char, c_int, CStr, CString};

unsafe extern "C" {
    fn abs(input: c_int) -> c_int;
    fn strlen(text: *const c_char) -> usize;
}

fn c_length(text: &str) -> Option<usize> {
    let owned = CString::new(text).ok()?;
    // SAFETY: owned is a valid C string and lives during the call.
    Some(unsafe { strlen(owned.as_ptr()) })
}

fn main() {
    // SAFETY: abs has no conditions, except for the smallest c_int.
    println!("{}", unsafe { abs(-7) });
    println!("{:?} {:?}", c_length("maple"), c_length("a\0b"));
    let raw = c"from c";
    println!("{:?}", CStr::to_str(raw));
}
```

Output:
```text
7
Some(5) None
Ok("from c")
```

C texts end with a zero byte, and Rust texts do not. `CString` makes a C text and fails if there is a zero inside. `CStr` reads one. A common error is `CString::new(text).unwrap().as_ptr()` in one line: the `CString` is dropped at once, and the pointer dangles.

For the other direction, export a function:

```rust
#[repr(C)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

#[unsafe(no_mangle)]
pub extern "C" fn point_length(point: Point) -> f64 {
    point.x.hypot(point.y)
}
```

`#[repr(C)]` lays out the fields as C does. Without it, Rust may reorder them. `no_mangle` keeps the name readable for the C linker. Memory must be freed on the side that allocated it. A panic must not cross into C code. With `extern "C"`, Rust ends the process in that case, so catch the panic before and return an error code.

`bindgen` writes Rust declarations from C headers, and `cbindgen` writes headers from Rust code. By custom, a crate with the name ending in `-sys` contains the raw declarations, and a second crate offers a safe interface. For Python there is `pyo3`, and for JavaScript in the browser `wasm-bindgen`.

### Exercise

Is this function sound? `fn first(values: &[u8]) -> u8 { unsafe { *values.get_unchecked(0) } }`. If not, name two ways to repair it.

### Solution

It is not. A safe function must be correct for every input, and an empty slice makes it read outside the memory. Either check and return an `Option`, which is simply `values.first().copied()`. Or mark the function `unsafe fn` and document that the slice must not be empty. The first way is better in nearly every case, because the check costs almost nothing.

### Key points

- `unsafe` allows five more actions and keeps the borrow checker on.
- A wrong promise in unsafe code is undefined behavior, which can show up anywhere.
- Hide small unsafe blocks behind safe functions that check all conditions, with a `SAFETY` comment.
- FFI needs `extern "C"`, C types, `#[repr(C)]` and care about who frees memory.
- Test unsafe code with Miri.

### Questions

Question: What does unsafe turn off?
Answer: Nothing. The borrow checker and type checks stay on. It only allows a few extra actions, such as following raw pointers and calling unsafe functions, and makes the author responsible for conditions that the compiler cannot check.

Question: What makes a function with an unsafe block inside safe to call?
Answer: No input from safe code may lead to undefined behavior. So the function checks everything that the block depends on, or it is guaranteed by its types. Then callers need no special knowledge. This is called a sound abstraction.

Question: Why do you need #[repr(C)] on a struct that you pass to C?
Answer: Rust is free to reorder fields and choose padding. C uses the declared order and its own rules. repr(C) makes both sides agree on the layout, otherwise C would read the wrong bytes.

Question: What is undefined behavior, and why is it worse than a crash?
Answer: It means that the program broke a rule that the compiler relies on, so the result can be anything. It may work in tests, give wrong results in a release build or open a security hole. A crash at least stops at the place of the problem.

## Memory layout and performance
Rust gives you control over memory. Fast programs come from using it with understanding, and from measuring before changing anything.

### Measure first

1. Build with `--release`. A debug build can be ten or more times slower and shows the wrong bottlenecks.
2. Use realistic data.
3. Find the hot spot with a profiler. On Linux, `perf` and the tool `cargo flamegraph` show in which functions the time goes. Set `debug = true` in the release profile, so that names are visible.
4. Compare small variants with the crate `criterion`, which repeats a measurement and tells you whether a difference is real.
5. Change one thing and measure again.

### Memory counts more than instructions

Reading from main memory takes around a hundred times as long as an addition. The processor loads memory in blocks of usually 64 bytes and keeps them in a cache. So data that lies together is fast, and following pointers is slow. This is why a `Vec` beats a linked list nearly always, even for inserting in the middle of small lists.

```rust
use std::mem::size_of;

struct Loose {
    a: u8,
    b: u64,
    c: u8,
}

#[repr(C)]
struct AsInC {
    a: u8,
    b: u64,
    c: u8,
}

enum Shape {
    Dot,
    Big([u8; 100]),
}

fn main() {
    println!("{} {}", size_of::<Loose>(), size_of::<AsInC>());
    println!("{}", size_of::<Shape>());
    println!("{} {}", size_of::<Box<u8>>(), size_of::<Option<Box<u8>>>());
    println!("{} {}", size_of::<String>(), size_of::<Option<String>>());
}
```

Output:
```text
16 24
101
8 8
24 24
```

These are the values on a 64-bit system. Rust reorders the fields of `Loose` to save room, and with `repr(C)` it must not. An enum is as large as its largest variant. If one variant is much larger than the others, put its data into a `Box`. `Option<Box<T>>` and `Option<String>` need no extra byte, because the compiler uses a value that can never occur.

### Avoid needless allocation

Asking for heap memory takes longer than most small calculations. Usual improvements:

- Pass `&str` and `&[T]`, and do not `clone` in hot loops.
- Use `Vec::with_capacity` when you know the size.
- Reuse a buffer: `clear()` keeps the memory.
- Write into an existing `String` with `write!` in place of many `format!` calls.
- Return an iterator and not a collected `Vec` when the caller only goes through it once.
- Use `Cow` when a change is rare.

```rust
use std::fmt::Write;

fn table(rows: &[(u32, u32)]) -> String {
    let mut out = String::with_capacity(rows.len() * 8);
    for (a, b) in rows {
        write!(out, "{a}x{b};").unwrap();
    }
    out
}

fn main() {
    println!("{}", table(&[(1, 2), (3, 4)]));
}
```

Output:
```text
1x2;3x4;
```

### Zero-cost abstractions

The phrase means two things: you do not pay for what you do not use, and what you use is as fast as code written by hand. Iterators, generics, `Option`, newtypes and closures disappear in a release build. It does **not** mean that everything is free. `Rc`, `RefCell`, `Box<dyn Trait>`, `clone` and `HashMap` have a cost at run time.

### Bounds checks

Each `v[i]` compares `i` with the length. The compiler removes many of these checks, for example in iterator loops. If a profiler shows them in a hot loop, take a slice of the right length before the loop, use iterators or `chunks_exact`. Reach for `get_unchecked` only as the last step.

### Other levers

| Lever | Effect | Price |
|---|---|---|
| `lto = true`, `codegen-units = 1` | better optimization across crates | longer builds |
| `opt-level = "z"` | small program | slower |
| `panic = "abort"` | smaller, no unwinding | no cleanup after a panic |
| `target-cpu=native` | uses all instructions of this processor | does not run on older ones |
| another allocator, such as jemalloc | helps programs with many threads | one more dependency |
| rayon | uses all cores | only for large work |

### Slow builds

Compile time is part of performance too. Use `cargo check` while you write. Split large projects into crates. Turn off unused features of dependencies. `cargo build --timings` shows which crates take long. A fast linker helps with incremental builds.

### The usual suspects

When a Rust program is slower than expected, look for these first: a debug build, no `BufReader` around a file, `println!` in a hot loop (each call takes a lock and writes a line at once; lock standard output once and buffer it), a `clone` of large data, a `remove(0)` on a `Vec`, and a lock that is held too long.

### Exercise

This function is slow for a million lines. Name two problems and repair them: `fn join(lines: &[String]) -> String { let mut s = String::new(); for l in lines { s = s + &l.clone() + "\n"; } s }`

### Solution

`l.clone()` allocates a new text for each line only to throw it away. The result also grows step by step, although its final size can be calculated.

```rust
fn join(lines: &[String]) -> String {
    let size = lines.iter().map(|l| l.len() + 1).sum();
    let mut text = String::with_capacity(size);
    for line in lines {
        text.push_str(line);
        text.push('\n');
    }
    text
}

fn main() {
    let lines = ["a".to_string(), "bc".to_string()];
    println!("{:?}", join(&lines));
}
```

Output:
```text
"a\nbc\n"
```

Now there is one allocation in total.

### Key points

- Measure release builds with real data, and find the hot spot before you change code.
- Data that lies together is fast, and chasing pointers and allocating is slow.
- Rust reorders struct fields, and an enum is as large as its largest variant.
- Zero-cost abstractions such as iterators vanish, but `Rc`, `dyn` and `clone` have a cost.

### Questions

Question: What does "zero-cost abstraction" mean?
Answer: You pay nothing for features that you do not use, and a feature that you use compiles to code as good as you would write by hand. Iterators and generics are examples. It is about run time. Compile time can still go up.

Question: A Rust program is ten times slower than expected. What do you check first?
Answer: Whether it was built with --release. Then I profile it with realistic data and look for unbuffered input or output, clones and allocations in hot loops, printing in a loop, and algorithms with a bad complexity such as remove(0) on a vector.

Question: Why is the size of an Option<Box<T>> the same as that of a Box<T>?
Answer: A Box is never null, so the compiler uses the null pattern to represent None. This is the niche optimization. It works for references, Rc, String and similar types as well.

Question: How can you make an enum with one very large variant cheaper?
Answer: The enum is as large as its largest variant, so every value pays for it and moves copy many bytes. Put the large data into a Box. The variant then holds only a pointer, at the price of one allocation when it is used.

## Patterns that Rust programmers use
Some solutions appear in nearly every Rust project. Knowing their names helps you to read foreign code and to talk about design in an interview.

### Builder

A type has many settings, most with a default. Rust has no optional parameters and no overloading. A **builder** collects the settings with one method each and then creates the value.

```rust
#[derive(Debug)]
struct Request {
    url: String,
    timeout: u32,
    headers: Vec<(String, String)>,
}

struct RequestBuilder {
    url: String,
    timeout: u32,
    headers: Vec<(String, String)>,
}

impl RequestBuilder {
    fn new(url: &str) -> Self {
        Self { url: url.into(), timeout: 30, headers: vec![] }
    }

    fn timeout(mut self, seconds: u32) -> Self {
        self.timeout = seconds;
        self
    }

    fn header(mut self, name: &str, value: &str) -> Self {
        self.headers.push((name.into(), value.into()));
        self
    }

    fn build(self) -> Result<Request, String> {
        if self.timeout == 0 {
            return Err("timeout must be positive".into());
        }
        let Self { url, timeout, headers } = self;
        Ok(Request { url, timeout, headers })
    }
}

fn main() {
    let request = RequestBuilder::new("/orders")
        .timeout(5)
        .header("accept", "json")
        .build();
    println!("{request:?}");
    println!("{:?}", RequestBuilder::new("/").timeout(0).build().is_err());
}
```

Output:
```text
Ok(Request { url: "/orders", timeout: 5, headers: [("accept", "json")] })
true
```

What must be given goes into `new`, and what is optional gets a method. `build` checks everything in one place. For a plain struct with defaults, `Settings { volume: 3, ..Default::default() }` is shorter.

### Typestate

Some calls are allowed only in a certain order: you must connect before you send. A **typestate** makes the state a part of the type, so that a wrong order does not compile.

```rust
use std::marker::PhantomData;

struct Closed;
struct Open;

struct Door<State> {
    opened: u32,
    state: PhantomData<State>,
}

impl Door<Closed> {
    fn new() -> Self {
        Door { opened: 0, state: PhantomData }
    }
    fn open(self) -> Door<Open> {
        Door { opened: self.opened + 1, state: PhantomData }
    }
}

impl Door<Open> {
    fn walk_through(&self) -> &'static str {
        "inside"
    }
    fn close(self) -> Door<Closed> {
        Door { opened: self.opened, state: PhantomData }
    }
}

fn main() {
    let door = Door::new().open();
    println!("{}", door.walk_through());
    let door = door.close();
    println!("opened {} time", door.opened);
}
```

Output:
```text
inside
opened 1 time
```

`Door::new().walk_through()` does not compile: "no method named `walk_through` found for struct `Door<Closed>`". Because `open` takes `self`, the old closed door is gone. `PhantomData<State>` tells the compiler that the parameter is used, although no field has this type. It takes no memory.

Use this where a wrong order is a serious error. For everything else, an enum is easier.

### Guards

You know this one from `MutexGuard`. A function returns a value whose `Drop` undoes something. Timers, transactions, temporary folders and log spans work like this.

### Command and state in enums

Other languages model commands, states and visitors with many classes. In Rust, an enum and a `match` do the same in one place:

```rust
#[derive(Debug, Clone, PartialEq)]
enum State {
    Draft,
    Review { reviewer: String },
    Published,
}

enum Action {
    Submit(String),
    Approve,
    Reject,
}

fn next(state: State, action: Action) -> Result<State, String> {
    use Action::*;
    match (state, action) {
        (State::Draft, Submit(reviewer)) => Ok(State::Review { reviewer }),
        (State::Review { .. }, Approve) => Ok(State::Published),
        (State::Review { .. }, Reject) => Ok(State::Draft),
        (state, _) => Err(format!("not allowed in {state:?}")),
    }
}

fn main() {
    let state = next(State::Draft, Action::Submit("Lin".into())).unwrap();
    println!("{state:?}");
    let state = next(state, Action::Approve).unwrap();
    println!("{:?}", next(state, Action::Reject));
}
```

Output:
```text
Review { reviewer: "Lin" }
Err("not allowed in Published")
```

The whole life cycle is in one table that you can read and test.

### Strategy and dependency injection

Hand over behavior as a closure (`impl Fn`) or as a trait. A service holds its dependencies as fields, either generic, `struct Service<S: Store>`, or as `Arc<dyn Store>`. Tests put in a fake one. There is no framework needed.

### Composition in place of inheritance

Rust has no inheritance. Shared data goes into a field, shared behavior into a trait with default methods. If you miss inheritance, ask what you wanted from it: shared code (use a function or a field), one interface for many types (use a trait), or a closed set of variants (use an enum).

### Patterns to avoid

- `Deref` to imitate inheritance.
- `Rc<RefCell<T>>` for everything, which moves all checks to run time.
- `unwrap` in library code.
- Text where an enum fits, such as `status: String`.
- One huge struct behind one `Mutex`. Split it along the data that belongs together.

### Exercise

A function `send(to: &str, urgent: bool, retry: bool, archive: bool)` is called as `send("a", true, false, true)`. Propose a better interface and say which pattern it uses.

### Solution

```rust
#[derive(Debug, Default)]
struct SendOptions {
    urgent: bool,
    retry: bool,
    archive: bool,
}

fn send(to: &str, options: &SendOptions) -> String {
    format!("{to} {options:?}")
}

fn main() {
    let options = SendOptions { urgent: true, ..Default::default() };
    println!("{}", send("a", &options));
}
```

Output:
```text
a SendOptions { urgent: true, retry: false, archive: false }
```

A struct with `Default` names each option at the call, and new options do not break old calls. A builder would also work, but it is more code than needed when no combination must be checked.

### Key points

- A builder replaces long parameter lists and checks everything in `build`.
- Typestate puts the state into the type, so a wrong order does not compile.
- Guards use `Drop` to undo something at the end of a scope.
- Enums with `match` replace many class patterns, and traits or closures replace strategies.
- Rust uses composition, traits and enums where other languages use inheritance.

### Questions

Question: Why is the builder pattern so common in Rust?
Answer: Rust has no optional or named parameters and no overloading. A builder gives readable calls, sensible defaults and one place that checks the combination. For simple cases, a struct with Default and the update syntax is enough.

Question: What is the typestate pattern?
Answer: Each state is a type, and methods exist only for the states in which they make sense. A transition consumes the old value and returns a new type. So a wrong order of calls is a compile error, at no cost at run time.

Question: How do you live without inheritance in Rust?
Answer: Shared behavior goes into traits with default methods, shared data into a field, and a closed set of kinds into an enum. That separates the three things that inheritance mixes, and types stay independent of each other.

Question: How would you replace a database in tests?
Answer: Define a trait with the operations that the service needs. The service takes a generic parameter or an Arc<dyn Store>. Production passes the real store, and the test passes a small one that keeps data in memory.
