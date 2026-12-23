---
title: MATLAB
group: languages
summary: Solve engineering problems with matrices, plots and numerical tools.
aliases: GNU Octave, MATLAB scripting
---

# Basic

## Matrix and element operations
Nearly every MATLAB value is an array. A single number is a 1 by 1 matrix. Commas or spaces separate columns, and semicolons separate rows. Indexes start at 1. The plain `*` is matrix multiplication, so the inner sizes must agree. Add a dot, as in `.*`, `./` or `.^`, to work element by element. The usual trap is mixing a row and a column. In current MATLAB, adding a 1 by 3 row to a 3 by 1 column does not fail. It expands both into a 3 by 3 matrix, so check shapes with `size`.

```matlab
A = [1 2; 3 4];
B = [10 20; 30 40];

fprintf('%d %d\n', (A * B)');
fprintf('%d %d\n', (A .* B)');
```

Output:
```text
70 100
150 220
10 40
90 160
```

Question: What is the difference between A * B and A .* B for two square matrices?
Answer: A * B is matrix multiplication, which combines rows of A with columns of B. A .* B multiplies the elements that sit in the same position.

## Selecting data with conditions
A comparison on an array gives a logical array of the same size, with true where the condition holds. You can use that array as an index. `temps(temps > 30)` returns only the matching values, and you can assign to the same selection to change them. This replaces many loops with an `if` inside. Combine conditions with `&` and `|`, which work on each element. The doubled forms `&&` and `||` are for single true or false values in an `if`. Use `find` only when you need the positions themselves.

```matlab
temps = [18 35 22 41];
hot = temps > 30;

fprintf('%d\n', temps(hot));
temps(hot) = 30;
fprintf('%d\n', sum(temps));
fprintf('%d\n', nnz(hot));
```

Output:
```text
35
41
100
2
```

Question: How do you replace every value above 30 in an array without writing a loop?
Answer: Compare the array with 30 to get a logical array, and use it as an index in an assignment, as in temps(temps > 30) = 30. Only the elements where the condition is true are changed.

# Intermediate

## Preallocation and vectorized code
When you add one item at a time to an array in a loop, MATLAB may have to find a larger block of memory and copy everything again and again. Create the array at full size first with `zeros`, then fill it. This is preallocation. Vectorized code goes further and replaces the loop with one operation on whole arrays, which runs in compiled libraries. Loops are not always slow in current MATLAB, because it compiles code as it runs. So measure with `timeit` or the profiler, and do not turn clear code into an unreadable line for a small gain. A huge vectorized step can also use more memory than a loop.

```matlab
n = 5;
squares = zeros(1, n);
for k = 1:n
    squares(k) = k^2;
end

same = (1:n).^2;
fprintf('%d\n', isequal(squares, same));
fprintf('%d\n', sum(same));
```

Output:
```text
1
55
```

Question: Why is growing an array inside a loop slow, and what do you do instead?
Answer: MATLAB may need to allocate new memory and copy the old data each time the array grows. Create the array at its final size with zeros and fill it, or compute it in one vectorized step.

## Cell arrays, structs and tables
A normal matrix holds one type. For mixed data you have three common choices. A cell array holds anything in each cell. Curly braces `c{1}` give the content, while round brackets `c(1)` give a smaller cell array, and mixing them up is a common error. A struct uses named fields, which is good for one record or a set of options. A table holds columns that each have a name and a type, so it fits data loaded from a file with `readtable`. Prefer tables for rows of measurements, structs for settings, and cell arrays for lists of unlike items.

```matlab
row = {'Asha', 31, true};
fprintf('%s is %d\n', row{1}, row{2});
fprintf('%s\n', class(row(1)));
fprintf('%s\n', class(row{1}));

person.name = 'Ravi';
person.age = 40;
fprintf('%s is %d\n', person.name, person.age);
```

Output:
```text
Asha is 31
cell
char
Ravi is 40
```

Question: What is the difference between c{1} and c(1) for a cell array c?
Answer: c{1} gives the content of the first cell, such as a number or text. c(1) gives a cell array that contains that one cell, so using it as a number fails.

# Advanced

## Solving linear systems with backslash
To solve `A*x = b`, write `x = A \ b`. The backslash operator looks at the matrix and picks a suitable method, such as triangular solving, Cholesky, LU or QR. Do not write `inv(A) * b`. Computing the inverse takes more work and usually gives a larger error. For a matrix with more rows than columns, backslash gives the least squares answer. Watch the warning that the matrix is close to singular. Then small errors in the data become large errors in the answer, and `cond(A)` shows how bad it is. If you solve many systems with the same matrix, factor it once with `decomposition` and reuse it. Store matrices with mostly zeros as `sparse`.

```matlab
A = [2 1; 1 3];
b = [5; 10];

x = A \ b;
fprintf('%.1f\n', x);
fprintf('%d\n', norm(A * x - b) < 1e-10);
```

Output:
```text
1.0
3.0
1
```

Question: Why should you write A \ b instead of inv(A) * b?
Answer: Backslash chooses a solving method that fits the matrix and never builds the inverse. That takes less work and is usually more accurate, especially when the matrix is close to singular.

## Copy on write and handle objects
MATLAB passes arrays by value, but it does not copy them at once. The function gets a reference to the same memory, and a copy is made only when one side changes the data. So passing a big array to a function that only reads it is cheap, while changing one element of it can copy the whole array. Classes follow the same value rule unless they inherit from `handle`. Handle objects are shared: every variable points at the same object, so a change made in a function is seen by the caller. Use handles for things with an identity, such as a device or an open window, and value classes for plain data.

```matlab
classdef Counter < handle
    properties
        Count = 0
    end
    methods
        function increment(obj)
            obj.Count = obj.Count + 1;
        end
    end
end
```

Question: A function changes a property of an object, but the caller does not see the change. What is the likely reason?
Answer: The class is a value class, so the function changed its own copy. Either return the changed object and assign it in the caller, or make the class inherit from handle so all variables share one object.
