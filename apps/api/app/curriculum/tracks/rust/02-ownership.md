---
title: Ownership and borrowing
level: basic
---

## Ownership, moves and drop
Memory that is freed too late is wasted. Memory that is freed twice, or used after it was freed, is a crash or a security hole. Rust prevents this with one idea that everything else rests on: every value has exactly one **owner**, and when the owner goes away, the value is freed.

### Stack and heap

You need a small picture of memory first. The **stack** holds the local variables of the functions that are running. It is fast, and each size must be known at compile time. The **heap** holds data whose size is known only at run time, such as text that a user typed. A program asks for a piece of heap memory and must give it back later.

A `String` uses both. The variable itself is three numbers on the stack: a pointer to the text, its length, and the capacity of the reserved memory. The text lies on the heap.

```text
stack: name            heap
+----------+-----+
| pointer  |  o--+---> | M | i | n | a |
| length   |  4  |
| capacity |  4  |
+----------+-----+
```

### The three rules

1. Each value has one owner, which is a variable, a field or an item of a collection.
2. There is only one owner at a time.
3. When the owner goes out of scope, the value is **dropped**: its memory is freed.

You can watch the third rule with a type that prints when it is dropped. The details of `impl Drop` come later.

```rust
struct Ticket(&'static str);

impl Drop for Ticket {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn main() {
    let _first = Ticket("first");
    {
        let _inner = Ticket("inner");
        println!("inside");
    }
    let _second = Ticket("second");
    println!("end of main");
}
```

Output:
```text
inside
drop inner
end of main
drop second
drop first
```

`inner` ends with its block. At the end of `main`, variables are dropped in reverse order. Nobody called a free function, and no collector ran.

### Assignment moves

```rust
fn main() {
    let a = String::from("mint");
    let b = a;
    println!("{b}");
}
```

Output:
```text
mint
```

`let b = a` copies the three numbers on the stack, but not the text. Now two variables point at one text. If both freed it, the memory would be freed twice. So Rust says that the value **moved**: `b` is the owner, and `a` can no longer be used. If you add `println!("{a}")`, you get this error:

```text
error[E0382]: borrow of moved value: `a`
2 |     let a = String::from("mint");
  |         - move occurs because `a` has type `String`, which does not
  |           implement the `Copy` trait
3 |     let b = a;
  |             - value moved here
```

A move is cheap, and it costs the same for a short and a very long text.

### Calls and results move too

Passing a value to a function moves it into the parameter. Returning a value moves it to the caller.

```rust
fn decorate(text: String) -> String {
    format!("* {text} *")
}

fn main() {
    let word = String::from("sale");
    let sign = decorate(word);
    println!("{sign}");
}
```

Output:
```text
* sale *
```

After the call, `word` is gone. It was dropped at the end of `decorate`. If a function only needs to look at a value, moving is the wrong tool. The next lesson shows the right one.

### Copy types

For small values such as numbers, a move and a copy are the same thing, because there is no heap memory behind them. Such types are marked with the trait `Copy`, and the old variable stays usable. All integers and floats, `bool`, `char`, shared references, and tuples and arrays of `Copy` types belong here.

```rust
fn main() {
    let a = 5;
    let b = a;
    println!("{a} {b}");

    let first = String::from("rye");
    let second = first.clone();
    println!("{first} {second}");
}
```

Output:
```text
5 5
rye rye
```

`clone` makes a full second copy, with its own heap memory. It is always written out, so you see the cost in the code. A type cannot be `Copy` if it, or one of its fields, frees something when it is dropped.

### Part of a value can move

Taking one field out of a struct or tuple moves that field, and the rest stays usable. The value as a whole cannot be used any more. You cannot move an item out of a vector by index, since that would leave a hole. Use `remove`, `pop` or `clone`.

### Exercise

This program does not compile. Say why, and repair it without `clone`.

```rust
fn length(text: String) -> usize {
    text.len()
}

fn main() {
    let title = String::from("Harbor");
    let size = length(title);
    println!("{title} {size}");
}
```

### Solution

The call moves `title` into the function, so it cannot be printed later. With what you know now, the function can give the text back together with the result:

```rust
fn length(text: String) -> (String, usize) {
    let size = text.len();
    (text, size)
}

fn main() {
    let title = String::from("Harbor");
    let (title, size) = length(title);
    println!("{title} {size}");
}
```

Output:
```text
Harbor 6
```

This is clumsy, and it is the reason why Rust has references.

### Key points

- Each value has one owner, and it is dropped when the owner goes out of scope.
- Assigning, passing and returning a value moves it, and the old name cannot be used.
- Numbers, `bool`, `char` and shared references are `Copy`, so they are copied and not moved.
- `clone` makes a full copy and is always visible in the code.

### Questions

Question: What is a move in Rust, and what does it cost?
Answer: A move passes the ownership of a value to a new owner. At machine level only the small part on the stack is copied, such as the pointer, length and capacity of a String. The heap data stays where it is, so a move is cheap, and the old variable is no longer usable.

Question: Why can a String not be a Copy type?
Answer: It owns heap memory that is freed when the String is dropped. If a simple copy were allowed, two owners would point at the same memory and free it twice. So String moves by default and needs an explicit clone.

Question: In which order are local variables dropped?
Answer: In the reverse order of their declaration, at the end of their scope. That is useful, because a later variable may refer to an earlier one.

Question: After passing a String to a function, why can you not use the variable any more?
Answer: The call moved the value into the parameter, so the function owns it and drops it at its end or passes it on. If you still need the value, pass a reference, or a clone if the function must own its copy.

## Borrowing with references
A function that measures a text should not have to own it. Rust calls it **borrowing** when code uses a value without owning it. You borrow by making a **reference** with `&`.

```rust
fn length(text: &String) -> usize {
    text.len()
}

fn main() {
    let title = String::from("Harbor");
    let size = length(&title);
    println!("{title} {size}");
}
```

Output:
```text
Harbor 6
```

`&title` is a reference to `title`, and `&String` is its type. The function reads the text through the reference. When the function ends, only the reference goes away, and `title` still owns the text.

A reference is a pointer with guarantees: it is never null, and the compiler proves that it always points at a living value.

### Mutable references

To let a function change a value, lend it with `&mut`. The variable must be `mut` as well.

```rust
fn add_tax(prices: &mut Vec<u32>, tax: u32) {
    for price in prices.iter_mut() {
        *price += tax;
    }
    prices.push(tax);
}

fn main() {
    let mut prices = vec![10, 20];
    add_tax(&mut prices, 2);
    println!("{prices:?}");
}
```

Output:
```text
[12, 22, 2]
```

`vec![10, 20]` makes a vector, which is a list that can grow. `iter_mut` hands out a mutable reference to each item. `*price` means the number behind the reference. The star is called the **dereference** operator. When you call a method, as in `prices.push`, Rust adds the star by itself.

The `&mut` at the call is a help for the reader: this function may change `prices`.

### The borrowing rule

At any moment, a value can have **either** any number of shared references `&`, **or** exactly one mutable reference `&mut`. Never both.

| Existing borrow | Another `&` | A new `&mut` |
|---|---|---|
| none | allowed | allowed |
| one or more `&` | allowed | error |
| one `&mut` | error | error |

This looks strict, but it removes real bugs. Look at this code, which does not compile:

```rust
fn main() {
    let mut scores = vec![3, 5];
    let first = &scores[0];
    scores.push(8);
    println!("{first}");
}
```

```text
error[E0502]: cannot borrow `scores` as mutable because it is also
              borrowed as immutable
```

`push` may need more room. Then it moves all items to a larger piece of memory and frees the old one. `first` would point at freed memory. In C++ this compiles and sometimes works. In Rust it is an error, always. The same rule stops you from changing a list while you loop over it, and it also prevents data races between threads.

### When a borrow ends

A borrow ends after its **last use**, not at the end of the block. So the repair is often only a change of order:

```rust
fn main() {
    let mut scores = vec![3, 5];
    let first = &scores[0];
    println!("{first}");
    scores.push(8);
    println!("{scores:?}");
}
```

Output:
```text
3
[3, 5, 8]
```

You can also copy a small value out: `let first = scores[0];` makes a new number and borrows nothing.

### No dangling references

A **dangling** reference points at something that no longer exists. This function tries to create one:

```rust
fn make_label() -> &String {
    let label = String::from("new");
    &label
}
```

`label` is dropped at the end of the function, so the reference would point nowhere. The compiler rejects it with "missing lifetime specifier". The correct answer is to return the `String` itself, which moves it to the caller.

### Which one to use for a parameter

| The function | Parameter |
|---|---|
| only reads | `&T` |
| changes the caller's value | `&mut T` |
| keeps the value or consumes it | `T` |
| reads a small `Copy` value such as a number | `T` |

Start with `&T`. If you find yourself writing `clone` to please the compiler, ask first whether a borrow would do.

### Exercise

Write `rename(name: &mut String)` that appends `" (old)"` to the text with `push_str`, and `is_long(name: &String) -> bool` that is true for more than 8 bytes. Call both on `String::from("report")` and print the name and the result.

### Solution

```rust
fn rename(name: &mut String) {
    name.push_str(" (old)");
}

fn is_long(name: &String) -> bool {
    name.len() > 8
}

fn main() {
    let mut name = String::from("report");
    rename(&mut name);
    println!("{name} {}", is_long(&name));
}
```

Output:
```text
report (old) true
```

The mutable borrow ends when `rename` returns, so a shared borrow is allowed on the next line. The next lesson shows a better type than `&String`.

### Key points

- `&value` borrows for reading, and `&mut value` borrows for changing.
- There may be many shared references or one mutable reference, never both.
- A borrow ends after its last use.
- A reference can never outlive the value that it points at.

### Questions

Question: State the borrowing rules of Rust.
Answer: At any time a value has either any number of shared references or exactly one mutable reference. And every reference must be valid, so it cannot outlive its value. The compiler checks both, and there is no cost at run time.

Question: Why does Rust not let you push to a vector while you hold a reference to one of its items?
Answer: push needs a mutable borrow, which cannot exist together with a shared one that is used later. The reason is real: the push may move the items to new memory, and the old reference would then point at freed memory.

Question: How does the borrowing rule prevent data races?
Answer: A data race needs two accesses at the same time, at least one of them writing, without synchronization. Since a mutable reference is exclusive, no other thread can hold a reference to the same data. Sharing with changes is possible only through types such as Mutex that control the access.

Question: When should a function take T, and when &T?
Answer: Take T when the function needs to keep the value, for example to store it in a struct, or to consume it. Take &T when it only reads. For small Copy types such as i32, passing the value itself is simplest.

## Slices of arrays, vectors and strings
Functions often need only a part of a list or a text. You could pass the whole list and two positions, but then nothing ties the positions to the list. If the list changes, the positions are wrong and nobody notices. A **slice** solves this: it is a reference to a row of items inside another collection.

```rust
fn main() {
    let temps = [18, 21, 25, 19, 16];
    let middle = &temps[1..4];
    println!("{middle:?} {}", middle.len());
    println!("{:?} {:?}", &temps[..2], &temps[3..]);
}
```

Output:
```text
[21, 25, 19] 3
[18, 21] [19, 16]
```

`&temps[1..4]` borrows the items at positions 1, 2 and 3. If you leave out a side of the range, it goes to the start or the end. The type is `&[i32]`. It holds two things: a pointer to the first item and a length. No items are copied.

Because a slice is a borrow, the rules of the last lesson apply. As long as you use `middle`, nobody can change the array.

### Slices as parameters

A slice can come from an array, a vector or another slice. So a function that takes `&[T]` serves all of them.

```rust
fn largest(numbers: &[i32]) -> Option<i32> {
    let mut best = *numbers.first()?;
    for &n in numbers {
        if n > best {
            best = n;
        }
    }
    Some(best)
}

fn main() {
    let list = vec![4, 9, 2];
    let array = [7, 1];
    println!("{:?}", largest(&list));
    println!("{:?}", largest(&array));
    println!("{:?}", largest(&list[2..]));
    println!("{:?}", largest(&[]));
}
```

Output:
```text
Some(9)
Some(7)
Some(2)
None
```

`first()` returns an `Option`, which is "a value or nothing". The `?` leaves the function with `None` when there is nothing. Both are covered soon. In `for &n in numbers`, the pattern `&n` takes the number out of each reference.

`&list` has the type `&Vec<i32>`, but the function wants `&[i32]`. Rust converts it by itself. This is called **deref coercion**. So write `&[T]` in a signature, never `&Vec<T>`: it accepts more and loses nothing.

A mutable slice, `&mut [T]`, lets you change items but not add or remove any. `sort`, `reverse` and `swap` work on it.

### String slices

Text has its own slice type, `&str`, read as "string slice". It points at a piece of text that somebody else owns.

```rust
fn first_word(text: &str) -> &str {
    match text.find(' ') {
        Some(position) => &text[..position],
        None => text,
    }
}

fn main() {
    let line = String::from("order 42 shipped");
    println!("{}", first_word(&line));
    println!("{}", first_word("single"));
    println!("{}", first_word(&line[6..]));
}
```

Output:
```text
order
single
42
```

A text in quotes in your source code, such as `"single"`, is already a `&str`. It points into the program file itself, and it lives as long as the program. Its full type is `&'static str`.

For parameters, the same advice holds: take `&str`, not `&String`. A `&String` converts to `&str` by itself.

### What a slice protects you from

Suppose `first_word` returned the position of the space, and not a slice. Then this would compile and be wrong:

1. Find the position in the text, for example 5.
2. Clear the text.
3. Use position 5, which means nothing now.

With a slice, step 2 is refused, because the text is still borrowed. The error appears at compile time, in the place where the mistake is.

### Panics with ranges

If a range goes past the end, or its start is larger than its end, the program panics. `get` with a range returns an `Option` and never panics:

```rust
fn main() {
    let data = [1, 2, 3];
    println!("{:?}", data.get(1..3));
    println!("{:?}", data.get(1..9));
    if let [first, .., last] = data {
        println!("{first} {last}");
    }
    let (left, right) = data.split_at(1);
    println!("{left:?} {right:?}");
}
```

Output:
```text
Some([2, 3])
None
1 3
[1] [2, 3]
```

You can also take slices apart with patterns, and `..` stands for "any number of items". Other methods to know are `chunks(n)`, `windows(n)`, `contains`, `iter`, `concat` and `binary_search`.

### Exercise

Write `average(values: &[f64]) -> f64`. It returns `0.0` for an empty slice. Print the average of all of `vec![2.0, 4.0, 9.0]` and of its last two items.

### Solution

```rust
fn average(values: &[f64]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    values.iter().sum::<f64>() / values.len() as f64
}

fn main() {
    let values = vec![2.0, 4.0, 9.0];
    println!("{} {}", average(&values), average(&values[1..]));
}
```

Output:
```text
5 6.5
```

`sum::<f64>()` says which type the sum has. `as f64` converts the length, because Rust does not mix number types.

### Key points

- A slice is a pointer and a length that borrow part of a collection.
- Take `&[T]` and `&str` as parameters, because they accept more than `&Vec<T>` and `&String`.
- Text in quotes is a `&'static str`.
- A range out of bounds panics, and `get` with a range returns an `Option`.

### Questions

Question: What is a slice in Rust, and what does it consist of?
Answer: A slice is a borrowed view of consecutive items in an array, a vector or a text. As a reference it holds a pointer to the first item and the length. It owns nothing and copies nothing.

Question: Why should a function take &str and not &String?
Answer: &str accepts a literal, a whole String and any part of a text, and a &String converts to it by itself. With &String, a caller who has only a literal must create a String first, which costs an allocation for nothing.

Question: What is the difference between an array and a slice?
Answer: An array owns its items, and its length is part of its type. A slice borrows items from something else, and its length is known only at run time. So one function with a slice parameter works for arrays of all lengths and for vectors.

## Strings and UTF-8
Text looks simple until the first name with an accent arrives. Rust makes you see the details early, which feels heavy at first and saves you from broken text later.

### Two types

| Type | Owns the text | Can grow | Typical use |
|---|---|---|---|
| `String` | yes, on the heap | yes | a field in a struct, text you build |
| `&str` | no, it borrows | no | parameters, literals, parts of a text |

```rust
fn main() {
    let literal: &str = "tea";
    let mut owned: String = literal.to_string();
    owned.push(' ');
    owned.push_str("house");
    let joined = format!("{owned} no. {}", 5);
    println!("{joined}");
    let plus = owned + "!";
    println!("{plus}");
}
```

Output:
```text
tea house no. 5
tea house!
```

`"tea".to_string()`, `String::from("tea")`, `"tea".to_owned()` and `"tea".into()` all make a `String`. `push` adds one character, and `push_str` adds a text. `format!` works like `println!` and returns the text. The `+` operator takes over the left `String`, so `owned` cannot be used after that line. For more than two parts, `format!` is easier to read.

### Bytes, characters and what people see

A Rust string is always valid **UTF-8**. In UTF-8, a character takes one to four bytes. Simple Latin letters take one, `é` takes two, and many others take three or four.

```rust
fn main() {
    let word = "né!";
    println!("{} bytes", word.len());
    println!("{} chars", word.chars().count());
    println!("{:?}", word.bytes().collect::<Vec<u8>>());
    for (position, letter) in word.char_indices() {
        println!("{position} {letter}");
    }
}
```

Output:
```text
4 bytes
3 chars
[110, 195, 169, 33]
0 n
1 é
3 !
```

`len` counts **bytes**. `chars` walks through the characters, and `char_indices` adds the byte position of each. `collect` gathers the results into a vector.

This is why `word[1]` does not compile. What should it mean? Byte 1 is half of the `é`. Rust refuses to guess. To get the second character, write `word.chars().nth(1)`, which returns an `Option`. It has to walk from the start, so it is slow in a loop over a long text.

You can slice with byte positions, `&word[0..1]`. But if a position falls inside a character, the program panics. Take positions from `find` or `char_indices`, not from arithmetic. The method `get(0..2)` returns `None` in that case.

> What a person sees as one letter can even be several `char` values, such as a letter plus a separate accent, or a flag. The standard library does not group them. When you need that, for example to shorten a name for display, use a library for grapheme clusters.

### Everyday methods

```rust
fn main() {
    let line = "  Name: Omar Diaz ";
    let line = line.trim();
    println!("{}", line.starts_with("Name"));
    if let Some((key, value)) = line.split_once(": ") {
        println!("{} = {}", key.to_lowercase(), value);
    }
    let parts: Vec<&str> = "red,green,,blue".split(',').collect();
    println!("{parts:?}");
    println!("{}", ["a", "b", "c"].join("-"));
    println!("{}", "one two".replace("two", "three"));
    println!("{}", "abc".chars().rev().collect::<String>());
    println!("{:?} {:?}", "17".parse::<i32>(), "x".parse::<i32>().is_err());
}
```

Output:
```text
true
name = Omar Diaz
["red", "green", "", "blue"]
a-b-c
one three
cba
Ok(17) true
```

| Method | Result |
|---|---|
| `trim`, `trim_start`, `trim_end` | a slice without outer spaces |
| `split(',')`, `split_whitespace`, `lines` | the parts, one after the other |
| `split_once(':')` | the two sides, or `None` |
| `find('x')` | the byte position, or `None` |
| `strip_prefix("--")` | the rest, or `None` |
| `replace(a, b)` | a new `String` |
| `parse::<T>()` | the value, or an error |

Methods that only cut return `&str` and allocate nothing. Methods that change letters must build a new `String`.

### Building long text

A `String` grows by reserving more memory than it needs, so many `push_str` calls are efficient. If you know the final size, `String::with_capacity(n)` avoids moving the text around. Do not write `text = text + &part` with a `format!` in a loop. That creates a new string each time.

### Other text types

`OsString` and `PathBuf` hold file names, which may not be valid UTF-8. Bytes from a file or the network are a `Vec<u8>`. `String::from_utf8(bytes)` checks them and returns an error for invalid data, and `String::from_utf8_lossy` puts a replacement character in place of broken bytes.

### Exercise

Write `initials(name: &str) -> String` that takes the first character of each word in upper case. `initials("élodie van dam")` gives `ÉVD`.

### Solution

```rust
fn initials(name: &str) -> String {
    let mut result = String::new();
    for word in name.split_whitespace() {
        if let Some(first) = word.chars().next() {
            result.extend(first.to_uppercase());
        }
    }
    result
}

fn main() {
    println!("{}", initials("élodie van dam"));
}
```

Output:
```text
ÉVD
```

`to_uppercase` on a `char` returns several characters, because some letters become two in upper case. `extend` adds them all. A version with `&word[..1]` would panic at `é`.

### Key points

- `String` owns text and can grow, and `&str` borrows text.
- Strings are UTF-8: `len` counts bytes, and `chars` walks through characters.
- You cannot index a string with a number, and slicing in the middle of a character panics.
- Methods such as `trim` and `split` return slices without copying.

### Questions

Question: What is the difference between String and &str?
Answer: A String owns its text on the heap and can grow. A &str is a borrowed view of text that lives somewhere else, in a String or in the program itself. Functions usually take &str and return String when they create new text.

Question: Why can you not write text[0] on a String?
Answer: Text is stored as UTF-8, where a character takes one to four bytes. An index could mean a byte or a character, and the byte could be only a part of a character. Rust makes you choose, with bytes, chars or a checked slice.

Question: A program cuts names to 10 bytes with &name[..10] and crashes for some users. Why?
Answer: For some names, or names shorter than ten bytes, position 10 is past the end or inside a character that takes several bytes, and slicing there panics. Take the first characters with chars().take(10), or find a valid boundary with char_indices.

Question: What does the plus operator do with two strings?
Answer: The left side must be a String and is moved. The right side is a &str that is appended to it, and the result is the same String, perhaps with new memory. That is why the left variable cannot be used afterwards.

## Read and fix ownership errors
Every newcomer spends some weeks arguing with the part of the compiler called the **borrow checker**. It gets easier once you know that nearly all complaints belong to a few groups, and each group has a few standard repairs. This lesson collects them.

### How to read an error

```text
error[E0382]: borrow of moved value: `names`
 --> src/main.rs:6:20
  |
4 |     let names = vec!["Ada", "Lin"];
  |         ----- move occurs because `names` has type `Vec<&str>`
5 |     for name in names {
  |                 ----- `names` moved due to this implicit call
6 |     println!("{}", names.len());
  |                    ^^^^^ value borrowed here after move
help: consider iterating over a slice of the `Vec<&str>`'s content
  |
5 |     for name in &names {
  |                 +
```

Read it in this order. The first line names the problem. The arrow gives file, line and column. The marked lines tell the story: where the value was created, where it moved, where it was used. At the end, "help" often shows the exact repair. `rustc --explain E0382` prints a longer text with examples.

Fix the **first** error first. Later ones are often only consequences.

### Used after a move (E0382)

A value was given away and is used again. Repairs, in the order in which you should try them:

1. Borrow at the first use: `&names` in the loop, or `&T` as the parameter.
2. Change the order, so that the move comes last.
3. `clone` if both sides truly need their own copy.

```rust
fn main() {
    let names = vec!["Ada", "Lin"];
    for name in &names {
        println!("{name}");
    }
    println!("{}", names.len());
}
```

Output:
```text
Ada
Lin
2
```

`for name in names` consumes the vector. `for name in &names` borrows it.

### Shared and mutable at once (E0502, E0499)

You still use a reference while you try to change its owner. The usual repairs are:

- Finish reading before you change. Move the last use up.
- Copy the small value that you need, for example a number or a length.
- Collect what you want to change in a first step, and change it in a second.

```rust
fn main() {
    let mut stock = vec![5, 0, 7, 0];
    let last = stock[stock.len() - 1];
    stock.push(last + 1);

    let empty: Vec<usize> =
        (0..stock.len()).filter(|&i| stock[i] == 0).collect();
    for i in empty {
        stock[i] = 10;
    }
    println!("{stock:?}");
}
```

Output:
```text
[5, 10, 7, 10, 1]
```

The first step makes a list of positions and ends its borrow. The second step is then free to change the items. (Here, `iter_mut` would be even simpler. The two steps help when the decision needs the whole list.)

### Two parts of one value

The compiler knows that two fields of a struct are different places, so you may borrow them mutably at the same time. It does not know this for two positions in a vector, since it cannot prove that the positions differ.

```rust
struct Game {
    score: u32,
    history: Vec<u32>,
}

fn main() {
    let mut game = Game { score: 5, history: vec![] };
    let score = &mut game.score;
    game.history.push(*score);
    *score += 1;
    println!("{} {:?}", game.score, game.history);

    let mut lanes = [1, 2, 3, 4];
    let (left, right) = lanes.split_at_mut(2);
    left[0] += right[1];
    lanes.swap(1, 2);
    println!("{lanes:?}");
}
```

Output:
```text
6 [5]
[5, 3, 2, 4]
```

`split_at_mut` gives two mutable slices that cannot overlap, and `swap` exchanges two items.

The knowledge about fields ends at a method call. If you call `game.add_history()` with `&mut self`, the **whole** struct is borrowed. When this blocks you, pass only the field to a free function, or split the struct into two.

### Cannot move out of a borrow (E0507)

You hold only a reference and try to take the value itself, for example a `String` out of `&mut Task`. Leave something in its place:

```rust
fn main() {
    let mut title = Some(String::from("draft"));
    let slot = &mut title;
    let taken = slot.take();
    println!("{taken:?} {slot:?}");

    let mut names = vec![String::from("Ada")];
    let old = std::mem::replace(&mut names[0], String::from("Lin"));
    let all = std::mem::take(&mut names);
    println!("{old} {all:?} {names:?}");
}
```

Output:
```text
Some("draft") None
Ada ["Lin"] []
```

`Option::take` leaves `None`. `std::mem::replace` puts a new value in and hands out the old one. `std::mem::take` leaves the default value, such as an empty vector. Remember these three. They solve many problems that look impossible.

### Returns a reference to a local variable (E0515, E0106)

The value would be dropped at the end of the function. Return the owned value. A reference can come out of a function only if it points into something that came in, or into constant data.

### When the design is the problem

If the errors do not stop, the data often has no clear owner. Ask: who owns this value, and who only looks at it? Let one struct own the data and let others refer to it by a position or an id. Pass references down into functions, and store owned values in structs. Structs full of references are possible, but they are an advanced tool.

### Exercise

This function should empty a list of messages and return its old content. The compiler says "cannot move out of `*inbox` which is behind a mutable reference". Repair it.

```rust
fn drain_inbox(inbox: &mut Vec<String>) -> Vec<String> {
    let old = *inbox;
    *inbox = Vec::new();
    old
}
```

### Solution

```rust
fn drain_inbox(inbox: &mut Vec<String>) -> Vec<String> {
    std::mem::take(inbox)
}

fn main() {
    let mut inbox = vec!["hi".to_string(), "bye".to_string()];
    let old = drain_inbox(&mut inbox);
    println!("{old:?} {}", inbox.len());
}
```

Output:
```text
["hi", "bye"] 0
```

The first version would leave `inbox` without a value for a moment, and Rust allows no such moment. `take` swaps both in one step.

### Key points

- Read the first error from top to bottom, and look at "help" at the end.
- After a move, try to borrow first, then change the order, and clone last.
- End a shared borrow before you change its owner.
- `take`, `replace` and `split_at_mut` solve moves out of borrows and two mutable parts.
- Repeated errors often show that the data has no clear owner.

### Questions

Question: What is the difference between `for x in items` and `for x in &items`?
Answer: The first takes ownership of the collection, so each x is an owned item and the collection is gone after the loop. The second borrows it, so each x is a reference and the collection can be used again.

Question: What does std::mem::take do, and when do you need it?
Answer: It moves a value out of a mutable reference and leaves the default value of the type in its place. You need it when you have only &mut access but want to own the content, for example to empty a buffer and process it.

Question: Is it bad to use clone to satisfy the borrow checker?
Answer: Not always. A clone of a small value in code that is not critical is fine and can keep the design simple. But a clone in a hot loop, or clones everywhere, usually mean that a borrow or a clearer owner would be better. A clone also does not share later changes.

Question: Why can you borrow two fields of a struct mutably at once, but not through two methods?
Answer: Inside one function, the compiler sees that the fields are different places. A method with &mut self borrows the whole struct, and the compiler judges the call only by its signature. So a second mutable borrow conflicts with it.
