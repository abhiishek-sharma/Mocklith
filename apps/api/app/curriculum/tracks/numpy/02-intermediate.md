---
title: Going further
level: intermediate
---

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

### Key points

- Broadcasting stretches both and gives a (100, 100) array of every pair, with no error.

### Questions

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

### Key points

- A slice is a view on the same memory, so sorting it in place moves values in the original.

### Questions

Question: A function sorts a slice of your array in place, and the original array changes. Why?
Answer: A slice is a view on the same memory, so sorting it in place moves values in the original. Pass a copy if the original must stay the same.
