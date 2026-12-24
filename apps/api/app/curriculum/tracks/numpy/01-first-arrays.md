---
title: Your first arrays
level: basic
---

## Why arrays, and how to install NumPy
You have a million temperatures in Celsius and need them in Fahrenheit. With a Python list you write a loop. It works, but it takes some dozens of milliseconds, and each number is a separate object in memory. **NumPy** gives you the **array**: many numbers of one type, stored side by side. A calculation on an array runs as one compiled loop and is often 10 to 100 times faster. Nearly every Python library for data, images and machine learning is built on it.

### Install

```bash
python -m venv .venv
source .venv/bin/activate
pip install numpy
```

On Windows the second line is `.venv\Scripts\activate`. By habit everybody imports it as `np`.

### The first array

```python
import numpy as np

celsius = np.array([20.5, 31.0, -4.0])
fahrenheit = celsius * 1.8 + 32
print(fahrenheit)
print(type(celsius).__name__, celsius.dtype, celsius.shape)
print(celsius.mean(), celsius.max())
```

Output:
```text
[68.9 87.8 24.8]
ndarray float64 (3,)
15.833333333333334 31.0
```

There is no loop. `celsius * 1.8` multiplies **each** value, and `+ 32` adds to each. This style is called **vectorized**. Every array has two properties that you will look at all the time:

- `dtype` is the type of the values, here `float64`, a number with a fraction in 64 bits.
- `shape` is the size in each dimension. `(3,)` means one dimension with 3 values. The comma belongs to it, because a shape is always a tuple.

### An array is not a list

```python
import numpy as np

numbers = [1, 2, 3]
array = np.array(numbers)
print(numbers * 2, array * 2)
print(numbers + [10], array + 10)
print(array + np.array([10, 20, 30]))

array[0] = 7.9
print(array)
print(np.array([1, 2.5, 3]), np.array([1, "a"]))
```

Output:
```text
[1, 2, 3, 1, 2, 3] [2 4 6]
[1, 2, 3, 10] [11 12 13]
[11 22 33]
[7 2 3]
[1.  2.5 3. ] ['1' 'a']
```

- With a list, `*` repeats and `+` joins. With an array, both calculate.
- An array has **one type**. Writing 7.9 into an array of whole numbers stores 7, and there is no warning. This is one of the most common silent errors.
- If you mix types when you create an array, NumPy picks one that can hold all. Whole numbers next to 2.5 become floats. Next to a text, everything becomes text, which is almost never what you want.
- An array has a fixed size. `np.append` exists, but it builds a new array each time. Collect values in a list, and convert once at the end.

### Why it is fast

A Python list stores references to number objects that lie somewhere in memory. For each step of a loop, Python follows the reference, checks the type, creates a new object for the result and counts references. An array stores the plain numbers next to each other. NumPy checks the type once, and then a compiled loop runs over the numbers. The processor loads neighboring numbers together and can add several with one instruction.

| Point | Python list | NumPy array |
|---|---|---|
| Types | anything, mixed | one type for all |
| Size | grows and shrinks | fixed |
| Memory per number | about 32 bytes or more | 8 bytes for `float64` |
| Arithmetic on all values | loop | one expression |
| Dimensions | lists in lists | real rows and columns |

### When to use something else

For a few dozen values, lists are fine and even faster, because each NumPy call has a small fixed cost. For tables with names and mixed types, use pandas, which keeps its columns in arrays. For work on graphics processors, PyTorch and similar libraries offer arrays with nearly the same functions.

### Exercise

The prices `[100, 250, 80]` get 20 percent tax, and then a fixed 5 is added for shipping. Compute the final prices and their sum without a loop.

### Solution

```python
import numpy as np

prices = np.array([100, 250, 80])
final = prices * 1.2 + 5
print(final, final.sum())
```

Output:
```text
[125. 305. 101.] 531.0
```

`prices` holds whole numbers. Multiplied by 1.2, the result is a new array of floats, and `prices` stays as it was.

### Key points

- An array holds many values of one type side by side, with a fixed size.
- Arithmetic works on each value without a loop.
- `dtype` and `shape` describe an array. Look at both first.
- Writing a fraction into an integer array cuts it off without a warning.
- Collect values in a list and convert once.

### Questions

Question: Why is NumPy faster than a Python loop over a list?
Answer: The values have one type and lie next to each other in memory, so a compiled loop can process them without checking types or creating objects at each step. The processor also loads neighboring values together and handles several per instruction.

Question: What is the difference between `[1, 2] * 2` and `np.array([1, 2]) * 2`?
Answer: The list is repeated, so the result is `[1, 2, 1, 2]`. The array is multiplied value by value, so the result is `[2, 4]`.

Question: You assign 2.9 to an element of an integer array. What happens?
Answer: The array keeps its type, so the fraction is cut off and 2 is stored, with no message. I convert the array to float first if fractions are possible.

Question: Why should you not grow an array with np.append in a loop?
Answer: An array has a fixed size, so each call creates a new one and copies everything. The total work grows with the square of the length. I append to a list and convert at the end, or create the full array first and fill it.

## Create arrays in every way you need
Arrays seldom come from typed lists. You need ranges, grids, zeros to fill, or the same shape as another array. This lesson shows the functions for that, and two traps with ranges.

### From data

`np.array(list)` makes a new array. A list of lists gives two dimensions. All inner lists must have the same length, or you get a `ValueError`. `np.asarray(x)` converts only if `x` is not already an array, so it avoids a useless copy. Use it at the start of your own functions.

### Filled arrays

```python
import numpy as np

print(np.zeros(3), np.ones((2, 2), dtype=int).tolist(), np.full(3, 7))
print(np.eye(3, dtype=int))
like = np.zeros_like(np.array([[1.5, 2.5]]))
print(like, like.dtype)
space = np.empty((2, 3))
print(space.shape)
```

Output:
```text
[0. 0. 0.] [[1, 1], [1, 1]] [7 7 7]
[[1 0 0]
 [0 1 0]
 [0 0 1]]
[[0. 0.]] float64
(2, 3)
```

- The shape is one argument. For several dimensions you pass a tuple: `np.zeros((2, 3))`, not `np.zeros(2, 3)`.
- `zeros` gives floats unless you state a `dtype`.
- `eye` is the identity matrix, with ones on the diagonal.
- `zeros_like`, `ones_like` and `full_like` copy shape and type from another array.
- `empty` reserves memory without filling it, so it contains whatever was there. Use it only when you write every value right after.

### Ranges

```python
import numpy as np

print(np.arange(5), np.arange(2, 10, 3))
print(np.linspace(0, 1, 5))
print(len(np.arange(1, 1.3, 0.1)), np.arange(1, 1.3, 0.1))
print(np.linspace(0, 1, 4, endpoint=False))
print(np.logspace(0, 3, 4))
```

Output:
```text
[0 1 2 3 4] [2 5 8]
[0.   0.25 0.5  0.75 1.  ]
4 [1.  1.1 1.2 1.3]
[0.   0.25 0.5  0.75]
[   1.   10.  100. 1000.]
```

`arange(start, stop, step)` works like `range`: the end is **not** included. `linspace(start, stop, count)` gives a number of evenly spaced values, and the end **is** included.

Look at the third line. `arange(1, 1.3, 0.1)` should stop before 1.3, but it has four values. The step 0.1 cannot be stored exactly, and the rounding adds one more. So the rule is: `arange` for whole numbers, `linspace` for fractions.

`logspace(0, 3, 4)` gives powers of ten, from `10**0` to `10**3`. It is used to try values such as learning rates.

### Grids

For a calculation at every point of a plane, you need all pairs of x and y.

```python
import numpy as np

x = np.linspace(0, 2, 3)
y = np.linspace(0, 1, 2)
xx, yy = np.meshgrid(x, y)
print(xx)
print(yy)
print(xx**2 + yy)
print(np.indices((2, 2)).tolist())
```

Output:
```text
[[0. 1. 2.]
 [0. 1. 2.]]
[[0. 0. 0.]
 [1. 1. 1.]]
[[0. 1. 4.]
 [1. 2. 5.]]
[[[0, 0], [1, 1]], [[0, 1], [0, 1]]]
```

`meshgrid` repeats x for each row and y for each column. Then you can write a formula with `xx` and `yy` as if they were single numbers. Later you will see that broadcasting does the same without storing the repeated values.

### From a function or from text

`np.fromiter((n * n for n in range(5)), dtype=int)` reads a generator without building a list first. `np.fromfunction(lambda r, c: r + 10 * c, (2, 3))` calls the function once with arrays of positions. `np.tile` repeats a whole array, and `np.repeat` repeats each value: `np.repeat([1, 2], 2)` gives `[1 1 2 2]`, and `np.tile([1, 2], 2)` gives `[1 2 1 2]`.

| Need | Function |
|---|---|
| known values | `np.array`, `np.asarray` |
| zeros, ones, one value | `zeros`, `ones`, `full` |
| whole number steps | `arange` |
| a number of points between two ends | `linspace` |
| all pairs of two axes | `meshgrid` |
| repeat values | `repeat`, `tile` |
| random numbers | `np.random.default_rng()` |

### Exercise

Create an array with 8 rows and 8 columns with a chess pattern: 0 at the top left, neighbors always different. Print only the first two rows.

### Solution

```python
import numpy as np

rows, columns = np.indices((8, 8))
board = (rows + columns) % 2
print(board[:2])

other = np.zeros((8, 8), dtype=int)
other[::2, 1::2] = 1
other[1::2, ::2] = 1
print("same:", bool((board == other).all()))
```

Output:
```text
[[0 1 0 1 0 1 0 1]
 [1 0 1 0 1 0 1 0]]
same: True
```

The first way says the rule: the sum of row and column is odd. The second uses slices with a step of 2, which the lesson about indexing explains.

### Key points

- Pass shapes as a tuple. `zeros` and `ones` give floats unless you say otherwise.
- `arange` excludes the end, `linspace` includes it.
- Use `linspace` and not `arange` for steps with a fraction.
- `empty` contains garbage until you fill it.
- `meshgrid` gives all pairs of two axes.

### Questions

Question: What is the difference between arange and linspace?
Answer: `arange` takes a step and leaves out the end. `linspace` takes the number of points and includes the end. For fractions I use `linspace`, because rounding of the step can give `arange` one value too many.

Question: When would you use np.empty?
Answer: When I will write every element directly afterwards and want to save the time for filling. It returns uninitialized memory, so reading before writing gives random leftovers. If in doubt, I use `zeros`.

Question: What is the difference between np.array and np.asarray?
Answer: `np.array` copies by default. `np.asarray` returns the same array if the input already is one with the right type, and converts otherwise. It is useful at the start of functions that accept lists and arrays.

Question: What does np.array([[1, 2], [3]]) do?
Answer: It raises a ValueError, because the rows have different lengths and cannot form a rectangle. I pad the rows to one length, or keep a list of arrays.

## Shapes, axes and dimensions
Most errors in NumPy are errors of shape. The message says "operands could not be broadcast together with shapes (3,) (4,)", or worse, there is no message and the result has the wrong size. If you can read shapes, you can solve almost all of these problems alone.

### Dimensions

```python
import numpy as np

line = np.array([5, 6, 7])
table = np.array([[1, 2, 3], [4, 5, 6]])
cube = np.zeros((2, 3, 4))
for a in (line, table, cube):
    print(a.ndim, a.shape, a.size)
print(len(table))
```

Output:
```text
1 (3,) 3
2 (2, 3) 6
3 (2, 3, 4) 24
2
```

- `ndim` is the number of dimensions, `shape` the size of each, and `size` the total number of values.
- `len` gives only the size of the first dimension.
- Read `(2, 3, 4)` from the outside in: 2 blocks, each with 3 rows of 4 values.

What the dimensions mean is up to you. Common habits are `(rows, columns)` for tables, `(height, width, colors)` for a picture, and `(pictures, height, width, colors)` for a set of pictures.

### Axes

A dimension is also called an **axis**, counted from 0. Axis 0 goes down the rows, axis 1 goes across the columns. Many functions take `axis`, and there is one rule: **the axis you name disappears.**

```python
import numpy as np

sales = np.array([[5, 0, 2], [1, 4, 8]])
print(sales.sum())
print(sales.sum(axis=0))
print(sales.sum(axis=1))
print(np.zeros((2, 3, 4)).sum(axis=1).shape)
```

Output:
```text
20
[ 6  4 10]
[ 7 13]
(2, 4)
```

The table has the shape `(2, 3)`: two shops, three days. `sum(axis=0)` removes the 2 and leaves `(3,)`: one number for each day. `sum(axis=1)` removes the 3 and leaves `(2,)`: one number for each shop. You do not have to imagine directions. Cross out the axis in the shape, and what is left is the shape of the result. Negative numbers count from the end, so `axis=-1` is always the last one.

### (3,), (1, 3) and (3, 1)

These three hold the same numbers and behave differently.

| Shape | Name | Looks like |
|---|---|---|
| `(3,)` | one dimension, neither row nor column | `[5 6 7]` |
| `(1, 3)` | a table with one row | `[[5 6 7]]` |
| `(3, 1)` | a table with one column | `[[5], [6], [7]]` |

```python
import numpy as np

line = np.array([5, 6, 7])
column = line.reshape(-1, 1)
row = line[np.newaxis, :]
print(line.shape, column.shape, row.shape)
print(line.T.shape, column.T.shape)
print((line + column).shape)
print(column.ravel().shape)
```

Output:
```text
(3,) (3, 1) (1, 3)
(3,) (1, 3)
(3, 3)
(3,)
```

- `reshape(-1, 1)` makes a column. The `-1` means "calculate this size yourself".
- `np.newaxis`, which is the same as `None`, adds a dimension of size 1 at that place.
- `.T` swaps the axes. A one-dimensional array has only one axis, so `.T` does **nothing** to it. This surprises many people.
- Adding `(3,)` and `(3, 1)` gives `(3, 3)`, every value with every other. The lesson about broadcasting explains why. For now, remember that this mistake gives no error.
- `ravel()` makes it one-dimensional again.

### Printing long arrays

NumPy shortens large arrays with three points. `np.set_printoptions(precision=2, suppress=True)` shows two digits and avoids forms such as `1.2e-05`. It changes only the display.

### A habit that saves hours

Write the shape as a comment next to each line that changes it, and check it in your functions:

```python
import numpy as np


def scores(X, w):
    assert X.ndim == 2 and w.shape == (X.shape[1],), (X.shape, w.shape)
    return X @ w  # (n, d) @ (d,) -> (n,)


print(scores(np.ones((4, 3)), np.array([1, 2, 3])))
try:
    scores(np.ones((4, 3)), np.array([1, 2]))
except AssertionError as error:
    print("wrong shapes:", error)
```

Output:
```text
[6. 6. 6. 6.]
wrong shapes: ((4, 3), (2,))
```

### Exercise

An array `photos` has the shape `(100, 32, 32, 3)`: 100 pictures with three colors. Which `axis` do you use for the mean brightness of each picture, and which for the mean picture? Check the shapes in code.

### Solution

```python
import numpy as np

photos = np.zeros((100, 32, 32, 3))
print(photos.mean(axis=(1, 2, 3)).shape)
print(photos.mean(axis=0).shape)
```

Output:
```text
(100,)
(32, 32, 3)
```

You may pass several axes as a tuple, and all of them disappear.

### Key points

- `shape` gives the size of each dimension, and an axis is one of them, counted from 0.
- In a reduction such as `sum`, the axis you name disappears from the shape.
- `(3,)`, `(1, 3)` and `(3, 1)` are different, and `.T` does nothing to the first.
- `reshape(-1, 1)` makes a column, and `ravel()` makes one dimension.
- Check shapes with `assert` at the start of a function.

### Questions

Question: A has shape (100, 4). What does A.mean(axis=0) return?
Answer: An array of shape (4,), the mean of each column over the 100 rows. The axis I name disappears from the shape.

Question: What is the difference between shape (3,) and (3, 1)?
Answer: The first has one dimension and is neither a row nor a column. The second is a table with three rows and one column. They behave differently in broadcasting and in matrix products, and transposing the first changes nothing.

Question: What does -1 mean in reshape?
Answer: NumPy computes this size from the total number of values and the other sizes. It can be used for only one dimension, and the division must have no remainder.

Question: How do you turn a one-dimensional array into a column?
Answer: With `a.reshape(-1, 1)` or `a[:, np.newaxis]`. `.T` does not work, because there is only one axis to swap.

## Pick values with indexes and slices
You need the third column, the last ten rows, every second value, or the picture without its border. Indexing in NumPy extends what you know from lists to several dimensions, with one big difference: a slice is not a copy.

### One dimension

```python
import numpy as np

a = np.arange(10) * 10
print(a[0], a[-1], a[2:5], a[::3], a[::-1][:3])
```

Output:
```text
0 90 [20 30 40] [ 0 30 60 90] [90 80 70]
```

The form is `start:stop:step`, and the stop is not included, as with lists. `a[::-1]` reverses.

### Several dimensions

Write one index for each axis, separated by commas, in **one** pair of brackets.

```python
import numpy as np

table = np.arange(12).reshape(3, 4)
print(table)
print(table[1, 2], table[-1, -1])
print("row:", table[1], "column:", table[:, 1])
print(table[:2, 1:3])
print(table[:, 1].shape, table[:, 1:2].shape)
```

Output:
```text
[[ 0  1  2  3]
 [ 4  5  6  7]
 [ 8  9 10 11]]
6 11
row: [4 5 6 7] column: [1 5 9]
[[1 2]
 [5 6]]
(3,) (3, 1)
```

- `table[1]` is short for `table[1, :]`, a whole row.
- `table[:, 1]` is a column. It comes out with one dimension, because a single number as an index **removes** that axis. A slice such as `1:2` keeps the axis, with size 1.
- `table[1][2]` works too, but it first builds the row and then picks from it. It is slower, and with slices it is wrong: `table[:2][1:3]` takes rows twice and no columns.

Three points, `...`, stand for "all axes in between". For a stack of color pictures, `photos[..., 0]` is the red channel, however many axes come before.

### A slice is a view

```python
import numpy as np

data = np.arange(6)
part = data[1:4]
part[0] = 99
print(data)

safe = data[1:4].copy()
safe[0] = 0
print(data)
print(np.shares_memory(data, part), np.shares_memory(data, safe))
```

Output:
```text
[ 0 99  2  3  4  5]
[ 0 99  2  3  4  5]
True False
```

`part` is a **view**: a new array object that looks at the same memory. So a change in `part` is a change in `data`. With Python lists, a slice is a copy, so this surprises newcomers. The reason is speed: taking half of a huge array costs nothing. If you need an independent part, call `.copy()`.

### Assign to a slice

You can write into a part directly, with one value or with an array of the right shape.

```python
import numpy as np

picture = np.ones((4, 5), dtype=int)
picture[0, :] = 7
picture[:, 0] = 0
picture[1:3, 2:4] = [[5, 6], [8, 9]]
print(picture)
picture[...] = 0
print(picture.sum())
```

Output:
```text
[[0 7 7 7 7]
 [0 1 5 6 1]
 [0 1 8 9 1]
 [0 1 1 1 1]]
0
```

`picture[...] = 0` fills the existing array. `picture = 0` would only make the name point at the number 0. The same difference exists between `a[:] = b`, which writes into `a`, and `a = b`, which gives `b` a second name.

### Loops over arrays

`for row in table` gives one row after another, each as a view. `np.ndenumerate(table)` gives the position and the value of every element. Such loops are fine for printing or for a few hundred steps. For calculations they lose the whole advantage of NumPy, so look for an expression on whole arrays first.

### Going outside

A single index outside of the array raises an `IndexError`. A slice outside is cut off without an error: `np.arange(3)[1:100]` gives `[1 2]`, and `np.arange(3)[5:]` gives an empty array. An empty array then travels on, and its mean is `nan` with a warning. If a result is empty, look at the slices first.

### Exercise

From `field = np.arange(25).reshape(5, 5)`, take the inner 3 by 3 part, the four corners as a 2 by 2 table, and the last column from bottom to top.

### Solution

```python
import numpy as np

field = np.arange(25).reshape(5, 5)
print(field[1:-1, 1:-1])
print(field[::4, ::4])
print(field[::-1, -1])
```

Output:
```text
[[ 6  7  8]
 [11 12 13]
 [16 17 18]]
[[ 0  4]
 [20 24]]
[24 19 14  9  4]
```

A step of 4 takes rows 0 and 4 and columns 0 and 4, which are the corners.

### Key points

- One pair of brackets with one index per axis: `a[row, column]`.
- A single number removes the axis, and a slice keeps it.
- A slice is a view on the same memory. Use `.copy()` for an independent part.
- `a[:] = value` writes into the array, and `a = value` only moves the name.
- Slices outside of the array give an empty result without an error.

### Questions

Question: What is the difference between a[1][2] and a[1, 2]?
Answer: For single numbers the value is the same, but `a[1][2]` first creates a view of the row and is slower. With slices the results differ: `a[:2][1:3]` slices the rows twice, while `a[:2, 1:3]` slices rows and columns.

Question: You change a slice and the original array changes too. Why?
Answer: Basic slicing returns a view that shares the memory of the original. It is fast because nothing is copied. If I need independence, I call `copy()` on the slice.

Question: What shapes do a[:, 0] and a[:, 0:1] have for a (5, 3) array?
Answer: The first is `(5,)`, because an integer index removes the axis. The second is `(5, 1)`, because a slice keeps it.

Question: What does a[...] = 0 do, and how is it different from a = 0?
Answer: The first writes zeros into the existing array, so everybody who holds this array sees them. The second only binds the name to the number 0 and leaves the array unchanged.

## Data types and conversion
The type of an array decides which numbers fit, how exact they are and how much memory they need. Python hides this from you: its integers grow without limit. NumPy numbers have a fixed size, and when a result does not fit, you often get no error, only a wrong number.

### The common types

| Type | Bytes | Range or precision |
|---|---|---|
| `int8`, `uint8` | 1 | -128 to 127; 0 to 255 (pictures) |
| `int16` | 2 | about 32 thousand |
| `int32` | 4 | about 2.1 billion |
| `int64` | 8 | about 9 times 10 to the 18th, the default |
| `float16` | 2 | 3 digits |
| `float32` | 4 | 7 digits, usual in machine learning |
| `float64` | 8 | 15 to 16 digits, the default |
| `bool` | 1 | True and False |
| `complex128` | 16 | two floats |
| `datetime64[D]` | 8 | dates, here in days |

`np.iinfo("int32")` and `np.finfo("float32")` show the limits.

### Convert

```python
import numpy as np

a = np.array([1.9, -1.9, 2.5])
print(a.astype(int), np.round(a).astype(int))
print(np.array(["3", "4.5"]).astype(float))
print(np.array([0, 2, -1]).astype(bool))
print(np.array([True, False, True]).sum())
print(np.array([300, -1]).astype("uint8"))
```

Output:
```text
[ 1 -1  2] [ 2 -2  2]
[3.  4.5]
[False  True  True]
2
[ 44 255]
```

- `astype` returns a **new** array.
- Converting to integer cuts off the fraction, toward zero. Round first if you mean rounding.
- `np.round(2.5)` gives 2. NumPy rounds a half to the next **even** number, so that many roundings do not push a sum upward.
- 300 does not fit into `uint8`. It wraps around: 300 minus 256 is 44, and -1 becomes 255. No error.

### Overflow in calculations

```python
import numpy as np

pixels = np.array([100, 200, 250], dtype=np.uint8)
print(pixels + 50)
print(pixels.astype(int) + 50)
print(np.clip(pixels.astype(int) + 50, 0, 255).astype(np.uint8))
print(pixels.sum(), pixels.mean())
```

Output:
```text
[150 250  44]
[150 250 300]
[150 250 255]
550 183.33333333333334
```

Making the picture brighter turned the brightest pixels dark. The cure is always the same: convert to a larger type, calculate, limit with `clip`, convert back. `sum` is safe here, because NumPy adds small integers in a larger type.

NumPy refuses a Python number that cannot fit at all: `np.uint8(1) + 300` raises an `OverflowError`. But array with array, or results that grow too large, wrap silently.

### Which type comes out?

When two types meet, NumPy takes one that can hold both.

```python
import numpy as np

i32 = np.ones(2, dtype=np.int32)
f32 = np.ones(2, dtype=np.float32)
print((i32 + f32).dtype, (f32 + f32).dtype)
print((f32 * 2.5).dtype, (f32 * np.float64(2.5)).dtype)
print((i32 / i32).dtype, (i32 // i32).dtype)
print(np.array([1, 2]).dtype, np.array([1, 2.0]).dtype)
```

Output:
```text
float64 float32
float32 float64
float64 int32
int64 float64
```

- `int32` with `float32` gives `float64`, since `float32` cannot hold all 32-bit integers exactly.
- A plain Python number such as `2.5` is flexible and does not change the type of the array. A NumPy number, `np.float64(2.5)`, has a fixed type and pulls the result up to `float64`. This rule holds since NumPy 2.
- `/` always gives floats, and `//` keeps integers.

So a single `np.float64` value can double the memory of a large calculation that you wanted in `float32`. If the type matters, check `result.dtype`.

### Size in memory

`a.nbytes` is the size of the data. A thousand by thousand by thousand array of `float64` needs 8 GB, and in `float32` it needs 4. Choose `float32` when seven digits are enough. Keep `float64` for sums over very many values, for money-like results and for solving equations.

### Exercise

The array `np.array([250, 10], dtype=np.uint8)` and `np.array([10, 250], dtype=np.uint8)` are two pictures. Compute the absolute difference of the pixels. First show the wrong result of a plain subtraction.

### Solution

```python
import numpy as np

a = np.array([250, 10], dtype=np.uint8)
b = np.array([10, 250], dtype=np.uint8)
print("wrong:", np.abs(a - b))
print("right:", np.abs(a.astype(np.int16) - b.astype(np.int16)))
```

Output:
```text
wrong: [240  16]
right: [240 240]
```

`uint8` has no negative numbers, so 10 minus 250 wraps around to 16. `int16` holds everything from -255 to 255.

### Key points

- NumPy numbers have a fixed size, and results that do not fit wrap around silently.
- `astype(int)` cuts off the fraction. `np.round` rounds halves to the even number.
- For pictures: convert to a larger type, calculate, `clip`, convert back.
- Python numbers keep the type of the array, NumPy numbers can change it.
- `float32` has about 7 digits, `float64` about 16.

### Questions

Question: You add 100 to a uint8 image, and bright areas turn dark. Why?
Answer: `uint8` holds 0 to 255, and larger results wrap around, so 200 plus 100 becomes 44. I convert to a larger type, add, clip to 0 to 255 and convert back.

Question: What does np.array([1.7, -1.7]).astype(int) give?
Answer: `[1, -1]`. The fraction is cut off toward zero. For rounding I call `np.round` first.

Question: float32 or float64?
Answer: `float64` is the default and right for statistics, long sums and linear algebra, with about 16 digits. `float32` halves the memory and is faster on many processors, and its 7 digits are enough for pictures and most neural networks.

Question: Your float32 pipeline suddenly returns float64. What could be the cause?
Answer: One operand is `float64`: an array created with the default type, or a NumPy scalar such as the result of a mean over float64 data. Plain Python numbers do not cause it. I check the types step by step and create arrays with `dtype=np.float32`.
