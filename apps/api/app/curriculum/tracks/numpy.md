---
title: NumPy
group: data
summary: Work with fast arrays, shapes, broadcasting, views and number types.
aliases: Numerical Python, numpy arrays
---

# Basic

## Arrays hold one type
A NumPy array stores many values of one type side by side in memory. A Python list stores references to separate objects. Because of this, NumPy can run a loop over an array in compiled code, which is much faster than a Python loop. Two properties describe an array: `shape`, the size in each dimension, and `dtype`, the type of the values. Arithmetic works on each element. The trap is that a new value must fit the type: assigning 2.9 into an array of whole numbers stores 2, with no error.

```python
import numpy as np

prices = np.array([10, 20, 30])
prices.shape  # (3,)
prices * 2  # [20 40 60]
[10, 20, 30] * 2  # a list repeats: [10, 20, 30, 10, 20, 30]

prices[0] = 2.9
prices  # [ 2 20 30]
prices.astype(float)  # a new array that can hold fractions
```

Question: Why is arithmetic on a large NumPy array faster than a Python loop over a list?
Answer: The array keeps values of one type next to each other in memory, and NumPy loops over them in compiled code. A Python loop handles each object separately and checks its type every time.

## Axes and masks
Many functions take an `axis`. The axis you name is the one that disappears. For a table with shape (rows, columns), `sum(axis=0)` adds down the rows and gives one result per column, and `sum(axis=1)` gives one result per row. To choose values by a condition, compare the array: this gives an array of true and false values, called a mask, and you can index with it. Combine masks with `&`, `|` and `~`, with brackets around each comparison. The words `and` and `or` raise an error for arrays with more than one value.

```python
import numpy as np

sales = np.array([[5, 0, 2], [1, 4, 8]])
sales.sum(axis=0)  # [ 6  4 10], one per column
sales.sum(axis=1)  # [ 7 13], one per row
sales[(sales > 0) & (sales < 5)]  # [2 1 4]
(sales > 3).sum()  # 3 values are above 3
```

Question: An array has shape (100, 4), one row per person. What shape does mean(axis=0) return, and what does it hold?
Answer: Shape (4,). The row axis disappears, so it holds the mean of each of the four columns over all people.

# Intermediate

## Broadcasting rules
NumPy can combine arrays of different shapes without copying data. It compares the shapes from the last dimension backwards. Two sizes fit if they are equal or if one of them is 1, and missing dimensions count as 1. A size of 1 is then stretched to match. So a (3, 4) table minus a (4,) row of column means works. The dangerous case is shape (3,) with shape (3, 1): they fit, but the result is (3, 3), which is rarely what you wanted. Print shapes when a result looks strange, and use `keepdims=True` to keep a dimension of size 1.

```python
import numpy as np

table = np.array([[1.0, 2.0], [3.0, 6.0]])
table - table.mean(axis=0)  # [[-1. -2.] [ 1.  2.]]
table / table.sum(axis=1, keepdims=True)  # each row now sums to 1

a = np.array([1, 2, 3])  # shape (3,)
b = np.array([[1], [2], [3]])  # shape (3, 1)
(a - b).shape  # (3, 3), not (3,)
```

Question: You subtract predictions of shape (100, 1) from targets of shape (100,). What happens, and why is it a problem?
Answer: Broadcasting stretches both and gives a (100, 100) array of every pair, with no error. Any mean error computed from it is wrong, so make the shapes equal first.

## Views and copies
Slicing an array does not copy it. You get a view, a new array object that uses the same memory, so changing the slice changes the original. This saves time and memory, but it surprises people who expect Python list behavior. Indexing with a mask or a list of positions makes a copy. `reshape` returns a view when it can. When a function changes its input, or when you keep a small slice of a huge array for a long time, call `.copy()`. The second case matters because the view keeps the whole original in memory. `np.shares_memory` tells you whether two arrays overlap.

```python
import numpy as np

data = np.arange(6)  # [0 1 2 3 4 5]
part = data[1:3]  # a view
part[0] = 99
data  # [ 0 99  2  3  4  5]

picked = data[[1, 2]]  # a copy
picked[0] = 0
data[1]  # still 99
np.shares_memory(data, part)  # True
np.shares_memory(data, picked)  # False
```

Question: A function sorts a slice of your array in place, and the original array changes. Why?
Answer: A slice is a view on the same memory, so sorting it in place moves values in the original. Pass a copy if the original must stay the same.

# Advanced

## Strides and memory order
An array is one block of memory plus a shape and strides. The strides say how many bytes to move for one step in each dimension. This is why `a.T` and most slices are instant: NumPy only changes the shape and strides. By default, rows are stored one after another, called C order. Processors load memory in small neighboring pieces, so walking along the last axis is quick, while jumping between rows wastes most of each piece. On large arrays, this can make the same number of additions several times slower. Fortran order stores columns together. Some libraries want one order and copy your data if it has the other, which costs time and memory.

```python
import numpy as np

a = np.zeros((1000, 500), dtype=np.float64)
a.strides  # (4000, 8): the next row is 4000 bytes away
a.T.strides  # (8, 4000): same memory, read the other way
a[:, 0].flags["C_CONTIGUOUS"]  # False: values are 4000 bytes apart
np.ascontiguousarray(a[:, 0])  # a compact copy
```

Question: How can NumPy transpose a huge array instantly?
Answer: It does not move any values. It returns a view with the shape and strides swapped, so the same memory is read in a different order.

## Overflow and rounding traps
NumPy numbers have a fixed size, unlike Python integers, which grow. In array arithmetic, a result that is too large for the type wraps around with no error: adding 200 and 100 as `uint8` gives 44. This often hits image data. Convert to a larger type before you calculate. Floats have a different problem: most decimal fractions are not exact, so compare with `np.isclose` and not `==`. `float32` keeps about 7 digits, so adding small values to a very large one can change nothing. One `nan` also makes a whole sum `nan`. Functions such as `nansum` skip it, but first find out why it is there.

```python
import numpy as np

a = np.array([200], dtype=np.uint8)
b = np.array([100], dtype=np.uint8)
a + b  # [44]
a.astype(np.int32) + b  # [300]

np.float32(100_000_000) + np.float32(1)  # still 100000000
np.isclose(0.1 + 0.2, 0.3)  # True
```

Question: You make an image brighter by adding 100 to each uint8 pixel, and bright areas turn dark. Why?
Answer: A uint8 holds only 0 to 255, so larger results wrap around to small numbers without an error. Convert to a larger type, add, limit the values to 255, and convert back.
