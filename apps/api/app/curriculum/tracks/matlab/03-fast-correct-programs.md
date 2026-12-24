---
title: Fast, correct and larger programs
level: advanced
---

## Preallocation, vectorized code and profiling
A program that needs a minute for a small test file may need a day for the real one. In MATLAB the largest gains come from two habits: do not let arrays grow, and let whole-array functions do the heavy work.

### Do not grow arrays

When you add one item at a time to an array in a loop, MATLAB may have to find a larger block of memory and copy everything again and again. Create the array at full size first with `zeros`, then fill it. This is **preallocation**.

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

The editor marks a growing array with an orange line and says that it changes size on every step. For a cell array, use `cell(1, n)`. If you do not know the final size, create a generous one and cut the rest at the end, or collect pieces in a cell array and join them once with `vertcat(parts{:})`.

### Vectorize

**Vectorized** code replaces the loop with one operation on whole arrays, which runs in compiled libraries. Typical steps are these.

| Loop does | Write |
|---|---|
| a formula per element | `y = a .* x + b` |
| an `if` per element | a logical index, `x(x < 0) = 0` |
| adds up | `sum`, `cumsum`, `dot` |
| compares neighbors | `diff(x)` or `x(2:end) - x(1:end-1)` |
| counts per group | `accumarray` |
| compares each with each | implicit expansion, `x(:) - y(:).'` |

```matlab
x = [3 7 7 2 9 9 9];
jumps = find(diff(x) ~= 0);
fprintf('%s\n', mat2str(jumps));

a = [1 4];
b = [0 5 6];
gaps = abs(a(:) - b(:).');
fprintf('%s\n', mat2str(gaps));
```

Output:
```text
[1 3 4]
[1 4 5;4 1 2]
```

`diff` gives the difference between neighbors, so `jumps` lists the positions after which the value changes. In `gaps`, a column of two minus a row of three gives a table with every combination.

### Loops are not always slow

Current MATLAB compiles code as it runs, so a simple loop over numbers is often as fast as the vectorized form. Do not turn clear code into an unreadable line for a small gain. A huge vectorized step can also use more memory than a loop: comparing 100,000 points with each other needs a matrix of 10 billion numbers, about 80 GB.

The order of loops matters for memory. Matrices are stored by column, so let the row index change fastest, in the inner loop.

### Measure

```matlab
f = @() sum(rand(1000), 2);
seconds = timeit(f);

profile on
run_analysis
profile viewer
```

`timeit` calls the function several times and returns a typical time. `tic` and `toc` measure a single run, which is good enough for long steps. The **profiler** shows how often each line ran and how long it took. Always start there, since the slow line is rarely the one you suspect. Frequent finds are reading the same file in a loop, growing arrays, and drawing a plot in every step.

### Use more hardware

- Many built-in functions, such as the matrix product, already use several cores.
- `parfor` from the Parallel Computing Toolbox runs independent loop steps on several workers. No step may need the result of another. Starting the workers takes some seconds, so it pays off for long steps only.
- `gpuArray(x)` moves data to a graphics card, where many functions run without other changes.
- A **MEX file** is a function in C or C++ that you call from MATLAB. MATLAB Coder can write it for you from MATLAB code. Use it for an inner loop that cannot be vectorized.
- `single` in place of `double` halves the memory and is often faster, with about 7 digits left.
- `tall` arrays and `datastore` process files that do not fit in memory, piece by piece.

### Exercise

Rewrite this without a loop. It counts how many times the signal rises above 5, which means that one value is at most 5 and the next is larger. For `x = [1 6 7 3 8]` the answer is 2.

```matlab
count = 0;
for k = 2:numel(x)
    if x(k-1) <= 5 && x(k) > 5
        count = count + 1;
    end
end
```

### Solution

```matlab
x = [1 6 7 3 8];
above = x > 5;
count = sum(diff(above) == 1);
fprintf('%d\n', count);
```

Output:
```text
2
```

`above` is 0 1 1 0 1. The difference between neighbors is 1 exactly where the signal goes from "not above" to "above".

### Key points

- Create arrays at full size before a loop.
- Use whole-array operations and logical indexing where they stay readable.
- Loops are compiled too, so measure with `timeit` or the profiler before you rewrite.
- Watch the memory of vectorized steps that compare everything with everything.

### Questions

Question: Why is growing an array inside a loop slow, and what do you do instead?
Answer: MATLAB may need to allocate new memory and copy the old data each time the array grows. Create the array at its final size with zeros and fill it, or compute it in one vectorized step.

Question: Is vectorized code always faster than a loop?
Answer: No. Simple loops are compiled at run time and can be equally fast. Vectorized code can lose when it creates very large temporary arrays. I measure both and prefer the clearer version if they are close.

Question: When does parfor help, and when does it not?
Answer: It helps when the steps are independent and each takes a noticeable time, such as one simulation per step. It does not help for tiny steps, because sending data to the workers costs more, and it cannot be used when a step needs the previous result.

## Floating point numbers and small errors
Computers store decimal numbers with limited precision. Most of the time you do not notice. Then a loop never ends, a test fails although both numbers look the same, or a result is wrong in the third digit. All three have the same cause.

### Why 0.1 is not 0.1

A **double** uses 64 bits: one for the sign, 11 for the size and 52 for the digits, in binary. A fraction such as 0.1 has endless digits in binary, so it is cut.

```matlab
fprintf('%.20f\n', 0.1);
fprintf('%d\n', 0.1 + 0.2 == 0.3);
fprintf('%d\n', abs((0.1 + 0.2) - 0.3) < 1e-12);
fprintf('%g %g\n', eps(1), eps(1e6));
fprintf('%d\n', 1e16 + 1 == 1e16);
```

Output:
```text
0.10000000000000000555
0
1
2.22045e-16 1.16415e-10
1
```

`eps(x)` is the distance from x to the next larger number that can be stored. It grows with x. Near 1 it is about 2e-16, near a million about 1e-10. Beyond 1e16, adding 1 changes nothing, because the next number is 2 away.

### Compare with a tolerance

Never use `==` on calculated decimal numbers. Ask whether the difference is small. How small depends on the size of the numbers, so combine a relative and an absolute limit.

```matlab
big = 1e10;

function ok = is_close(a, b)
    limit = max(1e-12, 1e-9 * max(abs(a), abs(b)));
    ok = abs(a - b) <= limit;
end

fprintf('%d\n', is_close(big, big + 1));
fprintf('%d\n', is_close(0, 1e-14));
fprintf('%d\n', is_close(1, 1.1));
```

Output:
```text
1
1
0
```

The **relative** part accepts a difference of one billionth of the larger number. The **absolute** part is needed near zero, where a relative limit becomes zero too. Choose the numbers from the precision of your data, not from habit.

For the same reason, never write `while x ~= 1` with steps of 0.1. Count with whole numbers and calculate the position: `x = k * 0.1`.

### Cancellation

Subtracting two nearly equal numbers removes the digits that agree and leaves the rounding errors. This is **cancellation**, and it is the most common way to lose precision. The equation x^2 - bx + 1 = 0 has a tiny root when b is large:

```matlab
b = 1e8;
d = sqrt(b^2 - 4);
naive = (b - d) / 2;
stable = 2 / (b + d);
fprintf('%.4e\n', naive);
fprintf('%.4e\n', stable);
```

Output:
```text
7.4506e-09
1.0000e-08
```

Both formulas are equal on paper. The first subtracts two numbers near 1e8 and is 25 percent wrong. The second has no subtraction and is right. When you see a difference of close numbers, look for another form. MATLAB has ready ones: `expm1(x)` for `exp(x) - 1` and `log1p(x)` for `log(1 + x)` with small x, and `hypot(a, b)` for the square root of a sum of squares without overflow.

### Errors that grow

Each operation adds a tiny rounding error. Whether they stay tiny depends on the method.

- A **stable** method keeps errors small. The backslash is an example.
- An **ill-conditioned** problem makes errors in the data large, whatever the method. `cond` shows it.
- Adding a long list of numbers of very different size loses the small ones. Adding the small ones first helps.
- Subtracting time stamps in nanoseconds as doubles loses digits. Keep them as `int64`.

So first ask whether the problem is well-conditioned, and then whether the method is stable. More digits help with neither forever, though the Symbolic Math Toolbox has `vpa` for calculations with as many digits as you wish.

### Special values

| Value | Comes from | Test |
|---|---|---|
| `Inf`, `-Inf` | `1/0`, or a number above about 1.8e308 | `isinf(x)` |
| `NaN` | `0/0`, `Inf - Inf`, missing data | `isnan(x)` |
| `realmin` | the smallest normal positive number, about 2.2e-308 | `x < realmin` |
| `flintmax` | whole numbers are exact up to here, about 9e15 | `abs(x) > flintmax` |

Division by zero is not an error in MATLAB. Set `dbstop if naninf` while you debug, and the program stops at the line where the first `NaN` or `Inf` appears.

### Exercise

Add 0.1 ten times in a loop. Print whether the sum equals 1, and whether it is close to 1.

### Solution

```matlab
total = 0;
for k = 1:10
    total = total + 0.1;
end
fprintf('%d\n', total == 1);
fprintf('%d\n', abs(total - 1) < 1e-12);
```

Output:
```text
0
1
```

The sum is one step below 1. Ten small rounding errors did not cancel exactly.

### Key points

- Doubles have about 16 digits, and most decimal fractions are not exact.
- Compare with a tolerance that has a relative and an absolute part.
- Avoid subtracting nearly equal numbers. Look for an equivalent formula.
- `eps(x)` is the distance to the next number and grows with x.

### Questions

Question: Why is 0.1 + 0.2 == 0.3 false in MATLAB?
Answer: None of the three numbers has an exact binary form, and the rounded sum differs from the rounded 0.3 in the last digit. Compare with a tolerance, such as abs(a - b) < 1e-12.

Question: What is catastrophic cancellation?
Answer: When two nearly equal numbers are subtracted, the leading digits cancel and mostly rounding error is left. The relative error of the result can be huge. The cure is to rewrite the formula so that the subtraction disappears.

Question: How do you choose a tolerance for comparing two results?
Answer: I combine a relative tolerance, which scales with the size of the values, with a small absolute one for values near zero. The size comes from the accuracy of the data and the method, for example 1e-9 for a direct solver and 1e-3 for a measurement.

## Classes, copies and handle objects
MATLAB passes values in a way that surprises people from other languages: functions cannot change the variables of their caller, except when they can. The difference lies in the type of the object. This lesson explains it, and shows how to write classes.

### Copy on write

MATLAB passes arrays by value, but it does not copy them at once. The function gets a reference to the same memory, and a copy is made only when one side changes the data.

```matlab
data = [5 6];

function v = change_first(v)
    v(1) = 99;
end

other = change_first(data);
fprintf('%s %s\n', mat2str(data), mat2str(other));
```

Output:
```text
[5 6] [99 6]
```

So passing a big array to a function that only reads it is cheap, while changing one element of it can copy the whole array. When the output has the same name as the input, as in `x = change_first(x)`, MATLAB can often work in place.

### Handle objects are shared

Some objects follow another rule. A **handle** object is shared: every variable points at the same object, so a change made in a function is seen by the caller. Maps, figures and timers work this way.

```matlab
stock = containers.Map();
stock('tea') = 1;

function add_one(m, name)
    m(name) = m(name) + 1;
end

add_one(stock, 'tea');
copy = stock;
add_one(copy, 'tea');
fprintf('%d\n', stock('tea'));
```

Output:
```text
3
```

`copy = stock` did not copy anything. Both names mean the same map.

### Write a class

A class lives in its own file with the same name, here `Account.m`.

```matlab
classdef Account
    properties (SetAccess = private)
        Owner
        Balance = 0
    end
    methods
        function obj = Account(owner)
            obj.Owner = owner;
        end
        function obj = deposit(obj, amount)
            if amount <= 0
                error('Account:amount', 'amount must be positive');
            end
            obj.Balance = obj.Balance + amount;
        end
    end
end
```

`properties` lists the data, and `methods` the functions. The function with the name of the class is the **constructor**. `SetAccess = private` lets everybody read the balance, while only methods can change it.

This is a **value class**, so it behaves like a number. A method returns a changed object, and the caller must store it:

```matlab
a = Account('Mina');
a.deposit(10);      % the changed copy is lost
a = a.deposit(10);  % this keeps it, Balance is 10
```

### Write a handle class

Add `< handle` and every variable shares the object. Methods change it directly and return nothing.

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

| Point | Value class | Handle class |
|---|---|---|
| `b = a` | independent copy | same object |
| change in a function | must be returned | seen by the caller |
| `==` | you define it | same object? |
| good for | numbers, settings, results | device, open file, window, cache |

A handle class can have a `delete` method, which runs when the last variable is gone. Use it to close a connection. To get a real copy of a handle object, inherit from `matlab.mixin.Copyable` and call `copy(obj)`.

### Inheritance and operators

`classdef Savings < Account` takes over everything from `Account` and adds more. A method with the same name replaces the old one, and it can call that with `deposit@Account(obj, amount)`. You can also define operators: a method named `plus` is called for `a + b`, `eq` for `a == b`, and `disp` when the object is shown.

Do not write a class for everything. A few functions that work on structs are often easier to read. Classes pay off when data has rules that must always hold, or when several kinds of objects share one interface.

### Organize larger code

- A folder named `+shop` is a **package**: its function `price.m` is called as `shop.price(...)`, so names do not collide.
- Functions in a folder named `private` can be called only from the folder above it.
- `startup.m` or a MATLAB project sets the path for everybody in the same way.

### Exercise

You run `t1 = Counter; t2 = t1; t2.increment(); t2.increment();` with the handle class above. What is `t1.Count`? What would it be if `Counter` were a value class?

### Solution

With the handle class, `t1.Count` is 2, because both names mean one object. With a value class, `t2 = t1` would make an independent copy, so `t1.Count` would stay 0. In that case `t2.Count` would be 0 as well: `increment` would change its own copy, which is thrown away when the method ends.

### Key points

- Arrays are passed by value, and the real copy happens only when somebody writes.
- Handle objects are shared by all variables that hold them.
- A method of a value class returns the changed object, and the caller must assign it.
- Use handles for things with an identity, and value classes for plain data.

### Questions

Question: A function changes a property of an object, but the caller does not see the change. What is the likely reason?
Answer: The class is a value class, so the function changed its own copy. Either return the changed object and assign it in the caller, or make the class inherit from handle so all variables share one object.

Question: Does passing a 2 GB array to a function copy it?
Answer: Not if the function only reads it, because both sides share the memory. A copy is made when the function writes to it, even to one element. Functions that need a small change should return only the changed part, or work in place with the same variable as input and output.

Question: When would you choose a handle class?
Answer: When the object represents one thing that must not be duplicated, such as a connection to a device, a file or a window, or when many parts of a program must see the same state. For results and settings, a value class is easier to reason about.

## Errors, debugging and tests
Numeric code can be wrong without failing. It returns a number, and the number looks reasonable. So good MATLAB programs check their inputs, report problems clearly, and are tested on cases with known answers.

### Raise and catch errors

```matlab
readings = {'21.5', 'abc'};

function value = to_number(text)
    value = str2double(text);
    if isnan(value)
        error('sensor:badText', 'not a number: %s', text);
    end
end

for k = 1:numel(readings)
    try
        fprintf('%.1f\n', to_number(readings{k}));
    catch err
        if ~strcmp(err.identifier, 'sensor:badText')
            rethrow(err);
        end
        fprintf('Problem: %s\n', err.message);
    end
end
```

Output:
```text
21.5
Problem: not a number: abc
```

The first argument of `error` is an **identifier**, a name with a colon. It lets the caller tell errors apart without reading the message. `err` holds the identifier, the message, and `err.stack` with the lines that led to the error. An unexpected error goes on with `rethrow`. Catching everything and continuing would hide spelling mistakes in your own code.

`warning('sensor:drift', 'offset is %.1f', d)` reports a doubt and continues. Callers can switch one warning off by its identifier.

To clean up in any case, create an `onCleanup` object right after you open something:

```matlab
fid = fopen('log.txt', 'r');
if fid < 0
    error('log:open', 'cannot open the log file');
end
guard = onCleanup(@() fclose(fid));
line = fgetl(fid);
```

When the function ends, normally or with an error, `guard` disappears and the file is closed. `fopen` does not raise an error for a missing file. It returns -1, so test it.

### Find a bug

| Action | How |
|---|---|
| stop at a line | click the line number, or `dbstop in model at 25` |
| stop when an error happens | `dbstop if error` |
| stop when NaN or Inf appears | `dbstop if naninf` |
| next line, into a function, out | `dbstep`, `dbstep in`, `dbstep out` |
| look at the caller's variables | `dbup`, `dbdown` |
| continue, quit | `dbcont`, `dbquit` |

`dbstop if error` is the most useful one: the program halts at the failing line with all its variables. Look at `size` and `class` first, because most MATLAB errors come from a wrong shape or type.

The editor's **Code Analyzer** marks doubtful code with colored lines: unused variables, growing arrays, names that hide functions. Bring the count to zero before you share a file.

### Write tests

The simplest test is `assert`, which works in every version and in Octave:

```matlab
x = [3 1 2];

function y = scale_to_one(x)
    if isempty(x)
        y = [];
        return
    end
    y = (x - min(x)) / (max(x) - min(x));
end

assert(isequal(scale_to_one(x), [1 0 0.5]));
assert(isempty(scale_to_one([])));
fprintf('all tests passed\n');
```

Output:
```text
all tests passed
```

For a project, use the test framework. The file name must start or end with "test".

```matlab
function tests = test_scale
    tests = functiontests(localfunctions);
end

function test_normal(testCase)
    verifyEqual(testCase, scale_to_one([3 1 2]), [1 0 0.5], 'AbsTol', 1e-12);
end

function test_constant_input(testCase)
    verifyError(testCase, @() scale_to_one([4 4]), 'scale:constant');
end
```

`runtests` finds the test files in the folder, runs them and prints which passed. The second test fails with the function above: for `[4 4]` it divides zero by zero and returns `NaN`. Writing the test showed a case that nobody had thought about. The fix is one more check that raises `scale:constant`.

### What to test in numeric code

- A case that you can calculate by hand.
- A case with an exact solution, compared with a tolerance.
- Properties: energy stays constant, shares add up to 1, a filter keeps the mean.
- Shapes: row, column, one element, empty.
- Bad input: `NaN`, text, a constant signal.

Keep code in version control and let a server run `runtests` on every change. `matlab -batch "runtests"` starts MATLAB without a window and returns a failure status if a test fails.

### Exercise

Repair `scale_to_one` so that a constant input raises the error `scale:constant`, and show it with `try`.

### Solution

```matlab
x = [4 4];

function y = scale_to_one(x)
    if isempty(x)
        y = [];
        return
    end
    width = max(x) - min(x);
    if width == 0
        error('scale:constant', 'all values are equal');
    end
    y = (x - min(x)) / width;
end

try
    scale_to_one(x);
catch err
    fprintf('%s\n', err.identifier);
end
```

Output:
```text
scale:constant
```

Here `== 0` on a decimal number is fine, because both values are read from the input and not calculated. A nearly constant signal may still need a tolerance.

### Key points

- Give errors an identifier, catch only the ones you expect, and `rethrow` the others.
- `onCleanup` closes files and connections even after an error.
- `dbstop if error` stops at the failing line with all variables.
- Test numeric code with known answers, properties, shapes and bad input.

### Questions

Question: What is the purpose of an error identifier such as sensor:badText?
Answer: It names the kind of error, so a caller can react to one kind and pass others on. The message is for people and may change, while the identifier stays stable. Tests can check it too.

Question: How do you make sure that a file is closed when a function fails?
Answer: I create an onCleanup object with a handle to fclose right after opening the file. It runs when the function ends for any reason. Without it, an error leaves the file open.

Question: How do you find out where a NaN in your result comes from?
Answer: I set dbstop if naninf and run the program. It stops at the first line that produces NaN or Inf, and I look at the inputs there. Usual causes are 0/0, missing data and the logarithm of zero.

Question: How do you test a function that has no exact answer?
Answer: I test properties that must hold, such as symmetry or a sum that stays constant, and special cases with an exact solution. I also check that a finer step or stricter tolerance changes the result only slightly.

## Project: find the vibration in a noisy signal
A sensor on a machine measures vibration 100 times per second. The file has gaps, and electrical noise adds a few impossible spikes. The task is to clean the signal and to find the frequencies at which the machine vibrates. You will write three small functions and one script.

### Plan

1. Fill short gaps.
2. Replace spikes.
3. Calculate the spectrum and report the strongest frequencies.

Each step becomes a function with an input and an output, so each can be tested with a handful of numbers.

### Clean the data

```matlab
x = [1 2 NaN 4 40 6];

function y = fill_gaps(x)
    k = 1:numel(x);
    good = ~isnan(x);
    if nnz(good) < 2
        error('signal:tooFew', 'need at least two values');
    end
    y = interp1(k(good), x(good), k, 'linear', 'extrap');
end

function y = remove_spikes(x, limit)
    y = x;
    n = numel(x);
    for k = 1:n
        near = x(max(1, k - 2):min(n, k + 2));
        if abs(x(k) - median(near)) > limit
            y(k) = median(near);
        end
    end
end

filled = fill_gaps(x);
fprintf('%s\n', mat2str(filled));
fprintf('%s\n', mat2str(remove_spikes(filled, 10)));
```

Output:
```text
[1 2 3 4 40 6]
[1 2 3 4 5 6]
```

`fill_gaps` draws a straight line between the good neighbors. `remove_spikes` compares each value with the median of its surroundings. The median ignores a single extreme value, while a mean would be pulled toward it. The function reads from `x` and writes to `y`, so a repaired value does not affect the next decision. `max(1, k - 2)` keeps the window inside the signal.

The limit is a decision about the machine: larger than any real vibration, smaller than the spikes. Write down why you chose it.

### Find the frequencies

The **Fourier transform** splits a signal into waves of different frequencies. `fft` calculates it.

```matlab
fs = 100;                 % samples per second
t = (0:99) / fs;
x = 1 + 2 * sin(2*pi*5*t) + 0.5 * sin(2*pi*20*t);

n = numel(x);
F = fft(x - mean(x));
amplitude = abs(F(1:n/2)) * 2 / n;
frequency = (0:n/2 - 1) * fs / n;

[~, order] = sort(amplitude, 'descend');
for k = order(1:2)
    fprintf('%g Hz: %.2f\n', frequency(k), amplitude(k));
end
```

Output:
```text
5 Hz: 2.00
20 Hz: 0.50
```

The test signal contains a wave of 5 Hz with amplitude 2 and one of 20 Hz with amplitude 0.5, and exactly these come back. That is why you test with a signal you made yourself.

- `x - mean(x)` removes the constant part, which would otherwise appear as a large value at 0 Hz.
- `fft` returns complex numbers. `abs` gives their size. The second half mirrors the first, so we take one half and double it.
- The distance between two frequencies is `fs / n`, here 1 Hz. A longer recording gives a finer picture.

### Limits you must know

A signal sampled 100 times per second can show frequencies only below 50 Hz, the **Nyquist frequency**. A faster vibration does not disappear. It shows up at a wrong, lower frequency. This is **aliasing**, and it cannot be repaired afterwards. The hardware must filter such frequencies out before sampling.

If a wave does not fit a whole number of times into the recording, its peak spreads over neighboring frequencies. Multiplying the signal by a window, such as `hann(n)` from the Signal Processing Toolbox, reduces this **leakage**.

### The final script

```matlab
T = readtable('machine.csv');
x = fill_gaps(T.vibration.');
x = remove_spikes(x, 10);
[frequency, amplitude] = spectrum_of(x, 100);

plot(frequency, amplitude)
xlabel('Frequency (Hz)'), ylabel('Amplitude (mm/s)')
title('The machine vibrates mainly at 5 Hz')
exportgraphics(gcf, 'spectrum.png')
```

`spectrum_of` holds the lines of the second example. The apostrophe with the dot turns the table column into a row, the shape that the functions were tested with. The plot shows a flat line near zero with one high peak at 5 Hz and a small one at 20 Hz.

### Exercise

Write a moving average: `smooth3(x)` replaces each inner value by the mean of itself and its two neighbors and keeps the first and last value. `smooth3([0 3 0 3])` gives `[0 1 2 3]`.

### Solution

```matlab
x = [0 3 0 3];

function y = smooth3(x)
    y = x;
    y(2:end-1) = (x(1:end-2) + x(2:end-1) + x(3:end)) / 3;
end

fprintf('%s\n', mat2str(smooth3(x)));
```

Output:
```text
[0 1 2 3]
```

The three slices are the left neighbors, the values and the right neighbors. Current MATLAB has `movmean(x, 3)`, which treats the ends in another way: it averages the values that exist.

### Key points

- Split an analysis into functions with one job, and test each on a few numbers.
- The median finds spikes, since one extreme value does not move it.
- Remove the mean before `fft`, and use half of the result.
- Frequencies above half the sampling rate appear at wrong places.

### Questions

Question: What is aliasing, and how do you prevent it?
Answer: A frequency above half the sampling rate appears as a lower one in the sampled data, and nothing in the data shows that it is false. It must be prevented before sampling, with a low-pass filter in the hardware or a higher sampling rate.

Question: Why use a median and not a mean to detect spikes?
Answer: One extreme value pulls the mean of a small window strongly, so the spike looks less unusual and the neighbors look wrong. The median ignores it and stays at the level of the real signal.

Question: Your spectrum has a huge value at 0 Hz. What does it mean?
Answer: It is the constant part of the signal, its mean. It says nothing about vibration and can hide small peaks in the plot. Subtract the mean before the transform.

Question: How do you separate two vibrations at 5.0 Hz and 5.2 Hz?
Answer: The spacing of the spectrum is the sampling rate divided by the number of samples, which equals one over the recording time. To see a difference of 0.2 Hz, I must record for at least 5 seconds, and better for longer.
