---
title: Interview preparation
level: advanced
---

## Tricky cases that interviewers like
OCaml interviews test three things. Can you design types that fit the problem? Can you write recursion on lists and trees without help? Do you know where the language surprises people? This lesson covers the surprises.

### Read this program

```ocaml
let rate = 10
let apply x = x * rate
let rate = 20

let () =
  Printf.printf "%d %d\n" (apply 2) rate;
  Printf.printf "%d %d\n" (-7 / 2) (-7 mod 2);
  let a = [| 1; 2 |] in
  let b = a in
  let c = Array.copy a in
  b.(0) <- 9;
  Printf.printf "%d %d\n" a.(0) c.(0);
  if rate > 100 then print_endline "big";
  print_endline "always";
  Printf.printf "%b\n" (List.map succ [ 1 ] == List.map succ [ 1 ])
```

Output:
```text
20 20
-3 -1
9 1
always
false
```

- `apply` keeps the first `rate`. The second `let` creates a new name and does not change the old one.
- Integer division cuts toward zero, and `mod` takes the sign of the left number. So `n mod 2 = 1` is a wrong test for odd numbers when n can be negative. Use `n mod 2 <> 0`.
- Arrays are shared by assignment.
- `if a then b; c` runs `c` in every case. The `if` ends at the semicolon. Use `begin ... end` or parentheses for several steps.
- `==` compares places in memory, and two new lists are different places.

### Order of evaluation

OCaml does not define the order in which the arguments of a function are computed. In practice it is often from right to left. So `add (read ()) (read ())` may read the second one first. If the order matters, name the results with `let` in the order you want. The same is true for the parts of a tuple.

### A match that swallows cases

```ocaml
let label a b =
  match a with
  | Some x -> match b with
              | Some y -> x + y
              | None -> x
  | None -> 0
```

The indentation lies. The last case belongs to the inner match, so the compiler warns that a case is unused and that the outer match is incomplete. Put parentheses around the inner match, or match on both at once: `match (a, b) with`.

### What does this type tell you?

| Type | What you can say |
|---|---|
| `'a -> 'a` | returns its argument, raises or never ends |
| `'a list -> 'a option` | picks an item, or none |
| `('a -> bool) -> 'a list -> 'a list` | a filter or something similar |
| `'a -> 'b` | never returns normally, like `raise` and `failwith` |
| `unit -> 'a` | cannot return a useful value for every type |

Interviewers show a type and ask what the function can do. The argument is always the same: code that knows nothing about `'a` cannot create one or look inside.

### Fold in both directions

`List.fold_left (fun acc x -> x :: acc) [] list` reverses a list. `List.fold_right (fun x acc -> x :: acc) list []` copies it. Be able to write `map` and `filter` with a fold on a whiteboard:

```ocaml
let map f list = List.rev (List.fold_left (fun acc x -> f x :: acc) [] list)

let filter test list =
  List.fold_right (fun x acc -> if test x then x :: acc else acc) list []

let () =
  let show l = print_endline (String.concat " " (List.map string_of_int l)) in
  show (map (fun x -> x * 2) [ 1; 2; 3 ]);
  show (filter (fun x -> x > 1) [ 1; 2; 3 ])
```

Output:
```text
2 4 6
2 3
```

### Compared with other languages

- **Haskell** computes values only when needed, and effects show in the types. OCaml computes at once, and effects such as printing are allowed anywhere. OCaml has modules and functors, and Haskell has type classes.
- **Rust** also has variants, matching and no null. It frees memory through ownership rules, without a collector. OCaml code is shorter, and Rust gives more control over memory.
- **F#** comes from the same family and runs on .NET. It has no functors.

### Exercise

Write `balanced text`, which checks that the brackets `()`, `[]` and `{}` match. Other characters are ignored. `(a[b])` is fine, and `(]` and `(` are not. This is one of the most common tasks.

### Solution

```ocaml
let balanced text =
  let fits = function
    | '(', ')' | '[', ']' | '{', '}' -> true
    | _ -> false
  in
  let rec go waiting = function
    | [] -> waiting = []
    | (('(' | '[' | '{') as c) :: rest -> go (c :: waiting) rest
    | ((')' | ']' | '}') as c) :: rest -> (
        match waiting with
        | opened :: others when fits (opened, c) -> go others rest
        | _ -> false)
    | _ :: rest -> go waiting rest
  in
  go [] (List.of_seq (String.to_seq text))

let () =
  List.iter
    (fun text -> Printf.printf "%b\n" (balanced text))
    [ "(a[b])"; "(]"; "(" ]
```

Output:
```text
true
false
false
```

The list `waiting` is used as a stack. Say in the interview why the empty list at the end matters: otherwise `(` would pass.

### Key points

- A new `let` never changes older functions.
- `mod` can be negative, so test for odd numbers with `<> 0`.
- `;` ends an `if` without `else`.
- The order in which arguments are computed is not defined.
- Read a type to tell what a function can and cannot do.

### Questions

Question: What can a function of type `'a -> 'b` do?
Answer: It can never return a normal value, because it cannot create a value of any type that the caller wishes. So it raises an exception or runs forever. `failwith` and `raise` have result types like this.

Question: Why can `f (read ()) (read ())` give the values in the wrong order?
Answer: The order in which OCaml evaluates arguments is not specified, and it is often right to left. If the calls have effects, bind them with let in the order you need and then call f.

Question: How do you test whether an integer that may be negative is odd?
Answer: With `n mod 2 <> 0`. For negative numbers, mod gives -1, so a comparison with 1 fails for them.

Question: How does OCaml compare with Haskell in one or two sentences?
Answer: Both have type inference, variants and pattern matching. OCaml evaluates eagerly and allows effects anywhere, which makes cost and order easier to predict, and it has a strong module system. Haskell evaluates lazily, tracks effects in the types and uses type classes.

## Longer scenarios and design tasks
In the second half of an interview you design something or explain how you would solve a problem at work. Talk while you think, start with the types, and name what could go wrong. Here are typical tasks with full answers.

### Task 1: model an order

*An order is a draft, is paid, or is shipped. Paid orders have a payment number. Shipped orders also have a tracking number. Write the types and a function that ships an order.*

```ocaml
type state =
  | Draft
  | Paid of { payment : string }
  | Shipped of { payment : string; tracking : string }

type order = { id : int; state : state }

let ship ~tracking order =
  match order.state with
  | Paid { payment } -> Ok { order with state = Shipped { payment; tracking } }
  | Draft -> Error "not paid"
  | Shipped _ -> Error "already shipped"

let show = function
  | Ok { id; state = Shipped { tracking; _ } } ->
      Printf.printf "%d %s\n" id tracking
  | Ok { id; _ } -> Printf.printf "%d\n" id
  | Error reason -> print_endline reason

let () =
  show (ship ~tracking:"T9" { id = 1; state = Paid { payment = "P1" } });
  show (ship ~tracking:"T9" { id = 2; state = Draft })
```

Output:
```text
1 T9
not paid
```

What the interviewer wants to hear: a shipped order without a payment cannot be written. All states are matched by name, so a new state such as `Refunded` leads to a warning here. The function returns a result, because a wrong state is something that the caller must handle.

A follow-up question is whether the type can stop you from calling `ship` on a draft at all. Yes, with a phantom type or separate types for each state. Then add the cost: a list with mixed orders becomes harder, so you do it only where a mistake is expensive.

### Task 2: the most frequent words

*Return the k most frequent words of a text.*

```ocaml
module M = Map.Make (String)

let top k text =
  let bump old = Some (1 + Option.value old ~default:0) in
  String.split_on_char ' ' (String.lowercase_ascii text)
  |> List.filter (fun word -> word <> "")
  |> List.fold_left (fun map word -> M.update word bump map) M.empty
  |> M.bindings
  |> List.sort (fun (a, n) (b, m) ->
         match Int.compare m n with 0 -> String.compare a b | c -> c)
  |> List.filteri (fun i _ -> i < k)

let () =
  List.iter
    (fun (word, n) -> Printf.printf "%s %d\n" word n)
    (top 2 "tea milk Tea sugar milk tea")
```

Output:
```text
tea 3
milk 2
```

Name the cost: counting takes n log n string comparisons with a map, and sorting depends only on the number of different words. For very many words, count in a `Hashtbl` and keep only k items in a small ordered set. Say how you break ties, here by the alphabet, because otherwise the result is not defined.

### Task 3: a service uses more and more memory

Talk through the steps:

1. Is it growth without end, or only a high level? Watch the numbers of `Gc.stat` over time.
2. OCaml frees what cannot be reached. So growth means that something still holds the data: a global `Hashtbl` that works as a cache without a limit, a list of handlers, or a closure that keeps a large value.
3. Find it with a memory recording, for example from `memtrace`, which shows where living blocks were created.
4. Fix it with a limit or an expiry time for the cache. The module `Ephemeron` holds keys weakly for special cases.
5. Memory outside the OCaml heap, from C libraries, does not appear in `Gc.stat`. If the process grows and the heap does not, look there.

### Task 4: a slow batch job

*A job reads a million lines and takes an hour.*

Measure with a profiler first. Suspect `@` or `^` in a loop, `List.assoc` as a table, `List.length` in a condition, and generic comparison. Those turn a job that grows with n into one that grows with n squared. Replace them, read the input line by line, and measure again. Only then think about domains: split the input into parts, give each domain its own table, and merge the tables at the end.

### Task 5: exceptions or results in a team

*Your team argues about error handling. What do you propose?*

A clear rule is better than a perfect one. Functions of a module return `result` with a variant of errors for failures that callers can react to. Mistakes in the program raise `Invalid_argument` and are not caught. Libraries that raise are wrapped at the border. One place at the top, such as the request handler, catches everything, writes it to the log with the stack trace and answers with a general error.

### Exercise

Without running it, say what is wrong with this cache in a program with several domains, and list two solutions.

```ocaml
let cache : (string, int) Hashtbl.t = Hashtbl.create 64

let lookup key compute =
  match Hashtbl.find_opt cache key with
  | Some value -> value
  | None ->
      let value = compute key in
      Hashtbl.add cache key value;
      value
```

### Solution

`Hashtbl` is not made for changes from several domains. Two domains that add at the same time can lose entries or raise errors. Two domains can also compute the same key twice.

- Put a `Mutex` around the lookup and around the insertion. Do not hold it while `compute` runs if that is slow. Then check again before you insert, and accept that some work may be done twice.
- Give each domain its own cache with `Domain.DLS`, the storage per domain. No lock is needed, at the price of more memory and repeated work.

The cache also grows without a limit, and a strong answer mentions it.

### Key points

- Start a design with the types, and make wrong states impossible.
- Say the cost of your solution and how ties are handled.
- Growing memory in OCaml means that something still holds the data.
- Look for hidden loops such as `@`, `^` and `List.assoc` before you use more cores.
- Tables need a lock or one owner when several domains use them.

### Questions

Question: How do you begin when you are asked to design a program in OCaml?
Answer: I write the types first: variants for the states, records for the data, and abstract types for values with rules. Then I write the signatures of the main functions. This shows the gaps in the task early, and the interviewer can correct me before any code exists.

Question: Can an OCaml program leak memory although it has a garbage collector?
Answer: Yes, in the sense that memory grows without end. The collector frees only what cannot be reached. A global table without a limit, a list of listeners or a closure can keep data reachable forever.

Question: A colleague wants to speed up a job with domains. What do you ask first?
Answer: Whether the job was profiled and where the time goes. A quadratic loop or a slow comparison costs more than several cores can win back. I also ask whether the work can be split into parts that share nothing.

Question: How would you handle errors in an OCaml web service?
Answer: Expected failures are results with a variant that the handler turns into a status code. Mistakes raise exceptions, and one place around each request catches them, logs the trace and returns a general error. Database and network libraries that raise are wrapped at the border.
