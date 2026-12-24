---
title: OCaml
group: languages
summary: Combine strong type inference, fast native code and a powerful module system.
aliases: Objective Caml, OCaml functional programming
---

# Basic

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

Question: You add a new form to a variant type. How does OCaml help you update the rest of the program?
Answer: Each match that does not handle the new form gives a warning, so the compiler shows you the places to change. A catch-all case would hide those warnings.

# Intermediate

## Options, results and exceptions
OCaml has three ways to say that something did not work. An `option` is `Some x` or `None`, for a value that may be missing. A `result` is `Ok x` or `Error e`, for a failure with a reason. Both show in the type, so the caller must handle them. Exceptions are fast in OCaml and are fine for leaving a deep search early, but they do not appear in the type, so a caller can forget them. Some standard functions raise, such as `List.find`, and have a safe partner whose name ends in `_opt`. To chain results, define `let*` as `Result.bind`. It stops at the first error.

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

Question: Why might you prefer a result type over an exception for a failure the caller should handle?
Answer: The result shows in the function's type, so the caller must deal with the error case. An exception is not visible in the type and is easy to forget.

## Modules that hide their insides
Every OCaml file is a module, and an `.mli` file next to it lists what others may use. You can also write a module with a signature in one place. If the signature says only `type t`, the type is abstract: outside code can hold a value but cannot see how it is made. This lets you protect a rule. An `Email.t` can be created only by `of_string`, so every value of that type has passed the check. You can also change the inside later without breaking anyone. The cost is that you must provide every function that users need, such as compare and print, because they cannot reach in.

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

Question: What does an abstract type in a module signature let you guarantee?
Answer: Outside code can create values only through the module's functions, so every value has passed the module's checks. You can also change how the type is stored without breaking users.

# Advanced

## Functors build modules from modules
A functor is a module that takes another module as input and returns a new one. The standard library uses this for `Map` and `Set`. You give `Map.Make` a module with a type `t` and a `compare` function, and you get a map for keys of that type. The compiler then knows that two maps use the same ordering, so it will not let you mix maps built with different ones. You can use functors in your own code to swap a real database for a test one. If you need to choose while the program runs, a record of functions or a first-class module is simpler. Too many functors make code hard to follow, so use them for real shared structure.

```ocaml
module Version = struct
  type t = int * int
  let compare (a1, b1) (a2, b2) =
    match Int.compare a1 a2 with
    | 0 -> Int.compare b1 b2
    | other -> other
end

module VersionMap = Map.Make (Version)

let () =
  VersionMap.empty
  |> VersionMap.add (1, 10) "ten"
  |> VersionMap.add (1, 2) "two"
  |> VersionMap.iter (fun (a, b) text -> Printf.printf "%d.%d %s\n" a b text)
```

Output:
```text
1.2 two
1.10 ten
```

Question: Why does Map need a functor and not just a compare function passed to each call?
Answer: The functor ties one ordering to the map type itself, so every operation uses the same one. If each call took its own function, two parts of a program could use different orderings on one map and break it.

## Domains, effects and OCaml 5
Before version 5, a global lock let only one thread run OCaml code at a time. OCaml 5 added domains, which run in parallel on different cores. A domain is heavy, so create about as many as you have cores and share the work with a pool from a library such as Domainslib. For many waiting tasks, such as network calls, use light threads from a library like Eio or Lwt. Eio is built on effect handlers, another version 5 feature, which let a function pause and continue later. Shared mutable data now needs care: use `Atomic` or a `Mutex`. An unsafe race cannot corrupt memory in ordinary OCaml code, but it can still give wrong results.

```ocaml
let () =
  let counter = Atomic.make 0 in
  let work () =
    for _i = 1 to 1000 do
      Atomic.incr counter
    done
  in
  let domains = List.init 4 (fun _ -> Domain.spawn work) in
  List.iter Domain.join domains;
  Printf.printf "%d\n" (Atomic.get counter)
```

Output:
```text
4000
```

Question: Your server must handle thousands of open connections. Why not start one domain for each?
Answer: A domain is heavy and meant to use a CPU core, so you want about as many as you have cores. Use light threads from a library such as Eio or Lwt for the many tasks that mostly wait.
