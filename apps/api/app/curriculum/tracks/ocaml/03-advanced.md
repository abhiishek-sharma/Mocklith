---
title: In depth
level: advanced
---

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

### Key points

- The functor ties one ordering to the map type itself, so every operation uses the same one.

### Questions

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

### Key points

- A domain is heavy and meant to use a CPU core, so you want about as many as you have cores.

### Questions

Question: Your server must handle thousands of open connections. Why not start one domain for each?
Answer: A domain is heavy and meant to use a CPU core, so you want about as many as you have cores. Use light threads from a library such as Eio or Lwt for the many tasks that mostly wait.
