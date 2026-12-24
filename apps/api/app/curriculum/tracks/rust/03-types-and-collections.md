---
title: Your own types and collections
level: basic
---

## Structs and methods
A customer has a name, an email and a number of points. Three loose variables can get mixed up. A **struct** puts them into one type with named fields.

```rust
#[derive(Debug, Clone)]
struct Customer {
    name: String,
    email: String,
    points: u32,
}

fn main() {
    let mut ada = Customer {
        name: String::from("Ada"),
        email: String::from("ada@example.com"),
        points: 10,
    };
    ada.points += 5;
    println!("{} has {}", ada.name, ada.points);
    println!("{ada:?}");
}
```

Output:
```text
Ada has 15
Customer { name: "Ada", email: "ada@example.com", points: 15 }
```

All fields must get a value. There is no hidden null. To change a field, the whole variable must be `mut`; single fields cannot be marked.

`#[derive(Debug, Clone)]` asks the compiler to write two abilities for you: printing with `{:?}` and copying with `clone()`. Put `Debug` on nearly every type. `{:#?}` prints the same with line breaks.

### Short forms

If a variable has the name of the field, write it once. And `..` takes the remaining fields from another value:

```rust
#[derive(Debug)]
struct Settings {
    volume: u8,
    dark: bool,
    lines: u16,
}

fn with_volume(volume: u8) -> Settings {
    Settings { volume, dark: false, lines: 40 }
}

fn main() {
    let base = with_volume(3);
    let night = Settings { dark: true, ..base };
    println!("{night:?}");
    let Settings { volume, .. } = night;
    println!("{volume}");
}
```

Output:
```text
Settings { volume: 3, dark: true, lines: 40 }
3
```

`..base` moves the fields that it takes. If one of them is a `String`, `base` is partly used up. The last `let` takes a struct apart, and there `..` means "ignore the rest".

### Methods

Functions that belong to a type go into an `impl` block.

```rust
struct Counter {
    value: u32,
    step: u32,
}

impl Counter {
    fn new(step: u32) -> Self {
        Self { value: 0, step }
    }

    fn value(&self) -> u32 {
        self.value
    }

    fn advance(&mut self) {
        self.value += self.step;
    }

    fn finish(self) -> String {
        format!("finished at {}", self.value)
    }
}

fn main() {
    let mut counter = Counter::new(5);
    counter.advance();
    counter.advance();
    println!("{}", counter.value());
    println!("{}", counter.finish());
}
```

Output:
```text
10
finished at 10
```

`Self` means the type of the block. The first parameter decides what a method may do. It follows the ownership rules that you know:

| First parameter | Meaning | After the call |
|---|---|---|
| `&self` | reads | the value is still usable |
| `&mut self` | changes | still usable |
| `self` | consumes | the value is gone |
| none | an **associated function** | called as `Counter::new(5)` |

`new` is a plain convention, not a keyword. Rust has no constructors. `finish(self)` is a nice trick: after it, the compiler forbids any use of the counter, so nobody can advance a finished one.

When you call `counter.advance()`, Rust borrows `counter` in the right way for you. You do not write `(&mut counter).advance()`.

### Other kinds of structs

A **tuple struct** has fields without names, and a **unit struct** has no fields.

```rust
#[derive(Debug, Clone, Copy, PartialEq)]
struct Meters(f64);

#[derive(Debug)]
struct Marker;

fn main() {
    let a = Meters(3.5);
    let b = a;
    println!("{} {:?} {:?}", a.0, a == b, Marker);
}
```

Output:
```text
3.5 true Marker
```

A struct with one field around another type is called a **newtype**. `Meters` and a `Feet(f64)` cannot be mixed up, and the wrapper costs nothing at run time. `PartialEq` allows `==`. `Copy` is allowed here because `f64` is `Copy`; a struct with a `String` could not have it.

### Fields are private to their module

In one file you can read all fields. As soon as a type is in another module, its fields are private unless they are marked `pub`. So you can force the use of `new` and check values there. The lesson about modules shows this.

### Exercise

Write a struct `Rect` with `width` and `height` as `u32`. Add `square(side)` as an associated function, `area(&self)` and `fits_in(&self, other: &Rect) -> bool`. Print the area of `Rect::square(4)` and whether it fits in a rectangle of 5 by 4.

### Solution

```rust
struct Rect {
    width: u32,
    height: u32,
}

impl Rect {
    fn square(side: u32) -> Self {
        Self { width: side, height: side }
    }

    fn area(&self) -> u32 {
        self.width * self.height
    }

    fn fits_in(&self, other: &Rect) -> bool {
        self.width <= other.width && self.height <= other.height
    }
}

fn main() {
    let tile = Rect::square(4);
    let box_side = Rect { width: 5, height: 4 };
    println!("{} {}", tile.area(), tile.fits_in(&box_side));
}
```

Output:
```text
16 true
```

`other` is a reference, so the caller can go on using the second rectangle.

### Key points

- A struct groups named fields, and all of them must have a value.
- Methods are in `impl` blocks and take `&self`, `&mut self` or `self`.
- `new` is only a convention for an associated function that builds a value.
- `derive` writes common abilities such as `Debug`, `Clone` and `PartialEq`.

### Questions

Question: What is the difference between &self, &mut self and self in a method?
Answer: &self borrows the value for reading, &mut self borrows it exclusively for changing, and self takes ownership. After a method with self, the caller can no longer use the value, which is useful for steps such as finish or into_something.

Question: How do you write a constructor in Rust?
Answer: There is no special syntax. By convention you write an associated function named new, or a more specific name such as from_parts, that returns Self. If building can fail, it returns a Result.

Question: What is the newtype pattern good for?
Answer: You wrap a type in a tuple struct with one field, such as UserId(u64). The compiler then stops you from passing an order number where a user id is expected. It can also carry its own methods and hide the inner value, at no cost at run time.

## Enums and match
A payment is made in cash **or** by card. A card payment has a card number, and a cash payment does not. With a struct you would need fields that are sometimes empty, and nothing would stop an impossible mix. An **enum** lists the possible forms, and each form carries its own data.

```rust
enum Payment {
    Cash(u32),
    Card { amount: u32, digits: String },
    Free,
}

fn describe(payment: &Payment) -> String {
    match payment {
        Payment::Cash(amount) => format!("{amount} in cash"),
        Payment::Card { amount, digits } => {
            format!("{amount} by card {digits}")
        }
        Payment::Free => String::from("nothing to pay"),
    }
}

fn main() {
    let card = Payment::Card { amount: 15, digits: "0042".into() };
    for payment in [Payment::Cash(8), card, Payment::Free] {
        println!("{}", describe(&payment));
    }
}
```

Output:
```text
8 in cash
15 by card 0042
nothing to pay
```

`Cash`, `Card` and `Free` are **variants**. A variant can have fields without names, fields with names, or none. `match` finds the variant and at the same time takes out its data into new variables.

### Match must be complete

If you leave out `Payment::Free`, the program does not compile. This pays off later. When you add a variant `Voucher`, the compiler lists every `match` in the project that has to deal with it.

A last arm with `_` covers everything else. It is convenient, but it also swallows variants that are added later. For your own enums, prefer to list them.

### Patterns

Patterns can do more than name a variant:

```rust
#[derive(Debug)]
enum Event {
    Key(char),
    Click { x: i32, y: i32 },
    Scroll(i32),
}

fn react(event: Event) -> String {
    match event {
        Event::Key('q' | 'Q') => "quit".into(),
        Event::Key(c) if c.is_ascii_digit() => format!("digit {c}"),
        Event::Key(_) => "ignored".into(),
        Event::Click { x: 0, y } => format!("left edge at {y}"),
        Event::Click { x, .. } => format!("column {x}"),
        Event::Scroll(n @ -3..=3) => format!("small scroll {n}"),
        other @ Event::Scroll(_) => format!("{other:?}"),
    }
}

fn main() {
    println!("{}", react(Event::Key('q')));
    println!("{}", react(Event::Key('7')));
    println!("{}", react(Event::Click { x: 0, y: 9 }));
    println!("{}", react(Event::Click { x: 4, y: 9 }));
    println!("{}", react(Event::Scroll(2)));
    println!("{}", react(Event::Scroll(40)));
}
```

Output:
```text
quit
digit 7
left edge at 9
column 4
small scroll 2
Scroll(40)
```

| Pattern | Meaning |
|---|---|
| `5`, `'q'`, `1..=9` | a value or a range |
| `a \| b` | either |
| `name` | fits everything and gives it a name |
| `_` | fits everything and ignores it |
| `Point { x, .. }` | some fields, ignore the rest |
| `n @ 1..=9` | test and keep the value |
| `[first, .., last]` | the items of a slice |
| `pattern if condition` | an extra test, called a **guard** |

The arms are tried from top to bottom. A name in a pattern is always a new variable. `match x { limit => ... }` does not compare with an existing variable `limit`; it fits everything. To compare, use a guard, or a `const`.

### Matching a reference

In `describe`, `payment` is a `&Payment`. Then the variables in the pattern are references as well, so nothing is moved out. When you match on an owned value, a `String` inside it is moved into the variable. Match on `&value` if you need the value later.

### if let and let else

If only one case interests you, a full `match` is long.

```rust
enum Message {
    Text(String),
    Ping,
}

fn length(message: &Message) -> usize {
    let Message::Text(text) = message else {
        return 0;
    };
    text.len()
}

fn main() {
    let message = Message::Text("hello".into());
    if let Message::Text(text) = &message {
        println!("{text}");
    }
    println!("{} {}", length(&message), length(&Message::Ping));
    println!("{}", matches!(message, Message::Text(_)));
}
```

Output:
```text
hello
5 0
true
```

`if let` runs its block when the pattern fits. `let ... else` is for the opposite situation: take the value or leave the function. It keeps the main path without extra indentation. `matches!` gives a `bool`. There is also `while let`, which repeats as long as a pattern fits.

### Simple enums and numbers

An enum without data can have fixed numbers: `enum Level { Low = 1, High = 10 }`. `Level::High as i32` gives 10. The other direction needs your own function, because not every number is a valid level.

Enums have methods too, in an `impl` block like structs. In memory, an enum is as large as its largest variant, plus usually a small tag that says which variant it is.

### Exercise

Model a traffic light with the variants `Red`, `Yellow` and `Green`. Write a method `next(self) -> Light` and `seconds(&self) -> u32` with 30, 3 and 25. Start with `Red` and print the seconds of four lights in a row. The order is red, green, yellow.

### Solution

```rust
enum Light {
    Red,
    Yellow,
    Green,
}

impl Light {
    fn next(self) -> Light {
        match self {
            Light::Red => Light::Green,
            Light::Green => Light::Yellow,
            Light::Yellow => Light::Red,
        }
    }

    fn seconds(&self) -> u32 {
        match self {
            Light::Red => 30,
            Light::Yellow => 3,
            Light::Green => 25,
        }
    }
}

fn main() {
    let mut light = Light::Red;
    for _ in 0..4 {
        print!("{} ", light.seconds());
        light = light.next();
    }
    println!();
}
```

Output:
```text
30 25 3 30 
```

Each state has exactly one next state, and the compiler would notice a missing one.

### Key points

- An enum describes "one of these", and each variant can carry its own data.
- `match` must cover all variants, so a new variant shows you every place to change.
- A name in a pattern creates a variable and fits everything.
- `if let` handles one case, and `let ... else` takes the value or leaves.

### Questions

Question: Why are Rust enums more powerful than enums in C or Java's simple form?
Answer: Each variant can hold different data, so one type can describe exactly the valid states. Match takes out the data safely, and the compiler checks that all variants are covered. In C an enum is only a named number.

Question: What is the danger of a wildcard arm in a match on your own enum?
Answer: When someone adds a variant later, the wildcard silently handles it, perhaps wrongly. Without the wildcard, the compiler reports every match that must be extended. So list the variants when the enum is yours.

Question: When do you use let else in place of if let?
Answer: Use let else when the function can go on only with the value. It binds the value for the rest of the function and forces the else block to leave. if let suits an optional extra step, where the value is needed only inside the block.

Question: What does `match n { limit => ... }` do if limit is an existing variable?
Answer: It does not compare. A plain name in a pattern creates a new variable that fits every value and hides the old one. To compare with a variable, use a guard such as `x if x == limit`.

## Option in place of null
In many languages any reference can be null, and nothing in the code tells you which ones really are. The mistake shows up when the program crashes. In Rust, a value that may be missing has another type: `Option<T>`. It is a normal enum from the standard library:

```rust
enum Option<T> {
    None,
    Some(T),
}
```

`T` stands for any type. `Option<u32>` is "a `u32` or nothing". You cannot add 1 to it. First you must say what happens when there is nothing.

```rust
fn find_price(product: &str) -> Option<u32> {
    match product {
        "tea" => Some(4),
        "rice" => Some(2),
        _ => None,
    }
}

fn main() {
    match find_price("tea") {
        Some(price) => println!("costs {price}"),
        None => println!("unknown"),
    }
    if let Some(price) = find_price("rice") {
        println!("rice {price}");
    }
    println!("{}", find_price("salt").unwrap_or(0));
}
```

Output:
```text
costs 4
rice 2
0
```

`Some` and `None` can be written without `Option::`, because they are always available.

### Working without match

Writing a `match` for every step gets long. `Option` has methods for the common steps. The `|price| price * 2` below is a **closure**, a small function written in place. The part between the bars is its parameter.

```rust
fn find_price(product: &str) -> Option<u32> {
    if product == "tea" { Some(4) } else { None }
}

fn main() {
    let tea = find_price("tea");
    let salt = find_price("salt");
    println!("{:?} {:?}", tea.map(|p| p * 2), salt.map(|p| p * 2));
    println!("{:?}", tea.filter(|p| *p > 10));
    println!("{:?}", salt.or(Some(1)));
    println!("{:?}", tea.and_then(|p| p.checked_sub(9)));
    println!("{}", salt.map_or("n/a".to_string(), |p| p.to_string()));
    println!("{} {}", tea.is_some(), salt.is_none());
}
```

Output:
```text
Some(8) None
None
Some(1)
None
n/a
true true
```

| Method | With `Some(x)` | With `None` |
|---|---|---|
| `map(f)` | `Some(f(x))` | `None` |
| `and_then(f)` | `f(x)`, itself an Option | `None` |
| `filter(test)` | keeps x if the test is true | `None` |
| `or(other)` | `Some(x)` | `other` |
| `unwrap_or(d)` | x | `d` |
| `unwrap_or_else(f)` | x | the result of `f()` |
| `unwrap_or_default()` | x | 0, empty text and so on |
| `ok_or(error)` | `Ok(x)` | `Err(error)` |
| `unwrap()` | x | **panic** |
| `expect("why")` | x | panic with your text |

Use `and_then` when the next step can also find nothing. With `map` you would get an `Option` inside an `Option`. `unwrap_or(expensive())` calculates its argument always. `unwrap_or_else(|| expensive())` does it only when needed.

### The question mark

In a function that itself returns an `Option`, a `?` after an expression means: take the value, or return `None` from this function.

```rust
fn middle_initial(name: &str) -> Option<char> {
    let mut parts = name.split(' ');
    parts.next()?;
    let middle = parts.next()?;
    parts.next()?;
    middle.chars().next()
}

fn main() {
    println!("{:?}", middle_initial("Lena Marie Voss"));
    println!("{:?}", middle_initial("Lena Voss"));
}
```

Output:
```text
Some('M')
None
```

### Look inside without taking

`option.unwrap()` moves the value out. If you have only a reference to a struct with an `Option<String>` field, that is not allowed. `as_ref()` turns `&Option<String>` into `Option<&String>`, and `as_deref()` turns it into `Option<&str>`. `take()` removes the value and leaves `None`, as you saw in the last chapter.

```rust
struct User {
    nickname: Option<String>,
}

fn main() {
    let user = User { nickname: Some("Bo".to_string()) };
    let shown = user.nickname.as_deref().unwrap_or("guest");
    println!("{shown}");
    println!("{:?}", user.nickname);
}
```

Output:
```text
Bo
Some("Bo")
```

### When unwrap is fine

`unwrap` is for tests, small examples and cases that you can prove. In the last case, use `expect` and write why it cannot fail: `.expect("the list was checked above")`. In a server, an `unwrap` on user input lets a stranger stop the request, or more.

### No cost for references

`Option<&T>` and `Option<Box<T>>` take no more memory than the pointer itself. A reference is never null, so Rust uses the null pattern for `None`. You get safety without extra bytes.

### Exercise

Write `discount(code: Option<&str>, total: u32) -> u32`. With the code `"SAVE10"` it returns the total minus 10, never below 0. For no code or another code it returns the total. Avoid `unwrap`.

### Solution

```rust
fn discount(code: Option<&str>, total: u32) -> u32 {
    code.filter(|c| *c == "SAVE10")
        .map_or(total, |_| total.saturating_sub(10))
}

fn main() {
    println!("{}", discount(Some("SAVE10"), 35));
    println!("{}", discount(Some("SAVE10"), 6));
    println!("{}", discount(None, 35));
}
```

Output:
```text
25
0
35
```

A `match` with `Some("SAVE10")` and `_` is just as good. Choose the one that your team reads more easily.

### Key points

- `Option<T>` says in the type that a value may be missing, and the compiler makes you handle it.
- `map`, `and_then`, `unwrap_or` and `?` replace most `match` blocks.
- `as_ref` and `as_deref` let you look inside a borrowed Option.
- `unwrap` panics on `None`, so keep it for tests and proven cases.

### Questions

Question: How does Option protect you from the mistakes that null causes?
Answer: The type itself says that a value may be missing. You cannot use the inner value until you handle None, and the compiler checks this. A plain String or reference can never be missing, so you need no defensive checks there.

Question: What is the difference between map and and_then on an Option?
Answer: map applies a function that returns a plain value and wraps the result in Some. and_then applies a function that itself returns an Option, and does not wrap it again. Use and_then to chain steps that can each find nothing.

Question: When is unwrap acceptable in production code?
Answer: Only where None is impossible for a reason that you can state, and then expect with that reason is better. For input, files or the network, return an error or a default. A panic in a server can end a task or the whole process.

Question: Why does Option<&T> need no extra memory?
Answer: References are never null, so the all-zero pattern is free. The compiler uses it to represent None. This is called the niche optimization, and it also applies to Box and other types with forbidden bit patterns.

## Vectors
A list whose length you do not know in advance is a `Vec<T>`, called a **vector**. It is the collection that you will use most.

```rust
fn main() {
    let mut queue: Vec<u32> = Vec::new();
    queue.push(4);
    queue.push(9);
    queue.push(6);
    println!("{queue:?} {}", queue.len());
    println!("{:?} {:?}", queue.pop(), queue.first());
    queue.insert(0, 1);
    queue.extend([7, 8]);
    let removed = queue.remove(1);
    println!("{removed} {queue:?}");
}
```

Output:
```text
[4, 9, 6] 3
Some(6) Some(4)
4 [1, 9, 7, 8]
```

`vec![1, 2, 3]` makes a vector with content, and `vec![0; 100]` one with a hundred zeros. `pop` and `first` return an `Option`, because the vector could be empty.

### Reading and changing

`list[2]` gives the item and panics if there is none. `list.get(2)` returns an `Option`. Use the first when the position must exist, and the second when a wrong position is a normal case.

```rust
fn main() {
    let mut names = vec!["Lin".to_string(), "Ada".to_string()];
    for name in &mut names {
        name.push('!');
    }
    for name in &names {
        print!("{name} ");
    }
    println!();
    let first = &names[0];
    println!("{first}");
    for name in names {
        print!("{} ", name.len());
    }
    println!();
}
```

Output:
```text
Lin! Ada! 
Lin!
4 4 
```

The three loops show the three kinds of access: `&mut names` lends each item for changing, `&names` lends it for reading, and `names` gives the items away and ends the vector.

`let first = names[0];` would not compile here. It would move a `String` out of the vector and leave a hole. Borrow it with `&names[0]`, or `clone` it, or use `remove`. For numbers it works, because they are `Copy`.

### Sorting and searching

```rust
fn main() {
    let mut words = vec!["pear", "fig", "apple", "fig"];
    words.sort();
    println!("{words:?}");
    words.dedup();
    words.sort_by_key(|w| w.len());
    println!("{words:?}");
    words.sort_by(|a, b| b.cmp(a));
    println!("{words:?}");

    let mut prices: Vec<f64> = vec![2.5, 0.5, 1.0];
    prices.sort_by(|a, b| a.total_cmp(b));
    println!("{prices:?} {}", prices.contains(&1.0));

    let mut ages = vec![17, 42, 8, 30];
    ages.retain(|age| *age >= 18);
    println!("{ages:?} {:?}", ages.iter().position(|a| *a == 30));
}
```

Output:
```text
["apple", "fig", "fig", "pear"]
["fig", "pear", "apple"]
["pear", "fig", "apple"]
[0.5, 1.0, 2.5] true
[42, 30] Some(1)
```

- `sort` is **stable**: equal items keep their order. `sort_unstable` is often faster and needs no extra memory.
- `sort` does not work for floats, because "not a number" has no place in an order. `total_cmp` defines one.
- `dedup` removes only neighbors that are equal, so sort first.
- `retain` keeps the items for which the closure is true, in one pass. Calling `remove` in a loop moves the rest of the list each time.

### How a vector grows

The variable holds a pointer, a length and a **capacity**. When a push finds no free room, the vector reserves a larger piece of memory, moves all items and frees the old one. The new capacity is a multiple of the old, so this happens rarely, and a push is cheap on average.

```rust
fn main() {
    let mut list = Vec::with_capacity(100);
    list.push(1);
    println!("{} {}", list.len(), list.capacity() >= 100);
    list.clear();
    println!("{} {}", list.len(), list.capacity() >= 100);
}
```

Output:
```text
1 true
0 true
```

If you know the size, `with_capacity` avoids the moves. `clear` keeps the memory for new items, and `shrink_to_fit` gives it back.

| Operation | Cost |
|---|---|
| `push`, `pop`, `list[i]` | constant (push on average) |
| `insert(0, x)`, `remove(0)` | grows with the length |
| `swap_remove(i)` | constant, but changes the order |
| `contains`, `position` | grows with the length |
| `sort` | n log n |

### Different types in one list

All items have one type. To store different kinds, make an enum with a variant for each kind, or use trait objects, which come later.

### Exercise

Write `top_two(scores: &[u32]) -> Vec<u32>` that returns the two highest scores, highest first, without changing the input. For `[30, 80, 55]` it returns `[80, 55]`, and for `[7]` it returns `[7]`.

### Solution

```rust
fn top_two(scores: &[u32]) -> Vec<u32> {
    let mut sorted = scores.to_vec();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    sorted.truncate(2);
    sorted
}

fn main() {
    println!("{:?} {:?}", top_two(&[30, 80, 55]), top_two(&[7]));
}
```

Output:
```text
[80, 55] [7]
```

`to_vec` copies the slice, so the caller's data stays as it is. `truncate` does nothing when the list is already short enough.

### Key points

- `Vec<T>` is a growing list on the heap with a pointer, a length and a capacity.
- `list[i]` panics out of range, and `get(i)` returns an `Option`.
- `for x in &v` borrows, `for x in &mut v` changes, and `for x in v` consumes.
- Inserting or removing at the front moves all items, and `retain` is better than many removes.

### Questions

Question: What is the difference between the length and the capacity of a Vec?
Answer: The length is the number of items. The capacity is the number of items that fit into the memory that is already reserved. When the length reaches the capacity, the next push reserves more and moves the items.

Question: Why does `let name = names[0];` fail for a Vec<String>?
Answer: It would move the String out of the vector and leave an invalid slot behind. You can borrow it with &names[0], clone it, or take it out with remove or swap_remove, which keep the vector valid.

Question: Why does Vec<f64> have no sort method that just works?
Answer: sort needs a total order, and floats do not have one, because NaN is not equal to anything, itself included. Use sort_by with total_cmp, which defines a full order for all float values.

Question: You remove many items from a large vector in a loop and it is slow. Why, and what is better?
Answer: Each remove moves all later items one place, so the total work grows with the square of the length. retain does the job in a single pass. If the order does not matter, swap_remove is constant time.

## Hash maps, sets and other collections
A vector finds an item by its position. Often you want to find it by a key: a price by product name, a user by id. That is a **map**. Rust's usual one is `HashMap<K, V>`.

```rust
use std::collections::HashMap;

fn main() {
    let mut prices = HashMap::new();
    prices.insert("tea", 4);
    prices.insert("rice", 2);
    let old = prices.insert("tea", 5);
    println!("{old:?} {:?} {:?}", prices.get("tea"), prices.get("salt"));
    println!("{} {}", prices["rice"], prices.contains_key("milk"));
    println!("{:?} {}", prices.remove("rice"), prices.len());
}
```

Output:
```text
Some(4) Some(5) None
2 false
Some(2) 1
```

`use` makes the name available without its full path. `insert` returns the old value, if there was one. `get` returns an `Option` with a reference. `prices["rice"]` panics when the key is missing.

### Counting with entry

The classic task is to count words. "Look up, then insert or change" needs two searches and gives trouble with borrowing. The **entry** interface does it in one step:

```rust
use std::collections::HashMap;

fn main() {
    let text = "to be or not to be";
    let mut counts: HashMap<&str, u32> = HashMap::new();
    for word in text.split_whitespace() {
        *counts.entry(word).or_insert(0) += 1;
    }
    let mut sorted: Vec<(&str, u32)> = counts.into_iter().collect();
    sorted.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    println!("{sorted:?}");
}
```

Output:
```text
[("be", 2), ("to", 2), ("not", 1), ("or", 1)]
```

`entry(word)` finds the place for the key. `or_insert(0)` puts 0 there if it is empty and returns a mutable reference, and `* ... += 1` changes the number behind it. For groups, write `groups.entry(key).or_default().push(item)`, which starts with an empty vector.

The order of a `HashMap` is not defined and changes from run to run. If you need output in a fixed order, sort it first, as above, or use a `BTreeMap`.

### Ownership of keys and values

`insert` moves the key and the value into the map. In the example above, the keys are `&str` that borrow from `text`, so the map cannot outlive `text`. For a map that stays in a struct, use owned keys: `HashMap<String, u32>`. You can still search it with a `&str`, so `get("tea")` needs no new `String`.

A type of your own can be a key when it derives `Eq`, `PartialEq` and `Hash`:

```rust
use std::collections::HashMap;

#[derive(Debug, PartialEq, Eq, Hash, Clone, Copy)]
struct Cell {
    row: u8,
    column: u8,
}

fn main() {
    let mut board = HashMap::new();
    board.insert(Cell { row: 0, column: 2 }, 'x');
    println!("{:?}", board.get(&Cell { row: 0, column: 2 }));
}
```

Output:
```text
Some('x')
```

Floats cannot be keys, because they do not implement `Eq`.

### Sets

A `HashSet<T>` holds each value once. It answers "have I seen this?" quickly.

```rust
use std::collections::{BTreeSet, HashSet};

fn main() {
    let mut seen = HashSet::new();
    for id in [4, 7, 4] {
        if !seen.insert(id) {
            println!("{id} twice");
        }
    }
    let a = BTreeSet::from([1, 2, 3]);
    let b = BTreeSet::from([3, 4]);
    println!("{:?} {:?}", &a | &b, &a & &b);
    println!("{:?}", a.difference(&b).collect::<Vec<_>>());
}
```

Output:
```text
4 twice
{1, 2, 3, 4} {3}
[1, 2]
```

`insert` returns `false` when the value was already there.

### Which collection

| Collection | Good for | Lookup |
|---|---|---|
| `Vec` | lists, most data | by position, constant |
| `VecDeque` | a queue, both ends fast | by position, constant |
| `HashMap`, `HashSet` | lookup by key | constant on average |
| `BTreeMap`, `BTreeSet` | keys in order, ranges | log n |
| `BinaryHeap` | always the largest item next | largest, constant |

```rust
use std::collections::{BTreeMap, BinaryHeap, VecDeque};

fn main() {
    let mut queue = VecDeque::from([1, 2]);
    queue.push_back(3);
    queue.push_front(0);
    println!("{:?} {queue:?}", queue.pop_front());

    let days = BTreeMap::from([(3, "wed"), (1, "mon"), (2, "tue")]);
    println!("{days:?} {:?}", days.range(2..).next());

    let mut jobs = BinaryHeap::from([2, 9, 5]);
    println!("{:?} {:?}", jobs.pop(), jobs.peek());
}
```

Output:
```text
Some(0) [1, 2, 3]
{1: "mon", 2: "tue", 3: "wed"} Some((2, "tue"))
Some(9) Some(5)
```

For the smallest item first, wrap the values in `std::cmp::Reverse`. The standard library also has a `LinkedList`, but a `Vec` or `VecDeque` is nearly always faster, because its items lie next to each other in memory.

> The default hash function of `HashMap` resists attackers who send many keys that collide on purpose. That makes it a little slower. For small keys in trusted, hot code, libraries offer faster hashers.

### Exercise

Write `group_by_length(words: &[&str]) -> BTreeMap<usize, Vec<String>>`. For `["fig", "pear", "kiwi", "nut"]` it gives `{3: ["fig", "nut"], 4: ["pear", "kiwi"]}`.

### Solution

```rust
use std::collections::BTreeMap;

fn group_by_length(words: &[&str]) -> BTreeMap<usize, Vec<String>> {
    let mut groups: BTreeMap<usize, Vec<String>> = BTreeMap::new();
    for word in words {
        groups.entry(word.len()).or_default().push(word.to_string());
    }
    groups
}

fn main() {
    println!("{:?}", group_by_length(&["fig", "pear", "kiwi", "nut"]));
}
```

Output:
```text
{3: ["fig", "nut"], 4: ["pear", "kiwi"]}
```

The result owns its texts, so the caller can keep it after the input is gone.

### Key points

- `HashMap` finds values by key in constant time on average and has no fixed order.
- `entry(key).or_insert(x)` handles "insert or change" in one step.
- Keys need `Eq` and `Hash`, and a `BTreeMap` needs `Ord`.
- Use `VecDeque` for queues, `BTreeMap` for sorted keys and `BinaryHeap` for priorities.

### Questions

Question: How do you count words with a HashMap in Rust?
Answer: Loop over the words and write `*counts.entry(word).or_insert(0) += 1`. The entry call searches once, inserts 0 if the key is new, and returns a mutable reference that you increase. That avoids a second lookup and borrow problems.

Question: When do you choose BTreeMap over HashMap?
Answer: When you need the keys in order, a range of keys, or the smallest and largest key. It costs log n per operation. HashMap is faster for plain lookups but has no order.

Question: What must a type provide to be a key in a HashMap?
Answer: It must implement Eq and Hash, and equal keys must have equal hashes. Deriving both keeps them consistent. Floats are not allowed, because NaN breaks equality.

Question: Two runs of the same program print a HashMap in different orders. Why?
Answer: The hash function starts with a random seed, which protects against collision attacks, so the internal order differs. Never depend on it. Sort the entries before printing, or use a BTreeMap.
