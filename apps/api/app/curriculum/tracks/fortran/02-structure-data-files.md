---
title: Procedures, data and files
level: intermediate
---

## Procedures and modules
A program of 2,000 lines in one block cannot be tested or reused. You divide it into procedures, and you put procedures that belong together into a module. The module also gives the compiler what it needs to check your calls, which prevents a whole class of errors.

### Functions and subroutines

A **function** returns one result and is used in an expression. A **subroutine** is started with `call` and gives results through its arguments.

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

`result(total)` names the variable that holds the result. Everything after `contains` is a procedure of the module. `private` hides all names, and `public` lists the ones that others may use. In the program, `use geometry, only: area` takes just that name, so a reader sees where it comes from.

`pure` is a promise that the function changes nothing outside and does no input or output. The compiler checks it, and it may then run the function in parallel or in any order.

### Say what an argument is for

| Intent | Meaning |
|---|---|
| `intent(in)` | read only, the compiler refuses a change |
| `intent(out)` | set by the procedure, the old value is gone at the start |
| `intent(inout)` | read and changed |

Always write the intent. Without it, a wrong change of an input is not noticed. Fortran normally passes the address of a variable, so a procedure really can change the caller's data.

### Arrays, optional arguments and elemental procedures

```fortran
module stats
  implicit none
  private
  public :: describe, to_kelvin
contains
  subroutine describe(x, low, high, mean)
    real, intent(in) :: x(:)
    real, intent(out) :: low, high
    real, intent(out), optional :: mean
    low = minval(x)
    high = maxval(x)
    if (present(mean)) mean = sum(x) / size(x)
  end subroutine describe

  elemental function to_kelvin(celsius) result(kelvin)
    real, intent(in) :: celsius
    real :: kelvin
    kelvin = celsius + 273.0
  end function to_kelvin
end module stats

program main
  use stats, only: describe, to_kelvin
  implicit none
  real :: low, high, mean

  call describe([3.0, 9.0, 6.0], low, high, mean=mean)
  print '(3F6.1)', low, high, mean
  print '(3F7.1)', to_kelvin([0.0, 10.0, 20.0])
end program main
```

Output:
```text
   3.0   9.0   6.0
  273.0  283.0  293.0
```

`x(:)` is an **assumed-shape** array: the procedure learns the size from the caller, and `size(x)` returns it. Inside, the indexes start at 1, whatever limits the caller's array has. An `optional` argument may be left out, and `present` tests for it. Never touch an absent argument without that test. Arguments can be passed by name, as in `mean=mean`.

An `elemental` function is written for one value and works on arrays of any shape.

### Why modules are safe

The compiler knows the interface of each procedure in a module: the number, type and shape of its arguments. It checks every call. Old code calls separate procedures without this knowledge, and a wrong argument then gives strange numbers or a crash. Assumed-shape arrays, optional arguments and function results that are arrays work only when the interface is known.

A procedure can also stand after `contains` inside the main program. It then sees all variables of the program. That is short, but it hides what the procedure depends on, so pass arguments instead.

### Local variables and recursion

Local variables are new for each call. There is one exception, a trap that a later lesson shows: a variable that gets a value in its declaration keeps it between calls.

A procedure that calls itself should be marked `recursive`. Since Fortran 2018 this is the default, but older compilers need the word.

### Constants for everybody

A module with constants keeps the precision equal in the whole program:

```fortran
module kinds
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  public
  real(dp), parameter :: pi = acos(-1.0_dp)
end module kinds
```

Other modules write `use kinds, only: dp, pi`. The compiler must see a module before the files that use it. It writes a file `kinds.mod`, which holds the interfaces. If you change a module, compile everything that uses it again.

### Exercise

Write a module with a subroutine `swap_rows(a, i, j)` that exchanges two rows of a real matrix. Show it on the matrix with the rows 1 2 and 3 4.

### Solution

```fortran
module rows
  implicit none
  private
  public :: swap_rows
contains
  subroutine swap_rows(a, i, j)
    real, intent(inout) :: a(:, :)
    integer, intent(in) :: i, j
    real :: keep(size(a, 2))
    keep = a(i, :)
    a(i, :) = a(j, :)
    a(j, :) = keep
  end subroutine swap_rows
end module rows

program main
  use rows, only: swap_rows
  implicit none
  real :: a(2, 2)
  integer :: k

  a = reshape([1.0, 3.0, 2.0, 4.0], [2, 2])
  call swap_rows(a, 1, 2)
  do k = 1, 2
    print '(2F5.1)', a(k, :)
  end do
end program main
```

Output:
```text
  3.0  4.0
  1.0  2.0
```

`keep` gets its size from the argument, so the routine fits every matrix. The matrix is changed, so its intent is `inout`.

### Key points

- Put procedures into modules, so that the compiler checks every call.
- Give each argument an intent.
- `x(:)` takes arrays of any size, and `present` tests an optional argument.
- Use `private` by default and `use ..., only:` at the other side.

### Questions

Question: Why is it safer to put a procedure in a module than in a separate file with no interface?
Answer: The compiler sees the procedure's interface and checks the number, type and shape of the arguments at each call. Without it, a wrong argument is not found until the results are wrong or the program crashes.

Question: What does intent(out) mean for the value that the variable had before the call?
Answer: It becomes undefined when the procedure starts, and an allocatable argument is even freed. If the procedure needs the old value or may leave parts unchanged, the intent must be inout.

Question: What does pure promise, and why is it useful?
Answer: A pure procedure has no side effects: no input or output, no change of module variables, and for functions no change of arguments. The compiler checks this. Calls are then safe in parallel loops and in array expressions, and they are easy to test.

Question: What is the difference between a function and a subroutine?
Answer: A function returns one result, which can be an array or a derived type, and is used in expressions. A subroutine is called with call and can change several arguments. A good habit is that functions do not change their arguments.

## Allocatable arrays and memory
Often the size of the data is known only while the program runs, because it stands in a file or depends on an input. Fortran has arrays that you create at that moment, and that clean up after themselves.

### Create an array at run time

An `allocatable` array has a type and a number of dimensions, but no size yet.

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

  deallocate(values)
  print '(L1)', allocated(values)
end program grow
```

Output:
```text
3
60
F
```

`allocate` creates the array, and `stat=` lets you handle a failure instead of stopping. The content is undefined until you set it. `allocate(values(2), source=0)` sets all elements to 0 at once.

Assigning a whole array to an allocatable one also changes its size to fit. That is how `[values, 30]` adds an element. `values(:) = ...` does not do that: with the colon, the sizes must already agree.

`deallocate` frees the memory. A local allocatable array is freed when the procedure ends, unless it has the `save` attribute, so it does not leak.

### Grow in larger steps

Adding one item with `[values, new]` copies the whole array each time. For many items, keep some free room and double the size when it is full. `move_alloc` hands the memory of one array to another without copying.

```fortran
module lists
  implicit none
contains
  subroutine append(list, used, value)
    integer, allocatable, intent(inout) :: list(:)
    integer, intent(inout) :: used
    integer, intent(in) :: value
    integer, allocatable :: bigger(:)

    if (used == size(list)) then
      allocate(bigger(2 * size(list)))
      bigger(1:used) = list
      call move_alloc(bigger, list)
    end if
    used = used + 1
    list(used) = value
  end subroutine append
end module lists

program main
  use lists, only: append
  implicit none
  integer, allocatable :: list(:)
  integer :: used, i

  allocate(list(2))
  used = 0
  do i = 1, 5
    call append(list, used, 10 * i)
  end do
  print '(3(I0, 1X))', used, size(list), sum(list(1:used))
end program main
```

Output:
```text
5 8 150
```

The room grows from 2 to 4 to 8, so only two copies are made for five items. Remember that only `list(1:used)` holds real values.

### Three kinds of size

| Declaration | Size is fixed | Memory |
|---|---|---|
| `real :: a(100)` | when compiled | static or stack |
| `real :: a(n)` in a procedure | when the procedure starts | often the stack |
| `real, allocatable :: a(:)` | when you allocate | heap |

The middle one is an **automatic array**. It is convenient for small work arrays. A large one can overflow the **stack**, a small area of memory for local variables, and the program then crashes with a segmentation fault as soon as the procedure is called. If a program fails only with large inputs, look there first. The heap has no such limit.

### Pointers

A Fortran **pointer** is another name for existing data.

```fortran
program views
  implicit none
  integer, target :: grid(2, 2) = reshape([1, 2, 3, 4], [2, 2])
  integer, pointer :: row(:)

  row => grid(2, :)
  row = 0
  print '(4I3)', grid
  nullify(row)
  print '(L1)', associated(row)
end program views
```

Output:
```text
  1  0  3  0
F
```

`=>` connects the pointer to a target, and `=` writes through it. The second row became zero. Data that a pointer may refer to needs the word `target`.

Use pointers for linked structures such as trees, and for giving a part of a large array a name. For normal data, prefer allocatable arrays. A pointer array that you allocate is not freed by itself, so it can leak. And the compiler must assume that a pointer may overlap other data, which can slow loops.

### Return arrays from functions

A function can return an allocatable array. The caller assigns it to its own, which gets the right size.

```fortran
program evens
  implicit none
  integer, allocatable :: found(:)
  found = select_even([4, 7, 10, 3])
  print '(5I4)', found
contains
  function select_even(x) result(kept)
    integer, intent(in) :: x(:)
    integer, allocatable :: kept(:)
    kept = pack(x, mod(x, 2) == 0)
  end function select_even
end program evens
```

Output:
```text
   4  10
```

The format allows five numbers, and printing stops when there are no more values.

### Exercise

Write a function `cumulative(x)` that returns the running totals of an integer array. For 3, 1, 4 the result is 3, 4, 8.

### Solution

```fortran
program totals
  implicit none
  print '(3I4)', cumulative([3, 1, 4])
contains
  function cumulative(x) result(sums)
    integer, intent(in) :: x(:)
    integer :: sums(size(x))
    integer :: i, running
    running = 0
    do i = 1, size(x)
      running = running + x(i)
      sums(i) = running
    end do
  end function cumulative
end program totals
```

Output:
```text
   3   4   8
```

The result has the size of the input, so it needs no `allocatable`. The loop also works for an empty input.

### Key points

- `allocatable` arrays get their size at run time and are freed by themselves.
- Assigning a whole array changes the size of an allocatable one, while `a(:) =` does not.
- Double the size when you collect many items, and use `move_alloc`.
- Large automatic arrays can overflow the stack.
- Use pointers only when you need a second name for data.

### Questions

Question: Why should you prefer an allocatable array to a pointer array for normal data?
Answer: A local allocatable array is freed for you when the procedure ends, while a pointer can leak. The compiler can also optimize it better, because it does not have to assume that it overlaps other data.

Question: A program works for small inputs and crashes with a segmentation fault for large ones, at the start of a procedure. What do you suspect?
Answer: A large automatic array, or a temporary array made by the compiler, that does not fit on the stack. I make it allocatable, so that it lives on the heap, or raise the stack limit to confirm the cause.

Question: What does move_alloc do?
Answer: It transfers the memory of one allocatable array to another. The target is freed first if needed, the source becomes unallocated, and no elements are copied. It is used to enlarge an array with a single copy.

Question: What is the difference between a = b and a(:) = b for an allocatable array a?
Answer: a = b changes the size of a to the size of b if they differ. a(:) = b refers to the existing elements, so a must already have the right size, otherwise the program is wrong and may write past the end.

## Text and formatted output
Results have to be read by people and by other programs. Fortran writes tables well, once you know its format codes. Text handling is simpler than in other languages, with one habit to learn: text has a fixed length.

### Character variables

```fortran
program names
  implicit none
  character(len=10) :: name
  character(len=:), allocatable :: full

  name = 'tea'
  print '(I0, 1X, I0)', len(name), len_trim(name)
  print '(3A)', '[', name, ']'

  full = trim(name) // 'pot'
  print '(A, 1X, I0)', full, len(full)
  print '(I0)', index(full, 'pot')
  print '(A)', full(1:3)
  print '(L1)', 'tea' == 'tea  '
end program names
```

Output:
```text
10 3
[tea       ]
teapot 6
4
tea
T
```

A variable of length 10 always has 10 characters. Shorter text is filled with blanks at the end, and longer text is cut without a warning. `trim` removes the blanks at the end, and `len_trim` counts without them. `adjustl` moves text to the left, so `trim(adjustl(s))` removes blanks at both sides.

`character(len=:), allocatable` is text with a length that adapts at each assignment. Use it for new code. `//` joins texts, and `index` finds the position of a part, or 0. Comparing ignores blanks at the end.

There is no built-in function for upper case. You write a loop over the characters with `iachar` and `achar`, or take it from a library such as `stdlib`.

### Format codes

| Code | Prints | Example | Result |
|---|---|---|---|
| `I5`, `I0` | integer in 5 places, or as short as possible | `I5` with 42 | `   42` |
| `I3.3` | integer with leading zeros | 7 | `007` |
| `F8.3` | real, 8 places, 3 decimals | 3.14159 | `   3.142` |
| `ES12.4` | scientific form | 12345.678 | `  1.2346E+04` |
| `A`, `A5` | text, or text in 5 places, to the right | `A5` with `'tea'` | `  tea` |
| `L1` | a logical value | `.true.` | `T` |
| `3X` | three blanks | `I0, 3X, I0` with 1, 2 | `1   2` |
| `/` | a new line | `I0, /, I0` with 1, 2 | 1 and 2 on two lines |
| `*(I0, 1X)` | the group as often as needed | with 1, 2, 3 | `1 2 3` |

If a number does not fit, Fortran prints stars: 123 with `I2` gives `**`. So stars in a table mean that the field is too narrow, not that the value is wrong. For numbers whose size you do not know, `ES` is safer than `F`.

```fortran
program table
  implicit none
  character(len=6) :: names(2) = ['steel ', 'copper']
  real :: density(2) = [7.85, 8.96]
  integer :: i

  print '(A8, A10)', 'metal', 'g/cm3'
  do i = 1, 2
    print '(A8, F10.2)', names(i), density(i)
  end do
  print '(ES12.4)', 12345.678
  print '(*(I0, :, ", "))', 4, 8, 15
end program table
```

Output:
```text
   metal     g/cm3
  steel       7.85
  copper      8.96
  1.2346E+04
4, 8, 15
```

All texts in one array must have the same length, which is why `'steel '` has a blank at the end. It also explains the position of "steel" in its column. The colon in the last format stops the output when no value is left, so there is no comma at the end.

### Numbers to text and back

To turn a number into text, write into a character variable as if it were a file. This is an **internal file**.

```fortran
program convert
  implicit none
  character(len=20) :: buffer
  integer :: n, code

  write (buffer, '(A, I3.3, A)') 'run', 7, '.dat'
  print '(A)', trim(buffer)

  buffer = '42'
  read (buffer, *, iostat=code) n
  if (code == 0) print '(I0)', n + 1

  buffer = 'abc'
  read (buffer, *, iostat=code) n
  print '(L1)', code /= 0
end program convert
```

Output:
```text
run007.dat
43
T
```

`iostat` receives 0 if all went well and another number after a problem. Without it, a wrong input stops the program. Names with leading zeros, such as `run007.dat`, sort correctly in a folder.

### Several values in one line

`print` ends the line. To write a line in pieces, use `write` with `advance='no'`:

```fortran
write (*, '(A)', advance='no') 'step '
write (*, '(I0)') 5
```

The star in `write (*, ...)` means standard output. Error messages belong to the error stream, `write (error_unit, ...)`, with `error_unit` from `iso_fortran_env`. They then do not mix with the results when the output is sent to a file.

### Exercise

Write a function `label(n)` that returns the text `item-` followed by the number with at least two digits and no blanks. Print the labels of 7 and 123 in brackets.

### Solution

```fortran
program labels
  implicit none
  character(len=:), allocatable :: text
  text = label(7)
  print '(3A)', '[', text, ']'
  text = label(123)
  print '(3A)', '[', text, ']'
contains
  function label(n) result(made)
    integer, intent(in) :: n
    character(len=:), allocatable :: made
    character(len=20) :: buffer
    write (buffer, '(A, I0.2)') 'item-', n
    made = trim(buffer)
  end function label
end program labels
```

Output:
```text
[item-07]
[item-123]
```

`I0.2` means "as short as possible, but at least two digits". The result has exactly the needed length. The text is stored in a variable before it is printed, because a function that writes should not be called inside another `print`.

### Key points

- Fixed-length text is filled with blanks, so use `trim` before joining.
- `character(len=:), allocatable` adapts its length.
- Stars in the output mean that the field is too narrow.
- Convert numbers and text with `write` and `read` on a character variable, and check `iostat`.

### Questions

Question: Your output shows ***** where a number should be. What is wrong?
Answer: The value needs more places than the format gives. The number itself is fine. Use a wider field, I0 for integers, or ES for reals whose size varies.

Question: How do you convert a text to a number in Fortran and handle bad input?
Answer: Read from the character variable as an internal file, with read(text, *, iostat=code) n. If code is not 0, the text was not a valid number. Without iostat the program would stop.

Question: What happens when you assign a long text to a short character variable?
Answer: It is cut at the length of the variable, without an error. Shorter text is filled with blanks at the end. An allocatable character with deferred length avoids both.

## Derived types and objects
A particle has a mass, a position and a speed. If these live in three separate arrays, every procedure needs three arguments, and one day somebody passes them in the wrong order. A **derived type** keeps values that belong together in one variable.

### Define a type

```fortran
program particles
  implicit none
  type :: particle
    real :: mass = 1.0
    real :: speed(2) = 0.0
  end type particle

  type(particle) :: list(2)
  integer :: i

  list(1) = particle(2.0, [3.0, 4.0])
  list(2)%speed(1) = 1.0

  do i = 1, size(list)
    print '(2F6.1)', list(i)%mass, energy(list(i))
  end do
  print '(F6.1)', sum(list%mass)
contains
  pure real function energy(p)
    type(particle), intent(in) :: p
    energy = 0.5 * p%mass * sum(p%speed**2)
  end function energy
end program particles
```

Output:
```text
   2.0  25.0
   1.0   0.5
   3.0
```

The percent sign selects a part. The values in the definition are defaults, so the second particle has mass 1. The name of the type works as a **constructor** that takes the parts in order or by name. `list%mass` gives the masses of all particles as an array.

A type can contain allocatable arrays and other types. Assigning one variable to another copies everything, including the allocatable parts. Pointer parts are different: only the pointer is copied, and both variables then point at the same data.

### Bind procedures to a type

Since Fortran 2003, a type can have its own procedures. They stand after `contains` in the type.

```fortran
module accounts
  implicit none
  private
  public :: account

  type :: account
    character(len=20) :: owner = ''
    real :: balance = 0.0
  contains
    procedure :: deposit
    procedure :: show
  end type account
contains
  subroutine deposit(self, amount)
    class(account), intent(inout) :: self
    real, intent(in) :: amount
    if (amount <= 0.0) error stop 'amount must be positive'
    self%balance = self%balance + amount
  end subroutine deposit

  subroutine show(self)
    class(account), intent(in) :: self
    print '(A, F8.2)', trim(self%owner), self%balance
  end subroutine show
end module accounts

program main
  use accounts, only: account
  implicit none
  type(account) :: a

  a = account(owner='Mina')
  call a%deposit(12.5)
  call a%show()
end program main
```

Output:
```text
Mina   12.50
```

`call a%deposit(12.5)` passes `a` as the first argument. That argument is declared with `class`, which means "this type or one that extends it". If the balance should be changed only by the procedures, declare the part as `real, private :: balance`. Code outside the module can then no longer set it in the constructor, so an account with money is created through a function of the module.

### Extend a type

A type can take over everything from another with `extends`. An **abstract** type defines what its children must offer, without doing it itself.

```fortran
module shapes
  implicit none
  type, abstract :: shape_type
  contains
    procedure(area_of), deferred :: area
  end type shape_type

  abstract interface
    real function area_of(self)
      import :: shape_type
      class(shape_type), intent(in) :: self
    end function area_of
  end interface

  type, extends(shape_type) :: square
    real :: side
  contains
    procedure :: area => square_area
  end type square
contains
  real function square_area(self)
    class(square), intent(in) :: self
    square_area = self%side**2
  end function square_area
end module shapes

program main
  use shapes
  implicit none
  class(shape_type), allocatable :: item
  allocate(item, source=square(3.0))
  print '(F5.1)', item%area()
end program main
```

Output:
```text
  9.0
```

`deferred` means that each child must provide `area`. The variable `item` can hold any child. Which `area` runs is decided while the program runs. This is useful for solvers and models that can be exchanged. To ask which type is inside, use a `select type` block.

### Mind the speed

An array of particles stores mass, speed, mass, speed in memory. A loop that needs only the masses still loads the speeds. For heavy loops over millions of items, one type with arrays inside is usually faster:

```fortran
type :: particle_set
  real, allocatable :: mass(:)
  real, allocatable :: speed(:, :)
end type particle_set
```

Calls through `class` variables cost a little each time, so put them around the loop and not inside. A good rule: use objects for the structure of the program, and plain arrays for the numbers.

### Exercise

Define a type `interval` with the reals `low` and `high`, and a bound function `contains_value(x)` that returns true if x lies inside, ends included. Test 2.0 and 5.0 for the interval from 1 to 3.

### Solution

```fortran
module intervals
  implicit none
  private
  public :: interval
  type :: interval
    real :: low, high
  contains
    procedure :: contains_value
  end type interval
contains
  pure logical function contains_value(self, x)
    class(interval), intent(in) :: self
    real, intent(in) :: x
    contains_value = x >= self%low .and. x <= self%high
  end function contains_value
end module intervals

program main
  use intervals, only: interval
  implicit none
  type(interval) :: range
  range = interval(1.0, 3.0)
  print '(2L2)', range%contains_value(2.0), range%contains_value(5.0)
end program main
```

Output:
```text
 T F
```

`L2` prints the letter in two places, which separates the results.

### Key points

- A derived type groups values, and `%` selects a part.
- Bound procedures get the object as their first argument, declared with `class`.
- Assignment copies allocatable parts, but only the address of pointer parts.
- For heavy loops, prefer one type with arrays inside to an array of types.

### Questions

Question: What is the difference between type(account) and class(account)?
Answer: type(account) is exactly that type. class(account) is polymorphic: it accepts the type and everything that extends it, and it needs to be a dummy argument, an allocatable or a pointer. The first argument of a type-bound procedure is declared with class.

Question: Two variables of a derived type share changes after an assignment. Why?
Answer: The type contains a pointer, and assignment copies only the pointer, so both refer to the same data. Allocatable parts are copied in full. The solution is to use allocatable, or to define the assignment for the type.

Question: Why can an array of derived types be slow in a numeric loop?
Answer: The parts of one element lie next to each other in memory, so a loop over a single part jumps over the others and wastes the cache. It is also harder to vectorize. A type that contains one array per quantity stores each quantity without gaps.

## Files, namelists and error handling
A simulation reads its settings and starting values, runs for hours, and writes results. Each of these steps can fail: the file is missing, a line is broken, the disk is full. A program that notices and says so saves days.

### Read a file line by line

```fortran
program read_values
  use, intrinsic :: iso_fortran_env, only: iostat_end
  implicit none
  integer :: u, code, rows, bad
  real :: value, total
  character(len=80) :: line

  open (newunit=u, status='scratch', action='readwrite')
  write (u, '(A)') '4.5', 'oops', '5.5'
  rewind (u)

  rows = 0; bad = 0; total = 0.0
  do
    read (u, '(A)', iostat=code) line
    if (code == iostat_end) exit
    if (code /= 0) error stop 'cannot read the file'
    read (line, *, iostat=code) value
    if (code /= 0) then
      bad = bad + 1
      cycle
    end if
    rows = rows + 1
    total = total + value
  end do
  close (u)
  print '(I0, A, I0, A, F5.1)', rows, ' rows, ', bad, ' bad, total', total
end program read_values
```

Output:
```text
2 rows, 1 bad, total 10.0
```

This example creates a **scratch** file, which is deleted by itself, so that it runs anywhere. For a real file you write:

```fortran
open (newunit=u, file='input.txt', status='old', action='read', &
      iostat=code, iomsg=message)
if (code /= 0) then
  write (error_unit, '(A)') trim(message)
  error stop 1
end if
```

A **unit** is a number that stands for an open file. `newunit=` lets the system choose a free one. Old code picks numbers by hand, such as 10, and two parts of a program can then collide. `status='old'` demands that the file exists. `iomsg` is a character variable that receives the reason in words.

`iostat` is 0 for success. At the end of the file it is the constant `iostat_end`, and other values are real errors. Reading the whole line first and converting it afterwards, as above, lets you count and report bad lines.

### Settings in a namelist

A **namelist** connects names in a file with variables. It is the usual way to give settings to a Fortran program.

```fortran
program settings
  implicit none
  character(len=60) :: text = '&model steps=50, width=2.5 /'
  integer :: steps = 10
  real :: width = 1.0, rate = 0.1
  integer :: code
  namelist /model/ steps, width, rate

  read (text, nml=model, iostat=code)
  if (code /= 0) error stop 'bad settings'
  print '(I0, 2F6.2)', steps, width, rate
end program settings
```

Output:
```text
50  2.50  0.10
```

In a file, the same group usually takes several lines:

```text
&model
  steps = 50
  width = 2.5
/
```

Values that are not named keep their defaults, here `rate`. A name that does not exist is an error, which catches spelling mistakes. After reading, check that the values make sense, for example that `steps` is positive, and write all settings into the result file. Then you still know in a year how a result was made.

### Write results

| Kind | How | Good for |
|---|---|---|
| Formatted text | `write (u, '(3F12.5)') a` | small results, other tools |
| Unformatted stream | `access='stream', form='unformatted'` | large arrays, exact values |
| NetCDF, HDF5 | through libraries | large scientific data with names and units |

Text is readable, but large, slow, and it loses digits unless you print enough. For double precision, `ES24.16` keeps all of them. **Unformatted** files hold the bytes as they are in memory. A plain unformatted file adds a length before and after each record, which other programs do not expect. `access='stream'` writes only your data, so C or Python can read it.

Long runs should save their state now and then, so that they can continue after a crash. Write such a **checkpoint** to a new file and rename it when it is complete. A crash in the middle then does not destroy the last good one.

### Report errors

`stop` ends the program normally. `error stop` ends it with a failure status, so that a job system or a script sees that something went wrong. Library procedures should not stop the whole program. Give them an optional argument for the status, in the style of the language itself:

```fortran
subroutine load(path, data, stat)
  character(len=*), intent(in) :: path
  real, allocatable, intent(out) :: data(:)
  integer, intent(out), optional :: stat
```

If the caller passes `stat`, the routine returns a code. If not, it stops with a message. `character(len=*)` accepts text of any length.

Floating point errors do not stop a program by default. A division by zero gives `Infinity`, and 0/0 gives `NaN`, which spreads through all later results. The option `-ffpe-trap=invalid,zero,overflow` makes gfortran stop at the first one. `ieee_is_nan(x)` from the module `ieee_arithmetic` tests a value.

### Exercise

Extend the first program in words: which two changes make it read a file whose name is given on the command line?

### Solution

First get the name, then open that file in place of the scratch file:

```fortran
character(len=200) :: path
if (command_argument_count() /= 1) error stop 'usage: read_values FILE'
call get_command_argument(1, path)
open (newunit=u, file=trim(path), status='old', action='read', iostat=code)
if (code /= 0) error stop 'cannot open the file'
```

The `write` lines and the `rewind` are removed. The loop stays the same, because it only knows the unit.

### Key points

- Use `newunit=`, and check `iostat` for every open and read.
- `iostat_end` marks the end of the file, and other nonzero values are errors.
- A namelist reads named settings, keeps defaults and rejects unknown names.
- Use stream access for binary files that other languages read.
- `error stop` reports failure to the system, `stop` does not.

### Questions

Question: What is the advantage of newunit over choosing a unit number?
Answer: The system returns a number that is not in use, so different parts of a program and libraries cannot collide. Numbers chosen by hand, above all small ones, may already belong to the keyboard, the screen or another file.

Question: A Python script reads a binary file from Fortran and finds extra numbers between the data. Where do they come from?
Answer: The file was written as a sequential unformatted file, and most compilers store the record length before and after each record. Writing with access='stream' produces only the data. Otherwise the reader has to skip the markers.

Question: How do you design settings for a simulation program?
Answer: I use a namelist with sensible defaults, check each value after reading, and stop with a clear message for impossible ones. All settings, together with the version of the program, are written into the output, so each result can be repeated.

Question: What is the difference between stop and error stop?
Answer: stop ends the program normally, and the status usually signals success. error stop signals failure with a nonzero status and, in a parallel program, stops all images. Scripts and job systems depend on that status.
