---
title: Interview preparation
level: advanced
---

## MATLAB interview questions and scenarios
MATLAB interviews are mostly held for engineering roles: control, signals, vehicles, medical devices, energy. The language is only half of the talk. The interviewer wants to see that you can turn a physical question into matrices, choose a method, and tell whether the answer is right.

### How the topic is asked

1. **Basics in quick questions**: the dot operators, indexing, cell and struct, script and function.
2. **Small tasks at the keyboard**: find peaks, remove outliers, count events, without a loop if possible.
3. **Numerics**: why a result is wrong, which solver, which tolerance.
4. **Working method**: how you test, how you share code, how you move an algorithm to a product.

### Predict the output

```matlab
x = [1 2 3];
fprintf('%s\n', mat2str(x * x'));
fprintf('%s\n', mat2str(x' * x));
fprintf('%s\n', mat2str(size(zeros(3))));
fprintf('%d\n', numel('tea'));

a = 1:5;
a([2 4]) = [];
fprintf('%s\n', mat2str(a));
fprintf('%d\n', isempty(find(x > 5)));
fprintf('%d\n', int32(5) / int32(2));
fprintf('%d\n', sum([true true false]));
```

Output:
```text
14
[1 2 3;2 4 6;3 6 9]
[3 3]
3
[1 3 5]
1
3
2
```

- A row times a column is one number, and a column times a row is a full matrix.
- `zeros(3)` is square. `zeros(1, 3)` is a row.
- Deleting several elements uses the original positions, so 2 and 4 both go.
- Integer division rounds to the nearest whole number, and 2.5 becomes 3. In C it would be 2.
- `sum` of logical values counts them.

### Pairs that are easy to confuse

| Pair | Difference |
|---|---|
| `*` and `.*` | matrix product, element by element |
| `\` and `inv` | solves directly, builds the inverse |
| `c(1)` and `c{1}` | a cell, its content |
| `'a'` and `"a"` | characters, string |
| `&` and `&&` | per element, single values with early stop |
| value and handle class | copied, shared |
| `length` and `numel` | largest dimension, all elements |
| `fft` and `filter` | shows frequencies, changes the signal |
| `parfor` and `for` | independent steps on workers, in order |

### Scenario: from prototype to product

"You have a working algorithm in MATLAB. It must run on a small controller in a device." Say that you would first freeze the behavior with tests: recorded inputs and the expected outputs. Then remove what the controller cannot do, such as arrays that change size, large memory and file access. Choose `single` or fixed-point numbers and check how much precision is lost. Then either generate C code with MATLAB Coder or Simulink, or write the C code by hand. Run the same tests on the generated code and on the device itself, and compare within a tolerance. Measure time and memory on the target and not on your computer.

### Scenario: two people get different results

"The same script gives another answer on a colleague's computer." Go through the likely causes in order. Old variables in the workspace: run it after `clear`. A different function with the same name earlier on the path: `which -all name` shows it. Different versions of MATLAB or of a toolbox: compare `ver`. Random numbers without a fixed start: set `rng(1)`. Different input files. If only the last digits differ, it may be the order of additions on several cores, and that is harmless. If the third digit differs, suspect an ill-conditioned problem.

### Scenario: a slow analysis

"The evaluation of one test drive takes two hours." Start the profiler on a short part of the data. Typical findings are arrays that grow, `readtable` inside a loop, and plots drawn in every step. Preallocate, read once, draw at the end. Then vectorize the inner loop if it stays readable. If each drive is independent, use `parfor` over the files. Report the time before and after, and check that the results are identical.

### Scenario: judge a fit

"A student fits 10 points with a polynomial of degree 9 and is proud of zero error." Explain that a polynomial with 10 factors goes through any 10 points, noise included, so zero error proves nothing. Between the points and outside of them the curve swings widely. Use the lowest degree that leaves no pattern in the residuals, keep some points out of the fit as a test, and prefer a formula from physics when one exists.

### Before the interview

- Repeat the mathematics of the role: linear systems, least squares, Fourier transform, differential equations, statistics.
- Prepare one project: the question, the data, the method, how you checked it, what it changed.
- Practice at the keyboard without the workspace of an old session.
- Read the job text for toolboxes and Simulink, and say honestly what you have used.

### Exercise

Write `longest_run(x)` that returns the length of the longest block of ones in a row of zeros and ones, without a loop. `longest_run([1 1 0 1 1 1 0])` is 3, and for only zeros it is 0.

### Solution

```matlab
signal = [1 1 0 1 1 1 0];

function n = longest_run(x)
    edges = diff([0 x(:).' 0]);
    starts = find(edges == 1);
    stops = find(edges == -1);
    n = max([0 stops - starts]);
end

fprintf('%d\n', longest_run(signal));
fprintf('%d\n', longest_run([0 0]));
```

Output:
```text
3
0
```

The zeros at both ends make sure that every block has a start and a stop. `x(:).'` accepts rows and columns. The extra 0 in `max` gives an answer when there is no block. Explain these three details aloud, since they show that you think about edge cases.

### Key points

- Say the shapes aloud when you predict a matrix result.
- For every numeric answer, name how you would check it.
- Separate harmless differences in the last digits from real errors.
- Know how a prototype becomes a product: tests first, then fixed sizes and types, then C code.

### Questions

Question: What is the difference between x*x' and x'*x for a row vector x?
Answer: x*x' is a single number, the sum of the squares. x'*x is a square matrix with the product of every pair of elements. Swapping them is a common source of unexpected sizes.

Question: How do you make results with random numbers repeatable?
Answer: I set the generator at the start with rng and a fixed number. In parfor loops each worker has its own stream, so I create streams for the loop steps if the result must not depend on the number of workers.

Question: Your colleague adds all project folders to the path with subfolders. What can go wrong?
Answer: Functions with the same name in different folders hide each other, and the order of the path decides which one runs. Old copies are used by accident. A MATLAB project, packages with a plus folder and which -all help to keep control.

Question: How do you explain the result of a simulation to someone who doubts it?
Answer: I show a case with a known answer that the simulation reproduces, then how the result changes with a finer step and with the uncertain inputs. I state the assumptions and the range in which they hold. If measurements exist, I plot them together with the simulation.

Question: Which parts of a MATLAB program cannot be turned into C code easily?
Answer: Arrays whose size is not known in advance, functions without support for code generation, file access, plots and errors that are caught. I separate the algorithm from input and output, fix the sizes, and check with the code generation report.
