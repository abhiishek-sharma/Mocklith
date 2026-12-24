---
title: Errors, state, modules and projects
level: intermediate
---

## Options, results and exceptions
A lookup may find nothing. A text may not be a number. OCaml has no null pointer, so a function must say in its type that it can fail. There are three tools, and choosing between them is a common interview topic.

| Tool | Meaning | In the type? |
|---|---|---|
| `'a option` | `Some x` or `None`: may be missing | yes |
| `('a, 'e) result` | `Ok x` or `Error e`: failed for a reason | yes |
| exception | leaves the function at once | no |

### Options

`int_of_string_opt "12"` gives `Some 12`, and `int_of_string_opt "x"` gives `None`. You cannot use the number before you handle both cases, so nobody forgets the check. Some helpers save a `match`:

- `Option.value opt ~default:0` gives the value or a default.
- `Option.map f opt` applies `f` if there is a value.
- `Option.bind opt f` goes on with a function that itself returns an option.

### Results

A result carries a reason. When several steps can fail, nested matches become hard to read. A **binding operator** helps. Define `let*` as `Result.bind`, and each line runs only if the one before was `Ok`. The first error ends the chain.

```ocaml
let ( let* ) = Result.bind

let parse_port text =
  match int_of_string_opt text with
  | Some n -> Ok n
  | None -> Error "not a number"

let check_range n =
  if n >= 1 && n <= 65535 then Ok n else Error "out of range"

let read_port text =
  let* n = parse_port text in
  check_range n

let show = function
  | Ok n -> Printf.printf "port %d\n" n
  | Error reason -> Printf.printf "error: %s\n" reason

let () = List.iter (fun t -> show (read_port t)) [ "8080"; "99999"; "abc" ]
```

Output:
```text
port 8080
error: out of range
error: not a number
```

`let* n = parse_port text in rest` means `Result.bind (parse_port text) (fun n -> rest)`. All steps in one chain need the same error type. In a larger program, use a variant for errors, such as `Error (Not_a_number text)`. The caller can then match on it, and only the outer layer turns it into text.

### Exceptions

An exception is declared with `exception` and thrown with `raise`. You catch it with `try ... with` or inside a `match`.

```ocaml
exception Out_of_stock of string

let take name count =
  if count = 0 then raise (Out_of_stock name) else count - 1

let () =
  (try
     Printf.printf "left %d\n" (take "tea" 3);
     Printf.printf "left %d\n" (take "milk" 0)
   with Out_of_stock name -> Printf.printf "no %s\n" name);
  match List.find (fun n -> n > 5) [ 1; 2 ] with
  | n -> Printf.printf "found %d\n" n
  | exception Not_found -> print_endline "nothing found"
```

Output:
```text
left 2
no milk
nothing found
```

Exceptions are fast in OCaml, so some code uses them to leave a deep search early. The problem is that they do not appear in the type. A caller cannot see that `List.find` may raise `Not_found`. For this reason many functions of the standard library have a safe partner whose name ends in `_opt`.

| Exception | Raised by |
|---|---|
| `Not_found` | `List.find`, `Hashtbl.find`, `List.assoc` |
| `Failure text` | `failwith text`, `int_of_string`, `List.hd` |
| `Invalid_argument text` | `invalid_arg text`, wrong positions |
| `Division_by_zero` | integer division |
| `End_of_file` | reading past the end |
| `Stack_overflow` | too deep recursion |

`try ... with _ ->` catches everything, also mistakes in your own code and memory problems. Name the exception that you expect.

### Cleaning up

`Fun.protect ~finally:(fun () -> close file) (fun () -> work file)` runs the first function in every case, also after an exception. Use it for everything that must be closed.

### How to choose

- Missing is normal, and there is nothing to explain: **option**.
- The caller should react to the reason: **result**.
- A mistake in the program, or a failure that only the outermost level can handle: **exception**. `invalid_arg` tells the caller that it broke a rule.

At the border of your module, turn exceptions of a library into results if your callers should handle them.

### Finding where an exception came from

Set the variable `OCAMLRUNPARAM=b` when you run the program. It then prints the chain of calls for an exception that nobody caught.

### Exercise

Write `sum_all`, which takes a list of texts and returns `Ok total`, or `Error text` with the first text that is not a number.

### Solution

```ocaml
let sum_all texts =
  let rec go total = function
    | [] -> Ok total
    | text :: rest -> (
        match int_of_string_opt text with
        | Some n -> go (total + n) rest
        | None -> Error text)
  in
  go 0 texts

let show = function
  | Ok n -> Printf.printf "%d\n" n
  | Error text -> Printf.printf "bad: %s\n" text

let () =
  show (sum_all [ "4"; "5" ]);
  show (sum_all [ "4"; "x"; "y" ])
```

Output:
```text
9
bad: x
```

The inner `match` stands in parentheses. Without them, later cases of the outer match would belong to the inner one.

### Key points

- OCaml has no null. A missing value is an `option`.
- A `result` carries the reason and shows in the type.
- `let*` with `Result.bind` stops at the first error.
- Exceptions are fast but invisible in the type.
- Never catch all exceptions with `_`.

### Questions

Question: Why might you prefer a result type over an exception for a failure the caller should handle?
Answer: The result shows in the function's type, so the caller must deal with the error case. An exception is not visible in the type and is easy to forget.

Question: What does `let*` do when it is defined as Result.bind?
Answer: It runs the step on the right. If the step gives Ok, the value gets a name and the rest runs. If it gives Error, the rest is skipped and the error is the result of the whole expression.

Question: Why do both List.find and List.find_opt exist?
Answer: `List.find` raises Not_found, which is short when the item must exist. `List.find_opt` returns an option, so the type reminds you of the missing case. New code should normally use the second one.

Question: What is wrong with `try f () with _ -> 0`?
Answer: It also hides mistakes such as a wrong index, a failed assertion or a stack overflow. The program goes on with a wrong value. Catch only the exceptions that you expect.

## Refs, arrays and hash tables
Most OCaml values never change. Some problems are easier or faster with change: a counter, a cache, a table that grows. OCaml offers this openly, and the types show it.

### Refs

A **ref** is a box with one value that can be replaced. `ref 0` creates it, `!count` reads it, and `count := 5` writes it.

```ocaml
let () =
  let count = ref 0 in
  for i = 1 to 4 do
    count := !count + i
  done;
  Printf.printf "%d\n" !count;
  let n = ref 100 in
  let steps = ref 0 in
  while !n > 1 do
    n := !n / 2;
    incr steps
  done;
  Printf.printf "%d\n" !steps
```

Output:
```text
10
6
```

`for i = 1 to 4 do ... done` includes both ends, and `downto` counts down. `incr` adds one. There is no `break`. Use a `while` with a condition, a recursive function, or an exception. In OCaml, `!` means "read the ref". The word for logical "not" is `not`.

If you write `let a = ref 1 in let b = a in`, both names lead to the same box. A change through `b` is visible through `a`.

### Arrays

An array has a fixed length and gives each item in constant time. Its items can be changed.

```ocaml
let () =
  let scores = [| 5; 9; 2 |] in
  scores.(0) <- 7;
  Array.sort compare scores;
  Array.iter (Printf.printf "%d ") scores;
  print_newline ();
  Printf.printf "%d %d\n" (Array.length scores) (Array.fold_left max 0 scores);

  let shared = Array.make 2 [| 0; 0 |] in
  shared.(0).(1) <- 5;
  Printf.printf "%d\n" shared.(1).(1);
  let grid = Array.make_matrix 2 2 0 in
  grid.(0).(1) <- 5;
  Printf.printf "%d\n" grid.(1).(1)
```

Output:
```text
2 7 9 
3 9
5
0
```

`shared` shows a classic trap. `Array.make 2 row` puts the **same** row into both places. `Array.make_matrix`, or `Array.init 2 (fun _ -> Array.make 2 0)`, creates separate rows.

`Array.sort` changes the array in place and returns `unit`. Reading outside the bounds raises `Invalid_argument "index out of bounds"`. Version 5.2 adds the module `Dynarray`, an array that can grow.

### Hash tables

A `Hashtbl` finds a value by its key in constant time on average.

```ocaml
let count_letters text =
  let table = Hashtbl.create 16 in
  String.iter
    (fun c ->
      let old = Option.value (Hashtbl.find_opt table c) ~default:0 in
      Hashtbl.replace table c (old + 1))
    text;
  Hashtbl.fold (fun c n rest -> (c, n) :: rest) table [] |> List.sort compare

let () =
  List.iter (fun (c, n) -> Printf.printf "%c%d " c n) (count_letters "banana");
  print_newline ()
```

Output:
```text
a3 b1 n2 
```

- The number in `create` is only a guess of the size. The table grows by itself.
- Use `replace`. `Hashtbl.add` keeps the old value under the new one, and `Hashtbl.remove` brings it back. That is rarely what you want.
- The order of the items is not defined, so sort before you print.
- A key must not change after it was added.
- `Hashtbl.find` raises `Not_found`, so prefer `find_opt`.
- Do not add or remove entries while `Hashtbl.iter` runs. The result is not defined. Collect the keys first.

### Map or Hashtbl

The standard library also has `Map`, a table that never changes. Adding returns a new map.

| Question | `Hashtbl` | `Map` |
|---|---|---|
| Changes in place | yes | no, returns a new map |
| Cost of a lookup | constant on average | grows with the logarithm |
| Order of items | none | sorted by key |
| Old versions stay valid | no | yes |
| Needs | a hash of the key | a compare function |

Use a `Map` when you pass the table around or need sorted keys. Use a `Hashtbl` for speed in one place. The lesson on functors shows how to create a map.

### Where change belongs

Hide a mutable value inside a function or a module, and offer functions to the outside. A function that uses a ref inside and returns a normal value is still easy to test. Trouble comes from refs at the top level that many functions change.

### Exercise

Write `memo f`, which returns a function that remembers results of `f` in a hash table. Show with a counter that the second call does not run `f` again.

### Solution

```ocaml
let memo f =
  let table = Hashtbl.create 16 in
  fun x ->
    match Hashtbl.find_opt table x with
    | Some result -> result
    | None ->
        let result = f x in
        Hashtbl.add table x result;
        result

let () =
  let runs = ref 0 in
  let slow n =
    incr runs;
    n * n
  in
  let fast = memo slow in
  let a = fast 9 in
  let b = fast 9 in
  Printf.printf "%d %d %d\n" a b !runs
```

Output:
```text
81 81 1
```

The table is created once, when `memo slow` runs, and the returned function keeps it. If `Hashtbl.create` stood after `fun x ->`, each call would get an empty table.

### Key points

- `ref`, `!` and `:=` give you a value that can change.
- `Array.make n row` shares one row. Use `Array.make_matrix` or `Array.init`.
- Use `Hashtbl.replace` and `Hashtbl.find_opt`.
- `Map` never changes and is sorted, while `Hashtbl` changes in place.
- Keep mutable values inside a function or module.

### Questions

Question: What is the difference between Hashtbl.add and Hashtbl.replace?
Answer: `replace` sets the value for the key. `add` puts a new value on top and keeps the old one hidden, so removing the new one brings the old one back. For a normal table, replace is right.

Question: Why does changing one cell of `Array.make 3 (Array.make 3 0)` change three cells?
Answer: The inner array is created once, and all three places lead to it. A change in one row is a change in the shared array. Create separate rows with Array.make_matrix or Array.init.

Question: When do you prefer Map over Hashtbl?
Answer: When old versions must stay valid, when the table is passed between functions or threads, or when I need the keys in order. Hashtbl is faster for a table that is filled and read in one place.

Question: How can a function use mutable state and still be easy to reason about?
Answer: The ref or table is created inside the function and never leaves it. From outside, the same input gives the same result. The change is only a detail of how it works.

## Modules that hide their insides
A **module** is a named group of types and functions. Every OCaml file is a module: `cart.ml` becomes the module `Cart`, and others write `Cart.total`. Modules are the main tool to structure OCaml programs, and they do more than packages in other languages, because they can hide how a type is made.

### Structures and signatures

The content of a module is a **structure**, `struct ... end`. Its description is a **signature**, `sig ... end`. What is not in the signature is not visible outside.

```ocaml
module Email : sig
  type t
  val of_string : string -> t option
  val to_string : t -> string
end = struct
  type t = string
  let of_string s = if String.contains s '@' then Some s else None
  let to_string s = s
end

let check text =
  match Email.of_string text with
  | Some email -> print_endline ("valid: " ^ Email.to_string email)
  | None -> print_endline "invalid"

let () =
  check "asha@example.com";
  check "asha"
```

Output:
```text
valid: asha@example.com
invalid
```

The signature says only `type t`, without what it is. This makes the type **abstract**. Outside code can hold an `Email.t`, but it cannot see that it is a string. It cannot make one from any text either. So every `Email.t` in the program has passed the check in `of_string`. You can later store the name and the host in a record, and no user of the module must change.

The price is that you must offer every function that users need, such as comparing and printing.

The name `t` for the main type of a module is a strong habit. `Email.t` reads well, and the functors in the standard library expect it.

### Files

For a file, the signature goes into a second file with the ending `.mli`.

```ocaml
(* cart.mli *)
type t

val empty : t
(** A cart without items. *)

val add : name:string -> cents:int -> t -> t
val total : t -> int
```

```ocaml
(* cart.ml *)
type t = (string * int) list

let empty = []
let add ~name ~cents cart = (name, cents) :: cart
let total cart = List.fold_left (fun sum (_, cents) -> sum + cents) 0 cart
```

Comments that start with `(**` are documentation, and tools turn them into pages. Without an `.mli`, everything in the file is public. Write the `.mli` for each module that others use. When it does not change, files that depend on it need less rebuilding.

### Three levels of openness

| In the signature | Outside code can |
|---|---|
| `type t` | hold a value, and use only your functions |
| `type t = private int` | read it as an int, but not create one |
| `type t = int` | do everything |

A private type is good for a checked number: others can compute with it after a cast `(x :> int)`, but only your function creates it.

### Using modules

- `Cart.total c` is the clearest form.
- `let open Printf in ...` or `Printf.(printf "x")` opens a module for a small area.
- `open Cart` at the top brings all names in. It can hide your own names without a message, so use it for few modules.
- `module C = Cart` gives a short name.
- `include Cart` copies everything into the current module. Use it to extend one: `module List = struct include List let second = ... end`.

Modules can stand inside modules, and a signature can have a name: `module type STORE = sig ... end`. You will use such names with functors.

### Order matters

OCaml reads a file from top to bottom, and a name must be defined before it is used. Between files the rule is the same: two modules cannot depend on each other in a circle. If you get a "dependency cycle" error, move the shared types into a third module.

When a program starts, the top-level code of each linked module runs in the order of dependencies. Keep this code small. Do the real work in a function that `main` calls.

### Exercise

Write a module `Percent` with an abstract type, `of_int` that returns an option for values from 0 to 100, and `apply`, which takes a percent and an amount. Print 15 percent of 200, and show that 150 is refused.

### Solution

```ocaml
module Percent : sig
  type t
  val of_int : int -> t option
  val apply : t -> int -> int
end = struct
  type t = int
  let of_int n = if n >= 0 && n <= 100 then Some n else None
  let apply p amount = amount * p / 100
end

let () =
  List.iter
    (fun n ->
      match Percent.of_int n with
      | Some p -> Printf.printf "%d\n" (Percent.apply p 200)
      | None -> print_endline "refused")
    [ 15; 150 ]
```

Output:
```text
30
refused
```

`apply` needs no check, because a wrong percent cannot exist.

### Key points

- Every file is a module, and its `.mli` says what is public.
- An abstract `type t` hides the inside and protects rules.
- `private` lets others read a value but not create it.
- Modules cannot depend on each other in a circle.
- Avoid `open` for large modules, because it hides names silently.

### Questions

Question: What does an abstract type in a module signature let you guarantee?
Answer: Outside code can create values only through the module's functions, so every value has passed the module's checks. You can also change how the type is stored without breaking users.

Question: What happens to functions in cart.ml that are not listed in cart.mli?
Answer: They are private to the file. Other modules cannot see them, and the compiler warns if such a function is not used at all. Without an .mli file, everything is public.

Question: What is the danger of `open` at the top of a file?
Answer: All names of the module come in and can hide names that you defined or expected from elsewhere. A later version of that module can add a name and change the meaning of your code. A local open or a short alias is safer.

Question: Two modules need each other. How do you solve the dependency cycle?
Answer: Move the types or functions that both need into a third module that depends on neither. Another way is to pass a function as an argument, so that one side does not name the other.

## Files, text input and sequences
Real programs read files, take arguments and write results. The standard library covers this in the modules `In_channel`, `Out_channel` and `Sys`. This lesson also shows **sequences**, which let you work with data that is too large or endless.

### Reading and writing

A **channel** is an open file. The functions named `with_open_...` open it, give it to your function and close it in every case, also after an exception.

```ocaml
let () =
  let path = Filename.temp_file "demo" ".txt" in
  Out_channel.with_open_text path (fun out ->
      Out_channel.output_string out "tea,3\nbad line\nmilk,4\n");
  let text = In_channel.with_open_text path In_channel.input_all in
  let lines = String.split_on_char '\n' (String.trim text) in
  let row line =
    match String.split_on_char ',' line with
    | [ name; count ] ->
        Option.map (fun n -> (name, n)) (int_of_string_opt count)
    | _ -> None
  in
  let rows = List.filter_map row lines in
  List.iter (fun (name, n) -> Printf.printf "%s: %d\n" name n) rows;
  Printf.printf "%d of %d lines\n" (List.length rows) (List.length lines);
  Sys.remove path
```

Output:
```text
tea: 3
milk: 4
2 of 3 lines
```

`input_all` reads the whole file into memory. For large files, read line by line. `In_channel.input_line` returns `Some line`, or `None` at the end:

```ocaml
let count_lines path =
  In_channel.with_open_text path (fun input ->
      let rec go n =
        match In_channel.input_line input with
        | Some _ -> go (n + 1)
        | None -> n
      in
      go 0)
```

A missing file raises `Sys_error` with a text for people. Do not test with `Sys.file_exists` first and rely on the answer, because the file can disappear in between. Open it and handle the exception.

Use `with_open_bin` for binary data. On Windows, the text mode changes line ends. `with_open_text` for writing replaces an existing file. To add at the end, use `Out_channel.with_open_gen` with the flags `Open_append`, `Open_creat` and `Open_text`. Older code uses `open_in`, `input_line` and `close_in`, where the end of the file is the exception `End_of_file`.

| Need | Function |
|---|---|
| program arguments | `Sys.argv`, an array where position 0 is the program |
| environment | `Sys.getenv_opt "HOME"` |
| does a file exist | `Sys.file_exists path` |
| files in a directory | `Sys.readdir path` |
| join path parts | `Filename.concat dir name` |
| leave with a code | `exit 1` |
| options such as `--port 80` | the module `Arg` |
| time, processes, sockets | the library `unix` |

Write messages for people with `prerr_endline` or `Printf.eprintf`, so they do not mix with the data on the standard output.

### Sequences

A list holds all its items. A **sequence**, `'a Seq.t`, computes each item when it is asked for. This is called **lazy**. It can be endless, and it can stand for a file that does not fit into memory.

```ocaml
let () =
  let squares =
    Seq.ints 1
    |> Seq.map (fun n -> n * n)
    |> Seq.filter (fun n -> n mod 2 = 1)
  in
  squares |> Seq.take 4 |> Seq.iter (Printf.printf "%d ");
  print_newline ();
  let rec countdown n () =
    if n = 0 then Seq.Nil else Seq.Cons (n, countdown (n - 1))
  in
  print_endline
    (String.concat " " (List.map string_of_int (List.of_seq (countdown 3))))
```

Output:
```text
1 9 25 49 
3 2 1
```

`Seq.ints 1` counts from 1 without end. Nothing is computed until `Seq.iter` asks. A sequence is a function that takes `()` and returns `Nil`, for the end, or `Cons` with an item and the next sequence. `countdown` shows it.

A chain of list functions builds a complete list at each step. A chain on a sequence takes one item through all steps, then the next one. For a few thousand items, lists are simpler and often faster. For large data, or when you need only the first results, the sequence saves work and memory.

Lists, arrays, strings and tables all have `to_seq` and `of_seq`. So a sequence is also the way to convert between them, as in `Array.of_seq (List.to_seq items)`.

Two warnings. If you walk through a sequence twice, the work is normally done twice. If it reads from a file, the second walk finds nothing, or the file is already closed. `Seq.memoize` remembers the items.

### Lazy values

`lazy (compute ())` creates a value that is computed at most once, at the first `Lazy.force`. It is useful for setup that costs time and is not always needed.

```ocaml
let () =
  let settings = lazy (print_endline "loading"; 42) in
  print_endline "start";
  Printf.printf "%d\n" (Lazy.force settings);
  Printf.printf "%d\n" (Lazy.force settings)
```

Output:
```text
start
loading
42
42
```

### Exercise

Write `first_primes n`, which returns the first n prime numbers as a list. Use an endless sequence.

### Solution

```ocaml
let is_prime n =
  let rec go d = d * d > n || (n mod d <> 0 && go (d + 1)) in
  n > 1 && go 2

let first_primes n =
  Seq.ints 2 |> Seq.filter is_prime |> Seq.take n |> List.of_seq

let () =
  List.iter (Printf.printf "%d ") (first_primes 6);
  print_newline ()
```

Output:
```text
2 3 5 7 11 13 
```

You do not need to guess how far to search. The sequence delivers numbers until `take` has enough.

### Key points

- `with_open_text` closes the file in every case.
- `input_all` is for small files, and `input_line` for large ones.
- A sequence computes items when they are needed and can be endless.
- Walking a sequence twice repeats its work.
- `lazy` computes a value at most once.

### Questions

Question: Why use In_channel.with_open_text and not open and close by hand?
Answer: It closes the channel even if your function raises an exception. With separate calls, an error in the middle leaves the file open. Many open files finally make the program fail.

Question: What is the difference between a list and a Seq in OCaml?
Answer: A list has all items in memory. A Seq is a recipe that computes the next item when asked, so it can be endless or larger than memory. Reading a Seq again repeats the work, while a list only walks memory.

Question: You build a Seq of lines inside with_open_text and return it. What goes wrong?
Answer: The sequence reads nothing until somebody asks. By then, the function has ended and the file is closed, so reading raises an error. Consume the sequence inside the function, or return a list.

Question: What does lazy do, and when is it better than a function with unit argument?
Answer: `lazy` delays a computation and stores the result after the first force. A function runs again on each call. Use lazy when the work is slow and the result is needed several times or perhaps never.

## Dune projects, packages and tests
A real program has several files, libraries and tests. **Dune** is the standard build tool. It finds the dependencies between your files, compiles only what changed and runs the tests. **opam** installs packages of others.

### A project

```bash
dune init proj shop
cd shop
dune build
dune exec shop
dune test
```

This creates the following structure:

```text
shop/
  dune-project      name and version of the build language
  bin/dune          describes the program
  bin/main.ml
  lib/dune          describes the library
  lib/cart.ml
  lib/cart.mli
  test/dune
  test/test_shop.ml
```

Each directory with code has a file `dune` that says what is built there.

```text
; bin/dune
(executable
 (public_name shop)
 (name main)
 (libraries shop))

; lib/dune
(library
 (name shop))

; test/dune
(test
 (name test_shop)
 (libraries shop))
```

A library wraps its files: `lib/cart.ml` is `Shop.Cart` for others. Keep `bin/main.ml` small and put the logic into the library, because only a library can be tested.

`dune build --watch` builds again after each change. `dune fmt` formats the code if a file `.ocamlformat` exists. `dune utop` opens the toplevel with your library loaded.

In the default development profile, dune treats many warnings as errors. `dune build --release` is less strict and is meant for users of your package.

### Packages

`opam install yojson` installs a package into the current switch. Then name it in the `libraries` field. The project lists its dependencies in `dune-project`, and dune can write the `.opam` file from it. A separate switch for each project, made with `opam switch create . 5.2.1`, avoids conflicts.

| Task | Common packages |
|---|---|
| larger standard library | `base`, `core`, `containers` |
| JSON | `yojson` |
| tests | `alcotest`, `ounit2` |
| random tests | `qcheck` |
| command line | `cmdliner` |
| many waiting tasks | `lwt`, `eio` |
| web | `dream`, `cohttp` |
| parsers | `menhir`, `angstrom` |

Know that `Base` replaces parts of the standard library. With `open Base`, the plain `=` works only on integers, and you write `String.equal`. This is a design decision that avoids slow or wrong comparisons.

### Tests

The simplest test is a program with `assert`. An assertion that is false raises an exception, and `dune test` reports the failure.

```ocaml
let slug text =
  String.lowercase_ascii text
  |> String.split_on_char ' '
  |> List.filter (fun part -> part <> "")
  |> String.concat "-"

let () =
  assert (slug "Hello  World" = "hello-world");
  assert (slug "" = "");
  assert (slug (slug "A b") = slug "A b");
  print_endline "all passed"
```

Output:
```text
all passed
```

The last line tests a property: a second run changes nothing. Such rules are valuable, because they hold for every input. The package `qcheck` creates hundreds of random inputs for a property and then shrinks a failing one to a small example.

For more than a few tests, use a framework that shows the expected and the real value:

```ocaml
let test_total () =
  let cart = Shop.Cart.(empty |> add ~name:"pen" ~cents:200) in
  Alcotest.(check int) "one item" 200 (Shop.Cart.total cart)

let () =
  Alcotest.run "shop"
    [ ("cart", [ Alcotest.test_case "total" `Quick test_total ]) ]
```

Dune also has **expect tests**. A file such as `help.t` contains commands with their output. `dune test` shows the difference when the output changed, and `dune promote` accepts the new output. This is handy for command-line programs. Read the difference before you accept it.

### Code that writes code

A `ppx` is a program that adds code during the build. With `[@@deriving show, eq]` after a type, it writes functions for printing and comparing. You turn it on in the `dune` file with `(preprocess (pps ppx_deriving.show ppx_deriving.eq))`. It saves work, but each ppx also makes the build slower and depends on the compiler version.

### Debugging

- Print with `Printf.eprintf "x=%d\n%!" x`. The `%!` empties the buffer, so you see the line even if the program stops.
- Try functions in `dune utop`.
- `OCAMLRUNPARAM=b` shows where an exception came from.
- Native programs work with `gdb` and `perf`.
- In the toplevel, `#trace f` prints each call of `f`.

### Exercise

Write a test program for `clamp low high value` with at least four assertions: below, inside and above the range, and one property that must hold for all values from -20 to 20.

### Solution

```ocaml
let clamp low high value = max low (min high value)

let () =
  assert (clamp 0 10 (-5) = 0);
  assert (clamp 0 10 7 = 7);
  assert (clamp 0 10 99 = 10);
  for value = -20 to 20 do
    let result = clamp 0 10 value in
    assert (result >= 0 && result <= 10)
  done;
  print_endline "ok"
```

Output:
```text
ok
```

The negative number needs parentheses. `clamp 0 10 -5` would mean "clamp 0 10, minus 5".

### Key points

- Put the logic into a library and keep the program file small.
- A `dune` file per directory describes what is built.
- Use a separate opam switch for each project.
- `dune test` runs every test, and `dune promote` accepts new expected output.
- Test properties that hold for all inputs, not only examples.

### Questions

Question: Why should most code live in lib and not in bin?
Answer: Tests and other programs can use a library, but not an executable. A small main file then only reads arguments and calls the library. This also separates the logic from input and output.

Question: What is an opam switch, and why use one per project?
Answer: A switch is a separate installation of a compiler with its packages. Two projects can then need different versions without a conflict. The versions of one project also stay stable when another one is updated.

Question: What is property-based testing? Give an example.
Answer: You state a rule that must hold for all inputs, and a tool tries many random ones. For example, reversing a list twice gives the same list. When a case fails, the tool searches for a smaller input that also fails.

Question: Why does the code print nothing before a crash although it calls Printf.printf?
Answer: The output is collected in a buffer and written later. If the process is killed or crashes hard, the buffer is lost. Add `%!` to the format or call flush, or write debug text to the error stream with a flush.
