---
title: In depth
level: advanced
---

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

### Key points

- It does not move any values.

### Questions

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

### Key points

- A uint8 holds only 0 to 255, so larger results wrap around to small numbers without an error.

### Questions

Question: You make an image brighter by adding 100 to each uint8 pixel, and bright areas turn dark. Why?
Answer: A uint8 holds only 0 to 255, so larger results wrap around to small numbers without an error. Convert to a larger type, add, limit the values to 255, and convert back.
