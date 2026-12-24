---
title: Going further
level: intermediate
---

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

### Key points

- The result shows in the function's type, so the caller must deal with the error case.

### Questions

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

### Key points

- Outside code can create values only through the module's functions, so every value has passed the module's checks.

### Questions

Question: What does an abstract type in a module signature let you guarantee?
Answer: Outside code can create values only through the module's functions, so every value has passed the module's checks. You can also change how the type is stored without breaking users.
