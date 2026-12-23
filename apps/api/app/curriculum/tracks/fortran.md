---
title: Fortran
group: languages
summary: Write and maintain fast numerical code for science and engineering.
aliases: Modern Fortran, Fortran 90, Fortran 77, gfortran
---

# Basic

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

Question: Two matrices are multiplied with the star operator and the answer is wrong. What is the likely reason?
Answer: The star operator multiplies element by element. The matrix product needs the matmul function or a library routine.

# Intermediate

## Modules check your calls
A module groups constants, types and procedures, and other code gets them with `use`. Its main benefit is safety. The compiler knows the interface of each procedure in the module, so it can check the number, type and shape of the arguments in every call. Old code calls separate procedures without an interface, and a wrong argument then gives strange numbers or a crash. Mark each argument with `intent(in)`, `intent(out)` or `intent(inout)`, so the compiler stops you from changing an input. Write `private` at the top and list only the public names. Use `only` in the `use` line, so a reader sees where each name comes from.

```fortran
module geometry
  implicit none
  private
  public :: area
contains
  pure function area(width, height) result(total)
    real, intent(in) :: width, height
    real :: total
    total = width * height
  end function area
end module geometry

program main
  use geometry, only: area
  implicit none
  print '(F4.1)', area(3.0, 4.5)
end program main
```

Output:
```text
13.5
```

Question: Why is it safer to put a procedure in a module than in a separate file with no interface?
Answer: The compiler sees the procedure's interface and checks the number, type and shape of the arguments at each call. Without it, a wrong argument is not found until the results are wrong or the program crashes.

## Allocatable arrays manage their memory
Use an `allocatable` array when you learn the size only while the program runs. `allocate` creates it, and `stat=` lets you handle a failure instead of stopping. A local allocatable array is freed when the procedure ends, unless it has the `save` attribute, so it does not leak. Assigning a whole array to it also changes its size to fit. Prefer it to a `pointer` array. A pointer can leak when you forget to free it, and the compiler must assume that it may overlap other data, which can slow loops. Adding one item at a time copies the whole array each time, so for many items grow in larger steps.

```fortran
program grow
  implicit none
  integer, allocatable :: values(:)
  integer :: code

  allocate(values(2), stat=code)
  if (code /= 0) stop 1

  values = [10, 20]
  values = [values, 30]
  print '(I0)', size(values)
  print '(I0)', sum(values)
end program grow
```

Output:
```text
3
60
```

Question: Why should you prefer an allocatable array to a pointer array for normal data?
Answer: A local allocatable array is freed for you when the procedure ends, while a pointer can leak. The compiler can also optimize it better, because it does not have to assume that it overlaps other data.

# Advanced

## Why Fortran loops run fast
Two rules explain most of the speed. First, arrays are stored column by column, so the first index should change fastest. Put it in the inner loop, and the program reads memory in order and uses the cache well. This is the opposite of C. Second, the compiler may assume that array arguments do not overlap when one of them is changed. It can then compute several elements at once with vector instructions, without extra checks. That is a promise you make as the programmer. If you pass the same array as both input and output, the code is not valid and may give wrong results with optimization on. Passing a section with gaps, such as one row, can also force a hidden copy into a temporary array.

```fortran
module matrix_ops
  implicit none
contains
  subroutine add(a, b, c)
    real, intent(in)  :: a(:, :), b(:, :)
    real, intent(out) :: c(:, :)
    integer :: i, j

    do j = 1, size(c, 2)
      do i = 1, size(c, 1)
        c(i, j) = a(i, j) + b(i, j)
      end do
    end do
  end subroutine add
end module matrix_ops
```

Question: A Fortran program gives wrong results only when optimization is on, and it passes one array as both input and output. What is going on?
Answer: The compiler may assume that a changed argument does not overlap the others, so it can reorder or vectorize the work. Passing the same array twice breaks that rule, and the result is then not defined.

## Working safely in old code
Many Fortran programs are decades old, with results that people trust. First build a set of test cases with known answers and an agreed tolerance, because changes in order or compiler can move the last digits. Then turn on warnings and bounds checking. Learn the old features. `COMMON` blocks share memory by position, so two files that declare them differently read the wrong data. Move them into modules. One rule surprises everybody: a local variable with a starting value in its declaration keeps its value between calls, as if you wrote `save`. It is set once, not on every call. This gives wrong totals on the second call and unsafe code with threads. Set the value in a separate statement instead.

```fortran
program legacy
  implicit none
  call visit()
  call visit()
contains
  subroutine visit()
    integer :: hits = 0
    hits = hits + 1
    print '(I0)', hits
  end subroutine visit
end program legacy
```

Output:
```text
1
2
```

Question: A Fortran subroutine works on the first call and gives a wrong total on the second. Its counter is declared as integer :: n = 0. Why?
Answer: A starting value in the declaration makes the variable keep its value between calls, so it is not reset to zero. Declare it without a value and set it in a separate statement.
