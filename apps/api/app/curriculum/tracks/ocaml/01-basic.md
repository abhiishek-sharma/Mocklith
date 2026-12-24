---
title: The basics
level: basic
---

## Types without writing them
OCaml checks every type when it compiles, but you rarely write types, because the compiler works them out from how values are used. `let add_fee fee price = price + fee` gets the type `int -> int -> int`. Giving a function fewer arguments than it needs returns a new function that waits for the rest. This is called partial application. The operators are strict: `+` is only for integers and `+.` is for floats, and nothing is converted for you. When an error message points at a strange place, add a type to one function. This tells the compiler what you meant and moves the error closer to the real mistake.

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

### Key points

- You get a new function that remembers the first argument and waits for the second.

### Questions

Question: What do you get when you call a two-argument OCaml function with only one argument?
Answer: You get a new function that remembers the first argument and waits for the second. This is partial application, and it is normal use, not an error.

## Variants and pattern matching
A variant type lists the forms a value can take, and each form can carry data. `match` handles the forms one by one and pulls the data out. The compiler warns when a form is missing and gives an example of a value you did not handle. This makes changes safe: add a form, and the warnings lead you to each place that must change. Many projects turn this warning into an error. Do not hide it with a catch-all `_` case on your own types. Lists use the same idea, with `[]` for empty and `first :: rest` for a list with at least one item.

```ocaml
type event =
  | Login of string
  | Logout
  | Purchase of { item : string; price : int }

let describe = function
  | Login name -> "login by " ^ name
  | Logout -> "logout"
  | Purchase { item; price } -> Printf.sprintf "%s for %d" item price

let rec total = function
  | [] -> 0
  | first :: rest -> first + total rest

let () =
  print_endline (describe (Login "asha"));
  print_endline (describe (Purchase { item = "pen"; price = 2 }));
  print_endline (string_of_int (total [ 1; 2; 3 ]))
```

Output:
```text
login by asha
pen for 2
6
```

### Key points

- Each match that does not handle the new form gives a warning, so the compiler shows you the places to change.

### Questions

Question: You add a new form to a variant type. How does OCaml help you update the rest of the program?
Answer: Each match that does not handle the new form gives a warning, so the compiler shows you the places to change. A catch-all case would hide those warnings.
