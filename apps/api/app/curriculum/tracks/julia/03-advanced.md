---
title: In depth
level: advanced
---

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

### Key points

- The type of the global can change at any time, so the compiler cannot produce code for one fixed type.

### Questions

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

### Key points

- Matrices are stored column by column, so moving down the rows of one column reads neighboring memory.

### Questions

Question: Why should the row index be in the inner loop when you go over a Julia matrix?
Answer: Matrices are stored column by column, so moving down the rows of one column reads neighboring memory. That uses the CPU cache well, while jumping across columns does not.
