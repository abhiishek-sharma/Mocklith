---
title: Speed, parallel work, old code and a project
level: advanced
---

## Why Fortran loops run fast
Fortran programs are fast for two reasons that are built into the language: the way arrays lie in memory, and what the compiler may assume about them. If you work with both, a simple loop reaches the speed of the machine. If you work against them, it can be ten times slower.

### Memory order

Arrays are stored column by column. So the first index should change fastest, and it belongs in the inner loop.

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

program main
  use matrix_ops, only: add
  implicit none
  real :: a(2, 2), b(2, 2), c(2, 2)
  a = reshape([1.0, 2.0, 3.0, 4.0], [2, 2])
  b = 10.0
  call add(a, b, c)
  print '(4F6.1)', c
end program main
```

Output:
```text
  11.0  12.0  13.0  14.0
```

The processor does not fetch single numbers from memory. It loads blocks of usually 64 bytes, eight doubles, into a fast store called the **cache**. Going down a column uses all eight. Going along a row uses one and then needs the next block. This is the opposite of C, where rows lie together. When you translate a C loop, swap the indexes or the loops.

Here `c = a + b` says the same in one statement, and the compiler chooses the order. Use whole-array statements where they are clear. Write loops when several things happen to each element, since one loop then goes through memory only once.

### Arguments do not overlap

The compiler may assume that array arguments do not overlap when one of them is changed. It can then compute several elements at once with **vector instructions**, without extra checks. In C, two pointers might refer to the same memory, so the compiler must be careful or be told.

In Fortran, it is a promise that you make as the programmer. If you pass the same array as both input and output, as in `call add(x, b, x)` with the routine above, the code is not valid. It may give wrong results with optimization on. Write a separate version for work in place, with one `intent(inout)` argument.

### Hidden copies

Passing a section with gaps, such as the row `a(3, :)`, to a routine that expects data without gaps makes the compiler create a temporary copy. An assumed-shape argument `x(:)` accepts gaps and needs none. The copy appears with old style arguments, `x(n)` or `x(*)`, and with C routines. The option `-Warray-temporaries` reports such places. If your routine needs data without gaps, declare the argument `contiguous`.

### What slows a loop down

| In the inner loop | Better |
|---|---|
| `if` that does not depend on the loop | move it outside, with two loops |
| division by the same value | multiply by its inverse, calculated once |
| calls to small procedures in other files | same module, or link-time optimization `-flto` |
| input and output | collect values and write after the loop |
| `allocate` | allocate once before the loop |
| `x**0.5` | `sqrt(x)` |

### Compiler options

`-O2` is a safe default. `-O3` optimizes loops more. `-march=native` uses all instructions of your processor, but the program may then not start on an older one. `-ffast-math` lets the compiler change the order of additions and assume that there are no `NaN` values. That can change results, so use it only after tests, and never where you test for `NaN`.

### Do not write what exists

A triple loop for a matrix product is a good exercise and a bad program. The libraries **BLAS** and **LAPACK** contain matrix products, linear solvers and eigenvalues, tuned for each processor. The difference for large matrices can be a factor of ten or more. A call looks old, but it is worth it:

```fortran
call dgesv(n, 1, a, n, pivots, b, n, info)
if (info /= 0) error stop 'matrix is singular'
```

`dgesv` solves A x = b in double precision and puts the answer into `b`. You link with `-llapack -lblas`.

### Measure

Call `system_clock` before and after a part, or use a profiler such as `perf` or `gprof`. Compile the timed version with optimization, use a realistic size, and use the result, or the compiler may remove the whole loop.

### Exercise

This loop is slow for large n. Name two reasons and write a better version.

```fortran
do i = 1, n
  do j = 1, n
    b(i, j) = a(i, j) / sum(w)
  end do
end do
```

### Solution

```fortran
program scaled
  implicit none
  real :: a(2, 3), b(2, 3), w(2) = [1.0, 3.0]
  a = 8.0
  b = a * (1.0 / sum(w))
  print '(6F5.1)', b
end program scaled
```

Output:
```text
  2.0  2.0  2.0  2.0  2.0  2.0
```

The inner loop ran along rows, and `sum(w)` was calculated again for every element. The new version calculates it once and leaves the order to the compiler. Multiplying by the inverse can differ from a division in the last digit.

### Key points

- Put the first index in the inner loop.
- Arguments that are changed must not overlap others.
- Sections with gaps can cause hidden copies.
- Use BLAS and LAPACK for matrix work, and measure with optimization on.

### Questions

Question: A Fortran program gives wrong results only when optimization is on, and it passes one array as both input and output. What is going on?
Answer: The compiler may assume that a changed argument does not overlap the others, so it can reorder or vectorize the work. Passing the same array twice breaks that rule, and the result is then not defined.

Question: You translate a C routine for matrices to Fortran and it runs slowly. Why?
Answer: C stores matrices by row and Fortran by column. The translated loops go along rows and jump through memory. Exchanging the loops, or the order of the indexes, makes the access follow memory again.

Question: What does -ffast-math do, and when is it dangerous?
Answer: It allows changes that are correct for real numbers but not for rounded ones, such as another order of additions, and it assumes that no NaN or infinity occurs. Results can change, and tests for NaN may be removed. I use it only if the validation tests still pass.

## Parallel programs with OpenMP, MPI and coarrays
One core is not enough for a weather model. Modern machines have many cores, and a cluster has many machines. There are three common ways to use them from Fortran, and they fit different kinds of hardware.

| Method | Memory | Runs on | Effort |
|---|---|---|---|
| OpenMP | shared by all threads | one machine | small, line by line |
| MPI | separate for each process | many machines | large, you send data yourself |
| Coarrays | separate, with syntax to read others | many machines | medium, part of the language |

### OpenMP

You mark loops with comments that start with `!$omp`. A compiler without OpenMP ignores them, so the same file also works on one core.

```fortran
program parallel_sum
  implicit none
  integer :: i, total

  total = 0
  !$omp parallel do reduction(+:total)
  do i = 1, 1000
    total = total + i
  end do
  !$omp end parallel do
  print '(I0)', total
end program parallel_sum
```

Output:
```text
500500
```

Compile with `gfortran -fopenmp sum.f90`. The variable `OMP_NUM_THREADS=4` sets the number of threads. The steps of the loop are divided among them.

Variables are **shared** by default, except loop variables. Without `reduction`, all threads would change `total` at the same time, and additions would be lost. This is a **race condition**. `reduction(+:total)` gives each thread its own sum and adds them at the end. A variable that is used as a temporary value inside the loop must be `private`:

```fortran
!$omp parallel do default(none) shared(x, y, n) private(i, d)
do i = 1, n
  d = x(i) - 1.0
  y(i) = d * d
end do
!$omp end parallel do
```

`default(none)` forces you to state for each variable whether it is shared or private. This finds the most frequent error before the program runs.

A loop can be made parallel only if no step needs the result of another. `x(i) = x(i-1) + 1` cannot. If the steps take different time, add `schedule(dynamic)`, so that free threads take the next piece of work.

Starting threads costs some microseconds, so make the outer loop parallel and not a short inner one.

### Do concurrent

`do concurrent` is part of the standard. It states that the steps may run in any order:

```fortran
program scale_add
  implicit none
  integer :: i
  real :: x(4) = [1.0, 2.0, 3.0, 4.0], y(4) = 1.0

  do concurrent (i = 1:4)
    y(i) = 2.0 * x(i) + y(i)
  end do
  print '(4F6.1)', y
end program scale_add
```

Output:
```text
   3.0   5.0   7.0   9.0
```

The compiler may use vector instructions, threads or, with some compilers, a graphics card. It does not have to. Your promise is that no step reads what another one writes.

### MPI

With **MPI**, you start many copies of the program. Each has a number, its **rank**, and its own memory. They exchange data by messages.

```fortran
use mpi_f08
integer :: rank, count
real :: part, whole

call MPI_Init()
call MPI_Comm_rank(MPI_COMM_WORLD, rank)
call MPI_Comm_size(MPI_COMM_WORLD, count)
part = work_for(rank, count)
call MPI_Reduce(part, whole, 1, MPI_REAL, MPI_SUM, 0, MPI_COMM_WORLD)
if (rank == 0) print *, whole
call MPI_Finalize()
```

Compile with `mpifort` and start with `mpirun -n 8 ./model`. `MPI_Reduce` adds the parts and gives the sum to rank 0.

For a grid, each process owns a block and keeps a copy of its neighbors' border, the **halo**. In every time step it sends its border and receives the halo. If two processes both wait to send first, they block each other for ever. This is a **deadlock**. `MPI_Sendrecv` or the calls that do not wait, `MPI_Isend` and `MPI_Irecv`, avoid it.

### Coarrays

Coarrays bring the same idea into the language. Copies of the program are called **images**. A variable declared with square brackets can be read from other images.

```fortran
real :: part[*]
integer :: i
part = work_for(this_image())
sync all
if (this_image() == 1) then
  do i = 2, num_images()
    part = part + part[i]
  end do
end if
```

`part[i]` is the value on image i. `sync all` waits until every image has arrived, so the values are ready.

### How much faster?

If 5 percent of the run time cannot be made parallel, the program can never be more than 20 times faster, however many cores you use. This is **Amdahl's law**. So find the serial part, often input and output, before you buy more cores. Measure with 1, 2, 4 and 8 cores and compare.

Results may differ in the last digits when the number of threads changes, since the order of the additions changes. Decide on a tolerance and test with it.

### Exercise

Calculate the average of 1.0, 2.0, ..., 100.0 with an OpenMP loop. Make sure that the result is right with any number of threads.

### Solution

```fortran
program parallel_mean
  implicit none
  integer :: i
  real :: x(100), total

  x = [(real(i), i = 1, 100)]
  total = 0.0
  !$omp parallel do reduction(+:total)
  do i = 1, size(x)
    total = total + x(i)
  end do
  !$omp end parallel do
  print '(F6.2)', total / size(x)
end program parallel_mean
```

Output:
```text
 50.50
```

The division happens after the parallel part, when only one thread is running.

### Key points

- OpenMP shares memory on one machine, MPI sends messages between processes.
- Sums need `reduction`, and temporary values need `private`.
- Use `default(none)`, so that every variable gets a decision.
- The serial part limits the gain, and more cores do not change that.

### Questions

Question: Your OpenMP program gives another sum on each run. What is the first thing to check?
Answer: Whether several threads change one shared variable without protection. A sum needs a reduction clause, and temporary variables must be private. default(none) makes the compiler list all variables that need a decision.

Question: When do you choose MPI rather than OpenMP?
Answer: When the problem needs more memory or cores than one machine has, because MPI processes can run on many machines. Large models often use both: MPI between machines and OpenMP inside each one.

Question: What is a deadlock in MPI, and how do you avoid it?
Answer: Two processes wait for each other, for example both send a large message before either receives. I use MPI_Sendrecv, or start non-blocking receives and sends and then wait for all of them.

Question: What does Amdahl's law tell you?
Answer: The part of the run time that stays serial limits the speedup. With 10 percent serial time the limit is a factor of 10, with any number of cores. So reducing the serial part can be worth more than adding hardware.

## Work safely in old code
Many Fortran programs are decades old, with results that people trust. Your first job may be to add a feature to 50,000 lines from 1985. The goal is to understand and improve the code without changing what it calculates.

### First build a safety net

1. Get the program to compile with a current compiler and write down the options. Old code may need `-std=legacy`.
2. Collect a set of test cases with known answers, including unusual ones.
3. Agree on a tolerance, because changes in order or compiler can move the last digits.
4. Write a script that runs all cases and compares the numbers.

Only then change something, in small steps, with a test run and a commit after each. Never mix a change of style with a change of the calculation.

### Read fixed form

```text
C     SUM OF THE POSITIVE ELEMENTS
      SUBROUTINE POSSUM(X, N, S)
      DIMENSION X(N)
      S = 0.0
      DO 10 I = 1, N
      IF (X(I) .LE. 0.0) GO TO 10
      S = S + X(I)
   10 CONTINUE
      RETURN
      END
```

- A `C` in column 1 marks a comment.
- Columns 1 to 5 hold a **label**, a number that `GO TO` can jump to.
- Any character in column 6 continues the line above.
- Statements stand in columns 7 to 72. **Everything after column 72 is ignored**, and a long line can lose its end without an error.
- No variable is declared here. `S` and `X` are real, `I` and `N` are integers, by their first letters.

The modern version is one line in a module: `s = sum(x, mask=x > 0.0)`.

### Old features and their replacements

| Old | Problem | Replace with |
|---|---|---|
| `COMMON /A/ X, Y` | shares memory by position | module variables or arguments |
| `EQUIVALENCE` | two names for one place | separate variables, `transfer` |
| `GO TO`, numbered loops | hard to follow | `do`, `exit`, `cycle`, `if` |
| `DATA`, `BLOCK DATA` | values set far away | initial values in a module |
| `X(*)`, `X(1)` as argument | no size check | `x(:)` in a module |
| `REAL*8` | not standard | `real(dp)` |
| `ENTRY` | several starts of one routine | separate procedures |

**COMMON** blocks share memory by position. If one file declares `COMMON /A/ N, X(10)` and another `COMMON /A/ X(10), N`, both compile, and the second reads the wrong data. Move the variables into a module, delete the block, and let the compiler find every place that used it.

### The hidden save

One rule surprises everybody. A local variable with a starting value in its declaration keeps its value between calls, as if you wrote `save`.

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

It is set once, not on every call. In most languages the output would be 1 and 1. This gives wrong totals on the second call, and it is unsafe with threads. Set the value in a separate statement: `integer :: hits`, then `hits = 0`.

The opposite happens too. Very old programs expect that local variables keep their values without `save`, because old compilers happened to do that. They fail with a new compiler. `-fno-automatic` restores the old behavior while you search for the places.

### Modernize step by step

1. Add `implicit none` to one routine, and declare what the compiler complains about. This alone often finds real errors.
2. Put the routine into a module and add intents. The compiler now checks its calls and usually finds a few wrong ones.
3. Replace `COMMON` blocks by modules.
4. Replace jumps by structured loops, if you have to work on the routine anyway.
5. Replace homemade solvers with LAPACK, after comparing the results.

Leave alone what works, is tested and never changes. A wrapper module with a clean interface around an old routine is often the best price for the effort.

### When results differ

A new compiler gives results that differ in the sixth digit. Is it an error? Compile without optimization and with all checks. If a check stops the program, you found a real bug. If the result is then equal to the old one, the order of operations is the cause. Look for variables that were never set, using `-finit-real=snan` with `-ffpe-trap=invalid`, or the tool `valgrind`. An unset variable was zero by luck in the old program.

### Exercise

Rewrite the subroutine `POSSUM` as a modern function in a module, and test it with -1.0, 2.0 and 3.5.

### Solution

```fortran
module sums
  implicit none
  private
  public :: positive_sum
contains
  pure function positive_sum(x) result(total)
    real, intent(in) :: x(:)
    real :: total
    total = sum(x, mask=x > 0.0)
  end function positive_sum
end module sums

program main
  use sums, only: positive_sum
  implicit none
  print '(F4.1)', positive_sum([-1.0, 2.0, 3.5])
end program main
```

Output:
```text
 5.5
```

The size argument is gone, because the array brings its size with it. Old callers can keep a small `POSSUM` that calls the new function.

### Key points

- Tests with a tolerance come before the first change.
- In fixed form, text after column 72 is ignored.
- `COMMON` shares by position, so two different declarations read wrong data.
- A starting value in a declaration means `save`.
- `implicit none` and modules find old errors by themselves.

### Questions

Question: A Fortran subroutine works on the first call and gives a wrong total on the second. Its counter is declared as integer :: n = 0. Why?
Answer: A starting value in the declaration makes the variable keep its value between calls, so it is not reset to zero. Declare it without a value and set it in a separate statement.

Question: What are the first steps when you take over a large old Fortran program?
Answer: I make it build with a current compiler and warnings, collect reference cases with accepted results, and automate the comparison with a tolerance. Then I add implicit none and modules routine by routine, with a test run after each change.

Question: Why are COMMON blocks dangerous?
Answer: They share memory by position and not by name. If two files declare the block differently, both compile and one reads the wrong values. Any routine can also change the data, so it is hard to see where a value comes from.

Question: The same program gives slightly different results with a new compiler. How do you judge that?
Answer: I check whether the differences are inside the agreed tolerance. Then I compile with all checks and trap invalid operations, to rule out unset variables and wrong indexes. If those are clean, the cause is a different order of rounding, and the results are equally valid.

## Work with C, Python and build tools
A Fortran core rarely lives alone. It calls C libraries, Python scripts call it, and it consists of many files that must be compiled in the right order. All three have standard solutions.

### Call C from Fortran

The module `iso_c_binding` has kinds that match the types of C. An `interface` describes the C function.

```fortran
program call_c
  use, intrinsic :: iso_c_binding, only: c_int, c_double
  implicit none
  interface
    function c_abs(n) bind(c, name='abs') result(r)
      import :: c_int
      integer(c_int), value :: n
      integer(c_int) :: r
    end function c_abs
    function c_hypot(x, y) bind(c, name='hypot') result(r)
      import :: c_double
      real(c_double), value :: x, y
      real(c_double) :: r
    end function c_hypot
  end interface
  integer(c_int) :: n
  real(c_double) :: h

  n = c_abs(-5_c_int)
  h = c_hypot(3.0_c_double, 4.0_c_double)
  print '(I0, F6.1)', n, h
end program call_c
```

Output:
```text
5   5.0
```

`bind(c, name='abs')` says that this is the C function `abs`. `value` passes the number itself, as C does. Without it, Fortran passes an address, which fits C arguments that are pointers. An interface has its own scope, so `import` brings in the kind.

The compiler cannot check that your interface matches the C code. A wrong type gives wrong numbers or a crash.

### Call Fortran from C or Python

Add `bind(c)` to your own procedure. It then has a fixed name and can be called from any language that can call C.

```fortran
subroutine scale_values(x, n, factor) bind(c, name='scale_values')
  use, intrinsic :: iso_c_binding, only: c_int, c_double
  integer(c_int), value :: n
  real(c_double), value :: factor
  real(c_double), intent(inout) :: x(n)
  x = x * factor
end subroutine scale_values
```

In C, the declaration is `void scale_values(double *x, int n, double factor);`. Three things to remember: C counts from 0 and Fortran from 1, matrices are stored in the opposite order, and C texts end with a null character, while Fortran texts have a length.

For Python, the tool `f2py`, which comes with NumPy, builds a module directly from Fortran:

```bash
python -m numpy.f2py -c scale.f90 -m scale
```

It reads the intents: `intent(in)` arguments become inputs, and `intent(out)` arguments become return values. Create matrices in Python with `order='F'`, so that they need no copy.

### Build many files

A file that uses a module needs the `.mod` file that the compiler writes for it. So the module must be compiled first.

```bash
gfortran -O2 -c kinds.f90
gfortran -O2 -c solver.f90
gfortran -O2 main.f90 kinds.o solver.o -o model
```

`-c` compiles without linking and creates an object file. For more than three files, use a tool. A small Makefile looks like this:

```text
FFLAGS = -O2 -Wall

model: main.o solver.o kinds.o
	gfortran $(FFLAGS) $^ -o $@

%.o: %.f90
	gfortran $(FFLAGS) -c $<

solver.o: kinds.o
main.o: solver.o kinds.o
```

The last two lines say which modules must be ready first. CMake finds this order by itself.

The **Fortran package manager**, `fpm`, needs almost no setup. It expects the folders `src`, `app` and `test`, and a file `fpm.toml`:

```toml
name = "model"

[dependencies]
stdlib = "*"
```

`fpm build` compiles, `fpm run` starts the program, and `fpm test` runs the tests. It loads other packages, such as `stdlib`, a library with sorting, text functions and statistics that the language itself lacks.

### Common error messages

| Message | Usual cause |
|---|---|
| Cannot open module file 'x.mod' | the module was not compiled yet, or is in another folder (`-I`) |
| undefined reference to 'dgesv_' | a library is missing at linking, add `-llapack` |
| undefined reference to a module name | the object file was not given to the linker |
| module file created by a different version | delete old `.mod` files and build again |

The underscore in `dgesv_` is added by the compiler to the names of old style procedures. That is why C code calls such routines with the underscore.

### Exercise

Write the interface for the C function `double cbrt(double x)`, the cube root, and print the cube root of 27 with one decimal.

### Solution

```fortran
program cube_root
  use, intrinsic :: iso_c_binding, only: c_double
  implicit none
  interface
    function cbrt(x) bind(c, name='cbrt') result(r)
      import :: c_double
      real(c_double), value :: x
      real(c_double) :: r
    end function cbrt
  end interface
  real(c_double) :: root

  root = cbrt(27.0_c_double)
  print '(F4.1)', root
end program cube_root
```

Output:
```text
 3.0
```

### Key points

- Use `iso_c_binding` kinds, `bind(c)` and `value` to connect with C.
- Indexes, matrix order and the end of texts differ between C and Fortran.
- `f2py` turns Fortran procedures into a Python module, guided by the intents.
- Modules must be compiled before the files that use them. Let CMake or fpm find the order.

### Questions

Question: What does the value attribute do in an interface to a C function?
Answer: It passes a copy of the argument, as C expects for plain arguments. Without it, Fortran passes the address, which matches a pointer in C. Forgetting it is a frequent cause of crashes.

Question: How would you use an existing Fortran model from Python?
Answer: I wrap the routines I need in a module with clear intents and build a Python module with f2py, or give them bind(c) and use ctypes or cffi. I pass NumPy arrays in Fortran order with the right type, and test that the results equal those of the original program.

Question: The compiler says that it cannot open a .mod file. What does that mean?
Answer: A file uses a module whose interface file does not exist yet or lies in another folder. The module must be compiled first, and the include path must point to the .mod file. A build tool that knows Fortran handles the order.

## Debug and test numeric code
A Fortran program seldom says that it is wrong. It writes numbers, and they look like numbers. This lesson shows how to make errors loud, and how to prove that a routine is right.

### Let the compiler and the program check

| Option | Finds |
|---|---|
| `-Wall -Wextra` | unused variables, doubtful conversions |
| `-Wimplicit-interface` | calls without a checked interface |
| `-fcheck=all` | wrong indexes, bad pointers, wrong shapes |
| `-ffpe-trap=invalid,zero,overflow` | the first `NaN`, division by zero, overflow |
| `-finit-real=snan` | variables used before they are set |
| `-g -fbacktrace` | the line and the calls that led to it |

Build a debug version with all of them and an optimized version, and run the tests with both. A program that works only in one of them has a bug, usually an unset variable or a wrong index.

Do not ignore the kind of failure. A **segmentation fault** means access to memory that does not belong to the program: a wrong index, an array that is not allocated, a missing interface or a full stack. An endless loop often means that a `NaN` made a comparison false, because every comparison with `NaN` is false.

In the debugger `gdb`, `break solver.f90:42` stops at a line, `print x(1:5)` shows values, `bt` lists the calls, and `next` and `step` move on.

### Write tests

The language has no test tool of its own, but a few lines are enough.

```fortran
module checks
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  integer :: failed = 0
contains
  subroutine check(name, got, expected)
    character(len=*), intent(in) :: name
    real(dp), intent(in) :: got, expected
    if (abs(got - expected) <= 1.0e-12_dp) then
      print '(2A)', 'ok     ', name
    else
      failed = failed + 1
      print '(2A, 2ES12.4)', 'FAILED ', name, got, expected
    end if
  end subroutine check
end module checks

program test_area
  use checks
  implicit none
  real(dp), parameter :: line(3) = [0.0_dp, 1.0_dp, 2.0_dp]

  call check('constant', trapezoid([2.0_dp, 2.0_dp, 2.0_dp], 0.5_dp), 2.0_dp)
  call check('straight line', trapezoid(line, 1.0_dp), 2.0_dp)
  call check('one point', trapezoid([5.0_dp], 1.0_dp), 0.0_dp)
  if (failed > 0) error stop 'tests failed'
  print '(A)', 'all tests passed'
contains
  pure function trapezoid(y, h) result(area)
    real(dp), intent(in) :: y(:), h
    real(dp) :: area
    area = 0.0_dp
    if (size(y) < 2) return
    area = h * (sum(y) - 0.5_dp * (y(1) + y(size(y))))
  end function trapezoid
end program test_area
```

Output:
```text
ok     constant
ok     straight line
ok     one point
all tests passed
```

`trapezoid` calculates the area below measured points with the distance h. The three tests are cases that you can work out in your head. The condition is written as "ok if the difference is small". Written the other way, "failed if the difference is large", a `NaN` would pass, since the comparison is false.

`error stop` gives a failure status, so a server that runs the tests notices it. For larger projects there are frameworks such as `test-drive` and `pFUnit`, and `fpm test` runs every program in the folder `test`.

### What to test in a numeric program

- **Exact cases.** A straight line, a constant field, a system whose solution you chose first.
- **Order of accuracy.** Halve the step. A method of second order must become four times more exact. If it becomes only two times more exact, something is wrong, even if the plot looks fine.
- **Conservation.** Mass or energy must stay the same up to rounding.
- **Symmetry.** Mirrored input gives mirrored output.
- **Limits.** Zero elements, one element, very large and very small values.

The second one is the strongest test and the one that people forget.

```fortran
program order_test
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  real(dp) :: coarse, fine
  coarse = abs(slope(0.1_dp) - cos(1.0_dp))
  fine = abs(slope(0.05_dp) - cos(1.0_dp))
  print '(F4.1)', coarse / fine
contains
  pure real(dp) function slope(h)
    real(dp), intent(in) :: h
    slope = (sin(1.0_dp + h) - sin(1.0_dp - h)) / (2.0_dp * h)
  end function slope
end program order_test
```

Output:
```text
 4.0
```

The derivative of sine at 1 is estimated from two points. Half the step makes the error four times smaller, as the theory says.

### Compare floating point results

Use a relative tolerance for large values and an absolute one near zero. Do not demand the last digit. If a test fails by a tiny amount after a change of compiler, do not simply raise the tolerance. First find out whether the change is only a different order of rounding.

### Exercise

A routine for the mean is written as `sum(x) / size(x)`. Which three tests would you write, and which one shows a problem?

### Solution

Test a list with a known mean, such as 1, 2, 6 with the result 3. Test a single element, whose mean is the element. Test an empty array. The last one shows the problem: the size is 0, and with real numbers 0.0 / 0 gives `NaN`, which spreads silently. The routine should define what it returns, for example through a status argument, and the test then fixes that decision.

### Key points

- Run the tests with a build full of checks and with the optimized build.
- Trap invalid operations to find the origin of a `NaN`.
- Write comparisons so that `NaN` fails.
- Test the order of accuracy: half the step must reduce the error by the expected factor.

### Questions

Question: A program works with debug options and fails with optimization. What are the likely causes?
Answer: A variable that is used before it is set, an index outside its array, or arguments that overlap. The optimizer arranges memory and operations differently, so the hidden error becomes visible. I use the checks, initialization with signaling NaN and valgrind to find it.

Question: How do you test that a numerical method is implemented correctly?
Answer: I run it on a problem with an exact solution at several step sizes and measure how the error shrinks. A second order method must gain a factor of four when the step is halved. I also check conserved quantities and simple special cases.

Question: How do you find where a NaN first appears?
Answer: I compile with -g, -fbacktrace and -ffpe-trap=invalid,zero,overflow. The program then stops at the first invalid operation and names the line. Without that, NaN spreads and shows up far from its origin.

## Project: heat in a rod
You will build a small simulation as it is done in research codes: a module with the calculation, a program that reads settings, tests with known answers, and a check for stability. The question: a metal rod is kept at 100 degrees at one end and at 0 at the other. How does the heat spread?

### The model

Divide the rod into points at equal distances. In each time step, a point moves toward the mean of its neighbors:

```text
new(i) = old(i) + r * (old(i-1) - 2 * old(i) + old(i+1))
```

The number `r` combines the material, the time step and the square of the distance between the points: `r = k * dt / dx**2`. The ends keep their temperature.

### The module

```fortran
module heat
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  private
  public :: dp, advance_heat
contains
  subroutine advance_heat(u, r, steps)
    real(dp), intent(inout) :: u(:)
    real(dp), intent(in) :: r
    integer, intent(in) :: steps
    real(dp) :: old(size(u))
    integer :: i, k, n

    if (r <= 0.0_dp .or. r > 0.5_dp) error stop 'r must be in (0, 0.5]'
    n = size(u)
    do k = 1, steps
      old = u
      do i = 2, n - 1
        u(i) = old(i) + r * (old(i-1) - 2.0_dp * old(i) + old(i+1))
      end do
    end do
  end subroutine advance_heat
end module heat

program main
  use heat, only: dp, advance_heat
  implicit none
  real(dp) :: u(5)
  integer :: k

  u = 0.0_dp
  u(1) = 100.0_dp
  do k = 1, 2
    call advance_heat(u, 0.25_dp, 1)
    print '(5F8.2)', u
  end do
  call advance_heat(u, 0.25_dp, 200)
  print '(5F8.2)', u
end program main
```

Output:
```text
  100.00   25.00    0.00    0.00    0.00
  100.00   37.50    6.25    0.00    0.00
  100.00   75.00   50.00   25.00    0.00
```

Check the first step by hand: point 2 is 0 + 0.25 * (100 - 0 + 0) = 25. After many steps the temperature falls in a straight line from 100 to 0. Physics says that this is the final state, so the program passes its first real test.

The copy `old` is necessary. If the loop used `u` on both sides, point 3 would already see the new value of point 2, and that would be another method.

### Why the check on r matters

If r is larger than 0.5, a point moves too far and jumps past the mean of its neighbors. The next step overcorrects in the other direction, and the errors grow. With r = 0.6 and 11 points, the values pass 600 degrees after 20 steps and 199,000 after 40. The method is **unstable** there. Because r contains the square of the distance, halving the distance between the points forces you to use time steps that are four times smaller. That is the price of this simple method. Implicit methods solve a linear system in each step and allow larger steps.

### Settings and output

The real program reads its settings, checks them and writes a file:

```fortran
integer :: points = 101, steps = 1000, u_in, code
real(dp) :: r = 0.25_dp
namelist /run/ points, steps, r

open (newunit=u_in, file='heat.nml', status='old', action='read', iostat=code)
if (code /= 0) error stop 'heat.nml is missing'
read (u_in, nml=run, iostat=code)
if (code /= 0) error stop 'heat.nml has an error'
close (u_in)
if (points < 3 .or. steps < 0) error stop 'points or steps out of range'
```

Then it writes one line per point with `write (u_out, '(2ES16.8)') x, u(i)`, and any plot program can draw the curve: high at the left, falling to the right, and straight after a long time.

### Make it faster

The program spends its time in the inner loop. Three steps help, in this order. Compile with `-O3 -march=native`, since the loop has no dependence between its steps and can use vector instructions. Avoid the copy by exchanging two arrays with `move_alloc` or by working on two arrays in turn. For a million points, add `!$omp parallel do` to the inner loop. Measure after each one, and compare the results with the simple version.

### Exercise

Write a test that uses symmetry: with both ends at 0 and the middle of 5 points at 80, the result after 3 steps must be the same from left and right. Print whether it is, and the middle value after one step with r = 0.25.

### Solution

```fortran
program symmetry
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  real(dp) :: u(5) = [0.0_dp, 0.0_dp, 80.0_dp, 0.0_dp, 0.0_dp]

  u(2:4) = u(2:4) + 0.25_dp * (u(1:3) - 2.0_dp * u(2:4) + u(3:5))
  print '(F6.1)', u(3)
  u(2:4) = u(2:4) + 0.25_dp * (u(1:3) - 2.0_dp * u(2:4) + u(3:5))
  u(2:4) = u(2:4) + 0.25_dp * (u(1:3) - 2.0_dp * u(2:4) + u(3:5))
  print '(L1)', maxval(abs(u - u(5:1:-1))) < 1.0e-12_dp
end program symmetry
```

Output:
```text
  40.0
T
```

The right side of an array statement is worked out completely before anything is stored, so no copy is needed here. In your project, call `advance_heat` in the test and not a copy of the formula.

### Key points

- Keep the calculation in a module without input or output, so that tests can call it.
- Compare with a state that is known from physics, and use symmetry.
- An explicit method is stable only below a limit for the time step, so check it in the code.
- An array statement reads all old values before it writes.

### Questions

Question: What does it mean that an explicit scheme is unstable, and how do you notice it?
Answer: Small errors grow in each step, so the values start to swing and then become huge or NaN. It happens when the time step is too large for the grid. I calculate the limit in the program and refuse settings above it.

Question: Why does a finer grid cost much more time in this heat model?
Answer: Half the distance means twice as many points, and the stability limit makes the time step four times smaller. In one dimension the work grows by a factor of eight. In three dimensions it is thirty-two.

Question: How would you check a simulation for which no exact solution is known?
Answer: I test the parts against simpler cases with exact solutions, check conserved quantities and symmetry, and refine the grid until the result no longer changes. A comparison with measurements or with an independent program comes last.
