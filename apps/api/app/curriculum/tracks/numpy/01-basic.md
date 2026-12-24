---
title: The basics
level: basic
---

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

### Key points

- The array keeps values of one type next to each other in memory, and NumPy loops over them in compiled code.

### Questions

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

### Key points

- Shape (4,).

### Questions

Question: An array has shape (100, 4), one row per person. What shape does mean(axis=0) return, and what does it hold?
Answer: Shape (4,). The row axis disappears, so it holds the mean of each of the four columns over all people.
