---
title: Interview preparation
level: advanced
---

## Lua interview questions and scenarios
Lua comes up in interviews for game studios, for network and gateway software, for embedded devices, and for tools that users can extend. The language is small, so interviewers go deep into a few topics: tables, metatables, closures, coroutines, and the connection to C.

### How the topic is asked

1. **Quick questions** about truth values, `pairs` and `ipairs`, dot and colon.
2. **Reading code** and saying what it prints, or finding the missing `local`.
3. **A small task**, such as a class, a deep copy, an event system or a cache.
4. **Design**: how scripts and the host program share the work, and how you keep scripts safe and fast.

### Predict the output

```lua
print("10" + 5, "10" .. 5)
print(10 / 2, 7 // 2, 3 == 3.0)
print(not 0, not nil, nil == false)
print(select("#", nil, nil), #"a b")

local t = {}
t[1.0] = "one"
t["1"] = "text"
print(t[1], #t)

local function f() return 1, 2, 3 end
local list = { f(), f() }
print(#list)

local a = { value = 1 }
local b = setmetatable({}, { __index = a })
b.value = b.value + 1
print(a.value, b.value)
```

Output:
```text
15	105
5.0	3	true
false	true	false
2	3
one	1
4
1	2
```

- `+` turns the text into a number, `..` turns the number into text.
- 0 counts as true, so `not 0` is false. `nil` and `false` are different values.
- A float key with a whole value is stored as the integer key 1. The text "1" is another key.
- `{ f(), f() }` has 1 + 3 elements. The first call is cut to one value.
- Reading `b.value` goes to `a`, and writing creates the key in `b`. So `a` stays 1.

### Pairs that are easy to confuse

| Pair | Difference |
|---|---|
| `a.f(x)` and `a:f(x)` | the colon passes `a` as the first argument |
| `pairs` and `ipairs` | all keys without order, 1 to the first gap |
| `nil` and `false` | a missing key, a stored value |
| `error` and `return nil, msg` | broken rule, expected failure |
| `__index` and `__newindex` | reading, writing a missing key |
| `resume` and `wrap` | returns a status, passes errors on |
| `find` and `match` | positions, text |
| `require` and `dofile` | runs once and stores, runs every time |

### Scenario: scripting for a game

"Our designers should write enemy behavior themselves. How would you set it up?" Begin with the border: the engine in C++ or C# does movement, physics and drawing. Lua decides what happens. Offer a small, clear set of functions, such as `move_to`, `wait` and `say`, and not the whole engine. Run each behavior as a coroutine, so that designers write steps from top to bottom. Wrap each script in a protected call, show the error with its line in the game, and let the rest go on. Reload a script when its file changes, because fast tries are the main reason to have scripts. Measure the time per script and show it, so that slow ones are found early.

### Scenario: memory grows

"After three hours, the server needs 2 GB." Print `collectgarbage("count")` at regular times to confirm that Lua holds the memory and not the C part. Then look for places that only add: caches without a limit, global lists, event handlers of closed connections, closures that hold a large object. Count the entries of the suspects while the server runs. The repair is to remove entries when their owner goes away, to set a limit on caches, or to use weak tables. Finally add a test that opens and closes a thousand connections and compares the memory before and after.

### Scenario: a script from a customer

"A customer's rule stopped our gateway." First the immediate step: disable this one rule and keep its text and input. Then explain the protection that was missing: an environment that starts empty, source text only, an instruction limit, a memory limit, a protected call around each run. Say what an instruction limit does not cover, namely long work inside C functions. For the future, run new rules against recorded traffic with these limits before they become active.

### Scenario: port a script to LuaJIT

"This tool was written for Lua 5.4 and should run in our server, which contains LuaJIT." List the differences that you look for: `//` and the bit operators, which become `math.floor(a / b)` and the library `bit`. Integers, which are floats there, so large numbers above 2^53 lose digits. `table.unpack`, which is `unpack`. `<const>` and `<close>`, which do not exist. `load` with an environment, which works in LuaJIT but not in plain 5.1. Then run the tests on both versions.

### Before the interview

- Write a class with inheritance, an iterator and a safe `pcall` wrapper from memory.
- Know one engine or host in which you used Lua, and what it offered to scripts.
- Prepare a story of a bug with a global variable. Almost everybody has one.
- If the role includes C, practice the stack on paper: write what lies on it after each call.

### Exercise

Write `deep_copy(value)`. It copies nested tables and works when a table contains itself.

### Solution

```lua
local function deep_copy(value, seen)
  if type(value) ~= "table" then return value end
  seen = seen or {}
  if seen[value] then return seen[value] end
  local copy = {}
  seen[value] = copy
  for key, item in pairs(value) do
    copy[deep_copy(key, seen)] = deep_copy(item, seen)
  end
  return setmetatable(copy, getmetatable(value))
end

local original = { name = "map", size = { w = 3 } }
original.me = original
local clone = deep_copy(original)
clone.size.w = 9
print(original.size.w, clone.name)
print(clone.me == clone, clone.me == original)
```

Output:
```text
3	map
true	false
```

`seen` remembers which table became which copy, and it is filled before the loop. So the reference back to the start finds the copy and does not run for ever. Say aloud that functions and userdata are shared and not copied, and that the metatable is kept.

### Key points

- Explain each surprise by its rule: truth values, cut results, float keys, reading through `__index`.
- For a design question, start with the border between host and script.
- For unsafe scripts, name the four limits: environment, source only, instructions, memory.
- Always ask which Lua version is meant.

### Questions

Question: Explain Lua to a C++ developer in a few sentences.
Answer: It is a small scripting language that runs inside your program as a library. It has one data structure, the table, and functions are values. Types belong to values and memory is managed for you. You register C++ functions, load scripts and exchange values through a stack.

Question: What is the output of #t for a table with a nil in the middle?
Answer: It is not defined exactly. The length operator returns some position that is followed by nil, so it can be the end or the place before the gap. Lists should have no gaps, and if they must, store the count yourself, as table.pack does in the field n.

Question: How would you implement private members of an object?
Answer: Create the object in a function, keep the data in local variables and return a table of closures that use them. It is really private, but each object needs its own functions. With metatables, data is visible, and people mark private names with an underscore.

Question: Why would a studio choose Lua and not compile everything in C++?
Answer: Designers can change behavior without a compiler and see the result at once. A script error can be caught, while an error in C++ often ends the program. Scripts can be updated and shared by players. The price is lower speed, so heavy work stays in C++.

Question: How do you find an accidental global variable in a large code base?
Answer: Run luacheck, which reports each assignment to an undeclared name with its line. At run time, a metatable on _G with __newindex and __index can raise an error for unknown names. I would add luacheck to the automatic checks, so that new ones cannot come in.
