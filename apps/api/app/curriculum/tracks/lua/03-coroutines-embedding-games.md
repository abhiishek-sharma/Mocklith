---
title: Coroutines, embedding, speed and a game
level: advanced
---

## Coroutines take turns on one thread
A character in a game walks to the door, waits two seconds, says something and walks back. As a normal function, this would stop the whole game for two seconds. As a coroutine, it pauses, and the game goes on.

### Pause and continue

A **coroutine** is a function that can pause with `coroutine.yield` and continue later from the same place, with its local variables kept.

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

`coroutine.wrap` turns the function into one that runs until the next `yield` each time you call it, and returns the yielded value. That is just what a `for` loop needs. Compared with the iterators you wrote before, the code reads like an ordinary loop, and Lua remembers the position for you.

### Create, resume, status

The longer form gives more control, and it lets values travel in both directions.

```lua
local co = coroutine.create(function(a)
  local b = coroutine.yield(a * 2)
  return a + b
end)

print(coroutine.resume(co, 5))
print(coroutine.status(co))
print(coroutine.resume(co, 7))
print(coroutine.status(co))
print(coroutine.resume(co))
```

Output:
```text
true	10
suspended
true	12
dead
false	cannot resume dead coroutine
```

The first `resume` starts the function with `a = 5`. It runs to the `yield` and hands out 10. The second `resume` continues, and its argument 7 becomes the result of `yield`, so `b` is 7. The function then ends, and its return value is the last result.

`resume` works like `pcall`: the first result tells whether all went well. An error inside kills the coroutine but not the program. If you ignore that first result, errors vanish. `coroutine.wrap` does not catch errors. It passes them on.

### Many tasks

Coroutines are **cooperative**: only one runs at a time, and it keeps running until it yields or ends. A **scheduler** is a loop that gives each a turn.

```lua
local function blink(name, times)
  for i = 1, times do
    print(name .. " " .. i)
    coroutine.yield()
  end
end

local tasks = {
  coroutine.create(function() blink("red", 2) end),
  coroutine.create(function() blink("blue", 3) end),
}

while #tasks > 0 do
  for i = #tasks, 1, -1 do
    local ok, problem = coroutine.resume(tasks[i])
    if not ok then print("failed: " .. tostring(problem)) end
    if coroutine.status(tasks[i]) == "dead" then
      table.remove(tasks, i)
    end
  end
end
```

Output:
```text
blue 1
red 1
blue 2
red 2
blue 3
```

The loop goes backward because it removes finished tasks. In a game, the inner loop runs once per frame. A function `wait(seconds)` then yields again and again until enough time has passed, and a script can be written as a simple list of steps:

```lua
local function guard(self)
  self:walk_to("door")
  wait(2)
  self:say("Nobody here.")
  self:walk_to("post")
end
```

Servers built on Lua use the same idea. When a script waits for the network, the server pauses its coroutine and handles other requests. The script looks as if it were blocking, and it is not.

### Limits

- Coroutines do not use more processor cores. They divide the time of one thread.
- A long loop or a blocking call without a `yield` stops everything else in that Lua state.
- In Lua 5.1, you cannot yield across `pcall`, a metamethod or a C function. Later versions and LuaJIT allow most cases.
- `coroutine.isyieldable()` tells you whether a yield is possible, and `coroutine.close(co)`, new in 5.4, ends a paused coroutine and closes its `<close>` variables.

### Exercise

Write a generator `lines_of(text, width)` that yields pieces of a text with at most `width` characters. For `"abcdefg"` and 3, it gives `abc`, `def`, `g`.

### Solution

```lua
local function lines_of(text, width)
  return coroutine.wrap(function()
    for from = 1, #text, width do
      coroutine.yield(text:sub(from, from + width - 1))
    end
  end)
end
for piece in lines_of("abcdefg", 3) do
  print(piece)
end
```

Output:
```text
abc
def
g
```

When the function ends without a value, the wrapped function returns nothing, and the loop stops.

### Key points

- `yield` pauses a coroutine, and `resume` continues it. Both can carry values.
- `resume` returns false and the error like `pcall`, so check it.
- Only one coroutine runs at a time, and a long loop without a yield blocks all.
- `coroutine.wrap` is the short form for generators.

### Questions

Question: Why can one coroutine with a long loop freeze a whole Lua game script or server?
Answer: Coroutines are cooperative and only one runs at a time in a Lua state. Nothing can take over until the running one yields or ends, so a long loop without a yield blocks all the others.

Question: What is the difference between a coroutine and a thread of the operating system?
Answer: Threads can run at the same time on several cores, and the system may interrupt them at any moment. A coroutine runs only when it is resumed and stops only where it yields. So there are no data races between coroutines, but also no gain in calculation speed.

Question: How do values pass between resume and yield?
Answer: The arguments of the first resume become the arguments of the function. Values given to yield are returned by resume. Arguments of a later resume become the results of the yield that was waiting.

Question: An error in a coroutine is never reported. Why?
Answer: coroutine.resume catches errors and returns false with the message. If the caller does not look at the first result, the error is lost and the coroutine is simply dead. Check the result, and log debug.traceback(co, message).

## Embed Lua in a C program
Lua is a C library. A program of your own can create a Lua world, give it some functions, run a script and read the results. That is what games, editors and routers do. The connection between the two languages is one simple structure: a stack.

### A complete example

```c
#include <stdio.h>
#include <lua.h>
#include <lauxlib.h>
#include <lualib.h>

static int l_clamp(lua_State *L) {
  lua_Number x = luaL_checknumber(L, 1);
  lua_Number low = luaL_checknumber(L, 2);
  lua_Number high = luaL_checknumber(L, 3);
  lua_pushnumber(L, x < low ? low : x > high ? high : x);
  return 1;                       /* number of results */
}

int main(void) {
  const char *script =
      "function damage(level) return clamp(level * 3, 0, 20) end";
  lua_State *L = luaL_newstate();
  luaL_openlibs(L);
  lua_register(L, "clamp", l_clamp);

  int failed = luaL_dostring(L, script);
  if (!failed) {
    lua_getglobal(L, "damage");   /* the function */
    lua_pushinteger(L, 9);        /* its argument */
    failed = lua_pcall(L, 1, 1, 0);
  }
  if (failed) fprintf(stderr, "%s\n", lua_tostring(L, -1));
  else printf("%g\n", lua_tonumber(L, -1));
  lua_close(L);
  return failed;
}
```

On Linux you compile it with `gcc game.c -o game -llua5.4 -lm`, where the name of the library depends on the system. It prints 20, because 9 * 3 is more than the limit.

A `lua_State` is one independent Lua world with its own globals. Two states share nothing. `luaL_openlibs` loads the standard libraries.

### The stack

C and Lua have different ideas about values, so they exchange them through a **stack**. C pushes values, calls something, and reads the results by position.

```text
after getglobal and push      after pcall(L, 1, 1, 0)

  -1  9                         -1  20.0
  -2  function damage
```

Positive positions count from the bottom, and negative ones from the top, so -1 is the last value pushed. `lua_pcall(L, 1, 1, 0)` takes one argument and the function off the stack and leaves one result. After an error it leaves the message instead.

| Function | Does |
|---|---|
| `lua_pushnumber`, `lua_pushstring` | put a value on top |
| `lua_tonumber`, `lua_tostring` | read a value, it stays on the stack |
| `luaL_checknumber`, `luaL_checkstring` | read an argument, or raise a Lua error |
| `lua_getfield(L, i, "x")` | push `t.x` of the table at position i |
| `lua_setfield(L, i, "x")` | store the top value in `t.x` and remove it |
| `lua_newtable`, `lua_rawseti` | create a table, set a list item |
| `lua_pop(L, n)`, `lua_gettop(L)` | remove n values, count the values |

The most frequent bug is an unbalanced stack: a function pushes values and never removes them. In a loop, the stack grows until the program crashes. Check with `lua_gettop` before and after. The normal limit is 20 free places. Call `luaL_checkstack` before you push more.

A text from `lua_tostring` belongs to Lua. The memory may be freed after you pop the value, so copy it if you need it longer.

### Call C from Lua

A C function for Lua has always the same form, `static int name(lua_State *L)`. The arguments are at positions 1, 2, 3. It pushes its results and returns their number. If you return 0 by mistake, Lua gets nothing.

Many functions are registered at once as a library:

```c
static const luaL_Reg game_lib[] = {
  {"clamp", l_clamp},
  {NULL, NULL}
};

int luaopen_game(lua_State *L) {
  luaL_newlib(L, game_lib);
  return 1;
}
```

Compiled as a shared library, Lua can load this with `require("game")`, because `require` looks for a function with the name `luaopen_game`.

### Own objects

To hand a C object to Lua, use **userdata**, a block of memory that Lua manages. A metatable gives it methods, and `luaL_checkudata` checks that a script passed the right kind. A function in the field `__gc` runs when Lua frees the object, so you can release files or memory there.

To keep a Lua function in C for later, for example a callback, do not hold a pointer. Store it in the **registry** with `luaL_ref`, and get it back with `lua_rawgeti`.

### Errors cross the border

`error` in Lua and `luaL_error` in C jump straight to the nearest protected call. The lines after it do not run, so memory from `malloc` that you hold at that moment is lost. Check all arguments first, then allocate. An error with no `pcall` around it ends the whole program. So always enter Lua through `lua_pcall`.

### Exercise

A script defines `config = { width = 80 }`. Write the C lines that read `width` into an `int` and leave the stack as it was.

### Solution

```c
lua_getglobal(L, "config");           /* stack: config        */
lua_getfield(L, -1, "width");         /* stack: config, width */
int width = (int)luaL_optinteger(L, -1, 40);
lua_pop(L, 2);                        /* stack: empty again   */
```

`luaL_optinteger` gives the default 40 if the field is `nil`. If `config` itself is not a table, `lua_getfield` raises an error, so this code should run inside a protected call.

### Key points

- A `lua_State` is an independent world, and all values pass through its stack.
- `lua_pcall` takes the function and its arguments off the stack and leaves results or a message.
- C functions for Lua return the number of results.
- Keep the stack balanced, and copy texts that you need later.
- Never let an error run without a protected call.

### Questions

Question: How do C and Lua exchange values?
Answer: Through a stack that belongs to the Lua state. C pushes arguments and reads results by position, where 1 is the bottom and -1 is the top. C never gets a direct pointer to a Lua table or function.

Question: Your program crashes after a script function was called thousands of times. What do you suspect?
Answer: The stack is not balanced: each call leaves a value behind until the stack overflows. I compare lua_gettop before and after the call and add the missing lua_pop.

Question: Why use lua_pcall and not lua_call?
Answer: lua_call does not catch errors. If a script fails without a protected call around it, Lua calls a panic function and the program ends. lua_pcall returns a status and leaves the message on the stack.

Question: How do you give a C object to a script in a safe way?
Answer: Wrap it in userdata with a metatable. Methods check the type with luaL_checkudata, so a script cannot pass a wrong value. A __gc function releases the object when no script uses it any more.

## Run untrusted scripts safely
Your game lets players write scripts, or your service lets customers write rules. Now somebody else's code runs in your program. Lua is well suited for this, but only if you decide exactly what the script may touch.

### Limit what a script can see

A piece of Lua code can reach only what is in its environment. `load` compiles a text, and its fourth argument is the table that serves as the global variables.

```lua
local function run(code, env)
  local chunk, problem = load(code, "=rule", "t", env)
  if not chunk then
    return false, problem
  end
  return pcall(chunk)
end

print(run("return 2 * price", { price = 4 }))
print(run("return os.time()", {}))
print(run("return 2 *", {}))
```

Output:
```text
true	8
false	rule:1: attempt to index a nil value (global 'os')
false	rule:1: unexpected symbol near <eof>
```

- The second argument is the name for error messages. The `=` says "use it as it is".
- `"t"` accepts only source text. Lua can also load precompiled **bytecode**, and damaged bytecode can crash the process. So always refuse it from outside.
- The environment holds only `price`. The library `os` does not exist for this script.

Start with an empty table and add what is needed. Never start with `_G` and remove things, because you will forget one.

| Give | Keep away |
|---|---|
| `math`, `ipairs`, `pairs`, `type` | `os`, `io` |
| `tostring`, `tonumber`, `select` | `load`, `loadfile`, `dofile`, `require` |
| copies of `string` and `table` functions | `debug`, `package`, `collectgarbage` |
| your own functions | `getmetatable`, `setmetatable`, `rawset` |

Give **copies** of the library tables: if you pass `math` itself, a script can write `math.floor = nil` and break your own code. The text methods are a special case. `("x"):rep(n)` works even in an empty environment, since all texts share a metatable that points at `string`. So a script can always ask for a text of a gigabyte. Only a memory limit protects you against that.

### Stop endless loops

`while true do end` never returns. A **hook** can count the executed instructions and raise an error after a limit.

```lua
local function run_limited(code, limit)
  local chunk = assert(load(code, "=rule", "t", {}))
  local thread = coroutine.create(chunk)
  debug.sethook(thread, function()
    error("too many steps", 0)
  end, "", limit)
  return coroutine.resume(thread)
end

print(run_limited("while true do end", 10000))
print(run_limited("return 1 + 1", 10000))
```

Output:
```text
false	too many steps
true	2
```

The script runs in its own coroutine, so the hook belongs only to it. Two gaps remain. If the script has `pcall`, it can catch the error and go on, so do not offer the plain `pcall`. And the hook counts Lua instructions only. One call of a C function can take very long, for example a pattern search with many `.-` on a large text. LuaJIT also does not call count hooks inside compiled code, unless its compiler is switched off for that script.

### Limit memory

Memory can be limited only from C. When you create the state with `lua_newstate`, you give it a function that provides all memory. It counts, and returns `NULL` when the limit is reached. Lua then raises the error "not enough memory", which `lua_pcall` catches.

```c
typedef struct { size_t used, limit; } Budget;

static void *budget_alloc(void *ud, void *ptr, size_t osize, size_t nsize) {
  Budget *b = ud;
  size_t old = ptr ? osize : 0;
  if (nsize == 0) { b->used -= old; free(ptr); return NULL; }
  if (nsize > old && b->used + (nsize - old) > b->limit) return NULL;
  void *fresh = realloc(ptr, nsize);
  if (fresh) b->used += nsize - old;
  return fresh;
}
```

When `ptr` is `NULL`, `osize` holds a type code and not a size, which is why `old` is set to 0.

### The functions you offer

These limits help little if your own functions are careless, because a script can call each of them with any argument.

- Check type, range and length of every argument.
- Give handles, not paths: `load_image("tree")` looks in one folder. `read_file(path)` opens the whole disk.
- Do not return internal tables that the script could change.
- Count expensive calls, such as messages or network requests, per script.

Use a separate Lua state per customer or per mod, so that they cannot influence each other. If a mistake would be very costly, run the scripts in a separate process with limits set by the operating system. A bug in Lua or in your C functions could let a script get past the limits inside your process, but not past those of the system.

### Exercise

Write `safe_env()` that returns an environment with copies of the tables `math` and `string`, without `string.rep` and `string.dump`, and with the functions `ipairs` and `tostring`. Show that a script cannot change your `math`.

### Solution

```lua
local function copy(source, without)
  local out = {}
  for key, value in pairs(source) do
    if not without[key] then out[key] = value end
  end
  return out
end

local function safe_env()
  return {
    math = copy(math, {}),
    string = copy(string, { rep = true, dump = true }),
    ipairs = ipairs,
    tostring = tostring,
  }
end

local code = "math.floor = nil; return tostring(string.rep)"
print(pcall(load(code, "=mod", "t", safe_env())))
print(math.floor(2.5))
```

Output:
```text
true	nil
2
```

The script removed `floor` only from its own copy. Remember that `("x"):rep(5)` still works, because it takes another way.

### Key points

- Run foreign code with `load(code, name, "t", env)` and an environment that starts empty.
- Refuse bytecode, since it can crash the process.
- Stop endless loops with a count hook, and limit memory with an allocator in C.
- The functions you offer are part of the protection, so check their arguments.

### Questions

Question: Your app runs Lua scripts written by users. What do you limit, and why?
Answer: Expose only safe libraries and functions so scripts cannot reach files or the system, and accept only source text because bad bytecode can crash the process. Also cap memory and instruction count so one script cannot use everything.

Question: Why is it better to build a safe environment from an empty table than to remove dangerous functions from the globals?
Answer: With an empty table, everything is forbidden until you allow it. When removing, one forgotten function, or a new one in a later version, opens a hole. Changing the real globals would also affect your own code.

Question: Why is an instruction limit alone not enough?
Answer: It does not count time spent inside C functions, such as a slow pattern search, and it says nothing about memory. A script could also catch the error if pcall is available. So memory limits, careful functions and, for high risk, a separate process are needed too.

## Memory, garbage collection and speed
Lua is fast for a scripting language, but a game that has 16 milliseconds per frame leaves little time for scripts. Most speed problems come from two sources: too many new objects, and too many lookups. Both are easy to avoid once you see them.

### Garbage collection

You never free memory in Lua. The **garbage collector** finds tables, texts and functions that nothing refers to any more and frees them. It works in small steps between your instructions. If a script creates a lot of short-lived tables, the collector has more to do, and the frame time jumps.

```lua
local cache = setmetatable({}, { __mode = "v" })
local kept = { name = "map" }
cache.map = kept
cache.temp = { name = "old" }
collectgarbage()
print(cache.map == kept)
print(cache.temp)
```

Output:
```text
true
nil
```

`collectgarbage()` runs a full cycle. The table `cache` is **weak**: `__mode = "v"` says that its values do not keep an object alive. `kept` survives because the local variable refers to it. The other table was reachable only through the cache, so it was removed. Weak tables are right for caches and for extra data about objects, with `"k"` for weak keys.

`collectgarbage("count")` returns the memory in use in kilobytes. Print it now and then. If it grows without end, something keeps references: a global list that nobody clears, or event handlers of objects that are gone. That is a **memory leak**, even with a garbage collector.

Version 5.4 has two modes. `collectgarbage("generational")` can help programs with many short-lived objects, and `"incremental"` is the default.

### How tables work inside

A table has two parts. The **array part** holds the values for the keys 1, 2, 3 and so on in a row, which is compact and fast. The **hash part** holds all other keys. When a part is full, it grows to about twice its size, and all its entries are moved. So a list that grows by `t[#t + 1] = x` moves only now and then, while thousands of tiny tables that each grow from zero cost much more. A constructor with all fields, `{ x = 0, y = 0 }`, gets its size at once.

### Rules for hot code

| Slow in a hot loop | Better |
|---|---|
| a global function, `math.floor(x)` | `local floor = math.floor` outside the loop |
| a new table per step, `{ x = 1 }` | reuse one table, or pass x and y separately |
| a new function per step | define it once outside |
| `s = s .. piece` | collect and `table.concat` |
| `table.insert(t, x)` | `t[#t + 1] = x`, or a counter `n` |
| `a.b.c.d` read many times | `local c = a.b.c` before the loop |

"Hot" means code that runs many thousands of times per second. Everywhere else, write the clear version.

An **object pool** avoids garbage in games: finished bullets go into a list, and new ones are taken from there.

```lua
local pool = {}

local function take(x)
  local bullet = table.remove(pool) or {}
  bullet.x = x
  return bullet
end
local function give_back(bullet)
  pool[#pool + 1] = bullet
end

local first = take(1)
give_back(first)
local second = take(8)
print(second == first, second.x, #pool)
```

Output:
```text
true	8	0
```

The danger is old data: reset every field when you take an object from the pool.

### Measure

```lua
local start = os.clock()
for i = 1, 1000000 do work(i) end
print(os.clock() - start)
```

`os.clock` gives the processor time in seconds. Repeat the measurement, since the first run can be different. Many engines have a profiler that shows the time per script. Look there first. Often one function that runs in every frame, for every object, is the whole problem, and calling it ten times per second is enough.

### LuaJIT

**LuaJIT** compiles hot loops to machine code while the program runs. Numeric code can become ten times faster or more. It follows the language of 5.1, so there are no 64-bit integers as in 5.4, no `//` and no `<close>`. Its **FFI** library lets you declare C functions and structures in Lua and use them directly:

```lua
local ffi = require("ffi")
ffi.cdef [[ int abs(int n); ]]
print(ffi.C.abs(-5))   -- 5
```

This is fast and also unsafe: a wrong declaration crashes the program, so never give `ffi` to untrusted scripts. Some platforms, such as game consoles and phones, forbid programs that create machine code. There LuaJIT runs only its interpreter.

If a part is still too slow, move it to C. One call that handles a whole list is better than thousands of small calls, since each crossing of the border costs time.

### Exercise

This function runs in every frame and creates a lot of garbage. Rewrite it so that it creates no table at all.

```lua
local function distance(a, b)
  local d = { x = a.x - b.x, y = a.y - b.y }
  return math.sqrt(d.x * d.x + d.y * d.y)
end
```

### Solution

```lua
local sqrt = math.sqrt
local function distance(a, b)
  local dx, dy = a.x - b.x, a.y - b.y
  return sqrt(dx * dx + dy * dy)
end
print(distance({ x = 0, y = 0 }, { x = 3, y = 4 }))
```

Output:
```text
5.0
```

Two local numbers replace the table. If you only compare distances, leave out the square root and compare the squares.

### Key points

- Garbage in every frame causes jumps in the frame time, so reuse tables in hot code.
- Weak tables hold objects without keeping them alive.
- A growing `collectgarbage("count")` points at references that nobody clears.
- Keep often used functions in locals, but only where it matters.
- LuaJIT is much faster for loops and follows the 5.1 language.

### Questions

Question: How can a program with a garbage collector still have a memory leak?
Answer: The collector frees only objects that nothing refers to. If a global table, a closure or a list of event handlers still holds a reference, the object stays for ever. The cure is to remove the reference or to use a weak table.

Question: What is a weak table, and when do you use it?
Answer: Its keys, its values or both do not count as references for the garbage collector, as set by __mode in the metatable. It is used for caches and for attaching data to objects without extending their life.

Question: A game script causes a short freeze every few seconds. What do you check?
Answer: The freezes may be garbage collection caused by many short-lived tables, texts and closures. I watch the memory counter, find the code that creates objects in every frame, and reuse tables or use a pool. Running small collector steps in each frame also spreads the work.

Question: What are the limits of LuaJIT?
Answer: It implements Lua 5.1 with some later features, so scripts for 5.4 may need changes. Some systems do not allow code generation, and then only the interpreter runs. The FFI is powerful but not safe for untrusted scripts.

## Project: the core of a small game
You will build the logic of a game without graphics: a player runs along a line, collects coins and avoids a trap. The logic is separate from drawing, as in good real games, so you can test it in a terminal. At the end you see how it connects to a game engine.

### The parts

1. **Events**: one part of the game says what happened, and others react.
2. **World**: holds the objects and moves them by the time that has passed.
3. **Loop**: calls the world in fixed steps.

### Events

```lua
local Events = {}
Events.__index = Events

function Events.new()
  return setmetatable({ handlers = {} }, Events)
end
function Events:on(name, handler)
  self.handlers[name] = self.handlers[name] or {}
  table.insert(self.handlers[name], handler)
end
function Events:emit(name, ...)
  for _, handler in ipairs(self.handlers[name] or {}) do
    handler(...)
  end
end

local events = Events.new()
local score = 0
events:on("coin", function(value) score = score + value end)
events:on("coin", function(value) print("picked up " .. value) end)
events:emit("coin", 5)
events:emit("coin", 3)
events:emit("nobody listens")
print(score)
```

Output:
```text
picked up 5
picked up 3
8
```

The world does not know that a score exists. Later you can add a sound to the same event without touching the world. The two handlers are closures, and the first one changes the local `score`.

### The world

```lua
local World = {}
World.__index = World

function World.new(emit)
  return setmetatable({
    emit = emit, player = { x = 0, speed = 4 }, things = {},
  }, World)
end
function World:add(kind, x)
  table.insert(self.things, { kind = kind, x = x })
end
function World:update(dt)
  local player = self.player
  player.x = player.x + player.speed * dt
  for i = #self.things, 1, -1 do
    local thing = self.things[i]
    if math.abs(thing.x - player.x) < 0.5 then
      table.remove(self.things, i)
      self.emit(thing.kind, thing.x)
    end
  end
end

local world = World.new(function(kind, x)
  print(kind .. " at " .. x)
end)
world:add("coin", 2)
world:add("trap", 5)
world:add("coin", 40)
for _ = 1, 8 do
  world:update(0.25)
end
print(world.player.x, #world.things)
```

Output:
```text
coin at 2
trap at 5
8.0	1
```

`dt` is the time since the last update in seconds. The player moves by speed times `dt`, here 4 * 0.25 = 1 per step. Without `dt`, the game would run twice as fast on a computer that draws twice as many frames.

The function to report events is passed in as an argument. In a test you pass a function that writes into a list. In the game you pass one that calls `events:emit`.

### A fixed step

Frames do not have the same length. If one takes a full second, the player would jump 4 units at once and could pass through a coin. So collect the time and update in small equal steps:

```lua
local STEP = 1 / 60
local waiting = 0

local function advance(world, dt)
  waiting = waiting + math.min(dt, 0.25)
  while waiting >= STEP do
    world:update(STEP)
    waiting = waiting - STEP
  end
end
```

`math.min` limits very long pauses, for example after the window was moved. Otherwise the game would try to catch up for seconds. Fixed steps also make the game repeatable: the same inputs give the same result, which helps with tests and replays.

### Connect it to an engine

In the free framework LOVE, a game is a set of functions with fixed names that the engine calls:

```lua
function love.load()
  world = World.new(function(kind, x) events:emit(kind, x) end)
  world:add("coin", 2)
end
function love.update(dt)
  advance(world, dt)
end
function love.draw()
  love.graphics.circle("fill", world.player.x * 40, 300, 10)
end
```

`love.update` gets the time of the last frame, and `love.draw` only draws. It never changes the world. Other engines use other names for the same three moments: start, update, draw.

### Test it

```lua
it("reports a coin once", function()
  local seen = {}
  local w = World.new(function(kind) seen[#seen + 1] = kind end)
  w:add("coin", 1)
  for _ = 1, 4 do w:update(0.25) end
  assert.are.same({ "coin" }, seen)
end)
```

`assert.are.same` compares the contents of two tables. No window is opened and no time is waited for, so hundreds of such tests run in a second.

### Exercise

Add timers: `Timers:after(seconds, action)` stores an action, and `Timers:update(dt)` runs and removes those that are due. Show it with two timers of 0.5 and 1 second and steps of 0.5.

### Solution

```lua
local Timers = {}
Timers.__index = Timers
function Timers.new()
  return setmetatable({ list = {} }, Timers)
end
function Timers:after(seconds, action)
  table.insert(self.list, { left = seconds, action = action })
end
function Timers:update(dt)
  for i = #self.list, 1, -1 do
    local timer = self.list[i]
    timer.left = timer.left - dt
    if timer.left <= 0 then
      table.remove(self.list, i)
      timer.action()
    end
  end
end

local timers = Timers.new()
timers:after(0.5, function() print("door opens") end)
timers:after(1, function() print("guard appears") end)
for step = 1, 3 do
  print("step " .. step)
  timers:update(0.5)
end
```

Output:
```text
step 1
door opens
step 2
guard appears
step 3
```

The timer is removed before its action runs, so an action may safely add a new timer.

### Key points

- Keep game logic apart from drawing, so that it can be tested without a window.
- Multiply every movement by the time that has passed, and update in fixed steps.
- Events connect parts that do not need to know each other.
- Pass functions and data in as arguments, so that tests can replace them.

### Questions

Question: Why do games multiply speed by dt?
Answer: Frames take different times on different computers. Speed times the elapsed time gives the same movement per second everywhere. Without it, the game runs faster on faster machines.

Question: What is the advantage of a fixed time step?
Answer: The simulation takes equal small steps whatever the frame rate is. Fast objects do not jump through others after a long frame, physics stays stable, and the same input always gives the same result. Drawing can still happen at any rate.

Question: What does an event system give you, and what is its cost?
Answer: Parts of the game react to what happened without knowing each other, so new reactions need no change in old code. The cost is that the flow is harder to follow, and handlers of removed objects must be taken off the list, or they leak memory and act on dead objects.
