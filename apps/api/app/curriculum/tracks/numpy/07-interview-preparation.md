---
title: Interview preparation
level: advanced
---

## How NumPy is asked in interviews
NumPy questions test whether you think in arrays. There are three kinds: "what does this print", "write this without a loop", and "why is this slow or wrong". This lesson gives you the ideas behind them in a form that you can say aloud.

### The core in ten sentences

1. An array is one block of memory with a type, a shape and strides.
2. Arithmetic runs in compiled loops over values of one type, which is why it is fast.
3. The axis you name in a reduction disappears.
4. Broadcasting aligns shapes on the right. Sizes fit if they are equal or 1.
5. Slices are views. Masks and index arrays give copies.
6. `a += b` changes the array, `a = a + b` makes a new one.
7. Small integer types wrap around without an error.
8. Floats are compared with a tolerance.
9. `*` is value by value, `@` is the matrix product.
10. A generator from `default_rng(seed)` gives repeatable random numbers.

If you can explain each with a small example, you are ready for most conversations.

### What does it print?

```python
import numpy as np

a = np.arange(6).reshape(2, 3)
b = a[0]
b += 10
print(a.tolist())

c = a[[0]]
c[0, 0] = -1
print(a[0, 0], c.shape)

x = np.array([1, 2, 3])
print((x[:, None] + x).shape, (x.reshape(1, 3) @ x).shape)
print(np.array([200], dtype=np.uint8) + np.array([100], dtype=np.uint8))
print(x.T.shape, np.array([[1, 2, 3]]).T.shape)
print(np.array([1, 2, 3])[np.array([True, False, True])])
print(np.nan == np.nan, np.array([np.nan, 1]).max())
```

Output:
```text
[[10, 11, 12], [3, 4, 5]]
10 (1, 3)
(3, 3) (1,)
[44]
(3,) (3, 1)
[1 3]
False nan
```

The reasons, line by line: `b` is a view, so the first row changed. `a[[0]]` uses an index list, so it is a copy and keeps the axis. A column plus a line gives all pairs. A `(1, 3)` table times a vector gives one value in an array. `uint8` wraps around. `.T` does nothing for one dimension. A mask picks the True places. And `nan` is equal to nothing and spreads through `max`.

### Shape drills

Interviewers like quick shape questions. Say the rule, then the answer.

| Expression | Shape |
|---|---|
| `(5, 3) + (3,)` | `(5, 3)` |
| `(5, 3) + (5,)` | error |
| `(5, 3) + (5, 1)` | `(5, 3)` |
| `(4, 1, 3) * (2, 3)` | `(4, 2, 3)` |
| `(5, 3) @ (3,)` | `(5,)` |
| `(5, 3) @ (3, 2)` | `(5, 2)` |
| `(7, 5, 3).sum(axis=1)` | `(7, 3)` |
| `(7, 5, 3).mean(axis=(0, 2))` | `(5,)` |
| `(7, 5, 3)[:, 0]` | `(7, 3)` |
| `(7, 5, 3)[..., None]` | `(7, 5, 3, 1)` |

### List, array or DataFrame?

"When would you use which?" A list for mixed or growing data. An array for numbers of one type with one or more dimensions and heavy calculation. A DataFrame for tables with named columns of different types, gaps, dates and joins. A tensor from a deep learning library when you need graphics processors or automatic gradients.

### Performance questions

Say the three costs: work in Python, memory traffic, and temporary arrays. Typical remarks that show experience:

- "This `append` in a loop copies everything each time. I collect in a list and convert once."
- "Each step makes a temporary array. For large data I would use `out` or blocks."
- "I would first check whether `float32` is precise enough."
- "`np.vectorize` is still a Python loop."

### Exercise

Without running it, give the shape of each result, then check: `A = np.ones((4, 3))`, `v = np.ones(4)`. `A.T @ v`, `A * v[:, None]`, `(A[:, None] - A[None]).shape`, `A[A > 0].shape`.

### Solution

```python
import numpy as np

A, v = np.ones((4, 3)), np.ones(4)
print((A.T @ v).shape, (A * v[:, None]).shape)
print((A[:, None] - A[None]).shape, A[A > 0].shape)
```

Output:
```text
(3,) (4, 3)
(4, 4, 3) (12,)
```

`(3, 4) @ (4,)` gives `(3,)`. The third is `(4, 1, 3)` minus `(1, 4, 3)`, all pairs of rows. A mask always gives one dimension, here with all 12 values.

### Key points

- Explain views, broadcasting, axes and types with one small example each.
- For shape questions, say the rule and then the shape.
- Name the costs: Python work, memory traffic, temporary arrays.
- Choose between list, array, DataFrame and tensor by the kind of data.

### Questions

Question: Why does changing b = a[0] change a, but changing c = a[[0]] does not?
Answer: `a[0]` is basic indexing and returns a view on the same memory. `a[[0]]` is indexing with a list, which copies the selected rows. So writing to `c` does not touch `a`.

Question: What is the shape of the product of arrays with the shapes (4, 1, 3) and (2, 3), and why?
Answer: (4, 2, 3). Aligned on the right, 3 meets 3, 1 meets 2 and is stretched, and the 4 meets a missing axis that counts as 1.

Question: What are three common silent errors in NumPy?
Answer: Broadcasting (n,) with (n, 1) to (n, n), overflow in small integer types, and writing into a view that shares memory with data I wanted to keep. Fractions cut off by integer arrays are a fourth. None of them raises an error, so I check shapes and types.

Question: How does NumPy differ from a Python list in memory?
Answer: A list holds references to separate objects, and each number object has its own overhead. An array holds the raw values next to each other, with one description for all. That saves memory and lets the processor read many values at once.

## Array tasks with full solutions
"Write it without a loop" is the most common form of a NumPy task. Try each task before you read on. Say which axis is which, and name the edge cases.

### Task 1: standardize the columns

"Bring each column to mean 0 and standard deviation 1. A constant column becomes 0."

```python
import numpy as np


def standardize(X):
    X = np.asarray(X, dtype=float)
    spread = X.std(axis=0)
    return (X - X.mean(axis=0)) / np.where(spread > 0, spread, 1.0)


print(standardize([[1, 5], [2, 5], [3, 5]]).round(2))
```

Output:
```text
[[-1.22  0.  ]
 [ 0.    0.  ]
 [ 1.22  0.  ]]
```

The interviewer waits for the constant column. Replacing its spread by 1 avoids `nan`. Also say that for a model, mean and spread come from the training rows only.

### Task 2: nearest neighbor

"For each row of A, find the index of the closest row of B."

```python
import numpy as np


def nearest(A, B):
    squared = (A**2).sum(1)[:, None] + (B**2).sum(1) - 2 * A @ B.T
    return squared.argmin(axis=1)


A = np.array([[0.0, 0.0], [5.0, 5.0], [9.0, 1.0]])
B = np.array([[1.0, 0.0], [6.0, 5.0], [9.0, 0.0]])
print(nearest(A, B))
```

Output:
```text
[0 1 2]
```

Two points win here: the root is not needed, since it does not change the order, and the formula avoids an array with three dimensions. For very large A, work in blocks.

### Task 3: the largest sum of a window

"Find the start of the window of length k with the largest sum."

```python
import numpy as np


def best_window(x, k):
    x = np.asarray(x)
    if not 1 <= k <= len(x):
        raise ValueError("k must be between 1 and the length")
    total = np.concatenate([[0], np.cumsum(x)])
    sums = total[k:] - total[:-k]
    start = int(sums.argmax())
    return start, int(sums[start])


print(best_window([1, 9, -4, 7, 3, 3], 3))
print(best_window([4], 1))
```

Output:
```text
(3, 13)
(0, 4)
```

The leading 0 lets the first window follow the same rule as the others. Cost: one pass, whatever `k` is.

### Task 4: one-hot and back

"Turn class numbers into rows of zeros and ones. Then turn a table of scores back into class numbers."

```python
import numpy as np

labels = np.array([2, 0, 1, 2])
one_hot = np.eye(3, dtype=int)[labels]
print(one_hot)
print(one_hot.argmax(axis=1), one_hot.sum(axis=0))
```

Output:
```text
[[0 0 1]
 [1 0 0]
 [0 1 0]
 [0 0 1]]
[2 0 1 2] [1 1 2]
```

Row `i` of the identity matrix is the one-hot row for class `i`, so indexing with the labels gives the whole table. The sum of the columns counts each class.

### Task 5: fill gaps with the last known value

"Replace each `nan` with the value before it."

```python
import numpy as np


def fill_forward(x):
    known = ~np.isnan(x)
    position = np.where(known, np.arange(len(x)), 0)
    return x[np.maximum.accumulate(position)]


nan = np.nan
print(fill_forward(np.array([1.0, nan, nan, 4.0, nan])))
print(fill_forward(np.array([nan, 2.0, nan])))
```

Output:
```text
[1. 1. 1. 4. 4.]
[nan  2.  2.]
```

The idea: carry forward the **position** of the last known value, not the value. A running maximum of positions does that. A gap at the start stays a gap, because there is nothing before it. Say that yourself.

### Task 6: rotate a matrix in place

"Turn a square matrix by 90 degrees to the right without a second matrix."

```python
import numpy as np


def rotate(m):
    n = len(m)
    upper = np.triu_indices(n, k=1)
    m[upper], m.T[upper] = m.T[upper], m[upper]
    m[:] = m[:, ::-1]


m = np.arange(1, 10).reshape(3, 3)
rotate(m)
print(m)
```

Output:
```text
[[7 4 1]
 [8 5 2]
 [9 6 3]]
```

First mirror at the diagonal, then mirror left to right. `m.T` is a view, so writing to it changes `m`. The right side is picked with index arrays, which are copies, so both halves can be swapped safely. In a real program, `np.rot90(m, -1)` returns the turned view.

### Review: what is wrong here?

```python
import numpy as np


def error(model, X, y):
    guesses = np.array([])
    for row in X:
        guesses = np.append(guesses, model.predict(row.reshape(1, -1)))
    return ((guesses.reshape(-1, 1) - y) ** 2).mean()
```

First the bug: `guesses.reshape(-1, 1) - y` with `y` of shape `(n,)` gives an `(n, n)` table, so the error is wrong. Then the speed: the loop calls the model once for each row, and `np.append` copies the array each time. Better: `guesses = model.predict(X).ravel()`, a check that the shapes are equal, and the mean of the squared difference.

### Exercise

"Given a table of scores (students by tests) with `nan` for missing tests, drop the lowest score of each student who has at least two scores, and return the mean of the rest." Use `[[8, 6, nan], [5, nan, nan], [9, 7, 2]]`.

### Solution

```python
import numpy as np

nan = np.nan
scores = np.array([[8, 6, nan], [5, nan, nan], [9, 7, 2]])
count = (~np.isnan(scores)).sum(axis=1)
total = np.nansum(scores, axis=1)
several = count >= 2
total = total - np.where(several, np.nanmin(scores, axis=1), 0)
print(total / (count - several))
```

Output:
```text
[8. 5. 8.]
```

Work with sums and counts and not with a changed table. `several` counts as 1 or 0 in the subtraction. A student without any score would give a division by zero, so ask what should happen then.

### Key points

- Name the axes, the edge cases and the cost for each task.
- Constant columns, empty windows and leading gaps are what interviewers check.
- Useful tricks: cumulative sums for windows, `eye[labels]` for one-hot, running maxima of positions for filling.
- Compare squared distances, and avoid three-dimensional middle results.
- In a review, look for shape bugs first and speed second.

### Questions

Question: How do you create a one-hot table from integer labels?
Answer: `np.eye(k)[labels]`, which picks one row of the identity matrix for each label. For many classes that is large, so I would keep the integer labels or use a sparse format.

Question: How do you forward-fill missing values without a loop?
Answer: I write the position of each known value and 0 elsewhere, take the running maximum of these positions, and index the array with it. Leading gaps stay missing. For real tables, pandas `ffill` does it per group.

Question: How do you find the best window of length k quickly?
Answer: With cumulative sums: the sum of each window is the difference of two totals, so all windows cost one pass. Then `argmax` gives the start. I handle k larger than the array.

Question: A mean squared error is much larger than expected, and there is no error message. What do you suspect?
Answer: A shape mismatch such as (n, 1) against (n,), which broadcasts to (n, n). I print both shapes, flatten the predictions and add an assertion that the shapes are equal.
