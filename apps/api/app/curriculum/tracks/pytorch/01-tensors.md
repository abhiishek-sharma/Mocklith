---
title: Tensors, the data of deep learning
level: basic
---

## What PyTorch is and your first tensor
A neural network is a long chain of array operations with numbers that must be adjusted. To train one you need three things that plain Python does not give you: fast array math, gradients that tell you how to adjust each number, and a way to run it all on a graphics card. **PyTorch** is a Python library that gives you these three things, plus ready-made building blocks for networks, data loading and training on many machines.

If you know NumPy, half of PyTorch will look familiar. The central object, the **tensor**, is an array with a shape and one number type. Two things are new: a tensor can live on a **GPU**, a processor that does thousands of simple calculations at once, and PyTorch can remember how a tensor was computed, so that it can find gradients.

### Install and check

Create a virtual environment and install the package. The right command depends on your system and on your graphics card, so take the exact line for a GPU from the selector on the project's own site. The simple form is enough for learning.

```bash
python -m venv .venv
source .venv/bin/activate
pip install torch
python -c "import torch; print(torch.__version__, torch.cuda.is_available())"
```

`False` at the end means that PyTorch sees no NVIDIA card. Everything in this course still works, only slower. The common reasons for `False` on a machine that has a card are a CPU-only build of PyTorch and an old graphics driver.

### Create tensors

```python
import torch

a = torch.tensor([[1, 2, 3], [4, 5, 6]])   # from Python data
b = torch.zeros(2, 3)                       # shape as arguments
c = torch.arange(0, 10, 2)                  # 0, 2, 4, 6, 8
d = torch.rand(2, 3)                        # uniform between 0 and 1
e = torch.randn(2, 3)                       # normal, mean 0, spread 1
f = torch.zeros_like(a, dtype=torch.float32)

print(a.shape, a.dtype, a.device)
```

The last line shows `torch.Size([2, 3]) torch.int64 cpu`. These are the three facts to check first whenever something fails: **shape**, **dtype** (number type) and **device**.

`torch.tensor(data)` always copies the data. Use `torch.manual_seed(0)` before random calls when you want the same numbers in every run.

### Number types

| dtype | Used for |
|---|---|
| `torch.float32` | weights and inputs, the default for decimals |
| `torch.float16`, `torch.bfloat16` | faster math and less memory on a GPU |
| `torch.int64` (also `torch.long`) | class labels, token ids, indexes; the default for whole numbers |
| `torch.bool` | masks |
| `torch.float64` | rarely, because it is slow on a GPU |

A layer has `float32` weights and refuses input of another type. NumPy creates `float64` by default, so data that comes from NumPy often needs `.float()`. Python numbers inside `torch.tensor([0.5])` become `float32`, but `torch.from_numpy(array)` keeps the type of the array.

### Devices

```python
import torch

if torch.cuda.is_available():
    device = torch.device("cuda")
elif torch.backends.mps.is_available():
    device = torch.device("mps")            # Apple graphics chips
else:
    device = torch.device("cpu")

batch = torch.rand(32, 4, device=device)    # created there directly
labels = torch.zeros(32, dtype=torch.long).to(device)   # moved there
```

`.to(device)` on a tensor returns a tensor on that device. It does not change the original, so you must keep the result. All tensors in one operation must be on the same device. If not, you see the message "Expected all tensors to be on the same device".

### To and from NumPy

`tensor.numpy()` and `torch.from_numpy(array)` do not copy: both objects share the same memory on the CPU, so a change in one shows in the other. A GPU tensor must first come back with `.cpu()`. A tensor with one value becomes a Python number with `.item()`. On a GPU, both calls make Python wait until the card has finished its work, so do not call them in every step of a loop that should be fast.

### Exercise

You receive a NumPy array `ages` with shape `(100,)` and type `float64`. Write the line that makes a `float32` tensor on `device` with shape `(100, 1)`, which is what a layer with one input feature expects.

### Solution

```python
import numpy as np
import torch

ages = np.linspace(18, 90, 100)
device = "cuda" if torch.cuda.is_available() else "cpu"
x = torch.from_numpy(ages).float().unsqueeze(1).to(device)
```

`.float()` converts the type and makes a copy, so the NumPy array is no longer shared. `unsqueeze(1)` adds an axis of size 1 at position 1. `.reshape(-1, 1)` would do the same.

### Key points

- A tensor is an array with a shape, a dtype and a device, and most beginner errors are a mismatch in one of the three.
- Weights are `float32`, class labels are `int64`.
- `.to(device)` returns a new tensor, so assign the result.
- `from_numpy` and `.numpy()` share memory with the array.
- `.item()` and `.cpu()` make Python wait for the GPU.

### Questions

Question: What does a PyTorch tensor have that a NumPy array does not?
Answer: A tensor can live on a GPU or another accelerator, and PyTorch can record the operations on it to compute gradients automatically. The array interface itself is very similar.

Question: You feed data loaded with NumPy into a model and get an error about float and double. What is wrong?
Answer: NumPy uses 64-bit floats by default, while the weights of the model are 32-bit. Convert the input with `.float()`, or create the array as `float32` in the first place. Turning the model into double would also work but is slow and wastes memory.

Question: Your code runs `x.to("cuda")` and still fails with a message about different devices. Why?
Answer: For a tensor, `.to` returns a new tensor and leaves the old one where it was. The result was not assigned. It must be `x = x.to("cuda")`.

Question: Why can printing the loss in every step slow down training on a GPU?
Answer: The GPU works asynchronously: Python queues operations and goes on. Printing a value needs the real number, so Python must wait until the GPU has finished. Doing that each step removes the overlap, so log every 50 or 100 steps instead.

## Index, reshape and join tensors
Data arrives in one shape and layers want another. A picture may be stored as height, width, color, while a convolution wants color first. A batch of sentences must become one long list of words before a loss can use it. Most of the code between two layers is shape work, so you should be able to do it without guessing.

### Pick values

Indexing follows NumPy: counting from 0, negative indexes from the end, slices, masks and lists of indexes.

```python
import torch

x = torch.arange(12).reshape(3, 4)
x[0]            # first row, shape (4,)
x[:, 1]         # second column, shape (3,)
x[:, 1:2]       # second column as a table, shape (3, 1)
x[x > 5]        # all values above 5, shape (6,)
x[[0, 2]]       # rows 0 and 2, shape (2, 4)
x[..., -1]      # last value along the last axis, shape (3,)
```

A single index removes its axis, a slice keeps it. This one rule explains many surprises with shapes.

`gather` picks one value per row by a table of positions. You need it to read the score of the correct class for each example:

```python
import torch

scores = torch.tensor([[0.1, 0.7, 0.2], [0.5, 0.3, 0.2]])
labels = torch.tensor([1, 0])
picked = scores.gather(1, labels.unsqueeze(1)).squeeze(1)
# picked holds 0.7 and 0.5
```

The index must have the same number of axes as the scores, so `unsqueeze(1)` turns the labels into a column. `squeeze(1)` removes that axis again.

### Change the shape

| Call | Does |
|---|---|
| `x.reshape(6, 2)` | same values in the same order, new shape |
| `x.view(6, 2)` | the same, but never copies and fails if it would have to |
| `x.flatten(1)` | keeps axis 0 and joins the rest |
| `x.unsqueeze(0)`, `x[None]` | adds an axis of size 1 |
| `x.squeeze(1)` | removes axis 1 if its size is 1 |
| `x.permute(0, 3, 1, 2)` | puts the axes in a new order |
| `x.transpose(1, 2)` | swaps two axes |
| `x.expand(5, -1)` | repeats along an axis of size 1 without copying |

One size may be `-1`, and PyTorch works it out. The total number of values must stay the same.

The most expensive mistake in this list is using `reshape` where you need `permute`. Both can give the shape you want, but `reshape` keeps the values in reading order and only cuts them differently, so pixels of different rows and colors get mixed. The network then trains on noise, without any error.

```python
import numpy as np

photo = np.array([[[1, 10], [2, 20]], [[3, 30], [4, 40]]])  # rows, cols, colors
print(photo.shape)
right = photo.transpose(2, 0, 1)
wrong = photo.reshape(2, 2, 2)
print("first color, right:", right[0].tolist())
print("first color, wrong:", wrong[0].tolist())
```

Output:
```text
(2, 2, 2)
first color, right: [[1, 2], [3, 4]]
first color, wrong: [[1, 10], [2, 20]]
```

The example uses NumPy, whose `transpose` with several numbers is `permute` in PyTorch.

### Views and contiguous memory

Slices, `view`, `permute`, `transpose` and `expand` return a **view**: a new tensor object over the same memory. Writing into a view changes the original. A tensor finds its values with **strides**, the number of steps in memory for one step along each axis. `permute` only changes the strides, so afterwards the values are no longer in reading order in memory. Such a tensor is called **not contiguous**, and `view` may refuse it: "view size is not compatible with input tensor's size and stride". Use `reshape`, which copies when needed, or call `.contiguous()` first.

Use `.clone()` when you need your own copy.

### Join and split

`torch.cat` joins along an axis that exists. `torch.stack` puts tensors of equal shape along a new axis. Two tensors of shape `(3, 4)` give `(6, 4)` with `cat` on axis 0 and `(2, 3, 4)` with `stack`. The opposite calls are `split`, `chunk` and `unbind`.

> Be careful with `squeeze()` without an argument. It removes every axis of size 1, so a last batch with one example loses its batch axis and the program fails only then. Always name the axis.

### Exercise

A batch of pictures has shape `(16, 32, 32, 3)`: batch, height, width, color. Write the steps for (a) the layout that a convolution expects, `(16, 3, 32, 32)`, and (b) one row per picture for a plain layer. Give the shape for (b).

### Solution

```python
import torch

pictures = torch.rand(16, 32, 32, 3)
for_conv = pictures.permute(0, 3, 1, 2)
for_linear = for_conv.flatten(1)
```

`for_linear` has shape `(16, 3072)`, because 3 * 32 * 32 is 3072. `for_conv.view(16, -1)` would fail here, because the tensor is not contiguous after `permute`. `flatten` and `reshape` copy when they must.

### Key points

- An index removes its axis, a slice keeps it.
- `reshape` cuts the same reading order into a new shape; `permute` moves axes. Mixing them up destroys data silently.
- `view` never copies and needs contiguous memory; `reshape` copies when it has to.
- `cat` uses an existing axis, `stack` makes a new one.
- Always give `squeeze` an axis.

### Questions

Question: What is the difference between view and reshape?
Answer: Both give the same values in a new shape. `view` guarantees that the result shares memory and raises an error when the memory layout does not allow it. `reshape` returns a view when possible and a copy otherwise.

Question: When do you use permute and not reshape?
Answer: When the axes must change places, for example from height, width, color to color, height, width. `reshape` keeps the reading order of the values, so it would mix values from different axes, even though the resulting shape looks right.

Question: A model works in training and crashes on the last batch of validation with a missing dimension. What do you suspect?
Answer: The last batch probably has one example, and a `squeeze()` without an argument removed the batch axis as well. I would name the axis in `squeeze`, or use indexing, so the batch axis is always kept.

Question: What does torch.stack do that torch.cat does not?
Answer: `stack` creates a new axis and needs tensors of identical shape. `cat` joins along an existing axis and needs equal sizes only on the other axes.

## Tensor math, broadcasting and matrix products
Every layer you will use is built from a few kinds of math: value by value operations, reductions such as a sum, and matrix products. This lesson shows how PyTorch does them and what the shape rules are.

### Value by value and reductions

`+`, `*`, `**`, comparisons and functions such as `torch.exp`, `torch.log` and `torch.clamp` work on each value. A **reduction** makes an axis disappear. You name it with `dim`:

```python
import torch

x = torch.tensor([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]])
x.sum()                      # 21.0
x.mean(dim=0)                # 2.5, 3.5, 4.5: one per column
x.sum(dim=1, keepdim=True)   # shape (2, 1): 6.0 and 15.0
values, places = x.max(dim=1)   # 3.0, 6.0 and their positions 2, 2
x.argmax(dim=1)              # only the positions
```

`max` with a `dim` returns two things, unlike NumPy. `keepdim=True` keeps the axis with size 1, so that the result can be combined with `x` again. `mean` needs decimals: on `int64` it raises an error, so convert first.

### Broadcasting

**Broadcasting** combines tensors of different shapes. Write the shapes one above the other, aligned on the right. Each pair of sizes must be equal, or one of them must be 1 or missing. The size 1 axis acts as if it was repeated.

| Shapes | Result |
|---|---|
| `(32, 10)` and `(10,)` | `(32, 10)`: one value per column |
| `(32, 10)` and `(32, 1)` | `(32, 10)`: one value per row |
| `(32, 10)` and `(32,)` | error |
| `(32, 1)` and `(32,)` | `(32, 32)`: almost always a bug |

The last line is the most famous silent bug in regression. The model returns `(32, 1)`, the labels are `(32,)`, and `pred - y` builds a table of every prediction minus every label. The loss is a number, it even falls a little, and the model learns to predict the mean.

```python
import numpy as np

y = np.array([1.0, 2.0, 3.0])
pred = np.array([[1.0], [2.0], [3.0]])      # perfect predictions
print((pred - y).shape)
print("wrong loss:", round(float(((pred - y) ** 2).mean()), 3))
print("right loss:", float(((pred[:, 0] - y) ** 2).mean()))
```

Output:
```text
(3, 3)
wrong loss: 1.333
right loss: 0.0
```

The predictions are perfect and the loss is still not zero. Protect yourself with one line before the loss: `assert pred.shape == y.shape`.

### Matrix products

`A @ B` is the matrix product. The inner sizes must agree: `(n, k) @ (k, m)` gives `(n, m)`. Each result value is the sum of a row of `A` times a column of `B`. A layer with 4 inputs and 2 outputs is one such product plus a constant: `(32, 4) @ (4, 2)` gives `(32, 2)`.

With more than two axes, `@` treats the last two as matrices and the others as a batch that is broadcast. `(8, 10, 64) @ (8, 64, 10)` gives `(8, 10, 10)`: eight separate products. Attention, which comes later, uses exactly this.

### Say the axes with einsum

`torch.einsum` lets you name each axis with a letter. Letters that are missing on the right are summed.

```python
import torch

q = torch.rand(8, 10, 64)
k = torch.rand(8, 12, 64)
scores = torch.einsum("bqd,bkd->bqk", q, k)     # shape (8, 10, 12)
same = q @ k.transpose(1, 2)
torch.allclose(scores, same, atol=1e-5)         # True
```

It is easier to read when several axes are involved. Compare results with `allclose` and not with `==`, because rounding differs a little between two ways to compute the same thing.

### In-place operations

A name that ends in an underscore changes the tensor itself: `x.add_(1)`, `x.zero_()`, `x.clamp_(0, 1)`. This saves memory. It can also break gradient computation, because PyTorch may need the old values later. Use in-place calls on data and for updating weights, and avoid them inside a model unless you have measured a benefit.

### Exercise

`x` has shape `(100, 5)`: 100 rows with 5 features. Standardize each feature to mean 0 and spread 1. Then make each row of the original `x` sum to 1. Write both lines and say which `dim` you use and why.

### Solution

```python
import torch

x = torch.rand(100, 5)
standard = (x - x.mean(dim=0)) / x.std(dim=0)
shares = x / x.sum(dim=1, keepdim=True)
```

`dim=0` removes the axis of the rows and leaves one number per feature, shape `(5,)`, which broadcasts over the rows. For the second line, `dim=1` gives one number per row. Without `keepdim=True` its shape is `(100,)`, which cannot be combined with `(100, 5)`.

### Key points

- The `dim` you name disappears; `keepdim=True` leaves it with size 1.
- Broadcasting aligns shapes on the right, and sizes must be equal or 1.
- `(n, 1)` minus `(n,)` gives an `(n, n)` table, a classic silent bug in regression.
- `@` works on the last two axes and treats the others as a batch.
- A trailing underscore means that the call changes the tensor in place.

### Questions

Question: Predictions have shape (64, 1) and targets (64,). What happens when you compute the mean squared error by hand?
Answer: Broadcasting turns the difference into a (64, 64) table of all pairs. There is no error, but the loss is wrong and the model tends toward predicting the mean. Bring both to the same shape with `squeeze(1)` or `unsqueeze(1)` and assert that the shapes match.

Question: What is the shape of a (8, 10, 64) tensor multiplied by a (64, 32) matrix with the @ operator?
Answer: (8, 10, 32). The last two axes are treated as matrices, and the matrix without a batch axis is used for all eight.

Question: What does keepdim do, and when do you need it?
Answer: It keeps the reduced axis with size 1. You need it when the result should be combined with the original tensor again, for example to divide each row by its sum.

Question: Why should you avoid in-place operations inside a model?
Answer: The backward pass may need the values that you overwrite. PyTorch usually detects this and raises an error, but the code is harder to reason about, and the memory saved is often small.
