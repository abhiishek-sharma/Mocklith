---
title: Going further
level: intermediate
---

## Choosing an apply function
The apply family runs a function on each element of a vector or list. `lapply` always returns a list. `sapply` tries to simplify the result to a vector or matrix, so its type depends on the data. With an empty input it returns an empty list, and code that worked for months then breaks. `vapply` makes you state the type and length of each result and stops with an error if one does not match, so it is the safer choice in scripts and packages. A `for` loop is fine too, above all when each step depends on the one before. The apply functions are mainly clearer, not much faster.

```r
words <- c("tea", "coffee")
print(vapply(words, nchar, integer(1), USE.NAMES = FALSE))

print(class(sapply(list(), nchar)))
print(class(vapply(list(), nchar, integer(1))))

result <- tryCatch(
  vapply(list("a", 1), function(v) v, character(1)),
  error = function(e) "wrong type"
)
print(result)
```

Output:
```text
[1] 3 6
[1] "list"
[1] "integer"
[1] "wrong type"
```

### Key points

- sapply guesses the type of its result from the data, so an empty or unusual input can return a list instead of a vector.

### Questions

Question: Why is vapply safer than sapply in code that runs without anyone watching?
Answer: sapply guesses the type of its result from the data, so an empty or unusual input can return a list instead of a vector. vapply always returns the type you state, or it stops with a clear error.

## Factors store categories
A factor is a vector for categories. R stores each value as a whole number and keeps a list of names, called the levels. Models and plots use the order of the levels, and by default that order is alphabetical, so set it yourself when it has a meaning, such as low, medium, high. The best known trap is turning a factor of numbers back into numbers. `as.numeric(f)` gives the internal codes and not the values you see. Go through text first with `as.numeric(as.character(f))`. Since R 4.0, `data.frame` leaves text as text and no longer turns it into factors by default.

```r
f <- factor(c("10", "20", "10"))
print(as.numeric(f))
print(as.numeric(as.character(f)))

size <- factor(c("low", "high", "low"), levels = c("low", "medium", "high"))
print(paste(levels(size), collapse = ", "))
print(as.integer(size))
print(sum(size == "medium"))
```

Output:
```text
[1] 1 2 1
[1] 10 20 10
[1] "low, medium, high"
[1] 1 3 1
[1] 0
```

### Key points

- A factor stores codes that point at its levels, and as.numeric returned those codes.

### Questions

Question: You convert a factor with the values 10 and 20 to numbers and get 1 and 2. What happened?
Answer: A factor stores codes that point at its levels, and as.numeric returned those codes. Convert the factor to text first and then to numbers.

## Functions, scope and lazy arguments
In R you can pass functions around like other values. A function looks up a name in its own body first and then in the place where the function was defined, not where it was called. Arguments are lazy: R works one out only when the body first uses it. That is why a default can refer to another argument, and why an error in an argument may never appear. Assigning inside a function changes only a local copy. To make functions that remember a value, return a function from a function. Call `force()` on the value first, so it is fixed at once and not at some later time.

```r
scale_by <- function(x, factor = stop("factor is needed")) {
  if (length(x) == 0) return("nothing to do")
  x * factor
}
print(scale_by(numeric(0)))
print(scale_by(c(1, 2), 10))

make_adder <- function(n) {
  force(n)
  function(x) x + n
}
add_five <- make_adder(5)
print(add_five(1))
```

Output:
```text
[1] "nothing to do"
[1] 10 20
[1] 6
```

### Key points

- R works out an argument only when the body uses it for the first time.

### Questions

Question: A function is called with an argument that would cause an error, but no error appears. How can that be?
Answer: R works out an argument only when the body uses it for the first time. If the function returns before that, the argument is never evaluated and its error never happens.
