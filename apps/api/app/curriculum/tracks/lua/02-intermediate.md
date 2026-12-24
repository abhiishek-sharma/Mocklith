---
title: Going further
level: intermediate
---

## Metatables and simple classes
A metatable is a table that tells Lua what to do when a normal table cannot handle an operation. The most used field is `__index`: when a key is missing, Lua looks for it there. This is how people build classes. The object holds its own data, and `__index` points at a table with the shared methods. The colon in `account:deposit(5)` passes the object itself as a hidden first argument called `self`. A common bug is calling a method with a dot, which leaves `self` out.

```lua
local Account = {}
Account.__index = Account

function Account.new(balance)
  return setmetatable({ balance = balance }, Account)
end

function Account:deposit(amount)
  self.balance = self.balance + amount
end

local a = Account.new(10)
a:deposit(5)
print(a.balance)
print(rawget(a, "deposit"))
```

Output:
```text
15
nil
```

### Key points

- The key is missing in the object, so Lua follows the __index field of its metatable and finds deposit in the Account table.

### Questions

Question: The object has no deposit field of its own. How does a:deposit(5) still work?
Answer: The key is missing in the object, so Lua follows the __index field of its metatable and finds deposit in the Account table. The colon then passes the object as self.

## Catching errors with pcall
Lua has no `try` and `catch`. You raise an error with `error` and catch it with `pcall`, short for protected call. `pcall` runs a function and returns `true` plus the results, or `false` plus the error value. The error value can be a string or a table, and a table lets callers check a code instead of matching text. For failures you expect, such as a missing file, the usual style is to return `nil` and a message, as `io.open` does. The trap is ignoring the first result of `pcall`, which hides the failure.

```lua
local function parse_port(text)
  local port = tonumber(text)
  if not port then
    error({ code = "bad_port", value = text })
  end
  return port
end

local ok, result = pcall(parse_port, "8080")
print(tostring(ok) .. " " .. result)

ok, result = pcall(parse_port, "abc")
print(tostring(ok) .. " " .. result.code)
```

Output:
```text
true 8080
false bad_port
```

### Key points

- Return nil and a message for failures the caller should expect, such as a missing file.

### Questions

Question: When would you return nil and a message, and when would you raise an error and use pcall?
Answer: Return nil and a message for failures the caller should expect, such as a missing file. Raise an error for broken rules or bugs, and use pcall at a boundary where the program must keep running.
