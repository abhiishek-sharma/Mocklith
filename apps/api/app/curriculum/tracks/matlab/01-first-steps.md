---
title: First steps with MATLAB
level: basic
---

## Start MATLAB and run a script
MATLAB is a program and a language for calculations with matrices. Engineers use it to analyze measurements, design controllers, process signals and images, and draw the results. You type a formula almost as it stands in a textbook and see the answer at once. The language, the editor, the help and the plots come together in one window.

### The parts of the window

- The **Command Window** runs one line at a time after the prompt `>>`.
- The **Workspace** lists the variables you have made, with their sizes.
- The **Editor** holds your files, which end in `.m`.
- The **Current Folder** is where MATLAB looks for your files first.

If you type `x = 5`, MATLAB stores the value and shows it. A semicolon at the end of the line stores it silently. Without a name, as in `3 * 4`, the result goes into a variable called `ans`.

| Command | Does |
|---|---|
| `help mean`, `doc mean` | short help, full page with examples |
| `whos` | variables with size and type |
| `clear`, `clc` | delete the variables, clean the window |
| `format long` | show about 15 digits in place of 5 |
| `which name` | shows which file a name refers to |
| `close all` | close all figure windows |

`format` changes only what you see. The stored number always has about 16 digits.

### A script

A **script** is a file with commands. Save this as `rides.m` and run it by typing `rides`, or with the Run button.

```matlab
% Average speed of three rides
distance = [12.5 8 20.5];   % km
hours = [0.5 0.4 1];
speed = distance ./ hours;

fprintf('Ride %d: %.1f km/h\n', [1:3; speed]);
fprintf('Total: %.1f km\n', sum(distance));
```

Output:
```text
Ride 1: 25.0 km/h
Ride 2: 20.0 km/h
Ride 3: 20.5 km/h
Total: 41.0 km
```

- `%` starts a comment. Two percent signs, `%%`, start a new section, which you can run alone in the editor.
- Square brackets make an array. The three distances are one variable.
- `./` divides element by element. The dot is important, and a later lesson explains it.
- `fprintf` prints text from a template. `%d` is a whole number, `%.1f` a number with one decimal, `%s` a text, `%g` a short form, and `\n` ends the line.

`fprintf` repeats its template until all values are used. Here the values form a matrix with two rows, the ride numbers and the speeds, and it is read column by column: 1, 25, then 2, 20, then 3, 20.5. That is how one line prints a table.

`disp(x)` shows a value without its name. It is quick, but you cannot choose the digits.

### The workspace trap

A script shares its variables with the Command Window. If a variable `n` is left over from this morning, a script that forgets to set `n` will still run, with the wrong value. So run `clear` before the final test, and put lasting code into functions, which have their own variables.

The name of a file matters too. If you save a script as `mean.m`, it hides the built-in function `mean`, and other code breaks in strange ways. The same happens when you name a variable `sum` or `max`. `which mean` shows what the name points at, and `clear mean` removes the variable.

### Files, live scripts and toolboxes

A **live script**, with the ending `.mlx`, mixes code, text, formulas and plots in one document. It is good for a report. Plain `.m` files are better for code that is shared, because every tool can compare two versions of them.

MATLAB finds a function if its file is in the current folder or on the **path**, a list of folders. `addpath('tools')` adds one for this session.

Special fields need a **toolbox**, a product that is added to MATLAB, for example for signals, statistics, images or control. `ver` lists what you have. A script that uses a toolbox fails on a computer without it, so note the needed ones at the top. **Simulink** is a separate product, in which you draw a system as connected blocks and simulate it over time.

**GNU Octave** is a free program that runs most basic MATLAB code. The examples in this course avoid features that only one of them has, except where the text says so.

### Exercise

A tank is filled with 40, 35 and 25 liters. Write a script that stores the amounts in one variable and prints `3 fillings, 100 liters`, with both numbers calculated.

### Solution

```matlab
amounts = [40 35 25];
fprintf('%d fillings, %d liters\n', numel(amounts), sum(amounts));
```

Output:
```text
3 fillings, 100 liters
```

`numel` gives the number of elements.

### Key points

- A semicolon hides the result, and `ans` holds a result without a name.
- `fprintf` reuses its template and reads a matrix column by column.
- A script shares the workspace, a function does not.
- Do not give files or variables the names of built-in functions.

### Questions

Question: What is the difference between a script and a function in MATLAB?
Answer: A script runs in the workspace of whoever calls it, so it can use and overwrite variables there. A function has its own workspace and communicates only through inputs and outputs. That makes functions easier to test and reuse.

Question: A script works on your computer and fails for a colleague with an undefined variable. Why?
Answer: The variable was probably left in your workspace from earlier work. Running clear before the script shows the error on your side too. The fix is to set the variable in the script or pass it to a function.

Question: What does format long change?
Answer: Only the display of numbers in the Command Window. Values are stored in double precision with about 16 significant digits in any case, and calculations are the same.

## Create and index matrices
Nearly every MATLAB value is an array. A single number is a 1 by 1 matrix, a list of measurements is a row or a column, and a gray image is a large matrix. When you can build arrays and pick parts of them with confidence, half of the language is yours.

### Build arrays

Commas or spaces separate columns, and semicolons separate rows.

```matlab
A = [11 12 13; 21 22 23];
x = 0:0.25:1;
B = [A; 31 32 33];

fprintf('%s\n', mat2str(size(A)));
fprintf('%s\n', mat2str(x));
fprintf('%s\n', mat2str(B(:, 3)));
fprintf('%s\n', mat2str([zeros(1, 2) ones(1, 2)]));
```

Output:
```text
[2 3]
[0 0.25 0.5 0.75 1]
[13;23;33]
[0 0 1 1]
```

`mat2str` turns a matrix into text, which is handy for printing. `size` gives the numbers of rows and columns, always in that order. The colon form `start:step:end` makes a row. Square brackets also join arrays: a semicolon puts B's new row below A.

| Call | Result |
|---|---|
| `zeros(2, 3)`, `ones(2, 3)` | filled with 0, filled with 1 |
| `eye(3)` | 1 on the diagonal, 0 elsewhere |
| `linspace(0, 1, 5)` | 5 values from 0 to 1, both ends included |
| `rand(2, 3)`, `randn(2, 3)` | random values, uniform or normal |
| `repmat([1 2], 2, 1)` | the row repeated twice |
| `reshape(x, 2, 3)` | the same elements in another shape |

`zeros(3)` makes a 3 by 3 matrix, not three zeros. For a row, write `zeros(1, 3)`.

Use `linspace` when the number of points matters and the colon when the step matters. With a step such as 0.1, rounding can decide whether the last point is included.

### Pick elements

Indexes start at 1 and stand in round brackets, first the row, then the column.

```matlab
A = [11 12 13; 21 22 23];
fprintf('%d\n', A(2, 3));
fprintf('%s\n', mat2str(A(end, :)));
fprintf('%s\n', mat2str(A(:, [1 3])));
fprintf('%d\n', A(3));
fprintf('%s\n', mat2str(A(:)'));
```

Output:
```text
23
[21 22 23]
[11 13;21 23]
12
[11 21 12 22 13 23]
```

A colon alone means "all", and `end` is the last index. You can index with a list, such as columns 1 and 3.

`A(3)` uses a single index. MATLAB stores a matrix **column by column**, so the order in memory is 11, 21, 12, and element 3 is 12. `A(:)` gives all elements as one column in that order. The apostrophe turns the column into a row for printing.

### Change, grow and delete

```matlab
v = [5 6 7];
v(2) = 60;
v(end + 1) = 8;
v(1) = [];
fprintf('%s\n', mat2str(v));

M = zeros(2, 2);
M(1, :) = [3 4];
M(:, 2) = 9;
fprintf('%s\n', mat2str(M));

w = [1 2];
w(5) = 7;
fprintf('%s\n', mat2str(w));
```

Output:
```text
[60 7 8]
[3 9;0 9]
[1 2 0 0 7]
```

Assigning `[]` deletes elements, or whole rows with `M(2, :) = []`. Assigning past the end makes the array larger and fills the gap with zeros. That is convenient, and it also hides typing errors in an index. Reading past the end is always an error.

### Rows, columns and shape

`[1 2 3]` is a row and `[1; 2; 3]` a column. Many functions treat them alike, but some operations do not, and mixing them is the most frequent beginner's problem. `x'` changes one into the other. For complex numbers it also flips the sign of the imaginary part, so use `x.'` when you want only the exchange. `x(:)` always gives a column, whatever x was. Many functions start with this line to accept both.

`length(A)` is the longest dimension, so for a matrix its meaning depends on the shape. Prefer `size(A, 1)` for rows, `size(A, 2)` for columns, and `numel(A)` for the number of all elements. `isempty(A)` tests for an array without elements.

### Exercise

From `grades = [7 9 6; 8 5 10]`, where each row is a student and each column a test, print the second student's grades, everybody's last test, and the matrix without the first test.

### Solution

```matlab
grades = [7 9 6; 8 5 10];
fprintf('%s\n', mat2str(grades(2, :)));
fprintf('%s\n', mat2str(grades(:, end)));
grades(:, 1) = [];
fprintf('%s\n', mat2str(grades));
```

Output:
```text
[8 5 10]
[6;10]
[9 6;5 10]
```

### Key points

- Semicolons separate rows, spaces or commas separate columns.
- Indexes start at 1 in the order row, column, and `end` is the last one.
- Matrices are stored column by column, which defines the order of `A(:)`.
- Writing past the end grows an array and fills the gap with zeros.
- Use `numel` and `size`, not `length`, for matrices.

### Questions

Question: What does A(:) return, and in which order?
Answer: It returns all elements as one column. The order is column by column, because that is how MATLAB stores arrays. For [1 2; 3 4] the result is 1, 3, 2, 4.

Question: What happens when you assign to an index past the end of an array, and when you read from it?
Answer: Assigning makes the array larger and fills missing elements with zero. Reading gives an error. So a wrong index on the left side can stay unnoticed.

Question: What is the difference between x' and x.' ?
Answer: x' is the conjugate transpose, which exchanges rows and columns and also changes the sign of the imaginary parts. x.' only exchanges rows and columns. For real numbers they give the same result.

Question: Why is length a risky function for matrices?
Answer: It returns the largest dimension. For a 3 by 100 matrix that is the number of columns, and for a 100 by 3 matrix it is the number of rows. size with a dimension, or numel, says exactly what you mean.

## Calculate with whole arrays
In MATLAB you seldom write a loop to add two lists. You add the lists. This lesson shows the two kinds of multiplication, how arrays of different shape combine, and how a condition selects data.

### Matrix and element operations

The plain `*` is matrix multiplication, so the inner sizes must agree. Add a dot, as in `.*`, `./` or `.^`, to work element by element.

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

The first element of `A * B` is 1 * 10 + 2 * 30 = 70, the first row of A combined with the first column of B. The apostrophe is there because `fprintf` reads by column, and we want to print rows.

| Operator | Element by element | As matrices |
|---|---|---|
| multiply | `A .* B` | `A * B` |
| divide | `A ./ B` | `A / B`, `A \ B` (solve systems) |
| power | `A .^ 2` | `A ^ 2` is `A * A` |

`+` and `-` always work element by element. With a single number, `2 * A` and `2 .* A` are the same. Functions such as `sqrt`, `exp`, `sin`, `abs` and `round` accept a whole array.

### Different shapes combine

When one side has size 1 in a direction, MATLAB stretches it to fit. This is called **implicit expansion**.

```matlab
row = [1 2 3];
column = [10; 20];
fprintf('%s\n', mat2str(row + column));

M = [1 5; 3 7];
fprintf('%s\n', mat2str(M - mean(M)));
```

Output:
```text
[11 12 13;21 22 23]
[-1 -1;1 1]
```

`mean(M)` is a row with the mean of each column, here `[2 6]`. Subtracting it centers each column. This is short and useful.

It is also the usual trap. If `x` is a row and `y` a column by accident, `x + y` does not fail. It makes a big matrix. When a result has a surprising size, check the shapes with `size`.

### Sums and other summaries

```matlab
M = [1 5; 3 7];
fprintf('%s\n', mat2str(sum(M)));
fprintf('%s\n', mat2str(sum(M, 2)));
fprintf('%d\n', sum(M(:)));

[top, place] = max([3 9 4]);
fprintf('%d at %d\n', top, place);
fprintf('%s\n', mat2str(cumsum([1 2 3])));
```

Output:
```text
[4 12]
[6;10]
16
9 at 2
[1 3 6]
```

`sum`, `mean`, `max`, `min`, `any` and `all` work down the columns by default. A second argument of 2 works along the rows, though `max(M, [], 2)` needs the empty brackets, since `max(M, 2)` compares each element with 2. For a single row, they work along the row. That exception causes bugs: if a matrix happens to have one row, `sum(M)` gives one number. Write the dimension, `sum(M, 1)`, in code that must handle any size.

### Selecting data with conditions

A comparison on an array gives a **logical array** of the same size, with true where the condition holds. You can use that array as an index.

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

`temps(hot)` returns the matching values, and assigning to the same selection changes them. This replaces many loops with an `if` inside. `nnz` counts the elements that are not zero, so it counts how many passed.

Combine conditions with `&` and `|`, which work on each element, and turn one around with `~`. The doubled forms `&&` and `||` are for single true or false values in an `if`. `find(hot)` gives the positions, here 2 and 4. Use it only when you need the positions themselves.

Not equal is written `~=`. Do not compare calculated decimal numbers with `==`. A later lesson explains why and what to do.

### Number types

Numbers are **double** by default, also when you write `5`. Other types save memory, for example `single`, `int32` and `uint8` for images. Integer types behave in their own way: `int32(7) / int32(2)` rounds to 4, and `uint8(200) + uint8(100)` stops at the maximum, 255. Convert image data with `double(img)` before you calculate.

### Exercise

`volts = [1.2 -0.4 3.9 0.8]` holds measurements. Set the negative ones to 0, then print the values above 1 and the mean of all four with three decimals.

### Solution

```matlab
volts = [1.2 -0.4 3.9 0.8];
volts(volts < 0) = 0;
fprintf('%.1f\n', volts(volts > 1));
fprintf('mean %.3f\n', mean(volts));
```

Output:
```text
1.2
3.9
mean 1.475
```

`max(volts, 0)` does the first step too, since it compares each element with 0.

### Key points

- `*`, `/` and `^` are matrix operations, and the dot makes them work element by element.
- A row and a column combine to a matrix without an error, so check sizes.
- Summaries work down the columns unless you give a dimension.
- A logical array picks or changes the elements where it is true.

### Questions

Question: What is the difference between A * B and A .* B for two square matrices?
Answer: A * B is matrix multiplication, which combines rows of A with columns of B. A .* B multiplies the elements that sit in the same position.

Question: How do you replace every value above 30 in an array without writing a loop?
Answer: Compare the array with 30 to get a logical array, and use it as an index in an assignment, as in temps(temps > 30) = 30. Only the elements where the condition is true are changed.

Question: You add two vectors of 1,000 elements and get a 1,000 by 1,000 matrix. What happened?
Answer: One is a row and the other a column, and implicit expansion combined every element with every other. Make both the same shape, for example with x(:) + y(:).

Question: Why does code that uses sum(M) sometimes fail for data with one row?
Answer: sum works down the columns, but for a single row it adds the whole row and returns one number. Writing sum(M, 1) gives the sum per column for every size.

## Functions, conditions and loops
A script is fine for one evening. When you want to use the same calculation in several places, you need a function. It takes inputs, returns outputs, and leaves the rest of your workspace alone.

### Write a function

```matlab
weights = [1 5];

function price = shipping(weight, express)
    if nargin < 2
        express = false;
    end
    if weight <= 0
        error('shop:weight', 'weight must be positive');
    end
    if weight < 2
        price = 4;
    else
        price = 7;
    end
    if express
        price = 2 * price;
    end
end

fprintf('%d\n', shipping(weights(1)));
fprintf('%d\n', shipping(weights(2), true));
```

Output:
```text
4
14
```

The first line of a function names the output, the function and the inputs. There is no `return value`: whatever `price` holds at the end is the result. A plain `return` leaves early. `nargin` is the number of inputs that the caller gave, which is the classic way to make an input optional.

Where may a function stand?

- In its own file with the same name, `shipping.m`. Then every script on the path can call it.
- Below other functions in a file, as a **local function** that only this file can use.
- In a script file. Current versions, since R2024a, allow it anywhere in the script. In older ones it must stand at the end, after all commands.

### Several outputs

```matlab
data = [4 9 2];

function [low, high, range] = limits(x)
    low = min(x);
    high = max(x);
    range = high - low;
end

[a, b] = limits(data);
fprintf('%d %d\n', a, b);
[~, ~, r] = limits(data);
fprintf('%d\n', r);
```

Output:
```text
2 9
7
```

The caller decides how many outputs to take. `~` skips one that you do not need. If you write `x = limits(data)`, you get only the first.

### Check the inputs

Newer code uses an **arguments block** in place of `nargin`:

```matlab
function price = shipping(weight, express)
    arguments
        weight (1, 1) double {mustBePositive}
        express (1, 1) logical = false
    end
    price = 7;
    if weight < 2, price = 4; end
    if express, price = 2 * price; end
end
```

It checks size, type and value, sets defaults, and gives clear error messages. `(1, 1)` means a single value.

### Function handles

A **function handle** is a value that refers to a function, so you can pass it to other functions. You write `@name` or define a short function on the spot, an **anonymous function**.

```matlab
rate = 1.2;
gross = @(net) net * rate;
rate = 99;
fprintf('%.1f\n', gross(10));

squares = arrayfun(@(n) n^2, 1:3);
fprintf('%s\n', mat2str(squares));
lengths = cellfun(@numel, {'tea', 'coffee'});
fprintf('%s\n', mat2str(lengths));
```

Output:
```text
12.0
[1 4 9]
[3 6]
```

The handle keeps the value that `rate` had when it was created. Changing `rate` later has no effect. `arrayfun` calls a function for each element of an array, and `cellfun` does so for a cell array, which the next chapter explains.

### Conditions and loops

```matlab
unit = 'cm';
switch unit
    case {'mm', 'cm'}
        disp('small unit');
    case 'm'
        disp('large unit');
    otherwise
        disp('unknown unit');
end

total = 0;
for k = 10:-3:1
    if k == 4
        continue
    end
    total = total + k;
end
fprintf('%d\n', total);

n = 0;
while 2^n < 100
    n = n + 1;
end
fprintf('%d\n', n);
```

Output:
```text
small unit
18
7
```

`switch` compares with `==` for numbers and by full text for characters. A case in curly brackets matches any of its values. Unlike in C, only one case runs, and no `break` is needed.

`for` goes over the **columns** of what you give it. For a row this means each element. For a column vector the loop runs only once, with the whole column. So write `for k = 1:numel(x)`, or turn the vector into a row.

An `if` on an array is true only when all elements are true and the array is not empty. Say what you mean with `any(...)` or `all(...)`. `if a = 5` is an error, since a comparison needs `==`.

### Exercise

Write `grade(points)` that returns `'A'` from 90, `'B'` from 70 and `'C'` below. Then use it on `[95 70 12]` in a loop and print the letters in one line.

### Solution

```matlab
points = [95 70 12];

function letter = grade(p)
    if p >= 90
        letter = 'A';
    elseif p >= 70
        letter = 'B';
    else
        letter = 'C';
    end
end

result = '';
for k = 1:numel(points)
    result(k) = grade(points(k));
end
fprintf('%s\n', result);
```

Output:
```text
ABC
```

### Key points

- The function line names outputs and inputs, and an output is returned by assigning to it.
- A function has its own workspace.
- An anonymous function keeps the values of outside variables from the moment of its creation.
- `for` walks over columns, so loop over `1:numel(x)`.
- `if` on an array is true only if all elements are true.

### Questions

Question: How do you make an input of a MATLAB function optional?
Answer: The classic way is to test nargin and set a default if the input was not given. Newer code uses an arguments block with a default value, which also checks size and type.

Question: You define f = @(x) a * x, then change a. What does f use?
Answer: It uses the value that a had when the handle was created. Anonymous functions copy the variables they need at that moment. To use the new value, create the handle again.

Question: A for loop over a vector runs only once. Why?
Answer: The vector is a column, and for goes over columns, so the loop variable is the whole vector. Loop over 1:numel(x) and index, or use x(:).' to make a row.

Question: What does if x > 0 do when x is an array?
Answer: The body runs only if the condition holds for every element and the array is not empty. It is clearer to write any(x > 0) or all(x > 0).
