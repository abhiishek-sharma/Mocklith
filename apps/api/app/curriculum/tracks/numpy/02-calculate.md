---
title: Calculate with arrays
level: basic
---

## Element by element: math, comparisons and where
NumPy's basic idea is that a formula for one number also works for a whole array. You write it once, and it applies to each value. The functions that do this are called **universal functions**, short **ufuncs**.

### Arithmetic and functions

```python
import numpy as np

width = np.array([3.0, 4.0, 6.0])
height = np.array([4.0, 3.0, 8.0])
print(width * height)
print(np.sqrt(width**2 + height**2))
print(7 % np.array([2, 3, 4]), -7 // 2, np.array([-7]) // 2)
print(np.round(np.exp(np.array([0, 1])), 3), np.log10([10, 1000]))
print(np.maximum(width, height), np.minimum(width, 4))
```

Output:
```text
[12. 12. 48.]
[ 5.  5. 10.]
[1 1 3] -4 [-4]
[1.    2.718] [1. 3.]
[4. 4. 8.] [3. 4. 4.]
```

`%` is the remainder of a division, and `//` divides and rounds **down**, so `-7 // 2` is -4 and not -3.

Use the functions of NumPy, not those of the module `math`. `math.sqrt` accepts only one number and raises a `TypeError` for an array with several.

| Group | Functions |
|---|---|
| Powers and logs | `sqrt`, `square`, `exp`, `log` (natural), `log2`, `log10`, `log1p` |
| Rounding | `round`, `floor`, `ceil`, `trunc` |
| Angles, in radians | `sin`, `cos`, `arctan2`, `deg2rad`, `hypot` |
| Sign and size | `abs`, `sign` |
| Two arrays | `maximum`, `minimum`, `mod`, `power` |

`np.maximum(a, b)` compares two arrays value by value. `np.max(a)` finds the largest value in one array. Mixing them up is a common mistake: `np.max(a, b)` takes `b` for the axis.

`*` always multiplies value by value, also for tables. The matrix product is `@`.

### Comparisons give arrays

```python
import numpy as np

age = np.array([15, 42, 67, 30])
adult = age >= 18
print(adult)
print(adult & (age < 65), ~adult)
print(adult.any(), adult.all(), adult.sum(), adult.mean())
```

Output:
```text
[False  True  True  True]
[False  True False  True] [ True False False False]
True False 3 0.75
```

Combine with `&`, `|` and `~`, and put brackets around each comparison, because these signs bind more tightly than `<`. The words `and` and `or` raise "The truth value of an array with more than one element is ambiguous". `sum()` counts the True values, and `mean()` gives their share.

### Choose by condition

`np.where(condition, a, b)` takes the value from `a` where the condition is true and from `b` elsewhere.

```python
import numpy as np

temp = np.array([-3.0, 12.0, 31.0, 22.0])
print(np.where(temp < 0, 0, temp))
print(np.clip(temp, 0, 25))
print(np.select([temp < 5, temp < 25], ["cold", "mild"], default="hot"))
print(np.where(temp > 20)[0])
```

Output:
```text
[ 0. 12. 31. 22.]
[ 0. 12. 25. 22.]
['cold' 'mild' 'hot' 'mild']
[2 3]
```

- `clip` limits values to a range. It is shorter than two `where` calls.
- `select` handles several conditions, and the first true one wins.
- `where` with only a condition gives the **positions**, one array for each axis. `np.flatnonzero(condition)` is the clearer name for one dimension.

`where` calculates **both** sides for all values and picks afterwards. So `np.where(b != 0, a / b, 0)` still divides by zero and shows a warning. To avoid the division, use the options `out` and `where` of the ufunc:

```python
import numpy as np

a, b = np.array([6.0, 5.0, 0.0]), np.array([2.0, 0.0, 0.0])
safe = np.divide(a, b, out=np.zeros_like(a), where=b != 0)
print(safe)
with np.errstate(divide="ignore", invalid="ignore"):
    print(a / b)
```

Output:
```text
[3. 0. 0.]
[ 3. inf nan]
```

`out` is the array that receives the results, and places where the condition is false keep what was in it. Division by zero does not stop NumPy: it gives `inf`, and zero by zero gives `nan`, "not a number", together with a warning.

### Compare floats

`0.1 + 0.2 == 0.3` is False, in NumPy as in all languages with binary fractions. Use `np.isclose(a, b)` for each value or `np.allclose(a, b)` for one answer.

### Exercise

Compute the body mass index, weight divided by the square of height, for weights `[50, 80, 95]` and heights `[1.6, 1.8, 1.7]`. Then label them: below 18.5 "low", below 25 "normal", otherwise "high".

### Solution

```python
import numpy as np

weight = np.array([50, 80, 95])
height = np.array([1.6, 1.8, 1.7])
index = weight / height**2
print(index.round(1))
print(np.select([index < 18.5, index < 25], ["low", "normal"], default="high"))
```

Output:
```text
[19.5 24.7 32.9]
['normal' 'normal' 'high']
```

The order of the conditions matters: a value below 18.5 is also below 25, and `select` takes the first match.

### Key points

- Formulas work on each value. Use NumPy functions, not those of `math`.
- `maximum` compares two arrays, `max` reduces one.
- Combine conditions with `&`, `|`, `~` and brackets.
- `where` picks from two sides but calculates both.
- Compare floats with `isclose`.

### Questions

Question: What is a ufunc?
Answer: A function that works on each element of its arrays, such as `np.add` or `np.exp`, in a compiled loop. Ufuncs support broadcasting, choose the result type and accept options such as `out` and `where`.

Question: Why does `np.where(b != 0, a / b, 0)` still show a warning?
Answer: The division `a / b` is computed for all values before `where` chooses. The zero division happens, only its result is not used. I use `np.divide` with `where=b != 0` and an `out` array, which skips these elements.

Question: What is the difference between np.max and np.maximum?
Answer: `np.max` reduces one array to its largest value, possibly along an axis. `np.maximum` compares two arrays element by element and returns an array.

Question: Why can you not write `if a > 0:` for an array?
Answer: The comparison gives one truth value for each element, and `if` needs exactly one. I have to say what I mean: `(a > 0).any()` or `(a > 0).all()`.

## Sums, means and other reductions
A **reduction** turns many values into fewer: a sum, a mean, the largest value. You met the `axis` rule already: the axis you name disappears. This lesson covers the reductions you need daily, what gaps do to them, and running results.

### The usual ones

```python
import numpy as np

points = np.array([[8, 6, 7], [3, 9, 5]])
print(points.sum(), points.mean(axis=1), points.max(axis=0))
print(points.argmax(), points.argmax(axis=1))
row, column = np.unravel_index(points.argmax(), points.shape)
print("row", row, "column", column)
print(np.median(points, axis=1), np.percentile(points, [25, 75]))
print(points.std().round(3), points.std(ddof=1).round(3))
```

Output:
```text
38 [7.         5.66666667] [8 9 7]
4 [0 1]
row 1 column 1
[7. 5.] [5.25 7.75]
1.972 2.16
```

- `argmax` gives the **position** of the largest value. Without an axis, the position counts through the flattened array. `unravel_index` turns it into row and column. For ties, you get the first position.
- `median` and `percentile` are functions, not methods.
- `std` divides by `n`. If your data is a sample and you want to estimate the spread of the whole, use `ddof=1`, which divides by `n - 1`. pandas uses `n - 1` by default, so the two libraries give different numbers for the same data.

### keepdims

Often you use the result to change the original table, for example to divide each row by its sum. Then the shapes must fit.

```python
import numpy as np

sales = np.array([[2.0, 6.0, 2.0], [5.0, 5.0, 10.0]])
row_sum = sales.sum(axis=1)
print(row_sum.shape, sales.sum(axis=1, keepdims=True).shape)
print(sales / sales.sum(axis=1, keepdims=True))
try:
    sales / row_sum
except ValueError as error:
    print(error)
```

Output:
```text
(2,) (2, 1)
[[0.2  0.6  0.2 ]
 [0.25 0.25 0.5 ]]
operands could not be broadcast together with shapes (2,3) (2,)
```

`keepdims=True` leaves the axis in place with size 1. So `(2, 3)` divided by `(2, 1)` works, and each row is divided by its own sum. If the table were square, the version without `keepdims` would run without an error and give wrong numbers. That is why `keepdims` is a good habit.

### Gaps: nan

A gap in a float array is `np.nan`. Every calculation with it gives `nan`.

```python
import numpy as np

temp = np.array([20.0, np.nan, 24.0])
print(temp.mean(), np.nanmean(temp), np.nanmax(temp))
print(temp == np.nan, np.isnan(temp))
print("known values:", np.count_nonzero(~np.isnan(temp)))
```

Output:
```text
nan 22.0 24.0
[False False False] [False  True False]
known values: 2
```

- `nansum`, `nanmean`, `nanmax`, `nanpercentile` and others skip gaps.
- `nan` is not equal to anything, not even to itself, so test with `isnan`.
- Integer arrays cannot hold `nan`. An array with a gap must be float.
- `nansum` of only gaps is 0, and `nanmean` of only gaps is `nan` with a warning.

Do not use the nan versions blindly. First find out why there are gaps, and how many.

### Running results and differences

```python
import numpy as np

income = np.array([10, -4, 7, 1])
print(np.cumsum(income), np.maximum.accumulate(np.cumsum(income)))
print(np.diff(income), np.prod(np.array([2, 3, 4])))

window = 3
padded = np.concatenate([[0], np.cumsum([4, 5, 6, 10, 2])])
print((padded[window:] - padded[:-window]) / window)
```

Output:
```text
[10  6 13 14] [10 10 13 14]
[-14  11  -6] 24
[5. 7. 6.]
```

- `cumsum` is the running total. `np.maximum.accumulate` is the largest value so far.
- `diff` gives the differences of neighbors and is one shorter than its input.
- The last lines compute a moving average with one subtraction for each window: the sum of a window is the difference of two running totals. This trick costs the same for a window of 3 or 3000.

### Adding many floats

`np.sum` adds in pairs of blocks, so rounding errors grow slowly. Still, `float32` is risky for sums over millions of values. Write `a.sum(dtype=np.float64)` or store the data as `float64`.

### Exercise

A table holds the times of 3 runners in 4 races, with `nan` for a missed race: `[[12, 11, nan, 13], [10, nan, nan, 12], [11, 11, 12, 10]]`. Compute the best time of each runner, the number of races of each, and the runner with the best mean.

### Solution

```python
import numpy as np

nan = np.nan
times = np.array([[12, 11, nan, 13], [10, nan, nan, 12], [11, 11, 12, 10]])
print(np.nanmin(times, axis=1))
print((~np.isnan(times)).sum(axis=1))
mean = np.nanmean(times, axis=1)
print(mean, "best:", np.argmin(mean))
```

Output:
```text
[11. 10. 10.]
[3 2 4]
[12. 11. 11.] best: 1
```

Runners 1 and 2 have the same mean, and `argmin` gives the first. It rests on two races for one and on four for the other, so report the number of races as well.

### Key points

- Reductions remove the axis you name, and `keepdims=True` keeps it with size 1.
- `argmax` gives a position. Use `unravel_index` for tables.
- `std` divides by n, and `ddof=1` gives the sample version.
- `nan` spreads through calculations. The nan functions skip it.
- `cumsum`, `diff` and `accumulate` keep the length or nearly keep it.

### Questions

Question: How do you subtract the mean of each row from a table?
Answer: `a - a.mean(axis=1, keepdims=True)`. Without `keepdims` the means have shape (n,) and are matched with the columns, which gives an error or, for a square table, wrong numbers.

Question: Why do np.std and pandas std give different results?
Answer: NumPy divides by n by default and pandas by n minus 1. `np.std(a, ddof=1)` gives the pandas value. For large n the difference is tiny.

Question: The mean of your array is nan. What do you do?
Answer: At least one value is nan. I count them with `np.isnan(a).sum()` and find out where they come from, for example a missing measurement or a division of zero by zero. If skipping is right, I use `nanmean` and report how many values are missing.

Question: How do you compute a moving average fast?
Answer: With running totals: the sum of a window is the difference between two entries of the cumulative sum, so each window costs one subtraction. For very long float series I watch the rounding error, or use a convolution or a library function.

## Masks and index arrays
Slices take regular pieces. Often you need values by a **condition**, or in an order that another array gives you. For this, NumPy accepts arrays as indexes. It is called **fancy indexing**, and it replaces a large part of all loops.

### A mask picks where it is True

```python
import numpy as np

speed = np.array([48, 63, 51, 90, 50])
fast = speed > 50
print(speed[fast], fast.sum())
speed[speed > 80] = 80
print(speed)

table = np.array([[1, -2], [-3, 4]])
print(table[table < 0])
table[table < 0] = 0
print(table)
```

Output:
```text
[63 51 90] 3
[48 63 51 80 50]
[-2 -3]
[[1 0]
 [0 4]]
```

- The mask must have the same shape as the array.
- The result of picking with a mask has always one dimension, because the True values form no rectangle.
- Assigning through a mask changes the original in place. That is the short way for "set all negative values to zero".

To pick whole **rows** by a condition on one column, the mask has one entry for each row: `data[data[:, 0] > 5]`.

### Index arrays pick by position

```python
import numpy as np

names = np.array(["ana", "ben", "cyd", "dan"])
print(names[[2, 0, 0]])
order = np.array([3, 1, 2, 0])
print(names[order])

table = np.arange(12).reshape(3, 4)
print(table[[2, 0]])
print(table[:, [3, 0]])
print(table[[0, 1, 2], [3, 0, 1]])
```

Output:
```text
['cyd' 'ana' 'ana']
['dan' 'ben' 'cyd' 'ana']
[[ 8  9 10 11]
 [ 0  1  2  3]]
[[ 3  0]
 [ 7  4]
 [11  8]]
[3 4 9]
```

- Positions can repeat and can be in any order. The result has the shape of the index array.
- One index array picks rows. `table[:, [3, 0]]` picks and reorders columns.
- **Two** index arrays are read in pairs: (0, 3), (1, 0), (2, 1). They do not give a rectangle. If you want rows 0 and 2 **with** columns 1 and 3 as a table, use `table[np.ix_([0, 2], [1, 3])]`.

The pair form answers a common need: one value from each row, by a column number for each row. For example the probability of the right class: `p[np.arange(len(p)), labels]`.

### It makes a copy

A slice gives a view, but a mask or an index array gives a **copy**, since the picked values do not lie in a regular pattern.

```python
import numpy as np

a = np.arange(5)
picked = a[[0, 1]]
picked[:] = 100
print(a)
a[[0, 1]] = 100
print(a)
a[a > 50][0] = -1
print(a)
```

Output:
```text
[0 1 2 3 4]
[100 100   2   3   4]
[100 100   2   3   4]
```

Changing `picked` does nothing to `a`. Assigning with the index on the left side works, because it writes directly. The third form fails silently: `a[a > 50]` builds a copy, and the `-1` goes into that copy.

### Repeated positions when you add

```python
import numpy as np

counts = np.zeros(4, dtype=int)
seen = np.array([1, 1, 3, 1])
counts[seen] += 1
print("lost:", counts)

counts = np.zeros(4, dtype=int)
np.add.at(counts, seen, 1)
print("right:", counts, np.bincount(seen, minlength=4))
print("sums:", np.bincount(seen, weights=[5, 6, 7, 8], minlength=4))
```

Output:
```text
lost: [0 1 0 1]
right: [0 3 0 1] [0 3 0 1]
sums: [ 0. 19.  0.  7.]
```

`counts[seen] += 1` reads all values, adds one and writes them back. For the position 1 it writes the same result three times. `np.add.at` counts each. `np.bincount` is the fast tool for whole numbers from zero, and with `weights` it adds up values by group. It is a groupby in one line.

### Exercise

`p` holds the predicted probabilities for 3 rows and 3 classes, `labels = [2, 0, 1]` the right classes. Get the probability of the right class for each row, and count how often the largest probability is at the right class.

### Solution

```python
import numpy as np

p = np.array([[0.1, 0.2, 0.7], [0.3, 0.6, 0.1], [0.2, 0.5, 0.3]])
labels = np.array([2, 0, 1])
print(p[np.arange(3), labels])
print("right:", (p.argmax(axis=1) == labels).sum(), "of", len(labels))
```

Output:
```text
[0.7 0.3 0.5]
right: 2 of 3
```

`np.arange(3)` supplies the row numbers, and `labels` the column for each row.

### Key points

- A mask picks where it is True, and the result has one dimension.
- An index array picks by position, in any order and with repeats.
- Two index arrays are read as pairs. Use `np.ix_` for a rectangle.
- Fancy indexing returns a copy, but assigning through it changes the original.
- With repeated positions, `+=` counts only once. Use `np.add.at` or `np.bincount`.

### Questions

Question: Does indexing return a view or a copy?
Answer: Basic indexing with numbers and slices gives a view. Indexing with a mask or an array of positions gives a copy. Assignment such as `a[mask] = 0` still changes the original, because it writes through the index.

Question: Why does `counts[idx] += 1` give wrong counts when idx has repeats?
Answer: It is executed as read, add, write once per element of the result, and repeated positions write the same value again. `np.add.at(counts, idx, 1)` or `np.bincount(idx)` handle repeats correctly.

Question: How do you take one element from each row, at a different column for each?
Answer: With two index arrays that are read as pairs: `a[np.arange(n), columns]`. `np.take_along_axis` does the same for more dimensions.

Question: a has shape (3, 4). What does a[[0, 2], [1, 3]] return?
Answer: The two values at (0, 1) and (2, 3), so shape (2,). For the 2 by 2 table of these rows and columns I use `a[np.ix_([0, 2], [1, 3])]`.
