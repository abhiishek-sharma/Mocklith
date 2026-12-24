---
title: In depth
level: advanced
---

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

### Key points

- The compiler may assume that a changed argument does not overlap the others, so it can reorder or vectorize the work.

### Questions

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

### Key points

- A starting value in the declaration makes the variable keep its value between calls, so it is not reset to zero.

### Questions

Question: A Fortran subroutine works on the first call and gives a wrong total on the second. Its counter is declared as integer :: n = 0. Why?
Answer: A starting value in the declaration makes the variable keep its value between calls, so it is not reset to zero. Declare it without a value and set it in a separate statement.
