---
title: The basics
level: basic
---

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

### Key points

- The call moved the value, so the function now owns it and it is dropped there or passed on.

### Questions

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

### Key points

- The push needs a mutable borrow, which cannot exist together with a shared one.

### Questions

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

### Key points

- The type itself says that a value may be missing, and you cannot use the inside until you handle None.

### Questions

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

### Key points

- It returns early with that error, converting it to the function's error type if needed.

### Questions

Question: What does the ? operator do when the value is an Err, and what must be true of the function around it?
Answer: It returns early with that error, converting it to the function's error type if needed. The function must return a compatible type, such as Result, so there is a way to pass the error to the caller.
