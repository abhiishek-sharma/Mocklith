---
title: Going further
level: intermediate
---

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

### Key points

- The compiler sees the procedure's interface and checks the number, type and shape of the arguments at each call.

### Questions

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

### Key points

- A local allocatable array is freed for you when the procedure ends, while a pointer can leak.

### Questions

Question: Why should you prefer an allocatable array to a pointer array for normal data?
Answer: A local allocatable array is freed for you when the procedure ends, while a pointer can leak. The compiler can also optimize it better, because it does not have to assume that it overlaps other data.
