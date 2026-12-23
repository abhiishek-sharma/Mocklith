---
title: Julia
group: languages
summary: Write high-level numerical code that compiles to fast machine code.
aliases: JuliaLang, Julia language
---

# Basic

## Arrays and the broadcasting dot
Julia arrays start at index 1, and the last item is `values[end]`. A dot before an operator or after a function name applies it to every element. This is called broadcasting: `prices .* 2` doubles each price and `sqrt.(values)` takes each root. Without the dot, `*` on matrices means matrix multiplication. Assigning an array to a second name does not copy it. Both names point at the same data, so a change through one shows up in the other. Use `copy` when you need a separate array.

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

Question: You write b = a for an array and then change b[1]. What happens to a, and how do you avoid it?
Answer: a changes too, because both names point at the same array. Use copy(a) to get separate data.

## Methods chosen by all argument types
A Julia function can have many methods, and each method lists the types it accepts. When you call the function, Julia picks the most specific method that fits the types of all the arguments. This is multiple dispatch. In many languages only the object before the dot decides. Here every argument counts, and methods do not belong to a type. So a package can add a new type to an existing function without changing that function's code. If two methods fit equally well, the call fails with an ambiguity error, and you fix it by adding a more specific method.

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

Question: How is multiple dispatch different from calling a method on an object in most object-oriented languages?
Answer: The method is chosen from the types of all the arguments, not only the first object. Methods also live outside the types, so new types and new methods can be added separately.

# Intermediate

## Concrete types inside structs
Julia has abstract types, such as `Real`, that group other types, and concrete types, such as `Float64`, that real values have. A field declared as `Real` can hold any number type, so Julia must store a pointer and check the type each time. That is slow. A type parameter solves it: `Point{T}` becomes `Point{Float64}` for floats, with the numbers stored directly. In function arguments an abstract type is fine, because Julia compiles a special version for the concrete types you pass. In struct fields and array elements, prefer concrete types or parameters.

```julia
struct Point{T<:Real}
    x::T
    y::T
end

println(typeof(Point(1.5, 2.5)))
println(isconcretetype(Point{Float64}))
println(isconcretetype(Point))
```

Output:
```text
Point{Float64}
true
false
```

Question: Why is a struct field of type Real slow, while a function argument of type Real is fine?
Answer: A field of type Real can hold any number, so each use needs a pointer and a type check at run time. For arguments, Julia compiles a version for the concrete type that was passed.

## Environments that others can repeat
Julia's package manager keeps a separate environment for each project. `Project.toml` lists the packages you asked for and the versions you accept. `Manifest.toml` records the exact version of every package that was installed. With both files, another person can run `Pkg.instantiate()` and get the same setup. For an application or a paper, commit both. For a library, the version limits in `Project.toml` are what matter, because users will mix it with other packages. The trap is adding everything to the default global environment, where the packages of different projects limit each other's versions.

```julia
using Pkg

Pkg.activate("analysis")
Pkg.add("DataFrames")
Pkg.instantiate()
Pkg.status()
```

Question: What is the difference between Project.toml and Manifest.toml?
Answer: Project.toml lists the packages you chose and the versions you allow. Manifest.toml records the exact versions of everything that was installed, so another person can recreate the same setup.

# Advanced

## Type stability and speed
Julia compiles a function the first time you call it with a new combination of argument types. The code is fast when the compiler can work out the type of each variable from the argument types. This is called type stability. A variable that starts as the integer `0` and then becomes a float is unstable, and so is a global that is neither constant nor given a type, because its type can change at any time. Put hot code in functions, pass data as arguments, and start sums with `zero(eltype(values))`. `@code_warntype` shows the types that the compiler could not settle. When you measure, do not count the first call, because it includes compile time.

```julia
function total(values)
    acc = zero(eltype(values))
    for v in values
        acc += v
    end
    return acc
end

println(total([1.5, 2.5]))
println(total([1, 2, 3]))
```

Output:
```text
4.0
6
```

Question: Why is a loop that updates a non-constant global variable often slow in Julia?
Answer: The type of the global can change at any time, so the compiler cannot produce code for one fixed type. It must check types and often allocate memory on each step. Put the loop in a function and pass the data in.

## Memory layout, views and allocations
Julia stores a matrix column by column. A loop that goes down the rows inside each column reads memory in order, so put the row index in the inner loop. A slice such as `grid[1, :]` makes a copy, which costs memory in a hot loop. `@view` gives a window onto the same data. Functions that end in `!`, such as `sort!`, change their argument instead of making a new array. When code is slow, check allocations first with `@time` or a benchmark package. A view that jumps across columns can still be slower than a copy that you use many times.

```julia
grid = zeros(2, 3)

row_copy = grid[1, :]
row_copy[1] = 5.0
println(grid[1, 1])

row_view = @view grid[1, :]
row_view[1] = 5.0
println(grid[1, 1])
```

Output:
```text
0.0
5.0
```

Question: Why should the row index be in the inner loop when you go over a Julia matrix?
Answer: Matrices are stored column by column, so moving down the rows of one column reads neighboring memory. That uses the CPU cache well, while jumping across columns does not.
