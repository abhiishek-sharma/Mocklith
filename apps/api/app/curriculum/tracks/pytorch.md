---
title: PyTorch
group: data
summary: Build and train neural networks, from tensors and gradients to many GPUs.
aliases: PyTorch Lightning, torchvision
---

# Basic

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

Question: Why must you clear the gradients in each training step?
Answer: backward adds new gradients to the ones already stored. Without clearing them, each step also follows the gradients of earlier batches, so the updates are wrong.

# Intermediate

## The five lines of a training loop
PyTorch leaves the training loop to you. For each batch: clear the gradients, run the model, compute the loss, call `backward()` and let the optimizer change the weights with `step()`. The order matters, because `step` uses what `backward` has just stored. Match the loss with the output of the model. `CrossEntropyLoss` expects raw scores, called logits, and applies softmax itself, so adding softmax at the end of the model makes learning slower and worse without any error. To test a new loop, train on a single small batch. The loss should fall close to zero, and if it does not, there is a bug.

```python
import torch
from torch import nn

model = nn.Sequential(nn.Linear(4, 16), nn.ReLU(), nn.Linear(16, 3))
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
loss_fn = nn.CrossEntropyLoss()

for features, labels in loader:
    optimizer.zero_grad()
    logits = model(features)
    loss = loss_fn(logits, labels)
    loss.backward()
    optimizer.step()
```

Question: Why should a model trained with CrossEntropyLoss not end with a softmax layer?
Answer: The loss applies softmax itself. Doing it twice squeezes the scores together and makes the gradients small, so the model learns poorly even though no error appears.

## Train mode and eval mode
Some layers act differently in training. Dropout switches off random values, and batch normalization uses the current batch's mean. `model.eval()` turns this off, so predictions are steady, and `model.train()` turns it on again. Forgetting `eval()` gives results that change with the other rows in the batch. Gradients are a separate matter: `eval()` does not stop PyTorch from recording the graph. Wrap prediction in `torch.inference_mode()` or `torch.no_grad()` to save memory and time. You normally need both. After validation, switch back to train mode, or dropout stays off for the rest of the training.

```python
import torch


def validate(model, loader, loss_fn):
    model.eval()
    total, count = 0.0, 0
    with torch.inference_mode():
        for features, labels in loader:
            loss = loss_fn(model(features), labels)
            total += loss.item() * len(labels)
            count += len(labels)
    model.train()
    return total / count
```

Question: What is the difference between model.eval() and torch.inference_mode()?
Answer: eval changes how layers such as dropout and batch normalization behave. inference_mode stops the recording of the gradient graph, which saves memory and time. Prediction code usually needs both.

# Advanced

## Finding the training bottleneck
A GPU that is busy only half of the time is often waiting for data. Raise `num_workers` in the `DataLoader` so other processes prepare batches, and use `pin_memory=True` with `non_blocking=True` for faster copies. GPU work runs asynchronously, so timing with a normal clock misleads. Use the profiler, or call `torch.cuda.synchronize()` first. If the GPU itself is the limit, mixed precision runs suitable operations in 16 bits, which saves memory and is faster on modern cards. With `float16`, small gradients can become zero, so a `GradScaler` is needed. `bfloat16` has a wider range and normally does not need one. `torch.compile` can speed up the model, but the first steps are slower.

```python
import torch

scaler = torch.amp.GradScaler("cuda")

for features, labels in loader:
    features = features.to("cuda", non_blocking=True)
    labels = labels.to("cuda", non_blocking=True)
    optimizer.zero_grad()
    with torch.autocast("cuda", dtype=torch.float16):
        loss = loss_fn(model(features), labels)
    scaler.scale(loss).backward()
    scaler.step(optimizer)
    scaler.update()
```

Question: GPU use jumps between 0 and 100 percent during training. What do you suspect, and what do you try first?
Answer: The GPU is probably waiting for the next batch. Use more DataLoader workers and pinned memory, and make the data preparation cheaper, before you change the model.

## Training on several GPUs
`DistributedDataParallel` starts one process per GPU, each with a full copy of the model. Every process works on a different part of the batch. After `backward`, the gradients are averaged across processes, so all copies make the same update and stay equal. A `DistributedSampler` gives each process different rows, and you must call `set_epoch` so the order changes each epoch. The total batch size grows with the number of GPUs, so the learning rate often needs new tuning. Save files from one process only. If one process skips a step or fails, the others wait for it and the job hangs. When the model does not fit on one GPU, you need sharding, such as FSDP, because this method copies the whole model.

```python
import os

import torch
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel
from torch.utils.data import DataLoader, DistributedSampler

dist.init_process_group("nccl")  # start with: torchrun --nproc_per_node=4 train.py
rank = int(os.environ["LOCAL_RANK"])
model = DistributedDataParallel(model.to(rank), device_ids=[rank])
sampler = DistributedSampler(dataset)
loader = DataLoader(dataset, batch_size=64, sampler=sampler)

for epoch in range(10):
    sampler.set_epoch(epoch)
    train_one_epoch(model, loader)
    if dist.get_rank() == 0:
        torch.save(model.module.state_dict(), "model.pt")
```

Question: How do the copies of the model on different GPUs stay the same during training?
Answer: They start from the same weights, and after each backward pass the gradients are averaged across all processes. Every optimizer then makes the same update, so the copies stay equal.
