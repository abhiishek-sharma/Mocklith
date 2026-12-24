---
title: Inside NumPy, precision and speed
level: advanced
---

## Memory layout and strides
How can NumPy transpose a table with a billion values in a microsecond? And why is adding up the columns sometimes much slower than adding up the rows, with the same number of additions? The answer is how an array lies in memory.

### One line of memory

Memory has no rows and columns. It is one long line of bytes. An array consists of a pointer to its first value, the type, the shape and the **strides**: how many bytes to go forward for one step along each axis.

```python
import numpy as np

a = np.arange(12, dtype=np.int64).reshape(3, 4)
print(a.shape, a.strides)
print(a.T.shape, a.T.strides)
print(a[:, 1:3].strides, a[::2].strides, a[::-1].strides)
print(np.broadcast_to(np.arange(4), (1000, 4)).strides)
```

Output:
```text
(3, 4) (32, 8)
(4, 3) (8, 32)
(32, 8) (64, 8) (-32, 8)
(0, 8)
```

Each number has 8 bytes. One step to the right is 8 bytes, and one step down skips a whole row, 32 bytes. The value at `(i, j)` is at `start + i * 32 + j * 8`.

Now everything becomes simple:

- **Transpose** swaps the shape and the strides. No value moves.
- **Slices** change the start, the shape and the strides. A step of 2 doubles the stride, and a reversed axis has a negative one.
- **Broadcasting** uses the stride 0: each step down stays at the same place.

All these are views, and they take the same short time for any size.

### Row order and column order

By default, rows lie one after another. This is **C order**. If columns lie together, it is **Fortran order**. You can choose with `order="F"`, and libraries for linear algebra often prefer it.

```python
import numpy as np

c = np.array([[1, 2, 3], [4, 5, 6]])
f = np.asfortranarray(c)
print(c.ravel(order="K"), f.ravel(order="K"))
print((c == f).all(), c.flags["C_CONTIGUOUS"], f.flags["C_CONTIGUOUS"])
print(c[:, 0].flags["C_CONTIGUOUS"], np.ascontiguousarray(c[:, 0]).strides)
```

Output:
```text
[1 2 3 4 5 6] [1 4 2 5 3 6]
True True False
False (8,)
```

`order="K"` shows the values as they lie in memory. Both arrays are equal as tables and different in memory.

### Why the order matters for speed

The processor does not load single numbers. It loads **cache lines** of usually 64 bytes, which is 8 floats at once. If you walk along a row, one load serves 8 steps. If you walk down a column of a wide table, each step needs a new line and uses only one number of it.

```python
import numpy as np

table = np.ones((8000, 8000))
by_rows = [table[i].sum() for i in range(8000)]
by_columns = [table[:, j].sum() for j in range(8000)]
```

| Loop | Time on one ordinary computer |
|---|---|
| over rows | about 50 ms |
| over columns | about 550 ms |

Both do 64 million additions. With a table of 1000 by 1000, which fits into the cache of the processor, the difference nearly disappears. The functions of NumPy with an `axis` know about this and choose a good order themselves. Your own loops over slices do not. So let your loop run over the first axis, and keep the data that you use together next to each other. If you mostly work by column, store the table in Fortran order or transpose it once with `np.ascontiguousarray(a.T)`.

### Sliding windows

With strides, you can see overlapping windows as a table without copying:

```python
import numpy as np

x = np.array([1, 5, 2, 8, 3, 9])
windows = np.lib.stride_tricks.sliding_window_view(x, 3)
print(windows)
print(windows.max(axis=1), windows.strides)
```

Output:
```text
[[1 5 2]
 [5 2 8]
 [2 8 3]
 [8 3 9]]
[5 8 8 9] (8, 8)
```

The table has four rows, but the memory still holds only six numbers. Both strides are 8. The view is read-only, so nobody changes a value that appears in three windows by accident. For long windows this is not the fastest way, because each window is still computed in full.

The older function `as_strided` lets you set strides freely. A wrong number there reads memory that does not belong to you, so avoid it.

### Exercise

An array `(1000, 500)` of `float32` in C order: what are its strides? What are the strides of `a[::10, ::2]`? How many bytes does the second really use on its own?

### Solution

```python
import numpy as np

a = np.zeros((1000, 500), dtype=np.float32)
part = a[::10, ::2]
print(a.strides, part.strides, part.shape)
print("values:", part.nbytes, "kept alive:", a.nbytes)
```

Output:
```text
(2000, 4) (20000, 8) (100, 250)
values: 100000 kept alive: 2000000
```

A row has 500 times 4 bytes, so 2000. The part holds 100 times 250 values, 100,000 bytes, but as a view it keeps all 2 million bytes alive.

### Key points

- An array is a start, a type, a shape and strides over one line of memory.
- Transposes, slices and broadcasting only change shape and strides.
- C order stores rows together, Fortran order columns.
- Walking along neighbors in memory is fast, jumping is slow.
- `sliding_window_view` shows windows without a copy.

### Questions

Question: How can NumPy transpose a huge array instantly?
Answer: It creates a view with the shape and the strides swapped. The data does not move, only the rule for finding a value changes.

Question: What are strides?
Answer: The number of bytes to move in memory for one step along each axis. A (3, 4) array of int64 in C order has the strides (32, 8). Slices, transposes and broadcasting are all expressed through strides.

Question: Why can a loop over columns be slower than a loop over rows?
Answer: In C order the values of a row lie together, so one cache line delivers several of them. The values of a column are far apart, so nearly every step loads a new cache line. Fortran order turns this around.

Question: When would you call np.ascontiguousarray?
Answer: When a compiled library needs values without gaps, or when I read a strided view such as a column many times. It copies once, and after that each pass is fast.

## Floating point precision and stable formulas
`0.1 + 0.2` is `0.30000000000000004`. In a report nobody cares. But in long calculations such errors can grow until a result is completely wrong, and NumPy gives no warning. You need to know where the danger is.

### What a float can hold

A `float64` stores about 16 significant digits and an exponent. The gap to the next number grows with the size of the number.

```python
import numpy as np

print(np.finfo(np.float64).eps, np.finfo(np.float32).eps)
print(np.spacing(1.0), np.spacing(1e16))
print(1e16 + 1 == 1e16)
print(np.float32(16_777_216) + np.float32(1))
with np.errstate(over="ignore"):
    print(np.finfo(np.float64).max, np.array([1e308]) * 10)
```

Output:
```text
2.220446049250313e-16 1.1920929e-07
2.220446049250313e-16 2.0
True
1.6777216e+07
1.7976931348623157e+308 [inf]
```

`eps` is the gap after 1. Near `1e16` the gap is 2, so adding 1 changes nothing. In `float32`, this already happens at 16.7 million. Results that are too large become `inf`, with a warning.

### Compare with a tolerance

```python
import numpy as np

a = np.array([0.1 + 0.2, 1e-9, 1e10 + 1])
b = np.array([0.3, 0.0, 1e10])
print(a == b)
print(np.isclose(a, b))
print(np.isclose(a, b, rtol=1e-12, atol=0))
```

Output:
```text
[False False False]
[ True  True  True]
[ True False False]
```

`isclose` accepts a difference up to `atol + rtol * abs(b)`, with defaults of `1e-8` and `1e-5`. Look at the third pair: a difference of 1 in ten billion counts as close. And at the second: a billionth counts as zero. If your values are that small, set `atol` yourself.

### Three ways to lose digits

**Adding a small number to a large one.** The small one is lost. Sum small numbers first, or in a larger type.

**Subtracting two nearly equal numbers.** The leading digits cancel, and what remains is mostly rounding error. This is **cancellation**, the most dangerous one.

**Many steps.** Each step adds a tiny error. `np.sum` adds in pairs of blocks and keeps the error small. A running total in a loop does not.

```python
import math

import numpy as np

x = 1e-10
print("bad ", (np.exp(x) - 1) / x)
print("good", np.expm1(x) / x)

tenth = np.full(10_000_000, 0.1, dtype=np.float32)
print("running total:", np.cumsum(tenth)[-1])
print("np.sum:", tenth.sum())
print("in float64:", round(tenth.sum(dtype=np.float64), 1))
print(np.array([1e16, 1.0, -1e16]).sum(), math.fsum([1e16, 1.0, -1e16]))
```

Output:
```text
bad  1.000000082740371
good 1.00000000005
running total: 1.087937e+06
np.sum: 1.0000001e+06
in float64: 1000000.0
0.0 1.0
```

The true limit of the first line is 1. The bad form is wrong from the eighth digit on. `expm1(x)` calculates `e**x - 1` without the cancellation. The running total of ten million times 0.1 in `float32` should be a million and is far away from it. In the last line, the 1 is lost next to `1e16`. `math.fsum` from the standard library keeps track of all digits and gives the exact answer, but it is slow.

### Formulas that survive

| Instead of | Use | Why |
|---|---|---|
| `np.exp(x) - 1` | `np.expm1(x)` | cancellation for small x |
| `np.log(1 + x)` | `np.log1p(x)` | the same |
| `np.sqrt(x**2 + y**2)` | `np.hypot(x, y)` | squares can overflow |
| `np.log(np.exp(a) + np.exp(b))` | `np.logaddexp(a, b)` | overflow |
| product of many probabilities | sum of logs | underflow to 0 |
| `inv(A) @ b` | `solve(A, b)` | fewer rounding steps |

The softmax function shows the standard trick, subtracting the maximum:

```python
import numpy as np


def softmax(scores):
    powers = np.exp(scores - scores.max())
    return powers / powers.sum()


scores = np.array([1000.0, 1001.0])
with np.errstate(over="ignore", invalid="ignore"):
    print(np.exp(scores) / np.exp(scores).sum())
print(softmax(scores).round(3))
```

Output:
```text
[nan nan]
[0.269 0.731]
```

### Find the first nan

A `nan` spreads through everything after it. Stop at the place where it is born:

```python
import numpy as np

with np.errstate(all="raise"):
    try:
        np.log(np.array([1.0, 0.0]))
    except FloatingPointError as error:
        print(error)
```

Output:
```text
divide by zero encountered in log
```

`errstate(all="raise")` turns warnings into errors inside the block. In tests, `assert np.isfinite(result).all()` catches both `nan` and `inf`.

### Reproducible to the last bit?

The same code can differ in the last digits between two computers, because sums are split differently and libraries use different instructions. So never test floats with `==` in automatic tests. Use `np.testing.assert_allclose(got, want, rtol=1e-7)`.

### Exercise

The variance can be computed as "mean of squares minus square of the mean". Do it for `x = 1e9 + np.array([0.0, 1.0, 2.0])`, and compare with `x.var()`. What happened, and what is a better formula?

### Solution

```python
import numpy as np

x = 1e9 + np.array([0.0, 1.0, 2.0])
print("short formula:", (x**2).mean() - x.mean() ** 2)
print("numpy:", x.var().round(4), "own:", ((x - x.mean()) ** 2).mean().round(4))
```

Output:
```text
short formula: 0.0
numpy: 0.6667 own: 0.6667
```

The squares are near `1e18`, where the gap between two floats is 128. The difference of two such numbers cannot show a value of 0.67. Subtract the mean first, so that the numbers are small before you square them.

### Key points

- `float64` has about 16 digits, `float32` about 7, and the gap grows with the number.
- Subtracting nearly equal numbers destroys digits.
- Compare with `isclose` or `assert_allclose`, and choose the tolerance for your scale.
- Know `expm1`, `log1p`, `hypot`, `logaddexp` and the trick with the maximum.
- `errstate(all="raise")` finds the place where a `nan` is born.

### Questions

Question: Why is 0.1 + 0.2 not equal to 0.3?
Answer: These fractions have no exact form in binary, so each is stored with a tiny rounding error, and the errors do not cancel. I compare floats with a tolerance, for example with `np.isclose`.

Question: What is catastrophic cancellation?
Answer: Subtracting two nearly equal numbers removes the common leading digits, so the remaining digits are dominated by earlier rounding errors. I rewrite the formula, for example with `log1p` or `expm1`, or subtract the mean before squaring.

Question: How do you find where nan values enter a long calculation?
Answer: I run it with `np.errstate(all="raise")`, so that the first invalid operation raises an error with a traceback. Otherwise I check `np.isfinite` after each step. Typical sources are zero divided by zero, logs of zero or less, and inf minus inf.

Question: Your sum over float32 data is slightly wrong. What do you change?
Answer: I sum in `float64` with `a.sum(dtype=np.float64)`. For the running total I convert first. If the data has very different sizes, I also look at the order of adding or use `math.fsum` for an exact result.

## Replace loops with array code
The phrase "vectorize this" appears in every code review of numeric Python. It means: say what happens to whole arrays, and let compiled loops do the work. There are only a few patterns, and with them you can rewrite most loops.

### The patterns

| Loop | Array code |
|---|---|
| calculate for each element | a formula or a ufunc |
| `if` inside the loop | `np.where`, `np.select`, a mask |
| count or add when a condition holds | `mask.sum()`, `a[mask].sum()` |
| compare with the neighbor | `a[1:] - a[:-1]`, `np.diff` |
| running total, best so far | `cumsum`, `maximum.accumulate` |
| two nested loops over pairs | broadcasting with `[:, None]` |
| add into groups | `np.bincount`, `np.add.at` |
| look up a value in a table | `table[index]` |
| first position where something holds | `np.argmax(mask)` after `mask.any()` |

### From loop to array, step by step

Task: a price series. For each day, how far is the price below the highest price so far, in percent? What is the worst such fall?

```python
import numpy as np


def worst_fall_loop(prices):
    best, worst = prices[0], 0.0
    for price in prices:
        best = max(best, price)
        worst = max(worst, (best - price) / best)
    return worst


def worst_fall(prices):
    best = np.maximum.accumulate(prices)
    return ((best - prices) / best).max()


prices = np.array([100.0, 120.0, 90.0, 110.0, 80.0, 130.0])
print(round(worst_fall_loop(prices), 3), round(float(worst_fall(prices)), 3))
```

Output:
```text
0.333 0.333
```

How to find such a form: write down which variables the loop carries from step to step. Here it is `best`, a running maximum, and NumPy has it. Everything else depends only on the current day. So it becomes an ordinary formula.

### Run lengths

"How long is the longest run of ones?" The trick is to look at the places where the value changes.

```python
import numpy as np


def longest_run(bits):
    edges = np.diff(np.concatenate([[0], bits, [0]]))
    starts, ends = np.flatnonzero(edges == 1), np.flatnonzero(edges == -1)
    return int((ends - starts).max(initial=0))


print(longest_run(np.array([0, 1, 1, 0, 1, 1, 1])))
print(longest_run(np.array([0, 0])))
```

Output:
```text
3
0
```

A zero on each side makes sure that runs at the ends are closed. `initial=0` gives an answer for the case without any run, where `max` of an empty array would raise an error.

### Tables as lookups

A chain of conditions on small whole numbers is just a table:

```python
import numpy as np

points_for = np.array([0, 10, 25, 50])
level = np.array([3, 1, 1, 0, 2])
print(points_for[level])

text = np.frombuffer(b"hello", dtype=np.uint8)
is_vowel = np.zeros(256, dtype=bool)
is_vowel[list(b"aeiou")] = True
print(is_vowel[text].sum(), "vowels")
```

Output:
```text
[50 10 10  0 25]
2 vowels
```

### When it does not work

If each step depends on the **result** of the last one in a way that is not a known accumulation, vectorizing is not possible, for example `x = max(0, x + step)` with a limit on both sides. Then keep the loop, but compile it. **Numba** is a package that translates a Python function with loops into machine code:

```python
from numba import njit


@njit
def balance(moves, low, high):
    level, out = 0.0, moves.copy()
    for i in range(len(moves)):
        level = min(high, max(low, level + moves[i]))
        out[i] = level
    return out
```

The first call compiles and takes a moment. After that it runs at the speed of C. Other ways are Cython and small libraries in C or Rust.

`np.vectorize` is **not** such a tool. In spite of its name, it is a Python loop in disguise, for convenience only. The same holds for `np.apply_along_axis`.

### When it is not worth it

An array expression that nobody understands is worse than a clear loop that runs for a second. All pairs of 100,000 elements need 80 GB, so a loop over blocks is better there. And for ten values, the loop is faster anyway.

Always keep the simple loop as a **test**: run both on small random inputs and compare.

### Exercise

Write without a loop: for a list of daily steps, count on how many days the value was higher than on **both** neighboring days. Test with `[3, 8, 5, 6, 9, 9, 2, 4]`.

### Solution

```python
import numpy as np

steps = np.array([3, 8, 5, 6, 9, 9, 2, 4])
middle = steps[1:-1]
peaks = (middle > steps[:-2]) & (middle > steps[2:])
print(peaks.sum(), "at positions", np.flatnonzero(peaks) + 1)
```

Output:
```text
1 at positions [1]
```

Three slices of the same array, shifted against each other, replace the index arithmetic. The positions need `+ 1`, because `middle` starts at the second value. The two nines are no peak, since neither is higher than the other.

### Key points

- Ask what the loop carries from step to step. If it is a running sum or maximum, there is an array form.
- Shifted slices compare neighbors, and broadcasting compares all pairs.
- Edges from `np.diff` find runs.
- `np.vectorize` is not fast. Use Numba for loops that must stay.
- Test the array form against the simple loop.

### Questions

Question: How do you approach vectorizing a loop?
Answer: I look at which variables carry over between steps. If none, the body becomes a formula with masks. If it is a running sum, maximum or a neighbor, I use `cumsum`, `accumulate` or shifted slices. For pairs I use broadcasting. I compare the result with the loop on random data.

Question: Does np.vectorize make code fast?
Answer: No. It calls the Python function once per element and only gives it the convenience of broadcasting. For speed I express the work with ufuncs or compile the loop with Numba.

Question: When do you keep a loop?
Answer: When each step depends on the result of the previous one in an irregular way, when the array form would need far too much memory, or when the data is small and the loop is clearer. If such a loop is hot, I compile it.

Question: How do you find the first position where a condition holds?
Answer: `np.argmax(mask)` returns the first True, but it also returns 0 when there is none, so I check `mask.any()` first. For very long arrays I search in blocks, because the mask is computed for all elements.

## Large arrays, memory maps and testing
Your array has 30 GB and the computer has 16. Or the code works on small data and dies with a `MemoryError` on the real file. This lesson is about memory at a large scale, and about tests that let you change numeric code without fear.

### Count bytes first

```python
import numpy as np


def gigabytes(shape, dtype=np.float64):
    return np.prod(shape, dtype=np.int64) * np.dtype(dtype).itemsize / 1e9


print(gigabytes((50_000, 50_000)), gigabytes((50_000, 50_000), np.float32))
print(gigabytes((100_000, 1000)), "for", (100_000, 1000))
```

Output:
```text
20.0 10.0
0.8 for (100000, 1000)
```

Do this before you write a broadcast over pairs. Also count the middle results: `a * 2 + b * 3` creates two temporary arrays before the final one, so the peak is much higher than the inputs.

### Reduce the peak

- Use a smaller type if the precision is enough.
- Write into existing arrays: `np.multiply(a, 2, out=a)` or `a *= 2`.
- Work in **blocks** along the first axis:

```python
import numpy as np


def nearest(A, B, block=1000):
    result = np.empty(len(A), dtype=np.int64)
    lengths = (B**2).sum(axis=1)
    for start in range(0, len(A), block):
        part = A[start:start + block]
        scores = lengths - 2 * part @ B.T
        result[start:start + block] = scores.argmin(axis=1)
    return result


rng = np.random.default_rng(0)
A, B = rng.random((2500, 8)), rng.random((400, 8))
plain = ((A[:, None] - B) ** 2).sum(axis=2).argmin(axis=1)
print((nearest(A, B) == plain).all())
```

Output:
```text
True
```

The loop has three steps here, and each works on a thousand rows in compiled code. So the loop costs nothing, and memory stays small. The squared length of the row of A is left out, because it is the same for all candidates and does not change which one is the smallest.

### Memory maps

A **memory map** makes a file on disk look like an array. The operating system loads only the parts that you touch.

```python
import tempfile
from pathlib import Path

import numpy as np

path = Path(tempfile.mkdtemp()) / "big.npy"
big = np.lib.format.open_memmap(
    path, mode="w+", dtype=np.float32, shape=(10_000, 100)
)
for start in range(0, 10_000, 2500):
    big[start:start + 2500] = start
big.flush()
del big

view = np.load(path, mmap_mode="r")
print(type(view).__name__, view.shape, view[5000, :3])
print("mean of one part:", view[2500:5000].mean())
```

Output:
```text
memmap (10000, 100) [5000. 5000. 5000.]
mean of one part: 2500.0
```

`mode="w+"` creates the file, `mmap_mode="r"` opens it for reading only. Read in the order in which the data lies on disk. Random single rows from a slow disk are slow. For data in many parts, with compression, or in the cloud, there are formats such as Zarr and HDF5, and Dask gives you a NumPy-like interface that works in blocks.

### Several cores

Matrix products and `np.linalg` already use several threads through their library. Simple operations such as `a + b` run on one core. NumPy releases Python's global lock during most compiled loops, so threads that work on different blocks can help. If you start several processes and each one uses all cores for its products, they slow each other down. Limit the threads with an environment variable such as `OMP_NUM_THREADS=1` **before** NumPy is imported.

### Test numeric code

```python
import numpy as np


def normalize(X):
    spread = X.std(axis=0)
    return (X - X.mean(axis=0)) / np.where(spread == 0, 1, spread)


def test_normalize():
    rng = np.random.default_rng(0)
    X = rng.normal(5, 3, size=(200, 3))
    before = X.copy()
    Z = normalize(X)
    np.testing.assert_allclose(Z.mean(axis=0), 0, atol=1e-12)
    np.testing.assert_allclose(Z.std(axis=0), 1)
    np.testing.assert_array_equal(X, before)
    flat = normalize(np.ones((4, 2)))
    assert np.isfinite(flat).all()


test_normalize()
print("ok")
```

Output:
```text
ok
```

Such a test checks **properties** and not single numbers: the mean is 0, the spread is 1, the input did not change, and a constant column does not give `nan`. When you compare with zero, give `atol`, because a relative tolerance of zero is zero. Also test an empty array, one row and the wrong shape.

### Exercise

You need the correlation of 40,000 features with a label over 5000 rows, in `float32`. How large is the table? Can you do it at once on a computer with 8 GB? Describe the calculation without a loop over features.

### Solution

```python
import numpy as np

print(5000 * 40_000 * 4 / 1e9, "GB")

rng = np.random.default_rng(1)
X, y = rng.normal(size=(500, 6)), rng.normal(size=500)
centered, target = X - X.mean(axis=0), y - y.mean()
r = target @ centered / np.sqrt((centered**2).sum(axis=0) * (target @ target))
print(np.allclose(r[0], np.corrcoef(X[:, 0], y)[0, 1]))
```

Output:
```text
0.8 GB
True
```

0.8 GB fits. Centering makes a second table, and the squares a third, so the peak is about 2.4 GB. That is still fine. If not, handle the features in blocks of 5000 columns. The matrix product computes all correlations at once.

### Key points

- Multiply the shape by the bytes per value before you create an array.
- Temporary arrays raise the peak. Use `out`, in-place operations and blocks.
- A memory map lets you work on parts of a file that is larger than memory.
- Limit the threads of the math library when you run several processes.
- Test properties with `np.testing`, and give `atol` when the target is zero.

### Questions

Question: Your distance calculation between 50,000 and 50,000 points runs out of memory. What do you do?
Answer: The result alone needs 20 GB in float64. If I need only the nearest neighbor, I process blocks of rows, compute the distances for each block and keep only the position of the minimum. I also use the formula with a matrix product and float32.

Question: What is a memory map?
Answer: A file that appears as an array. The operating system loads pages only when I access them, so I can work on parts of data larger than memory. It is fast for sequential access and slow for random access on slow disks.

Question: How do you test a function that returns floats?
Answer: With `np.testing.assert_allclose` and a tolerance that fits the scale. I test properties such as a mean of zero, compare with a simple slow version on small random inputs, and check edge cases such as constant columns, one row and empty input.

Question: Does NumPy use all cores?
Answer: Linear algebra such as matrix products does, through its math library. Element-wise operations usually run on one core. I can process blocks in threads, since most compiled loops release Python's global lock.
