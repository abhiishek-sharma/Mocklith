---
title: Many GPUs and production
level: advanced
---

## Train on several GPUs with DDP
When one GPU needs a week, you want to use eight. The simplest way is **data parallel** training: each GPU holds a full copy of the model and works on a different part of the batch. **DistributedDataParallel**, short **DDP**, is the standard tool for it.

### The idea

One Python process runs for each GPU. After the backward pass, all processes average their gradients. Each then makes the same optimizer step from the same weights, so the copies stay equal without ever sending weights around. This averaging gives the same gradient as one big batch:

```python
import numpy as np

rng = np.random.default_rng(0)
x, y = rng.normal(size=(8, 3)), rng.normal(size=8)
w = np.array([0.5, -1.0, 2.0])


def gradient(x, y):
    return 2 * x.T @ (x @ w - y) / len(y)


parts = [gradient(x[i::4], y[i::4]) for i in range(4)]      # 4 "GPUs"
print("average of 4:", np.mean(parts, axis=0).round(4))
print("one big batch:", gradient(x, y).round(4))
```

Output:
```text
average of 4: [ 2.0405 -0.7072  1.5629]
one big batch: [ 2.0405 -0.7072  1.5629]
```

The sum over all processes is called an **all-reduce**. Each GPU passes pieces to its neighbors in a ring, so the data that one GPU sends hardly grows with the number of GPUs. DDP starts sending the gradients of the last layers while the first layers are still being computed, which hides most of the waiting.

### The script

Some words first. The **world size** is the number of processes, the **rank** is the number of this process, and the **local rank** is its number on this machine.

```python
import os

import torch
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel as DDP
from torch.utils.data import DataLoader, DistributedSampler


def main():
    dist.init_process_group("nccl")             # "gloo" on CPUs
    local_rank = int(os.environ["LOCAL_RANK"])
    torch.cuda.set_device(local_rank)

    model = build_model().to(local_rank)
    model = DDP(model, device_ids=[local_rank])
    optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4)

    sampler = DistributedSampler(train_set)
    loader = DataLoader(train_set, batch_size=64, sampler=sampler, num_workers=4)

    for epoch in range(10):
        sampler.set_epoch(epoch)
        for x, y in loader:
            train_step(model, optimizer, x.to(local_rank), y.to(local_rank))
        if dist.get_rank() == 0:
            torch.save(model.module.state_dict(), "model.pt")
    dist.destroy_process_group()


if __name__ == "__main__":
    main()
```

```bash
torchrun --nproc_per_node=4 train.py
torchrun --nnodes=2 --nproc_per_node=8 --rdzv_backend=c10d \
    --rdzv_endpoint=node1.example.com:29500 train.py
```

`torchrun` starts the processes and sets the environment variables. The second form is run on both machines.

`DistributedSampler` gives each process its own share of the rows. `set_epoch` changes the order for each epoch; without it, every epoch uses the same shuffle. Only rank 0 saves and prints. `model.module` is your model inside the wrapper, and saving it keeps the prefix `module.` out of the file.

### Things that bite

- **The real batch size** is `64 * 4 = 256` here. You often need a higher learning rate, with warmup, and there are fewer steps per epoch.
- **Metrics** are computed per process on a part of the data. Sum the totals and counts with `dist.all_reduce` and divide afterwards.
- **A process that stops or skips** leaves the others waiting forever. Every process must make the same calls to collective functions in the same order. So never put `backward()` or an evaluation with DDP only under `if rank == 0`.
- **Unused weights**: if some weights do not take part in the loss of a step, DDP waits for gradients that never come and raises an error. Fix the model, or pass `find_unused_parameters=True`, which costs time.
- **Batch normalization** uses only the rows of its own GPU. With small batches, convert with `nn.SyncBatchNorm.convert_sync_batchnorm(model)`.
- **Accumulation**: run the forward and backward pass of all but the last small batch inside `with model.no_sync():`, so gradients are sent only once per update.

An older class, `nn.DataParallel`, uses one process with threads and is slower. Do not use it in new code.

### How much faster?

Four GPUs rarely give four times the speed. If a step takes 200 ms of computing and 20 ms of extra communication, the speed is `4 * 200 / 220`, about 3.6 times. Larger batches and larger models hide the communication better. If the data loading was already the limit, more GPUs make it worse.

### Exercise

You have 100,000 rows, 8 GPUs and a batch size of 32 per GPU. How many optimizer steps has an epoch? You trained before with one GPU, batch size 32 and a rate of 1e-4. What do you change?

### Solution

The total batch is 256, so there are `100,000 / 256`, rounded up, 391 steps in place of 3,125. The updates are fewer and less noisy, so the old rate would train slowly. Try a higher rate between about 3e-4 and 8e-4 with a warmup, and compare the validation loss per epoch. Scaling the rate in proportion to the batch is a common start for SGD, while for Adam a smaller increase, such as the square root of the factor, is often better.

### Key points

- DDP runs one process per GPU with a full model copy and averages gradients after each backward pass.
- Equal start and equal updates keep the copies equal.
- Use a `DistributedSampler`, call `set_epoch`, and save from rank 0 only.
- All processes must make the same collective calls, or the job hangs.
- The real batch size grows with the number of GPUs, so tune the learning rate again.

### Questions

Question: How do the model copies in DDP stay the same?
Answer: DDP sends the weights of rank 0 to all processes at the start. After each backward pass the gradients are averaged with an all-reduce, so each optimizer gets equal gradients and makes the same update.

Question: A DDP job hangs without an error. What do you suspect?
Answer: The processes do not make the same collective calls. For example, one crashed, one has fewer batches, or a synced operation runs only on rank 0. I look at the log of every rank and check for conditions on rank around backward, all-reduce or evaluation.

Question: Why must you call set_epoch on the DistributedSampler?
Answer: The sampler shuffles with a seed made from the epoch number, so that all processes agree on the same order. If the epoch is never set, every epoch has the same order and the same split among the GPUs.

Question: Is training on 4 GPUs with batch size 64 each the same as one GPU with 256?
Answer: The averaged gradient is the same for models without batch statistics, apart from rounding. Batch normalization sees only 64 rows per GPU unless it is synchronized, and dropout draws other random numbers.

## When the model does not fit on one GPU
DDP copies the whole model to each card. A model with 7 billion weights needs 28 GB for the weights alone in 32 bits, and four times that with gradients and Adam's averages. No amount of copying helps. You must split the model or its training state.

### Count first

```python
def needs(params, bytes_per_weight, training):
    parts = 4 if training else 1        # weights, gradients, two averages
    return params * bytes_per_weight * parts / 1e9


big = 7_000_000_000
print("train in 32 bits:", needs(big, 4, True), "GB")
print("only predict in 16 bits:", needs(big, 2, False), "GB")
print("train on 8 cards, sharded:", needs(big, 4, True) / 8, "GB each")
```

Output:
```text
train in 32 bits: 112.0 GB
only predict in 16 bits: 14.0 GB
train on 8 cards, sharded: 14.0 GB each
```

Activations come on top. This small calculation is worth doing before you rent hardware.

### Four ways to split

| Way | What is split | Good when |
|---|---|---|
| Data parallel (DDP) | the batch | the model fits on one card |
| Sharded data parallel (FSDP) | the batch, and also weights, gradients and optimizer state | the model nearly fits or needs a few cards |
| Tensor parallel | each large matrix, by rows or columns | very wide layers, fast links inside one machine |
| Pipeline parallel | the layers: card 1 has layers 1 to 8, card 2 has 9 to 16 | very deep models, slower links |

Very large training runs combine them: tensor parallel inside a machine, pipeline or sharding across machines, data parallel over all of it.

### Fully sharded data parallel

With **FSDP** each card permanently holds only its slice of every weight, gradient and average. Just before a block runs, all cards exchange their slices, so that each has the full weights of this block. After the block, the full copy is dropped. So a card needs room for its own share and one full block at a time, not for the whole model. The price is more communication.

```python
import torch
from torch.distributed.fsdp import fully_shard

model = build_model().to("cuda")
for block in model.blocks:
    fully_shard(block)              # exchange weights block by block
fully_shard(model)                  # and what is left

optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4)
```

The script is started with `torchrun` as for DDP, with a `DistributedSampler` and `set_epoch`. Three rules matter: shard the blocks and then the whole model, build the optimizer after sharding, because the weights are now slices, and clip with `torch.nn.utils.clip_grad_norm_`, which knows about slices in this setup. For a model that does not even fit in the memory of one card before sharding, create it on the `meta` device, which stores shapes without data, shard it, and then load the weights. The older class `FullyShardedDataParallel` wraps a model for the same purpose, and you will meet it in existing code.

Mixed precision and activation checkpointing are normally used together with it.

### Checkpoints of a sharded model

No process has the full weights, so `torch.save` from rank 0 stores only a part. `torch.distributed.checkpoint` lets each process write its own slice in parallel and can load the result later, even with another number of GPUs.

```python
import torch.distributed.checkpoint as dcp
from torch.distributed.checkpoint.state_dict import get_state_dict

model_state, optimizer_state = get_state_dict(model, optimizer)
state = {"model": model_state, "optimizer": optimizer_state}
dcp.save(state, checkpoint_id="step-5000")
```

All ranks must call `save`, because it is a collective operation.

### Before you split

Splitting makes everything harder: starting, debugging, saving. Try these first, in this order:

1. Mixed precision, which halves activations.
2. Activation checkpointing.
3. Smaller batches with accumulation.
4. For fine-tuning, a method such as LoRA, which trains only small corrections, so gradients and averages exist only for these.
5. An optimizer that stores its averages in fewer bits.

For running a large model without training, 16-bit or 4-bit weights are often enough to fit on one card.

### Exercise

A model has 3 billion weights. Your machine has four cards with 24 GB. Training uses 32-bit weights with AdamW, and activations need 6 GB per card. Does it fit with DDP? With FSDP?

### Solution

Weights, gradients and averages need `3 * 4 * 4 = 48` GB. DDP needs all of it on each card, plus 6 GB, so it does not fit. With FSDP each card holds `48 / 4 = 12` GB plus 6 GB for activations and room for one full block and buffers. That is about 19 to 20 GB, so it fits, with little left. Checkpointing would give more room.

### Key points

- Training with Adam in 32 bits needs about 16 bytes per weight before activations.
- DDP splits the batch, FSDP also splits weights, gradients and optimizer state.
- Tensor parallel splits matrices, pipeline parallel splits the list of layers.
- Build the optimizer after sharding, and save with the distributed checkpoint tools.
- Try mixed precision, checkpointing and accumulation before splitting a model.

### Questions

Question: What is the difference between DDP and FSDP?
Answer: With DDP each GPU has a full copy of weights, gradients and optimizer state, and only gradients are exchanged. With FSDP each GPU keeps only a slice of all three and gathers the full weights of a block just when it runs. FSDP needs much less memory per card and more communication.

Question: How much memory do you need to train a model with one billion weights with Adam?
Answer: In 32 bits, 4 GB for weights, 4 GB for gradients and 8 GB for the two averages, so 16 GB, plus activations, which depend on batch size and input length. Mixed precision mostly reduces the activations.

Question: When does pipeline parallelism help, and what is its weakness?
Answer: It places consecutive layers on different cards, so only activations travel between them, which suits slower links. Its weakness is that cards wait for each other at the start and end of a batch. Splitting the batch into many small parts keeps them busier.

Question: Your fine-tuning job runs out of memory on a single card. What do you try before more cards?
Answer: Mixed precision, activation checkpointing, and a smaller batch with gradient accumulation. If that is not enough, I train only low-rank corrections, which removes nearly all gradients and optimizer state.

## Export and serve a model
Training code is made for change. In production you want something else: a fixed model that starts fast, gives the same answers as in training, and handles many requests. This lesson covers the ways from a trained module to a running service.

### Choose the form

| Form | What it is | When |
|---|---|---|
| State dict and Python class | your code in a service | most teams, simplest |
| `torch.export` | the model as one fixed graph with weights | when the serving side must not need your Python code |
| ONNX | a graph in a format that other engines read | servers without PyTorch, other languages, browsers |
| TorchScript | an older graph format (`torch.jit`) | only in existing systems |

```python
import torch

model.eval()
example = (torch.rand(2, 3, 224, 224),)
batch = torch.export.Dim("batch")

program = torch.export.export(model, example, dynamic_shapes=({0: batch},))
torch.export.save(program, "leaf.pt2")
answer = program.module()(torch.rand(5, 3, 224, 224))

torch.onnx.export(model, example, "leaf.onnx", dynamo=True,
                  dynamic_shapes=({0: batch},))
```

Export traces the whole model without graph breaks. Sizes are fixed to those of the example unless you declare them as varying, so the batch axis gets a name here. An `if` on the value of a tensor must be written with `torch.where` or `torch.cond`.

After each conversion, run the same 100 real inputs through the old and the new form and compare with a tolerance such as `1e-4`. Conversion bugs are silent.

### Make it smaller

**Quantization** stores weights as 8-bit or 4-bit whole numbers with a scale. The model gets about four or eight times smaller than in 32 bits and often faster on CPUs.

```python
import numpy as np

rng = np.random.default_rng(0)
weights = rng.normal(0, 0.1, size=1000).astype(np.float32)

scale = np.abs(weights).max() / 127
small = np.round(weights / scale).astype(np.int8)
back = small * scale
print("bytes:", weights.nbytes, "to", small.nbytes)
print("largest error is at most half a step:",
      bool(np.abs(back - weights).max() <= scale / 2 + 1e-7))
```

Output:
```text
bytes: 4000 to 1000
largest error is at most half a step: True
```

One extreme weight makes the steps large for all others, so real tools use one scale per channel or small group. PyTorch's tools for this live in the separate package `torchao`. Other ways to a smaller model are **distillation**, where a small model learns to copy the outputs of a large one, and **pruning**, which removes weights near zero. Measure quality again after each of them, also for the rare classes.

### A small service

```python
from contextlib import asynccontextmanager

import torch
from fastapi import FastAPI
from pydantic import BaseModel, Field

state = {}


@asynccontextmanager
async def lifespan(app):
    model = build_model()
    model.load_state_dict(torch.load("model.pt", map_location="cpu"))
    model.eval()
    with torch.inference_mode():
        model(torch.zeros(1, 6))        # warm up
    state["model"] = model
    yield


class Reading(BaseModel):
    values: list[float] = Field(min_length=6, max_length=6)


app = FastAPI(lifespan=lifespan)


@app.post("/predict")
def predict(reading: Reading):
    x = torch.tensor([reading.values])
    with torch.inference_mode():
        return {"score": state["model"](x).item()}
```

The model is loaded once at the start and not per request. The input is checked before it reaches the model. The function is a plain `def`, so the framework runs it in a thread; heavy work inside `async def` would block all other requests.

### Throughput

A GPU is efficient with batches, but users send single requests. **Dynamic batching** collects requests for a few milliseconds and runs them together. It raises throughput a lot and adds a small delay to each request. Serving programs for models offer it. For large text models, use an engine that has a key-value cache and adds new requests to a running batch.

On a CPU, set `torch.set_num_threads` so that several worker processes do not fight for the same cores. Ten workers with eight threads each on eight cores are slower than two workers with four.

### Before release

- The preparation of the input is the same code as in training, or part of the exported graph.
- A stored set of inputs and expected outputs is checked at each start or in the build.
- The version of the model appears in logs and answers.
- Latency is measured at the 95th or 99th percentile under real load.
- You can go back to the last version within minutes.

### Exercise

Offline tests gave 94 percent accuracy, and the service gives 71 percent on the same pictures. The weights file is the same. List what you check first.

### Solution

1. Is `model.eval()` called in the service?
2. Is the preparation equal: size, crop, value range from 0 to 1, normalization, and color order? Many picture libraries load blue first.
3. Send one picture through both paths, and compare the tensor just before the model. The first difference shows the bug.
4. Is the list of class names in the same order?

Comparing the input tensor is the fastest test, because it separates preparation from model.

### Key points

- Keep the Python class if you can, export when the serving side must be independent of it.
- Declare varying sizes when exporting, and compare outputs after each conversion.
- Quantization trades a little accuracy for size and speed; measure it on your data.
- Load the model once, call `eval()`, warm it up and use `inference_mode`.
- Different preparation between training and serving is the most common silent failure.

### Questions

Question: How would you put a PyTorch model behind a web API?
Answer: I load the weights once at start, set eval mode and run a warmup input. Each request is validated, prepared with the same code as in training and predicted under `inference_mode`. For higher load I add dynamic batching, several workers with a set number of threads, health checks and metrics.

Question: What is ONNX, and when would you use it?
Answer: ONNX is an open format for model graphs that many engines can run. I use it when the service should not depend on Python or PyTorch, for example in another language, on small devices or in a browser, or when such an engine is faster on the target CPU.

Question: What does quantization to 8 bits do, and what is the risk?
Answer: It stores weights, and sometimes activations, as 8-bit integers with a scale, so the model needs about a quarter of the memory of 32-bit weights and may run faster. The risk is lost accuracy, mostly from extreme values and in rare classes, so I compare quality on real data.

Question: What is dynamic batching?
Answer: The server waits a few milliseconds and groups the requests that arrive in this time into one batch. The GPU then does more work per second, while each request waits slightly longer. The maximum wait and batch size are tuned to the allowed latency.
