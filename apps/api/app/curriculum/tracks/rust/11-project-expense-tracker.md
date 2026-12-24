---
title: Project, an expense tracker
level: advanced
---

## Step 1: types, parsing and rules
In this chapter you build a small but complete program: an expense tracker called `spend`. You type `spend add food 12.50 lunch`, and later `spend report`. At the end, the same logic also runs as a web service. The aim is not the feature list. It is to see how the parts of Rust fit together in a real project.

### Plan before you type

Write down what the program must know and what can go wrong.

- An **expense** has an id, a category, an amount and a note.
- Amounts are money, so they are whole cents in an integer, never floats.
- Categories are a fixed set: food, travel, home, other. That is an enum.
- Input comes from people, so parsing returns a `Result` with a clear error.

Then decide on the layout. The logic goes into a library, and the programs stay thin:

```text
spend/
  Cargo.toml
  src/
    lib.rs          pub mod money; pub mod expense; pub mod store;
    money.rs        Money and its parser
    expense.rs      Category, Expense, report
    store.rs        the trait Store and its file version
    main.rs         the command line program
    bin/server.rs   the web service
  tests/
    commands.rs     tests of the finished program
```

### Money as its own type

A newtype keeps cents apart from other numbers, and it is the only place that knows how to read and print amounts.

```rust
use std::fmt;
use std::iter::Sum;
use std::ops::Add;
use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Default)]
pub struct Money(u64);

#[derive(Debug, PartialEq)]
pub struct MoneyError(String);

impl FromStr for Money {
    type Err = MoneyError;

    fn from_str(text: &str) -> Result<Self, MoneyError> {
        let error = || MoneyError(format!("not an amount: {text}"));
        let (whole, part) = text.split_once('.').unwrap_or((text, "00"));
        let digits = |s: &str| s.bytes().all(|b| b.is_ascii_digit());
        if whole.is_empty() || part.len() != 2 || !digits(whole) || !digits(part) {
            return Err(error());
        }
        let whole: u64 = whole.parse().map_err(|_| error())?;
        let part: u64 = part.parse().map_err(|_| error())?;
        let cents = whole.checked_mul(100).and_then(|c| c.checked_add(part));
        cents.map(Money).ok_or_else(error)
    }
}

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.pad(&format!("{}.{:02}", self.0 / 100, self.0 % 100))
    }
}

impl Add for Money {
    type Output = Money;
    fn add(self, other: Money) -> Money {
        Money(self.0 + other.0)
    }
}

impl Sum for Money {
    fn sum<I: Iterator<Item = Money>>(items: I) -> Money {
        items.fold(Money::default(), Add::add)
    }
}

fn main() {
    let good = ["12.50", "3", "0.05"].map(|t| t.parse::<Money>().unwrap());
    println!("{} [{:>8}]", good.into_iter().sum::<Money>(), good[2]);
    for bad in ["12.5", "-3", "+1.00", ".50", "99999999999999999999"] {
        println!("{:?}", bad.parse::<Money>().is_err());
    }
}
```

Output:
```text
15.55 [    0.05]
true
true
true
true
true
```

Look at some decisions:

- The test for digits comes first, because `"+1".parse::<u64>()` succeeds. Standard parsers accept more than you may want.
- `checked_mul` and `checked_add` turn a huge number into an error and not into a wrong amount.
- `12.5` is refused. It could mean 12.05 or 12.50, and guessing with money is wrong.
- `f.pad` respects a width such as `{:>8}`, so tables line up.
- `Sum` lets us write `.sum::<Money>()` on an iterator.

### Category and expense

```rust
use std::collections::BTreeMap;
use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Category {
    Food,
    Travel,
    Home,
    Other,
}

impl FromStr for Category {
    type Err = String;

    fn from_str(text: &str) -> Result<Self, String> {
        match text.to_lowercase().as_str() {
            "food" => Ok(Self::Food),
            "travel" => Ok(Self::Travel),
            "home" => Ok(Self::Home),
            "other" => Ok(Self::Other),
            _ => Err(format!("unknown category: {text}")),
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Expense {
    pub id: u32,
    pub category: Category,
    pub cents: u64,
    pub note: String,
}

pub fn totals(expenses: &[Expense]) -> BTreeMap<Category, u64> {
    let mut totals = BTreeMap::new();
    for expense in expenses {
        *totals.entry(expense.category).or_default() += expense.cents;
    }
    totals
}

fn main() {
    let expense = |id, category: &str, cents| Expense {
        id,
        category: category.parse().unwrap(),
        cents,
        note: String::new(),
    };
    let list = [
        expense(1, "food", 1250),
        expense(2, "Travel", 300),
        expense(3, "food", 750),
    ];
    println!("{:?}", totals(&list));
    println!("{:?}", "toys".parse::<Category>());
}
```

Output:
```text
{Food: 2000, Travel: 300}
Err("unknown category: toys")
```

In the project, `cents` has the type `Money`. It is a plain number here so that this example stands alone. A `BTreeMap` gives a fixed order, so the report looks the same each time.

`totals` takes a slice and returns new data. It reads no file and prints nothing. Such **pure** functions are the easiest to test, so put as much logic as possible into them.

### Test the rules now

Put tests at the end of `money.rs`:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_and_prints_the_same_amount() {
        for text in ["0.00", "0.05", "12.50", "1000.99"] {
            assert_eq!(text.parse::<Money>().unwrap().to_string(), text);
        }
    }

    #[test]
    fn refuses_unclear_input() {
        for text in ["", ".", "1.5", "1.234", "1,50", "-1", "+1", " 1"] {
            assert!(text.parse::<Money>().is_err(), "accepted {text:?}");
        }
    }
}
```

The first test is a **round trip**: reading and printing must give back the same text. It covers two functions at once.

### Exercise

Should `Money` implement `Sub`, so that `a - b` works? Say what could go wrong and propose a method.

### Solution

The inner value is unsigned. `a - b` with a larger `b` panics in a debug build and wraps in a release build, which turns a small debt into a giant sum. A method that names the problem is better:

```rust
#[derive(Debug, Clone, Copy, PartialEq)]
struct Money(u64);

impl Money {
    fn minus(self, other: Money) -> Option<Money> {
        self.0.checked_sub(other.0).map(Money)
    }
}

fn main() {
    println!("{:?}", Money(500).minus(Money(200)));
    println!("{:?}", Money(200).minus(Money(500)));
}
```

Output:
```text
Some(Money(300))
None
```

The caller now has to decide what a missing amount means.

### Key points

- Start with the types: a newtype for money, an enum for a fixed set, and errors for bad input.
- Keep money in whole cents and use checked arithmetic.
- Put the logic into a library as functions without input and output.
- Test the borders and the round trip of parsing and printing.

### Questions

Question: Why do you store money as an integer and not as f64?
Answer: Floating point numbers are binary fractions and cannot hold 0.10 exactly, so sums drift by cents. Whole cents in an integer are exact, can be compared, and work as keys. I wrap them in a newtype so that they cannot be mixed up with other numbers.

Question: Why split a small program into lib.rs and main.rs?
Answer: Integration tests and other programs can import a library but not a binary. The logic then has no knowledge of arguments or printing, so it is easy to test, and the same code can serve a command line tool and a web service.

Question: What is wrong with accepting "12.5" as an amount?
Answer: It is not clear whether the user means 12.50 or made a typing error. For money, refusing unclear input with a good message is safer than guessing. The rule is then documented by a test.

## Step 2: storage and the command line
The rules work. Now the program must remember expenses and understand commands. Both are borders to the outside world, so we keep them separate from the rules.

### A trait for the store

The rest of the program should not know whether data is in a file, a database or memory.

```rust
pub trait Store {
    fn load(&self) -> Result<Vec<Expense>, StoreError>;
    fn save(&mut self, expenses: &[Expense]) -> Result<(), StoreError>;
}
```

`load` returns owned data. `save` takes a slice. The error type is our own, so callers do not depend on `io::Error`.

### The file format

A line per expense is easy to read and repair by hand: `1;food;1250;lunch`. The note can contain anything, so we must think about a semicolon or a line break inside it. The note comes last, so extra semicolons do no harm if we split into at most four parts. Line breaks are replaced when an expense is created.

```rust
#[derive(Debug, Clone, PartialEq)]
struct Expense {
    id: u32,
    category: String,
    cents: u64,
    note: String,
}

fn to_line(e: &Expense) -> String {
    format!("{};{};{};{}", e.id, e.category, e.cents, e.note)
}

fn from_line(number: usize, line: &str) -> Result<Expense, String> {
    let bad = |what: &str| format!("line {number}: {what}");
    let parts: Vec<&str> = line.splitn(4, ';').collect();
    let [id, category, cents, note] = parts[..] else {
        return Err(bad("expected 4 fields"));
    };
    Ok(Expense {
        id: id.parse().map_err(|_| bad("bad id"))?,
        category: category.to_string(),
        cents: cents.parse().map_err(|_| bad("bad amount"))?,
        note: note.to_string(),
    })
}

fn main() {
    let lunch = Expense {
        id: 1,
        category: "food".into(),
        cents: 1250,
        note: "lunch; with Bo".into(),
    };
    let line = to_line(&lunch);
    println!("{line}");
    println!("{}", from_line(1, &line).as_ref() == Ok(&lunch));
    println!("{:?}", from_line(7, "2;food;x;tea"));
    println!("{:?}", from_line(8, "2;food"));
}
```

Output:
```text
1;food;1250;lunch; with Bo
true
Err("line 7: bad amount")
Err("line 8: expected 4 fields")
```

The error names the line. Somebody who edited the file by hand will be grateful. In a bigger project you would use the crates `serde` and `serde_json`. A `#[derive(Serialize, Deserialize)]` on the struct then replaces both functions.

### Save without losing data

If the program stops in the middle of writing, the file is half empty. So write a new file first, and then rename it over the old one. A rename in the same folder replaces the file in one step.

```rust
use std::fs;
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};

struct FileStore {
    path: PathBuf,
}

impl FileStore {
    fn load(&self) -> io::Result<Vec<String>> {
        match fs::read_to_string(&self.path) {
            Ok(text) => Ok(text.lines().map(String::from).collect()),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(Vec::new()),
            Err(e) => Err(e),
        }
    }

    fn save(&self, lines: &[String]) -> io::Result<()> {
        let temporary = self.path.with_extension("tmp");
        let mut file = fs::File::create(&temporary)?;
        for line in lines {
            writeln!(file, "{line}")?;
        }
        file.sync_all()?;
        fs::rename(&temporary, &self.path)
    }
}

fn run(folder: &Path) -> io::Result<()> {
    let store = FileStore { path: folder.join("spend_demo_3.txt") };
    println!("{:?}", store.load()?);
    store.save(&["1;food;1250;lunch".to_string()])?;
    println!("{:?}", store.load()?);
    fs::remove_file(&store.path)
}

fn main() -> io::Result<()> {
    run(&std::env::temp_dir())
}
```

Output:
```text
[]
["1;food;1250;lunch"]
```

A missing file is not an error. It means that there are no expenses yet. `sync_all` asks the system to put the data on the disk before the rename. For many small lines you would add a `BufWriter`.

### Commands as an enum

First turn the arguments into a value, and act on it in a second step. Then you can test the parsing without running anything.

```rust
#[derive(Debug, PartialEq)]
enum Command {
    Add { category: String, amount: String, note: String },
    Report,
    Remove { id: u32 },
}

const USAGE: &str = "usage: spend add <category> <amount> [note] | \
report | remove <id>";

fn parse(args: &[String]) -> Result<Command, String> {
    let words: Vec<&str> = args.iter().map(String::as_str).collect();
    match words.as_slice() {
        ["add", category, amount, note @ ..] => Ok(Command::Add {
            category: category.to_string(),
            amount: amount.to_string(),
            note: note.join(" "),
        }),
        ["report"] => Ok(Command::Report),
        ["remove", id] => {
            let id = id.parse().map_err(|_| format!("bad id: {id}"))?;
            Ok(Command::Remove { id })
        }
        _ => Err(USAGE.to_string()),
    }
}

fn main() {
    for line in ["add food 12.50 lunch with Bo", "remove x", "help"] {
        let args: Vec<String> = line.split(' ').map(String::from).collect();
        println!("{:?}", parse(&args));
    }
}
```

Output:
```text
Ok(Add { category: "food", amount: "12.50", note: "lunch with Bo" })
Err("bad id: x")
Err("usage: spend add <category> <amount> [note] | report | remove <id>")
```

Slice patterns fit this job very well. `note @ ..` collects all remaining words. For more options and a full help text, use `clap` with its derive macro. The enum stays the same.

### A thin main

```rust
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match spend::run(&args, &mut std::io::stdout()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("spend: {error}");
            ExitCode::FAILURE
        }
    }
}
```

`run` is in the library. It parses, loads, changes, saves and writes to any `impl Write`. Results go to standard output, errors to the error output, and the exit code tells scripts whether it worked.

### Test the finished program

A file in `tests/` can start the real program. Cargo gives you its path in an environment variable at compile time:

```rust
use std::process::Command;

#[test]
fn unknown_command_fails_with_usage() {
    let output = Command::new(env!("CARGO_BIN_EXE_spend"))
        .arg("dance")
        .output()
        .unwrap();
    assert!(!output.status.success());
    let text = String::from_utf8_lossy(&output.stderr);
    assert!(text.contains("usage"));
}
```

You need only a few of these. Most tests stay at the level of `parse` and `totals`.

### Exercise

How do you choose the id for a new expense? Write `next_id(ids: &[u32]) -> u32`. Why is `ids.len() + 1` wrong?

### Solution

After an expense is removed, the length is smaller than the highest id. The next expense would then get an id that already exists.

```rust
fn next_id(ids: &[u32]) -> u32 {
    ids.iter().max().map_or(1, |highest| highest + 1)
}

fn main() {
    println!("{} {}", next_id(&[]), next_id(&[1, 5]));
}
```

Output:
```text
1 6
```

This is right for one user at a time. If several processes write at once, the store itself must give out ids, as a database does.

### Key points

- A trait at the border hides whether data is in a file, a database or memory.
- Write to a temporary file and rename it, so that a crash cannot destroy the old data.
- Turn arguments into an enum first and act on it afterwards.
- Results go to standard output, errors to the error output, and the exit code reports success.

### Questions

Question: How do you replace a file safely in a program that may crash at any time?
Answer: Write the new content to a temporary file in the same folder, flush it to disk, and rename it over the old one. The rename replaces the file in one step on common systems, so readers see either the old or the new content, never half of it.

Question: Why parse command line arguments into an enum before doing anything?
Answer: The parsing becomes a pure function that is easy to test, invalid input is refused before anything is changed, and match guarantees that every command is handled. The acting code gets checked values and no raw text.

Question: How do you test a command line program in Rust?
Answer: Test the logic as normal functions in the library, with an output parameter of type impl Write. Then add a few integration tests that start the real binary through CARGO_BIN_EXE and check exit code and output.

## Step 3: a web service and delivery
The same logic should now be reachable over HTTP, so that a phone app can use it. We use Axum, a web framework that builds on Tokio. It turns normal async functions into request handlers.

```toml
[dependencies]
axum = "0.8"
serde = { version = "1", features = ["derive"] }
tokio = { version = "1", features = ["full"] }
tracing = "0.1"
tracing-subscriber = "0.3"
```

### State and routes

```rust
use axum::{extract::State, routing::get, Json, Router};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

#[derive(Clone, Default)]
struct App {
    expenses: Arc<Mutex<Vec<Expense>>>,
}

#[derive(Clone, Serialize)]
struct Expense {
    id: u32,
    category: String,
    cents: u64,
}

#[derive(Deserialize)]
struct NewExpense {
    category: String,
    cents: u64,
}

fn router(app: App) -> Router {
    Router::new()
        .route("/expenses", get(list).post(create))
        .route("/expenses/{id}", get(show))
        .with_state(app)
}

async fn list(State(app): State<App>) -> Json<Vec<Expense>> {
    let expenses = app.expenses.lock().unwrap().clone();
    Json(expenses)
}
```

- `App` is cloned for every request. That is cheap, because the clone copies only the `Arc`.
- A handler asks for what it needs through its parameters. Axum calls these **extractors**: `State`, `Path` for parts of the address, `Query` for the part after `?`, and `Json` for the body.
- Whatever a handler returns must implement `IntoResponse`. `Json` sets the content type.
- The lock is held only for the clone. There is no await while it is held.

A separate `NewExpense` for input is on purpose. A client must not choose the id.

### Create, and errors as responses

```rust
use axum::{extract::Path, http::StatusCode, response::{IntoResponse, Response}};

enum ApiError {
    NotFound,
    Invalid(&'static str),
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            ApiError::NotFound => (StatusCode::NOT_FOUND, "not found"),
            ApiError::Invalid(why) => (StatusCode::BAD_REQUEST, why),
        };
        (status, Json(serde_json::json!({ "error": message })))
            .into_response()
    }
}

async fn create(
    State(app): State<App>,
    Json(new): Json<NewExpense>,
) -> Result<(StatusCode, Json<Expense>), ApiError> {
    if new.cents == 0 {
        return Err(ApiError::Invalid("cents must be positive"));
    }
    let mut expenses = app.expenses.lock().unwrap();
    let id = expenses.iter().map(|e| e.id).max().map_or(1, |id| id + 1);
    let expense = Expense { id, category: new.category, cents: new.cents };
    expenses.push(expense.clone());
    Ok((StatusCode::CREATED, Json(expense)))
}

async fn show(
    State(app): State<App>,
    Path(id): Path<u32>,
) -> Result<Json<Expense>, ApiError> {
    let expenses = app.expenses.lock().unwrap();
    let found = expenses.iter().find(|e| e.id == id).cloned();
    found.map(Json).ok_or(ApiError::NotFound)
}
```

(This part also needs the crate `serde_json`.) One place decides which error becomes which status code. Handlers use `?` and stay short. Do not send internal details, such as a database error, to the client. Log them, and answer with a general text.

`Json` must be the **last** parameter, because it reads the body, and a body can be read only once.

### Start and stop

```rust
#[tokio::main]
async fn main() -> std::io::Result<()> {
    tracing_subscriber::fmt::init();
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".into());
    let listener =
        tokio::net::TcpListener::bind(format!("0.0.0.0:{port}")).await?;
    tracing::info!(port, "listening");
    axum::serve(listener, router(App::default()))
        .with_graceful_shutdown(async {
            tokio::signal::ctrl_c().await.ok();
        })
        .await
}
```

`with_graceful_shutdown` stops taking connections when the future is ready, and lets running requests finish. In a container, also listen for the termination signal, with `tokio::signal::unix`.

Because `router` is a function, tests can send requests to it without opening a port, with `oneshot` from the crate `tower`.

### What a real service adds

- **A database.** Replace the vector by a connection pool, for example from `sqlx`. Its queries are async and use placeholders, so input cannot change the SQL.
- **Limits.** A timeout, a maximum body size and a limit for parallel requests, as layers from `tower-http`.
- **Observability.** A trace layer that writes a span per request, and metrics.
- **Health.** A route that says whether the service can work.
- **Authentication**, checked in one layer and not in each handler.

### Checks before every merge

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
cargo audit
cargo build --release --locked
```

### Deliver it

The result of a release build is a single file. A container image can be small:

```dockerfile
FROM rust:1-slim AS build
WORKDIR /app
COPY . .
RUN cargo build --release --locked --bin server

FROM debian:stable-slim
COPY --from=build /app/target/release/server /usr/local/bin/server
USER nobody
CMD ["server"]
```

The first stage has the compiler, and the second only the program. `USER nobody` means that the service does not run as root. The two images must have compatible system libraries. For a fully independent file, build for a `musl` target.

### Exercise

A colleague writes `let mut list = app.expenses.lock().unwrap(); audit(&new).await; list.push(expense);` in a handler. The compiler refuses with a long message that the handler does not fit. What is the reason, and how do you repair it?

### Solution

The guard `list` lives across an `.await`. A standard `MutexGuard` is not `Send`, so the future of the handler is not `Send` either, and Axum needs that to run it on any worker thread. The message is long because the bound is several layers deep. Move the await before the lock:

```rust
audit(&new).await;
app.expenses.lock().unwrap().push(expense);
```

This is also better for speed, because no other request waits for the audit call. When such a message is hard to read, put `#[axum::debug_handler]` above the handler to get a clearer one.

### Key points

- Handlers are async functions, and extractors in their parameters describe what they need.
- Shared state is an `Arc` inside a cloneable struct, and locks are never held across an await.
- One `IntoResponse` implementation turns your errors into status codes.
- Use a separate type for input, so clients cannot set fields such as the id.
- Run format, Clippy, tests and an audit in CI, and ship a small image with one program.

### Questions

Question: How do you share state between request handlers in Axum?
Answer: Put it in a struct that is cheap to clone, usually with an Arc inside, and register it with with_state. Handlers receive it through the State extractor. Data that changes needs a Mutex, an RwLock or, better, a database pool.

Question: How do you turn application errors into HTTP responses?
Answer: Define an error enum and implement IntoResponse for it, with one match that chooses status and message. Handlers return Result and use ?. Internal causes are logged and not sent to the client.

Question: The compiler says that your handler does not implement the Handler trait. What are common reasons?
Answer: The future is not Send, often because a lock guard or an Rc lives across an await. Or the body extractor is not the last parameter, or the return type does not implement IntoResponse. The debug_handler attribute gives a clearer message.

Question: Why do many Rust services ship in very small containers?
Answer: The release build is one native file without a runtime or interpreter. A multi-stage build compiles in a large image and copies only this file into a small one. That means faster starts, less to download and fewer packages with possible security problems.
