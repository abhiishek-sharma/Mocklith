---
title: Train a model properly
level: intermediate
---

## Feed data with Dataset and DataLoader
Training needs the data in small random batches, again and again, prepared fast enough that the GPU never waits. PyTorch splits this job in two. A **Dataset** knows how to give one example. A **DataLoader** picks examples, joins them into batches and can use several processes to do so.

### A Dataset gives one example

Write a class with `__len__` and `__getitem__`. Do cheap setup, such as reading a list of file names, in `__init__`, and the expensive work, such as opening a picture, in `__getitem__`. Then memory holds only what a batch needs.

```python
import torch
from torch.utils.data import DataLoader, Dataset


class Readings(Dataset):
    def __init__(self, table, targets):
        self.x = torch.as_tensor(table, dtype=torch.float32)
        self.y = torch.as_tensor(targets, dtype=torch.float32)

    def __len__(self):
        return len(self.y)

    def __getitem__(self, i):
        return self.x[i], self.y[i]


train = Readings(torch.rand(1000, 6), torch.rand(1000))
loader = DataLoader(train, batch_size=64, shuffle=True, num_workers=2)
```

With 1000 rows and batches of 64, one pass gives 16 batches, and the last has 40 rows. One full pass over the data is an **epoch**. For data that is already in tensors, `TensorDataset(x, y)` saves you the class. `random_split` divides a dataset into parts, but split by group or by time yourself when rows depend on each other.

### What the DataLoader does

For each batch it chooses indexes, calls `__getitem__` for each one and joins the results. This plain Python version shows the idea:

```python
import numpy as np


def batches(x, y, size, rng, drop_last=False):
    order = rng.permutation(len(x))
    for start in range(0, len(x), size):
        rows = order[start : start + size]
        if drop_last and len(rows) < size:
            return
        yield np.stack([x[i] for i in rows]), np.array([y[i] for i in rows])


x = np.arange(20).reshape(10, 2)
y = np.arange(10)
for part, target in batches(x, y, 4, np.random.default_rng(0)):
    print(part.shape, target.tolist())
```

Output:
```text
(4, 2) [4, 6, 2, 7]
(4, 2) [3, 5, 9, 0]
(2, 2) [8, 1]
```

The important settings are these:

| Setting | Meaning |
|---|---|
| `shuffle=True` | new random order each epoch, for training only |
| `drop_last=True` | skip a smaller last batch, useful with batch normalization |
| `num_workers` | processes that prepare batches in parallel; 0 means the main process |
| `pin_memory=True` | puts batches in memory that a GPU can copy from faster |
| `persistent_workers=True` | keeps the processes between epochs |
| `prefetch_factor` | batches that each worker prepares ahead |
| `collate_fn` | your own way to join examples |
| `sampler` | your own way to choose indexes; replaces `shuffle` |

Why shuffle? If a batch holds only one class or one day, its gradient pulls the weights in that direction, and the next batch pulls them back. Mixed batches give steadier steps.

### Examples of different length

Sentences or recordings do not have equal lengths, and the default joining fails with "stack expects each tensor to be equal size". Write a `collate_fn` that fills up to the longest example in the batch and returns a mask or the lengths:

```python
import torch
from torch.nn.utils.rnn import pad_sequence


def collate(rows):
    tokens = [torch.as_tensor(t) for t, _ in rows]
    labels = torch.tensor([label for _, label in rows])
    padded = pad_sequence(tokens, batch_first=True, padding_value=0)
    return padded, padded != 0, labels
```

Rows with lengths 3 and 5 become a `(2, 5)` table. Grouping examples of similar length into the same batch saves a lot of wasted padding.

### Rare classes

`WeightedRandomSampler(weights, num_samples)` draws rows with a chance that you set, so a rare class can appear in every batch. Use it only for training, never for validation, because it changes the shares of the classes.

### Common problems

- On Windows and macOS, and on Linux from Python 3.14, workers start a fresh Python, so the training code must be inside `if __name__ == "__main__":`. Otherwise the program starts itself again and stops with an error.
- An open file or database connection made in `__init__` does not work well in several processes. Open it on first use in `__getitem__`.
- With `num_workers=0`, an error in your dataset gives a clear traceback. Use this setting to debug, and check one item with `train[0]` first.
- PyTorch gives every worker its own seed for the global random functions. But a random generator that you create in `__init__` is copied into every worker, and all of them then draw the same numbers. Create it in `worker_init_fn`, which runs once in each worker.

When data is an endless stream or too big for random access, use an `IterableDataset`, which has `__iter__` in place of the two methods. You must then split the stream among the workers yourself, or each worker delivers every row.

### Exercise

Your dataset has 10,500 pictures and you use `batch_size=100` with `drop_last=True`. How many training steps has one epoch? How many pictures are skipped in each epoch, and is that a problem?

### Solution

There are 105 full batches and nothing is skipped, because 10,500 is a multiple of 100. With `batch_size=128` there would be 82 steps and 4 pictures left out. That is no problem in training, because shuffling leaves out different pictures each epoch. For validation, use `drop_last=False`, because each row should count.

### Key points

- A Dataset returns one example, a DataLoader shuffles, joins and prefetches.
- Shuffle training data, never bother to shuffle validation data.
- Variable lengths need a `collate_fn` that pads and returns a mask.
- Debug with `num_workers=0`, and protect scripts with the main guard.

### Questions

Question: Why do we shuffle the training data in every epoch?
Answer: Neighboring rows are often alike, so unshuffled batches would give gradients that point in very different directions from batch to batch. A new order gives mixed batches, steadier updates and different combinations in each epoch.

Question: What does num_workers do, and is more always better?
Answer: It sets how many processes load and prepare batches at the same time. More helps until the disk, the CPU cores or memory are the limit; after that it adds only overhead. I raise it step by step and measure the time per step.

Question: The loader fails with an error about stacking tensors of different sizes. What do you do?
Answer: The examples have different lengths or shapes. For sequences I pass a `collate_fn` that pads to the longest one in the batch and returns a mask. For pictures I resize or crop them to one size in the dataset.

Question: Where should heavy work such as decoding images happen in a Dataset?
Answer: In `__getitem__`, so it runs in the worker processes and only for the rows of the current batch. `__init__` should only collect paths and labels. If the work is fixed and slow, do it once in advance and store the result.

## The training loop, step by step
PyTorch does not hide the training loop. You write it yourself, which gives you full control and full responsibility. The loop is short, and each line has a reason.

### One step

```python
import torch
from torch import nn

device = "cuda" if torch.cuda.is_available() else "cpu"
model = nn.Sequential(nn.Linear(6, 64), nn.ReLU(), nn.Linear(64, 1)).to(device)
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
loss_fn = nn.MSELoss()


def train_epoch(loader):
    model.train()
    total, count = 0.0, 0
    for x, y in loader:
        x, y = x.to(device), y.to(device)
        optimizer.zero_grad()               # 1. forget old gradients
        pred = model(x).squeeze(1)          # 2. forward
        loss = loss_fn(pred, y)             # 3. one number
        loss.backward()                     # 4. gradients into .grad
        optimizer.step()                    # 5. change the weights
        total += loss.item() * len(y)
        count += len(y)
    return total / count
```

The order of 3, 4 and 5 is fixed by logic: `step` uses the gradients that `backward` has just stored. `zero_grad` may stand anywhere between one `step` and the next `backward`. The loss is multiplied by the batch size before summing, because the last batch may be smaller and should count less.

### The same thing without PyTorch

This is what the five lines do, for a linear model where the gradient is easy to write by hand:

```python
import numpy as np

rng = np.random.default_rng(0)
x = rng.normal(size=(200, 2))
y = x @ np.array([3.0, -2.0]) + 1.0

w, b = np.zeros(2), 0.0
for epoch in range(1, 21):
    for start in range(0, 200, 20):
        xb, yb = x[start : start + 20], y[start : start + 20]
        error = xb @ w + b - yb                 # forward
        grad_w = 2 * xb.T @ error / len(yb)     # backward
        grad_b = 2 * error.mean()
        w = w - 0.1 * grad_w                    # step
        b = b - 0.1 * grad_b
    if epoch in (1, 5, 20):
        loss = ((x @ w + b - y) ** 2).mean()
        print(epoch, w.round(3), round(float(b), 3), f"{loss:.6f}")
```

Output:
```text
1 [ 2.585 -1.772] 0.787 0.235603
5 [ 3. -2.] 1.0 0.000000
20 [ 3. -2.] 1.0 0.000000
```

The true weights 3, -2 and 1 are found. Each step uses only 20 rows, so it is cheap and a bit noisy. This is **stochastic gradient descent**.

### Train mode and eval mode

Two kinds of layers behave differently while training. **Dropout** sets random values to zero so that the network does not depend on single neurons; it scales the others up to keep the average. **Batch normalization** uses the mean and spread of the current batch and keeps a running average on the side. For predictions both should be steady: dropout off, stored averages on. `model.train()` and `model.eval()` switch between the two.

`eval()` does not stop the recording of gradients. That is the separate job of `no_grad` or `inference_mode`. Evaluation needs both:

```python
@torch.inference_mode()
def evaluate(loader):
    model.eval()
    total, count = 0.0, 0
    for x, y in loader:
        x, y = x.to(device), y.to(device)
        loss = loss_fn(model(x).squeeze(1), y)
        total += loss.item() * len(y)
        count += len(y)
    return total / count
```

`train_epoch` calls `model.train()` at its start, so the model is always back in the right mode. If you forget it, dropout stays off after the first evaluation. If you forget `eval()`, the same input gives different answers in each call, or the prediction for one row depends on the other rows in its batch.

### Many epochs and early stopping

```python
best, waited = float("inf"), 0
for epoch in range(200):
    train_loss = train_epoch(train_loader)
    val_loss = evaluate(val_loader)
    print(epoch, round(train_loss, 4), round(val_loss, 4))
    if val_loss < best:
        best, waited = val_loss, 0
        torch.save(model.state_dict(), "best.pt")
    else:
        waited += 1
        if waited == 10:
            break
model.load_state_dict(torch.load("best.pt"))
```

Read the two losses together. If both are high, the model is too small, trained too briefly or has a bug. If the training loss falls while the validation loss rises, the model learns the training rows by heart, which is **overfitting**. Then use more data, random changes of the inputs, dropout or weight decay, or stop earlier. Validation loss may be lower than training loss in early epochs, because dropout is active in training and the training average includes the weaker start of the epoch.

### Tools around the loop

A print is enough at first. For longer work, log to TensorBoard, which draws curves for several runs in one picture: create `SummaryWriter("runs/a")` from `torch.utils.tensorboard`, then call `writer.add_scalar("loss/val", val_loss, epoch)`.

Libraries can also write the loop for you. With **PyTorch Lightning** you subclass `LightningModule`, put the forward pass and loss into `training_step` and `validation_step`, and return the optimizer from `configure_optimizers`. A `Trainer` then runs the epochs and handles devices, mixed precision, several GPUs, checkpoints and logging. This removes repeated code in larger projects. Learn the plain loop first, because you must know it to find errors in either form.

### Exercise

A colleague's loop runs `loss.backward()`, then `optimizer.zero_grad()`, then `optimizer.step()`. The loss does not move. Why?

### Solution

`zero_grad` deletes the gradients that `backward` has just computed. The optimizer then finds no gradient and changes nothing. The order must be backward, step, and then zero, or zero, backward, step.

### Key points

- The step is: clear gradients, forward, loss, backward, optimizer step.
- `train()` and `eval()` switch dropout and batch normalization; they do not control gradients.
- Evaluate with `eval()` and `inference_mode()` together, then go back to `train()`.
- Weight the mean loss by batch size, and keep the weights with the best validation loss.

### Questions

Question: Name the steps of a training iteration and say what each does.
Answer: Move the batch to the device, clear the old gradients, run the model, compute the loss, call backward to fill the gradients, and call the optimizer to change the weights. Around it, I log the loss and evaluate on validation data after each epoch.

Question: What is the difference between model.eval() and torch.no_grad()?
Answer: `eval()` changes how layers such as dropout and batch normalization behave. `no_grad()` stops the recording of the graph, which saves memory and time. They are independent, and evaluation needs both.

Question: Validation accuracy changes every time you run it on the same model and data. Why?
Answer: Most likely the model is still in training mode, so dropout drops random values, or batch normalization depends on how rows are grouped. Call `model.eval()` first. Another cause would be random changes in the validation data pipeline.

Question: The training loss keeps falling, and the validation loss has been rising for ten epochs. What do you do?
Answer: The model overfits. I go back to the weights with the best validation loss, and then try more data or random changes of the input, stronger weight decay or dropout, or a smaller model. Early stopping would have ended the run on its own.

## Optimizers from SGD to AdamW
The gradient says which way is downhill for each weight. The **optimizer** decides how far to go. The choice changes how fast training is and whether it works at all, and interviewers like to ask how the common ones differ.

### Four update rules

**SGD** subtracts the gradient times the **learning rate**. If the loss surface is steep in one direction and flat in another, a rate that is safe for the steep one is too slow for the flat one.

**Momentum** keeps a running sum of past gradients and moves along that. Steps that point the same way add up, and steps that jump back and forth cancel out.

**Adam** keeps two running averages for each weight: `m` of the gradient and `v` of its square. The step is `lr * m / (sqrt(v) + eps)`. Dividing by the typical size of the gradient gives each weight its own step size, so weights with rare or small gradients still move. At the start both averages are close to zero, so they are corrected by dividing by `1 - beta**t`.

**AdamW** is Adam with a better kind of weight decay, explained below. It is the usual first choice for transformers and a good default elsewhere.

```python
import numpy as np


def grad(w):                        # loss = 0.5 * (100 * a**2 + b**2)
    return np.array([100.0, 1.0]) * w


def run(name, lr, steps=100):
    w, m, v = np.array([1.0, 1.0]), np.zeros(2), np.zeros(2)
    for t in range(1, steps + 1):
        g = grad(w)
        if name == "sgd":
            w = w - lr * g
        elif name == "momentum":
            m = 0.9 * m + g
            w = w - lr * m
        else:
            m = 0.9 * m + 0.1 * g
            v = 0.999 * v + 0.001 * g**2
            m_hat, v_hat = m / (1 - 0.9**t), v / (1 - 0.999**t)
            w = w - lr * m_hat / (np.sqrt(v_hat) + 1e-8)
    return [f"{x:.4f}" for x in np.abs(w)]


for name, lr in [("sgd", 0.01), ("sgd", 0.021), ("momentum", 0.01), ("adam", 0.05)]:
    print(name, lr, run(name, lr))
```

Output:
```text
sgd 0.01 ['0.0000', '0.3660']
sgd 0.021 ['13780.6123', '0.1197']
momentum 0.01 ['0.0014', '0.0026']
adam 0.05 ['0.0042', '0.0042']
```

The best point is 0 for both weights. With plain SGD at 0.01 the steep weight is done, while the flat one is still far away. With a rate just above 0.02, the steep weight explodes. Momentum brings the flat weight closer at the same rate. Adam moves both weights at a similar speed, although one gradient is a hundred times larger.

### In PyTorch

```python
import torch

sgd = torch.optim.SGD(model.parameters(), lr=0.1, momentum=0.9, weight_decay=1e-4)
adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=0.01)
```

SGD with momentum is still common for training image networks from zero, where it can generalize a little better after careful tuning. AdamW reaches a good result with less tuning. It costs memory: two extra numbers for each weight.

### Weight decay

**Weight decay** pulls every weight a little toward zero in each step, which limits overfitting. With SGD this is equal to adding the squared weights to the loss. With Adam it is not. If the penalty is part of the gradient, it is divided by `sqrt(v)` too, so weights with large gradients are decayed less. AdamW applies the decay directly to the weight, separate from the gradient. That is the whole difference between Adam with `weight_decay` and AdamW.

Bias terms and normalization weights are usually left out of the decay. **Parameter groups** allow different settings for different weights:

```python
decay, plain = [], []
for name, p in model.named_parameters():
    (decay if p.ndim >= 2 else plain).append(p)

optimizer = torch.optim.AdamW(
    [
        {"params": decay, "weight_decay": 0.05},
        {"params": plain, "weight_decay": 0.0},
    ],
    lr=3e-4,
)
```

Groups are also used to give new layers a higher learning rate than pretrained ones.

### Choose the learning rate

It is the most important setting. Too high: the loss jumps, rises or becomes NaN. Too low: it falls painfully slowly. Try values that differ by a factor of three to ten, for example 1e-4, 3e-4, 1e-3 and 3e-3, for a few hundred steps each, and take the largest one that still falls smoothly. When you make the batch larger, a larger rate is often possible, because the gradient is less noisy.

### Exercise

You load pretrained weights in `model.body` and add a new layer `model.head`. Write an AdamW optimizer that trains the head with a rate of 1e-3 and the body with 1e-5.

### Solution

```python
optimizer = torch.optim.AdamW(
    [
        {"params": model.head.parameters(), "lr": 1e-3},
        {"params": model.body.parameters(), "lr": 1e-5},
    ]
)
```

The body already works well, so small steps keep what it knows. The head starts from random weights and needs to move faster.

### Key points

- Momentum smooths the direction, Adam also gives each weight its own step size.
- Adam corrects its running averages at the start, because they begin at zero.
- AdamW applies weight decay directly to the weights and not through the gradient.
- Leave biases and normalization weights out of the decay with parameter groups.
- The learning rate is the first thing to tune.

### Questions

Question: Explain Adam to someone who knows SGD.
Answer: SGD uses one step size for all weights. Adam keeps a running average of each gradient, like momentum, and a running average of its square. It divides the first by the root of the second, so each weight gets a step that fits the size of its own gradients. A correction makes up for averages that start at zero.

Question: What is the difference between Adam with weight_decay and AdamW?
Answer: In Adam the decay is added to the gradient, so it is scaled by the adaptive part and acts unevenly. AdamW subtracts the decay from the weight directly, so each weight shrinks by the same share. This regularizes in a more predictable way.

Question: The loss becomes NaN after a few steps. Which optimizer setting do you look at first?
Answer: The learning rate, because steps that are too large make weights and scores explode. I would lower it by a factor of ten, and add warmup and gradient clipping. If it still happens, I check the inputs for NaN and the loss for a log or a division by zero.

Question: How much extra memory does Adam need compared with plain SGD?
Answer: Two values per weight, the averages of the gradient and of its square. For `float32` weights this is eight more bytes for each weight. SGD with momentum needs one extra value, plain SGD none.

## Learning rate schedules and gradient clipping
A learning rate that is right in the middle of training is often too high at the start, when the weights are random, and too high at the end, when small steps are needed to settle. A **schedule** changes the rate over time.

### Common schedules

| Schedule | Behavior | Typical use |
|---|---|---|
| Constant | never changes | first experiments |
| Step | multiplied by 0.1 at chosen epochs | classic image training |
| Cosine | falls slowly, then fast, then slowly to near 0 | general, transformers |
| Warmup then cosine | rises from near 0 first, then falls | transformers, large batches |
| One cycle | up and down once, for a fixed number of steps | short training runs |
| Reduce on plateau | falls when validation stops improving | unknown training length |

**Warmup** is needed because the first gradients are large and random, and the averages inside Adam are based on very few steps. Full-size steps in this phase can push the weights into a bad region from which training does not recover.

```python
import math


def rate(step, top=3e-4, warmup=100, total=1000):
    if step < warmup:
        return top * (step + 1) / warmup
    done = (step - warmup) / (total - warmup)
    return top * 0.5 * (1 + math.cos(math.pi * done))


for step in (0, 49, 99, 100, 325, 550, 775, 1000):
    print(step, f"{rate(step):.2e}")
```

Output:
```text
0 3.00e-06
49 1.50e-04
99 3.00e-04
100 3.00e-04
325 2.56e-04
550 1.50e-04
775 4.39e-05
1000 0.00e+00
```

### In PyTorch

A scheduler wraps the optimizer and changes its `lr`. Call `scheduler.step()` after `optimizer.step()`.

```python
import torch

total_steps = epochs * len(train_loader)
warmup = torch.optim.lr_scheduler.LinearLR(
    optimizer, start_factor=0.01, total_iters=500
)
cosine = torch.optim.lr_scheduler.CosineAnnealingLR(
    optimizer, T_max=total_steps - 500
)
scheduler = torch.optim.lr_scheduler.SequentialLR(
    optimizer, [warmup, cosine], milestones=[500]
)

for x, y in train_loader:
    loss = training_step(x, y)      # forward and backward
    optimizer.step()
    optimizer.zero_grad()
    scheduler.step()                # once per batch here
```

The most common bug is counting in the wrong unit. If `T_max` is given in steps but `scheduler.step()` runs once per epoch, the rate almost never falls. If it is given in epochs and called per batch, the rate reaches zero in the first epoch and then rises again, because the cosine repeats. Print `scheduler.get_last_lr()[0]` or plot the whole curve before a long run.

`ReduceLROnPlateau` is different: it needs the value to watch, `scheduler.step(val_loss)`, once per evaluation.

### Clip gradients

Sometimes one batch gives a huge gradient, because of an outlier or a long sequence. One such step can ruin the model. **Gradient clipping** limits the size of the whole gradient. Compute the length of all gradients together, and if it is above a limit, scale all of them down by the same factor.

```python
import numpy as np


def clip(grads, limit):
    size = np.sqrt(sum((g**2).sum() for g in grads))
    factor = min(1.0, limit / (size + 1e-6))
    return [g * factor for g in grads], float(size)


grads = [np.array([3.0, 4.0]), np.array([12.0])]
clipped, size = clip(grads, limit=1.0)
print("size before:", size)
print([g.round(3).tolist() for g in clipped])
```

Output:
```text
size before: 13.0
[[0.231, 0.308], [0.923]]
```

The direction stays the same and only the length changes. In PyTorch it is one line between `backward` and `step`:

```python
size = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
```

It returns the size before clipping. Log this number: a steady rise warns you before the loss explodes, and a value near zero says that nothing is learned. A limit of 1.0 is common for transformers. If the size is above the limit in every step, clipping has become your real learning rate, so lower the rate or raise the limit.

### Schedules with accumulation

When you add up gradients over four batches, one update happens every four batches. Clip and step the scheduler only at the update, and count `total_steps` in updates.

### Exercise

You train for 5 epochs with 2,000 batches each and accumulate gradients over 4 batches. You want warmup for 4 percent of the training. What are the total number of updates and the number of warmup updates?

### Solution

There are `5 * 2000 / 4 = 2500` updates, and 4 percent of them are 100. The scheduler must be stepped 2,500 times, once after each optimizer step. Using 10,000 as the total would leave the rate high at the end, because the run stops after a quarter of the curve.

### Key points

- Warmup protects random weights from large first steps; the later fall lets the model settle.
- Know whether your scheduler counts batches or epochs, and call it accordingly after `optimizer.step()`.
- Clipping by norm scales all gradients together and keeps the direction.
- Log the learning rate and the gradient size next to the loss.

### Questions

Question: Why do transformers usually need learning rate warmup?
Answer: At the start the weights are random and gradients are large and noisy, and Adam's averages rest on only a few steps. Full steps can push the model into a region where it stops learning. A short linear rise gives the statistics time to become reliable.

Question: Where in the training step does gradient clipping go?
Answer: After `backward`, when the gradients exist, and before `optimizer.step`, which uses them. With a gradient scaler for mixed precision, the gradients must be unscaled first, or the limit is compared with the wrong size.

Question: What is the difference between clipping by norm and clipping by value?
Answer: Clipping by norm scales all gradients with one factor, so the direction of the step is kept. Clipping by value cuts each number on its own, which changes the direction. The norm version is the usual choice.

Question: The learning rate in your log goes to zero in the first epoch and then rises. What is wrong?
Answer: The cosine schedule got its length in epochs, but `scheduler.step()` is called for every batch. The length must be the number of updates, or the scheduler must be stepped once per epoch.

## Save, resume and repeat a training run
Training can take hours or weeks. Machines restart, and people ask months later how a model was made. So you need to save weights, continue an interrupted run exactly, and get the same result again as far as possible.

### Save weights, not the object

A **state dict** is a dictionary from names such as `body.0.weight` to tensors. Save this and not the whole model object:

```python
import torch

torch.save(model.state_dict(), "price.pt")

model = HousePrice(n_numbers=5, n_districts=40)     # same code, same sizes
state = torch.load("price.pt", map_location="cpu", weights_only=True)
model.load_state_dict(state)
model.eval()
```

`torch.save(model, path)` stores a reference to your class by its import path. If you rename the file or the class, loading fails. A state dict depends only on names and shapes.

`map_location="cpu"` lets a machine without a GPU open weights that were saved from one. Always call `eval()` before you predict.

> The file format is based on Python's `pickle`, which can run any code while loading. With `weights_only=True`, which is the default since version 2.6, only tensors and simple types are allowed. Never turn it off for a file from someone you do not trust. The `safetensors` format holds only tensors and is a common choice for sharing weights.

### When names do not match

`load_state_dict` is strict: it lists missing and unexpected keys and raises an error. Read the message, it is precise. Typical reasons are a prefix such as `module.` from training on several GPUs, `_orig_mod.` from a compiled model, or a changed last layer. Remove the prefix in the dictionary or save from the inner model. `strict=False` ignores the differences and returns them, so print the result. If you ignore it silently, half of the model may stay random.

### A checkpoint to continue from

Weights alone are not enough to go on. Adam's averages, the schedule and the position in training matter too.

```python
import os

import torch


def save_checkpoint(path, model, optimizer, scheduler, step, best):
    data = {
        "model": model.state_dict(),
        "optimizer": optimizer.state_dict(),
        "scheduler": scheduler.state_dict(),
        "step": step,
        "best": best,
        "rng": torch.get_rng_state(),
    }
    torch.save(data, path + ".tmp")
    os.replace(path + ".tmp", path)
```

The file is written under another name first and then renamed. If the machine stops while writing, the old checkpoint is still complete. To resume, build the objects as usual, call `load_state_dict` on each, and start the loop at `step`. If you leave out the optimizer state, the loss often jumps after a restart, because the running averages start at zero.

Keep the last few checkpoints and the best one, not all of them. A checkpoint with Adam is about three times as large as the weights.

### Repeat a run

```python
import random

import numpy as np
import torch


def set_seed(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)         # CPU and all GPUs
```

A seed fixes the starting weights, the shuffling and the dropout. It does not promise equal numbers everywhere. Some GPU operations add numbers in a varying order, and because rounding depends on the order, the last digits differ. `torch.use_deterministic_algorithms(True)` chooses exact variants where they exist and raises an error where they do not; some CUDA operations also need the environment variable `CUBLAS_WORKSPACE_CONFIG` set to `:4096:8`. This costs speed. Different versions, cards or batch sizes can still give different digits.

So for comparing two ideas, exact equality is the wrong goal. Train each with three to five seeds and compare mean and spread. If the difference between ideas is smaller than the spread between seeds, you have not shown anything.

### Write down what made the model

Save next to the weights: the configuration, the version of the code (the commit), the versions of the packages, an identifier for the data, and the validation scores. Tools for tracking experiments do this for you, but a JSON file is already far better than nothing.

### Exercise

A file was saved from a wrapped model, and its keys look like `module.fc.weight`. Your plain model expects `fc.weight`. Write code that repairs the dictionary.

### Solution

```python
saved = {"module.fc.weight": 1, "module.fc.bias": 2}
fixed = {name.removeprefix("module."): value for name, value in saved.items()}
print(fixed)
```

Output:
```text
{'fc.weight': 1, 'fc.bias': 2}
```

Numbers stand in for tensors here. `removeprefix` changes only names that start with the prefix, so the same line is safe for files without it.

### Key points

- Save the state dict, not the model object, and build the model from code when loading.
- Load only trusted files, keep `weights_only=True`, or use `safetensors`.
- A checkpoint to resume needs the optimizer, the scheduler and the step as well as the weights.
- Seeds make runs similar, not always identical; compare ideas over several seeds.

### Questions

Question: Why is saving the state dict better than saving the whole model?
Answer: The whole model is pickled with a reference to the class and its file path, so refactoring the code breaks it. A state dict holds only named tensors. It can be loaded into any model with the same names and shapes, and it can be checked and loaded safely.

Question: You resume training from a checkpoint and the loss jumps up. What was probably missing?
Answer: The state of the optimizer. Without Adam's running averages, the first steps are badly scaled. The learning rate schedule may also have started again from its beginning. Both must be in the checkpoint.

Question: You set all seeds, and two runs on a GPU still differ slightly. Is that a bug?
Answer: Not necessarily. Some GPU operations add values in a varying order, and floating point addition depends on order. Deterministic algorithms can be switched on at a cost in speed. For decisions I rather compare averages over several seeds.

Question: What is the risk of loading a .pt file from an unknown source?
Answer: The format uses pickle, which can execute code during loading. With `weights_only=True` only tensors and basic types are accepted. For exchange with others, a format that holds only tensors, such as safetensors, is safer.
