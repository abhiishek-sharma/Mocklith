---
title: Interview preparation
level: advanced
---

## Julia interview questions and scenarios
Few interviews are only about Julia. It appears in roles for simulation, finance, energy, research software and optimization. Interviewers want to know three things: whether you understand why Julia is fast, whether you can design with dispatch, and whether you know when not to use it.

### How the topic is asked

1. **Concepts.** Explain multiple dispatch, type stability, broadcasting and environments, each in two sentences and with an example.
2. **Reading code.** You see a slow function and name the reasons.
3. **Live coding.** You write a small numeric function, test it, and then make it use less memory.
4. **Judgment.** You explain a choice of language, package or method.

### Predict the output

Cover the result and work it out line by line.

```julia
a = [1, 2, 3]
b = a[1:2]
b[1] = 99
println(a[1])

c = a
c .+= 1
println(a)

c = c .+ 1
println(a, " ", c)

row = fill(Int[], 2)
push!(row[1], 7)
println(row)

println(div(-7, 2), " ", fld(-7, 2), " ", -7 % 2, " ", mod(-7, 2))
println(1 == 1.0, " ", 1 === 1.0, " ", isequal(NaN, NaN), " ", NaN == NaN)
println(typeof([1, 2.5]), " ", typeof((1, 2.5)))
```

Output:
```text
1
[2, 3, 4]
[2, 3, 4] [3, 4, 5]
[[7], [7]]
-3 -4 -1 1
true false true false
Vector{Float64} Tuple{Int64, Float64}
```

- A slice is a copy, so `b[1] = 99` leaves `a` alone.
- `c .+= 1` changes the shared array in place. `c = c .+ 1` makes a new array and moves only the name `c`.
- `fill` puts one and the same inner array into both places.
- `div` cuts toward zero, and `fld` rounds down. `%` belongs to `div`, and `mod` to `fld`.
- An array converts its elements to one common type. A tuple keeps the type of each part.

### Pairs that are easy to confuse

| Pair | Difference |
|---|---|
| `=` and `.=` on an array | moves the name, writes into the array |
| `copy` and `deepcopy` | outer array only, everything inside too |
| `nothing` and `missing` | no result, unknown value that spreads |
| `using` and `import` | brings exported names, brings the module name |
| abstract and concrete type | groups types, has real values |
| `@async` and `@spawn` | shares one thread, may use any thread |
| `Vector{Real}` and `Vector{<:Real}` | exactly that type, a vector of any real type |

### Scenario: a simulation is slow

"A colleague's Julia model takes ten minutes. They heard that Julia is as fast as C. What do you do?"

Start with a measurement: run it twice, so that compilation does not count, and use the profiler to find the function that takes the time. Then read that function for the usual causes: a global variable without `const`, struct fields without a concrete type, a container of `Any`, slices in the inner loop, a loop that walks along rows. `@code_warntype` confirms the type problems, and `@btime` shows the allocations. Fix one cause at a time and measure after each. Keep a test that compares the results, so that the fast version stays correct. Only then think about threads. Mention that ten minutes may also come from the method: a better solver can beat any tuning.

### Scenario: design an extensible price library

"We have many kinds of contracts and several pricing methods. New ones come every month." This is made for multiple dispatch. Define `abstract type Contract end` and `abstract type PricingMethod end`, with a struct for each kind. Then `price(contract, method)` gets one method per useful combination, and a general one, such as simulation, for the rest. A new contract is a new struct with a few methods, and no old file changes. Point out the risks too: possible ambiguities, and a missing combination that is noticed only in use. A test that loops over all pairs covers both.

### Scenario: Julia or Python?

Give both sides. Python has more people, more libraries and quicker start-up, and its numeric packages already run compiled code. Julia is better when the slow part is your own algorithm: loops that cannot be written as whole array operations, custom number types, or models with many small steps. In Julia the same language serves for the draft and for the fast version. The costs are the wait for compilation, a smaller community, and larger deployed programs. A mixed solution is often the best start: keep the Python application and move one slow function to Julia.

### Before the interview

- Write one function from memory in three versions: plain, type stable, without allocations. Practice saying what changed.
- Prepare one project with a number in it: how long it took before and after.
- Know the names of the main packages in the field of the company.
- Have an example of a wrong result that you found, and how a test now prevents it.

### Exercise

Write `running_max!(out, x)` that fills `out` with the largest value seen so far. It must work for any real type and make no new arrays. For `[3, 1, 4, 1, 5]` the result is `[3, 3, 4, 4, 5]`.

### Solution

```julia
function running_max!(out::AbstractVector, x::AbstractVector)
    axes(out) == axes(x) || throw(DimensionMismatch("sizes differ"))
    isempty(x) && return out
    best = first(x)
    for i in eachindex(out, x)
        best = max(best, x[i])
        out[i] = best
    end
    return out
end

data = [3, 1, 4, 1, 5]
println(running_max!(similar(data), data))
println(running_max!(zeros(2), [1.5, 0.5]))
```

Output:
```text
[3, 3, 4, 4, 5]
[1.5, 1.5]
```

`best` starts with the first element, so it has the right type from the beginning, and negative values work. Say that the library already has this: `accumulate(max, x)`, or `accumulate!(max, out, x)`. Interviewers like to hear that you know it.

### Key points

- Explain the speed of Julia by type inference and compiled versions per argument type, not by "it is compiled".
- For slow code, check in this order: globals, abstract types, allocations, memory order, method.
- Show that you know the limits: start-up time, community size, program size.
- State the types, the edge cases and the ready-made function when you code live.

### Questions

Question: Explain in two sentences why Julia can be as fast as C.
Answer: Julia compiles a separate version of each function for the concrete types of its arguments, and infers the types of all variables in it. When that succeeds, the result is the same kind of machine code that a C compiler produces, without checks of types at run time.

Question: What is the difference between x = x .+ 1 and x .+= 1?
Answer: The first makes a new array and points the name x at it, so other names for the old array see no change. The second writes into the existing array, so everyone who shares it sees the change, and no memory is allocated.

Question: You get a MethodError that says a method is ambiguous. What do you do?
Answer: Two methods fit the call and neither is more specific. I add a method for exactly that combination of types, or loosen one of the existing ones. Aqua, a package for checks, can find ambiguities in tests before users do.

Question: What are the weak points of Julia that you would tell a manager?
Answer: The first call of a function waits for the compiler, although stored compiled code has reduced this. There are fewer developers and libraries than for Python. Building a small program to hand out is harder, because the runtime comes with it.

Question: How do you make sure that a faster version of an algorithm is still correct?
Answer: I keep the simple version as a reference and compare both on random inputs with a fixed seed, using a tolerance for floats. I add cases with known exact answers and edge cases such as empty input. These tests run automatically with each change.
