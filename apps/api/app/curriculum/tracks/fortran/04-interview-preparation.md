---
title: Interview preparation
level: advanced
---

## Fortran interview questions and scenarios
Fortran jobs exist at weather services, research centers, car and aircraft makers, energy companies and banks with old risk models. The interviewer is often a scientist or engineer. They want to know three things: whether you can read old code without fear, whether your numbers are right, and whether you understand what makes a program fast.

### How the topic is asked

1. **Language basics**: `implicit none`, kinds, intents, modules, allocatable arrays.
2. **Reading**: you get a page of old code and explain what it does and what is dangerous.
3. **Numerics**: precision, tolerance, stability, tests.
4. **Performance**: memory order, vector instructions, OpenMP and MPI.
5. **Working with others**: how you change a program whose results are trusted.

### Predict the output

```fortran
program surprises
  implicit none
  integer :: i, a(4) = [1, 2, 3, 4]

  print '(F4.1)', 1 / 2 * 4.0
  print '(I0)', 2**3**2
  print '(I0)', -2**2
  do i = 1, 3
  end do
  print '(I0)', i
  print '(I0)', size(a(3:2))
  a(2:4) = a(1:3)
  print '(4I3)', a
  print '(I0)', nint(2.5)
  print '(L1)', 'ab' == 'ab '
end program surprises
```

Output:
```text
 0.0
512
-4
4
0
  1  1  2  3
3
T
```

- `1 / 2` is an integer division and gives 0 before the real number is reached.
- Powers are worked out from the right: 2**(3**2).
- The power binds more tightly than the minus sign.
- After a complete loop, the variable is one step past the end.
- A section whose start lies after its end is empty, and this is not an error.
- The right side is read completely before the assignment, so the shift is correct. A simple loop from 2 to 4 would copy the first value everywhere.
- `nint` rounds halves away from zero.
- Comparing texts ignores blanks at the end.

### Pairs that are easy to confuse

| Pair | Difference |
|---|---|
| `a * b` and `matmul(a, b)` | per element, matrix product |
| `0.1` and `0.1_dp` | 7 digits, 15 digits |
| `mod` and `modulo` | sign of the first, sign of the second |
| `x(:)` and `x(*)` as argument | brings its shape, has no known size |
| `allocatable` and `pointer` | owns its memory, refers to memory |
| `type(t)` and `class(t)` | exactly this type, also its extensions |
| `stop` and `error stop` | normal end, failure |
| `pure` and `elemental` | no side effects, also works on whole arrays |
| `.f` and `.f90` | fixed form, free form |

### Scenario: a page of old code

"Here is a routine from 1982. What do you see?" Read in this order and speak while you do it. First the interface: which arguments go in, which come out, and is the size of the arrays passed correctly? Then the hidden inputs: `COMMON` blocks and `SAVE`. Then undeclared variables, and names that differ in one letter. Then the constants: single precision numbers in a double precision formula. Then the control flow: draw the jumps, and say which loop or `if` each of them really is. Finish with what you would do first, and it is not a rewrite. It is a test case with a known answer.

### Scenario: the results changed

"After the move to a new cluster, the energy differs in the eighth digit. The scientists are worried." Ask for the agreed tolerance, and whether the old machine gave the same digits every time. Then compare step by step: the same input, compiler options, libraries and number of processes. Run the program with one process on both machines. If those results agree, the order of additions in the parallel sum is the reason. If not, compile without optimization and with checks. Explain to the scientists that both results are equally close to the truth if the difference is below the error of the method. Offer a reproducible sum for tests if they need equal digits.

### Scenario: make it twice as fast

"This model needs ten hours. It has to finish in five." Start with a profile. If one loop takes most of the time, look at its memory order, at temporary copies and at divisions. Look for homemade matrix code that BLAS can replace. Check input and output, because writing text files in every step is a frequent surprise. Then add OpenMP to the outer loop that takes the most time. Work out with Amdahl's law what is possible before you promise a factor of two. After each change, run the tests and note the time.

### Scenario: Fortran or something else?

"Should we rewrite our model in C++ or Python?" Name the costs: years of work, new errors, and the need to prove that the results are the same. Name real reasons to move: no people who know the language, a need for graphics cards that the current code cannot use, or an architecture that blocks new features. Offer the middle way: modernize to modules, add tests, give it a clean interface, and call it from Python. Many teams get most of the benefit from that.

### Before the interview

- Write from memory a module with a subroutine, intents and an assumed-shape array.
- Be able to explain the hidden `save` and the kind of constants. These two come up in almost every interview.
- Prepare one story of a wrong number that you hunted down.
- Know which numerical methods the group uses, and refresh how to test them.

### Exercise

Write a pure function `is_sorted(x)` that returns true if a real array never decreases. It must work for empty arrays and use no loop. Test it with 1, 2, 2, 5 and with 3, 1.

### Solution

```fortran
program sorted
  implicit none
  print '(L1)', is_sorted([1.0, 2.0, 2.0, 5.0])
  print '(L1)', is_sorted([3.0, 1.0])
  print '(L1)', is_sorted([real ::])
contains
  pure logical function is_sorted(x)
    real, intent(in) :: x(:)
    is_sorted = all(x(2:) >= x(:size(x) - 1))
  end function is_sorted
end program sorted
```

Output:
```text
T
F
T
```

The two sections are the array without its first and without its last element. For an empty array both are empty, and `all` of nothing is true. `[real ::]` is an empty array of type real. Mention that a `NaN` makes the result false, since every comparison with it is false.

### Key points

- Read old code from the outside in: arguments, hidden inputs, declarations, constants, control flow.
- Name a test or a tolerance before you name a change.
- Know the classic traps: integer division, constants without a kind, hidden `save`, overlapping arguments.
- Profile first, and use Amdahl's law before you promise a speedup.

### Questions

Question: What is the difference between an assumed-shape and an assumed-size array?
Answer: An assumed-shape argument, x(:), receives its size from the caller, needs a known interface and can be checked. An assumed-size argument, x(*), knows only where the data starts, so the size must be passed separately and whole-array operations are not possible. New code uses the first.

Question: How do you ensure that a whole program uses the same precision?
Answer: One module defines the kind, for example dp from iso_fortran_env, and every other module uses it. Constants carry the suffix _dp. Compiler warnings about conversions find the places that were missed. Options that silently change the default kind are a last resort for old code.

Question: Name three errors that putting code into modules reveals.
Answer: Calls with a wrong number or type of arguments, arrays passed where a single value is expected, and changes to arguments that are declared as input. With an unchecked external routine, all three compile and fail at run time.

Question: Why does a(2:4) = a(1:3) work, although the ranges overlap?
Answer: The standard says that the right side is evaluated completely before the assignment. The compiler uses a temporary copy or runs the loop backward. The rule about overlapping arguments applies to procedure calls, not to array assignments.

Question: How would you explain to a new colleague why the team still uses Fortran?
Answer: The code holds decades of tested knowledge, and it runs fast on the machines we use. The language has modern features such as modules, objects and parallel loops, so old parts can be improved step by step. Replacing it would cost years and would have to reproduce the same results.
