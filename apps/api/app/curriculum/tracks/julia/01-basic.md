---
title: The basics
level: basic
---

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

### Key points

- a changes too, because both names point at the same array.

### Questions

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

### Key points

- The method is chosen from the types of all the arguments, not only the first object.

### Questions

Question: How is multiple dispatch different from calling a method on an object in most object-oriented languages?
Answer: The method is chosen from the types of all the arguments, not only the first object. Methods also live outside the types, so new types and new methods can be added separately.
