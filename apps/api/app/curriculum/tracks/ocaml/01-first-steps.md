---
title: Values, functions and records
level: basic
---

## Types without writing them
OCaml is a language for programs that must be right and fast. It checks every type before the program runs, yet you rarely write a type, because the compiler works them out. This is called **type inference**. OCaml is used for compilers, tools that check other programs, trading systems and web services. It favors functions and values that do not change, but it lets you use loops and variables that change when they fit better.

### Install and run

The tool `opam` installs the compiler and packages. A **switch** is one separate installation, so projects can use different versions.

```bash
opam init
opam switch create 5.2.1
eval $(opam env)
opam install dune utop ocaml-lsp-server ocamlformat
```

There are three ways to run code:

| Command | Use |
|---|---|
| `utop` | type an expression, see its value and type at once |
| `ocaml file.ml` | run a file as a script |
| `dune build`, `dune exec` | build a real project into a fast program |

In `utop` you end each entry with `;;`. It answers with the type:

```text
# let price = 12;;
val price : int = 12
# price * 2;;
- : int = 24
```

In files you do not need `;;`.

### Your first program

```ocaml
let add_fee fee price = price + fee
let with_delivery = add_fee 5
let half x = x /. 2.0

let () =
  Printf.printf "%d\n" (with_delivery 20);
  Printf.printf "%.1f\n" (half 7.0);
  Printf.printf "%.1f\n" (half (float_of_int 9))
```

Output:
```text
25
3.5
4.5
```

- `let name = value` gives a name to a value. This is a **binding**. The name cannot be changed later.
- `let add_fee fee price = ...` defines a function with two arguments. A call has no parentheses and no commas: `add_fee 5 20`.
- `let () = ...` runs actions when the program starts. `()` is the only value of the type `unit`, which means "nothing useful".
- `;` separates actions. It stands between them, not after the last one.

Parentheses only group. Write `half (float_of_int 9)`, because `half float_of_int 9` would pass two arguments to `half`.

### Strict operators

OCaml never converts a number for you. `+`, `-`, `*` and `/` work only on integers. `+.`, `-.`, `*.` and `/.` work only on floats. `1 + 2.0` does not compile. It is this strictness that lets the compiler find the types: because of `/.`, it knows that `x` is a float.

| Type | Examples | Notes |
|---|---|---|
| `int` | `42`, `1_000_000` | 63 bits on common machines |
| `float` | `3.14`, `2.` | 64 bits |
| `bool` | `true`, `false` | `&&`, `\|\|`, `not` |
| `char` | `'a'` | one byte |
| `string` | `"tea"` | bytes that cannot change |
| `unit` | `()` | result of an action |

`/` on integers cuts off the fraction, and `mod` gives the rest: `7 / 2` is 3 and `7 mod 2` is 1. Dividing by zero raises an exception for integers and gives `infinity` for floats.

### Everything is an expression

`if` has a value, so there is no separate short form. Both branches must have the same type. `let ... in` creates a name that exists only in the expression after `in`.

```ocaml
let shipping weight =
  let base = 4 in
  let extra = if weight > 10 then weight - 10 else 0 in
  base + extra

let () =
  print_int (shipping 8);
  print_newline ();
  print_endline (string_of_int (shipping 13))
```

Output:
```text
4
7
```

Without `else`, the `if` must give `unit`, as in `if debug then print_endline "start"`.

A second `let` with the same name does not change the first value. It creates a new binding that hides the old one. This is called **shadowing**. A function that already used the old value keeps it.

### Comparing

`=` compares content and `<>` is its opposite. `==` asks whether two values are the same object in memory. Beginners from other languages write `==` by habit and get `false` for two equal strings. Use `=`.

### When the types do not fit

A type error names the place where the compiler noticed the conflict, and the real mistake may be earlier. Read the two types in the message: "This expression has type X but an expression was expected of type Y". Then add a type to one function, as in `let half (x : float) : float = x /. 2.0`. This tells the compiler what you meant and moves the error closer to the mistake.

### Exercise

Write `average a b c` for three integers. It returns a float. `average 1 2 4` prints as `2.33` with two digits.

### Solution

```ocaml
let average a b c = float_of_int (a + b + c) /. 3.0

let () = Printf.printf "%.2f\n" (average 1 2 4)
```

Output:
```text
2.33
```

The sum is an integer, so it must be converted before `/.` can divide it.

### Key points

- The compiler finds the types, and nothing is converted without you.
- `+` is for integers and `+.` is for floats.
- `let` binds a name for good. A second `let` hides the first one.
- `if` and `let ... in` are expressions with a value.
- Compare content with `=`, not with `==`.

### Questions

Question: Why does `1 + 2.5` not compile in OCaml?
Answer: The operator `+` works only on integers, and 2.5 is a float. OCaml has no hidden conversions. You write `1.0 +. 2.5` or convert with `float_of_int`.

Question: What is the difference between `=` and `==` in OCaml?
Answer: `=` compares the content of two values, and `==` checks whether they are the same object in memory. Two equal strings are normally `=` but not `==`. In ordinary code you want `=`.

Question: Does `let x = 2` after `let x = 1` change the variable x?
Answer: No. It creates a new binding that hides the older one from there on. A function that was defined before and used x still sees 1, because it keeps the old binding.

Question: What does the type unit mean?
Answer: It has exactly one value, written `()`. Functions that are called for their effect, such as printing, return it. It is similar to void in other languages, but it is a real value.

## Functions, labels and recursion
Functions are the main building block of OCaml. You can pass them to other functions, return them, and build new ones from old ones. This lesson covers the forms that you see in every OCaml file.

### Every function takes one argument

The function `let add a b = a + b` has the type `int -> int -> int`. Read it as "takes an int, and returns a function that takes an int and returns an int". So you may give it fewer arguments than it needs, and you get a new function that waits for the rest. This is **partial application**.

```ocaml
let twice f x = f (f x)
let clamp low high value = max low (min high value)

let () =
  let percent = clamp 0 100 in
  Printf.printf "%d %d\n" (percent 140) (percent 55);
  Printf.printf "%d\n" (twice (fun n -> n * 3) 2);
  [ 3; 1; 2 ]
  |> List.map (fun n -> n * 10)
  |> List.sort compare
  |> List.map string_of_int
  |> String.concat " "
  |> print_endline
```

Output:
```text
100 55
18
10 20 30
```

- `fun n -> n * 3` is a function without a name.
- `twice` takes a function as an argument. Such a function is called a **higher-order function**.
- `x |> f` means `f x`. A chain with `|>` reads from top to bottom, in the order in which things happen.
- The value that changes most often should be the last argument. Then partial application and `|>` work well. `clamp` puts the limits first for this reason.

`@@` is the other direction: `print_endline @@ String.concat " " words` saves a pair of parentheses.

If you forget an argument, you do not get an error at that place. You get a function where you expected a value, and the message says something like "has type `int -> int`". A warning "this function application is partial" means the same.

### General types

`twice` has the type `('a -> 'a) -> 'a -> 'a`. The name `'a` is a **type variable** and stands for any type. The function works for integers, strings and everything else, as long as the types fit together. Such a function is **polymorphic**. The compiler finds the most general type by itself.

A type variable also tells you something: a function of type `'a -> 'a` can do nothing with its argument except return it, because it knows nothing about it.

### Labels and optional arguments

With two arguments of the same type, a caller can mix them up. A **label** gives an argument a name, written with a tilde.

```ocaml
let price ?(tax = 20) ~amount ~unit_cost () =
  let net = amount * unit_cost in
  net + (net * tax / 100)

let () =
  let amount = 3 in
  Printf.printf "%d\n" (price ~unit_cost:10 ~amount:2 ());
  Printf.printf "%d\n" (price ~tax:0 ~amount ~unit_cost:10 ())
```

Output:
```text
24
30
```

Labeled arguments can be given in any order. `~amount` is short for `~amount:amount`. `?(tax = 20)` is an **optional argument** with a default value. A function with optional arguments ends with a normal argument, often `()`. Without it, the compiler could not tell whether you left the optional one out or want to give it later.

Written as `?tax` without a default, the argument arrives as `Some value` or `None`.

### Recursion

A function that calls itself needs the word `rec`. Without `rec`, the name inside the body means an older function with that name, and you get "unbound value".

```ocaml
let rec digits n = if n < 10 then 1 else 1 + digits (n / 10)

let rec is_even n = n = 0 || is_odd (n - 1)
and is_odd n = n <> 0 && is_even (n - 1)

let () =
  Printf.printf "%d\n" (digits 4096);
  Printf.printf "%b %b\n" (is_even 10) (is_odd 4)
```

Output:
```text
4
true false
```

Two functions that call each other are defined together with `and`. In `is_even n = n = 0 || ...`, the first `=` belongs to the definition, and the second one compares.

### Operators are functions

`( + )` is the plus operator as a normal function, so `List.fold_left ( + ) 0 [ 1; 2 ]` adds up a list. You can define your own: `let ( |?> ) x f = ...`. Write `( * )` with spaces, because `(*` begins a comment. Comments stand between `(*` and `*)` and can be nested.

### Closures

A function can use names from the code around it and keeps them for as long as it lives. The function `percent` above remembers 0 and 100. A function together with its remembered values is a **closure**.

### Exercise

Write `power base exponent` with recursion for an exponent of 0 or more. Then define `square` from it so that `square 7` gives 49. Think about the order of the arguments first.

### Solution

```ocaml
let rec power ~exponent base =
  if exponent = 0 then 1 else base * power ~exponent:(exponent - 1) base

let square = power ~exponent:2

let () = Printf.printf "%d %d\n" (power ~exponent:10 2) (square 7)
```

Output:
```text
1024 49
```

With the exponent as a label, both functions read clearly, and partial application gives `square` without any extra code.

### Key points

- A function with several arguments can be given only some of them.
- Put the main value last, so that `|>` and partial application work.
- `'a` in a type means "any type".
- `~name` is a labeled argument and `?name` an optional one.
- A function that calls itself needs `rec`, and two that call each other need `and`.

### Questions

Question: What do you get when you call a two-argument OCaml function with only one argument?
Answer: You get a new function that remembers the first argument and waits for the second. This is partial application, and it is normal use, not an error.

Question: What does the type `'a list -> int` tell you about a function?
Answer: It works on a list with any type of item and returns an integer. Because it knows nothing about the items, it cannot look inside them. The result can depend only on the structure of the list, such as its length.

Question: Why does a function with optional arguments usually end with a unit argument?
Answer: The compiler decides that an optional argument was left out when the normal argument after it is given. If no normal argument follows, a call could also mean that more arguments will come later. The final `()` makes the call complete.

Question: What happens if you forget the word rec in a recursive function?
Answer: Inside the body the name is not yet known, so the compiler reports an unbound value. If an older function with the same name exists, the code compiles and calls that one, which is a confusing bug.

## Text, tuples and records
Programs work with groups of values: a name with a price, or a point with two coordinates. OCaml has two simple ways to group: a **tuple**, where the position counts, and a **record**, where each part has a name.

### Tuples

`(3, "pen")` has the type `int * string`. You take a tuple apart with a pattern on the left side of `let`.

```ocaml
let divide total parts = (total / parts, total mod parts)

let () =
  let each, rest = divide 17 5 in
  Printf.printf "%d rest %d\n" each rest;
  let pairs = [ ("tea", 3); ("milk", 2) ] in
  List.iter (fun (name, count) -> Printf.printf "%s=%d\n" name count) pairs
```

Output:
```text
3 rest 2
tea=3
milk=2
```

Tuples are good for two or three values that travel a short way, such as two results of a function. For more, nobody remembers what the third number means.

### Records

A record type is declared before use.

```ocaml
type product = { name : string; price : int; tags : string list }

let show { name; price; _ } = Printf.sprintf "%s: %d" name price

let () =
  let pen = { name = "pen"; price = 2; tags = [ "office" ] } in
  let sale = { pen with price = 1 } in
  print_endline (show pen);
  print_endline (show sale);
  Printf.printf "%b\n" (pen.tags = sale.tags);
  Printf.printf "%b\n" (pen = sale)
```

Output:
```text
pen: 2
pen: 1
true
false
```

- `pen.price` reads a field.
- `{ pen with price = 1 }` makes a **new** record with one changed field. `pen` stays as it was. The parts that did not change are shared, so this is cheap.
- `{ name; price; _ }` in a pattern takes two fields out. The `_` says that you leave others out on purpose.
- In an expression, `{ name; price; tags }` is short for `name = name` and so on.
- `=` compares records field by field.

If two record types have a field with the same name, the compiler picks the type that was declared last, unless it knows better from the context. Add a type annotation, or put each type into its own module, as a later lesson shows.

A field can be declared `mutable`. Then `account.balance <- 5` changes it in place. Use this only where a change is the point. The lesson on refs and arrays returns to it.

### Working with text

A string is a fixed sequence of **bytes**. It cannot change. `^` joins two strings and creates a new one.

| Function | Result |
|---|---|
| `String.length s` | number of bytes |
| `s.[0]` | the character at a position |
| `String.sub s start size` | a part |
| `String.trim s` | without spaces at both ends |
| `String.split_on_char ',' s` | a list of parts |
| `String.concat ", " list` | a list joined with a separator |
| `String.uppercase_ascii s` | capital letters, ASCII only |
| `String.contains s 'x'` | whether a character occurs |
| `String.starts_with ~prefix:"ab" s` | whether it starts so |
| `String.index_opt s '='` | position of a character, if any |

```ocaml
let parse_line line =
  match String.split_on_char '=' line with
  | [ key; value ] -> Some (String.trim key, String.trim value)
  | _ -> None

let () =
  match parse_line "port = 8080" with
  | Some (key, value) -> Printf.printf "[%s] [%s]\n" key value
  | None -> print_endline "bad line"
```

Output:
```text
[port] [8080]
```

`match` compares a value with several patterns. The next lesson is about it.

`s.[10]` on a short string raises the exception `Invalid_argument`. Text with letters outside ASCII uses several bytes per letter in UTF-8. `String.length "é"` is 2, and `s.[i]` may give half of a letter. For real text processing, use a package for Unicode.

To build a long text in many steps, do not repeat `^` in a loop, because each step copies everything so far. Use a `Buffer`: `Buffer.add_string b "x"` adds, and `Buffer.contents b` gives the result.

`Bytes` is a string that can change. You need it rarely, mostly for binary data.

### Formatted printing

`Printf.printf` prints, `Printf.sprintf` returns a string, and `Printf.eprintf` writes to the error stream. The compiler checks the format: `Printf.printf "%d" "x"` does not compile.

| Code | Value |
|---|---|
| `%d` | integer |
| `%s`, `%S` | string, and string with quotes and escapes |
| `%c` | character |
| `%b` | boolean |
| `%f`, `%.2f` | float, with two digits |
| `%5d`, `%-5s` | width of five, to the right or to the left |
| `%%` | a percent sign |

Output is collected in a buffer first. It appears when the program ends, or at once with `%!` at the end of the format.

### Exercise

Define a record `item` with `name`, `count` and `cost`. Write `line item`, which returns text such as `pen x3 = 6`, and print it for three pens that cost 2 each.

### Solution

```ocaml
type item = { name : string; count : int; cost : int }

let line { name; count; cost } =
  Printf.sprintf "%s x%d = %d" name count (count * cost)

let () = print_endline (line { name = "pen"; count = 3; cost = 2 })
```

Output:
```text
pen x3 = 6
```

### Key points

- Tuples group by position, and records group by name.
- `{ r with field = x }` creates a new record and leaves the old one alone.
- Strings are fixed sequences of bytes, not of letters.
- Use `Buffer` to build long text step by step.
- The compiler checks format strings against their arguments.

### Questions

Question: What does `{ user with age = 30 }` do to the original record?
Answer: Nothing. It creates a new record with the other fields taken from user and age set to 30. The fields that did not change are shared, not copied deeply.

Question: Why is building a large string with `^` in a loop slow?
Answer: Each `^` creates a new string and copies both parts. With n steps the total work grows with the square of n. A Buffer grows in larger steps and copies much less.

Question: When do you choose a record over a tuple?
Answer: When there are more than two or three parts, when two parts have the same type, or when the value travels far through the program. The field names explain the meaning and prevent mixing up positions.

Question: What does String.length return for text with accents?
Answer: The number of bytes and not of letters. In UTF-8 many letters take two or more bytes. Cutting such text at a byte position can produce broken characters.
