---
title: Everyday tools
level: intermediate
---

## Sort, search and count unique values
"The ten largest values and where they are." "Which values occur, and how often?" "In which range does each number fall?" These tasks appear in every analysis. NumPy has fast functions for them, and the key is to work with **positions**, not only with values.

### sort and argsort

```python
import numpy as np

score = np.array([72, 95, 60, 88])
name = np.array(["ana", "ben", "cyd", "dan"])
print(np.sort(score), np.sort(score)[::-1])
order = np.argsort(score)
print(order, name[order])
print(name[np.argsort(-score)][:2])

table = np.array([[3, 1], [2, 9], [3, 0]])
print(np.sort(table, axis=0))
print(table[np.lexsort((table[:, 1], table[:, 0]))])
```

Output:
```text
[60 72 88 95] [95 88 72 60]
[2 0 3 1] ['cyd' 'ana' 'dan' 'ben']
['ben' 'dan']
[[2 0]
 [3 1]
 [3 9]]
[[2 9]
 [3 0]
 [3 1]]
```

- `np.sort(a)` returns a sorted copy, and `a.sort()` sorts in place and returns `None`.
- `argsort` gives the positions that would sort the array. With them you sort **another** array in the same order. This is the tool for two arrays that belong together.
- For falling order, negate the numbers or reverse the result. Do not negate unsigned types, since `-1` does not exist there.
- `np.sort(table, axis=0)` sorts each column **on its own**, so the rows fall apart. To sort whole rows by a column, use `argsort` on that column. `lexsort` sorts by several keys, and the **last** key given is the most important one.

If equal values must keep their order, pass `kind="stable"`.

### Only the largest few

A full sort is not needed for a top ten. `np.partition(a, k)` puts the value that belongs at position `k` there, with the smaller ones before it and the larger ones after it, both unsorted. For a million values this is several times faster than sorting.

```python
import numpy as np

rng = np.random.default_rng(0)
values = rng.permutation(1_000_000)
top = np.argpartition(values, -3)[-3:]
top = top[np.argsort(-values[top])]
print(values[top])
```

Output:
```text
[999999 999998 999997]
```

`argpartition` finds the three largest in any order, and then we sort just these three.

### Search in sorted data

`np.searchsorted(edges, x)` says where `x` would have to be inserted so that the order stays. It halves the range at each step, so it needs about 20 steps for a million values.

```python
import numpy as np

edges = np.array([10, 20, 50])
amount = np.array([5, 10, 35, 99])
print(np.searchsorted(edges, amount))
print(np.searchsorted(edges, amount, side="right"))
shipping = np.array([9, 6, 3, 0])
print(shipping[np.searchsorted(edges, amount, side="right")])
```

Output:
```text
[0 0 2 3]
[0 1 2 3]
[9 6 3 0]
```

This is the vectorized form of a chain of `if amount < 10 ... elif amount < 20`. The option `side` decides where a value equal to an edge goes. `np.digitize` does the same with the arguments in another order.

### Unique values and counts

```python
import numpy as np

shop = np.array(["b", "a", "b", "c", "b"])
values, where, counts = np.unique(shop, return_inverse=True, return_counts=True)
print(values, counts)
print(where, values[where])
amount = np.array([5, 1, 7, 2, 3])
print(dict(zip(values.tolist(), np.bincount(where, weights=amount).tolist())))
print(np.isin(shop, ["a", "c"]), np.setdiff1d(["a", "z"], shop))
```

Output:
```text
['a' 'b' 'c'] [1 3 1]
[1 0 1 2 1] ['b' 'a' 'b' 'c' 'b']
{'a': 1.0, 'b': 15.0, 'c': 2.0}
[False  True False  True False] ['z']
```

`unique` returns the values in sorted order. `return_inverse` gives for each element the position of its value, so names become numbers from 0. With these numbers, `bincount` adds up amounts for each group. For more than that, pandas is more comfortable.

`isin`, `intersect1d`, `union1d` and `setdiff1d` are the set operations.

### Histograms

`np.histogram(a, bins=10, range=(0, 100))` returns the counts and the edges of the bins. There is one more edge than there are bins. All bins exclude their right edge, except the last one, which includes it.

### Exercise

Three students have the points `[80, 95, 80]` and the ages `[20, 22, 19]`. Order them by points from high to low, and for equal points by age from young to old. Print the positions.

### Solution

```python
import numpy as np

points = np.array([80, 95, 80])
age = np.array([20, 22, 19])
print(np.lexsort((age, -points)))
```

Output:
```text
[1 2 0]
```

The last key, `-points`, is the main one. Student 1 has the most points, and then the younger of the two others follows.

### Key points

- `argsort` gives positions, so you can order other arrays in the same way.
- Sorting a table with `axis` breaks its rows. Sort rows with `argsort` on one column or with `lexsort`.
- Use `argpartition` for the top few of many values.
- `searchsorted` finds ranges in sorted data quickly.
- `unique` with `return_inverse` and `bincount` is a small groupby.

### Questions

Question: How do you sort the rows of a table by its second column?
Answer: `table[np.argsort(table[:, 1])]`. `np.sort(table, axis=0)` would sort every column separately and mix the rows.

Question: How do you find the 10 largest of ten million values efficiently?
Answer: With `np.argpartition(a, -10)[-10:]`, which takes time proportional to the length, and then I sort only these ten. A full sort does much more work.

Question: What does np.searchsorted return?
Answer: The positions at which the values would be inserted into a sorted array to keep it sorted. It uses binary search. I use it to put numbers into ranges or to look up values in a sorted table.

Question: How do you compute group sums without pandas?
Answer: I turn the group names into numbers with `np.unique(keys, return_inverse=True)` and call `np.bincount(codes, weights=values)`. Both run in compiled code.

## Random numbers you can repeat
Simulations, tests and the split of data all need random numbers. But they must be repeatable, or you can never find an error again. NumPy has a modern way for this, the **generator**, and much old code uses another one.

### The generator

```python
import numpy as np

rng = np.random.default_rng(42)
print(rng.random(3).round(2))
print(rng.integers(1, 7, size=5))
print(rng.normal(loc=100, scale=15, size=2).round(1))

again = np.random.default_rng(42)
print(again.random(3).round(2))
```

Output:
```text
[0.77 0.44 0.86]
[1 5 2 1 4]
[101.9  95.3]
[0.77 0.44 0.86]
```

`default_rng(42)` creates a generator with the **seed** 42. The same seed gives the same numbers in the same order. Without a seed, each run differs. `integers(1, 7)` excludes the 7, like `range`, so it throws a die.

| Method | Gives |
|---|---|
| `random(size)` | from 0 to below 1 |
| `integers(low, high, size)` | whole numbers, high excluded |
| `normal(loc, scale, size)` | bell curve |
| `uniform(low, high, size)` | evenly between two values |
| `poisson(lam, size)` | counts of events |
| `binomial(n, p, size)` | successes in n tries |
| `choice(a, size, replace, p)` | picks from values |
| `shuffle(a)`, `permutation(a)` | in place, new array |

### Pick and shuffle

```python
import numpy as np

rng = np.random.default_rng(1)
colors = np.array(["red", "blue", "green"])
print(rng.choice(colors, size=6, p=[0.7, 0.2, 0.1]))
print(rng.choice(10, size=4, replace=False))

X, y = np.arange(10).reshape(5, 2), np.arange(5)
order = rng.permutation(len(y))
print(order)
print((X[order][:, 0] == 2 * y[order]).all())
```

Output:
```text
['red' 'green' 'red' 'green' 'red' 'red']
[4 1 6 2]
[3 0 4 1 2]
True
```

- `replace=False` never picks the same element twice.
- To shuffle two arrays **together**, make one order and use it for both. If you shuffle each by itself, features and labels no longer belong together. No error tells you, the model just learns nothing.

### Simulate

Simulation answers questions that are hard to calculate. Draw many cases at once, as a table with one row for each case.

```python
import numpy as np

rng = np.random.default_rng(0)
dice = rng.integers(1, 7, size=(200_000, 4))
print("a six in 4 throws:", (dice == 6).any(axis=1).mean().round(2))
print("theory:", round(1 - (5 / 6) ** 4, 2))

steps = rng.choice([-1, 1], size=(20_000, 100))
paths = steps.cumsum(axis=1)
print("ever reached +10:", (paths >= 10).any(axis=1).mean().round(2))
print("spread at the end:", paths[:, -1].std().round(0))
```

Output:
```text
a six in 4 throws: 0.52
theory: 0.52
ever reached +10: 0.33
spread at the end: 10.0
```

There is no loop. The axis of the cases stays, and the axis of the steps is reduced. The error of such an estimate falls with the root of the number of cases: for one more correct digit you need a hundred times as many.

### Old code: np.random.seed

You will see `np.random.seed(0)` and `np.random.rand(3)`. They use one **global** state that all parts of a program share. If a library draws one number more, all your later numbers change. A generator is an object that you own, and you pass it to the functions that need it:

```python
import numpy as np


def noisy(values, rng):
    return values + rng.normal(0, 0.1, size=len(values))


rng = np.random.default_rng(7)
first = noisy(np.zeros(2), rng)
second = noisy(np.zeros(2), rng)
print("different:", bool((first != second).all()))
children = np.random.SeedSequence(7).spawn(3)
workers = [np.random.default_rng(child) for child in children]
print("independent streams:", len({w.integers(10**9) for w in workers}))
```

Output:
```text
different: True
independent streams: 3
```

Create the generator **once** and pass it on. If a function creates `default_rng(7)` inside, it returns the same "random" numbers at every call. For parallel workers, `SeedSequence.spawn` gives each its own independent stream. Do not use seeds such as `seed + i` with old generators, and never give all workers the same seed.

> These numbers are not secret. For passwords and tokens use Python's `secrets` module.

### Exercise

Estimate the probability that in a group of 23 people at least two share a birthday. Use 20,000 groups. Hint: sort each row and look at the differences.

### Solution

```python
import numpy as np

rng = np.random.default_rng(3)
days = np.sort(rng.integers(0, 365, size=(20_000, 23)), axis=1)
shared = (np.diff(days, axis=1) == 0).any(axis=1)
print(shared.mean().round(2))
```

Output:
```text
0.51
```

After sorting, equal days are neighbors, so their difference is 0. The exact value is about 0.507.

### Key points

- Use `rng = np.random.default_rng(seed)`, and pass `rng` to your functions.
- The same seed gives the same numbers. Create the generator once.
- Shuffle two arrays with one common order.
- Simulate many cases as a table, and reduce the axis of the steps.
- Use `secrets`, not NumPy, for anything that must be secret.

### Questions

Question: Why is default_rng better than np.random.seed?
Answer: `np.random.seed` sets one global state that every library can change, so results depend on hidden order. A generator is an object that I own and pass around. It is also faster, has better algorithms and supports independent streams.

Question: How do you shuffle features and labels together?
Answer: I create one permutation of the row numbers and index both arrays with it. Shuffling each array separately would destroy the link between them.

Question: Your parallel simulation gives the same result in every worker. Why?
Answer: All workers start with the same seed or a copy of the same state. I create a `SeedSequence`, spawn one child for each worker and build a generator from each child.

Question: How exact is a simulation with 10,000 cases?
Answer: For a probability near one half, the standard error is about 0.5 divided by the root of 10,000, so 0.005. The error falls with the root of the number of cases, so ten times more precision needs a hundred times more cases.

## Matrix products and solving equations
Prices times quantities for many customers, the prediction of a model, the rotation of a picture: all are matrix products. This lesson covers the products, solving systems of equations, and the functions of `np.linalg` that you will use most.

### Three products

```python
import numpy as np

A = np.array([[1, 2], [3, 4]])
B = np.array([[10, 0], [0, 10]])
v = np.array([1, 1])
print(A * B)
print(A @ B)
print(A @ v, v @ A, v @ v)
print(np.outer(v, [1, 2, 3]))
```

Output:
```text
[[10  0]
 [ 0 40]]
[[10 20]
 [30 40]]
[3 7] [4 6] 2
[[1 2 3]
 [1 2 3]]
```

- `*` multiplies value by value.
- `@` is the matrix product: each row of the left side with each column of the right side. The inner sizes must be equal: `(n, k) @ (k, m)` gives `(n, m)`.
- A one-dimensional array next to `@` acts as a row or a column, whichever fits.
- `v @ v` is the dot product, one number.

For more than two dimensions, `@` treats the last two axes as matrices and broadcasts the rest: `(100, 3, 4) @ (4, 5)` gives `(100, 3, 5)`, one product for each of the 100. `np.dot` behaves differently there, so prefer `@`.

### Solve equations

Two teas and one cake cost 13. One tea and three cakes cost 24. What does each cost?

```python
import numpy as np

A = np.array([[2.0, 1.0], [1.0, 3.0]])
b = np.array([13.0, 24.0])
x = np.linalg.solve(A, b)
print(x, np.allclose(A @ x, b))

copies = np.array([[1.0, 2.0], [2.0, 4.0]])
try:
    np.linalg.solve(copies, b)
except np.linalg.LinAlgError as error:
    print(error)
print("rank", np.linalg.matrix_rank(copies))
```

Output:
```text
[3. 7.] True
Singular matrix
rank 1
```

`solve` needs a square matrix whose rows are independent. The second matrix says the same thing twice, so there is no single answer, and it is called **singular**. Do not compute `np.linalg.inv(A) @ b`. It does more work and loses more digits.

Close to singular is dangerous too, and there is no error. `np.linalg.cond(A)` measures it. If it is around `10**k`, you lose about `k` of your 16 digits.

### More equations than unknowns

Real measurements never fit exactly. `lstsq` finds the solution with the smallest squared error.

```python
import numpy as np

hours = np.array([1.0, 2.0, 3.0, 4.0])
points = np.array([52.0, 61.0, 69.0, 82.0])
A = np.column_stack([hours, np.ones(4)])
solution, _, rank, _ = np.linalg.lstsq(A, points)
print("slope and start:", solution.round(1), "rank", rank)
print("errors:", (points - A @ solution).round(1))
```

Output:
```text
slope and start: [ 9.8 41.5] rank 2
errors: [ 0.7 -0.1 -1.9  1.3]
```

The column of ones gives the line its constant. This is linear regression.

### Useful functions

| Function | Gives |
|---|---|
| `np.linalg.norm(x)` | length, with `axis=1` for each row |
| `np.linalg.det(A)` | determinant, 0 for a singular matrix |
| `np.trace(A)`, `np.diag(A)` | sum of the diagonal, the diagonal |
| `np.linalg.eigh(A)` | eigenvalues and vectors of a symmetric matrix |
| `np.linalg.eig(A)` | the same for a general square matrix |
| `np.linalg.svd(A, full_matrices=False)` | singular value decomposition |
| `np.linalg.qr(A)` | orthogonal and triangular factor |
| `np.linalg.pinv(A)` | pseudo-inverse, also for singular matrices |

### Eigenvalues and SVD in practice

An eigenvector is a direction that the matrix only stretches. For symmetric matrices, such as covariances, use `eigh`: it is faster and more exact, and it returns the eigenvalues in rising order. The vectors are the **columns** of the result.

The SVD works for every matrix and sorts directions by importance. If you keep only the first few, you get the best approximation of the table with so few pieces.

```python
import numpy as np

table = np.outer([1, 2, 3], [4, 5, 6]) + 0.01 * np.eye(3)
U, s, Vt = np.linalg.svd(table, full_matrices=False)
print("strengths:", [round(float(value), 2) for value in s])
rough = s[0] * np.outer(U[:, 0], Vt[0])
print("largest error:", np.abs(table - rough).max().round(3))
```

Output:
```text
strengths: [32.84, 0.01, 0.01]
largest error: 0.008
```

The table is nearly one column times one row, so one singular value carries almost everything. This is the base of compression, of principal component analysis and of many recommendation methods.

### Exercise

Quantities of 2 customers for 3 goods: `[[1, 0, 2], [3, 1, 0]]`. Prices in 2 shops: `[[5, 4], [2, 3], [1, 2]]`, one row for each good and one column for each shop. What would each customer pay in each shop, and where is it cheaper?

### Solution

```python
import numpy as np

quantity = np.array([[1, 0, 2], [3, 1, 0]])
price = np.array([[5, 4], [2, 3], [1, 2]])
cost = quantity @ price
print(cost)
print("cheapest shop:", cost.argmin(axis=1))
```

Output:
```text
[[ 7  8]
 [17 15]]
cheapest shop: [0 1]
```

`(2, 3) @ (3, 2)` gives `(2, 2)`: customers by shops. The goods are the inner axis and disappear.

### Key points

- `*` works value by value, `@` is the matrix product.
- Shapes: `(n, k) @ (k, m)` gives `(n, m)`.
- Use `solve`, not `inv`. Use `lstsq` when there are more equations than unknowns.
- A large condition number means that results are not trustworthy, even without an error.
- Use `eigh` for symmetric matrices, and the SVD for everything else.

### Questions

Question: What is the difference between `*` and `@` in NumPy?
Answer: `*` multiplies element by element with broadcasting. `@` is the matrix product, which combines rows of the left with columns of the right and needs equal inner sizes.

Question: Why not compute inv(A) @ b to solve a system?
Answer: `solve` factorizes the matrix and solves directly, which is faster and more exact. The inverse needs more operations and increases rounding errors, especially for badly conditioned matrices.

Question: solve raises "Singular matrix". What does it mean, and what do you do?
Answer: The rows or columns depend on each other, so there is no unique solution. I look for repeated or combined equations, remove them, or use `lstsq`, which returns the solution of smallest length among the best ones.

Question: What shape is (10, 3, 4) @ (4, 2)?
Answer: (10, 3, 2). The last two axes are treated as matrices, and the axis with 10 is a batch over which the product is repeated.

## Say it with einsum
Some calculations need a transpose, a sum and a product in the right order, and after three lines nobody can read it. `np.einsum` lets you write **which axes meet and which stay**. It looks strange for five minutes and is then the clearest notation you have.

### How to read it

```python
import numpy as np

A = np.arange(6).reshape(2, 3)
B = np.arange(12).reshape(3, 4)
v = np.array([1, 2, 3])
C = np.einsum("ij,jk->ik", A, B)
print(C.shape, (C == A @ B).all())
print(np.einsum("ij->j", A), A.sum(axis=0))
print(np.einsum("ij,j->i", A, v), A @ v)
print(np.einsum("i,i->", v, v), np.einsum("i,j->ij", v, v).shape)
```

Output:
```text
(2, 4) True
[3 5 7] [3 5 7]
[ 8 26] [ 8 26]
14 (3, 3)
```

Each letter names an axis. Before the arrow stand the axes of the inputs, one group for each array. After the arrow stand the axes of the result. The rules:

1. The same letter in two inputs means: walk along these axes together and multiply.
2. A letter that is **missing** after the arrow is summed.
3. The order of the letters after the arrow is the order of the axes in the result.

So `ij,jk->ik` says: for each i and k, sum over j the product of `A[i, j]` and `B[j, k]`. That is the matrix product.

### A small dictionary

| Task | einsum | Usual form |
|---|---|---|
| Transpose | `ij->ji` | `A.T` |
| Sum of all | `ij->` | `A.sum()` |
| Diagonal | `ii->i` | `np.diag(A)` |
| Row by row dot product | `ij,ij->i` | `(A * B).sum(axis=1)` |
| Matrix product | `ij,jk->ik` | `A @ B` |
| Outer product | `i,j->ij` | `np.outer(a, b)` |
| Batch of products | `bij,bjk->bik` | `A @ B` |
| Bilinear form per row | `ni,ij,nj->n` | `((X @ A) * X).sum(axis=1)` |

For the simple ones, the usual form is easier to read. einsum shines in the lower rows.

### A real example

You have the ratings of 2 judges for 3 dancers in 4 disciplines, a weight for each judge and a weight for each discipline. You want one number for each dancer.

```python
import numpy as np

rng = np.random.default_rng(0)
ratings = rng.integers(1, 11, size=(2, 3, 4))
judge = np.array([0.6, 0.4])
discipline = np.array([0.4, 0.3, 0.2, 0.1])

short = np.einsum("jdk,j,k->d", ratings, judge, discipline)
long = ((ratings * judge[:, None, None]).sum(axis=0) * discipline).sum(axis=1)
print(short.round(2), np.allclose(short, long))
```

Output:
```text
[7.24 4.04 5.7 ] True
```

`jdk,j,k->d` can be read aloud: judges, dancers, disciplines; weight by judge; weight by discipline; keep the dancers. The other version is correct as well, but you need to check two broadcasts and two axes.

### Distances without a large array

For squared distances between all rows of two tables, you need the squared lengths and all dot products:

```python
import numpy as np

rng = np.random.default_rng(1)
A, B = rng.random((4, 3)), rng.random((5, 3))
squared = (
    np.einsum("ij,ij->i", A, A)[:, None]
    + np.einsum("ij,ij->i", B, B)
    - 2 * A @ B.T
)
plain = ((A[:, None] - B[None]) ** 2).sum(axis=2)
print(squared.shape, np.allclose(squared, plain))
```

Output:
```text
(4, 5) True
```

`ij,ij->i` sums the squares of each row without building the squared table first.

### Speed

einsum avoids large middle results in many cases. With three or more arrays, the order of the steps matters a lot. `np.einsum(..., optimize=True)` looks for a good order. For a plain matrix product, `@` is usually faster, since it goes directly to a highly tuned library. So use `@` where it fits, and einsum where it makes the meaning clear. Measure if the line is hot.

### Typical errors

- "operand has more dimensions than subscripts": you forgot a letter. Each input needs one letter for each of its axes, or `...` for the rest.
- Sizes for the same letter differ: the shapes do not match the way you think. Print them.
- A letter left out by mistake is summed, and the result is a number that is too large. Check the shape of the result.

### Exercise

`photos` has the shape `(n, h, w, c)`, and `gray = [0.3, 0.6, 0.1]` are weights for the colors. Write an einsum that gives gray pictures `(n, h, w)`. Test it with ones.

### Solution

```python
import numpy as np

photos = np.ones((5, 4, 6, 3))
gray = np.array([0.3, 0.6, 0.1])
result = np.einsum("nhwc,c->nhw", photos, gray)
print(result.shape, result[0, 0, 0].round(2), np.allclose(result, photos @ gray))
```

Output:
```text
(5, 4, 6) 1.0 True
```

The colors are the only axis that disappears. `photos @ gray` does the same, because `@` with a vector works on the last axis.

### Key points

- Letters name axes. Shared letters are multiplied together, and letters missing after the arrow are summed.
- `ij,jk->ik` is the matrix product, `ij,ij->i` is a dot product for each row.
- einsum is clearest with three or more axes or arrays.
- Use `optimize=True` for several arrays and `@` for plain matrix products.

### Questions

Question: What does np.einsum("ij,ij->i", A, B) compute?
Answer: For each row i, the sum over j of A[i, j] times B[i, j], so the dot product of matching rows. It equals `(A * B).sum(axis=1)` but does not build the product table.

Question: How do you write a batch matrix product with einsum?
Answer: `np.einsum("bij,bjk->bik", A, B)`. The letter b stands in both inputs and in the output, so each batch element is handled separately, and j is summed.

Question: When is einsum a bad choice?
Answer: For simple operations that have a clear name, such as a sum or a plain matrix product. `A @ B` is easier to read and usually faster. With several arrays and no `optimize`, einsum can also be slow.

## Save, load, dates and records
An analysis ends with files. NumPy has its own simple format for arrays, reads plain number tables, and knows dates and rows with several fields. This lesson shows what to use when, and where pandas is the better choice.

### Save arrays

```python
import tempfile
from pathlib import Path

import numpy as np

folder = Path(tempfile.mkdtemp())
weights, bias = np.arange(6.0).reshape(2, 3), np.array([0.5, 1.5])

np.save(folder / "weights.npy", weights)
print(np.array_equal(np.load(folder / "weights.npy"), weights))

np.savez_compressed(folder / "model.npz", weights=weights, bias=bias)
with np.load(folder / "model.npz") as model:
    print(sorted(model.files), model["bias"], model["weights"].dtype)
```

Output:
```text
True
['bias', 'weights'] [0.5 1.5] float64
```

- `.npy` holds one array with its type and shape. Loading is very fast and exact.
- `.npz` is an archive of several arrays with names. `savez` does not compress, and `savez_compressed` does.
- Only Python programs read these formats easily. For exchange, use CSV or Parquet.

> Never set `allow_pickle=True` for a file from somebody you do not trust. Arrays of Python objects are stored as pickle, and loading a pickle can run any code.

### Text files

```python
from io import StringIO

import numpy as np

text = """# sensor log
time,temp,hum
0,20.5,40
1,,41
2,21.0,39
"""
data = np.genfromtxt(StringIO(text), delimiter=",", skip_header=2)
print(data)
clean = data[~np.isnan(data).any(axis=1)]
out = StringIO()
np.savetxt(
    out, clean, fmt="%.1f", delimiter=",", header="time,temp,hum", comments=""
)
print(out.getvalue())
```

Output:
```text
[[ 0.  20.5 40. ]
 [ 1.   nan 41. ]
 [ 2.  21.  39. ]]
time,temp,hum
0.0,20.5,40.0
2.0,21.0,39.0
```

`loadtxt` is fast and strict, and it fails on empty fields. `genfromtxt` turns them into `nan`. Both are for pure number tables. As soon as there are names, dates or mixed types, read the file with `pd.read_csv` and take the array with `to_numpy()`.

### Dates

```python
import numpy as np

day = np.datetime64("2026-01-30")
print(day + np.timedelta64(3, "D"), day.astype("datetime64[M]"))
month = np.arange("2026-02-01", "2026-02-05", dtype="datetime64[D]")
print(month)
print((np.datetime64("2026-03-01") - day).astype(int))
print(np.is_busday(month), np.busday_count("2026-02-01", "2026-03-01"))
```

Output:
```text
2026-02-02 2026-01
['2026-02-01' '2026-02-02' '2026-02-03' '2026-02-04']
30
[False  True  True  True] 20
```

`datetime64` stores a date as a whole number of units since 1970. The unit is part of the type: `D` for days, `s` for seconds, `ns` for nanoseconds. A duration is a `timedelta64` with a unit of its own. Older code adds a bare number, as in `day + 3`, which newer versions no longer want. `is_busday` is True from Monday to Friday, and you can pass a list of holidays. There are no time zones. For more, use pandas, whose date columns are built on this type.

### Records: rows with fields

```python
import numpy as np

kind = np.dtype([("name", "U5"), ("age", "i4"), ("size", "f8")])
people = np.array([("ana", 31, 1.7), ("ben", 25, 1.82)], dtype=kind)
print(people["age"].mean(), people[people["age"] < 30]["name"])
print(np.sort(people, order="age")["name"], people.dtype.itemsize, "bytes per row")
```

Output:
```text
28.0 ['ben']
['ben' 'ana'] 32 bytes per row
```

This is a **structured array**. Each element is a record with fixed fields, laid out in memory like a struct in C. That is useful for reading binary files whose layout you know: `np.fromfile(path, dtype=kind)`. For normal tables, pandas is far more convenient.

Text in arrays has a fixed length. `"U5"` holds at most five characters, and a longer name is cut without a warning:

```python
import numpy as np

names = np.array(["ana", "ben"])
names[0] = "alexandra"
print(names, names.dtype)
free = np.array(["ana", "ben"], dtype=np.dtypes.StringDType())
free[0] = "alexandra"
print(free)
```

Output:
```text
['ale' 'ben'] <U3
['alexandra' 'ben']
```

Since NumPy 2, `StringDType` holds texts of any length. The functions in `np.strings` work on whole arrays of text.

### Exercise

Save two arrays `x` and `y` in one file, load them, and check that both are equal to the originals. Use a temporary folder.

### Solution

```python
import tempfile
from pathlib import Path

import numpy as np

x, y = np.linspace(0, 1, 5), np.arange(5)
path = Path(tempfile.mkdtemp()) / "data.npz"
np.savez(path, x=x, y=y)
with np.load(path) as data:
    print(np.array_equal(data["x"], x) and np.array_equal(data["y"], y))
```

Output:
```text
True
```

The binary format keeps every bit, so an exact comparison is allowed here. After a trip through CSV with few digits you would need `allclose`.

### Key points

- Use `.npy` for one array and `.npz` for several. They keep type and shape exactly.
- Do not load pickled arrays from strangers.
- `genfromtxt` handles gaps in number tables, and pandas handles everything else.
- `datetime64` has a unit and no time zone.
- Fixed-length text cuts long values silently. `StringDType` does not.

### Questions

Question: How do you store the arrays of a model on disk?
Answer: With `np.savez` or `savez_compressed` and one name per array. The file keeps types and shapes, loads quickly and needs no pickle. For exchange with other tools I would choose another format.

Question: Why is allow_pickle dangerous?
Answer: Object arrays are stored with pickle, and loading a pickle can execute code that the author of the file chose. The option is off by default, and I turn it on only for files that I created myself.

Question: You store longer names in a text array and they are cut. Why?
Answer: The array was created with a fixed length, the longest text at that time, for example `<U3`. Longer values are truncated without a warning. I create the array with a longer type or use `StringDType`.

Question: When do you use NumPy to read a file, and when pandas?
Answer: NumPy for binary arrays and for clean tables of numbers. pandas for files with headers, mixed types, dates or gaps, since it has a type for each column and many options. I can take the array out afterwards.
