---
title: Everyday Lua
level: intermediate
---

## Local variables and closures
One missing word causes more trouble in Lua than anything else: `local`. This lesson shows what happens without it. Then it turns to something pleasant that the same rules make possible, functions that remember values.

### Variables are global unless you write local

A variable that you assign without `local` is global. Every other part of the program can read it and overwrite it. So a forgotten `local` or a spelling mistake does not fail. It silently creates a new global.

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

`result` leaked out of `double`. In a game with a hundred scripts, two of them will one day use the same name, and one destroys the value of the other.

A local variable is visible from the next statement to the end of its **block**: a function, a loop body, an `if` branch, or a plain `do ... end`. An inner `local x` hides an outer `x`. Locals are also faster, because Lua keeps them in a register and does not look them up by name in a table.

Globals really are entries of a table, which has the name `_G`. You can use that to catch mistakes. This guard stops at the first unknown global:

```lua
setmetatable(_G, {
  __newindex = function(_, name)
    error("new global: " .. name, 2)
  end,
  __index = function(_, name)
    error("unknown global: " .. name, 2)
  end,
})
local ok = pcall(function() totl = 5 end)
print(ok)
```

Output:
```text
false
```

A later lesson explains the two functions inside. For daily work, use the checker `luacheck`. It lists every accidental global and unused variable before the program runs.

### Constants and automatic closing

Version 5.4 has two marks for local variables. `local limit <const> = 10` cannot be assigned again, and the compiler reports an attempt. A variable marked `<close>` calls a cleanup function when its block ends. You will see it in the lesson on errors.

### Closures

A function can use the local variables of the function around it, even after that function has ended. The function together with these variables is a **closure**.

```lua
local function new_counter(start)
  local count = start or 0
  return function(step)
    count = count + (step or 1)
    return count
  end
end

local tickets = new_counter(100)
local visitors = new_counter()
print(tickets(), tickets(), visitors())
print(visitors(5))
```

Output:
```text
101	102	1
6
```

Each call of `new_counter` creates a new variable `count`. The two counters do not affect each other, and nobody outside can read or change `count`. A variable that a function uses from outside is called an **upvalue**.

Two closures that are created together share the same variable:

```lua
local function new_account(balance)
  local function deposit(amount)
    balance = balance + amount
  end
  local function show()
    return balance
  end
  return { deposit = deposit, show = show }
end

local account = new_account(10)
account.deposit(5)
print(account.show())
print(account.balance)
```

Output:
```text
15
nil
```

This is a simple way to make objects with private data. The table has only the functions, and the balance is hidden inside them.

### Closures in loops

Each round of a `for` loop has its own loop variable, so closures made there remember different values:

```lua
local buttons = {}
for i = 1, 3 do
  buttons[i] = function() return "button " .. i end
end
print(buttons[1]())
print(buttons[3]())
```

Output:
```text
button 1
button 3
```

With a `while` loop and a counter declared outside, all functions would share one variable and all would see its last value.

### Where closures are used

- **Callbacks**: a game engine calls your function when a key is pressed, and the function knows which player it belongs to.
- **Private data**, as with the account.
- **Iterators**, which are shown in the lesson on lists.
- **Caches**: a function that keeps results it has already calculated.

Each closure takes some memory. Creating thousands of them in every frame of a game gives the garbage collector work, so create them once and keep them.

### Exercise

Write `once(f)`. It returns a function that calls `f` on its first call and gives back the same result on every later call, without calling `f` again.

### Solution

```lua
local function once(f)
  local done, result = false, nil
  return function(...)
    if not done then
      result = f(...)
      done = true
    end
    return result
  end
end

local load_settings = once(function()
  print("loading")
  return { volume = 7 }
end)
print(load_settings().volume)
print(load_settings().volume)
```

Output:
```text
loading
7
7
```

The variable `done` is needed because `f` may return `nil` or `false`. Testing `result` alone would call `f` again in that case.

### Key points

- A name without `local` is global, and a spelling mistake creates a new global without an error.
- A local variable lives to the end of its block and is faster.
- A closure keeps the outer local variables it uses, and each call of the outer function makes new ones.
- `luacheck` finds accidental globals before the program runs.

### Questions

Question: What goes wrong when you forget the word local inside a function?
Answer: The variable becomes global, so it stays alive after the function ends and other code can read or overwrite it by accident. Lua gives no error, which makes the bug hard to notice.

Question: What is a closure?
Answer: It is a function together with the outer local variables that it uses. These variables stay alive as long as the function does. Closures are used for counters, private data, callbacks and iterators.

Question: How can you get private data in Lua, which has no private keyword?
Answer: Keep it in a local variable of a function and return functions that use it. Only those functions can reach the data. The other common way is a naming habit, such as a leading underscore, which protects nothing but informs readers.

Question: Why are local variables faster than global ones?
Answer: A local is stored in a register of the virtual machine and is reached directly. A global needs a lookup by name in a table each time. In hot loops, people store functions such as math.floor in a local first.

## Strings and patterns
Scripts read settings, parse messages and build text for people. Lua has a small set of string functions, and a pattern language that is simpler than regular expressions and covers most needs.

### Everyday functions

| Call | Result |
|---|---|
| `("tea"):rep(3, "-")` | `tea-tea-tea` |
| `("tea"):reverse()` | `aet` |
| `("Tea"):lower()` | `tea` |
| `("tea"):byte(1)` | 116, the code of `t` |
| `string.char(116, 101)` | `te` |
| `("%05.1f"):format(3.14159)` | `003.1` |
| `("%q"):format(s)` | s as a quoted Lua text |

Calling a method directly on a text needs round brackets around it. For a variable, `name:lower()` is enough.

### Find and match

`find` returns the start and end position of the first match, or `nil`. `match` returns the matched text. A **capture** in round brackets returns only that part.

```lua
local line = "Order 15 of 230"
print(line:find("of"))
print(line:match("%d+"))
print(line:match("(%d+) of (%d+)"))

local day = "2026-03-15"
local y, m, d = day:match("^(%d+)-(%d+)-(%d+)$")
print(tonumber(d) .. "." .. tonumber(m) .. "." .. y)

for number in line:gmatch("%d+") do
  io.write("[", number, "]")
end
print()
```

Output:
```text
10	11
15
15	230
15.3.2026
[15][230]
```

`gmatch` gives all matches, one per round of the loop.

### The pattern language

| Piece | Matches |
|---|---|
| `.` | any character |
| `%d %a %w %s %p` | digit, letter, letter or digit, space, punctuation |
| `%D %A` ... | the opposite of the small letter |
| `[abc]`, `[a-f]`, `[^,]` | one of the set, a range, anything but a comma |
| `+` | one or more, as many as possible |
| `*` | zero or more, as many as possible |
| `-` | zero or more, as few as possible |
| `?` | zero or one |
| `^`, `$` | start and end of the text |
| `%b()` | a balanced pair of brackets with its content |

The escape character is `%`, not the backslash. The characters `^$()%.[]*+-?` are special, so a real dot is `%.`. The dash is easy to forget: a search for `"tea-pot"` does not find "tea-pot", because `-` means "as few as possible". To search for plain text, use `line:find("tea-pot", 1, true)`.

Patterns are not regular expressions. There is no `|` for alternatives and no `{3}` for counts, and `+` works on a single character or set, not on a group. When you need more, use a library such as LPeg.

### Replace

`gsub` replaces all matches and returns two values: the new text and the number of replacements.

```lua
print(("a.b.c"):gsub("%.", "-"))

local values = { name = "Mina", city = "Pune" }
local text = ("Hello $name from $city"):gsub("%$(%w+)", values)
print(text)

local raised = ("tea 4, rice 10"):gsub("%d+", function(n)
  return tostring(n * 2)
end)
print(raised)
print((("  tea  "):gsub("^%s+", ""):gsub("%s+$", "")) .. "|")
```

Output:
```text
a-b-c	2
Hello Mina from Pune
tea 8, rice 20
tea|
```

The replacement can be a text, a table or a function. With a table, the capture is the key. If the result is `nil`, the original text stays. The second value of `gsub` is a common trap: `table.insert(list, s:gsub("a", "b"))` passes three arguments and fails. Put brackets around the call to keep only the text, as in the last line.

In a replacement text, `%1` stands for the first capture, and a real percent sign is `%%`.

### Split a text

Lua has no split function. This one keeps empty fields:

```lua
local function split(text, separator)
  local parts = {}
  local start = 1
  while true do
    local from, to = text:find(separator, start, true)
    if not from then break end
    parts[#parts + 1] = text:sub(start, from - 1)
    start = to + 1
  end
  parts[#parts + 1] = text:sub(start)
  return parts
end

local fields = split("tea,,4", ",")
print(#fields, fields[1], fields[3])
```

Output:
```text
3	tea	4
```

If empty fields do not matter, `text:gmatch("[^,]+")` is shorter.

### Long texts and letters beyond English

Each `..` creates a new text. Building a long one in a loop copies it again and again. Collect the pieces in a table and join them once with `table.concat(parts)`.

`#` and `sub` count bytes. A letter such as é takes two bytes in UTF-8, so `#` is too large and `sub` can cut a letter in half. The library `utf8` helps: `utf8.len(s)` counts characters, and `for _, code in utf8.codes(s)` walks through them. `upper` and `lower` change only English letters in the usual setup.

### Exercise

Write `parse_setting(line)` for lines such as `"volume = 7"`. It returns the name and the value without spaces at the ends, or `nil` if the line has another form.

### Solution

```lua
local function parse_setting(line)
  return line:match("^%s*([%w_]+)%s*=%s*(.-)%s*$")
end
print(parse_setting("  volume = 7 "))
print(parse_setting("title = My game"))
print(parse_setting("nonsense"))
```

Output:
```text
volume	7
title	My game
nil
```

`(.-)` takes as little as possible, so the spaces at the end are left for `%s*`. With `(.*)` they would become part of the value.

### Key points

- `match` returns text or captures, `find` returns positions, `gmatch` walks over all matches.
- The escape character is `%`, and `-` is special.
- `gsub` returns two values, so use extra brackets when you want only the text.
- Build long texts with `table.concat`.
- `#` counts bytes. Use `utf8.len` for characters.

### Questions

Question: How do Lua patterns differ from regular expressions?
Answer: They are smaller. They use % as the escape character and have no alternatives and no counts such as {3}, and repetition applies only to single characters or sets. In return the code is tiny. For complex grammars there is LPeg.

Question: Why does ("3-4"):find("3-4") not find the text at position 1 as expected?
Answer: The dash means zero or more of the character before it, as few as possible. The pattern asks for some 3s followed by a 4, so it matches only the 4. Escape the dash with a percent sign, or pass true as the fourth argument for a plain search.

Question: Why is building a large text with .. in a loop slow?
Answer: Strings cannot change, so every step makes a new string and copies all earlier text. The work grows with the square of the length. Put the pieces in a table and call table.concat once.

Question: A call such as table.insert(list, s:gsub("a", "b")) fails. Why?
Answer: gsub returns the new text and the number of replacements, and as the last argument it passes both. table.insert then gets three arguments and takes the text for a position. Extra brackets around the call keep only the first value.

## Metatables and simple classes
Lua has no classes. It has something smaller: a way to say what should happen when a table is used in a manner that it does not support by itself. With this one tool you can build classes, inheritance, default values and your own operators.

### What a metatable does

A **metatable** is a table that tells Lua what to do when a normal table cannot handle an operation. The most used field is `__index`: when a key is missing, Lua looks for it there. This is how people build classes. The object holds its own data, and `__index` points at a table with the shared methods.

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

Follow the call `a:deposit(5)`. The table `a` has no key `deposit`. Its metatable is `Account`, and `Account.__index` is `Account` itself, so Lua finds the function there. `rawget` looks into the table without the metatable and shows that the object does not hold the method.

The colon passes the object itself as a hidden first argument called `self`. So `a:deposit(5)` equals `a.deposit(a, 5)`, and `function Account:deposit(amount)` equals `function Account.deposit(self, amount)`. A common bug is calling a method with a dot, `a.deposit(5)`. Then `self` is 5, and the error says "attempt to index a number value".

### Operators and printing

Other fields of the metatable define operators.

```lua
local Vec = {}
Vec.__index = Vec

local function vec(x, y)
  return setmetatable({ x = x, y = y }, Vec)
end

Vec.__add = function(a, b) return vec(a.x + b.x, a.y + b.y) end
Vec.__eq = function(a, b) return a.x == b.x and a.y == b.y end
Vec.__tostring = function(v) return "(" .. v.x .. ", " .. v.y .. ")" end
Vec.__len = function() return 2 end

local p = vec(1, 2) + vec(3, 4)
print(p)
print(p == vec(4, 6))
print(#p)
```

Output:
```text
(4, 6)
true
2
```

| Field | Used for |
|---|---|
| `__add`, `__sub`, `__mul`, `__div`, `__unm` | `+ - * /` and the minus sign |
| `__eq`, `__lt`, `__le` | `==`, `<`, `<=` |
| `__concat`, `__len` | `..`, `#` |
| `__tostring` | `print` and `tostring` |
| `__call` | using the table like a function |
| `__index`, `__newindex` | reading and writing a missing key |
| `__close`, `__gc` | cleanup |

`__eq` is asked only when both sides are tables and not the same table.

### Inheritance

A class can look for missing methods in another class, because classes are tables too.

```lua
local Animal = {}
Animal.__index = Animal
function Animal.new(name)
  return setmetatable({ name = name }, Animal)
end
function Animal:sound() return "..." end
function Animal:speak() return self.name .. " says " .. self:sound() end

local Dog = setmetatable({}, { __index = Animal })
Dog.__index = Dog
function Dog.new(name)
  return setmetatable(Animal.new(name), Dog)
end
function Dog:sound() return "woof" end

print(Animal.new("Fish"):speak())
print(Dog.new("Rex"):speak())
```

Output:
```text
Fish says ...
Rex says woof
```

For the dog, Lua looks for `speak` in the object, then in `Dog`, then in `Animal`. Inside `speak`, `self` is still the dog, so `self:sound()` finds the version of `Dog`. To call the version of the parent, write `Animal.sound(self)`.

Keep such chains short. Often it is better to give an object another one as a field and pass the work on. Many programs use a small class library that does these steps for you.

### Functions for index and newindex

`__index` can also be a function that gets the table and the key. `__newindex` is called when a key that does not exist is assigned. Together they make a table that cannot be changed:

```lua
local function read_only(data)
  return setmetatable({}, {
    __index = data,
    __newindex = function(_, key)
      error("cannot change " .. tostring(key), 0)
    end,
  })
end
local config = read_only({ width = 80 })
print(config.width)
print(pcall(function() config.width = 100 end))
```

Output:
```text
80
false	cannot change width
```

The outer table stays empty, so every write reaches `__newindex`. That is why this works for existing keys too. `rawset(t, key, value)` writes without asking the metatable.

### The shared table trap

A table in the class is shared by all objects. If you write `Account.history = {}` and a method does `table.insert(self.history, x)`, all accounts write into one list. Create such tables in the constructor. Plain values are safe as defaults, because an assignment such as `self.limit = 5` creates a key in the object itself.

### Exercise

Make a class `Stack` with the methods `push`, `pop` and `size`. `pop` on an empty stack returns `nil`.

### Solution

```lua
local Stack = {}
Stack.__index = Stack

function Stack.new()
  return setmetatable({ items = {} }, Stack)
end
function Stack:push(value)
  self.items[#self.items + 1] = value
end
function Stack:pop()
  return table.remove(self.items)
end
function Stack:size()
  return #self.items
end

local s = Stack.new()
s:push("a")
s:push("b")
print(s:pop(), s:size())
print(s:pop(), s:pop())
```

Output:
```text
b	1
a	nil
```

`table.remove` on an empty list returns `nil`, so no test is needed. `items` is created in `new`, so each stack has its own.

### Key points

- `__index` tells Lua where to look when a key is missing.
- A class is a table with methods that is also the metatable of its objects.
- `a:f(x)` means `a.f(a, x)`.
- Create tables in the constructor, not in the class, or all objects share them.
- `rawget` and `rawset` go around the metatable.

### Questions

Question: The object has no deposit field of its own. How does a:deposit(5) still work?
Answer: The key is missing in the object, so Lua follows the __index field of its metatable and finds deposit in the Account table. The colon then passes the object as self.

Question: What is the difference between a:f(1) and a.f(1)?
Answer: a:f(1) passes a as a hidden first argument, so inside the method self is a. a.f(1) passes only 1, and self becomes 1 if the function was defined with a colon. This is a very common cause of "attempt to index a number value".

Question: How do you implement inheritance in Lua?
Answer: Give the child class a metatable whose __index is the parent class, and give the objects the child as their metatable. Missing methods are searched in the child first and then in the parent. The child's constructor usually calls the parent's.

Question: All objects of a class seem to share one list. What is wrong?
Answer: The list was created once in the class table. Reading self.list finds it there through __index, and inserting changes the shared table. Create the list in the constructor, so that each object has its own.

## Sort lists and write iterators
Most scripts take a list, choose some items, put them in order and print them. Lua gives you `table.sort` and a loop that you can extend with your own iterators. The rest you write in a few lines.

### Sort with your own order

`table.sort` changes the list itself. The second argument is a function that answers "must a come before b?".

```lua
local players = {
  { name = "Mina", score = 40 },
  { name = "Omar", score = 55 },
  { name = "Lena", score = 40 },
}
table.sort(players, function(a, b)
  if a.score ~= b.score then
    return a.score > b.score
  end
  return a.name < b.name
end)
for i, p in ipairs(players) do
  print(i, p.name, p.score)
end
```

Output:
```text
1	Omar	55
2	Lena	40
3	Mina	40
```

Two rules prevent trouble. The function must return `false` for equal items. With `>=` in place of `>`, the sort can fail with "invalid order function for sorting" or run past the list. And the sort is not **stable**: items that count as equal may change their order. If their order matters, compare a second field, as here.

A list with mixed numbers and texts cannot be sorted without a function, because `<` between them is an error.

### How the generic for works

`for a, b in something do` calls a function again and again, until its first result is `nil`. Such a function is an **iterator**. The easiest way to write one is a closure:

```lua
local function every(list, step)
  local i = 1 - step
  return function()
    i = i + step
    if list[i] ~= nil then
      return i, list[i]
    end
  end
end

for i, value in every({ "a", "b", "c", "d", "e" }, 2) do
  io.write(i, "=", value, " ")
end
print()
```

Output:
```text
1=a 3=c 5=e
```

`every` returns a function, and the loop calls it for each round. The position is kept in the closure.

`pairs` and `ipairs` do it without a closure. They return three values: a function, a fixed state and a start value. The loop passes the state and the last control value to the function each time:

```lua
local function step_down(limit, current)
  if current > limit then
    return current - 1
  end
end
for n in step_down, 1, 4 do
  io.write(n, " ")
end
print()
```

Output:
```text
3 2 1
```

This form, a **stateless iterator**, creates no new objects and suits code that runs in every frame. In version 5.4 a metatable can define `__pairs`, so that your own objects work with `pairs`.

### Pairs in sorted order

An iterator can hide the work of sorting keys:

```lua
local function sorted_pairs(t)
  local keys = {}
  for key in pairs(t) do keys[#keys + 1] = key end
  table.sort(keys)
  local i = 0
  return function()
    i = i + 1
    if keys[i] ~= nil then
      return keys[i], t[keys[i]]
    end
  end
end
for name, amount in sorted_pairs({ tea = 4, rice = 10 }) do
  print(name, amount)
end
```

Output:
```text
rice	10
tea	4
```

Use it whenever output must be the same on each run, for example in tests and in saved files.

### Map, filter and reduce

These helpers are not in the library, but they are short:

```lua
local function map(list, f)
  local out = {}
  for i, v in ipairs(list) do out[i] = f(v) end
  return out
end
local function filter(list, test)
  local out = {}
  for _, v in ipairs(list) do
    if test(v) then out[#out + 1] = v end
  end
  return out
end

local prices = { 5, 12, 30 }
local large = filter(prices, function(p) return p > 10 end)
print(table.concat(map(large, function(p) return p * 2 end), " "))
```

Output:
```text
24 60
```

A plain loop is often just as clear and faster, since no function is called per item.

### Remove items while you walk

If you remove item 2 in a forward loop, item 3 moves to place 2 and is skipped. Walk backward:

```lua
local numbers = { 1, 2, 4, 5, 6 }
for i = #numbers, 1, -1 do
  if numbers[i] % 2 == 0 then
    table.remove(numbers, i)
  end
end
print(table.concat(numbers, " "))
```

Output:
```text
1 5
```

For long lists with many removals, building a new list with `filter` is faster, because each `table.remove` moves all later items. If the order does not matter, copy the last item into the gap and remove the last one.

### Other tools

- `table.unpack(list, from, to)` returns the items as separate values. In 5.1 and LuaJIT it is called `unpack`.
- `table.pack(...)` makes a table with a field `n` for the count, so `nil` values are not lost.
- `table.move(a, from, to, target, b)` copies a range, also into another table.

### Exercise

Write an iterator `chars(text)` that gives each character of a text with its position. Use it to print `1a 2b 3c` for `"abc"`.

### Solution

```lua
local function chars(text)
  local i = 0
  return function()
    i = i + 1
    if i <= #text then
      return i, text:sub(i, i)
    end
  end
end

local out = {}
for i, c in chars("abc") do
  out[#out + 1] = i .. c
end
print(table.concat(out, " "))
```

Output:
```text
1a 2b 3c
```

When the end is reached, the function returns nothing. That counts as `nil`, and the loop stops.

### Key points

- The order function answers "a before b" and must be false for equal items.
- `table.sort` is not stable, so compare a second field when it matters.
- An iterator is a function that the loop calls until it returns `nil`.
- Remove items while walking backward, or build a new list.
- Sort the keys when the output must always be the same.

### Questions

Question: table.sort fails with "invalid order function for sorting". What is the cause?
Answer: The comparison function is not consistent. Usually it returns true for equal items because it uses <= or >=. It must be a strict order, so that comparing an item with itself gives false.

Question: How does a generic for loop work in Lua?
Answer: The expression after in gives an iterator function, a state and a start value. In each round Lua calls the function with the state and the last control value. The results go to the loop variables, and the loop ends when the first result is nil.

Question: Why do you remove list items in a backward loop?
Answer: table.remove shifts all later items down by one. Going forward, the item after the removed one moves into its place and is skipped. Going backward, only items that were already checked move.

## Errors and safe calls
In a host program, a bad script must not take everything down. A game goes on when one item script fails, and it writes the reason into a log. Lua has two styles for failures, and good code uses each in its place.

### Return nil and a reason

For failures that you expect, the usual style is to return `nil` and a message, as `io.open` does:

```lua
local file, problem = io.open("/no/such/file.txt")
if not file then
  print("no file")
end
print(file, type(problem))
```

Output:
```text
no file
nil	string
```

`assert(io.open(path))` turns this into an error with the same message when you cannot go on without the file.

### Raise and catch errors

Lua has no `try` and `catch`. You raise an error with `error` and catch it with `pcall`, short for protected call. `pcall` runs a function and returns `true` plus the results, or `false` plus the error value.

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

Note the form: `pcall(f, x)`, not `pcall(f(x))`. The second calls `f` before `pcall` can protect anything.

The error value can be a string or a table. A table lets callers check a code instead of matching text. With a string, Lua adds the place in front: `error("bad port")` gives `game.lua:4: bad port`. The second argument chooses the place. Level 1 is the line of `error` itself, level 2 the line that called your function, which is more helpful when the caller made the mistake. Level 0 adds nothing.

```lua
local function set_volume(level)
  if type(level) ~= "number" then
    error("volume must be a number, got " .. type(level), 0)
  end
  return level
end
print(pcall(set_volume, "loud"))
print(pcall(set_volume, 5))
```

Output:
```text
false	volume must be a number, got string
true	5
```

The trap is ignoring the first result of `pcall`, which hides the failure. At least write it to a log. To pass on an error that you do not understand, call `error(result, 0)`.

### See where it happened

After `pcall` has returned, the information about the calls is gone. `xpcall` runs a handler function while it is still there:

```lua
local ok, trace = xpcall(function()
  local player = nil
  return player.name
end, debug.traceback)
print(ok)
print(trace:match("attempt to index a nil value") ~= nil)
```

Output:
```text
false
true
```

`debug.traceback` adds the list of calls to the message. Hosts use this at the place where they start a script, so that the log shows the whole path to the error.

### Clean up in any case

Lua 5.4 closes a variable marked `<close>` when its block ends, also after an error. The value needs a `__close` function in its metatable. Files have one.

```lua
local function open_log()
  return setmetatable({}, {
    __close = function() print("log closed") end,
  })
end

local ok = pcall(function()
  local log <close> = open_log()
  print("working")
  error("something failed")
end)
print(ok)
```

Output:
```text
working
log closed
false
```

In older versions, write it by hand: call the risky part with `pcall`, clean up, and then raise the error again if there was one.

### Check arguments

Since Lua does not check types, a wrong argument often fails much later, in another file. At the border of a module, check at once:

```lua
local function check(value, wanted, name)
  if type(value) ~= wanted then
    error(name .. " must be a " .. wanted .. ", got " .. type(value), 3)
  end
end
```

Level 3 points at the code that called the function which uses `check`. Inside a module, trust your own code and do not test everything twice.

### Which style when

- Return `nil` and a message for things that happen in normal use: a missing file, bad input from a user, no search result.
- Raise an error for broken rules: a wrong type, a state that cannot exist.
- Put `pcall` at a border where the program can really go on: one request, one script, one plugin.

### Exercise

Write `try_all(tasks)`. It calls each function in the list, continues after errors, and returns the number that failed.

### Solution

```lua
local function try_all(tasks)
  local failed = 0
  for i, task in ipairs(tasks) do
    local ok, problem = pcall(task)
    if not ok then
      failed = failed + 1
      print("task " .. i .. ": " .. tostring(problem))
    end
  end
  return failed
end

print(try_all({
  function() end,
  function() error("disk full", 0) end,
}))
```

Output:
```text
task 2: disk full
1
```

`tostring` is needed because an error value may be a table or `nil`, and joining those would raise a second error.

### Key points

- Expected failures return `nil` and a message, broken rules raise an error.
- `pcall(f, x)` returns success and either the results or the error value.
- Never ignore the first result of `pcall`.
- Use `xpcall` with `debug.traceback` to log the calls.
- `<close>` cleans up when a block ends for any reason.

### Questions

Question: When would you return nil and a message, and when would you raise an error and use pcall?
Answer: Return nil and a message for failures the caller should expect, such as a missing file. Raise an error for broken rules or bugs, and use pcall at a boundary where the program must keep running.

Question: What is wrong with pcall(f(x))?
Answer: f(x) runs first, outside the protection, and only its result is given to pcall. An error in f is not caught. Write pcall(f, x), or wrap the call in an anonymous function.

Question: Why would you raise a table instead of a string?
Answer: The handler can check a field such as a code and does not depend on the wording. The table can carry more data too. Give it a __tostring method, so that it still prints well if nobody catches it.

Question: What is the difference between pcall and xpcall?
Answer: xpcall takes a handler that runs at the moment of the error, before the call stack is removed. With debug.traceback as the handler, you get the chain of calls. pcall gives only the error value.

## Modules, files and packages
When a script grows, you divide it into files. Lua's module system is a single function, `require`, and a habit. This lesson also shows how to read and write files, and how to get libraries that others wrote.

### Write a module

A module is a file that creates a local table, puts functions into it, and returns it. This would be the file `shop.lua`:

```lua
local shop = {}

local tax = 0.2            -- private to this file

local function with_tax(amount)
  return amount * (1 + tax)
end

function shop.total(prices)
  local sum = 0
  for _, price in ipairs(prices) do sum = sum + price end
  return with_tax(sum)
end

return shop
```

Another file uses it with `local shop = require("shop")` and then `shop.total({ 10, 20 })`. Everything `local` that is not in the table stays private. There is no `export` keyword.

`require` does three things. It looks in `package.loaded` whether the module is already there. If not, it finds the file, runs it once, and stores the returned value. The next `require` gives the same table, so a module can hold shared state.

```lua
package.preload["counter"] = function()
  print("module runs")
  return { value = 0 }
end

local a = require("counter")
local b = require("counter")
a.value = 5
print(b.value, a == b)
```

Output:
```text
module runs
5	true
```

`package.preload` is a table of functions that `require` tries first. It is used here to show a module in one file, and in tests to replace a real module by a fake one.

The search path is `package.path`, a list of templates such as `./?.lua;./lib/?.lua`. The question mark is replaced by the module name, and a dot in the name becomes a folder: `require("game.enemy")` loads `game/enemy.lua`. To load a changed file again while developing, set `package.loaded["shop"] = nil` first.

If two modules require each other, one of them gets an unfinished result. Move the shared part to a third module.

### Read and write files

```lua
local path = os.tmpname()

local file = assert(io.open(path, "w"))
file:write("tea,5\n", "rice,10\n")
file:close()

local total = 0
for line in io.lines(path) do
  local name, amount = line:match("^(%w+),(%d+)$")
  if name then
    total = total + tonumber(amount)
  end
end
print(total)

file = assert(io.open(path, "r"))
local content = file:read("a")
file:close()
os.remove(path)
print(#content)
```

Output:
```text
15
14
```

The two amounts add up to 15, and the whole file has 14 bytes, counting the two line ends.

| Call | Does |
|---|---|
| `io.open(path, "r")` | read, `"w"` writes from the start, `"a"` appends, `"b"` for binary data |
| `file:read("a")` | everything (`"*a"` in 5.1) |
| `file:read("l")`, `file:read("n")` | one line, one number |
| `io.lines(path)` | walk over the lines, closes the file at the end |
| `file:seek("set", 0)` | go to a position |
| `io.stderr:write(text)` | write an error message |

Always wrap `io.open` in `assert` or test its result.

The library `os` has `os.time()` and `os.date("%Y-%m-%d")` for time, `os.getenv("HOME")`, `os.remove`, `os.rename`, and `os.exit(1)` to end with a failure status. There are no functions to list or create folders. Use the package `luafilesystem` for that.

### Save data

Lua can read its own tables as code, so a settings file can be a Lua file that returns a table: `return { width = 80 }`. Load it with `dofile(path)`. Do this only with files that you trust, because such a file can contain any code. For data from others, use JSON through a library.

### Packages with LuaRocks

**LuaRocks** is the package manager.

```bash
luarocks install --local busted
luarocks install --local luacheck
luarocks list
```

`--local` installs into your home folder. A project describes its needs in a file that ends in `.rockspec`, and `luarocks init` creates a project with its own tree of packages. Some packages contain C code, so they need a compiler and must fit your Lua version. Often used ones are `lua-cjson` for JSON, `luasocket` for network connections, `penlight` with many helpers, and `lpeg` for parsing.

Inside a host program, you usually cannot install packages. Copy pure Lua libraries into the project, after checking their license.

### Test with busted

A test file for the module above, `spec/shop_spec.lua`:

```lua
local shop = require("shop")

describe("shop.total", function()
  it("adds the tax", function()
    assert.near(36, shop.total({ 10, 20 }), 1e-9)
  end)
  it("is zero for an empty list", function()
    assert.are.equal(0, shop.total({}))
  end)
end)
```

Run it with `busted`. `describe` groups tests, `it` is one test, and `assert.near` compares with a tolerance. `luacheck .` checks all files for accidental globals and unused variables. Run both on every change.

### Exercise

Write the text of a module `text_tools` with one function, `title(s)`, that makes the first letter large. Test it through `package.preload`.

### Solution

```lua
package.preload["text_tools"] = function()
  local text_tools = {}
  function text_tools.title(s)
    return s:sub(1, 1):upper() .. s:sub(2)
  end
  return text_tools
end

local text_tools = require("text_tools")
print(text_tools.title("green tea"))
print(text_tools.title("") == "")
```

Output:
```text
Green tea
true
```

In a project, the lines inside the function are the file `text_tools.lua`. The empty text works, because `sub` returns an empty text for positions that do not exist.

### Key points

- A module is a file that returns a table, and its `local` names are private.
- `require` runs a file once and returns the stored value afterwards.
- A dot in a module name stands for a folder.
- Test the result of `io.open`, and close what you open.
- Load settings as Lua code only from files you trust.

### Questions

Question: What does require do when the same module is required twice?
Answer: The first call finds the file, runs it and stores the result in package.loaded. The second call returns the stored value without running the file again. So all users of the module share one table.

Question: How do you hide a helper function inside a module?
Answer: Declare it local in the file and do not put it into the table that the module returns. Only functions in the same file can use it.

Question: Two modules require each other, and one of them sees nil fields. Why?
Answer: While the first module is still running, it requires the second, which requires the first again. That one is not finished, so the second does not get the complete table. The fix is a third module for the shared part, or a require inside the function that needs it.

Question: Is it safe to use a Lua file as a data format?
Answer: Only for files you control. Loading it runs code, so a file from someone else could do anything the program may do. For foreign data use JSON, or load the text with an empty environment and in text mode.
