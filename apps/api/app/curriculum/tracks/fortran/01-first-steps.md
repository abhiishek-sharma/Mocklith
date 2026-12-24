---
title: First steps with Fortran
level: basic
---

## Compile and run a first program
Fortran is the oldest language that is still in wide use, and it is still being developed. Weather forecasts, crash simulations, chemistry and physics programs run on it, because it turns formulas into very fast code. The Fortran you will learn here is the modern form, with modules, free layout and whole-array operations. A later chapter shows the old form, which you will meet at work.

### From source to program

Fortran is **compiled**: a compiler translates your text into a program file. The free compiler `gfortran` comes with most Linux systems or can be installed there. Intel and the LLVM project offer others.

Save this as `rides.f90`:

```fortran
program rides
  implicit none
  real :: distance, hours

  distance = 12.5   ! km
  hours = 0.5
  print '(A, F6.1, A)', 'Speed:', distance / hours, ' km/h'
end program rides
```

Output:
```text
Speed:  25.0 km/h
```

Then compile and run it in a terminal:

```bash
gfortran rides.f90 -o rides
./rides
```

Go through the lines.

- `program rides` and `end program rides` enclose the program.
- `implicit none` says that every variable must be declared. Write it always. The next lesson shows why.
- `real :: distance, hours` declares two variables for decimal numbers. All declarations stand at the top, before the first action.
- `!` starts a comment that goes to the end of the line.
- `print` writes one line. The text in brackets is the **format**: `A` prints text, and `F6.1` prints a number in six places with one decimal. That is why there are two spaces before 25.0.

### Print without thinking about formats

While you try things out, use `print *, x`. The star means that the compiler chooses the layout. It prints many digits and adds spaces that differ between compilers. So it is good for a quick look, and a format is better for results that other programs or people read.

`read *, x` reads a value from the keyboard:

```fortran
program ask
  implicit none
  real :: celsius
  print *, 'Temperature in Celsius?'
  read *, celsius
  print '(F7.1, A)', celsius * 9.0 / 5.0 + 32.0, ' F'
end program ask
```

If you type 20, it answers `   68.0 F`.

### Rules of the text

- Upper and lower case mean the same: `Speed`, `SPEED` and `speed` are one variable. Modern code uses lower case.
- One statement stands on each line. A long one goes on with `&` at the end of the line. Lines may have up to 132 characters.
- Names have letters, digits and underscores, and start with a letter.
- Files with the ending `.f90` use this **free form**, whatever version of the language they contain. The endings `.f` and `.for` stand for the old **fixed form**, where the column of a character has a meaning.

### Compiler options you should use from the first day

| Option | Effect |
|---|---|
| `-Wall -Wextra` | warnings about doubtful code |
| `-g -fbacktrace` | after a crash, shows the line |
| `-fcheck=all` | stops at an index outside an array and similar errors |
| `-O2` | makes the program fast |
| `-std=f2018` | accepts only standard Fortran 2018 |

While you develop, use `gfortran -Wall -Wextra -g -fbacktrace -fcheck=all`. For real runs, replace the checks with `-O2`. The checks make a program slower, and they find most beginner's errors at once.

> A warning is not decoration. Read each one, and change the code until there are none. New warnings are then easy to see.

### Where Fortran fits

Fortran is made for numbers in arrays. Its strengths are speed, simple array syntax, and old results that must stay the same. It is a poor choice for web pages, text processing or programs with windows. A common combination is a Fortran core for the calculation and a Python program around it for input and plots.

### Exercise

Write a program that stores a width of 3.0 and a height of 1.5 and prints `Area: 4.50`, using a format with two decimals.

### Solution

```fortran
program plate
  implicit none
  real :: width, height

  width = 3.0
  height = 1.5
  print '(A, F5.2)', 'Area:', width * height
end program plate
```

Output:
```text
Area: 4.50
```

`F5.2` has five places, and 4.50 needs four of them, so one space is left before the number.

### Key points

- Write `implicit none` in every program and module.
- Declarations come first, actions after them.
- `print *` is for a quick look, a format such as `F6.1` for real output.
- Develop with warnings and `-fcheck=all`, and run with `-O2`.

### Questions

Question: What does the file ending .f90 tell the compiler?
Answer: That the source is in free form, where statements can start in any column. It does not limit the language to Fortran 90. Files that end in .f are read as fixed form, in which certain columns have a meaning.

Question: Which compiler options do you use while developing, and which for production?
Answer: While developing I use -Wall -Wextra for warnings, -g with -fbacktrace for error locations and -fcheck=all for bounds checks. For production I use -O2 or -O3 without the checks, after the tests pass in both ways.

Question: Why is Fortran still used for new scientific programs?
Answer: It has arrays and array operations in the language, compilers produce very fast code for them, and there are large, trusted libraries. Standards keep old code working. For many teams the existing code and its proven results are the main reason.

## Types, kinds and arithmetic
A numeric program is only as good as its numbers. How many digits do they have? What happens in a division? What does the constant 0.1 really mean? Fortran lets you decide all this. If you do not decide, you get defaults that are often wrong for scientific work.

### Declared types and implicit none

Old Fortran guesses the type of a variable from its first letter: names from `i` to `n` are integers and the others are real. A spelling mistake then creates a new variable without any error. With `implicit none`, each variable must be declared, and the compiler reports the mistake.

| Type | Holds | Example |
|---|---|---|
| `integer` | whole numbers | `42` |
| `real` | decimal numbers | `2.5`, `1.0e-3` |
| `complex` | pairs of reals | `(1.0, 2.0)` |
| `logical` | true or false | `.true.`, `.false.` |
| `character(len=10)` | text of fixed length | `'tea'` |

A named constant gets the word `parameter`: `real, parameter :: gravity = 9.81`. The compiler refuses to change it.

### Choose the precision

A plain `real` usually has about 7 decimal digits. Most scientific work needs about 15. You choose with a **kind**, a number that stands for a size.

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

`dp` is the kind of double precision, and you define it once for the whole program. Another way is `use, intrinsic :: iso_fortran_env, only: dp => real64`, which asks for exactly 64 bits. `real(total, dp)` converts the integer. `I0` prints a whole number in as many places as it needs.

Two traps follow. Dividing two integers drops the fraction, so 7 / 2 is 3. That is why `1 / 2 * x` is always zero. And a constant has its own precision, which has nothing to do with the variable on the left.

```fortran
program constants
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  real(dp) :: a, b

  a = 0.1
  b = 0.1_dp
  print '(F20.16)', a
  print '(F20.16)', b
end program constants
```

Output:
```text
  0.1000000014901161
  0.1000000000000000
```

`0.1` is first stored with 7 digits, and the lost digits do not come back when it is copied to a double. Write `_dp` behind every real constant in double precision code. This is one of the most common errors in Fortran programs.

### Operators

| Operator | Meaning | Note |
|---|---|---|
| `+ - * /` | arithmetic | integer division drops the fraction |
| `**` | power | `2**3**2` is 2**9, from right to left |
| `== /= < <= > >=` | comparison | old code uses `.eq.`, `.ne.`, `.lt.` |
| `.and. .or. .not.` | logic | both sides may be evaluated |
| `.eqv. .neqv.` | compare two logicals | `==` is not allowed for them |
| `//` | join texts | `'tea' // 'pot'` |

When you mix an integer and a real, the integer is converted. When you store a real in an integer, the fraction is cut off without an error. Say what you want: `int(x)` cuts toward zero, `nint(x)` rounds to the nearest, `floor` and `ceiling` go down and up.

```fortran
program rounding
  implicit none
  print '(4I4)', int(-3.7), nint(-3.7), floor(-3.7), ceiling(-3.7)
  print '(2I4)', mod(-7, 3), modulo(-7, 3)
  print '(I0)', huge(1)
end program rounding
```

Output:
```text
  -3  -4  -4  -3
  -1   2
2147483647
```

`mod` has the sign of the first number, `modulo` that of the second. For positions that wrap around, such as hours or grid points in a ring, use `modulo`.

`huge(1)` is the largest default integer. Going beyond it is an error that is usually not reported, and the result is wrong. For large counts, use a 64-bit kind: `integer(int64)`, from `iso_fortran_env`.

### Compare real numbers

Real numbers are rounded in binary, so do not compare calculated values with `==`. Test the distance: `abs(a - b) <= 1.0e-12_dp * max(abs(a), abs(b))`. `epsilon(x)` gives the relative precision of the kind of x, about 1.2e-7 for single and 2.2e-16 for double.

### Exercise

A bill of 100 is shared by 8 people. Store both as integers, and print the integer part of each share, the rest that is left, and the exact share with two decimals in double precision.

### Solution

```fortran
program shares
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  integer :: bill, people

  bill = 100
  people = 8
  print '(I0)', bill / people
  print '(I0)', mod(bill, people)
  print '(F6.2)', real(bill, dp) / people
end program shares
```

Output:
```text
12
4
 12.50
```

It is enough to convert one side. If you wrote `real(bill / people, dp)`, the fraction would already be lost.

### Key points

- `implicit none` turns spelling mistakes into compiler errors.
- Define one kind, such as `dp`, and write `_dp` behind every real constant.
- Dividing two integers drops the fraction.
- Use `nint` to round and `modulo` for positions that wrap around.

### Questions

Question: What kind of mistake does implicit none catch?
Answer: It catches names that were never declared, such as a spelling mistake. Without it, Fortran quietly creates a new variable and guesses its type from the first letter.

Question: A variable is double precision, but results agree with the reference only to 7 digits. What do you look for?
Answer: Constants without a kind, such as 0.1 in place of 0.1_dp. They are stored in single precision first. I also look for variables declared as plain real and for conversions with real(x) without a kind.

Question: What is the value of 1 / 2 * 10.0 in Fortran?
Answer: It is 0.0. The expression is worked out from left to right, and 1 / 2 is an integer division with the result 0. Writing 1.0 / 2.0 * 10.0 or 0.5 * 10.0 gives 5.0.

Question: What is the difference between mod and modulo?
Answer: They differ for negative numbers. mod takes the sign of the first argument, so mod(-7, 3) is -1. modulo takes the sign of the second, so modulo(-7, 3) is 2, which is what you need for periodic grids.

## Conditions and loops
A program that repeats a calculation a million times needs only two tools: a way to choose and a way to repeat. Fortran's versions are simple, and a few details differ from other languages.

### Choose with if and select case

```fortran
program choose
  implicit none
  integer :: degrees(4) = [-5, 12, 30, 0]
  integer :: i

  do i = 1, size(degrees)
    select case (degrees(i))
    case (:0)
      print '(A)', 'freezing'
    case (1:25)
      print '(A)', 'mild'
    case default
      print '(A)', 'hot'
    end select
  end do

  if (degrees(1) < 0 .and. degrees(2) > 0) then
    print '(A)', 'it got warmer'
  else if (degrees(1) == degrees(2)) then
    print '(A)', 'no change'
  else
    print '(A)', 'something else'
  end if
end program choose
```

Output:
```text
freezing
mild
hot
freezing
it got warmer
```

`select case` accepts single values, lists such as `case (1, 3, 5)`, and ranges. `(:0)` means "0 or less". Only one case runs, so nothing falls through to the next. It works with integers, characters and logicals, not with reals.

For a single action there is a short form without `then`: `if (x < 0) x = 0`.

> The compiler may evaluate both sides of `.and.` and `.or.`. So `if (i <= n .and. a(i) > 0)` is not safe when i is n + 1, because `a(i)` may be read anyway. Write two nested `if` statements.

### Repeat with do

`do i = 1, 5` runs from 1 to 5, and both ends are included. A third number is the step.

```fortran
program loops
  implicit none
  integer :: i, n, steps

  do i = 10, 1, -4
    print '(I0)', i
  end do

  n = 6
  steps = 0
  do while (n /= 1)
    if (mod(n, 2) == 0) then
      n = n / 2
    else
      n = 3 * n + 1
    end if
    steps = steps + 1
  end do
  print '(A, I0)', 'steps ', steps
end program loops
```

Output:
```text
10
6
2
steps 8
```

The number of rounds is worked out once, before the loop starts. If the range is empty, as in `do i = 1, 0`, the loop does not run at all. You may not change the loop variable inside the loop. After a normal end it is one step past the last value, so here `i` is -2.

Loop variables must be integers in modern Fortran. For real positions, count with an integer and calculate: `x = i * dx`. That also avoids adding up rounding errors.

### Leave and skip

`exit` ends a loop, and `cycle` goes on with the next round. For nested loops, give the loop a name:

```fortran
program find_pair
  implicit none
  integer :: a, b

  outer: do a = 1, 9
    do b = a, 9
      if (a * b == 24) exit outer
    end do
  end do outer
  print '(I0, A, I0)', a, ' x ', b
end program find_pair
```

Output:
```text
3 x 8
```

Without the name, `exit` would leave only the inner loop. A `do` without any range runs until an `exit`. It is the usual form for reading a file or for a calculation that stops when it is exact enough:

```fortran
program root
  use, intrinsic :: iso_fortran_env, only: dp => real64
  implicit none
  real(dp) :: x, next
  integer :: rounds

  x = 2.0_dp
  rounds = 0
  do
    next = 0.5_dp * (x + 2.0_dp / x)
    rounds = rounds + 1
    if (abs(next - x) < 1.0e-12_dp) exit
    if (rounds == 100) error stop 'no convergence'
    x = next
  end do
  print '(F14.10)', next
end program root
```

Output:
```text
  1.4142135624
```

This finds the square root of 2 by improving a guess. Every loop of this kind needs a second exit, a limit on the number of rounds. Otherwise a wrong input makes it run for ever. `error stop` ends the program with a message and a status that tells the system about the failure.

### Exercise

Print the first whole number n for which the sum 1 + 2 + ... + n is greater than 100, and that sum.

### Solution

```fortran
program triangle
  implicit none
  integer :: n, total

  total = 0
  n = 0
  do
    n = n + 1
    total = total + n
    if (total > 100) exit
  end do
  print '(I0, 1X, I0)', n, total
end program triangle
```

Output:
```text
14 105
```

`1X` in the format prints one space.

### Key points

- `select case` takes values, lists and ranges, and only one case runs.
- `.and.` and `.or.` may evaluate both sides, so nest `if` statements to protect an index.
- A `do` loop includes both ends and runs zero times for an empty range.
- Name nested loops, and give every open loop a limit.

### Questions

Question: Does Fortran stop evaluating a .and. b when a is false?
Answer: The standard does not promise it. The compiler may evaluate both operands or only one. So a test that protects an array index must stand in its own if statement around the access.

Question: What is the value of i after do i = 1, 10 has finished normally?
Answer: It is 11, one step past the end. If the loop was left with exit, i keeps the value it had at that moment. You can use this to see whether a search found something.

Question: Why should a loop variable not be a real number?
Answer: Real steps such as 0.1 are rounded, so the number of rounds can be off by one. Modern Fortran does not allow it any more. Count with an integer and calculate the position from it.

## Whole arrays in one statement
Arrays are the center of Fortran. A field of temperatures, a matrix, a list of particles: each is an array, and you can add, compare and shorten it in one statement, without a loop. The code looks like the formula, and the compiler knows exactly what you mean.

### One dimension

Arrays start at index 1 unless you choose other limits. The work is done element by element.

```fortran
program stock_levels
  implicit none
  integer :: stock(4) = [12, 0, 7, 0]

  print '(I0)', sum(stock)
  print '(I0)', count(stock == 0)

  where (stock == 0) stock = 5
  print '(I0)', sum(stock)
  print '(I0)', maxval(stock(2:4))
  print '(4I4)', stock * 2
  print '(2I4)', stock(1:4:2)
end program stock_levels
```

Output:
```text
19
2
29
7
  24  10  14  10
  12   7
```

`where` changes only the elements that meet a condition. It also has a block form with `elsewhere`. A section such as `stock(2:4)` picks a part, and both ends are included. A third number is a step, so `1:4:2` takes elements 1 and 3. In the format, `4I4` means four integers in four places each.

`stock * 2` builds a new array for printing. Two arrays in one expression must have the same shape, and a single number fits with any array.

### Build arrays

`[1, 2, 3]` makes an array. For regular values, there is a loop in brackets, the **implied do**:

```fortran
program build
  implicit none
  integer :: i
  integer :: squares(5) = [(i * i, i = 1, 5)]
  integer :: year(1990:1992) = [7, 8, 9]

  print '(5I4)', squares
  print '(5I4)', squares(5:1:-1)
  print '(I0, 1X, I0, 1X, I0)', lbound(year), ubound(year), year(1991)
  print '(I0)', maxloc(squares, dim=1)
end program build
```

Output:
```text
   1   4   9  16  25
  25  16   9   4   1
1990 1992 8
5
```

An array can have any limits. `lbound` and `ubound` return them. `maxloc` gives the position of the largest value. Without `dim=1`, it returns an array with one element, which surprises many people.

### Two dimensions

The first index is the row, the second the column, up to 15 dimensions in all. Memory is filled **column by column**, so the first index changes fastest.

```fortran
program grid
  implicit none
  integer :: a(2, 3), i

  a = reshape([1, 2, 3, 4, 5, 6], [2, 3])
  do i = 1, 2
    print '(3I4)', a(i, :)
  end do
  print '(A, 3I4)', 'columns', sum(a, dim=1)
  print '(A, 2I4)', 'rows   ', sum(a, dim=2)
  print '(2I4)', shape(a)
end program grid
```

Output:
```text
   1   3   5
   2   4   6
columns   3   7  11
rows      9  12
   2   3
```

`reshape` puts the list into the shape 2 by 3, filling the first column first. A colon alone means the whole range. `sum(a, dim=1)` adds along the first dimension and leaves one number per column.

### Matrix product and useful functions

The star between two matrices multiplies element by element. The matrix product is a function.

```fortran
program products
  implicit none
  integer :: a(2, 2), i

  a = reshape([1, 3, 2, 4], [2, 2])
  do i = 1, 2
    associate (e => a * a, m => matmul(a, a))
      print '(2I4, A, 2I4)', e(i, :), '  | ', m(i, :)
    end associate
  end do
  print '(I0)', dot_product([1, 2, 3], [4, 5, 6])
end program products
```

Output:
```text
   1   4  |    7  10
   9  16  |   15  22
32
```

`associate` gives an expression a short name inside the block.

| Function | Gives |
|---|---|
| `sum`, `product`, `maxval`, `minval` | one value, or one per row or column with `dim` |
| `count(mask)`, `any(mask)`, `all(mask)` | how many are true, at least one, all |
| `pack(a, mask)` | the elements that pass, as a list |
| `merge(x, y, mask)` | x where true, y where false |
| `transpose(a)`, `matmul(a, b)` | rows and columns exchanged, matrix product |
| `size(a)`, `size(a, 1)` | all elements, number of rows |
| `cshift(a, 1)` | shifted in a ring |

Many of them take a mask directly: `sum(a, mask=a > 0)` adds only the positive elements.

### Indexes are not checked by default

Reading `stock(5)` from an array with four elements is an error, but normally nobody reports it. You read some other number from memory, or you overwrite another variable. Turn on `-fcheck=bounds` while you test. The program then stops and names the line, the array and the index.

### Exercise

For `temps = [18.0, 35.0, 22.0, 41.0]`, print how many values are above 30, their mean, and the array with these values replaced by 30.

### Solution

```fortran
program heat
  implicit none
  real :: temps(4) = [18.0, 35.0, 22.0, 41.0]
  integer :: n

  n = count(temps > 30.0)
  print '(I0)', n
  if (n > 0) print '(F5.1)', sum(temps, mask=temps > 30.0) / n
  print '(4F6.1)', min(temps, 30.0)
end program heat
```

Output:
```text
2
 38.0
  18.0  30.0  22.0  30.0
```

`min` works on each element, with 30 as the partner every time. The test for `n > 0` prevents a division by zero.

### Key points

- Operations on arrays work element by element and need equal shapes.
- Sections such as `a(2:5)` include both ends.
- `*` is not the matrix product. Use `matmul`.
- Arrays are stored column by column, so the first index changes fastest in memory.
- Test with `-fcheck=bounds`, because wrong indexes are not reported otherwise.

### Questions

Question: Two matrices are multiplied with the star operator and the answer is wrong. What is the likely reason?
Answer: The star operator multiplies element by element. The matrix product needs the matmul function or a library routine.

Question: What happens when a Fortran program writes past the end of an array?
Answer: By default nothing is checked, so it overwrites other memory. The program may crash later at another place or give wrong results. Compiling with bounds checks makes it stop at the wrong access.

Question: What does maxloc return for a one dimensional array?
Answer: Without the dim argument it returns an array with one element that holds the position. With dim=1 it returns a single integer, which is what you usually want. The position counts from 1, even if the array has another lower bound.

Question: How do you calculate the mean of only the positive elements?
Answer: Use a mask: sum(x, mask=x > 0) / count(x > 0). Check that the count is not zero first, because dividing by zero gives NaN or stops the program.
