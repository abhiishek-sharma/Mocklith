---
title: In depth
level: advanced
---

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

### Key points

- Coroutines are cooperative and only one runs at a time in a Lua state.

### Questions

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

### Key points

- Expose only safe libraries and functions so scripts cannot reach files or the system, and accept only source text because bad bytecode can crash the process.

### Questions

Question: Your app runs Lua scripts written by users. What do you limit, and why?
Answer: Expose only safe libraries and functions so scripts cannot reach files or the system, and accept only source text because bad bytecode can crash the process. Also cap memory and instruction count so one script cannot use everything.
