---
title: Lua
group: languages
summary: Script games, tools and servers with a small language that embeds in C programs.
aliases: LuaJIT, Lua scripting
---

# Basic

## One table type for lists and maps
Lua has one built-in data structure: the table. It works as a list when the keys are the numbers 1, 2, 3 and so on, and as a map when the keys are strings or other values. Lists start at 1, not 0. Reading a key that does not exist gives `nil`, and setting a key to `nil` removes it. The `#` operator gives the length of a list, but it is only reliable when there are no gaps. If you set an item in the middle to `nil`, `#` may stop before the gap or count past it.

```lua
local user = { name = "Asha", "admin", "editor" }
user.age = 30

print(user.name .. " " .. user.age)
print(user[1])
print(#user)

user.name = nil
print(user.name)
```

Output:
```text
Asha 30
admin
2
nil
```

Question: Why should you use table.remove instead of setting a middle list item to nil?
Answer: Setting it to nil leaves a gap, and the length operator is not reliable for a list with gaps. table.remove shifts the later items down, so the list stays continuous.

## Variables are global unless you write local
In Lua a variable that you assign without `local` is global. Every other part of the program can read it and overwrite it. This means a forgotten `local` or a spelling mistake does not fail. It silently creates a new global. A local variable is visible only inside its block, and it is also faster, because Lua keeps it in a register instead of looking it up by name in a table. Write `local` by default, for functions too, and use a checker such as luacheck to find accidental globals.

```lua
local function double(n)
  result = n * 2
  return result
end

local function triple(n)
  local answer = n * 3
  return answer
end

double(4)
triple(4)
print(result)
print(answer)
```

Output:
```text
8
nil
```

Question: What goes wrong when you forget the word local inside a function?
Answer: The variable becomes global, so it stays alive after the function ends and other code can read or overwrite it by accident. Lua gives no error, which makes the bug hard to notice.

# Intermediate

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

Question: When would you return nil and a message, and when would you raise an error and use pcall?
Answer: Return nil and a message for failures the caller should expect, such as a missing file. Raise an error for broken rules or bugs, and use pcall at a boundary where the program must keep running.

# Advanced

## Coroutines take turns on one thread
A coroutine is a function that can pause with `coroutine.yield` and continue later from the same place, with its local variables kept. Coroutines are cooperative: only one runs at a time, and it keeps running until it yields or ends. They do not use more CPU cores. They are useful for generators, game scripts that wait for several frames, and servers that pause a request while the network is slow. The danger is a coroutine that runs a long loop or a blocking call without yielding, because everything else in that Lua state waits.

```lua
local function squares(limit)
  return coroutine.wrap(function()
    for i = 1, limit do
      coroutine.yield(i * i)
    end
  end)
end

for value in squares(3) do
  print(value)
end
```

Output:
```text
1
4
9
```

Question: Why can one coroutine with a long loop freeze a whole Lua game script or server?
Answer: Coroutines are cooperative and only one runs at a time in a Lua state. Nothing can take over until the running one yields or ends, so a long loop without a yield blocks all the others.

## Embedding Lua and limiting scripts
Lua is a C library, so a host program can create a Lua state, load a script and call it. The two sides exchange values through a stack: C pushes arguments, Lua leaves results, and C reads them by position. Running scripts from users needs limits. Open only the libraries they need, because `os` and `io` give access to the system, and even the base library has functions that read files. Refuse precompiled bytecode, since damaged bytecode can crash the process. Limit memory with a custom allocator and stop endless loops with a debug hook that counts instructions.

```c
lua_State *L = luaL_newstate();
luaL_requiref(L, "math", luaopen_math, 1);
lua_pop(L, 1);

if (luaL_loadbufferx(L, code, size, "rule", "t") != LUA_OK ||
    lua_pcall(L, 0, 1, 0) != LUA_OK) {
  fprintf(stderr, "%s\n", lua_tostring(L, -1));
} else {
  printf("%lld\n", (long long)lua_tointeger(L, -1));
}
lua_close(L);
```

Question: Your app runs Lua scripts written by users. What do you limit, and why?
Answer: Expose only safe libraries and functions so scripts cannot reach files or the system, and accept only source text because bad bytecode can crash the process. Also cap memory and instruction count so one script cannot use everything.
