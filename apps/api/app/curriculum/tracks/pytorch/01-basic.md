---
title: The basics
level: basic
---

## Tensors, shapes and devices
A tensor is an array of numbers that can live on the CPU or on a GPU. It has a shape, a number type and a device. Most errors for beginners come from these three. Matrix multiplication needs matching inner sizes, a model with `float32` weights rejects `float64` input, and two tensors on different devices cannot be combined. The first dimension is usually the batch, the number of examples processed together. Moving data between the CPU and the GPU takes time, so do not call `.item()` or print values from a GPU tensor in every step.

```python
import torch

device = "cuda" if torch.cuda.is_available() else "cpu"
batch = torch.rand(32, 4, device=device)  # 32 examples, 4 features
weights = torch.rand(4, 2, device=device)

scores = batch @ weights
scores.shape  # torch.Size([32, 2])
scores.dtype  # torch.float32
```

### Key points

- The input batch is probably still on the CPU.

### Questions

Question: Your model is on the GPU and you get an error that says tensors are on different devices. What do you do?
Answer: The input batch is probably still on the CPU. Move the batch, and the labels, to the same device as the model before you use them.

## How autograd finds gradients
Training needs to know how the loss changes when each weight changes. PyTorch works this out for you. When a tensor has `requires_grad=True`, each operation on it is recorded in a graph. Calling `backward()` on the final loss walks that graph in reverse, applies the chain rule and stores the result in `.grad` of each weight. The key trap: gradients are added to what is already in `.grad`. If you do not clear them before the next step, old gradients mix with new ones. The adding is on purpose, because it lets you build a large batch out of several small ones.

```python
import torch

w = torch.tensor(3.0, requires_grad=True)

loss = (w * 2 - 10) ** 2  # (6 - 10) squared is 16
loss.backward()
w.grad  # tensor(-16.)

loss = (w * 2 - 10) ** 2
loss.backward()
w.grad  # tensor(-32.), added to the old value
```

### Key points

- backward adds new gradients to the ones already stored.

### Questions

Question: Why must you clear the gradients in each training step?
Answer: backward adds new gradients to the ones already stored. Without clearing them, each step also follows the gradients of earlier batches, so the updates are wrong.
