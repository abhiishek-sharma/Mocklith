---
title: First steps with Julia
level: basic
---

## Run Julia and write a first program
Scientists often write a first version in a comfortable language, find that it is too slow, and rewrite the slow parts in C. Julia was made to remove the second step. You write short, high-level code, and it is compiled to machine code while it runs. This lesson gets you from the installation to a first script.

### Install and start

The usual way to install Julia is `juliaup`, a small tool that installs versions and keeps them up to date. After that, typing `julia` in a terminal opens the **REPL**, a prompt that reads a line, runs it and prints the result. Leave it with `exit()`.

The REPL has several modes. You switch with one key at the start of a line, and Backspace brings you back.

| Key | Mode | Use |
|---|---|---|
| none | `julia>` | run code |
| `?` | `help?>` | read the help for a function, for example `sum` |
| `]` | `pkg>` | add and update packages |
| `;` | `shell>` | run a shell command |

At the prompt, a semicolon at the end of a line hides the result, and `ans` is the last result. Most people write longer code in an editor such as VS Code with the Julia extension, which can send lines to a running REPL.

### A script

Save this as `rides.jl` and run it with `julia rides.jl`:

```julia
# Distance of three rides in km
distances = [12.5, 8.0, 20.5]
total = sum(distances)

println("Total: ", total, " km")
println("Rides: $(length(distances))")
println("Average: $(round(total / 3, digits = 2))")
```

Output:
```text
Total: 41.0 km
Rides: 3
Average: 13.67
```

- `#` starts a comment. A longer comment stands between `#=` and `=#`.
- Square brackets make an array, and `sum` adds its elements.
- `println` prints all its arguments one after the other and ends the line. It adds no spaces.
- `$(...)` inside a text puts in the value of an expression. For a single name, `$total` is enough. A real dollar sign is written `\$`.
- `round(x, digits = 2)` has a **keyword argument**, which you pass by name.

There is no `main` function that you must write. Julia runs the file from the top. It does not print results by itself in a script, so you call `println`.

### Formatted output

For columns and fixed decimals, load the standard library `Printf`:

```julia
using Printf

items = ["tea", "rice"]
prices = [3.5, 12.0]
for i in 1:2
    @printf("%-6s %6.2f\n", items[i], prices[i])
end
```

Output:
```text
tea      3.50
rice    12.00
```

`using` loads a library. `@printf` starts with an at sign because it is a **macro**, a piece of code that writes code before it runs. For now, use it like a function. In the template, `%-6s` is a text in six places, aligned to the left, and `%6.2f` is a number in six places with two decimals. `1:2` is a **range**, the numbers from 1 to 2. Blocks such as `for` close with `end`, and indentation is only for the reader.

### The first call is slow

Run a function twice in the REPL and the second call is much faster. Julia compiles a function when you first call it with a new combination of argument types. A short script therefore spends much of its time compiling. For that reason, Julia programmers keep one REPL open and load changed code into it. The package `Revise` does this by itself after every save.

This also shows where Julia fits. It is strong for simulations, optimization, statistics and other heavy numeric work. For a tiny script that must start at once, or for a small web page, other languages fit better.

### Names

Variable names can contain letters of any alphabet, so formulas can look as they do on paper. In the REPL, type `\alpha` and press Tab to get the Greek letter. By habit, variables and functions are written in lower case, types and modules like `BankAccount`. A name that ends in `!`, such as `sort!`, tells you that the function changes its argument.

A variable has no fixed type. `x = 5` and later `x = "five"` is allowed, though it is bad for speed, as you will see in a later chapter.

### Exercise

A cup holds 0.25 liters. Write a script with the variables `cups = 6` and `size = 0.25`, and print `6 cups are 1.5 liters`, with both numbers taken from the variables.

### Solution

```julia
cups = 6
size = 0.25
println("$cups cups are $(cups * size) liters")
```

Output:
```text
6 cups are 1.5 liters
```

`$cups` is a plain name, so it needs no brackets. The product is an expression, so it does. In a larger program, choose another name than `size`, because Julia has a function called `size`.

### Key points

- The REPL runs code line by line, and `?`, `]` and `;` open help, packages and the shell.
- `println` adds no spaces, and `$(...)` puts a value into a text.
- Julia compiles a function on its first call for each combination of argument types.
- A `!` at the end of a function name means that it changes its argument.

### Questions

Question: Why is the first call of a Julia function slower than the second?
Answer: Julia compiles the function for the types of the arguments when it is first called with them. The second call reuses the machine code. When you measure speed, leave out the first call.

Question: What problem was Julia designed to solve?
Answer: The need for two languages, one that is easy to write and one that is fast. Julia code is high-level but compiles to machine code, so the same code can serve for the first draft and for heavy work.

Question: What does an exclamation mark at the end of a function name mean?
Answer: It is a convention that the function changes at least one of its arguments, such as sort!, which sorts in place, while sort returns a new array. The compiler does not check it.

## Numbers, text and basic types
Every value in Julia has a type. You rarely write types in small programs, but they decide the result of a division, the precision of a sum, and later the speed of your code.

### Numbers

Whole numbers are `Int64` on normal computers, and numbers with a decimal point are `Float64`. `typeof(x)` shows the type.

```julia
println(7 / 2, " ", 7 ÷ 2, " ", 7 % 2)
println(2^10, " ", sqrt(16))
println(1 // 3 + 1 // 6)
println(0.1 + 0.2 == 0.3, " ", 0.1 + 0.2 ≈ 0.3)
println(typemax(Int64) + 1 == typemin(Int64))
println(big(2)^64)
```

Output:
```text
3.5 3 1
1024 4.0
1//2
false true
true
18446744073709551616
```

- `/` always gives a float. `÷` gives the whole part. Type it as `\div` and Tab, or call `div(7, 2)`.
- `//` makes an exact fraction.
- Floats are stored in binary, so 0.1 is only close to one tenth. Compare with `≈`, typed as `\approx`, or with `isapprox(a, b)`.
- Whole numbers have a fixed size. Past the largest one, they start again from the smallest without an error. This is **overflow**. Use `big` numbers when you need more room.

For negative numbers, `÷` cuts toward zero and `%` keeps the sign of the left side: `-7 % 2` is -1. `mod(-7, 2)` gives 1, which is what you want for hours and weekdays.

A number right before a name means multiplication, so `2x + 1` works. Underscores can group digits, as in `1_000_000`.

### Convert between types

| You have | You want | Write |
|---|---|---|
| `"42"` | a number | `parse(Int, "42")` |
| text that may be wrong | a number or `nothing` | `tryparse(Int, text)` |
| `3.0` | a whole number | `Int(3.0)` |
| `3.7` | rounded to a whole number | `round(Int, 3.7)` |
| `5` | a float | `float(5)` or `5.0` |
| any value | text | `string(5)` |

`Int(3.7)` fails with an `InexactError`, because the conversion would lose something. That is on purpose: Julia never drops digits quietly in a conversion. `floor(Int, x)`, `ceil(Int, x)` and `trunc(Int, x)` say in which direction to go. `round` sends a half to the even neighbor, so `round(2.5)` is 2.0.

### Text

Text in double quotes is a `String`. A single character in single quotes, such as `'a'`, is a `Char`, a different type. You join texts with `*`, not with `+`, and repeat them with `^`.

```julia
name = "Green tea"
println(length(name), " ", uppercase(name))
println(name[1], " ", name[1:5], " ", name[end])
println("tea" * "pot", " ", "ab"^3)
println(replace(name, "Green" => "Black"))
println(occursin("tea", name), " ", startswith(name, "tea"))
println(split("a,b,c", ","))
println(join(["a", "b"], " + "))
```

Output:
```text
9 GREEN TEA
G Green a
teapot ababab
Black tea
true false
SubString{String}["a", "b", "c"]
a + b
```

Positions start at 1, and `end` is the last one. `"Green" => "Black"` is a **pair**, here "old to new". `split` returns pieces of type `SubString`, which point into the original text and do not copy it. They work wherever a text is expected. Strings cannot be changed in place, so every function returns a new one.

> Positions in a string count bytes, not characters. A letter such as é takes two bytes, so `s[3]` can fail in the middle of a character. Loop with `for c in s`, or use `first(s, 3)` to get three characters safely.

Triple quotes `"""` hold text over several lines.

### True, false and nothing

`true` and `false` have the type `Bool`. Combine them with `&&`, `||` and `!`. Comparisons can be chained: `0 <= x < 10`. Unlike in some languages, numbers are not accepted as conditions, so `if 1` is an error.

`nothing` is the value for "no result", for example when a search finds nothing. Test it with `isnothing(x)` or `x === nothing`.

`==` compares values, and `===` asks whether two values cannot be told apart at all. `1 == 1.0` is true, and `1 === 1.0` is false, because the types differ.

### Exercise

A label reads `"  rice;12;2.5 "`: name, amount and price. Print the total value of the stock as `rice: 30.0`.

### Solution

```julia
label = "  rice;12;2.5 "
name, amount, price = split(strip(label), ";")
value = parse(Int, amount) * parse(Float64, price)
println("$name: $value")
```

Output:
```text
rice: 30.0
```

`strip` removes the spaces at both ends. The left side with three names takes the pieces apart in one step.

### Key points

- `/` gives a float, `÷` the whole part, and `//` an exact fraction.
- `Int64` overflows without an error. Use `big` when numbers can be huge.
- Compare floats with `≈`.
- `parse` turns text into a number, and `Int(x)` fails if digits would be lost.
- Text is joined with `*`, and string positions count bytes.

### Questions

Question: What happens in Julia when an Int64 calculation goes past the largest value?
Answer: It wraps around to the smallest value with no error, because checks would cost speed. If large values are possible, use BigInt, Float64 or the functions in Base.Checked, such as checked_add.

Question: Why does Int(3.7) fail while round(Int, 3.7) works?
Answer: Int(3.7) is a conversion, and a conversion must not lose information, so it throws an InexactError. round, floor, ceil and trunc state how to lose the fraction, so they are allowed.

Question: Why can s[3] throw an error on a string with accents?
Answer: Strings are stored as UTF-8 and indexes count bytes. A character with an accent takes more than one byte, so position 3 may lie inside a character. Loop over the characters, or use functions such as first, last and nextind.

Question: What is the difference between == and === ?
Answer: == compares values and converts types where that makes sense, so 1 == 1.0 is true. === checks whether two values are identical in type and content, or for changeable objects, whether they are the same object.

## Functions, conditions and loops
In Julia, functions matter more than in most languages. They organize the code, and they are the unit that gets compiled. Code at the top level of a file is slow, and code in a function is fast. So write functions from the start.

### Define a function

```julia
function shipping(weight; express = false)
    weight > 0 || throw(ArgumentError("weight must be positive"))
    base = weight < 2 ? 4 : 7
    return express ? 2base : base
end

area(width, height = 1) = width * height

println(shipping(1))
println(shipping(5, express = true))
println(area(3), " ", area(3, 4))
```

Output:
```text
4
14
3 12
```

There are two forms. The long form ends with `end`. The short form, `area(...) = ...`, is for one expression. A function returns the value of its last expression, and `return` makes that clear or leaves early.

Arguments before the semicolon are matched by position and can have defaults. Arguments after the semicolon are **keyword arguments** and are always passed by name.

`condition ? a : b` chooses between two values. The line with `||` means "or else": the right side runs only when the left side is false. `&&` works the other way, "and then". Both are common for short checks.

### Return more than one value

```julia
function summarize(values)
    return minimum(values), maximum(values), sum(values) / length(values)
end

low, high, mean = summarize([4, 9, 2])
println(low, " ", high, " ", mean)

add_all(first, rest...) = first + sum(rest)
println(add_all(1, 2, 3))
println(max([4, 9, 2]...))
```

Output:
```text
2 9 5.0
6
9
```

The values come back as one **tuple**, a fixed group of values, and the left side takes it apart. Three dots in a definition collect any number of arguments. In a call, they spread a collection into separate arguments.

### Functions as values

You can pass a function to another function. A function without a name is written with an arrow, `x -> 2x`. When the body is longer, the `do` form is easier to read. It creates the function and passes it as the first argument.

```julia
println(map(x -> x^2, [1, 2, 3]))
println(filter(isodd, 1:6))

discounted = map([100, 250]) do price
    price * 0.9
end
println(discounted)
println(sort(["pear", "fig", "banana"], by = length))
```

Output:
```text
[1, 4, 9]
[1, 3, 5]
[90.0, 225.0]
["fig", "pear", "banana"]
```

### Conditions and loops

```julia
function describe(items)
    for (i, item) in enumerate(items)
        if item == 0
            continue
        elseif item > 100
            println("Row $i is large")
            break
        else
            println("Row $i: $item")
        end
    end
end
describe([5, 0, 120, 7])

for (name, age) in zip(["Mina", "Omar"], [31, 28])
    println(name, " ", age)
end
```

Output:
```text
Row 1: 5
Row 3 is large
Mina 31
Omar 28
```

`enumerate` gives position and value, and `zip` walks over two collections together. `continue` goes to the next round, and `break` ends the loop. `while condition ... end` exists too. A range can have a step, `10:-2:1`, and `eachindex(items)` gives all valid positions of an array.

### The scope surprise

A loop at the top level of a script file does not change an outside variable:

```julia
total = 0
for n in 1:3
    total += n    # fails in a script file
end
```

In a file, `total` inside the loop is a new local variable, so Julia prints a warning and stops with an `UndefVarError`. In the REPL the same lines work, which confuses many beginners. The rule prevents loops from changing global variables by accident. You could write `global total += n`, but the right answer is to put the loop into a function. There, the loop uses the function's own `total`.

### Exercise

Write `count_steps(n)`. While n is not 1, halve it if it is even, and otherwise replace it by 3n + 1. Return the number of steps. `count_steps(6)` is 8.

### Solution

```julia
function count_steps(n)
    steps = 0
    while n != 1
        n = iseven(n) ? n ÷ 2 : 3n + 1
        steps += 1
    end
    return steps
end
println(count_steps(6))
println(count_steps(1))
```

Output:
```text
8
0
```

Using `÷` keeps n a whole number. With `/`, it would become a float.

### Key points

- Put code in functions, since functions are what Julia compiles.
- Keyword arguments come after a semicolon and are passed by name.
- `do` creates a function and passes it as the first argument.
- In a script file, a top level loop cannot change a global variable unless you declare it `global`.

### Questions

Question: A loop that adds to a variable works in the REPL but fails in a script with UndefVarError. Why?
Answer: In a file, assigning inside a top level loop creates a new local variable, which has no value yet. The REPL is more relaxed. The clean fix is to put the loop in a function.

Question: What is the difference between positional and keyword arguments in Julia?
Answer: Positional arguments are matched by their place, and their types decide which method runs. Keyword arguments come after the semicolon, are passed by name, and take no part in choosing the method.

Question: What does the do block do?
Answer: It creates an anonymous function from the block and passes it as the first argument of the call. It is used with map, filter and open, where open closes the file when the block ends.

## Arrays and the broadcasting dot
Arrays are where Julia does most of its work. A one dimensional array is a **vector**, and a two dimensional one is a **matrix**. Both are the same kind of object, and both are part of the language.

### Create, read and change

Julia arrays start at index 1, and the last item is `values[end]`. Assigning an array to a second name does not copy it. Both names point at the same data, so a change through one shows up in the other. Use `copy` when you need a separate array.

```julia
prices = [10.0, 20.0, 30.0]
println(prices[1])
println(prices .* 2)

same = prices
same[1] = 99.0
println(prices)

other = copy(prices)
other[2] = 0.0
println(prices[end - 1])
```

Output:
```text
10.0
[20.0, 40.0, 60.0]
[99.0, 20.0, 30.0]
20.0
```

The same rule holds for function calls: a function that changes its array argument changes the caller's array. That is why such functions carry the `!`.

```julia
queue = [3, 1, 2]
push!(queue, 7)
last_item = pop!(queue)
pushfirst!(queue, 9)
println(queue, " ", last_item)
println(sort(queue), " ", queue)
sort!(queue, rev = true)
println(queue)
println(queue[2:3], " ", queue[queue .> 2])
```

Output:
```text
[9, 3, 1, 2] 7
[1, 2, 3, 9] [9, 3, 1, 2]
[9, 3, 2, 1]
[3, 2] [9, 3]
```

`push!` and `pop!` work at the end and are fast. `sort` gives a new array, `sort!` works in place. `queue[2:3]` is a **slice**, and it is a copy. `queue .> 2` gives true or false for each element, and using it as an index keeps the elements where it is true.

### The dot

A dot before an operator or after a function name applies it to every element. This is called **broadcasting**: `prices .* 2` doubles each price, and `sqrt.(values)` takes each root. It works with your own functions too, with no extra code.

```julia
celsius = [0, 10, 25]
to_fahrenheit(c) = 1.8c + 32
println(to_fahrenheit.(celsius))
println(@. sqrt(celsius + 11) > 5)

row = [1 2 3]
column = [10, 20]
println(column .+ row)
```

Output:
```text
[32.0, 50.0, 77.0]
Bool[0, 0, 1]
[11 12 13; 21 22 23]
```

`@.` puts a dot on every call and operator in the line. A list of true and false values prints as `Bool[0, 0, 1]`. The last line combines a column of two and a row of three into a table: when one side has size 1 in a direction, it is stretched to fit.

A whole chain of dots, such as `2 .* x .+ 1`, runs as a single loop without making arrays in between. To write the result into an existing array, use `.=`, as in `y .= 2 .* x .+ 1`.

Without the dot, some operators have a different meaning. `A * B` on matrices is matrix multiplication, and `[1, 2] * [3, 4]` is an error.

### Matrices

Spaces separate columns and semicolons separate rows. Commas make a vector.

```julia
A = [1 2; 3 4]
println(size(A), " ", A[2, 1])
println(A[:, 1])
println(A * A)
println(A .* A)
println(sum(A), " ", sum(A, dims = 1))
println(zeros(Int, 2, 3))
```

Output:
```text
(2, 2) 3
[1, 3]
[7 10; 15 22]
[1 4; 9 16]
10 [4 6]
[0 0 0; 0 0 0]
```

`A[row, column]` reads one element, and a colon means "all". `dims = 1` adds along the first dimension, which gives one sum per column. `A'` swaps rows and columns. `reshape`, `vcat` and `hcat` change the shape and join arrays.

### Mistakes to avoid

- `fill([], 3)` puts the same inner array in all three places. Write `[Int[] for _ in 1:3]` to get three separate arrays.
- `[]` has the element type `Any`, which is slow. Write `Float64[]` or `Int[]` when you will add numbers.
- An index outside the array throws a `BoundsError`. Loop with `eachindex(x)` and it cannot happen.
- A function cannot give the caller a new array by assigning `x = ...`. It has to change the elements, as in `x .= ...`, or return the array.

### Exercise

Write `standardize(values)` that subtracts the mean from each value and divides by the largest absolute difference. The input must not change. `standardize([2.0, 4.0, 6.0])` gives `[-1.0, 0.0, 1.0]`.

### Solution

```julia
function standardize(values)
    centered = values .- sum(values) / length(values)
    return centered ./ maximum(abs.(centered))
end

data = [2.0, 4.0, 6.0]
println(standardize(data))
println(data)
```

Output:
```text
[-1.0, 0.0, 1.0]
[2.0, 4.0, 6.0]
```

`.-` builds a new array, so `data` is safe. `maximum(abs, centered)` does the same as `maximum(abs.(centered))` without making the array of absolute values.

### Key points

- Indexes start at 1, `end` is the last one, and assignment never copies an array.
- A dot applies an operator or function to each element, and a chain of dots runs as one loop.
- `*` between matrices is the matrix product, `.*` works element by element.
- A slice is a copy.
- Use typed empty arrays such as `Int[]`.

### Questions

Question: You write b = a for an array and then change b[1]. What happens to a, and how do you avoid it?
Answer: a changes too, because both names point at the same array. Use copy(a) to get separate data. For arrays inside arrays, deepcopy copies the inner ones as well.

Question: What is broadcasting, and what does the dot in f.(x) do?
Answer: It applies f to each element of x and collects the results. Sides of size 1 are stretched to match. Several dotted calls in one expression are joined into one loop, so no arrays are made in between.

Question: What is the difference between A * B and A .* B?
Answer: A * B is the matrix product, which combines rows with columns and needs matching inner sizes. A .* B multiplies elements in the same position.

Question: Why should you avoid starting with an empty [] and pushing numbers into it?
Answer: Its element type is Any, so each number is stored behind a pointer and its type is checked at each use. Float64[] stores the numbers directly and lets the compiler make fast code.
