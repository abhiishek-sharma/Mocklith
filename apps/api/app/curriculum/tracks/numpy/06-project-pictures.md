---
title: Project: edit pictures with arrays
level: advanced
---

## Project: brightness, contrast and cropping
A picture is just an array. In this chapter you write a small library that changes pictures, with nothing but NumPy: brightness, contrast, crop, rotate, blur and edges. On the way you use nearly everything from this course: types, broadcasting, views, windows and tests.

### Plan

```text
pictures/
  tools.py       brighten, stretch, crop, to_gray, rotate
  filters.py     blur, edges
  tests/         tiny pictures with known results
  main.py        reads a file, applies steps, writes a file
```

Two decisions first, because all functions depend on them.

1. **Shape**: gray pictures are `(height, width)`, color pictures `(height, width, 3)`, in the order red, green, blue.
2. **Type**: files hold `uint8` from 0 to 255. Inside, we calculate with `float64` from 0 to 1, and convert only at the borders of the program.

The second decision prevents all the overflow errors that you saw earlier.

### Convert at the borders

```python
import numpy as np


def to_float(picture):
    picture = np.asarray(picture)
    if picture.dtype != np.uint8:
        raise TypeError(f"expected uint8, got {picture.dtype}")
    return picture / 255.0


def to_bytes(picture):
    return np.round(np.clip(picture, 0, 1) * 255).astype(np.uint8)


original = np.array([[0, 128, 255]], dtype=np.uint8)
print(to_float(original).round(3))
print(to_bytes(to_float(original)))
print(to_bytes(np.array([[-0.2, 0.5, 1.7]])))
```

Output:
```text
[[0.    0.502 1.   ]]
[[  0 128 255]]
[[  0 128 255]]
```

Going there and back gives the original values. The last line shows why `clip` belongs into `to_bytes`: whatever a filter does, the file never contains wrapped values. `round` matters too, because `astype` alone would cut off the fraction and make every picture a little darker.

### Brightness and contrast

```python
import numpy as np


def brighten(picture, amount):
    return np.clip(picture + amount, 0, 1)


def stretch(picture, low=2, high=98):
    a, b = np.percentile(picture, [low, high])
    if a == b:
        return picture.copy()
    return np.clip((picture - a) / (b - a), 0, 1)


dull = np.linspace(0.4, 0.6, 5).reshape(1, 5)
print(brighten(dull, 0.45).round(2))
print(stretch(dull, 0, 100).round(2))
print(stretch(np.full((2, 2), 0.5)))
```

Output:
```text
[[0.85 0.9  0.95 1.   1.  ]]
[[0.   0.25 0.5  0.75 1.  ]]
[[0.5 0.5]
 [0.5 0.5]]
```

`stretch` moves the darkest values to 0 and the brightest to 1. It uses percentiles and not the minimum and maximum, because a single white pixel would otherwise prevent any change. The check `a == b` handles a picture with one color, where the formula would divide by zero.

### Colors and gray

```python
import numpy as np


def to_gray(picture):
    return picture @ np.array([0.299, 0.587, 0.114])


def tint(picture, factors):
    return np.clip(picture * np.asarray(factors), 0, 1)


picture = np.array([[[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]],
                    [[0.0, 0.0, 1.0], [1.0, 1.0, 1.0]]])
print(to_gray(picture))
print(tint(picture, [1, 0.5, 0.5])[1, 1])
```

Output:
```text
[[0.299 0.587]
 [0.114 1.   ]]
[1.  0.5 0.5]
```

The eye sees green much brighter than blue, so the three colors get different weights. The matrix product works on the last axis and removes it: `(h, w, 3) @ (3,)` gives `(h, w)`. In `tint`, broadcasting applies one factor to each color of every pixel.

### Geometry is indexing

```python
import numpy as np


def crop(picture, top, left, height, width):
    h, w = picture.shape[:2]
    if top < 0 or left < 0 or top + height > h or left + width > w:
        raise ValueError(f"crop does not fit into {h} x {w}")
    return picture[top:top + height, left:left + width].copy()


def rotate_right(picture):
    return np.swapaxes(picture, 0, 1)[:, ::-1]


small = np.arange(6).reshape(2, 3)
print(small[:, ::-1])
print(rotate_right(small))
print(crop(small, 0, 1, 2, 2))
print(rotate_right(np.zeros((2, 3, 3))).shape, small[::2, ::2])
```

Output:
```text
[[2 1 0]
 [5 4 3]]
[[3 0]
 [4 1]
 [5 2]]
[[1 2]
 [4 5]]
(3, 2, 3) [[0 2]]
```

Mirroring is a slice with a negative step. Turning is a swap of the first two axes followed by a mirror, and it works for gray and color, because the color axis is not touched. `crop` returns a copy, so that a small part does not keep the large picture in memory. It also checks the numbers, since a slice outside of the picture would quietly return a smaller one.

### Exercise

Write `pixelate(picture, size)` for gray pictures whose sides can be divided by `size`: each block of `size` by `size` pixels gets its mean. Use `reshape` and no loop. Test it with a 4 by 4 picture and size 2.

### Solution

```python
import numpy as np


def pixelate(picture, size):
    h, w = picture.shape
    blocks = picture.reshape(h // size, size, w // size, size)
    means = blocks.mean(axis=(1, 3))
    return means.repeat(size, axis=0).repeat(size, axis=1)


print(pixelate(np.arange(16.0).reshape(4, 4), 2))
```

Output:
```text
[[ 2.5  2.5  4.5  4.5]
 [ 2.5  2.5  4.5  4.5]
 [10.5 10.5 12.5 12.5]
 [10.5 10.5 12.5 12.5]]
```

The reshape splits each side into block number and position within the block. The mean runs over the two position axes. Then each mean is repeated in both directions.

### Key points

- Decide shape and type once, and convert only when reading and writing.
- `to_bytes` needs `clip`, then `round`, then `astype`.
- Percentiles make the contrast function safe against single extreme pixels.
- Mirror, turn and crop are pure indexing, without any calculation.
- Handle the flat picture and the crop that does not fit.

### Questions

Question: Why calculate with floats from 0 to 1 and not directly with uint8?
Answer: `uint8` wraps around above 255 and below 0, and every step rounds. With floats, all steps are safe, and I clip and round once at the end. The price is eight times the memory with float64, or four times with float32.

Question: How do you turn a picture by 90 degrees without a loop?
Answer: I swap the first two axes and reverse one of them. Reversing the columns afterwards turns it to the right, reversing the rows turns it to the left. Both are views, and `np.rot90` does the same.

Question: How do you compute block means of a table without a loop?
Answer: I reshape (h, w) into (h // s, s, w // s, s) and take the mean over the axes 1 and 3. This works because the reshape keeps the reading order, so these axes are the positions within a block.

## Project: blur, edges and a tested tool
Blur and edge detection look at a pixel **and its neighbors**. In this lesson you write one general function for that, speed it up, test it and put all steps together.

### A window over the picture

A **filter** is a small table of weights. For each pixel, multiply the neighbors by the weights and add. With all weights equal, you get the mean of the neighborhood: a blur.

At the border, neighbors are missing. We repeat the edge pixels, so the result has the same size as the input.

```python
import numpy as np


def apply_filter(picture, weights):
    weights = np.asarray(weights, dtype=float)
    size = weights.shape[0]
    if weights.shape != (size, size) or size % 2 == 0:
        raise ValueError("weights must be square with an odd side")
    border = np.pad(picture, size // 2, mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(border, (size, size))
    return np.einsum("rcij,ij->rc", windows, weights)


picture = np.zeros((3, 4))
picture[1, 1] = 9.0
print(apply_filter(picture, np.ones((3, 3)) / 9))
print(apply_filter(np.ones((2, 2)), np.ones((3, 3)) / 9).round(2).tolist())
```

Output:
```text
[[1. 1. 1. 0.]
 [1. 1. 1. 0.]
 [1. 1. 1. 0.]]
[[1.0, 1.0], [1.0, 1.0]]
```

Read the pieces one by one:

- `np.pad` adds a frame of one pixel for a 3 by 3 filter.
- `sliding_window_view` gives an array of shape `(rows, columns, 3, 3)`: for each pixel its neighborhood, without copying.
- `einsum` says: for each row and column, multiply the window with the weights and sum over the window.

One bright point becomes a spot, and a flat picture stays flat, because the weights sum to 1. Both are good tests.

### Edges

An edge is a place where the brightness changes quickly. Two filters measure the change from left to right and from top to bottom. The strength of the edge is the length of the vector from both.

```python
import numpy as np


def apply_filter(picture, weights):
    weights = np.asarray(weights, dtype=float)
    size = weights.shape[0]
    border = np.pad(picture, size // 2, mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(border, (size, size))
    return np.einsum("rcij,ij->rc", windows, weights)


ACROSS = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]]) / 4


def edges(picture):
    return np.hypot(apply_filter(picture, ACROSS), apply_filter(picture, ACROSS.T))


square = np.zeros((9, 9))
square[2:7, 2:7] = 1
print(edges(square).round(1))
```

Output:
```text
[[0.  0.  0.  0.  0.  0.  0.  0.  0. ]
 [0.  0.4 0.8 1.  1.  1.  0.8 0.4 0. ]
 [0.  0.8 1.1 1.  1.  1.  1.1 0.8 0. ]
 [0.  1.  1.  0.  0.  0.  1.  1.  0. ]
 [0.  1.  1.  0.  0.  0.  1.  1.  0. ]
 [0.  1.  1.  0.  0.  0.  1.  1.  0. ]
 [0.  0.8 1.1 1.  1.  1.  1.1 0.8 0. ]
 [0.  0.4 0.8 1.  1.  1.  0.8 0.4 0. ]
 [0.  0.  0.  0.  0.  0.  0.  0.  0. ]]
```

In the middle of the square and far outside of it, the result is zero. Along the border it is high. The second filter is simply the transpose of the first.

### Faster: split the filter

A blur with a 15 by 15 window needs 225 multiplications for each pixel. But a mean over a square is a mean over rows followed by a mean over columns. That needs only 30. Such a filter is called **separable**.

```python
import numpy as np


def blur(picture, radius):
    size = 2 * radius + 1
    for axis in (0, 1):
        frame = [(0, 0), (0, 0)]
        frame[axis] = (radius + 1, radius)
        total = np.pad(picture, frame, mode="edge").cumsum(axis=axis)
        a = np.take(total, range(size, total.shape[axis]), axis=axis)
        b = np.take(total, range(total.shape[axis] - size), axis=axis)
        picture = (a - b) / size
    return picture


rng = np.random.default_rng(0)
noise = rng.random((20, 30))
border = np.pad(noise, 2, mode="edge")
windows = np.lib.stride_tricks.sliding_window_view(border, (5, 5))
print(np.allclose(blur(noise, 2), windows.mean(axis=(2, 3))))
print("spread before", noise.std().round(2), "after", blur(noise, 2).std().round(2))
```

Output:
```text
True
spread before 0.29 after 0.06
```

This version uses the trick with running totals: the sum of a window is the difference of two entries. So the time does not depend on the size of the window at all. We do not trust such clever code. We compare it with the simple version on random data, and `allclose` says that they agree. In real projects, `scipy.ndimage` has fast and tested filters. You write your own to understand them, or when you may not add a package.

### Tests

```python
import numpy as np


def blur3(picture):
    border = np.pad(picture, 1, mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(border, (3, 3))
    return windows.mean(axis=(2, 3))


def test_blur():
    flat = np.full((4, 5), 0.3)
    np.testing.assert_allclose(blur3(flat), flat)
    picture = np.random.default_rng(1).random((6, 7))
    before = picture.copy()
    result = blur3(picture)
    assert result.shape == picture.shape
    assert result.min() >= picture.min() and result.max() <= picture.max()
    np.testing.assert_array_equal(picture, before)
    np.testing.assert_allclose(blur3(picture[:, ::-1]), result[:, ::-1])


test_blur()
print("ok")
```

Output:
```text
ok
```

The last test is a nice idea for filters: mirroring before or after must give the same result. If you mixed up the axes or were off by one at the border, it fails.

### Put it together

A picture editor is a list of steps. Each step is a function with one picture in and one out.

```python
import numpy as np


def run(picture, steps):
    for name, step in steps:
        picture = step(picture)
        if not np.isfinite(picture).all():
            raise ValueError(f"step {name!r} produced nan or inf")
        print(f"{name:8} {picture.shape} mean {picture.mean():.2f}")
    return picture


start = np.linspace(0, 1, 24).reshape(4, 6)
result = run(start, [
    ("crop", lambda p: p[1:, 1:]),
    ("bright", lambda p: np.clip(p + 0.2, 0, 1)),
    ("mirror", lambda p: p[:, ::-1]),
])
print(np.round(result[0] * 255).astype(np.uint8))
```

Output:
```text
crop     (3, 5) mean 0.65
bright   (3, 5) mean 0.81
mirror   (3, 5) mean 0.81
[173 162 151 140 129]
```

The check after each step names the step that went wrong. To read and write real files, use a package such as Pillow: `np.asarray(Image.open(path).convert("RGB"))` gives the array, and `Image.fromarray(array).save(path)` writes it.

### Exercise

Write `sharpen(picture, amount)`: the original plus `amount` times the difference between the original and its blurred version, limited to 0 to 1. What must happen to a flat picture? Test this.

### Solution

```python
import numpy as np


def blur3(picture):
    border = np.pad(picture, 1, mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(border, (3, 3))
    return windows.mean(axis=(2, 3))


def sharpen(picture, amount):
    return np.clip(picture + amount * (picture - blur3(picture)), 0, 1)


step = np.array([[0.4, 0.4, 0.6, 0.6]] * 3)
print(sharpen(step, 1.0)[1].round(2))
print(np.allclose(sharpen(np.full((3, 3), 0.5), 2.0), 0.5))
```

Output:
```text
[0.4  0.33 0.67 0.6 ]
True
```

At the border between dark and bright, the dark side gets darker and the bright side brighter. The eye reads this as sharper. A flat picture has no difference to its blur, so it stays as it is.

### Key points

- Pad the border, view all windows, and combine them with the weights.
- Weights that sum to 1 keep the brightness.
- A mean filter can be split into two passes, and running totals make it independent of the window size.
- Compare a fast version with a simple one on random data.
- Test shape, range, unchanged input, flat pictures and mirrored pictures.

### Questions

Question: How do you apply a 3 by 3 filter to a picture without a Python loop?
Answer: I pad the picture, take `sliding_window_view` with the window (3, 3), which gives shape (h, w, 3, 3) without a copy, and sum the product with the weights over the last two axes, for example with einsum.

Question: What is a separable filter, and why does it matter?
Answer: A filter whose table is the outer product of a column and a row. It can be applied as two one-dimensional passes, so the cost per pixel falls from size squared to twice the size. Mean and Gaussian blur are separable.

Question: How do you test an image filter?
Answer: With properties: a flat picture stays flat, the shape is kept, a blur stays within the range of the input, and mirroring before or after gives the same result. I also compare with a slow, simple implementation on random pictures.
