---
title: The basics
level: basic
---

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

### Key points

- Setting it to nil leaves a gap, and the length operator is not reliable for a list with gaps.

### Questions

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

### Key points

- The variable becomes global, so it stays alive after the function ends and other code can read or overwrite it by accident.

### Questions

Question: What goes wrong when you forget the word local inside a function?
Answer: The variable becomes global, so it stays alive after the function ends and other code can read or overwrite it by accident. Lua gives no error, which makes the bug hard to notice.
