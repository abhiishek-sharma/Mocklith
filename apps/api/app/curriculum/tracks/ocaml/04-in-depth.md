---
title: Functors, advanced types and OCaml 5
level: advanced
---

## Functors build modules from modules
You want a table with your own type as key. The table must know how to compare two keys. You could pass a compare function to every call, but then one part of the program could use another order than the rest, and the table would break. OCaml solves this with a **functor**: a module that takes a module as input and returns a new module.

### Map.Make and Set.Make

`Map.Make` needs a module with a type `t` and a function `compare`. It returns a complete module for maps with this key.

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

A map is sorted by key, so version 1.2 comes before 1.10, although `add` ran in the other order. The order is now part of the type. The compiler will not let you mix maps that were built with different orders.

`String` and `Int` already have `t` and `compare`, so `module StringMap = Map.Make (String)` is enough. Many modules of the standard library follow this habit: a main type `t` with functions around it.

The functions that you need most:

| Function | Work |
|---|---|
| `add key value map` | a new map with the pair |
| `find_opt key map` | the value, if any |
| `update key f map` | changes one entry, `f` gets and returns an option |
| `remove key map` | a new map without the key |
| `bindings map` | a sorted list of pairs |
| `fold f map start` | carries a value through all pairs |
| `union f a b` | joins two maps, `f` decides on conflicts |

`Set.Make` works in the same way and gives `add`, `mem`, `union`, `inter`, `diff` and `elements`.

```ocaml
module StringMap = Map.Make (String)
module StringSet = Set.Make (String)

let count words =
  let bump old = Some (1 + Option.value old ~default:0) in
  List.fold_left (fun map w -> StringMap.update w bump map) StringMap.empty words

let () =
  let words = [ "tea"; "milk"; "tea" ] in
  StringMap.iter (Printf.printf "%s %d\n") (count words);
  let set = StringSet.of_list words in
  Printf.printf "%d %b\n" (StringSet.cardinal set) (StringSet.mem "milk" set)
```

Output:
```text
milk 1
tea 2
2 true
```

### Writing your own functor

A functor fits when one module needs another one, and you want to exchange it. First give the needed interface a name with `module type`.

```ocaml
module type CLOCK = sig
  val now : unit -> int
end

module Make_cache (Clock : CLOCK) = struct
  let table : (string, string * int) Hashtbl.t = Hashtbl.create 16

  let put key value ~seconds =
    Hashtbl.replace table key (value, Clock.now () + seconds)

  let get key =
    match Hashtbl.find_opt table key with
    | Some (value, until) when Clock.now () < until -> Some value
    | _ -> None
end

module Test_clock = struct
  let time = ref 100
  let now () = !time
end

module Cache = Make_cache (Test_clock)

let () =
  let show key = print_endline (Option.value (Cache.get key) ~default:"-") in
  Cache.put "user" "asha" ~seconds:10;
  show "user";
  Test_clock.time := 111;
  show "user"
```

Output:
```text
asha
-
```

In the real program, you pass a module that reads the system clock. In the test, you pass one that you can set. The cache code is the same.

Each use of `Make_cache` creates a new module with its own table. If the functor returns an abstract type, you connect it to the outside with a **sharing constraint**, written `with type`:

```ocaml
module type STORE = sig
  type key
  type t
  val find : key -> t -> string option
end

module Make_store (K : Map.OrderedType) : STORE with type key = K.t = struct
  module M = Map.Make (K)
  type key = K.t
  type t = string M.t
  let find = M.find_opt
end
```

Without `with type key = K.t`, the type `key` would be fully hidden, and nobody could call `find` with a real key. This is the most common puzzle with functors. The error then says that a type is not compatible with an abstract type that looks the same.

### When not to use one

If you need to choose while the program runs, a record of functions or a first-class module is simpler. If only one function is needed, pass the function. Too many functors make code hard to follow, because a reader must keep the inputs in mind. Use them for real shared structure, such as containers and exchangeable parts of a system.

### Key points

- A functor takes a module and returns a module, when the program is built.
- `Map.Make` ties the order to the type of the map.
- Your own functor makes a dependency such as a clock exchangeable.
- `with type key = K.t` keeps a type visible through a signature.
- Prefer a plain function argument when it is enough.

### Questions

Question: Why does Map need a functor and not just a compare function passed to each call?
Answer: The functor ties one ordering to the map type itself, so every operation uses the same one. If each call took its own function, two parts of a program could use different orderings on one map and break it.

Question: What does `with type key = K.t` do in a functor signature?
Answer: It says that the type key of the result is the same as the type of the argument. Without it, the signature hides the type, and callers cannot pass their real keys.

Question: How would you test code that depends on the current time in OCaml?
Answer: The code gets the clock from outside, as a functor argument, a first-class module or simply a function `unit -> float`. The test passes a clock that it can set. No test has to wait or depend on the real time.

Question: What happens if you apply the same functor twice to the same module?
Answer: The body runs twice, so there are two modules. If the functor creates state, such as a hash table, each module has its own. A value put into the first cache is not visible in the second.

## GADTs, polymorphic variants and first-class modules
Sometimes the normal variants and modules are not exact enough or not flexible enough. OCaml has several stronger tools. You will not use them daily, but you meet them in libraries and in interviews. This lesson shows what each one is for.

### GADTs

In a normal variant, all forms have the same type. An expression type with integers and booleans would let you write "5 + true", and the evaluation would have to check it. A **generalized algebraic data type**, or GADT, gives each form its own result type.

```ocaml
type _ expr =
  | Int : int -> int expr
  | Bool : bool -> bool expr
  | Add : int expr * int expr -> int expr
  | If : bool expr * 'a expr * 'a expr -> 'a expr

let rec eval : type a. a expr -> a = function
  | Int n -> n
  | Bool b -> b
  | Add (x, y) -> eval x + eval y
  | If (test, yes, no) -> if eval test then eval yes else eval no

let () =
  let program = If (Bool true, Add (Int 2, Int 3), Int 0) in
  Printf.printf "%d\n" (eval program);
  Printf.printf "%b\n" (eval (Bool false))
```

Output:
```text
5
false
```

`Add (Int 5, Bool true)` does not compile. `eval` returns an `int` for an `int expr` and a `bool` for a `bool expr`, with no check while it runs. The annotation `type a. a expr -> a` is required, because in each branch `a` means something else, and the compiler cannot find that out alone.

Good uses are small languages, typed database queries and formats. `Printf` itself works this way. The price is harder error messages, so use a GADT only when it removes a real class of bugs.

### Phantom types

A simpler trick solves many cases. A type parameter that is not used in the value is a **phantom type**. It exists only to separate things.

```ocaml
module Id : sig
  type 'kind t
  val make : int -> 'kind t
  val to_int : 'kind t -> int
end = struct
  type 'kind t = int
  let make n = n
  let to_int n = n
end

type user
type order

let show_user (id : user Id.t) = Printf.printf "user %d\n" (Id.to_int id)

let () =
  let id : user Id.t = Id.make 7 in
  let _other : order Id.t = Id.make 7 in
  show_user id
```

Output:
```text
user 7
```

`show_user _other` would not compile, although both are the number 7 in memory.

### Polymorphic variants

A **polymorphic variant** starts with a backquote and needs no declaration. The type is the set of names that occur.

```ocaml
let code = function
  | `Red -> 1
  | `Green -> 2

let wide = function
  | `Blue -> 3
  | (`Red | `Green) as c -> code c

let () = Printf.printf "%d %d %d\n" (code `Red) (wide `Blue) (wide `Green)
```

Output:
```text
1 3 2
```

The compiler prints such types with a sign that says how open they are:

```ocaml
val code : [< `Green | `Red ] -> int      (* at most these two *)
val chosen : [> `Red ]                    (* at least this one *)
```

Polymorphic variants are useful for options and errors of a library, because a user can combine them without your type. The drawback: a spelling mistake, such as Gren in place of Green, is just another name, and the error appears far away. Use normal variants inside your program.

### First-class modules

You can put a module into a value, choose it while the program runs, and unpack it again.

```ocaml
module type GREETER = sig
  val greet : string -> string
end

module English = struct
  let greet name = "Hello " ^ name
end

module Hindi = struct
  let greet name = "Namaste " ^ name
end

let pick code =
  if code = "hi" then (module Hindi : GREETER)
  else (module English : GREETER)

let () =
  List.iter
    (fun code ->
      let (module G) = pick code in
      print_endline (G.greet "Asha"))
    [ "en"; "hi" ]
```

Output:
```text
Hello Asha
Namaste Asha
```

This fits plugins: a table from a name to a module.

### Objects

OCaml also has classes and objects. `object method area = 4 end` has the type `< area : int >`. A function that calls `x#area` accepts every object with that method, whatever its class. Most OCaml code uses modules and variants, and objects are rare. You should be able to read them.

### The value restriction

Why does `let log = ref []` get the type `'_weak1 list ref` and not `'a list ref`? If it were fully general, you could store an integer and read it back as a string. So OCaml makes a type general only when the right side is a value, such as a function or a constant, and not the result of a call. The weak type is fixed at the first use.

You meet this with partial application. `let pair_all = List.map (fun x -> (x, x))` works for only one type. Write the argument to make it a function again: `let pair_all list = List.map (fun x -> (x, x)) list`.

### Exercise

Two teams use `int` for meters and for feet, and a sum was wrong. Design a module with a phantom type so that `add` accepts only equal units. Print the sum of 3 and 4 meters.

### Solution

```ocaml
module Length : sig
  type 'unit t
  val make : int -> 'unit t
  val add : 'unit t -> 'unit t -> 'unit t
  val to_int : 'unit t -> int
end = struct
  type 'unit t = int
  let make n = n
  let add a b = a + b
  let to_int n = n
end

type meters
type feet

let () =
  let a : meters Length.t = Length.make 3 in
  let b : meters Length.t = Length.make 4 in
  let _far : feet Length.t = Length.make 9 in
  Printf.printf "%d\n" (Length.to_int (Length.add a b))
```

Output:
```text
7
```

`Length.add a _far` is refused by the compiler, because `meters` and `feet` are different types. There is no cost when the program runs.

### Key points

- A GADT gives each form its own type, so an evaluator needs no checks at run time.
- A phantom type separates values that look the same in memory.
- Polymorphic variants need no declaration, but typing mistakes are found late.
- First-class modules let you choose a module at run time.
- A weak type such as `'_weak1` is fixed at its first use.

### Questions

Question: What can a GADT express that a normal variant cannot?
Answer: Each constructor can fix the type parameter of its result. So an expression that adds a number and a boolean cannot be built, and `eval` can return an int for one expression and a bool for another. A match on a constructor also teaches the compiler what the type is in that branch.

Question: What is a phantom type?
Answer: A type parameter that does not appear in the stored value. It exists only for the compiler and marks values, for example a user id and an order id that are both integers. Mixing them up becomes a type error at no cost.

Question: Why is the type of `ref []` not fully polymorphic?
Answer: A mutable cell that worked for every type would let you write an int and read a string. The value restriction prevents this. The cell gets a weak type variable that is fixed at the first use.

Question: When would you choose polymorphic variants over normal ones?
Answer: At the border of a library, when users should combine or extend sets of tags without depending on one declared type. Inside a program, normal variants are better, because the compiler catches misspelled names at once and gives shorter messages.

## How values live in memory
You can write good OCaml without knowing how values are stored. To make a program fast, or to understand why it uses much memory, you need the picture. It is a simple one.

### One word for every value

Every value takes one machine word, 64 bits on common computers. The word is either a small number or a pointer to a **block** in the heap. The lowest bit tells which: 1 means number, 0 means pointer. That is why `int` has 63 bits.

- `int`, `bool`, `char`, `()`, `[]`, `None` and variant forms without data are stored directly. They need no memory of their own.
- Tuples, records, list cells, `Some x`, variant forms with data, strings, floats and closures are blocks. A block has a header of one word and then its fields.

```ocaml
let () =
  Printf.printf "%d\n" max_int;
  Printf.printf "%b\n" (max_int + 1 = min_int);
  let list = [ 2; 3 ] in
  let longer = 1 :: list in
  Printf.printf "%b\n" (List.tl longer == list);
  let a = String.make 2 'x' in
  let b = String.make 2 'x' in
  Printf.printf "%b %b\n" (a = b) (a == b)
```

Output:
```text
4611686018427387903
true
true
true false
```

Integers wrap around without an error. `Int64` holds full 64 bits, but each value is a block. The package `zarith` has integers without a limit.

A list of a thousand integers takes 3000 words: header, item and tail for each cell. An array of the same size takes 1001 words. Arrays of floats and records with only float fields store the numbers directly, without a block for each.

### The garbage collector

New blocks go into the **minor heap**, a small area. Creating a block means moving a pointer, so it is very fast. When the area is full, the collector copies the blocks that are still in use to the **major heap**. Everything else is gone at no extra cost. Most values die young, so this is cheap. The major heap is marked and cleaned in small steps between the work of your program, so pauses stay short.

Two lessons follow. Short-lived values are cheap, so do not fear small tuples and closures. Writing a pointer into an old mutable value costs a little more, because the collector must remember it. That is one reason why changing in place is not always faster than building a new value.

`Gc.stat ()` gives numbers, and `OCAMLRUNPARAM=v=0x400` prints a summary at the end of a program.

### What makes OCaml code slow

| Cause | Better |
|---|---|
| generic `compare` and `=` in hot code | `Int.compare`, `String.equal` |
| `List.nth`, `List.length` in a loop | an array, or a count that you carry along |
| `list @ [ x ]` in a loop | `::` and one `List.rev` |
| `^` in a loop | `Buffer` |
| many floats in tuples | float arrays, or records of floats |
| exceptions with stack traces in a hot path | `raise_notrace` |

Generic comparison works on every type because it walks through the blocks while the program runs. That is slower than a comparison of two integers, and it fails on functions with the exception `Invalid_argument "compare: functional value"`. If the compiler knows the type, as in `fun (a : int) b -> compare a b`, it uses the fast version.

### Bytecode and native code

`ocamlc` creates **bytecode**, which runs on a small virtual machine. `ocamlopt` creates **native** machine code, which is much faster. Dune builds native programs by default where possible. A compiler with the option **flambda** can inline more. Ask for it when the last percents matter.

### Measuring

Do not guess. Build in release mode and use the profiler of the system, `perf record` and `perf report` on Linux. OCaml names are readable there. If the garbage collector shows up high, look for the place that creates most values. The package `memtrace` records where memory comes from.

### Calling C

A line such as `external hash : string -> int = "shop_hash"` declares a C function. The C side gets and returns the type `value` and uses macros such as `Int_val` and `Val_int`.

```c
#include <caml/mlvalues.h>
#include <caml/memory.h>

CAMLprim value shop_hash(value text) {
    CAMLparam1(text);
    long sum = 0;
    for (mlsize_t i = 0; i < caml_string_length(text); i++) {
        sum = sum * 31 + (unsigned char)String_val(text)[i];
    }
    CAMLreturn(Val_long(sum));
}
```

The garbage collector can move blocks. So C code must register its values with `CAMLparam` and `CAMLlocal`, or a pointer may lead to an old place. A mistake here crashes the program much later. The package `ctypes` lets you describe C functions in OCaml and avoids most hand-written stubs.

### Exercise

A program finds the largest item of a list with `List.nth list i` for i from 0 to the end. It takes minutes for 100,000 items. Explain the cost and give a better version.

### Solution

`List.nth` walks from the front each time. For n items that is about n times n / 2 steps, here five billion. One fold needs 100,000:

```ocaml
let largest = function
  | [] -> None
  | first :: rest -> Some (List.fold_left Int.max first rest)

let () =
  match largest [ 4; 9; 2 ] with
  | Some n -> Printf.printf "%d\n" n
  | None -> print_endline "empty"
```

Output:
```text
9
```

`Int.max` avoids the generic comparison that `max` uses.

### Key points

- A value is one word: a direct number or a pointer to a block.
- Creating short-lived values is cheap, because the minor heap is cleaned by copying.
- Generic comparison is slow and fails on functions.
- Arrays and records of floats store the numbers directly.
- C code must register its values with the garbage collector.

### Questions

Question: Why does an OCaml int have 63 bits on a 64-bit machine?
Answer: The lowest bit marks the word as a number and not a pointer. The garbage collector needs this to know which words it must follow. So numbers need no block in memory, at the price of one bit.

Question: Why is allocation cheap in OCaml?
Answer: New blocks go into the minor heap by moving one pointer. When it is full, only the living blocks are copied out, and most are already dead. So short-lived values cost almost nothing to free.

Question: Why can the polymorphic compare be a performance problem?
Answer: It inspects the structure of both values while the program runs and cannot be inlined. In a sort of many integers this costs much more than a machine comparison. Use Int.compare or a comparison with a known type.

Question: What must a C stub do with OCaml values that it holds?
Answer: It must register them with macros such as CAMLparam and CAMLlocal. The collector can move or free blocks whenever C code allocates. Without registration, the C variable would point to an old address.

## Domains, effects and OCaml 5
Two different problems are often mixed up. **Parallelism** means using several processor cores for heavy computing. **Concurrency** means handling many tasks that mostly wait, such as network calls. OCaml 5 has a tool for each.

### Domains for parallel work

Before version 5, a global lock let only one thread run OCaml code at a time. A **domain** now runs in parallel with others. `Domain.spawn` starts a function, and `Domain.join` waits for its result.

```ocaml
let sum_range first last =
  let rec go total n = if n > last then total else go (total + n) (n + 1) in
  go 0 first

let () =
  let left = Domain.spawn (fun () -> sum_range 1 500_000) in
  let right = sum_range 500_001 1_000_000 in
  Printf.printf "%d\n" (Domain.join left + right)
```

Output:
```text
500000500000
```

If the function raises an exception, `Domain.join` raises it again in your code.

A domain is heavy. Create about as many as you have cores, which `Domain.recommended_domain_count ()` tells you, and keep them. The package `domainslib` offers a pool with tasks and a parallel `for`, so you do not create a domain for each piece of work.

### Sharing data

If two domains change the same ref, updates can be lost, because `incr` reads, adds and writes in separate steps. Use `Atomic` for a single value and a `Mutex` for larger steps.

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

For a table that several domains use:

```ocaml
let lock = Mutex.create ()
let table : (string, int) Hashtbl.t = Hashtbl.create 16

let add key value =
  Mutex.protect lock (fun () -> Hashtbl.replace table key value)
```

`Mutex.protect` gives the lock back even after an exception. `Hashtbl`, `Buffer` and `Queue` are not safe to change from several domains without a lock.

A **data race** in ordinary OCaml code cannot corrupt memory as in C. You always read some value that was really written. The result can still be wrong. The compiler can be built with a thread sanitizer that reports races during tests.

The best plan is to share little. Values that never change need no lock at all. Give each domain its own part and join the results.

### Many waiting tasks

A server with thousands of connections must not start a domain for each. It uses light tasks inside one or a few domains. Two families of libraries exist.

**Lwt** is older and widely used. A task that will deliver a value later has the type `'a Lwt.t`, called a promise. You chain steps with `let*`:

```ocaml
let open Lwt.Syntax in
let* user = fetch_user id in
let* orders = fetch_orders user in
Lwt.return (user, orders)
```

Each function that waits has a promise in its type, and so has every function that calls it. A long computation without `let*` blocks all other tasks.

**Eio** needs OCaml 5. Its code looks like ordinary code without promises, because waiting is hidden in effects:

```ocaml
let load id =
  Eio.Fiber.pair (fun () -> fetch_user id) (fun () -> fetch_orders id)
```

A **fiber** is a light task. If one of the two fails, Eio cancels the other. This rule, that tasks live inside a clear block and end with it, is called **structured concurrency**.

### Effect handlers

Eio is built on **effects**. An effect is like an exception that can come back. `perform` stops the function and looks for a handler. The handler receives a **continuation**, which is the stopped rest of the function, and can continue it with a value.

```ocaml
open Effect
open Effect.Deep

type _ Effect.t += Ask : string -> int Effect.t

let total () = perform (Ask "pens") + perform (Ask "cups")

let () =
  let answer name = if name = "pens" then 3 else 4 in
  let result =
    try_with total ()
      {
        effc =
          (fun (type b) (eff : b Effect.t) ->
            match eff with
            | Ask name ->
                Some (fun (k : (b, _) continuation) -> continue k (answer name))
            | _ -> None);
      }
  in
  Printf.printf "%d\n" result
```

Output:
```text
7
```

`total` asks and does not know who answers. A test can use another handler. A scheduler can store the continuation and run another task first, and that is how fibers work. A continuation may be used only once. Effects do not appear in the types, so a missing handler shows up only at run time as `Effect.Unhandled`. Use libraries that are built on effects, and write your own handlers rarely.

### Which tool

| Task | Tool |
|---|---|
| compute with all cores | domains, best through a pool |
| many network connections | Lwt or Eio |
| a blocking C library | a system thread |
| one counter for several domains | `Atomic` |
| a shared table | `Mutex`, or one owner for the table |

### Key points

- Domains run in parallel. Use about one per core.
- Light tasks from Lwt or Eio handle many connections.
- Protect shared mutable data with `Atomic` or `Mutex`.
- A race gives wrong values but does not corrupt memory in pure OCaml code.
- An effect stops a function, and its handler can continue it.

### Questions

Question: Your server must handle thousands of open connections. Why not start one domain for each?
Answer: A domain is heavy and meant to use a CPU core, so you want about as many as you have cores. Use light threads from a library such as Eio or Lwt for the many tasks that mostly wait.

Question: What changed for parallel programs with OCaml 5?
Answer: Before, one global lock allowed only one thread to run OCaml code at a time. OCaml 5 has domains that run on several cores together, and a garbage collector that works with them. It also added effect handlers, which libraries use for light tasks.

Question: How does an effect differ from an exception?
Answer: Both leave the current code and search for a handler. An exception destroys the stopped work. An effect gives the handler a continuation, so it can go on at the same place with a value, now or later.

Question: Two domains call incr on the same ref a thousand times each. What can happen?
Answer: The final value can be less than 2000. Each incr reads, adds and writes, and two domains can read the same old value. Use Atomic.incr, or count separately and add the results after the join.

## Project: a small calculator language
You now build a program that computes texts such as `price * (2 + 1)`. The same technique is used for configuration files, search filters, templates and real programming languages. Each step also shows a strength of OCaml: types that describe the data exactly, matching that takes it apart, and results that carry errors. The path has three stages: text becomes **tokens**, tokens become a **tree**, and the tree becomes a number.

### Stage 1: the tree and its value

Start with the data. A variant describes every expression that can exist.

```ocaml
type op = Add | Sub | Mul | Div

type expr =
  | Num of int
  | Var of string
  | Bin of op * expr * expr

let ( let* ) = Result.bind

let apply op a b =
  match op with
  | Add -> Ok (a + b)
  | Sub -> Ok (a - b)
  | Mul -> Ok (a * b)
  | Div -> if b = 0 then Error "division by zero" else Ok (a / b)

let rec eval env = function
  | Num n -> Ok n
  | Var name ->
      Option.to_result ~none:("unknown name " ^ name) (List.assoc_opt name env)
  | Bin (op, left, right) ->
      let* a = eval env left in
      let* b = eval env right in
      apply op a b

let show = function
  | Ok n -> print_endline (string_of_int n)
  | Error text -> print_endline ("error: " ^ text)

let () =
  let env = [ ("price", 5) ] in
  show (eval env (Bin (Mul, Var "price", Num 3)));
  show (eval env (Bin (Div, Num 1, Num 0)));
  show (eval env (Var "tax"))
```

Output:
```text
15
error: division by zero
error: unknown name tax
```

`env` is a list of pairs from names to values. The errors are values, so nothing can escape unnoticed. You can test this stage before any text is read.

### Stage 2: from text to tokens

A token is the smallest unit with a meaning: a number, a name or a sign. The function walks through the text with a position and collects tokens in reverse.

```ocaml
type token = Number of int | Name of string | Sign of char

let is_digit c = c >= '0' && c <= '9'
let is_letter c = c >= 'a' && c <= 'z'

let tokenize text =
  let size = String.length text in
  let rec stop_of test i =
    if i < size && test text.[i] then stop_of test (i + 1) else i
  in
  let rec go i found =
    if i >= size then Ok (List.rev found)
    else
      let part test =
        let stop = stop_of test i in
        (String.sub text i (stop - i), stop)
      in
      match text.[i] with
      | ' ' -> go (i + 1) found
      | ('+' | '-' | '*' | '/' | '(' | ')') as c -> go (i + 1) (Sign c :: found)
      | c when is_digit c ->
          let digits, stop = part is_digit in
          go stop (Number (int_of_string digits) :: found)
      | c when is_letter c ->
          let name, stop = part is_letter in
          go stop (Name name :: found)
      | c -> Error (Printf.sprintf "bad character %C at %d" c i)
  in
  go 0 []

let show = function
  | Number n -> string_of_int n
  | Name name -> name
  | Sign c -> Printf.sprintf "'%c'" c

let () =
  match tokenize "price*(20 + 1)" with
  | Ok tokens -> print_endline (String.concat " " (List.map show tokens))
  | Error text -> print_endline text
```

Output:
```text
price '*' '(' 20 '+' 1 ')'
```

`stop_of` finds the end of a word or number, so `20` is one token. It takes the test as an argument and serves both cases. `part` returns the piece and the position after it, and `go` continues there.

The tokenizer knows nothing about meaning. `) 5 + +` gives tokens without an error, because order is the job of the next stage. This split keeps both parts small. Two limits remain: names have only small letters, and `int_of_string` raises `Failure` for a number that is too large. Use `int_of_string_opt` to turn that into an error value.

### Stage 3: from tokens to a tree

The hard part is order: `2 + 3 * 4` must multiply first. A **recursive descent parser** solves it with one function for each level. A sum consists of products, and a product consists of atoms. An atom is a number, a name or a sum in parentheses.

```text
sum     = product, then any number of (+ or -) product
product = atom, then any number of (* or /) atom
atom    = number | name | "(" sum ")"
```

Each function takes the tokens and returns a tree and the tokens that are left.

```ocaml
type op = Add | Sub | Mul | Div
type expr = Num of int | Var of string | Bin of op * expr * expr
type token = Number of int | Name of string | Sign of char

let ( let* ) = Result.bind

let rec sum tokens =
  let* (first, rest) = product tokens in
  more_sum first rest

and more_sum left = function
  | Sign (('+' | '-') as c) :: rest ->
      let* (right, rest) = product rest in
      more_sum (Bin ((if c = '+' then Add else Sub), left, right)) rest
  | rest -> Ok (left, rest)

and product tokens =
  let* (first, rest) = atom tokens in
  more_product first rest

and more_product left = function
  | Sign (('*' | '/') as c) :: rest ->
      let* (right, rest) = atom rest in
      more_product (Bin ((if c = '*' then Mul else Div), left, right)) rest
  | rest -> Ok (left, rest)

and atom = function
  | Number n :: rest -> Ok (Num n, rest)
  | Name name :: rest -> Ok (Var name, rest)
  | Sign '(' :: rest -> (
      let* (inside, rest) = sum rest in
      match rest with
      | Sign ')' :: rest -> Ok (inside, rest)
      | _ -> Error "missing )")
  | _ -> Error "expected a value"

let parse tokens =
  let* (tree, rest) = sum tokens in
  if rest = [] then Ok tree else Error "unexpected text at the end"

let rec show = function
  | Num n -> string_of_int n
  | Var name -> name
  | Bin (op, a, b) ->
      let sign =
        match op with Add -> "+" | Sub -> "-" | Mul -> "*" | Div -> "/"
      in
      Printf.sprintf "(%s %s %s)" (show a) sign (show b)

let () =
  let test tokens =
    match parse tokens with
    | Ok tree -> print_endline (show tree)
    | Error text -> print_endline ("error: " ^ text)
  in
  test [ Number 2; Sign '+'; Number 3; Sign '*'; Number 4 ];
  test [ Number 9; Sign '-'; Number 4; Sign '-'; Number 1 ];
  test [ Sign '('; Number 2 ]
```

Output:
```text
(2 + (3 * 4))
((9 - 4) - 1)
error: missing )
```

Look at the second line. `9 - 4 - 1` must group from the left. `more_sum` does this, because it puts the finished left side into the new node before it goes on. The left side is an accumulator, as in the lesson on lists.

The parentheses need no special rule for order. `atom` calls `sum` for the inside, so everything between them becomes one finished tree, and the outer function treats it like a number. That is also why the functions are joined with `and`: they call each other in a circle.

### Joining the stages

With the three stages in one library, the main function is short:

```ocaml
let run env text =
  let* tokens = tokenize text in
  let* tree = parse tokens in
  eval env tree
```

Put each stage into its own module with an `.mli`, and write tests for each one. A good test for the whole is a table of texts with their results, including wrong texts: an empty text, `2 +`, `(2`, `2 3` and `1 / 0`. A useful property is that printing a tree and parsing the result gives the same tree again.

A next step is to store the position with each token, so that an error can point at the place in the text. Users value this more than any new operator.

### Exercise

Add a minus in front of a value, as in `-5 + 2`. Which function changes, and how can you do it without a new form in `expr`?

### Solution

Only `atom` changes, because a sign in front binds more strongly than multiplication:

```ocaml
  | Sign '-' :: rest ->
      let* (value, rest) = atom rest in
      Ok (Bin (Sub, Num 0, value), rest)
```

`-x` is stored as `0 - x`. The evaluator stays the same. A separate form `Neg of expr` would be clearer if you want to print the text as it was written. The compiler would then show you each match that must handle it.

### Key points

- Start with the type of the tree, then write the evaluator.
- A tokenizer turns characters into units, and a parser turns units into a tree.
- One function per level gives the right order of operations.
- Carry the finished left side along to group from the left.
- Results with `let*` join all stages into one short function.

### Questions

Question: How does a recursive descent parser make multiplication bind more strongly than addition?
Answer: There is one function per level. The function for sums asks the function for products for its parts. So a product is complete before the sum uses it, and it ends up deeper in the tree.

Question: Why is OCaml often used for compilers and similar tools?
Answer: Variants describe syntax trees exactly, and pattern matching takes them apart in few lines. The compiler warns when a new kind of node is not handled somewhere. Trees that never change are also easy to transform step by step.

Question: Your parser reads `9 - 4 - 1` as `9 - (4 - 1)`. What went wrong?
Answer: The function for sums calls itself for the right side, so everything to the right is grouped first. For operators that group from the left, parse only the next product and put the finished left part into the new node, in a loop or with an accumulator.
