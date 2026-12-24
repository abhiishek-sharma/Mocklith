---
title: Speed, scale and a project
level: advanced
---

## Type stability and how Julia compiles
Two versions of the same loop can differ in speed by a factor of fifty. The reason is nearly always the same: in the slow version, the compiler could not work out the types. This lesson shows how to see that and how to fix it.

### From source to machine code

When you call a function, Julia looks at the types of the arguments and checks whether it already has code for that combination. If not, it does the following.

1. It picks the method by dispatch.
2. It works out the type of every variable from the argument types. This is **type inference**.
3. It produces machine code for exactly these types, through the compiler library LLVM.
4. It keeps the result, so the next call with the same types runs at once.

Step 2 decides the speed. If each type is known, `a + b` on two floats becomes one machine instruction. If a type is not known, Julia must store the value behind a pointer, look at its type while the program runs, and search for the right method each time.

### Type stability

A function is **type stable** when the type of its result depends only on the types of its arguments, and not on their values.

```julia
unstable(x) = x > 0 ? x : 0
stable(x) = x > 0 ? x : zero(x)

println(typeof(unstable(2.5)), " ", typeof(unstable(-2.5)))
println(typeof(stable(2.5)), " ", typeof(stable(-2.5)))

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
Float64 Int64
Float64 Float64
4.0
6
```

`unstable` returns a float for one value and an integer for another. `zero(x)` gives a zero of the same type as x. In `total`, `eltype(values)` is the type of the elements, so the sum starts with 0.0 for floats and 0 for integers. Starting with a plain `0` would change the type of `acc` in the first round of a float array.

### The usual causes

- **Global variables.** A global can get a value of another type at any time, so the compiler can assume nothing. Pass data as arguments. If you need a fixed value, write `const RATE = 0.2`. You can also declare a type, `limit::Int = 10`.
- **Abstract fields and containers.** `Vector{Any}`, `Vector{Real}` and struct fields without a type hide the type of each element.
- **A variable that changes its type**, such as a sum that starts as an integer.
- **A result that is a value or a text**, depending on a flag. Use two functions, or return `nothing`. A small union such as `Union{Float64, Nothing}` is handled well by the compiler.

### Find them

`@code_warntype total(data)` prints the inferred type of every variable. Types that are not concrete, such as `Any`, are highlighted. Look at the line `Body::`, which is the type of the result. The packages `JET` and `Cthulhu` go deeper into called functions.

### Function barriers

Sometimes a type can only be known while the program runs, for example after reading a file. Then split the work. The outer function finds the value and passes it to an inner function. At that call Julia dispatches once on the real type, and the loop inside is compiled for it.

```julia
function process(path)
    data = load_table(path)      # type not known in advance
    return summarize_rows(data)  # compiled for the real type
end
```

### Measure correctly

Do not count the first call, because it includes compile time. The package `BenchmarkTools` handles this and repeats the call:

```julia
using BenchmarkTools

data = rand(10_000)
@btime total($data)
```

The dollar sign puts the value in, so that you do not measure the cost of a global variable. The output shows the shortest time and the number of memory allocations. For a stable loop over numbers it should say 0 allocations. To find the slow place in a larger program, use the profiler: `using Profile`, `@profile run_model()`, and view the result in your editor or with `ProfileView`.

Packages can store compiled code on disk when they are installed. This is **precompilation**, and it shortens the wait at the start of a session.

### Exercise

This function is slow. Name the reason and repair it.

```julia
scale = 1.5
function scaled_sum(values)
    acc = 0
    for v in values
        acc += scale * v
    end
    return acc
end
```

### Solution

```julia
function scaled_sum(values, scale)
    acc = zero(eltype(values)) * scale
    for v in values
        acc += scale * v
    end
    return acc
end
println(scaled_sum([1.0, 2.0], 1.5))
println(scaled_sum([1, 2], 1.5))
```

Output:
```text
4.5
4.5
```

There were two reasons. `scale` was a global without a fixed type, and `acc` changed from an integer to a float. Multiplying the zero by `scale` gives a start value of the right type even for integer data. The shortest correct answer is `sum(v -> scale * v, values)` inside a function.

### Key points

- Julia compiles one version of a function for each combination of argument types.
- A stable function's result type depends only on the argument types.
- Avoid globals without `const`, abstract fields, and variables that change type.
- Check with `@code_warntype`, measure with `@btime` and a `$` before the data.

### Questions

Question: Why is a loop that updates a non-constant global variable often slow in Julia?
Answer: The type of the global can change at any time, so the compiler cannot produce code for one fixed type. It must check types and often allocate memory on each step. Put the loop in a function and pass the data in.

Question: What does type stable mean?
Answer: The type of the result can be worked out from the types of the arguments alone. For example, a function that returns x for positive floats and the integer 0 otherwise is unstable. Returning zero(x) fixes it.

Question: What is a function barrier?
Answer: It is a split between code whose types are only known at run time and the heavy loop. The value is passed to a second function, which Julia compiles for the real type. The cost is one dynamic call and not one per loop step.

Question: You time a Julia function with @time and get a poor result. What do you check before you change the code?
Answer: Whether the first call was measured, because that includes compilation, and whether the data was a global variable. I use @btime with interpolated arguments, and then look at allocations and @code_warntype.

## Memory layout, views and allocations
After types, memory is the next thing that decides speed. A modern processor calculates much faster than it can fetch data. Code is fast when it reads memory in order and does not create objects that it throws away.

### Column by column

Julia stores a matrix column by column. The elements of one column are neighbors in memory. When the processor fetches one element, it gets the next few with it, because it loads a whole block into its cache. A loop that goes down the rows inside each column uses every element of the block. A loop that jumps across columns uses one and throws the rest away.

```julia
function sum_columns(grid)
    acc = zero(eltype(grid))
    for j in axes(grid, 2)       # columns outside
        for i in axes(grid, 1)   # rows inside
            acc += grid[i, j]
        end
    end
    return acc
end

grid = [1 2 3; 4 5 6]
println(vec(grid))
println(sum_columns(grid))
```

Output:
```text
[1, 4, 2, 5, 3, 6]
21
```

`vec` shows the order in memory: first the column 1, 4. `axes(grid, 1)` gives the valid row numbers. So the first index belongs in the inner loop. This is the opposite of C and of NumPy's default order.

### Slices copy, views do not

A slice such as `grid[1, :]` makes a copy, which costs memory in a hot loop. `@view` gives a window onto the same data.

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

`@views` before a function or a block turns every slice inside it into a view. A view of a row still jumps across memory, so copying it once can be faster if you then read it many times. And remember that a change through a view changes the original.

### Avoid allocations

An **allocation** is a request for new memory. Each one takes time, and the garbage collector must clean up later. `@time f(x)` reports the number and the size. In a loop that runs a million times, one small array per step is a million allocations.

The remedy is to create the memory once and reuse it. By convention, such functions end in `!` and take the output first.

```julia
function smooth!(out, x)
    n = length(x)
    out[1] = x[1]
    out[n] = x[n]
    for i in 2:n-1
        out[i] = (x[i-1] + x[i] + x[i+1]) / 3
    end
    return out
end

function smooth_many(x, rounds)
    current, next = copy(x), similar(x)
    for _ in 1:rounds
        smooth!(next, current)
        current, next = next, current
    end
    return current
end

println(smooth_many([0.0, 9.0, 0.0, 0.0], 1))
println(smooth_many([0.0, 9.0, 0.0, 0.0], 2))
```

Output:
```text
[0.0, 3.0, 3.0, 0.0]
[0.0, 2.0, 2.0, 0.0]
```

`similar(x)` makes an array of the same type and size without setting its values. Each round writes into one array and then the two names swap, so the number of allocations stays at two for any number of rounds.

| Instead of | Write | Because |
|---|---|---|
| `y = a .* x + b` | `y .= a .* x .+ b` | one loop, no new arrays |
| `x = x + d` | `x .+= d` | changes in place |
| `C = A * B` | `mul!(C, A, B)` | reuses C (from LinearAlgebra) |
| `sum(abs.(x))` | `sum(abs, x)` | no array of results |
| small `[x, y, z]` | `SVector(x, y, z)` | from StaticArrays, no heap memory |

One forgotten dot breaks the fusion: in `a .* x + b`, the plain `+` needs a finished array from the left side.

### Last steps

Julia checks every index. When you have proven that a loop is correct, `@inbounds` before it removes the checks. If an index is wrong after all, the program may read other memory or crash. Loops over `eachindex(x)` are usually checked for free, so try them first. `@simd` allows the compiler to change the order of a sum, so that it can add several numbers at once.

Think about the layout of your data too. An array of immutable structs with plain fields is stored in one block. An array of mutable structs is an array of pointers.

### Exercise

`normalize_columns!(M)` divides each column of a float matrix by its sum, in place and without copying a column. For `[1.0 2.0; 3.0 2.0]` the result is `[0.25 0.5; 0.75 0.5]`.

### Solution

```julia
function normalize_columns!(M)
    for column in eachcol(M)
        column ./= sum(column)
    end
    return M
end
println(normalize_columns!([1.0 2.0; 3.0 2.0]))
```

Output:
```text
[0.25 0.5; 0.75 0.5]
```

`eachcol` gives views, so the change reaches the matrix. The right side is worked out before the division starts, so the sum is the original one.

### Key points

- Matrices are stored by column, so the row index belongs in the inner loop.
- A slice copies, `@view` does not, and a change through a view changes the original.
- Create work arrays once and pass them to functions that end in `!`.
- Dot every operator in a chain, so that it runs as one loop.

### Questions

Question: Why should the row index be in the inner loop when you go over a Julia matrix?
Answer: Matrices are stored column by column, so moving down the rows of one column reads neighboring memory. That uses the CPU cache well, while jumping across columns does not.

Question: When can a copy be faster than a view?
Answer: When the view jumps through memory, such as one row of a large matrix, and you read it many times. Copying it once gives a compact block. For a single pass, or a whole column, the view is better.

Question: How do you reduce allocations in a numeric loop?
Answer: I create the arrays before the loop and fill them with in-place operations such as .= and mul!. I use views for slices, functions with a mapping argument such as sum(abs, x), and static arrays for tiny vectors. Then I check that the benchmark reports zero or few allocations.

Question: What is the danger of @inbounds?
Answer: It removes the bounds checks. If an index is wrong, the program can read or overwrite other memory and give wrong results or crash. Use it only in a small loop with proven indexes, and test without it.

## Threads, processes and tasks
Your computer has several cores, and one Julia function uses one of them. Before you add more, make the function fast on a single core, because that often gains more. Then choose the kind of parallel work that fits.

### Three kinds of parallel work

| Tool | Good for | Memory |
|---|---|---|
| Tasks (`@async`, `Channel`) | waiting for many downloads or files | shared |
| Threads (`Threads.@spawn`) | heavy calculation on one computer | shared |
| Processes (`Distributed`) | several computers, or isolated work | separate, data is sent |

A **task** is a function that can pause and continue later. Julia switches to another task while one waits. Threads run tasks truly at the same time on several cores.

Start Julia with `julia --threads=4 script.jl` or `--threads=auto`. `Threads.nthreads()` shows the number. It cannot be changed later.

### Tasks and channels

```julia
squares = Channel{Int}() do channel
    for n in 1:3
        put!(channel, n^2)
    end
end
println(collect(squares))

lengths = asyncmap(["a", "bcd", "ef"]) do name
    sleep(0.01)      # stands for a slow download
    length(name)
end
println(lengths)
```

Output:
```text
[1, 4, 9]
[1, 3, 2]
```

A **channel** is a queue between tasks. `put!` waits until somebody takes the value, and the channel closes when the block ends. `asyncmap` starts one task per item. While one sleeps, the others go on, so the total time is close to that of one item. The results keep the order of the inputs.

### Threads

```julia
using Base.Threads

function parallel_sum(values; parts = 4)
    size = cld(length(values), parts)
    chunks = Iterators.partition(values, size)
    tasks = [@spawn sum(chunk) for chunk in chunks]
    return sum(fetch.(tasks))
end

println(parallel_sum(1:1000))
```

Output:
```text
500500
```

`@spawn` starts a task on any free thread, and `fetch` waits for its result. Each task adds up its own part and returns it, and only the main task combines the parts. No two tasks write to the same place, so nothing can go wrong.

For loops with independent steps there is a shorter form: `@threads for i in eachindex(out)` followed by `out[i] = f(x[i])`. Each step writes only its own element.

### Race conditions

This version looks right and is wrong:

```julia
function broken_sum(values)
    acc = 0
    Threads.@threads for v in values
        acc += v          # several threads read and write acc
    end
    return acc
end
```

`acc += v` reads, adds and writes. Two threads can read the same old value, and then one of the additions is lost. The result is too small and changes from run to run. This is a **race condition**. There are three repairs.

1. Give each task its own sum and combine at the end, as in `parallel_sum`. This is the fastest.
2. Use an atomic number: `acc = Threads.Atomic{Int}(0)` and `Threads.atomic_add!(acc, v)`.
3. Protect a block with `lock(my_lock) do ... end`, for work on a dictionary or a file.

With methods 2 and 3, the threads wait for each other, so keep the protected part short. Dictionaries and `push!` on a shared array are not safe without a lock. Do not use `threadid()` as an index into an array of partial results, because a task can move to another thread in the middle.

A sum of floats can differ in the last digits when the parts are added in another order. That is normal for all parallel sums, so compare with `≈`.

### Processes and graphics cards

`Distributed` starts separate Julia processes, also on other computers. `addprocs(4)` starts four, `@everywhere` loads code on all of them, and `pmap(f, items)` spreads the items. Data is copied to each process, so this pays off when each item takes a second or more.

Graphics cards run the same simple calculation on many numbers at once. With the package `CUDA`, `CuArray(x)` moves data to the card, and dotted expressions on it are compiled for the card. Loops over single elements are very slow there, so write whole array operations.

Matrix products already use several threads through a library called BLAS. If you call them inside your own threads, set `BLAS.set_num_threads(1)` to avoid more threads than cores.

### Exercise

Write `parallel_map(f, items)` that starts one task per item with `@spawn` and returns the results in the order of the items. Test it with squares of 1 to 4.

### Solution

```julia
function parallel_map(f, items)
    tasks = [Threads.@spawn f(item) for item in items]
    return fetch.(tasks)
end
println(parallel_map(x -> x^2, 1:4))
```

Output:
```text
[1, 4, 9, 16]
```

The tasks may finish in any order, but `fetch` goes through them in the order of the array. For very many small items, put several into one task, since starting a task has a cost.

### Key points

- Make the code fast on one core first.
- Tasks help while waiting, threads help while calculating, processes work across computers.
- Never let two threads change the same variable without a lock or an atomic operation.
- The best pattern is one local result per task, combined at the end.

### Questions

Question: A threaded loop gives a slightly different sum on each run. What are the two possible reasons?
Answer: If the error is large or the numbers are integers, several threads update one variable and additions get lost, which is a race condition. If only the last digits of a float differ, the order of the additions changed, which is normal rounding.

Question: When do you use threads and when processes in Julia?
Answer: Threads share memory and start fast, so they fit heavy work on one computer. Processes have separate memory and can run on several computers, but data must be sent. I use processes for clusters, or when a library is not safe with threads.

Question: Do tasks started with @async make a calculation faster?
Answer: No. They share one thread, so calculations take turns. They help when tasks wait for the network or a disk, because another one can run in the meantime. For calculations, use Threads.@spawn with several threads.

## Macros and calling other languages
You have used `@printf`, `@test` and `@view`. The at sign marks a **macro**: a function that receives code, not values, and returns new code before the program runs. This lesson explains how they work, and how Julia uses libraries written in C and Python.

### Code is data

Julia code is parsed into an object of type `Expr`. You can create one by quoting code with `:( )`.

```julia
ex = :(a + b * 2)
println(ex)
println(ex.head, " ", ex.args[1])
println(ex.args[3])

a, b = 1, 5
println(eval(ex))
```

Output:
```text
a + b * 2
call +
b * 2
11
```

An `Expr` has a `head`, here a call, and `args`, here the function `+` and its two arguments. The second argument is itself an expression. `eval` runs it at the top level. You will rarely call `eval` in normal programs, because it is slow and hides what happens.

### Write a macro

```julia
macro check(expr)
    text = string(expr)
    return quote
        if $(esc(expr))
            println("ok: ", $text)
        else
            println("FAILED: ", $text)
        end
    end
end

x = 5
@check x > 3
@check x * 2 == 11
```

Output:
```text
ok: x > 3
FAILED: x * 2 == 11
```

A function could not do this, since it would receive only `true` or `false`. The macro sees the code `x > 3`, turns it into a text, and also puts it into the result. `quote ... end` builds a block of code, and `$` inserts a value into it.

`esc` is important. Julia renames variables inside a macro's result, so that they cannot clash with yours. This is **macro hygiene**. The code that the user passed must keep the user's names, and `esc` says so. If you forget it, `x` would be looked up in the module of the macro.

`@macroexpand @check x > 3` shows the code that the macro produced. It is the best tool to debug one.

### Useful macros

| Macro | Does |
|---|---|
| `@show x` | prints the code and the value, `x = 5` |
| `@assert x > 0` | stops with an error if false |
| `@time f(x)` | time, allocations and compile share |
| `@info`, `@warn`, `@debug` | log messages with values |
| `@view`, `@views` | slices without copies |
| `@inline`, `@inbounds`, `@simd` | hints for the compiler |
| `@which f(x)`, `@edit f(x)` | find the method, open its source |

> Write a macro only when a function cannot do the job: to see the code itself, to delay it, or to create definitions. Functions are easier to read, test and combine.

### Call C

Calling a C function needs no extra tool. You give the argument types and the return type.

```julia
n = @ccall strlen("hello"::Cstring)::Csize_t
println(Int(n))
```

Output:
```text
5
```

The types must match the C declaration exactly. If they do not, the program can crash, because nothing checks them. `Cint`, `Cdouble` and `Ptr{Cdouble}` are the names for common types. For a library of your own, write its name before the function: `@ccall "libmodel".step(x::Cdouble)::Cdouble`. An array passes as a pointer to its first element. Remember that C code counts from 0 and stores matrices by row.

### Call Python and R

The package `PythonCall` loads Python libraries, and its partner `juliacall` lets Python call Julia. `RCall` does the same for R.

```julia
using PythonCall

np = pyimport("numpy")
values = pyconvert(Vector{Float64}, np.linspace(0, 1, 5))
```

This makes it possible to move one slow function of a Python project to Julia first. Convert values once at the border, and not inside a loop.

### Ship a program

A Julia script needs Julia and its packages on the target computer. For a server, a container with a project folder and precompiled packages is the normal way. The package `PackageCompiler` builds a **system image** with your packages already compiled, which removes most of the waiting at the start, or a folder with a program that runs without a separate installation. Such programs are large, because they contain the runtime.

### Exercise

Write a macro `@repeat n code` that runs the code n times. `@repeat 3 print("ab ")` prints `ab ab ab `.

### Solution

```julia
macro repeat(n, code)
    return quote
        for _ in 1:$(esc(n))
            $(esc(code))
        end
    end
end

@repeat 3 print("ab ")
println()
```

Output:
```text
ab ab ab
```

Both arguments are escaped, since both come from the user. A function that takes a do block, such as `repeat_it(3) do ... end`, would work too and would be the better choice in a real program.

### Key points

- A macro receives code and returns code, before the program runs.
- `quote` builds code, `$` inserts into it, and `esc` keeps the names of the caller.
- Use `@macroexpand` to see what a macro produces.
- `@ccall` calls C directly, and wrong types there can crash the program.

### Questions

Question: What is the difference between a function and a macro?
Answer: A function gets values while the program runs. A macro gets the unevaluated code when the code is read, and returns new code that is then compiled. So a macro can see variable names, change when code runs, or not run it at all.

Question: What does esc do in a macro?
Answer: It marks an expression as belonging to the caller, so its names are not renamed and are looked up at the place of the call. Without it, hygiene makes Julia resolve them in the module of the macro, and the caller's variables are not found.

Question: How would you bring Julia into an existing Python project?
Answer: Measure and choose one slow, self-contained function. Write it in Julia, call it with juliacall, and compare results on test data. Pass whole arrays, so that the cost of crossing the border is paid once and not per element.

## Project: measure how a cup cools down
You will build a small analysis that uses most of the course: structs, dispatch, file input, a least squares fit and tests. A sensor in a cup of tea gives a temperature every five minutes. The question is how fast the tea cools, and when it reaches 40 degrees.

### The model

A warm object loses heat in proportion to the difference from the room. That gives this formula: temperature = room + (start - room) * exp(-rate * time). The room is 20 degrees and known. `start` and `rate` have to be found from the data.

If you subtract the room and take the logarithm, the curve becomes a straight line: log(temperature - room) = log(start - room) - rate * time. A line can be fitted with the backslash, as in the lesson on linear algebra.

### Types and formula

```julia
struct Cooling{T<:Real}
    room::T
    start::T
    rate::T
end

temperature(c::Cooling, t) = c.room + (c.start - c.room) * exp(-c.rate * t)
time_until(c::Cooling, goal) = log((c.start - c.room) / (goal - c.room)) / c.rate

tea = Cooling(20.0, 90.0, 0.05)
println(temperature(tea, 0))
println(round(temperature(tea, 10), digits = 1))
println(round(time_until(tea, 40.0), digits = 1))
```

Output:
```text
90.0
62.5
25.1
```

The struct holds the numbers that belong together, and two short methods use them. You can call `temperature.(Ref(tea), 0:5:20)` for many times at once. `Ref` tells the broadcast to treat the struct as a single value.

### Read and fit

```julia
struct Cooling{T<:Real}
    room::T
    start::T
    rate::T
end

function read_readings(io)
    minutes, degrees = Float64[], Float64[]
    for line in eachline(io)
        parts = split(line, ",")
        length(parts) == 2 || continue
        t, d = tryparse.(Float64, parts)
        (isnothing(t) || isnothing(d)) && continue
        push!(minutes, t)
        push!(degrees, d)
    end
    return minutes, degrees
end

function fit_cooling(minutes, degrees, room)
    all(>(room), degrees) || throw(ArgumentError("reading at or below room"))
    X = [ones(length(minutes)) minutes]
    offset, slope = X \ log.(degrees .- room)
    return Cooling(room, room + exp(offset), -slope)
end

text = "minute,degrees\n0,90.0\n5,74.5\n10,62.5\n15,53.0\n20,45.7\n"
minutes, degrees = read_readings(IOBuffer(text))
cup = fit_cooling(minutes, degrees, 20.0)
println(length(minutes), " readings")
println("start ", round(cup.start, digits = 1))
println("rate  ", round(cup.rate, digits = 4))
```

Output:
```text
5 readings
start 90.0
rate  0.0501
```

`IOBuffer(text)` behaves like an open file, so the function can be tried without one. The header line is skipped, since its parts are not numbers. The check in `fit_cooling` matters: the logarithm of a negative number would throw a `DomainError` with a message that says nothing about the sensor.

### Judge the fit

A fit always gives numbers, even for data that does not follow the model. Compare the model with each reading. Here the largest difference is about 0.07 degrees, which is close to the precision of the sensor, so the model is good. If the differences were first positive, then negative, then positive again, the curve would have the wrong shape. With `Plots`, `scatter(minutes, degrees)` and `plot!(t -> temperature(cup, t))` show the points and the curve together.

The logarithm gives the readings near room temperature more weight than they deserve, because a small error there becomes a large error in the logarithm. For noisy data, use this result as a first guess and improve it with a nonlinear fit from a package such as `LsqFit`.

### Test it

```julia
@testset "cooling" begin
    known = Cooling(20.0, 80.0, 0.1)
    times = collect(0.0:5.0:30.0)
    fitted = fit_cooling(times, temperature.(Ref(known), times), 20.0)
    @test fitted.start ≈ 80.0
    @test fitted.rate ≈ 0.1
    @test temperature(known, time_until(known, 50.0)) ≈ 50.0
    @test_throws ArgumentError fit_cooling([0.0], [15.0], 20.0)
end
```

The most valuable test creates data from known values and checks that the fit finds them again. The third test runs two functions that are the inverse of each other.

### Exercise

Add a function `largest_gap(cup, minutes, degrees)` that returns the largest absolute difference between the model and the readings. Try it with the model `Cooling(20.0, 90.0, 0.05)` and the readings 90.0 at minute 0 and 74.0 at minute 5.

### Solution

```julia
struct Cooling{T<:Real}
    room::T
    start::T
    rate::T
end
temperature(c::Cooling, t) = c.room + (c.start - c.room) * exp(-c.rate * t)

function largest_gap(cup, minutes, degrees)
    return maximum(abs.(temperature.(Ref(cup), minutes) .- degrees))
end

cup = Cooling(20.0, 90.0, 0.05)
println(round(largest_gap(cup, [0, 5], [90.0, 74.0]), digits = 2))
```

Output:
```text
0.52
```

At minute 5 the model gives 74.52 degrees.

### Key points

- Turn a curve into a straight line when you can, and fit it with the backslash.
- Take an `IO` object in reading functions, so that tests need no files.
- Test a fit with data made from known values.
- Look at the differences between model and data before you trust the result.

### Questions

Question: How do you test a function that estimates parameters from data?
Answer: I create data from known parameters, run the estimate, and check that it returns them within a tolerance. Then I add noise with a fixed seed and check that the error stays reasonable. I also test bad input, such as too few points.

Question: Why did the program check that all readings are above room temperature?
Answer: The fit takes the logarithm of the difference to the room. It is undefined for zero or negative values, and Julia would throw a DomainError deep inside. An early check gives a message that names the real problem.

Question: What does Ref do in temperature.(Ref(cup), minutes)?
Answer: Broadcasting tries to loop over every argument. Ref wraps the struct so that it counts as one value and is reused for each element of minutes. Without it, Julia would try to iterate over the struct and fail.
