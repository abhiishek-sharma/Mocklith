---
title: Data, plots and numerical tools
level: intermediate
---

## Text, cell arrays and structs
A normal matrix holds one type, and every row has the same length. Names, settings and mixed records do not fit into it. MATLAB offers three containers for them: cell arrays, structs and maps. First, though, you need to know its two kinds of text.

### Two kinds of text

Single quotes make a **character array**, a row of single letters. Double quotes make a **string**, one value with text inside. Older code uses the first, newer code the second.

| Point | `'tea'` | `"tea"` |
|---|---|---|
| class | `char` | `string` |
| `numel` | 3 | 1 |
| join | `['tea' 'pot']` | `"tea" + "pot"` |
| compare | `strcmp(a, b)` | `a == b` |
| several texts | cell array `{'a', 'bcd'}` | array `["a", "bcd"]` |

`'tea' == 'milk'` is an error, because it compares letter by letter and the lengths differ. `strcmp` works for both kinds and is always safe. Most text functions accept both. Convert with `string(x)` and `char(x)`.

```matlab
entry = ' tea; 12 ;3.5';
parts = strtrim(strsplit(entry, ';'));
amount = str2double(parts{2});
price = str2double(parts{3});
fprintf('%s: %.2f\n', parts{1}, amount * price);

fprintf('%s\n', strrep('green tea', 'green', 'black'));
fprintf('%s\n', strjoin(upper({'a', 'b'}), '-'));
fprintf('%d\n', strcmp('tea', 'Tea'));
numbers = regexp('Order 15 of 230', '\d+', 'match');
fprintf('%s\n', numbers{:});
```

Output:
```text
tea: 42.00
black tea
A-B
0
15
230
```

`str2double` gives `NaN` for a text that is not a number, so test the result with `isnan`. Do not use `str2num` for input from users, because it runs the text as code. `sprintf` works like `fprintf` but returns the text. `regexp` finds patterns, and `\d+` means one or more digits.

### Cell arrays

A **cell array** holds anything in each cell. Curly braces `c{1}` give the content, while round brackets `c(1)` give a smaller cell array.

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

`numbers{:}` in the first example gives all contents as separate arguments, as if you had typed them with commas. To apply a function to every cell, use `cellfun`. If the results are not single numbers, add `'UniformOutput', false`, and you get a cell array back.

### Structs

A **struct** uses named fields, as `person` above. It is good for one record or a set of options. A struct array holds many records with the same fields.

```matlab
people = struct('name', {'Mina', 'Omar'}, 'age', {31, 28});
ages = [people.age];
fprintf('%s\n', mat2str(ages));

[~, order] = sort(ages);
names = {people.name};
fprintf('%s\n', names{order});

field = 'age';
fprintf('%d\n', people(1).(field));
fprintf('%d\n', isfield(people, 'city'));
```

Output:
```text
[31 28]
Omar
Mina
31
0
```

Giving `struct` cell arrays creates one element per cell. `[people.age]` collects one field from all records into a row. `sort` returns the sorted values and their old positions, and we need only the positions. With a field name in a variable, write round brackets: `people(1).(field)`.

### Look up by key

`containers.Map` connects keys to values. Newer versions, since R2022b, also have `dictionary`, which is faster and more convenient.

```matlab
stock = containers.Map();
stock('tea') = 4;
stock('rice') = 10;
names = keys(stock);
for k = 1:numel(names)
    fprintf('%s %d\n', names{k}, stock(names{k}));
end
fprintf('%d\n', isKey(stock, 'salt'));
```

Output:
```text
rice 10
tea 4
0
```

`keys` returns them in sorted order. Reading a key that is not there is an error, so test with `isKey`.

### Which one to choose

- Numbers of one kind: a matrix.
- Rows of measurements with named columns: a table, the subject of the next lesson.
- Settings, or one record: a struct.
- A list of unlike things, or texts in older code: a cell array.
- Lookup by a name: a map or dictionary.

### Exercise

Given `codes = {'A-12', 'B-7', 'A-5'}`, add up the numbers of all codes that start with A.

### Solution

```matlab
codes = {'A-12', 'B-7', 'A-5'};
total = 0;
for k = 1:numel(codes)
    parts = strsplit(codes{k}, '-');
    if strcmp(parts{1}, 'A')
        total = total + str2double(parts{2});
    end
end
fprintf('%d\n', total);
```

Output:
```text
17
```

`codes{k}` with curly braces gives the text itself. `codes(k)` would give a cell, and `strsplit` would refuse it.

### Key points

- Single quotes make characters, double quotes make a string. `strcmp` compares both safely.
- `c{1}` is the content, `c(1)` is a smaller cell array.
- `[s.field]` and `{s.field}` collect one field from a struct array.
- `str2double` returns `NaN` for bad text, and `str2num` runs text as code.

### Questions

Question: What is the difference between c{1} and c(1) for a cell array c?
Answer: c{1} gives the content of the first cell, such as a number or text. c(1) gives a cell array that contains that one cell, so using it as a number fails.

Question: Why can comparing two texts with == fail?
Answer: For character arrays == compares letter by letter, so different lengths give an error and equal lengths give a logical array. strcmp returns one true or false. With the string type, == compares the whole texts.

Question: When do you use a struct, and when a table?
Answer: A struct fits one record or a group of settings with fields of different shapes. A table fits many rows with the same named columns, because it can be filtered, sorted, grouped and saved as one object.

## Tables, missing values and files
Measurements usually arrive as a file with a header line and mixed columns: a time, a sensor name, a value. A **table** keeps the columns together, each with a name and its own type.

### Read and explore a table

```matlab
T = readtable('sales.csv');
head(T)
summary(T)

big = T(T.total > 30, {'city', 'total'});
T.tax = T.total * 0.1;
T = sortrows(T, 'total', 'descend');
writetable(T, 'result.csv');
```

`readtable` guesses the types of the columns. `head` shows the first rows, and `summary` shows range and missing values for each column. `T.total` is one column as an ordinary vector. `T(rows, columns)` with round brackets is again a table, and `T{rows, columns}` with curly braces gives the contents as a matrix. That is the same rule as for cells.

If the guess is wrong, for example because codes with leading zeros were read as numbers, change the options first:

```matlab
opts = detectImportOptions('sales.csv');
opts = setvartype(opts, 'zip', 'string');
T = readtable('sales.csv', opts);
```

### Group and join

For the totals per city:

```matlab
T = table(["Pune"; "Goa"; "Pune"], [40; 25; 60], ...
    'VariableNames', {'city', 'total'});
G = groupsummary(T, 'city', 'sum', 'total');
```

`G` then holds this table:

| city | GroupCount | sum_total |
|---|---|---|
| Goa | 1 | 25 |
| Pune | 2 | 100 |

The three dots continue a statement on the next line. `innerjoin(T, cities, 'Keys', 'city')` joins two tables and keeps rows with a match on both sides. `outerjoin` with `'Type', 'left'` keeps all rows of the first.

Without tables, the pair `unique` and `accumarray` does the same work, also in Octave. You will meet it in older code:

```matlab
city = {'Pune', 'Goa', 'Pune'};
total = [40 25 60];
[names, ~, group] = unique(city);
sums = accumarray(group(:), total(:));
for k = 1:numel(names)
    fprintf('%s %d\n', names{k}, sums(k));
end
```

Output:
```text
Goa 25
Pune 100
```

`unique` returns the sorted names, and `group` says for each row which name it belongs to: 2, 1, 2. `accumarray` adds up the totals with the same group number.

### Missing values

`NaN` marks a missing number. It spreads: any calculation with `NaN` gives `NaN`. It is not equal to anything, not even to itself, so test with `isnan`.

```matlab
x = [4 NaN 8];
fprintf('%g\n', mean(x));
fprintf('%d\n', sum(isnan(x)));
fprintf('%g\n', mean(x(~isnan(x))));
fprintf('%d\n', NaN == NaN);
```

Output:
```text
NaN
1
6
0
```

`mean(x, 'omitnan')` does the same as the third line. `rmmissing(T)` removes rows with a missing value, and `fillmissing(x, 'linear')` puts in values on a straight line between the neighbors. Count the gaps and look at their places before you fill them. A filled value is a guess, and a long filled gap can look like a real quiet period.

### Dates and time series

```matlab
t = datetime('15.03.2026', 'InputFormat', 'dd.MM.yyyy');
later = t + days(10);
gap = hours(later - t);          % 240
steps = t + minutes(0:10:30);    % four times, ten minutes apart
```

A `datetime` is a point in time, and a `duration`, such as `days(10)`, is a length of time. In the format, `MM` is the month and `mm` the minute. Mixing them is a classic error. A **timetable** is a table whose rows have times. `retime(TT, 'hourly', 'mean')` gives the mean per hour, and `synchronize` brings two sensors to common times.

### Other files

| Task | Function |
|---|---|
| save variables for MATLAB | `save('run1.mat', 'T', 'x')` |
| load them into a struct | `S = load('run1.mat')` |
| a matrix from a text file | `readmatrix('data.txt')` |
| text file, line by line | `fopen`, `fgetl`, `fclose` |
| images, sound | `imread`, `audioread` |
| JSON | `jsondecode(fileread('a.json'))` |

Load into a struct, as shown. A plain `load run1.mat` puts all variables into your workspace and can overwrite yours. Build paths with `fullfile('data', 'sales.csv')`, which uses the right separator on every system.

### Exercise

The readings are `level = [5 NaN 7 9 NaN]`. Print how many are missing, and the mean of the rest.

### Solution

```matlab
level = [5 NaN 7 9 NaN];
good = level(~isnan(level));
fprintf('missing %d\n', numel(level) - numel(good));
fprintf('mean %.1f\n', mean(good));
```

Output:
```text
missing 2
mean 7.0
```

### Key points

- `T.name` is a column, `T(...)` a smaller table, `T{...}` the contents.
- `groupsummary` gives results per group. `unique` with `accumarray` is the older way.
- `NaN` spreads through calculations and is not equal to itself.
- Load a `.mat` file into a struct, so that it cannot overwrite your variables.

### Questions

Question: What is the difference between T(:, 'total') and T.total?
Answer: T(:, 'total') is a table with one column, and T.total is the column itself as a vector. Calculations such as mean need the vector.

Question: The mean of a column is NaN. What do you do?
Answer: At least one value is missing. I count the NaN values and check where they are and why. If leaving them out is right, I use mean with the omitnan option, and I report how many were left out.

Question: Why is it better to write S = load('data.mat') than load data.mat?
Answer: The second form creates variables in the workspace with names you do not see in the code, and they can overwrite existing ones. With a struct, the reader sees where each value comes from, and nothing is lost.

## Plots that explain the data
A plot is often the real result of a MATLAB program. It appears in the report, and it is the fastest way to notice a wrong unit or a broken sensor. This lesson shows how plots are built, and which one to use.

### A complete line plot

```matlab
t = 0:0.01:2;
y = exp(-t) .* cos(2 * pi * 2 * t);

figure
plot(t, y, 'b-', 'LineWidth', 1.5)
hold on
plot(t, exp(-t), 'k--')
hold off
grid on
xlabel('Time (s)')
ylabel('Position (mm)')
title('The vibration fades within two seconds')
legend('measured', 'envelope', 'Location', 'northeast')
```

The window shows a blue wave that starts at 1, swings four times between positive and negative values, and gets smaller. A dashed black curve touches its upper peaks and falls from 1 to about 0.14.

- `figure` opens a new window. Without it, `plot` draws into the current one and replaces what is there.
- `hold on` keeps the first line when you draw the second.
- `'b-'` is a short code for a blue solid line. `'r--'` is red and dashed, `'ko'` black circles without a line.
- `legend` names the lines in the order in which they were drawn.

A plot without axis names and units is not finished. Put the finding into the title, not only the topic.

### Which plot for which question

| Question | Function |
|---|---|
| How does it change over time? | `plot` |
| Do two quantities belong together? | `scatter` |
| How are values spread? | `histogram` |
| How do groups differ? | `boxchart`, `bar` |
| A value over a plane | `surf`, `contourf`, `imagesc` |
| Large range of sizes | `semilogy`, `loglog` |
| Values with uncertainty | `errorbar` |

On a logarithmic axis, exponential decay becomes a straight line, so `semilogy` shows at once whether a process is exponential. Zero and negative values cannot be shown there.

### Surfaces

For a function of two variables, you need its value at every point of a grid. `meshgrid` makes the grid.

```matlab
[X, Y] = meshgrid(-2:0.1:2, -1:0.1:1);
Z = X .* exp(-X.^2 - Y.^2);
surf(X, Y, Z)
xlabel('x'), ylabel('y'), zlabel('height')
colorbar
```

`X` holds the x value of every grid point and `Y` the y value, so one element by element formula calculates the whole surface. The picture shows a hill on the side of positive x and a hole of the same size on the other side. `contourf(X, Y, Z)` shows the same as a map with height lines, which is easier to read values from.

### Several plots in one figure

```matlab
tiledlayout(2, 1)
nexttile
plot(t, y), title('Signal')
nexttile
histogram(y, 20), title('Distribution of values')
```

`tiledlayout` replaced the older `subplot(2, 1, 1)`, which you will still see. Use the same axis limits for plots that readers will compare. `linkaxes` connects them, so that zooming in one zooms in all.

### Handles: change a plot later

Every graphics function can return a **handle**, an object with properties.

```matlab
p = plot(t, y);
p.LineWidth = 2;
p.Color = [0.2 0.4 0.7];
ax = gca;
ax.FontSize = 12;
```

A color is given as red, green and blue between 0 and 1. `gca` returns the current axes and `gcf` the current figure. In functions, do not rely on them, because a click of the user can change what is current. Create the axes yourself, `ax = axes(figure)`, and pass them: `plot(ax, t, y)`.

For an animation, create the line once and change its data, `p.YData = newValues`, followed by `drawnow`. Calling `plot` in every step is much slower.

### Save it

`exportgraphics(gcf, 'fade.png', 'Resolution', 300)` saves the figure with narrow borders. Use the ending `.pdf` for print, because lines then stay sharp at any size. `savefig('fade.fig')` keeps an editable version.

### Exercise

Write the commands that draw a histogram of 1,000 normal random values with 30 bins, with a red vertical line at the mean, names on both axes, and a title.

### Solution

```matlab
values = randn(1, 1000);
histogram(values, 30)
hold on
xline(mean(values), 'r-', 'mean')
hold off
xlabel('Value')
ylabel('Count')
title('The values are centered near zero')
```

The picture shows a bell shape around zero, with most bars between -3 and 3. `xline` draws a vertical line over the whole height.

### Key points

- `figure` opens a window, and `hold on` keeps what is already drawn.
- Every plot needs axis names with units and a title that states the finding.
- `meshgrid` prepares a grid for `surf` and `contourf`.
- Change plots through handles, and update `YData` for animations.

### Questions

Question: Your second plot command makes the first line disappear. Why?
Answer: By default a new plot replaces the content of the current axes. hold on keeps the existing lines, and hold off returns to the default. A new figure command would keep the first plot in its own window.

Question: What does meshgrid do?
Answer: It takes the x values and y values and returns two matrices with the x and y coordinate of every grid point. With them, one element by element formula calculates a function of two variables on the whole grid.

Question: When do you use a logarithmic axis?
Answer: When the values cover several orders of magnitude, or to test for a law. An exponential is a straight line in semilogy, and a power law is a straight line in loglog. Values must be positive.

## Solve linear systems and fit data
Many technical problems end in a system of linear equations: currents in a circuit, forces in a frame, unknown factors in a model. Solving them well is what MATLAB was first made for.

### Solving linear systems with backslash

To solve `A*x = b`, write `x = A \ b`.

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

`b` must be a column. The backslash looks at the matrix and picks a suitable method, such as triangular solving, Cholesky, LU or QR. The last line checks the answer: `norm` is the length of the remaining error, and it should be close to zero.

Do not write `inv(A) * b`. Computing the inverse takes more work and usually gives a larger error. If you solve many systems with the same matrix, factor it once with `decomposition(A)` and reuse that. Put several right sides next to each other as columns of `B`, and `A \ B` solves them all.

### When the answer cannot be trusted

If two rows of A are almost the same, a tiny change in the data moves the answer far. Such a matrix is **ill-conditioned**. The **condition number** tells you how bad it is.

```matlab
A = [1 1; 1 1.0001];
fprintf('%.0f\n', cond(A));

x1 = A \ [2; 2.0001];
x2 = A \ [2; 2.0003];
fprintf('%.2f %.2f\n', x1);
fprintf('%.2f %.2f\n', x2);
```

Output:
```text
40002
1.00 1.00
-1.00 3.00
```

A change of 0.0002 in the data moved the answer from (1, 1) to (-1, 3). As a rule of thumb, you lose as many digits as the condition number has zeros, here about four of sixteen. MATLAB warns when a matrix is close to singular. Take the warning seriously: usually the model contains the same information twice.

### Fit data by least squares

With more equations than unknowns, there is normally no exact solution. The backslash then gives the **least squares** answer, with the smallest sum of squared errors.

```matlab
x = [0; 1; 2];
y = [1; 3; 4];
X = [ones(3, 1) x];
c = X \ y;
fprintf('%.3f\n', c);

p = polyfit(x, y, 1);
fprintf('%.3f %.3f\n', p);
fprintf('%.3f\n', polyval(p, 3));
```

Output:
```text
1.167
1.500
1.500 1.167
5.667
```

Each column of `X` is one part of the model: the ones stand for the constant, and x for the slope. You can add a column `x.^2` or `sin(x)`. The model must be linear in the unknown factors, not in x. `polyfit(x, y, n)` fits a polynomial of degree n and returns the factors from the highest power down. `polyval` calculates its values.

A polynomial of high degree goes through every point and swings wildly between them. Prefer the lowest degree that leaves no visible pattern in the differences `y - polyval(p, x)`, and do not use a fit far outside the measured range.

### Other tools for matrices

| Function | Use |
|---|---|
| `[V, D] = eig(A)` | eigenvectors and eigenvalues: natural vibrations, stability |
| `svd(A)` | singular values: rank, noise, compression |
| `rank(A)`, `det(A)`, `trace(A)` | basic properties |
| `null(A)`, `orth(A)` | the directions that A maps to zero, and those it reaches |
| `expm(A)` | matrix exponential, for linear differential equations |
| `kron(A, B)` | block products, for grids |

Do not test for a singular matrix with `det(A) == 0`. The determinant depends on the scale: 0.1 times the identity matrix of size 100 has a determinant of 1e-100, and it is perfectly easy to invert. Use `cond` or `rank`.

### Mostly zeros: sparse matrices

Large technical systems have few entries per row. `sparse` stores only those, so a matrix of a million rows fits in memory, and the backslash uses special methods.

```matlab
n = 1000;
e = ones(n, 1);
A = spdiags([-e 2*e -e], -1:1, n, n);
b = ones(n, 1);
x = A \ b;
```

This matrix has 2 on the diagonal and -1 beside it, and it describes heat in a rod. As a full matrix it needs 8 MB, and as a sparse one less than 0.1 MB. For very large systems, methods such as `pcg` and `gmres` come close to the answer step by step.

### Exercise

Three tickets for adults and two for children cost 38. One adult and four children cost 26. Find both prices.

### Solution

```matlab
A = [3 2; 1 4];
b = [38; 26];
prices = A \ b;
fprintf('adult %.2f, child %.2f\n', prices);
```

Output:
```text
adult 10.00, child 4.00
```

Each row is one purchase, and each column is one unknown price.

### Key points

- Use `A \ b`, not `inv(A) * b`.
- With more rows than columns, the backslash returns the least squares fit.
- `cond(A)` shows how much errors in the data can grow.
- `polyfit` returns the highest power first.
- Store matrices with mostly zeros as `sparse`.

### Questions

Question: Why should you write A \ b instead of inv(A) * b?
Answer: Backslash chooses a solving method that fits the matrix and never builds the inverse. That takes less work and is usually more accurate, especially when the matrix is close to singular.

Question: What does a large condition number mean in practice?
Answer: Small errors in the data can become large errors in the solution. With a condition number of 1e6, about six of the sixteen digits are lost. I check the model for nearly identical rows or badly scaled units.

Question: How do you fit y = a + b*x + c*sin(x) to data?
Answer: The model is linear in a, b and c. I build a matrix with a column of ones, a column x and a column sin(x), and solve X \ y. That is the least squares solution.

Question: Why is det(A) == 0 a bad test for a singular matrix?
Answer: The determinant depends on the scale of the entries, and rounding makes an exact zero unlikely. A well-behaved matrix can have a tiny determinant. rank or cond answers the real question.

## Roots, integrals and differential equations
Not every equation can be solved on paper. MATLAB has functions that find a numeric answer for almost any formula you can write as code. They all work the same way: you pass a function handle, and the tool calls it many times.

### Find a root or a minimum

```matlab
f = @(x) x.^2 - 2;
root = fzero(f, [0 2]);
fprintf('%.4f\n', root);

g = @(x) (x - 3).^2 + 1;
best = fminsearch(g, 0);
fprintf('%.2f\n', best);
```

Output:
```text
1.4142
3.00
```

`fzero` looks for a place where the function crosses zero. Give it two points where the function has different signs, and it will find a root between them. With a single starting point, it searches by itself and may find another root, or none. A curve that only touches zero, such as x squared, has no change of sign, so `fzero` cannot find that root. For a polynomial, `roots([1 0 -2])` returns all roots.

`fminsearch` looks for a minimum of a function of one or more variables, from a starting point. It finds a **local** minimum, the bottom of the nearest valley. Try several starting points. For systems of equations and for limits on the variables, the Optimization Toolbox has `fsolve` and `fmincon`.

### Integrate

```matlab
area = integral(@(x) x.^2, 0, 3);
fprintf('%.4f\n', area);

t = [0 1 2];
v = [0 1 4];
fprintf('%.1f\n', trapz(t, v));
fprintf('%.1f\n', interp1([0 10], [0 5], 4));
```

Output:
```text
9.0000
3.0
2.0
```

`integral` is for a formula. The function is called with a whole array of points, so it must use `.^` and `.*`. A forgotten dot gives an error about matrix sizes. The limits may be `Inf`.

`trapz` is for measured points. It connects them with straight lines and adds the areas below. `cumtrapz` gives the running total, for example the distance from measured speeds. `interp1` estimates values between points, on a line by default, or smoothly with the method `'spline'`. Outside the known range it returns `NaN`, unless you ask for more.

The opposite, a derivative from measured data, is `diff(v) ./ diff(t)` or `gradient(v, t)`. It makes noise much larger, so smooth the data first.

### Differential equations

A **differential equation** describes how fast something changes. A cup cools by 10 percent of the difference to the room per minute: `dT/dt = -0.1 * (T - 20)`. The solver `ode45` needs the right side, the time span and the start value.

```matlab
rate = @(t, T) -0.1 * (T - 20);
[t, T] = ode45(rate, [0 10], 90);
exact = 20 + 70 * exp(-1);
fprintf('%.0f\n', T(end));
fprintf('%d\n', abs(T(end) - exact) < 0.05);
```

Output:
```text
46
1
```

The function takes the time first and then the state, even if it does not use the time. `t` and `T` are columns with the steps that the solver chose. It takes small steps where the solution changes fast and large ones where it is calm.

An equation of second order, such as a swinging mass, becomes two equations of first order: one for position and one for speed. The state is then a column of two.

```matlab
k = 4;  % stiffness divided by mass
swing = @(t, s) [s(2); -k * s(1)];
opts = odeset('RelTol', 1e-8, 'AbsTol', 1e-8);
[t, S] = ode45(swing, [0 pi], [1; 0], opts);
fprintf('%.3f\n', S(end, 1));
```

Output:
```text
1.000
```

`s(1)` is the position, and its change is the speed `s(2)`. The mass starts at 1 and, after one full period of pi seconds, is back at 1. `S` has one row per time step and one column per state. `odeset` sets the wanted precision. The default relative tolerance is 0.001, so tighten it when digits matter.

### Stiff problems

If a system has very fast and very slow parts, `ode45` must take tiny steps and seems to hang. Such a problem is called **stiff**. Chemical reactions and electric circuits are often stiff. Use `ode15s` or `ode23s`, with the same call. A good habit is to try `ode45` first and switch when it is slow.

| Problem | Solver |
|---|---|
| normal | `ode45` |
| high precision wanted | `ode89`, `ode113` |
| stiff | `ode15s`, `ode23s` |
| values given at both ends | `bvp4c` |
| heat or flow in one space dimension | `pdepe` |

To stop at an event, such as a ball that hits the ground, set the option `'Events'` with a function that becomes zero at that moment.

### Exercise

A tank empties with `dh/dt = -0.5 * h`, starting at a height of 2. Calculate the height after 4 time units with `ode45`, and print it with two decimals. The exact value is `2 * exp(-2)`.

### Solution

```matlab
opts = odeset('RelTol', 1e-6);
[t, h] = ode45(@(t, h) -0.5 * h, [0 4], 2, opts);
fprintf('%.2f\n', h(end));
fprintf('%.2f\n', 2 * exp(-2));
```

Output:
```text
0.27
0.27
```

Compare with an exact solution whenever one exists. If you have none, solve again with a smaller tolerance and see which digits stay.

### Key points

- `fzero` needs a change of sign, and `fminsearch` finds only a local minimum.
- `integral` is for formulas, `trapz` for measured points.
- `ode45` takes a function of time and state, a time span and start values.
- Write equations of higher order as a system of first order.
- Use `ode15s` when `ode45` is very slow, since the problem is probably stiff.

### Questions

Question: What does it mean that a differential equation is stiff, and what do you do?
Answer: It has parts that change on very different time scales, so a normal solver must use tiny steps to stay stable even when the solution is smooth. I switch from ode45 to a solver made for this, such as ode15s.

Question: How do you solve a second order equation with ode45?
Answer: I introduce the first derivative as a second state. For x'' = -k*x the state is [x; v], and the function returns [v; -k*x]. The start values are a column with position and speed.

Question: integral gives an error about matrix dimensions. What is the likely cause?
Answer: integral calls the function with a vector of points. The function uses * or ^ in place of .* or .^, so MATLAB tries a matrix operation. Adding the dots fixes it.

Question: How do you know that a numeric result is good enough?
Answer: I compare with a case that has an exact solution, repeat the calculation with a stricter tolerance, and look at which digits change. I also check known properties, such as energy that must stay constant.
