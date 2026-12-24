---
title: The basics
level: basic
---

## Declared types and implicit none
Old Fortran guesses the type of a variable from its first letter: names from `i` to `n` are integers and the others are real. A spelling mistake then creates a new variable without any error. Write `implicit none` at the top of every program and module, so each variable must be declared. Choose the precision of real numbers on purpose. A plain `real` usually has about 7 decimal digits, so define a kind for double precision and use it everywhere. Two traps follow. Dividing two integers drops the fraction, and a constant such as `0.1` has low precision unless you write `0.1_dp`.

```fortran
program average
  implicit none
  integer, parameter :: dp = kind(1.0d0)
  integer :: total, items

  total = 7
  items = 2
  print '(I0)', total / items
  print '(F4.2)', real(total, dp) / items
end program average
```

Output:
```text
3
3.50
```

### Key points

- It catches names that were never declared, such as a spelling mistake.

### Questions

Question: What kind of mistake does implicit none catch?
Answer: It catches names that were never declared, such as a spelling mistake. Without it, Fortran quietly creates a new variable and guesses its type from the first letter.

## Whole arrays in one statement
Arrays are the center of Fortran. They start at index 1 unless you choose other limits, and they can have several dimensions. You can add, multiply or compare whole arrays without a loop, and the work is done element by element. Functions such as `sum`, `maxval` and `count` reduce an array to one value. `where` changes only the elements that meet a condition. A section such as `a(2:5)` picks a part, and both ends are included. Note that `*` between two matrices multiplies element by element, so use `matmul` for the matrix product. By default an index outside the array is not checked. Turn on bounds checking while you test.

```fortran
program stock_levels
  implicit none
  integer :: stock(4) = [12, 0, 7, 0]

  print '(I0)', sum(stock)
  print '(I0)', count(stock == 0)

  where (stock == 0) stock = 5
  print '(I0)', sum(stock)
  print '(I0)', maxval(stock(2:4))
end program stock_levels
```

Output:
```text
19
2
29
7
```

### Key points

- The star operator multiplies element by element.

### Questions

Question: Two matrices are multiplied with the star operator and the answer is wrong. What is the likely reason?
Answer: The star operator multiplies element by element. The matrix product needs the matmul function or a library routine.
