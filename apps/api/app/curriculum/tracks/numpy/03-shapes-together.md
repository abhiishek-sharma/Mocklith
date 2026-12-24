---
title: Broadcasting, reshaping and memory
level: intermediate
---

## Broadcasting: combine different shapes
`table - table.mean(axis=0)` subtracts 4 numbers from a table with 100 rows and 4 columns. The shapes `(100, 4)` and `(4,)` are different, and still it works. The rule behind it is called **broadcasting**. It saves loops and memory, and it is the source of the most expensive silent errors in NumPy.

### The rule

Write the two shapes under each other, aligned on the **right**. Compare from the last axis to the first.

1. If a shape is shorter, put ones in front of it.
2. Two sizes fit if they are equal, or if one of them is 1.
3. A size of 1 is stretched to the other size.
4. If a pair does not fit, you get an error.

```text
(100, 4)        (3, 1)         (5, 1, 4)       (100, 4)
     (4)           (3)            (3, 1)          (100)
--------        ------         ---------       --------
(100, 4)        (3, 3)         (5, 3, 4)       error: 4 and 100
```

"Stretched" does not mean that values are copied. NumPy only walks over the same numbers again.

### In use

```python
import numpy as np

table = np.array([[1.0, 10.0], [3.0, 30.0], [5.0, 50.0]])
print(table - table.mean(axis=0))
print(table / table.max(axis=1, keepdims=True))
print(table * np.array([100, 1]))
```

Output:
```text
[[ -2. -20.]
 [  0.   0.]
 [  2.  20.]]
[[0.1 1. ]
 [0.1 1. ]
 [0.1 1. ]]
[[100.  10.]
 [300.  30.]
 [500.  50.]]
```

- The column means have the shape `(2,)`. They fit the last axis, so each column gets its own mean.
- For something per **row**, you need the shape `(3, 1)`. `keepdims=True` gives it.
- One factor for each column, for example to change units, needs just a list of factors.

### All pairs

Give one array the shape `(n, 1)`, and combine it with `(m,)`: you get a table of all pairs.

```python
import numpy as np

print(np.arange(1, 4)[:, None] * np.arange(1, 6))

shops = np.array([[0.0, 0.0], [3.0, 4.0]])
people = np.array([[3.0, 0.0], [0.0, 0.0], [3.0, 3.0]])
difference = people[:, None, :] - shops[None, :, :]
distance = np.sqrt((difference**2).sum(axis=2))
print(difference.shape, distance.shape)
print(distance.round(1))
print("nearest shop:", distance.argmin(axis=1))
```

Output:
```text
[[ 1  2  3  4  5]
 [ 2  4  6  8 10]
 [ 3  6  9 12 15]]
(3, 2, 2) (3, 2)
[[3.  4. ]
 [0.  5. ]
 [4.2 1. ]]
nearest shop: [0 0 1]
```

`people[:, None, :]` has the shape `(3, 1, 2)`, `shops[None, :, :]` has `(1, 2, 2)`. Together they give `(3, 2, 2)`: for each person and each shop, the difference in both coordinates. Then the sum over the last axis gives the squared distance. This pattern is behind nearest neighbor search, clustering and many interview tasks.

### The silent mistake

```python
import numpy as np

truth = np.array([1.0, 2.0, 3.0])
guess = np.array([[1.0], [2.0], [3.0]])
print((truth - guess).shape)
print("error:", ((truth - guess) ** 2).mean().round(3))
print("right:", ((truth - guess.ravel()) ** 2).mean())
```

Output:
```text
(3, 3)
error: 1.333
right: 0.0
```

The guesses are perfect, and the error should be 0. But `(3,)` minus `(3, 1)` gives all 9 pairs. There is no message. Many models return predictions as a column, so this happens in real projects. Protect yourself: `assert truth.shape == guess.shape` before you calculate an error.

### The price of large pairs

All pairs of 50,000 people and 50,000 shops in two dimensions would need 50,000 times 50,000 times 2 times 8 bytes, which is 40 GB. Broadcasting itself uses no extra memory, but the **result** does. Work in blocks of rows, or use a formula that avoids the large middle step: the squared distance is `a**2 + b**2 - 2 * a * b`, so `(A**2).sum(1)[:, None] + (B**2).sum(1) - 2 * A @ B.T` needs only the `(n, m)` table. Rounding can make tiny values slightly negative, so clip at 0 before the square root.

### Look before you calculate

`np.broadcast_shapes((5, 1, 4), (3, 1))` returns the resulting shape or raises an error, without any data. `np.broadcast_to(a, shape)` shows you the stretched array as a read-only view.

### Exercise

A table `(4, 3)` has the points of 4 students in 3 tests. The tests have the weights `[0.5, 0.3, 0.2]`, and each student has a bonus `[0, 1, 2, 0]` that is added to **every** test. Compute the weighted result of each student with `points = np.full((4, 3), 10.0)`.

### Solution

```python
import numpy as np

points = np.full((4, 3), 10.0)
weights = np.array([0.5, 0.3, 0.2])
bonus = np.array([0, 1, 2, 0])
print(((points + bonus[:, None]) * weights).sum(axis=1))
```

Output:
```text
[10. 11. 12. 10.]
```

The weights belong to the last axis and fit directly. The bonus belongs to the first axis, so it needs the shape `(4, 1)`.

### Key points

- Align shapes on the right. Sizes fit if they are equal or one is 1.
- Something per column fits directly, something per row needs `keepdims` or `[:, None]`.
- `(n, 1)` with `(m,)` gives a table of all pairs.
- `(n,)` with `(n, 1)` gives `(n, n)` without an error, so compare shapes first.
- The result can be huge even if the inputs are small.

### Questions

Question: Explain the broadcasting rules.
Answer: Shapes are compared from the last axis backwards, and missing axes in front count as 1. Two sizes are compatible if they are equal or one of them is 1. Size 1 is stretched without copying data. Any other pair raises an error.

Question: You compute the mean squared error of predictions with shape (100, 1) and targets with shape (100,). What happens?
Answer: Broadcasting creates a (100, 100) table of all pairs, and the mean over it is wrong, with no error message. I bring both to the same shape first and assert that the shapes are equal.

Question: How do you compute all distances between two sets of points without a loop?
Answer: I insert axes so that the shapes are (n, 1, d) and (1, m, d), subtract, square, sum over the last axis and take the root. For large sets I use the formula with squared norms and a matrix product, or work in blocks, because the middle array needs n times m times d numbers.

Question: Why does (100, 4) minus (100,) fail, and how do you repair it?
Answer: The last axes are 4 and 100, which do not fit. The 100 values belong to the rows, so they need the shape (100, 1): `a - b[:, None]`.

## Reshape, join and split
Data rarely arrives in the shape that a function wants. Pictures must become rows, columns must be joined, a batch needs an extra axis. This lesson shows the tools and the one thing they can get wrong: the order of the values.

### reshape keeps the order

```python
import numpy as np

a = np.arange(6)
print(a.reshape(2, 3))
print(a.reshape(2, 3).T)
print(a.reshape(3, 2))
print(a.reshape(2, -1).shape)
try:
    a.reshape(4, 2)
except ValueError as error:
    print(error)
```

Output:
```text
[[0 1 2]
 [3 4 5]]
[[0 3]
 [1 4]
 [2 5]]
[[0 1]
 [2 3]
 [4 5]]
(2, 3)
cannot reshape array of size 6 into shape (4,2)
```

`reshape` reads the values row by row and writes them row by row into the new shape. The number of values must stay the same. Compare the second and third result: both have the shape `(3, 2)`, but `.T` swaps rows and columns, while `reshape(3, 2)` only cuts the line in other places. If you want to swap axes and use `reshape`, you get a table with the right shape and mixed up values. No error tells you.

### Swap axes

For more than two axes, `transpose` takes the new order of the axes.

```python
import numpy as np

photo = np.zeros((32, 48, 3))
print(photo.transpose(2, 0, 1).shape)
print(np.moveaxis(photo, -1, 0).shape, np.swapaxes(photo, 0, 1).shape)
```

Output:
```text
(3, 32, 48)
(3, 32, 48) (48, 32, 3)
```

The numbers in `transpose(2, 0, 1)` say: first the old axis 2, then the old 0, then the old 1. Some libraries want the colors first and others want them last, so you will need this. `moveaxis` says it more clearly.

### Flatten

`ravel()` gives one dimension, and it is a view when possible. `flatten()` always copies. `reshape(len(a), -1)` keeps the first axis and joins the rest. That is how pictures become rows: `(100, 32, 32, 3)` becomes `(100, 3072)`.

### Add and remove axes of size 1

`a[None]` or `np.expand_dims(a, 0)` adds an axis, for example to turn one picture into a batch with one. `np.squeeze(a)` removes all axes of size 1. Give `squeeze` the axis, as in `np.squeeze(a, axis=0)`. Without it, a batch that happens to have one row loses its batch axis as well, and the program fails only on such days.

### Join

```python
import numpy as np

a = np.array([[1, 2], [3, 4]])
b = np.array([[5, 6]])
print(np.concatenate([a, b], axis=0))
print(np.concatenate([a, b.T], axis=1))

x, y = np.array([1, 2, 3]), np.array([10, 20, 30])
print(np.stack([x, y]).shape, np.stack([x, y], axis=1).shape)
print(np.column_stack([x, y]))
```

Output:
```text
[[1 2]
 [3 4]
 [5 6]]
[[1 2 5]
 [3 4 6]]
(2, 3) (3, 2)
[[ 1 10]
 [ 2 20]
 [ 3 30]]
```

- `concatenate` joins along an axis that **exists**. All other sizes must be equal.
- `stack` creates a **new** axis. All arrays must have the same shape.
- `column_stack` makes columns from one-dimensional arrays, the usual way to build a table of features.
- `vstack` and `hstack` are short forms for joining rows and columns.

The arrays go into **one** list. `np.concatenate(a, b)` takes `b` for the axis and fails.

### Split

```python
import numpy as np

a = np.arange(10)
print([part.tolist() for part in np.split(a, [3, 7])])
print([part.tolist() for part in np.array_split(a, 3)])
print(a[:9].reshape(-1, 3).mean(axis=1))
```

Output:
```text
[[0, 1, 2], [3, 4, 5, 6], [7, 8, 9]]
[[0, 1, 2, 3], [4, 5, 6], [7, 8, 9]]
[1. 4. 7.]
```

`split(a, [3, 7])` cuts **before** the positions 3 and 7. `array_split(a, 3)` makes three parts as equal as possible. The last line shows a trick: to reduce every three values to their mean, reshape into rows of three and reduce the axis.

### Exercise

You have 6 measurements in the order: sensor 1 at time 0, sensor 2 at time 0, sensor 1 at time 1 and so on: `[10, 90, 11, 91, 12, 92]`. Build a table with one row for each sensor and one column for each time.

### Solution

```python
import numpy as np

values = np.array([10, 90, 11, 91, 12, 92])
print("wrong:", values.reshape(2, 3).tolist())
print("right:", values.reshape(3, 2).T.tolist())
```

Output:
```text
wrong: [[10, 90, 11], [91, 12, 92]]
right: [[10, 11, 12], [90, 91, 92]]
```

The values that lie next to each other belong to one time. So the last axis of the reshape must be the sensor, `(3 times, 2 sensors)`, and then the transpose swaps the two.

### Key points

- `reshape` keeps the order of the values and only changes where rows end.
- Use `.T`, `transpose` or `moveaxis` to swap axes, never `reshape`.
- `concatenate` joins along an existing axis, `stack` makes a new one.
- Give `squeeze` an axis.
- For blocks, reshape to `(-1, size)` and reduce the last axis.

### Questions

Question: What is the difference between reshape and transpose?
Answer: `reshape` keeps the values in reading order and changes the sizes. `transpose` changes the order of the axes, so a value at (i, j) moves to (j, i). For a (2, 3) array, `a.T` and `a.reshape(3, 2)` have the same shape but different contents.

Question: What is the difference between concatenate and stack?
Answer: `concatenate` joins arrays along an axis they already have, so two (3, 4) arrays become (6, 4) or (3, 8). `stack` adds a new axis, so they become (2, 3, 4) by default.

Question: ravel or flatten?
Answer: `ravel` returns a view when the memory layout allows it, so it is cheap, and changes may affect the original. `flatten` always returns a copy. I use `ravel` for reading and `flatten` when I need independence.

Question: Your picture looks like colored noise after loading into another library. What do you suspect?
Answer: The axes were reshaped and not transposed, or the library expects colors first and got them last. The shape can be right while the values are mixed. I use `transpose` or `moveaxis` and test with a picture that I know.

## Views, copies and in-place work
Two arrays can share one block of memory. That makes NumPy fast, because slices, transposes and reshapes cost nothing. It also means that a change in one place can appear in another. This lesson gives you rules to know what you have.

### View or copy?

| Operation | Result |
|---|---|
| `a[2:5]`, `a[:, 0]`, `a[::-1]` | view |
| `a.T`, `a.transpose(...)`, `a[None]` | view |
| `a.reshape(...)`, `a.ravel()` | view if possible, otherwise copy |
| `a[mask]`, `a[[0, 2]]` | copy |
| `a + 1`, `np.sort(a)`, `a.astype(...)` | new array |
| `a.copy()`, `a.flatten()` | copy |
| `np.asarray(a)` | the same array, if the type fits |

```python
import numpy as np

a = np.arange(6).reshape(2, 3)
tests = {
    "slice": a[:, 1:], "transpose": a.T, "ravel": a.ravel(),
    "ravel of T": a.T.ravel(), "mask": a[a > 2], "astype": a.astype(float),
}
for name, result in tests.items():
    print(f"{name:11}", np.shares_memory(a, result))
```

Output:
```text
slice       True
transpose   True
ravel       True
ravel of T  False
mask        False
astype      False
```

`a.T.ravel()` must be a copy: in the transposed table, the values in reading order do not lie next to each other in memory. `np.shares_memory` is the reliable test. `result.base is None` tells you whether an array owns its memory.

### In functions

A function receives the same array as its caller, not a copy. If it writes into it, the caller sees the change.

```python
import numpy as np


def scale_bad(values):
    values -= values.min()
    return values / values.max()


def scale(values):
    shifted = values - values.min()
    return shifted / shifted.max()


data = np.array([10.0, 20.0, 30.0])
print(scale(data), data)
print(scale_bad(data), data)
```

Output:
```text
[0.  0.5 1. ] [10. 20. 30.]
[0.  0.5 1. ] [ 0. 10. 20.]
```

`values -= ...` changes the array in place, and `values = values - ...` makes a new one. The two lines look alike and behave differently. A function should not change its input, unless its name or its description says so.

### In place on purpose

For very large arrays, in-place work saves memory and time, because no new array must be created.

```python
import numpy as np

a = np.ones(4)
b = np.full(4, 3.0)
a *= 2
np.add(a, b, out=a)
print(a)
whole = np.array([1, 2, 3])
try:
    whole += 0.5
except TypeError as error:
    print(type(error).__name__)
```

Output:
```text
[5. 5. 5. 5.]
UFuncTypeError
```

`a = a * 2 + b` creates two arrays, one for the middle result and one for the end. The version above creates none. The last lines show a limit: an integer array cannot take floats in place, and NumPy refuses this. (Assigning single values, as in `whole[0] = 0.5`, cuts the fraction off without any error.)

### Overlap

`a[1:] = a[:-1]` shifts the values by one. Source and target overlap, and NumPy takes care of it, as if the right side had been copied first. If you write such a shift as a Python loop, you copy the first value into all places.

### Small views keep large arrays alive

```python
import numpy as np


def last_values(count):
    huge = np.zeros(1_000_000)
    return huge[-count:], huge[-count:].copy()


view, own = last_values(3)
print(view.nbytes, view.base.nbytes, own.base is None)
```

Output:
```text
24 8000000 True
```

The view has 24 bytes, but it holds the whole 8 MB in memory, because it points into it. If you keep small pieces of many large arrays, for example one row from each of a thousand files, memory fills up. Copy the piece.

### Protect an array

`a.flags.writeable = False` makes an array read-only. A later write raises a `ValueError`. That is useful for constants and for data that several parts of a program share.

### Exercise

What is `a` at the end? `a = np.zeros(4)`, `b = a[1:3]`, `b += 5`, `b = b + 1`, `a[0] = b[0]`. Think first, then run it.

### Solution

```python
import numpy as np

a = np.zeros(4)
b = a[1:3]
b += 5
b = b + 1
a[0] = b[0]
print(a, b)
```

Output:
```text
[6. 5. 5. 0.] [6. 6.]
```

`b += 5` writes through the view into `a`. `b = b + 1` creates a new array, and from then on `b` has nothing to do with `a`.

### Key points

- Slices, transposes and most reshapes are views. Masks, index arrays and arithmetic give new arrays.
- Check with `np.shares_memory`.
- `x -= y` changes the array in place, `x = x - y` makes a new one.
- Functions should not change their input without saying so.
- Copy small pieces that you keep, so that the large array can be freed.

### Questions

Question: How do you find out whether an array is a view?
Answer: `np.shares_memory(a, b)` answers it for two arrays. The attribute `base` is None if the array owns its memory and refers to another array otherwise. In general, basic slicing gives views and fancy indexing gives copies.

Question: A function normalizes an array and the caller's data changed too. Why?
Answer: The function used an in-place operation such as `x -= x.mean()` or wrote into a slice, and it works on the same array as the caller. I write `x = x - x.mean()` or copy the input first.

Question: When is an in-place operation worth it?
Answer: For large arrays in a hot loop, where allocating a new array costs time and memory. I use augmented assignment or the `out` argument. The price is that other views see the change, so I do it only on arrays that my code owns.

Question: You keep the first row of each of 1000 large arrays, and memory runs out. Why?
Answer: Each row is a view that keeps its whole array alive. I store `row.copy()`, so that the large arrays can be freed.
