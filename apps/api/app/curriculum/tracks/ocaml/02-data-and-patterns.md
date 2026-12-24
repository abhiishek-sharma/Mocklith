---
title: Variants, patterns and lists
level: basic
---

## Variants and pattern matching
Many values are "one of several things". A payment is cash or a card. An event is a login, a logout or a purchase. In other languages you would use a class for each, or a number with a comment. OCaml has a **variant type**: it lists the forms, and each form can carry its own data.

```ocaml
type event =
  | Login of string
  | Logout
  | Purchase of { item : string; price : int }

let describe = function
  | Login name -> "login by " ^ name
  | Logout -> "logout"
  | Purchase { item; price } -> Printf.sprintf "%s for %d" item price

let () =
  print_endline (describe (Login "asha"));
  print_endline (describe Logout);
  print_endline (describe (Purchase { item = "pen"; price = 2 }))
```

Output:
```text
login by asha
logout
pen for 2
```

`Login`, `Logout` and `Purchase` are **constructors**. They start with a capital letter. `function | ...` is short for `fun x -> match x with | ...`.

### How a match works

`match value with` tries the patterns from top to bottom and takes the first one that fits. A pattern does two jobs: it tests the shape, and it gives names to the parts.

| Pattern | Fits |
|---|---|
| `5`, `"a"`, `'x'` | exactly this value |
| `name` | everything, and binds it |
| `_` | everything, without a name |
| `Login name` | this form, with its data |
| `(a, b)` | a pair |
| `{ price; _ }` | a record |
| `[]`, `first :: rest` | an empty list, or a list with at least one item |
| `'a' .. 'z'` | a range of characters |
| `Logout \| Login _` | one of several |
| `(Login _ as e)` | the pattern, with a name for the whole |
| `p when condition` | the pattern, if the condition also holds |

```ocaml
let grade points =
  match points with
  | n when n < 0 || n > 100 -> "invalid"
  | 100 -> "perfect"
  | n when n >= 50 -> "passed"
  | _ -> "failed"

let kind = function
  | 'a' | 'e' | 'i' | 'o' | 'u' -> "vowel"
  | 'a' .. 'z' -> "consonant"
  | _ -> "other"

let () =
  List.iter (fun p -> print_endline (grade p)) [ 100; 70; 20; 300 ];
  List.iter (fun c -> print_endline (kind c)) [ 'e'; 'x'; '7' ]
```

Output:
```text
perfect
passed
failed
invalid
vowel
consonant
other
```

> A plain name in a pattern always fits and creates a new name. `match x with limit -> ...` does not compare x with an existing value called limit. Write `| n when n = limit`.

### The compiler checks that you are complete

If you forget a form, the compiler warns: "this pattern-matching is not exhaustive", and it shows an example of a value that you missed. If you run the program anyway and such a value arrives, it raises `Match_failure`.

This makes change safe. Add a form `Refund`, build, and the warnings lead you to each place that must handle it. Many projects turn this warning into an error. So do not write a catch-all `_` case for your own types, because it hides exactly these places. The compiler also warns about a case that can never be reached.

A guard with `when` does not count for this check, since the compiler cannot know whether the condition is always true.

### Types that hold themselves

A variant can contain its own type. That is how you describe trees.

```ocaml
type 'a tree =
  | Leaf
  | Node of 'a tree * 'a * 'a tree

let rec insert x = function
  | Leaf -> Node (Leaf, x, Leaf)
  | Node (left, y, right) as same ->
      if x < y then Node (insert x left, y, right)
      else if x > y then Node (left, y, insert x right)
      else same

let rec to_list = function
  | Leaf -> []
  | Node (left, x, right) -> to_list left @ (x :: to_list right)

let () =
  let tree = List.fold_left (fun t x -> insert x t) Leaf [ 5; 2; 8; 2 ] in
  List.iter (Printf.printf "%d ") (to_list tree);
  print_newline ()
```

Output:
```text
2 5 8 
```

`'a tree` is a type with a parameter, so the same tree holds integers or strings. `insert` does not change the old tree. It returns a new one that shares all branches that stayed the same. The `@` joins two lists.

### Let the type rule out nonsense

Compare these two designs for a delivery:

```ocaml
type loose = { sent : bool; tracking : string option; reason : string option }

type delivery =
  | Waiting
  | Sent of { tracking : string }
  | Failed of { reason : string }
```

The first allows a delivery that is not sent and has a tracking number. The second cannot express it. When a wrong state cannot be written, you need no test for it. This idea is a favorite topic in interviews.

### Exercise

Define `shape` as a circle with a radius or a rectangle with two sides, all floats. Write `area` and print it for a rectangle of 2 by 3 and a circle with radius 1, with two digits.

### Solution

```ocaml
type shape =
  | Circle of float
  | Rectangle of { width : float; height : float }

let area = function
  | Circle r -> Float.pi *. r *. r
  | Rectangle { width; height } -> width *. height

let () =
  Printf.printf "%.2f\n" (area (Rectangle { width = 2.0; height = 3.0 }));
  Printf.printf "%.2f\n" (area (Circle 1.0))
```

Output:
```text
6.00
3.14
```

### Key points

- A variant lists the forms of a value, and each form can carry data.
- `match` tests the shape and names the parts in one step.
- The compiler warns when a form is missing, so avoid `_` on your own types.
- A name in a pattern binds and never compares.
- Design types so that a wrong state cannot be written.

### Questions

Question: You add a new form to a variant type. How does OCaml help you update the rest of the program?
Answer: Each match that does not handle the new form gives a warning, so the compiler shows you the places to change. A catch-all case would hide those warnings.

Question: What is wrong with `match code with ok_code -> "fine" | _ -> "bad"` when ok_code is a defined value?
Answer: The name in the pattern is new and fits every value, so the first case always wins. It does not compare with the existing value. Use a guard such as `n when n = ok_code`, or a literal.

Question: How does a variant with data differ from an enum in C?
Answer: A C enum is only a set of numbers. An OCaml form can carry its own data, and you can reach the data only by matching on the form. So you cannot read the price of an event that is a logout.

Question: What does "make wrong states impossible to write" mean? Give an example.
Answer: The type should have no value that makes no sense. For example, a delivery is Waiting, Sent with a tracking number or Failed with a reason. With separate optional fields, a failed delivery with a tracking number could exist and every function would have to check for it.

## Lists, folds and tail recursion
The list is the most used collection in OCaml. It is a chain: each item leads to the rest. `[ 1; 2; 3 ]` is short for `1 :: 2 :: 3 :: []`. Note the semicolons. `[ 1, 2, 3 ]` is a list with one tuple.

All items have the same type. A list cannot change, so adding an item in front makes a new list that shares the old one.

| Operation | Cost |
|---|---|
| `x :: list` | constant |
| first item, by matching | constant |
| `List.length`, `List.nth`, `List.mem` | grows with the length |
| `a @ b` | grows with the length of `a` |

So lists are good for walking from front to back. If you need the item at position 5000, use an array.

### The functions you use every day

```ocaml
let () =
  let numbers = [ 4; 7; 10; 3 ] in
  let show list = print_endline (String.concat " " (List.map string_of_int list)) in
  show (List.map (fun n -> n + 1) numbers);
  show (List.filter (fun n -> n mod 2 = 0) numbers);
  show (List.sort (fun a b -> compare b a) numbers);
  show (List.rev numbers);
  Printf.printf "%d\n" (List.fold_left ( + ) 0 numbers);
  Printf.printf "%b\n" (List.exists (fun n -> n > 9) numbers);
  match List.find_opt (fun n -> n > 5) numbers with
  | Some n -> Printf.printf "found %d\n" n
  | None -> print_endline "none"
```

Output:
```text
5 8 11 4
4 10
10 7 4 3
3 10 7 4
24
true
found 7
```

| Function | Work |
|---|---|
| `List.map f l` | a new list with `f` applied to each item |
| `List.iter f l` | runs an action for each item |
| `List.filter test l` | keeps the items that pass |
| `List.filter_map f l` | maps and drops the `None` results |
| `List.concat_map f l` | maps to lists and joins them |
| `List.partition test l` | two lists: passed and not passed |
| `List.assoc_opt key l` | looks up in a list of pairs |
| `List.combine a b` | makes pairs of two lists |
| `List.sort_uniq compare l` | sorted without repeats |
| `List.init 3 f` | `[ f 0; f 1; f 2 ]` |

A comparison function returns a negative number, zero or a positive one. `compare` works for most types. If equal items must keep their order, use `List.stable_sort`, which promises it.

### Fold

`List.fold_left f start [ a; b; c ]` computes `f (f (f start a) b) c`. It walks through the list and carries a value along. Sum, maximum, counting and building a table are all folds.

```ocaml
let count_words words =
  List.fold_left
    (fun counts word ->
      let old = Option.value (List.assoc_opt word counts) ~default:0 in
      (word, old + 1) :: List.remove_assoc word counts)
    [] words

let () =
  count_words [ "a"; "b"; "a" ]
  |> List.sort compare
  |> List.iter (fun (word, n) -> Printf.printf "%s %d\n" word n)
```

Output:
```text
a 2
b 1
```

`fold_right` works from the end and has another order of arguments: `List.fold_right f list start`.

### Writing your own recursion

A function on lists has nearly always two cases: the empty list, and a first item with a rest.

```ocaml
let rec total = function
  | [] -> 0
  | first :: rest -> first + total rest

let total_fast list =
  let rec go sum = function
    | [] -> sum
    | first :: rest -> go (sum + first) rest
  in
  go 0 list

let () =
  Printf.printf "%d\n" (total [ 1; 2; 3 ]);
  Printf.printf "%d\n" (total_fast (List.init 1_000_000 (fun i -> i mod 10)))
```

Output:
```text
6
4500000
```

In `total`, the addition waits until the inner call returns. With n items, n calls wait on the stack. In `total_fast`, the call to `go` is the last thing that happens. The compiler then reuses the same stack space, so it runs like a loop. This is a **tail call**, and the function is **tail recursive**. The extra argument `sum` is called an **accumulator**.

If you build a list with an accumulator, it comes out in reverse, because items are added in front. Reverse it at the end with `List.rev`. Never use `result @ [ x ]` in a loop. Each step copies the whole result, and the total work grows with the square of the length.

In OCaml 5 the stack can grow much larger than in older versions, so `total` works for quite long lists. It still uses memory for each waiting call. You can write `(go [@tailcall]) (sum + first) rest` to get a warning if a call is not a tail call.

### Exercise

Write `group_runs`, which joins equal neighbors: `[ 1; 1; 2; 1 ]` becomes pairs of value and count: `(1, 2) (2, 1) (1, 1)`.

### Solution

```ocaml
let group_runs list =
  let add runs x =
    match runs with
    | (y, n) :: rest when y = x -> (y, n + 1) :: rest
    | _ -> (x, 1) :: runs
  in
  List.rev (List.fold_left add [] list)

let () =
  List.iter
    (fun (x, n) -> Printf.printf "(%d, %d) " x n)
    (group_runs [ 1; 1; 2; 1 ]);
  print_newline ()
```

Output:
```text
(1, 2) (2, 1) (1, 1) 
```

The fold keeps the current run at the front, where it is cheap to change. One `List.rev` at the end restores the order.

### Key points

- `::` in front is cheap, and `@` copies its left side.
- `fold_left` carries a value through the list.
- A call is a tail call when nothing is left to do after it.
- Build a result with an accumulator in reverse, then use `List.rev`.
- For access by position use an array.

### Questions

Question: What is tail recursion, and why does it matter?
Answer: The recursive call is the last action of the function, so nothing must be remembered for later. The compiler reuses the stack space, and the function runs like a loop with constant stack. Without it, each item needs stack space until the end.

Question: What is the difference between fold_left and fold_right on lists?
Answer: `fold_left` works from the first item with an accumulator and is tail recursive. `fold_right` combines from the last item, so it needs stack space for each item. The order of the arguments also differs. Use fold_left for long lists, and reverse if needed.

Question: Why is `result @ [ x ]` in a loop a bad idea?
Answer: `@` copies its left list each time. For n items the work grows with n squared. Add in front with `::` and reverse once at the end.

Question: Why can two OCaml lists safely share the same tail?
Answer: Lists cannot be changed, so nobody can alter the shared part through one of them. Adding in front creates only one new cell. This makes copies unnecessary.
