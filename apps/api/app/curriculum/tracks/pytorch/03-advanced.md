---
title: In depth
level: advanced
---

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

### Key points

- The GPU is probably waiting for the next batch.

### Questions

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

### Key points

- They start from the same weights, and after each backward pass the gradients are averaged across all processes.

### Questions

Question: How do the copies of the model on different GPUs stay the same during training?
Answer: They start from the same weights, and after each backward pass the gradients are averaged across all processes. Every optimizer then makes the same update, so the copies stay equal.
