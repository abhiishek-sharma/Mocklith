---
title: Data, types and packages
level: intermediate
---

## Dictionaries, tuples and comprehensions
An array is right when position matters. Often you look things up by name instead, or you want a small group of values that belong together, or you want to build a new collection from an old one in one line. Julia has a short tool for each.

### Dictionaries

A **dictionary** maps keys to values. You create it from pairs written with `=>`.

```julia
function count_words(text)
    counts = Dict{String,Int}()
    for word in split(lowercase(text))
        counts[word] = get(counts, word, 0) + 1
    end
    return counts
end

counts = count_words("tea milk Tea rice tea")
for word in sort(collect(keys(counts)))
    println(word, " ", counts[word])
end
println(haskey(counts, "salt"), " ", get(counts, "salt", 0))
ranked = sort(collect(counts), by = last, rev = true)
println(first(ranked))
```

Output:
```text
milk 1
rice 1
tea 3
false 0
"tea" => 3
```

`Dict{String,Int}()` is an empty dictionary with fixed types for keys and values. `get(counts, word, 0)` returns the value, or 0 if the key is missing. `counts["salt"]` would throw a `KeyError`. `split` without a separator cuts at spaces.

> A dictionary has no order that you can rely on. Sort the keys before you print, as above, or your output changes between versions.

`collect(counts)` turns the dictionary into an array of pairs, and `by = last` sorts by the second part of each pair.

| Call | Does |
|---|---|
| `get(d, key, default)` | value or default, `d` is not changed |
| `get!(d, key, default)` | the same, and stores the default |
| `delete!(d, key)` | removes the entry |
| `pairs(d)`, `keys(d)`, `values(d)` | what you can loop over |
| `merge(a, b)` | a new dictionary, `b` wins for equal keys |

`get!` is handy for grouping: `push!(get!(groups, city, String[]), name)` creates the list when a city appears for the first time.

### Tuples and named tuples

A **tuple** is a fixed group of values in round brackets. It cannot change after it was made, and it is very cheap. A **named tuple** has a name for each part.

```julia
point = (3, 4)
x, y = point
println(x + y, " ", point[2])
x, y = y, x
println((x, y))

user = (name = "Mina", age = 31)
println(user.name, " ", user)
older = merge(user, (age = 32,))
println(older.age)
```

Output:
```text
7 4
(4, 3)
Mina (name = "Mina", age = 31)
32
```

Use tuples to return several values, and named tuples for a small record that you need in one place. A tuple with one part needs a comma: `(5,)`. If the record appears all over the program, define a struct, which the next lesson explains.

### Sets

A **set** holds each value once and answers "is it in there?" fast. `Set([1, 2, 2])` has two elements. `union`, `intersect` and `setdiff` work on sets and on arrays. For an array, `x in items` checks one element after the other, so turn a long list into a set when you ask many times. `unique(items)` removes repeats from an array and keeps the order.

### Comprehensions

A **comprehension** builds an array from a loop in one expression.

```julia
println([n^2 for n in 1:5 if isodd(n)])
println([i * j for i in 1:2, j in 1:3])
println(sum(n^2 for n in 1:3))
prices = Dict(name => length(name) for name in ["fig"])
println(prices)
```

Output:
```text
[1, 9, 25]
[1 2 3; 2 4 6]
14
Dict("fig" => 3)
```

With two loops separated by a comma, the result is a matrix. Without square brackets, as in the `sum`, it is a **generator**: values are made one at a time and no array is stored. Use it inside `sum`, `maximum`, `any`, `join` and similar functions.

Broadcasting, `map` and comprehensions overlap. Use the dot for arithmetic on whole arrays, `map` when you already have a function, and a comprehension when there is a condition or more than one loop.

### Exercise

Given `sales = [("Pune", 40), ("Goa", 25), ("Pune", 60)]`, build a dictionary with the total per city, and print the cities in alphabetical order with their totals.

### Solution

```julia
sales = [("Pune", 40), ("Goa", 25), ("Pune", 60)]
totals = Dict{String,Int}()
for (city, amount) in sales
    totals[city] = get(totals, city, 0) + amount
end
for city in sort(collect(keys(totals)))
    println("$city: $(totals[city])")
end
```

Output:
```text
Goa: 25
Pune: 100
```

This loop runs in a script file, because it changes the content of `totals` and never assigns the name itself.

### Key points

- `get(d, key, default)` avoids a `KeyError`, and `get!` also stores the default.
- The order of a dictionary is not defined, so sort before printing.
- Tuples are fixed and cheap, and named tuples give each part a name.
- A generator inside `sum` or `any` needs no extra array.

### Questions

Question: How do you count how often each word appears in a text in Julia?
Answer: Make an empty Dict{String,Int}, loop over split(text), and set counts[word] = get(counts, word, 0) + 1. get returns 0 for a new word, so no separate check is needed.

Question: What is the difference between a comprehension and a generator?
Answer: A comprehension in square brackets builds the whole array at once. A generator has no square brackets and produces one value at a time, so a call such as sum(x^2 for x in data) needs no extra memory for the squares.

Question: When do you use a named tuple instead of a struct?
Answer: For a small, local group of values, such as the results of one function. When the group has rules, its own methods, or is used in many places, a struct is better because it has a name and a constructor.

## Structs and type parameters
When a group of values has a meaning, give it a name. A **struct** defines a new type with named fields. In Julia it does more than organize data. The types that you write for the fields decide how fast the code runs.

### Define a struct

```julia
struct Money
    amount::Float64
    currency::String
    function Money(amount, currency)
        amount >= 0 || throw(ArgumentError("amount must not be negative"))
        return new(amount, uppercase(currency))
    end
end

price = Money(5, "eur")
println(price)
println(price.amount * 2)

Base.show(io::IO, m::Money) = print(io, m.amount, " ", m.currency)
println(price)
println([price, Money(1.5, "eur")])
```

Output:
```text
Money(5.0, "EUR")
10.0
5.0 EUR
Money[5.0 EUR, 1.5 EUR]
```

`amount::Float64` declares the type of a field. A function with the name of the type is a **constructor**. Without one of your own, Julia makes one that takes all fields in order. The version here stands inside the struct, checks the input, and calls `new` to create the object. Since every object passes through it, an invalid one cannot exist. The number 5 was converted to 5.0.

`Base.show` decides how the object is printed. You add your own version of an existing function, and the next lesson explains how that works.

A plain struct is **immutable**: `price.amount = 3` is an error. That makes it safe to share and lets the compiler store it efficiently. When fields must change, write `mutable struct`. For default values and keyword arguments, put `@kwdef` in front:

```julia
@kwdef mutable struct Settings
    width::Int = 80
    color::Bool = true
end

s = Settings(width = 100)
s.color = false
println(s.width, " ", s.color)
```

Output:
```text
100 false
```

### Abstract and concrete types

Types form a tree. `Float64` is below `AbstractFloat`, then `Real`, then `Number`, then `Any`. The types at the ends of the tree are **concrete**: real values have them. The ones above are **abstract**: they only group others. You cannot create a value whose type is just `Real`.

`x isa Real` tests a value, and `Float64 <: Real` tests a type. The sign `<:` reads "is a kind of".

A field declared as `Real` can hold any number type, so Julia must store a pointer and check the type at each use. That is slow. A **type parameter** solves it. `Point{T}` becomes `Point{Float64}` for floats, with the numbers stored directly.

```julia
struct Point{T<:Real}
    x::T
    y::T
end

println(typeof(Point(1.5, 2.5)))
println(typeof(Point(1, 2)))
println(isconcretetype(Point{Float64}))
println(isconcretetype(Point))
```

Output:
```text
Point{Float64}
Point{Int64}
true
false
```

`T<:Real` means "T can be any kind of real number". Julia finds T from the arguments. Both fields share the same T, so `Point(1, 2.5)` fails with this definition. You could write `Point(promote(1, 2.5)...)`, where `promote` brings both numbers to one common type.

In function arguments an abstract type is fine, because Julia compiles a special version for the concrete types that you pass. In struct fields and in the element type of arrays, use concrete types or parameters.

| Field declaration | Speed |
|---|---|
| `x::Float64` | fast, only floats |
| `x::T` with a parameter | fast, any type you choose |
| `x::Real` or no type at all | slow, type checked at each use |
| `items::Vector{T}` | fast |
| `items::Vector` | slow, the element type is unknown |

### A surprise with containers

`Int` is a kind of `Real`, but `Vector{Int}` is not a kind of `Vector{Real}`. The two are stored in different ways. So a function `f(v::Vector{Real})` rejects `[1, 2]`. Write `f(v::Vector{<:Real})`, or better `f(v::AbstractVector{<:Real})`, which also accepts ranges and views.

### Exercise

Define an immutable `Box{T<:Real}` with `width` and `height`, and a function `area`. Create one with whole numbers and one with floats, and print both areas.

### Solution

```julia
struct Box{T<:Real}
    width::T
    height::T
end
area(b::Box) = b.width * b.height

println(area(Box(2, 3)))
println(area(Box(1.5, 2.0)))
```

Output:
```text
6
3.0
```

One definition serves both, and each version is as fast as if you had written it for that type alone.

### Key points

- A struct is immutable unless you write `mutable struct`.
- An inner constructor with `new` checks every object that is made.
- Abstract types group types, and concrete types belong to real values.
- Fields and element types should be concrete or parameters. Arguments may be abstract.
- `Vector{Int}` is not a subtype of `Vector{Real}`. Write `Vector{<:Real}`.

### Questions

Question: Why is a struct field of type Real slow, while a function argument of type Real is fine?
Answer: A field of type Real can hold any number, so each use needs a pointer and a type check at run time. For arguments, Julia compiles a version for the concrete type that was passed.

Question: What is an inner constructor for?
Answer: It is defined inside the struct and is the only place that can call new. So it can check or normalize the input, and no invalid object can be created. Convenience versions with other arguments belong outside the struct.

Question: Why does a function that takes Vector{Real} reject a Vector{Int}?
Answer: Type parameters in Julia are invariant. A Vector{Real} stores pointers to numbers of any kind, and a Vector{Int} stores plain integers, so neither can stand for the other. Vector{<:Real} means a vector of any one real type and accepts both.

Question: When would you choose a mutable struct?
Answer: When the object has an identity and its state changes over time, such as a simulation or an open connection. For plain values an immutable struct is better, because it is safer to share and often needs no separate memory allocation.

## Multiple dispatch
In many languages a method belongs to a class, and the object before the dot decides which one runs. Julia works differently, and this is its central idea. A function can have many **methods**, and Julia picks one by looking at the types of **all** the arguments.

### Choose by all argument types

```julia
abstract type Shape end

struct Circle <: Shape
    r::Float64
end

struct Square <: Shape
    side::Float64
end

overlap(a::Shape, b::Shape) = "general check"
overlap(a::Circle, b::Circle) = "fast circle check"

println(overlap(Circle(1.0), Square(2.0)))
println(overlap(Circle(1.0), Circle(2.0)))
```

Output:
```text
general check
fast circle check
```

`abstract type Shape end` creates a type that only groups others, and `struct Circle <: Shape` puts a type below it. `overlap` is one function with two methods. Julia takes the most specific method that fits. Two circles fit both, and the second is more specific.

If nothing fits, you get a `MethodError` that lists the closest candidates. `methods(overlap)` shows all methods, and `@which overlap(a, b)` shows which one a call would use.

This is not the same as **overloading** in Java or C++. There, the compiler chooses by the declared types of the arguments. Julia chooses by the real types of the values, even when they are known only while the program runs.

### Add types and functions separately

Methods do not live inside a type. So you can add a new type and give it methods for existing functions, and you can add a new function for existing types. Neither step touches old code. Many packages work together for this reason, without knowing each other.

```julia
struct Vec2
    x::Float64
    y::Float64
end

Base.:+(a::Vec2, b::Vec2) = Vec2(a.x + b.x, a.y + b.y)
Base.:*(k::Real, v::Vec2) = Vec2(k * v.x, k * v.y)
Base.zero(::Type{Vec2}) = Vec2(0, 0)

steps = [Vec2(1, 2), Vec2(3, 4)]
println(sum(steps))
println(0.5 * steps[2])
println(2 .* steps)
```

Output:
```text
Vec2(4.0, 6.0)
Vec2(1.5, 2.0)
Vec2[Vec2(2.0, 4.0), Vec2(6.0, 8.0)]
```

Operators are functions too. `Base.:+` names the plus function of the standard library, and the new method extends it. `sum` was written long before `Vec2`, and it works because it only needs `+`. `::Type{Vec2}` means that the argument is the type itself, so `zero(Vec2)` works.

To add a method to a function from another module, name the module as here, or write `import Base: +`. If you forget it, you create a new function of your own with the same name.

> Do not add methods to a function you do not own for types you do not own. Defining `Base.:+(a::String, b::String)` would change every package that is loaded. The habit is called **type piracy**.

### When two methods fit equally well

```julia
pick(a::Int, b) = "first is Int"
pick(a, b::Int) = "second is Int"

println(pick(1, "x"))
try
    pick(1, 2)
catch err
    println(typeof(err))
end

pick(a::Int, b::Int) = "both are Int"
println(pick(1, 2))
```

Output:
```text
first is Int
MethodError
both are Int
```

For `pick(1, 2)`, neither method is more specific, so the call fails with an ambiguity error. You solve it by adding the method for the case in the middle.

### Good habits with dispatch

- Write argument types only where they choose a method or prevent a real mistake. `area(width, height) = width * height` already works for all numbers.
- Types on arguments do not make code faster. Julia compiles for the real types in any case.
- Use small types in place of flags. `render(Html(), page)` and `render(Text(), page)` are easier to extend than `render(page, format = "html")`.
- Inherit behavior through abstract types, and keep data in concrete ones. A concrete struct cannot have subtypes, so there is no way to inherit fields. Put a shared struct in a field instead.

### Exercise

Create the types `Email` and `Sms` below an abstract type `Message`. `cost(message)` is 0 for every message by default, and for an `Sms` it is 2 per started block of 160 characters. Print the total cost of one email and one SMS with 200 characters.

### Solution

```julia
abstract type Message end

struct Email <: Message
    text::String
end

struct Sms <: Message
    text::String
end

cost(::Message) = 0
cost(m::Sms) = 2 * cld(length(m.text), 160)

outbox = Message[Email("Hello"), Sms("a"^200)]
println(sum(cost, outbox))
```

Output:
```text
4
```

`cld` divides and rounds up, so 200 characters need two blocks. `cost(::Message)` has no name for its argument, because it does not use it.

### Key points

- A function is a name, and methods are its versions for different argument types.
- The types of all the arguments decide, and the most specific method wins.
- Extend an existing function by naming its module, as in `Base.show`.
- Two equally specific methods give an ambiguity error, which a more specific method solves.

### Questions

Question: How is multiple dispatch different from calling a method on an object in most object-oriented languages?
Answer: The method is chosen from the types of all the arguments, not only the first object. Methods also live outside the types, so new types and new methods can be added separately.

Question: How does dispatch differ from function overloading in C++ or Java?
Answer: Overloading is decided by the compiler from the declared types. Julia dispatches on the actual types of the values at the call. When types are known in advance, the compiler still resolves the call early, so there is no cost.

Question: Do type annotations on arguments make a Julia function faster?
Answer: No. Julia compiles a version for the types that are passed, with or without annotations. Annotations choose methods, document, and give clear errors. Annotations on struct fields do matter for speed.

Question: What is type piracy, and why is it a problem?
Answer: It is adding a method to a function from another package for types that also come from elsewhere. It changes behavior for all loaded code and can break packages that never use yours. At least the function or one of the types should be your own.

## Errors, files and missing values
Real input is incomplete and wrong in places. A file is not there, a line has too few columns, a sensor gave no value. Julia separates three cases: an error, no result, and a value that is unknown.

### Throw and catch errors

```julia
struct StockError <: Exception
    item::String
end
Base.showerror(io::IO, e::StockError) = print(io, "no stock for ", e.item)

function take(stock, item)
    get(stock, item, 0) > 0 || throw(StockError(item))
    return "took $item"
end

stock = Dict("tea" => 2)
for item in ["tea", "rice"]
    try
        println(take(stock, item))
    catch err
        err isa StockError || rethrow()
        println("Problem: ", sprint(showerror, err))
    end
end
```

Output:
```text
took tea
Problem: no stock for rice
```

`throw` ends the function and passes an error object upward until a `catch` takes it. `error("text")` is the short form for a general error. `catch` has no list of types, so test the type yourself, and call `rethrow()` for errors that you did not expect. If you leave that line out, a spelling mistake in `take` would be hidden too. A `finally` part, written after `catch`, runs in every case and is the place to clean up.

`sprint(showerror, err)` turns the message into text. Common error types are `ArgumentError`, `DomainError`, `KeyError`, `BoundsError` and `MethodError`. Do not use `try` in a loop that must be fast. Check first, for example with `haskey` or `tryparse`.

### nothing and missing

| Value | Means | Calculations with it |
|---|---|---|
| `nothing` | there is no result | fail with an error, so you must handle it |
| `missing` | a value exists but is unknown | give `missing` |
| `NaN` | a calculation without a numeric answer | give `NaN` |

```julia
readings = [21.5, missing, 23.5]
println(sum(readings))
println(sum(skipmissing(readings)))
println(count(ismissing, readings))
println(coalesce.(readings, 0.0))

function to_number(text)
    value = tryparse(Int, text)
    return something(value, -1)
end
println(to_number("12"), " ", to_number("abc"))
```

Output:
```text
missing
45.0
1
[21.5, 0.0, 23.5]
12 -1
```

`missing` behaves like an unknown number: the sum is unknown as well. `skipmissing` leaves such values out, and `coalesce` returns the first value that is not missing. `something` does the same for `nothing`. Comparing with `==` does not work, since `missing == missing` is again `missing`. Use `ismissing(x)`.

### Read and write files

```julia
function read_stock(path)
    stock = Dict{String,Int}()
    for (number, line) in enumerate(eachline(path))
        parts = split(line, ",")
        amount = length(parts) == 2 ? tryparse(Int, parts[2]) : nothing
        if isnothing(amount)
            println("line $number skipped: $line")
            continue
        end
        stock[parts[1]] = amount
    end
    return stock
end

path = tempname()
open(path, "w") do file
    println(file, "tea,4")
    println(file, "rice")
    println(file, "salt,7")
end
stock = read_stock(path)
println(length(stock), " ", stock["salt"])
```

Output:
```text
line 2 skipped: rice
2 7
```

`open` with a `do` block closes the file at the end of the block, even after an error. The modes are `"r"` to read, `"w"` to write from the start and `"a"` to append. `eachline` reads one line at a time, so large files are no problem. `read(path, String)` takes the whole file, and `readlines(path)` gives an array of lines. Build paths with `joinpath("data", "stock.csv")`, which fits every operating system. `@__DIR__` is the folder of the current file.

For real CSV files, use the packages `CSV` and `DataFrames`. They handle quotes, types and missing values.

### Exercise

Write `average(texts)` that takes texts such as `["4", "x", "6"]`, ignores what is not a number, and returns the mean, or `nothing` if no number is left.

### Solution

```julia
function average(texts)
    values = filter(!isnothing, tryparse.(Float64, texts))
    isempty(values) && return nothing
    return sum(values) / length(values)
end

println(average(["4", "x", "6"]))
println(isnothing(average(["x"])))
```

Output:
```text
5.0
true
```

`!isnothing` is a new function that gives the opposite answer. Returning `nothing` forces the caller to think about the empty case, while 0.0 would look like a real mean.

### Key points

- Catch only what you expect, and call `rethrow()` for the rest.
- `nothing` means no result, `missing` means an unknown value and spreads through calculations.
- `skipmissing`, `coalesce` and `something` handle such values.
- `open(path) do file ... end` always closes the file.

### Questions

Question: What is the difference between nothing and missing in Julia?
Answer: nothing says that there is no value, like a search with no hit, and using it in arithmetic is an error. missing stands for a real value that is unknown, and it spreads through calculations. Statistics on data use missing, program logic uses nothing.

Question: How do you catch only one kind of error in Julia?
Answer: catch takes every error, so inside it I test err isa MyError and call rethrow() for anything else. That keeps unexpected bugs visible.

Question: Why is sum(data) missing, and what should you do?
Answer: At least one element is missing, so the total is unknown. I count the missing values, find out why they are missing, and then use sum(skipmissing(data)) if leaving them out is correct for the question.

Question: Why use open with a do block?
Answer: The file is closed when the block ends, also when an error happens inside. Without it, I have to call close myself, and an error in between would leave the file open.

## Modules, environments and tests
One file is enough for an experiment. When others use your code, you need names that do not collide, package versions that can be repeated, and tests that show that it works.

### Modules

A **module** is a named space for functions and types. `export` lists the names that users get directly.

```julia
module Prices

export with_tax

const RATE = 0.2

with_tax(amount) = amount * (1 + RATE)
half(amount) = amount / 2

end

using .Prices
println(with_tax(10.0))
println(Prices.half(10.0))
```

Output:
```text
12.0
5.0
```

The dot in `using .Prices` means "a module defined here", not an installed package. Names that are not exported are still reachable as `Prices.half`. Nothing is private in Julia. By convention, users rely only on exported and documented names.

| You write | You get |
|---|---|
| `using Dates` | the exported names of Dates |
| `using Dates: today` | only `today` |
| `import Dates` | only `Dates.today` and so on, with the prefix |

In larger code, prefer the second form, because readers see where each name comes from. A program in several files uses `include("tax.jl")` inside the module, which works as if the text of that file stood there.

### Environments that others can repeat

Julia's package manager keeps a separate **environment** for each project. `Project.toml` lists the packages you asked for and the versions you accept. `Manifest.toml` records the exact version of every package that was installed.

```julia
using Pkg

Pkg.activate("analysis")
Pkg.add("DataFrames")
Pkg.instantiate()
Pkg.status()
```

`activate` chooses the environment, `add` installs a package into it, and `instantiate` installs everything that the files list. In the REPL, press `]` and type `activate analysis` and `add DataFrames`. From a terminal, `julia --project=analysis script.jl` runs a script in that environment.

With both files, another person can run `Pkg.instantiate()` and get the same setup. For an application or a paper, commit both. For a library, the version limits in `Project.toml` are what matter, because users will mix it with other packages. The section `[compat]` holds them: `DataFrames = "1.6"` allows 1.6 and later versions below 2.0.

The trap is adding everything to the default global environment, where the packages of different projects limit each other's versions. Keep only tools such as `Revise` and `BenchmarkTools` there.

### A package folder

```text
Prices/
  Project.toml
  src/Prices.jl        contains module Prices
  test/runtests.jl     the tests
```

`Pkg.generate("Prices")` creates the first two. `Pkg.develop(path = "Prices")` makes an environment use your local folder, so your edits have an effect at once. The file in `src` must have the same name as the module.

### Tests

The standard library `Test` has all you need.

```julia
using Test
using Prices

@testset "tax" begin
    @test with_tax(10.0) == 12.0
    @test with_tax(0.1) ≈ 0.12
    @test_throws MethodError with_tax("ten")
end
```

`@test` checks that an expression is true and shows both sides when it is not. `≈` allows a tiny difference, which float results need. `@test_throws` expects an error of the given type. `@testset` groups tests, goes on after a failure and prints a table with the number of passed and failed tests. Run them with `Pkg.test()` or `] test`. It starts a fresh process, so nothing from your session can help by accident.

For code with random numbers, create a generator with a fixed seed, `rng = Xoshiro(1)` from the library `Random`, and pass it to `rand(rng, 5)`. The exact numbers may change between Julia versions, so test properties, such as the mean being near 0.5, and not single values.

Good numeric tests compare with a case that has a known exact answer. Test an integration routine on a straight line, or a solver on a system whose solution you chose yourself.

### Documentation

A text right above a function is its **docstring**. It appears in help mode.

```julia
"""
    with_tax(amount)

Return `amount` with tax added. The rate is fixed at 20 percent.
"""
with_tax(amount) = amount * 1.2
```

### Exercise

Write a module `Temperature` that exports `to_celsius(f)`, and use it to convert 212 and 50 degrees Fahrenheit. The formula is (f - 32) * 5 / 9.

### Solution

```julia
module Temperature

export to_celsius

to_celsius(f) = (f - 32) * 5 / 9

end

using .Temperature
println(to_celsius.([212, 50]))
```

Output:
```text
[100.0, 10.0]
```

Good tests for it are the two fixed points of the scale, 32 and 212 degrees, because their results are known exactly.

### Key points

- `export` makes names available with `using`, and other names need the module prefix.
- `Project.toml` holds what you chose, `Manifest.toml` holds the exact versions.
- Use one environment per project and keep the global one almost empty.
- Use `≈` in tests of floats, and test against cases with known answers.

### Questions

Question: What is the difference between Project.toml and Manifest.toml?
Answer: Project.toml lists the packages you chose and the versions you allow. Manifest.toml records the exact versions of everything that was installed, so another person can recreate the same setup.

Question: What is the difference between using and import?
Answer: using brings the exported names into your code. import brings only the module name, so you write the prefix each time. To add methods to a function from another module, name it with its module or import it explicitly.

Question: A colleague's script fails because a package has a newer version. How do you prevent this?
Answer: Each project gets its own environment, and Project.toml and Manifest.toml are committed. The colleague activates it and runs Pkg.instantiate, which installs the recorded versions. Limits in the compat section stop unwanted upgrades later.

Question: How do you test a function that returns floats?
Answer: Compare with isapprox, written ≈ in Julia, and set atol or rtol when the default tolerance does not fit. For values near zero an absolute tolerance is needed, because a relative one becomes too strict.

## Linear algebra and data packages
Numeric work is the main reason to choose Julia. The basic tools come with the language, and a few packages cover tables, plots, optimization and differential equations. This lesson shows the parts that you will use in almost every project.

### Solve linear systems

A system of equations such as 2x + y = 5 and x + 3y = 10 is written as a matrix equation A x = b. The backslash solves it.

```julia
using LinearAlgebra

A = [2.0 1.0; 1.0 3.0]
b = [5.0, 10.0]
x = A \ b
println(round.(x, digits = 6))
println(norm(A * x - b) < 1e-10)
println(dot([1, 2, 3], [4, 5, 6]))
println(A * A')
```

Output:
```text
[1.0, 3.0]
true
32
[5.0 5.0; 5.0 10.0]
```

`A \ b` looks at the matrix and picks a suitable method. `norm` is the length of a vector, here of the remaining error, which should be near zero. `dot` is the sum of the products, and `A'` swaps rows and columns.

Do not write `inv(A) * b`. Building the inverse takes more work and is usually less accurate. If you solve many systems with the same A, factor it once with `F = factorize(A)` and then use `F \ b` each time.

When there are more equations than unknowns, the backslash gives the **least squares** solution, the one with the smallest sum of squared errors. That is how you fit a line:

```julia
hours = [1, 2, 3, 4]
marks = [3.0, 5.0, 7.0, 9.0]
X = [ones(4) hours]
intercept, slope = X \ marks
println(round(intercept, digits = 4), " ", round(slope, digits = 4))
```

Output:
```text
1.0 2.0
```

The first column of ones stands for the intercept, and the second holds the hours.

| Function | Gives |
|---|---|
| `det(A)`, `inv(A)`, `rank(A)` | determinant, inverse, rank |
| `eigen(A)` | eigenvalues and eigenvectors |
| `svd(A)`, `qr(A)`, `lu(A)`, `cholesky(A)` | factorizations |
| `cond(A)` | how much errors in the data can grow |
| `I` | the identity matrix, in any size |
| `Diagonal`, `Symmetric` | matrices with a known structure, which are faster |
| `mul!(C, A, B)` | the product written into an existing C |

For matrices that are almost all zeros, `using SparseArrays` and `sparse(rows, columns, values)` store only the other entries. The same functions work on them, since dispatch picks the right method.

### Describe data

```julia
using Statistics

waits = [2, 4, 9]
println(mean(waits), " ", median(waits), " ", round(std(waits), digits = 2))
println(cor([1, 2, 3], [2, 4, 6]) ≈ 1)
```

Output:
```text
5.0 4.0 3.61
true
```

`std` and `var` divide by n minus 1, the usual choice for a sample.

### Tables with DataFrames

`DataFrames` and `CSV` are packages that you add to your environment.

```julia
using CSV, DataFrames, Statistics

orders = CSV.read("orders.csv", DataFrame)
large = subset(orders, :total => ByRow(>(30)))
report = combine(
    groupby(orders, :city),
    nrow => :orders,
    :total => mean => :average,
)
sort!(report, :average, rev = true)
```

A column is named with a **symbol**, a name that starts with a colon. The pattern `:total => mean => :average` reads "take total, apply mean, call the result average". `>(30)` is a function that tests "larger than 30", and `ByRow` applies it to each row. `orders.total` gives one column as a vector. `leftjoin(orders, cities, on = :city)` joins two tables.

### Other packages worth knowing

| Task | Package |
|---|---|
| plots | `Plots` for quick ones, `Makie` for fine control |
| differential equations | `DifferentialEquations` |
| optimization | `Optim` for functions, `JuMP` for models with constraints |
| neural networks | `Flux`, `Lux` |
| automatic derivatives | `ForwardDiff`, `Zygote` |
| notebooks | `Pluto`, or Jupyter through `IJulia` |

With `Plots`, `plot(x, y, label = "A", xlabel = "time")` draws a line, `scatter!` adds points to the same picture, and `savefig("result.png")` saves it. The first plot in a session takes longer, because the package compiles.

Because packages are written in Julia and use dispatch, they combine well. You can pass numbers with uncertainty or units to a solver that has never heard of them, and the result carries the uncertainty or the unit.

### Exercise

Fit a line through the points (0, 1), (1, 3), (2, 4) with the backslash. Print the intercept and the slope with three digits after the point.

### Solution

```julia
x = [0, 1, 2]
y = [1.0, 3.0, 4.0]
intercept, slope = [ones(3) x] \ y
println(round(intercept, digits = 3))
println(round(slope, digits = 3))
```

Output:
```text
1.167
1.5
```

By hand: the mean of x is 1 and of y is 8/3. The slope is (1 * 5/3 + 1 * 4/3) / 2 = 1.5, and the intercept is 8/3 - 1.5 = 1.167.

### Key points

- `A \ b` solves a system, or gives the least squares answer when there are more rows than columns.
- Never form the inverse to solve a system. Factor once when you solve many times.
- Use structured types such as `Symmetric` and sparse matrices when they fit.
- In DataFrames, `source => function => target` describes one calculated column.

### Questions

Question: Why should you write A \ b instead of inv(A) * b?
Answer: The backslash solves the system directly with a factorization that fits the matrix. Computing the inverse does more work and usually adds more rounding error. If the same matrix is used many times, I store its factorization.

Question: What does the backslash do when the matrix has more rows than columns?
Answer: There is usually no exact solution, so it returns the least squares solution, which makes the sum of the squared errors as small as possible. It uses a QR factorization, which is more stable than solving the normal equations.

Question: Why can Julia packages often be combined without extra code?
Answer: Functions are generic and choose methods by the types of all arguments. If a package defines a number type with the usual operators, other packages that only use those operators work with it at once, and they are compiled for that type.
