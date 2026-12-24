---
title: Going further
level: intermediate
---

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

### Key points

- A field of type Real can hold any number, so each use needs a pointer and a type check at run time.

### Questions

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

### Key points

- Project.toml lists the packages you chose and the versions you allow.

### Questions

Question: What is the difference between Project.toml and Manifest.toml?
Answer: Project.toml lists the packages you chose and the versions you allow. Manifest.toml records the exact versions of everything that was installed, so another person can recreate the same setup.
