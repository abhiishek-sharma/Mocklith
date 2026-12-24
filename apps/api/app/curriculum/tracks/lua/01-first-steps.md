---
title: First steps with Lua
level: basic
---

## Run Lua and write a first script
Lua is a small scripting language that is made to live inside other programs. Games use it for the behavior of characters, editors for their settings, web servers and network tools for custom rules. The whole language fits into a program of a few hundred kilobytes, and you can learn its core in a few days.

### Install and start

Lua comes as a package for every Linux system and for macOS, and there are ready programs for Windows. This course uses version 5.4. Type `lua` in a terminal to open the prompt:

```text
> 2 + 3
5
> name = "Mina"
> name
Mina
```

The prompt runs each line and shows the value. Leave it with `os.exit()`. For real work you write a file with the ending `.lua` and run it with `lua drinks.lua`:

```lua
-- Cost of three drinks
local price = 2.5
local count = 3

print("Items: " .. count)
print("Total:", price * count)
print(string.format("Each costs %.2f", price))
```

Output:
```text
Items: 3
Total:	7.5
Each costs 2.50
```

- `--` starts a comment. A longer one stands between `--[[` and `]]`.
- `local` creates a variable. Write it every time. Why it matters is the subject of a later lesson.
- `..` joins texts. A number is turned into text on the way.
- `print` separates its arguments with a tab and ends the line. To write without a line end, use `io.write`.
- `string.format` builds text from a template: `%s` is text, `%d` a whole number, `%.2f` a number with two decimals.

There are no semicolons at the line ends and no brackets around blocks. A block begins with a word such as `do` or `then` and closes with `end`. Indentation is for people only, and two spaces are common.

### Arguments from the command line

The table `arg` holds the words after the file name. With `lua greet.lua Mina`, the value of `arg[1]` is `"Mina"`.

```lua
local name = arg[1] or "stranger"
print("Hello, " .. name)
```

Output:
```text
Hello, stranger
```

If no word is given, `arg[1]` is `nil`, the value for "nothing", and `or` then takes the right side.

### Read an error message

Errors name the file, the line and the reason:

```text
lua: drinks.lua:4: attempt to perform arithmetic on a nil value (global 'pric')
```

Read it from the right. A **nil value** was used in a calculation, and its name is `pric`, so it is a spelling mistake. The word `global` tells you that Lua found no local variable of that name. This message, in many variations, is the one you will see most.

`luac -p drinks.lua` checks a file for syntax errors without running it.

### The versions

| Version | Where you meet it |
|---|---|
| 5.1 | older games and tools, and the base of LuaJIT |
| LuaJIT | a very fast version with the language of 5.1 and a few later features |
| 5.3 | added whole numbers and bit operators |
| 5.4 | current for new projects |
| Luau | a relative with types, used on a large game platform |

The core is the same in all. The differences concern whole numbers, a few library functions and how environments work. Before you write code for a program, find out which version it contains. `print(_VERSION)` shows it.

### What Lua is good for

Lua gives you few features on purpose. There is one data structure, no built-in classes, and a tiny standard library. In return it starts at once, needs little memory, and is easy to connect with C. If you want to write a complete web application or a data analysis, Python or JavaScript bring more ready parts. If you want people to extend your game, device or server with scripts, Lua is a natural choice.

### Exercise

Write a script with the variables `width = 4` and `height = 2.5`. Print `Area: 10.0` by joining texts, and then the area with two decimals.

### Solution

```lua
local width = 4
local height = 2.5
print("Area: " .. width * height)
print(string.format("%.2f", width * height))
```

Output:
```text
Area: 10.0
10.00
```

The product has a fraction part in its type, because one side is a decimal number, so Lua shows `10.0`. The next lesson explains this.

### Key points

- Run a file with `lua name.lua`, and use `print` and `string.format` for output.
- Write `local` for every variable.
- `..` joins texts and turns numbers into text.
- An error message names the file, the line and the variable.
- Check which Lua version the host program contains.

### Questions

Question: What is Lua typically used for, and why?
Answer: For scripting inside a larger program, such as a game, an editor or a server. It is small, starts fast, uses little memory and has a simple C interface, so developers can let users change behavior without compiling the program again.

Question: What does the error "attempt to index a nil value (local 'user')" mean?
Answer: The code used user.something or user[...] while user was nil. The variable was never set, or a function returned nothing. I look at the line in the message and follow where user should have got its value.

Question: Why must you know the Lua version of the host program?
Answer: Versions differ in details, such as whole numbers, bit operators, and library functions like unpack. LuaJIT, for example, follows 5.1. A script written for 5.4 can fail there with a syntax error or behave differently.

## Values, numbers and text
Lua has only eight types, and a variable can hold any of them. You do not declare a type. The value itself knows what it is, and `type(x)` tells you.

| Type | Example | Note |
|---|---|---|
| `nil` | `nil` | nothing, also the value of an unknown variable |
| `boolean` | `true`, `false` | results of tests |
| `number` | `5`, `2.5` | whole or decimal |
| `string` | `"tea"` | text, cannot be changed in place |
| `table` | `{}` | lists, maps, objects |
| `function` | `print` | functions are values too |
| `thread` | made by `coroutine.create` | a function that can pause |
| `userdata` | an open file | an object from the host program |

### Numbers

Since version 5.3, a number is either an **integer** with 64 bits or a **float**, a decimal number with about 16 digits.

```lua
print(7 / 2)
print(10 / 2)
print(7 // 2)
print(-7 // 2)
print(-7 % 3)
print(2 ^ 10)
print(10 == 10.0)
print(math.type(10), math.type(10.0))
```

Output:
```text
3.5
5.0
3
-4
2
1024.0
true
integer	float
```

`/` and `^` always give a float, so `10 / 2` prints `5.0`. `//` divides and rounds down, and it keeps integers as integers. `%` gives the remainder with the sign of the right side, which is what you need for things that go around in a circle.

This shows up in surprising places. An index or a file name made from a division may read `5.0`. Convert with `math.floor(x)`, or with `math.tointeger(x)`, which gives `nil` if there is a fraction.

Integers wrap around when they become too large: `math.maxinteger + 1 == math.mininteger` is true. Floats are stored in binary, so `0.1 + 0.2 == 0.3` is false. Compare with `math.abs(a - b) < 1e-9`.

| Function | Result |
|---|---|
| `math.floor(3.7)`, `math.ceil(3.2)` | 3, 4 |
| `math.max(4, 9, 2)`, `math.min(4, 9, 2)` | 9, 2 |
| `math.abs(-5)`, `math.sqrt(16)` | 5, 4.0 |
| `math.random(6)` | a whole number from 1 to 6 |
| `math.pi`, `math.huge` | 3.1415926535898, infinity |

There is no function to round. Write `math.floor(x + 0.5)`.

### Text

Use double or single quotes. Long text over several lines stands between `[[` and `]]`. `\n` is a new line and `\t` a tab. `#` gives the length in bytes.

```lua
local drink = "Green tea"
print(#drink)
print(drink:upper())
print(drink:sub(1, 5))
print(drink:sub(-3))
print("10" + 5)
print("10" .. 5)
```

Output:
```text
9
GREEN TEA
Green
tea
15
105
```

Positions start at 1, and negative ones count from the end. `drink:upper()` is a short form of `string.upper(drink)`. Text never changes. Each function returns a new text.

`+` always calculates, and `..` always joins. So `"10" + 5` turns the text into a number. Do not rely on it. Convert on purpose, because then you can handle bad input:

```lua
print(tonumber("12.5"))
print(tonumber("12 cups"))
print(tonumber("ff", 16))
print(tostring(nil) .. "!")
```

Output:
```text
12.5
nil
255
nil!
```

Joining with `nil` is an error, so wrap a doubtful value in `tostring`. A number and a text are never equal: `10 == "10"` is false. Comparing them with `<` is an error.

### What counts as true

Only `nil` and `false` count as false. Everything else counts as true, **also 0 and the empty text**. This differs from C, Python and JavaScript.

`and` and `or` return one of their values, not just true or false. `a or b` gives a if it counts as true, and otherwise b. `a and b` gives a if it counts as false, and otherwise b. That makes two useful patterns:

```lua
local function greet(name)
  name = name or "guest"
  return "Hello, " .. name
end
print(greet())

local age = 15
print(age >= 18 and "adult" or "child")
```

Output:
```text
Hello, guest
child
```

The first sets a default, and the second chooses between two values. Both have a gap. `value or true` can never give `false`, and `test and x or y` gives y when x is `false` or `nil`. Use a plain `if` in such cases. "Not equal" is written `~=`.

### Exercise

`"3:45"` is a time in minutes and seconds. Take the parts with `sub`, and print the number of seconds.

### Solution

```lua
local time = "3:45"
local minutes = tonumber(time:sub(1, 1))
local seconds = tonumber(time:sub(3, 4))
print(minutes * 60 + seconds)
```

Output:
```text
225
```

This works only if the minutes have one digit. The lesson on patterns shows a better way.

### Key points

- `/` and `^` give floats, `//` keeps integers and rounds down.
- Only `nil` and `false` count as false, so 0 and `""` count as true.
- `x or default` sets a default, but fails when `false` is a valid value.
- `tonumber` returns `nil` for text that is not a number.
- Text cannot be changed, and `#` counts bytes.

### Questions

Question: Which values count as false in Lua?
Answer: Only nil and false. The number 0, the empty string and an empty table all count as true. People who come from other languages often write a wrong check for zero or empty text.

Question: What does 10 / 2 print in Lua 5.4, and why?
Answer: It prints 5.0, because the slash always gives a float. Floor division with two slashes gives the integer 5. In Lua 5.1 and LuaJIT all numbers are floats and the result prints as 5.

Question: What is wrong with x = settings.sound or true?
Answer: If settings.sound is false, the or takes the right side and the result is true, so sound can never be switched off. Test for nil: if settings.sound == nil then x = true else x = settings.sound end.

Question: What happens when you compare "10" == 10?
Answer: The result is false, because values of different types are never equal. Lua converts text only in arithmetic and numbers only when joining. Use tonumber before the comparison.

## Conditions, loops and functions
Lua keeps the usual tools for control flow small: one `if`, three loops, and functions. The interesting part is the functions. They can return several values, take any number of arguments, and be stored like any other value.

### Conditions

```lua
local function size_of(weight)
  if weight < 1 then
    return "small"
  elseif weight < 5 then
    return "medium"
  else
    return "large"
  end
end
print(size_of(0.5), size_of(3), size_of(9))
```

Output:
```text
small	medium	large
```

There is no `switch`. For many cases, a table is shorter and faster than a long chain: `local price = prices[item]`.

### Loops

```lua
for i = 10, 1, -4 do
  print(i)
end

local n, steps = 6, 0
repeat
  if n % 2 == 0 then
    n = n // 2
  else
    n = 3 * n + 1
  end
  steps = steps + 1
until n == 1
print("steps " .. steps)

for i = 1, 5 do
  if i % 2 == 0 then goto continue end
  io.write(i, " ")
  ::continue::
end
print()
```

Output:
```text
10
6
2
steps 8
1 3 5
```

`for i = from, to, step` includes both ends, and the step is 1 if you leave it out. The number of rounds is fixed at the start, and `i` exists only inside the loop. `while test do ... end` checks before each round, and `repeat ... until test` after it, so its body runs at least once. The condition after `until` may use local variables of the body.

`break` leaves a loop. Lua has no `continue`. Since 5.2 you can jump to a label at the end of the body with `goto`, as above. Often an `if` around the body is clearer.

### Functions with several results

```lua
local function min_max(list)
  local low, high = list[1], list[1]
  for _, value in ipairs(list) do
    if value < low then low = value end
    if value > high then high = value end
  end
  return low, high
end

local low, high = min_max({ 4, 9, 2 })
print(low .. " to " .. high)
print((min_max({ 4, 9, 2 })))
local both = { min_max({ 4, 9, 2 }) }
print(#both)
```

Output:
```text
2 to 9
2
2
```

The rules for several results are short.

1. If the call is the last item in a list of values, all results are used.
2. Anywhere else, only the first one is used.
3. Extra round brackets around the call cut it to one result.
4. Missing results become `nil`, and extra ones are dropped.

So `{ f(), 10 }` has two elements, even if `f` returns three values. `local a, b = 1` sets b to nil.

A call with too few arguments is no error either. The missing ones are `nil`. That makes optional arguments easy and spelling mistakes quiet.

### Any number of arguments

```lua
local function sum(...)
  local total = 0
  for _, value in ipairs({ ... }) do
    total = total + value
  end
  return total, select("#", ...)
end
print(sum(4, 5, 6))
```

Output:
```text
15	3
```

`...` stands for all extra arguments, and `{ ... }` collects them in a table. `select("#", ...)` gives their number, including any `nil`. `table.unpack(list)` does the opposite and spreads a list into separate values.

For many options, pass one table with names. If the only argument is a table or a text, the round brackets can be left out: `window { width = 300, title = "Map" }`.

### Functions are values

`local function f() end` is almost the same as `local f = function() end`. The first form lets the function call itself by name, which the second does not. You can pass functions to others:

```lua
local function apply(list, change)
  local result = {}
  for i, value in ipairs(list) do
    result[i] = change(value)
  end
  return result
end
local doubled = apply({ 1, 2, 3 }, function(x) return x * 2 end)
print(table.concat(doubled, ", "))
```

Output:
```text
2, 4, 6
```

`table.concat` joins the elements of a list. When a function ends with `return other(...)`, Lua reuses its place in memory. This is a **tail call**, and it can repeat without end and without filling the stack.

### Exercise

Write `average(...)` that returns the mean of its arguments, or `nil` and the text `"no values"` if there are none.

### Solution

```lua
local function average(...)
  local count = select("#", ...)
  if count == 0 then
    return nil, "no values"
  end
  local total = 0
  for _, value in ipairs({ ... }) do
    total = total + value
  end
  return total / count
end
print(average(2, 4, 9))
print(average())
```

Output:
```text
5.0
nil	no values
```

Returning `nil` and a reason is the usual Lua way to report an expected failure.

### Key points

- `for` includes both ends, and `repeat` runs at least once.
- There is no `continue` and no `switch`. Use `goto`, an `if`, or a table of values.
- A call gives all its results only at the end of a list, and otherwise just the first.
- Missing arguments are `nil`, without an error.

### Questions

Question: How do you return several values from a Lua function, and what happens if the caller takes only one?
Answer: You list them after return, separated by commas. The caller gets as many as it has variables for. The others are dropped, and missing ones are nil. No table is created for this.

Question: Why does print((f())) differ from print(f())?
Answer: Without the extra brackets, all results of f are passed to print. The brackets turn the call into a single value, so only the first result is printed.

Question: How do you write a continue in Lua?
Answer: Lua has no such keyword. Since version 5.2 you can put a label at the end of the loop body and jump to it with goto. In 5.1, wrap the rest of the body in an if, or put the body in a function and return early.

## Tables as lists and maps
Lua has one built-in data structure: the **table**. Lists, dictionaries, records, objects, modules and even the global variables are tables. So it pays to know exactly how they behave.

### One type for lists and maps

A table connects keys with values. It works as a list when the keys are the numbers 1, 2, 3 and so on, and as a map when the keys are strings or other values.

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

The values without a name get the keys 1 and 2. Lists start at 1, not 0. Reading a key that does not exist gives `nil`, and setting a key to `nil` removes it.

`user.name` is short for `user["name"]`. The dot takes the word itself. If the key is in a variable, you need square brackets: `user[field]`. `user.field` would look for a key called "field". In a constructor, brackets allow any key: `{ ["first name"] = "Asha", [10] = "ten" }`.

Any value except `nil` can be a key, also tables and functions. The number 1 and the text "1" are different keys.

### Work with lists

```lua
local queue = { "Mina", "Omar" }
table.insert(queue, "Lena")
queue[#queue + 1] = "Ravi"
table.insert(queue, 1, "Asha")
print(table.concat(queue, " "))

local first = table.remove(queue, 1)
local last = table.remove(queue)
print(first, last, #queue)

for i, name in ipairs(queue) do
  print(i .. ": " .. name)
end
```

Output:
```text
Asha Mina Omar Lena Ravi
Asha	Ravi	3
1: Mina
2: Omar
3: Lena
```

`table.insert(list, value)` adds at the end, and with a position in between it moves the others up. `table.remove(list)` takes the last item, and with a position it closes the gap. Work at the front of a long list is slow, because every item moves.

### Walk through a table

| Loop | Visits | Order |
|---|---|---|
| `ipairs(t)` | 1, 2, 3 ... up to the first `nil` | fixed |
| `pairs(t)` | every key | not defined |
| `for i = 1, #t` | positions 1 to the length | fixed |

`pairs` can give the keys in another order on each run. If the order matters, collect the keys and sort them:

```lua
local stock = { tea = 4, rice = 10, salt = 2 }
local names = {}
for name in pairs(stock) do
  names[#names + 1] = name
end
table.sort(names)
for _, name in ipairs(names) do
  print(name .. " " .. stock[name])
end
```

Output:
```text
rice 10
salt 2
tea 4
```

While you walk with `pairs`, you may change or remove existing keys. You must not add new ones, since the walk can then skip keys or fail.

### The length and its gaps

The `#` operator gives the length of a list, but it is only reliable when there are no gaps. If you set an item in the middle to `nil`, `#` may stop before the gap or count past it. Both answers are allowed. So remove with `table.remove`, and never store `nil` as a list item. For a map, `#` does not count the keys. There is no function for that, so count in a loop. To test whether a table is empty, use `next(t) == nil`.

### Tables are shared

Assigning a table does not copy it. Both names mean the same table.

```lua
local a = { 1, 2 }
local b = a
b[1] = 99
print(a[1])

local copy = table.move(a, 1, #a, 1, {})
copy[1] = 5
print(a[1])
print(a == b, a == copy)
print({} == {})
```

Output:
```text
99
99
true	false
false
```

A function that changes a table argument changes the caller's table. `==` asks whether two tables are the same object, not whether their contents are equal. `table.move` copies a list. For a map, copy the pairs in a loop. Tables inside are still shared in both cases.

### Tables in tables

A grid or a tree is a table of tables. Create the inner one before you use it, or you will index a nil value:

```lua
local grid = {}
for row = 1, 2 do
  grid[row] = {}
  for column = 1, 3 do
    grid[row][column] = row * column
  end
end
print(grid[2][3])
```

Output:
```text
6
```

### Exercise

Count how often each word appears in `{ "tea", "milk", "tea" }`, and print the words in alphabetical order with their counts.

### Solution

```lua
local counts = {}
for _, word in ipairs({ "tea", "milk", "tea" }) do
  counts[word] = (counts[word] or 0) + 1
end
local words = {}
for word in pairs(counts) do words[#words + 1] = word end
table.sort(words)
for _, word in ipairs(words) do
  print(word, counts[word])
end
```

Output:
```text
milk	1
tea	2
```

`(counts[word] or 0)` treats a missing count as zero. This is one of the most used patterns in Lua.

### Key points

- A table is a list, a map, or both. Lists start at 1.
- `t.name` means the key "name", `t[name]` uses the value of the variable.
- `ipairs` has a fixed order and stops at the first gap, `pairs` has no defined order.
- `#` is reliable only for lists without gaps.
- Assigning a table shares it, and `==` compares identity.

### Questions

Question: Why should you use table.remove instead of setting a middle list item to nil?
Answer: Setting it to nil leaves a gap, and the length operator is not reliable for a list with gaps. table.remove shifts the later items down, so the list stays continuous.

Question: What is the difference between pairs and ipairs?
Answer: ipairs visits the positions 1, 2, 3 in order and stops at the first nil. pairs visits every key of any type, and its order is not defined. Use ipairs for lists and pairs for maps.

Question: How do you check whether two tables have the same content?
Answer: == only tells whether they are the same table. You need a function that walks through both, compares each key, and calls itself for inner tables. It must also check that the second table has no extra keys.

Question: What is the difference between t.key and t[key]?
Answer: t.key looks up the text "key". t[key] looks up the value that the variable key holds. If key is nil, reading gives nil, and assigning gives an error.
