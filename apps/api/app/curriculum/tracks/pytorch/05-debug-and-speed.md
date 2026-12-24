---
title: Find bugs and make training fast
level: advanced
---

## Debug a model that does not learn
A program with a wrong shape stops with an error. A network with a wrong idea keeps running and gives poor results. So debugging a model means a fixed order of small tests, from cheap to expensive, and not guessing at settings.

### The order that works

1. **Look at one batch.** Print shape, dtype, smallest and largest value, and some labels next to their inputs. Wrong labels and wrong scaling are the most common causes.
2. **Check the first loss.** For C classes it should be near `log(C)`.
3. **Overfit one batch.** Train on the same 8 to 32 rows for a few hundred steps, without dropout and augmentation. The loss should go close to zero. If it does not, the bug is in the model, the loss or the loop, and more data will not help.
4. **Compare with a baseline.** A simple linear model or "always the most common class" tells you whether the network has learned anything.
5. **Train on 1 percent, then on all data,** and only then tune.

```python
x, y = next(iter(train_loader))
x, y = x.to(device), y.to(device)
print(x.shape, x.dtype, x.min().item(), x.max().item(), y[:10])

model.train()
for step in range(300):
    optimizer.zero_grad()
    loss = loss_fn(model(x), y)
    loss.backward()
    optimizer.step()
    if step % 50 == 0:
        print(step, loss.item())
```

### Symptoms and causes

| Symptom | Likely causes |
|---|---|
| Loss does not move at all | rate far too low, `zero_grad` before `step`, weights not in the optimizer, frozen weights |
| Loss stays at `log(C)` | labels do not match inputs, dead neurons, scores not connected to the input |
| Loss jumps or becomes NaN | rate too high, division by zero or `log(0)`, NaN in the data, 16-bit overflow |
| Training good, validation bad | overfitting, different preparation, leakage in the split |
| Validation good, production bad | data in use differs from training data |
| Same accuracy for every epoch | the model predicts one class for all rows |

### Look inside with hooks and gradients

After `backward()`, look at the gradient sizes of each layer. Zeros in the first layers mean that the signal is lost on the way. Huge values point to the place where it explodes.

```python
for name, p in model.named_parameters():
    size = None if p.grad is None else p.grad.norm().item()
    print(f"{name:30} weight {p.norm().item():8.3f}  grad {size}")
```

A **hook** is a function that PyTorch calls when a module runs. With it you can read results in the middle of a model that you did not write:

```python
import torch


def report(name):
    def hook(module, inputs, output):
        if isinstance(output, torch.Tensor):
            print(name, tuple(output.shape), "mean", output.mean().item(),
                  "zeros", (output == 0).float().mean().item())
    return hook


handles = [
    module.register_forward_hook(report(name))
    for name, module in model.named_modules() if name
]
model(x)
for handle in handles:
    handle.remove()
```

If a layer with ReLU gives 100 percent zeros for all inputs, its neurons are **dead**: they get no gradient and will not recover. A lower rate or an activation such as GELU helps.

### Hunt for NaN

NaN spreads: one bad value makes the loss NaN, and the next step makes all weights NaN. So find the first one. Check the inputs with `torch.isfinite(x).all()`. Then run with anomaly detection, which names the operation whose backward pass gave NaN. It is slow, so use it only for the search.

```python
with torch.autograd.set_detect_anomaly(True):
    loss = loss_fn(model(x), y)
    loss.backward()
```

Typical sources are `sqrt` at 0, whose slope is infinite, `log` of 0, a division by a spread of 0 and a softmax over a row that is masked completely. A small constant fixes most of them: `torch.sqrt(v + 1e-8)`.

### Errors on the GPU

Work on a GPU runs later than your code, so the traceback of "device-side assert triggered" often points to the wrong line. Run the same batch on the CPU, which gives a clear message, or set the environment variable `CUDA_LAUNCH_BLOCKING=1`. The cause is usually a class label or token number outside the allowed range.

"CUDA out of memory" can mean that the batch is too big, that graphs are kept across steps, or that evaluation runs without `inference_mode`. After such an error, restart the process or notebook, because the traceback may keep tensors alive.

### Keep the checks

Turn the cheap tests into automatic ones: output shape for one small batch, all parameters get a gradient, one batch can be overfitted, and saving and loading gives equal output. They run in seconds on a CPU and catch most mistakes in a change.

### Exercise

A model has 10 classes. The loss starts at 2.30 and after 1,000 steps it is still 2.30. On one fixed batch it also stays at 2.30. Name three things that you check, in order.

### Solution

1. Do the weights change? Compare a weight before and after `step()`. If not, the optimizer may hold the weights of another model object, for example because the model was built again after the optimizer.
2. Do gradients exist? Print the gradient sizes. `None` means that the graph is cut, zero means dead neurons or saturated outputs.
3. Does the output depend on the input? Feed two different rows. If the scores are equal, something removes the input, such as scaling by a wrong constant.

Since the loss does not move even on a single batch, more data or a bigger model is not the answer.

### Key points

- Look at the data first, then at the first loss, then overfit one batch.
- A correct model can drive the loss of a small fixed batch close to zero.
- Hooks and gradient sizes show where a signal dies or explodes.
- Find the first NaN, and use anomaly detection only for the search.
- Move a failing GPU batch to the CPU to get a readable error.

### Questions

Question: Your model does not learn. How do you proceed?
Answer: I check one batch by eye, including labels and value range, and compare the first loss with the expected value. Then I try to overfit a single batch. If this fails, the bug is in the model, the loss or the loop, so I look at gradients and weight changes. If it works, I look at data, rate and size of the model.

Question: Why is overfitting one batch a useful test?
Answer: Any network with enough weights can memorize a few rows. If the loss does not go near zero, something is broken, and this shows in a minute and without the full dataset. It says nothing about how well the model generalizes.

Question: What does the CUDA error "device-side assert triggered" usually mean?
Answer: An index was out of range on the GPU, most often a class label that is negative or not smaller than the number of outputs, or a token number beyond the embedding table. The traceback may point to a later line, so I run the batch on the CPU for the exact message.

Question: What is a forward hook good for?
Answer: It lets you read or change the output of a layer without editing the model. I use it to log shapes, the share of zeros or activation statistics, or to take features from the middle of a pretrained network. Hooks should be removed afterwards.

## Profile training and use memory well
Before you make a program faster, find out what it waits for. In training there are three candidates: loading data, the GPU itself, and Python with its transfers. Each has a different cure, and guessing costs days.

### First look

Run `nvidia-smi` in another terminal during training. If the GPU use jumps between 0 and 100 percent, the card is probably waiting for data. If it stays near 100, the card is the limit. This number only says that some work was running, not that the card was used well.

A second quick test: train on one batch that is already on the GPU, in a loop. If the steps are much faster than in real training, the data path is the problem.

### Measure time correctly

A GPU works **asynchronously**. Python only puts work into a queue and goes on, so a clock around a layer measures the time to queue it. Wait for the card before reading the clock:

```python
import time

import torch


def step_time(run_step, repeats=20):
    for _ in range(5):
        run_step()                      # warm up first
    torch.cuda.synchronize()
    start = time.perf_counter()
    for _ in range(repeats):
        run_step()
    torch.cuda.synchronize()
    return (time.perf_counter() - start) / repeats
```

### The profiler

`torch.profiler` lists each operation with its time on the CPU and the GPU.

```python
from torch.profiler import ProfilerActivity, profile, record_function, schedule

with profile(
    activities=[ProfilerActivity.CPU, ProfilerActivity.CUDA],
    schedule=schedule(wait=1, warmup=1, active=3),
    profile_memory=True,
) as prof:
    for i, (x, y) in enumerate(train_loader):
        with record_function("train_step"):
            train_step(x, y)
        prof.step()
        if i == 5:
            break

print(prof.key_averages().table(sort_by="self_cuda_time_total", row_limit=15))
prof.export_chrome_trace("trace.json")
```

The schedule skips the first steps, which are never typical. The trace file opens in a trace viewer and shows a time line. Gaps in the GPU row are waiting time, and the CPU row above a gap shows the reason.

### Cures by cause

| What you see | What helps |
|---|---|
| GPU waits for batches | more `num_workers`, faster decoding, smaller stored pictures, data on a local disk |
| Slow copies to the GPU | `pin_memory=True` with `.to(device, non_blocking=True)` |
| Many tiny GPU operations | larger batches, fewer Python loops, `torch.compile` |
| Waiting inside the step | remove `.item()`, `print` and `.cpu()` from each step |
| GPU busy all the time | mixed precision, compile, a cheaper model |

`torch.backends.cudnn.benchmark = True` lets the card test several convolution methods and keep the fastest. It helps when the input size stays the same.

### Where memory goes

Training memory has four parts: weights, gradients, optimizer state, and stored results for the backward pass, called **activations**. The first three depend on the model, the last also on the batch size and input size.

```python
def training_memory(params, activations_gb, bytes_per_weight=4):
    gb = params * bytes_per_weight / 1e9
    return {
        "weights": gb,
        "gradients": gb,
        "adam state": 2 * gb,
        "activations": activations_gb,
        "total": 4 * gb + activations_gb,
    }


for name, size in training_memory(500_000_000, 6).items():
    print(f"{name:12} {size:5.1f} GB")
```

Output:
```text
weights        2.0 GB
gradients      2.0 GB
adam state     4.0 GB
activations    6.0 GB
total         14.0 GB
```

So a model of 500 million weights in `float32` needs 8 GB before the first row of data. `torch.cuda.max_memory_allocated()` gives the highest use so far, and `torch.cuda.memory_summary()` a full table. The number in `nvidia-smi` is larger, because PyTorch keeps freed memory for later use. `torch.cuda.empty_cache()` returns that reserve to the system for other programs. It does not give your own model more room.

### Use less memory

In the order of effort: a smaller batch with gradient accumulation, mixed precision, then **activation checkpointing**. The last one throws away the results inside a block and computes them again in the backward pass:

```python
from torch.utils.checkpoint import checkpoint

for block in self.blocks:
    x = checkpoint(block, x, use_reentrant=False)
```

It saves most of the activation memory for one extra forward pass, which often means about a third more time per step.

### Exercise

A step takes 400 ms. With one fixed batch on the GPU it takes 150 ms. Your loader has 4 workers, and each needs 1.6 seconds to prepare a batch. Explain the numbers and say how many workers you need.

### Solution

Four workers deliver one batch every `1.6 / 4 = 0.4` seconds, so the step waits for data and takes 400 ms. The model needs 150 ms, so batches must arrive at least that often: `1.6 / 0.15` is about 10.7, so at least 11 workers, if the machine has the cores and the disk can keep up. Otherwise make preparation cheaper, for example by storing pictures in a smaller size.

### Key points

- Find out first whether data, GPU or Python is the limit.
- GPU work is asynchronous: call `synchronize()` before you read a clock.
- Skip the first steps when you measure.
- Training needs memory for weights, gradients, optimizer state and activations.
- Accumulation, mixed precision and checkpointing reduce memory, each at its own price.

### Questions

Question: GPU use jumps between 0 and 100 percent. What does this suggest, and how do you confirm it?
Answer: The GPU probably waits for data. I time the loop with one fixed batch on the GPU. If that is much faster, the loader is the bottleneck, and I add workers, pin memory, or prepare the data in advance.

Question: Why does time.time() around a layer give a wrong result on a GPU?
Answer: The call returns as soon as the work is queued. The clock therefore measures only the queueing. You need `torch.cuda.synchronize()` before both readings, or the profiler.

Question: What is activation checkpointing?
Answer: Inside chosen blocks the intermediate results are not kept in the forward pass. In the backward pass the block runs again to recreate them. It trades extra computing for much less memory, which allows larger models or batches.

Question: Does torch.cuda.empty_cache() fix out of memory errors?
Answer: Usually not. PyTorch already reuses its reserved memory for your tensors. The call only returns unused blocks to the system, which helps other processes. The real fix is to need less memory: a smaller batch, mixed precision, checkpointing, or not keeping references to old graphs.

## Train with mixed precision
Weights and results are normally stored as 32-bit numbers. Modern GPUs calculate much faster with 16-bit numbers and need half the memory for them. **Mixed precision** uses 16 bits where it is safe and 32 bits where exactness matters.

### What 16 bits can hold

There are two formats. `float16` has more digits but a small range. `bfloat16` has the range of `float32` but fewer digits.

| Type | Largest value | Smallest normal value | Exact digits |
|---|---|---|---|
| `float32` | about 3.4e38 | about 1.2e-38 | about 7 |
| `bfloat16` | about 3.4e38 | about 1.2e-38 | 2 to 3 |
| `float16` | 65,504 | about 6.1e-5 | 3 to 4 |

NumPy has `float16`, so you can see its limits:

```python
import numpy as np

print("largest:", float(np.finfo(np.float16).max))
print("tiny gradient:", np.float16(1e-8))
print("small update lost:", np.float16(1.0) + np.float16(0.0004))
rescued = float(np.float16(1e-8 * 65536)) / 65536
print("scaled first:", f"{rescued:.2e}")
```

Output:
```text
largest: 65504.0
tiny gradient: 0.0
small update lost: 1.0
scaled first: 1.00e-08
```

Two dangers appear. Small gradients become exactly 0, called **underflow**. And adding a small update to a weight changes nothing. So the weights themselves and the updates stay in `float32`, and only the heavy products run in 16 bits.

### Autocast

`torch.autocast` chooses the type for each operation. Matrix products and convolutions run in 16 bits. Operations that are sensitive, such as a softmax in the loss, large sums and logarithms, stay in 32 bits.

```python
import torch

for x, y in train_loader:
    x, y = x.to("cuda"), y.to("cuda")
    optimizer.zero_grad()
    with torch.autocast("cuda", dtype=torch.bfloat16):
        loss = loss_fn(model(x), y)
    loss.backward()
    optimizer.step()
```

Only the forward pass and the loss belong inside. The backward pass uses the matching types by itself. Do not call `model.half()` or `model.bfloat16()` for training in this way, because then the weights would be 16-bit too.

This version with `bfloat16` is all you need on cards that support it. `torch.cuda.is_bf16_supported()` tells you.

### Loss scaling for float16

With `float16` you must fight the underflow. The trick from the last line of the example: multiply the loss by a large number, so that all gradients become larger by the same factor, and divide them again before the update. `GradScaler` does this and finds a good factor:

```python
scaler = torch.amp.GradScaler("cuda")

for x, y in train_loader:
    x, y = x.to("cuda"), y.to("cuda")
    optimizer.zero_grad()
    with torch.autocast("cuda", dtype=torch.float16):
        loss = loss_fn(model(x), y)
    scaler.scale(loss).backward()
    scaler.unscale_(optimizer)              # real sizes for clipping
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    scaler.step(optimizer)
    scaler.update()
```

If a scaled gradient overflows to infinity, `scaler.step` skips this update, and `scaler.update` halves the factor. After many good steps the factor is doubled again. So a few skipped steps at the start are normal. Skipped updates all the time are a sign of real NaN values. Save `scaler.state_dict()` in checkpoints.

The order matters: `unscale_` before clipping, or you would compare scaled gradients with the unscaled limit and clip nearly everything.

### Other cheap wins

Newer NVIDIA cards have a faster way to multiply 32-bit matrices with slightly less precision. `torch.set_float32_matmul_precision("high")` allows it for the operations that remain in 32 bits.

For prediction the rules are simpler. There are no gradients, so you may convert the whole model: `model.to(torch.bfloat16)` or `model.half()`. Compare the results with the 32-bit model on real inputs before you use it.

### When it goes wrong

- Results in your own layer are infinite: a sum of squares passes 65,504 easily. Wrap this part with `torch.autocast("cuda", enabled=False)` and convert its inputs with `.float()`.
- An added constant such as `1e-8` disappears in `float16`, so a division by zero returns. Use a larger constant or 32 bits there.
- No gain in speed: the GPU was not the limit, the model is tiny, or the card has no fast 16-bit units.

### Exercise

Your training with `float16` and a scaler works, but after adding gradient clipping with a limit of 1.0, learning almost stops. The clip line stands directly after `scaler.scale(loss).backward()`. Explain and fix it.

### Solution

The gradients are still multiplied by the scale, often by tens of thousands. Clipping to 1.0 then shrinks them to a length of 1, and `scaler.step` divides them by the scale again. The update is tiny. Call `scaler.unscale_(optimizer)` before clipping. The scaler remembers this and does not divide a second time.

### Key points

- `float16` has a small range, `bfloat16` has fewer digits but the range of 32 bits.
- Weights and updates stay in 32 bits; autocast runs products in 16 bits.
- `float16` training needs loss scaling, `bfloat16` normally does not.
- Unscale before clipping, and only the forward pass goes inside autocast.

### Questions

Question: What is mixed precision training, and what do you gain?
Answer: Matrix products and convolutions run in 16-bit numbers, while weights, updates and sensitive operations stay in 32 bits. Activations need about half the memory, and modern GPUs compute much faster. Accuracy usually stays the same.

Question: Why does float16 need a gradient scaler and bfloat16 not?
Answer: `float16` cannot represent very small numbers, so small gradients become zero. Scaling the loss lifts them into the range. `bfloat16` has the same range as `float32`, so gradients do not vanish, only their precision is lower.

Question: What happens when GradScaler finds infinite gradients?
Answer: It skips the optimizer step, so the weights are not damaged, and lowers the scale for the next step. Some skipped steps, mainly at the start, are normal. If it happens constantly, the model produces real infinities or NaN and needs debugging.

Question: Why not simply convert the whole model to 16 bits for training?
Answer: Updates are often thousands of times smaller than the weights. In 16 bits, adding such an update can leave the weight unchanged, so learning stalls. That is why the main copy of the weights stays in 32 bits.

## Speed up models with torch.compile
PyTorch normally runs one operation after another, as Python reaches them. This is easy to debug, but each operation has overhead, and the GPU reads and writes memory for each one. `torch.compile` looks at your model as a whole and produces faster code. You add one line and keep the rest.

```python
import torch

model = torch.compile(model)
for x, y in train_loader:
    train_step(x, y)            # the first call is slow, later ones fast
```

### What happens inside

1. When the compiled model is called for the first time, a part called Dynamo watches the Python code and collects the tensor operations into a graph.
2. Another part prepares the backward graph.
3. The default compiler, Inductor, turns the graphs into code. Its main gain is **fusion**: a chain such as multiply, add, ReLU becomes one GPU program that reads the data once and writes the result once.
4. The result is kept with **guards**, conditions that must hold for the code to be valid, such as the shapes and types of the inputs. When a guard fails, the function is compiled again.

Compiling takes from seconds to several minutes. For a long training run it pays off quickly. For a short test it does not.

### Graph breaks

Some Python cannot go into the graph: a `print`, a call to another library such as NumPy, or an `if` on the value of a tensor. Then there is a **graph break**: the graph ends, Python runs this piece, and a new graph starts after it. The result stays correct, but the gain is smaller.

```python
import torch


def scale_down(x):
    if x.abs().max().item() > 10:       # break: Python needs the number
        x = x / 10
    return x


def scale_down_better(x):
    return torch.where(x.abs().max() > 10, x / 10, x)
```

The second version keeps the decision inside the tensor world. To find breaks, compile with `fullgraph=True`, which turns each break into an error with its place, or start the program with the environment variable `TORCH_LOGS="graph_breaks,recompiles"`.

### Recompiles

A new input shape fails the guard. PyTorch then tries to compile a version that accepts a varying size. But if many things change, it compiles again and again, and training becomes slower than without. Keep shapes steady: use `drop_last=True`, pad to a few fixed lengths such as 128, 256 and 512, and pass changing numbers as tensors, not as Python numbers that the code uses as constants. `torch.compile(model, dynamic=True)` asks for varying sizes from the start. There is a limit on the number of versions for one function. After that it runs without compiling, with a warning.

### Modes

| Setting | Use |
|---|---|
| `mode="default"` | good balance of compile time and speed |
| `mode="reduce-overhead"` | small models and small batches, where Python is the cost; uses more memory |
| `mode="max-autotune"` | tries more variants; long compile time |
| `fullgraph=True` | refuse graph breaks, good in tests and for serving |

### Rules for use

- Get the model right without compiling first. Tracebacks and hooks are simpler there.
- Measure after a warmup of several steps, and compare the loss curves of both versions.
- `torch.compile(model)` returns a wrapper. The names in its state dict start with `_orig_mod.`. Save from the original model, or use `model.compile()`, which compiles in place and keeps the names.
- Compile the whole step only if you need to. Usually the model is enough.
- For models with many equal blocks, compile only the block: `for block in model.blocks: block.compile()`. The code is reused for each, and compile time falls a lot.

How much you gain depends on the model and the card. Networks with many small operations gain most. If the time is spent in a few huge matrix products, these are already fast, and little is left to gain. If the GPU waits for data, nothing changes at all.

### Exercise

A team compiles a text model. Each batch is padded to its own longest sentence, so nearly each batch has a new length. Training is slower than before. Give two fixes and say which you prefer.

### Solution

Every new length can trigger work in the compiler. One fix is `dynamic=True`, so one version handles all lengths. The other is **bucketing**: group sentences by length and pad to a few fixed sizes. I prefer bucketing if the length varies widely, because it also reduces wasted padding, and the compiler can produce exact code for each size. The first epoch still compiles once per size.

### Key points

- `torch.compile` collects operations into a graph and fuses them, which removes overhead and memory traffic.
- The first calls are slow, so measure after a warmup.
- Graph breaks keep the result correct but reduce the gain; `fullgraph=True` finds them.
- Changing shapes cause recompiles; keep shapes to a few fixed sizes.
- Save the state dict of the original model.

### Questions

Question: What does torch.compile do, in short?
Answer: It captures the tensor operations of Python code in a graph, joins many small operations into fewer large ones and generates code for the hardware. The compiled version is reused as long as its guards, such as input shapes, hold.

Question: What is a graph break, and why does it matter?
Answer: It is a place where the code cannot be captured, for example a print or a decision based on a tensor value. The graph is split and Python runs in between. The result is right, but fewer operations can be fused and control returns to Python more often.

Question: Training with torch.compile got slower. What are the likely reasons?
Answer: The shapes change, so it compiles repeatedly, there are many graph breaks, or the run is so short that compile time dominates. I check the logs for recompiles and breaks and measure after warmup.

Question: Would you compile a model whose GPU is waiting for data half of the time?
Answer: No, not first. A faster model would only wait longer. I would fix the data loading and measure again. Compile helps when the GPU or the Python overhead of the model is the limit.
