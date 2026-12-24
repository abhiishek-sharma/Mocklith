---
title: Gradients, modules and losses
level: basic
---

## How autograd computes gradients
Training means changing millions of weights so that the loss, the number that measures the error, gets smaller. For each weight you need its **gradient**: how much the loss would rise if this weight rose a little. Then you move the weight a small step the other way. Working out these formulas by hand for every model would be slow and full of mistakes. PyTorch does it for you with a part called **autograd**, short for automatic gradients.

### Record forward, walk backward

When a tensor has `requires_grad=True`, PyTorch records every operation on it. Each result remembers the operation that made it and the tensors that went in. Together they form a **graph**, from the weights at the start to the loss at the end. `loss.backward()` walks this graph from the end to the start. At each operation it applies the **chain rule**: the gradient of the input is the gradient of the output times the local slope of the operation.

```python
import torch

w = torch.tensor(3.0, requires_grad=True)
b = torch.tensor(1.0, requires_grad=True)
x, y = 2.0, 10.0

pred = w * x + b            # 7
loss = (pred - y) ** 2      # 9
loss.backward()
print(w.grad, b.grad)       # tensor(-12.) tensor(-6.)
```

Check it by hand. The slope of the square is `2 * (7 - 10) = -6`. For `b` the local slope is 1, so its gradient is -6. For `w` the local slope is `x = 2`, so its gradient is -12. Both are negative: raising either weight would lower the loss.

### Build it yourself

You understand autograd best by writing a tiny one. Each `Value` stores a number, its gradient, its parents and the local slope toward each parent.

```python
class Value:
    def __init__(self, data, parents=()):
        self.data, self.grad = data, 0.0
        self.parents = parents          # pairs of (value, local slope)

    def __add__(self, other):
        return Value(self.data + other.data, [(self, 1.0), (other, 1.0)])

    def __mul__(self, other):
        return Value(
            self.data * other.data, [(self, other.data), (other, self.data)]
        )

    def backward(self):
        order, seen = [], set()

        def visit(node):
            if id(node) not in seen:
                seen.add(id(node))
                for parent, _ in node.parents:
                    visit(parent)
                order.append(node)

        visit(self)
        self.grad = 1.0
        for node in reversed(order):
            for parent, slope in node.parents:
                parent.grad += slope * node.grad


w, x, b, minus_y = Value(3.0), Value(2.0), Value(1.0), Value(-10.0)
error = w * x + b + minus_y
loss = error * error
loss.backward()
print(loss.data, w.grad, b.grad)
```

Output:
```text
9.0 -12.0 -6.0
```

The numbers match PyTorch. Look at three details, because they explain how the real one behaves.

1. `visit` puts every node after its parents. The backward walk uses the reverse order, so a node passes its gradient on only when all of its own contributions have arrived.
2. The gradient is **added** with `+=`. `error` is used twice in `error * error`, and both paths count.
3. Slopes such as `other.data` are values from the forward pass. This is why training needs much more memory than prediction: intermediate results must be kept until the backward pass.

### The graph lives for one step

PyTorch builds the graph while your code runs, so loops and `if` in Python just work, and the graph may differ from one batch to the next. After `backward()` the stored values are freed. A second `backward()` on the same graph raises "Trying to backward through the graph a second time". That message usually means that you kept a tensor from an earlier step, such as the state of a recurrent network, and need `.detach()` on it.

`backward()` without an argument needs a single number, because "the gradient" is a slope for one output. This is the reason why a loss is averaged over the batch.

### Why backward and not forward?

A model has many weights and one loss. Going backward computes the slope for all weights in one pass that costs a small multiple of the forward pass. Nudging each weight on its own would need one forward pass per weight.

### Exercise

Compute the gradients of `z = a * b + a` for `a = 2` and `b = 5` by hand, then say what PyTorch stores in `a.grad` and `b.grad` after `z.backward()`.

### Solution

`a.grad` is `b + 1 = 6` and `b.grad` is `a = 2`. The value `a` is used in two places: the product gives a slope of 5 and the sum gives a slope of 1. Autograd adds both paths.

### Key points

- Autograd records operations in a graph during the forward pass and applies the chain rule from the loss back to the weights.
- Contributions from several paths are added.
- Intermediate values are kept until `backward()`, which is why training needs more memory than prediction.
- The graph is built anew in each step and freed after `backward()`.

### Questions

Question: Explain in simple words what loss.backward() does.
Answer: It walks the recorded graph of operations from the loss back to the weights. At each operation it multiplies the incoming gradient by the local slope, following the chain rule, and adds the result to the `.grad` of each weight. It does not change the weights; the optimizer does that.

Question: Why does training need much more memory than inference with the same model?
Answer: The backward pass needs intermediate results of the forward pass, so PyTorch keeps them until `backward()`. There are also gradients for each weight, and optimizers such as Adam keep two more numbers per weight. Inference can throw each result away at once.

Question: You see the error "Trying to backward through the graph a second time". What are likely causes?
Answer: The graph of an earlier step was already freed, but a tensor from it is still in use, for example a hidden state or a stored loss. Detach that tensor before the next step. If two losses share a graph, add them and call backward once.

Question: Why is it called a dynamic graph?
Answer: PyTorch builds the graph while the Python code runs, fresh for each forward pass. So normal loops and conditions can change the structure from one input to the next, and you can debug with ordinary tools.

## Control autograd in real code
Knowing how gradients are computed is one half. The other half is telling PyTorch when to record, what to update and when to start from zero. Most silent training bugs are mistakes in one of these three.

### Leaves and results

A tensor that you create with `requires_grad=True` is a **leaf**. Weights are leaves. After `backward()`, only leaves have a `.grad`. For a result in the middle, `.grad` stays `None` unless you call `.retain_grad()` on it before. This saves memory and is enough for training.

### Gradients add up

`backward()` adds to `.grad`. It does not replace it. So each step must start by clearing the gradients:

```python
import torch

w = torch.tensor(3.0, requires_grad=True)
for step in range(3):
    loss = (w * 2 - 10) ** 2
    loss.backward()
    print(w.grad.item())        # -16, -32, -48: old gradients stay
```

In a training loop, `optimizer.zero_grad()` does this for all weights. By default it sets `.grad` to `None`, which saves memory. The adding is useful on purpose too. When a batch of 64 does not fit in memory, run four batches of 16, call `backward()` for each with the loss divided by 4, and make one update at the end. This is **gradient accumulation**.

### Turn recording off

Predicting and updating weights must not be recorded.

```python
import torch

w = torch.tensor([1.0, 2.0], requires_grad=True)
loss = (w**2).sum()
loss.backward()

with torch.no_grad():       # do not record the update
    w -= 0.1 * w.grad       # in place, so that w stays the same leaf
w.grad = None
```

Without `no_grad`, PyTorch raises an error, because an in-place change of a leaf that needs gradients cannot be recorded. If you write `w = w - 0.1 * w.grad` instead, `w` becomes a new tensor and is no longer a leaf.

| Tool | Effect | Use |
|---|---|---|
| `torch.no_grad()` | nothing inside is recorded | updates, simple evaluation |
| `torch.inference_mode()` | the same with fewer checks, a bit faster | prediction only |
| `x.detach()` | a tensor without history, same memory | cut the graph at one place |
| `p.requires_grad_(False)` | this weight gets no gradient | freeze part of a model |

A tensor made in `inference_mode` cannot be used later in a computation that needs gradients. Use `no_grad` when you are not sure.

### The slow memory leak

This loop needs more memory in every step:

```python
total = 0
for x, y in loader:
    loss = loss_fn(model(x), y)
    loss.backward()
    optimizer.step()
    optimizer.zero_grad()
    total += loss               # keeps the history of every loss
```

`total` is a tensor with a history that grows with each step, so none of the graph pieces it refers to can be released. Write `total += loss.item()`, or `loss.detach()` if you do not want to wait for the GPU.

### When a gradient is None or zero

If a weight has `.grad` equal to `None` after `backward()`, it did not take part in the loss: it was not used, was detached, or passed through NumPy or `.item()` on the way. If the gradient exists and is all zero, the path has a slope of zero. `argmax`, rounding and comparisons have no useful slope, so a loss that is built on them cannot train anything.

### Your own backward

Sometimes you know a better backward rule than the recorded one, for example to let gradients pass through rounding. Subclass `torch.autograd.Function`:

```python
import torch


class RoundPassThrough(torch.autograd.Function):
    @staticmethod
    def forward(ctx, x):
        return x.round()

    @staticmethod
    def backward(ctx, grad):
        return grad             # act as if the slope were 1


x = torch.tensor([0.4, 1.6], requires_grad=True)
RoundPassThrough.apply(x).sum().backward()
# x.grad is tensor([1., 1.])
```

`ctx.save_for_backward(...)` stores tensors that the backward rule needs. You can test your rule with `torch.autograd.gradcheck`, which compares it with small nudges in `float64`.

### Exercise

Two networks share data. `teacher(x)` gives targets for `student(x)`, and only the student should learn. The programmer writes `loss = ((student(x) - teacher(x)) ** 2).mean()`. What is wasteful or wrong, and what are two ways to fix it?

### Solution

PyTorch also records the teacher and computes gradients for it. That costs memory and time, and if the teacher's weights are in the optimizer, they change too. Fix it by computing the target inside `with torch.no_grad():`, or with `teacher(x).detach()`. The first is better, because nothing is recorded at all; `detach` throws the history away only after it was made.

### Key points

- `backward()` adds to `.grad`, so clear gradients in every step.
- Only leaves, such as weights, keep a `.grad`.
- Use `no_grad` or `inference_mode` for prediction and `detach` to cut the graph at one place.
- Store losses with `.item()` or `.detach()`, never with their history.
- A gradient of `None` means that the weight is not connected to the loss.

### Questions

Question: What is the difference between detach and no_grad?
Answer: `no_grad` is a context in which no operation is recorded, so no history is ever made. `detach` takes one existing tensor and returns it without history, while the rest of the graph stays intact. Use the first for whole blocks and the second to cut a single connection.

Question: Memory use grows a little in each training step until the program crashes. What do you check first?
Answer: I look for a tensor with history that is stored across steps, most often `total_loss += loss` or a list of outputs. Using `loss.item()` or `loss.detach()` lets the graph be freed. A hidden state that is carried over without `detach` has the same effect.

Question: How can you train with an effective batch size of 256 when only 64 rows fit on the GPU?
Answer: Use gradient accumulation: run four batches of 64, divide each loss by 4, call backward for each, and call `optimizer.step()` and `zero_grad()` only after the fourth. Batch normalization still sees 64 rows at a time, so the result is not exactly the same with such layers.

Question: A weight has grad equal to None after backward. What does that tell you?
Answer: The loss does not depend on it through a recorded path. The layer may be unused in forward, frozen, or the chain was cut by detach, item or a trip through NumPy.

## Write models as modules
You could write a network as loose tensors and functions, but soon you need to move all weights to a GPU, count them, save them and pass them to an optimizer. `nn.Module` is the class that keeps track of them for you.

### Ready-made layers

`torch.nn` holds the common layers. `nn.Linear(4, 16)` stores a weight table and a bias and computes `x @ weight.T + bias`. For a plain chain of layers, `nn.Sequential` is enough:

```python
from torch import nn

model = nn.Sequential(
    nn.Linear(4, 16),
    nn.ReLU(),
    nn.Linear(16, 3),
)
print(sum(p.numel() for p in model.parameters()))   # 131
```

The first layer has `4 * 16 + 16 = 80` numbers and the last `16 * 3 + 3 = 51`. `ReLU` has none. The stored weight has the shape `(16, 4)`, output first, which surprises people who read it.

### Your own module

Write a class with two methods. `__init__` creates the parts, and `forward` says how data flows.

```python
import torch
from torch import nn


class HousePrice(nn.Module):
    def __init__(self, n_numbers, n_districts, hidden=64):
        super().__init__()
        self.district = nn.Embedding(n_districts, 8)
        self.body = nn.Sequential(
            nn.Linear(n_numbers + 8, hidden),
            nn.ReLU(),
            nn.Dropout(0.1),
            nn.Linear(hidden, 1),
        )

    def forward(self, numbers, district):
        x = torch.cat([numbers, self.district(district)], dim=1)
        return self.body(x).squeeze(1)


model = HousePrice(n_numbers=5, n_districts=40)
prices = model(torch.rand(32, 5), torch.randint(0, 40, (32,)))
prices.shape        # torch.Size([32])
```

`super().__init__()` must come first, because it creates the place where parts are registered. `nn.Embedding` is a table with one learned row of 8 numbers per district, and a district number picks its row. Call the model as `model(...)`, not `model.forward(...)`: the call also runs **hooks**, small functions that tools attach to modules.

### What gets registered

When you assign a module or an `nn.Parameter` to `self`, the class notes its name. That is how `parameters()`, `state_dict()` and `to(device)` find everything.

| You write | Trained | Saved and moved |
|---|---|---|
| `self.fc = nn.Linear(...)` | yes | yes |
| `self.scale = nn.Parameter(torch.ones(1))` | yes | yes |
| `self.register_buffer("mean", tensor)` | no | yes |
| `self.mean = tensor` | no | no |
| `self.layers = [nn.Linear(...), ...]` | no | no |

The last two lines are common bugs. A plain Python list hides its layers from the module: they are not trained and stay on the CPU. Use `nn.ModuleList` or `nn.ModuleDict`. For a tensor that belongs to the model but is not trained, such as the mean of the training data, use a **buffer**.

For a module, `model.to(device)` changes the module itself, unlike a tensor. Create the optimizer after moving the model, which is the safe order.

### A layer from the inside

There is no magic in a layer. This is a linear layer with a starting value for the weights:

```python
import math

import torch
from torch import nn


class MyLinear(nn.Module):
    def __init__(self, n_in, n_out):
        super().__init__()
        limit = 1 / math.sqrt(n_in)
        start = torch.empty(n_out, n_in).uniform_(-limit, limit)
        self.weight = nn.Parameter(start)
        self.bias = nn.Parameter(torch.zeros(n_out))

    def forward(self, x):
        return x @ self.weight.T + self.bias
```

The size of the starting weights matters. If they are too large, values grow from layer to layer, and if they are too small, they fade away. A rule such as "divide by the square root of the number of inputs" keeps the spread steady. All weights must not start equal, or all neurons of a layer would get the same gradient and stay copies of each other. The built-in layers choose sensible values, and `nn.init.kaiming_normal_` or `nn.init.xavier_uniform_` with `model.apply(fn)` let you choose others.

### Exercise

The model below trains, but its error stays high and `sum(p.numel() for p in model.parameters())` gives a small number. Find the bug and fix it.

```python
from torch import nn


class Deep(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = [nn.Linear(32, 32) for _ in range(6)]
        self.out = nn.Linear(32, 1)

    def forward(self, x):
        for layer in self.layers:
            x = layer(x).relu()
        return self.out(x)
```

### Solution

The six layers are in a plain list, so the module does not know them. Only the 33 numbers of `out` are trained. Change the line to `self.layers = nn.ModuleList(nn.Linear(32, 32) for _ in range(6))`. Now all `6 * (32 * 32 + 32) + 33 = 6369` numbers are registered. On a GPU the bug would show at once as a device error, because the hidden layers would stay on the CPU.

### Key points

- `__init__` creates the parts, `forward` connects them, and you call the model like a function.
- Only modules, parameters and buffers assigned to `self` are registered.
- Use `ModuleList` for lists of layers and `register_buffer` for fixed tensors that belong to the model.
- Starting weights must be different from each other and scaled to the number of inputs.

### Questions

Question: Why do you call model(x) and not model.forward(x)?
Answer: Calling the module runs `forward` and also any hooks that are registered, which profilers, wrappers and other tools rely on. A direct call to `forward` skips them.

Question: What is the difference between a parameter and a buffer?
Answer: A parameter is trained: it gets gradients and is returned by `parameters()`. A buffer is state that is not trained, such as running means in batch normalization. Both are saved in the state dict and move with the model.

Question: Why must weights not all start at zero?
Answer: Then all neurons in a layer compute the same thing and get the same gradient, so they stay identical forever. Small random values break this symmetry. A bias may start at zero.

Question: When do you write your own module and not use nn.Sequential?
Answer: As soon as data does not flow in one straight line: several inputs or outputs, skip connections, layers that are used twice, or conditions. For a plain chain, Sequential is shorter and clear.

## Pick the loss that fits the output
The last layer and the loss must fit together. If they do not, PyTorch often says nothing and the model just learns badly. This lesson gives the pairs that belong together and shows what each loss computes.

### The pairs

| Task | Last layer gives | Loss | Targets |
|---|---|---|---|
| One number | `(N,)`, no activation | `nn.MSELoss` or `nn.L1Loss` | `(N,)` float |
| One of C classes | `(N, C)` logits | `nn.CrossEntropyLoss` | `(N,)` int64 |
| Yes or no | `(N,)` logits | `nn.BCEWithLogitsLoss` | `(N,)` float |
| Several labels at once | `(N, C)` logits | `nn.BCEWithLogitsLoss` | `(N, C)` float |
| A class for every word | `(N, C, T)` logits | `nn.CrossEntropyLoss` | `(N, T)` int64 |

**Logits** are raw scores that may be any number. **Softmax** turns the scores of one row into shares that sum to 1. **Sigmoid** turns one score into a number between 0 and 1. Both losses for classes contain this step. So the model must return logits, without softmax or sigmoid at the end.

### Why the step is inside the loss

Computing a probability first and its logarithm later is not safe with rounded numbers. A score of 1000 overflows `exp`, and a probability that was rounded to 0 has the logarithm minus infinity. The loss joins both steps in a stable formula: it subtracts the largest score before `exp`.

```python
import numpy as np


def cross_entropy(logits, labels):
    shifted = logits - logits.max(axis=1, keepdims=True)
    log_sum = np.log(np.exp(shifted).sum(axis=1, keepdims=True))
    log_p = shifted - log_sum
    return float(-log_p[np.arange(len(labels)), labels].mean())


labels = np.array([0, 1])
print(round(cross_entropy(np.array([[2.0, 0.0, 0.0], [0.0, 1.0, 0.0]]), labels), 4))
print(round(cross_entropy(np.zeros((2, 3)), labels), 4), round(float(np.log(3)), 4))
print(cross_entropy(np.array([[1000.0, 0.0, 0.0], [900.0, 0.0, 0.0]]), labels))
```

Output:
```text
0.3955
1.0986 1.0986
450.0
```

The last line shows that a score of 1000 causes no overflow: the first row is right and costs nothing, the second is badly wrong and costs 900, so the mean is 450. The second line is worth remembering. A model that knows nothing gives equal scores, and its loss is `log(C)`: 1.0986 for 3 classes, 2.3026 for 10 classes. If a new classifier starts far above this value, its first weights or its labels are wrong.

If you add softmax anyway, it is applied twice. The scores then lie between 0 and 1, so the second softmax can never give a class much more than its fair share. The loss cannot fall below a floor, and learning is slow.

### Details that matter at work

- **`ignore_index`**: `CrossEntropyLoss(ignore_index=0)` skips positions with that label. You need it for padding in text. The default value to ignore is -100.
- **`weight` and `pos_weight`**: give rare classes more influence. `BCEWithLogitsLoss(pos_weight=torch.tensor([9.0]))` makes each positive count nine times, a usual start when one row in ten is positive.
- **`label_smoothing=0.1`**: spreads a small part of the target over the other classes, so the model does not push its scores to extremes.
- **`reduction`**: `"mean"` is the default, `"sum"` adds, and `"none"` returns one loss per item, which you need for masks, for your own weights or to find the worst examples.
- **`nn.SmoothL1Loss` and `nn.HuberLoss`**: squared for small errors and linear for large ones, so a few extreme targets do not dominate.

For text, model output often has the shape `(N, T, C)`, but the loss wants the classes on axis 1. The usual solution joins batch and time: `loss_fn(logits.reshape(-1, C), targets.reshape(-1))`.

### From logits to answers

For one of several classes, `logits.argmax(dim=1)` is the predicted class, and no softmax is needed because it does not change the order. Use `logits.softmax(dim=1)` only when you want to show probabilities. For yes or no, `logits > 0` is the same as `sigmoid(logits) > 0.5`.

### Exercise

A model labels a film with any number of 12 genres. Which shapes, which loss and which target type do you use? What does the loss of a model that knows nothing look like?

### Solution

The model returns logits of shape `(N, 12)`, the targets are a `(N, 12)` float table of 0 and 1, and the loss is `BCEWithLogitsLoss`. Each genre is its own yes or no question. Softmax would be wrong, because it forces the genres to compete. With all logits at 0 each probability is 0.5, so the loss starts at `log(2)`, about 0.693.

### Key points

- Classification losses take logits; do not add softmax or sigmoid to the model.
- `CrossEntropyLoss` wants `int64` class numbers, `BCEWithLogitsLoss` wants floats of the same shape as the logits.
- An untrained classifier with C classes should start near `log(C)`.
- Use `ignore_index` for padding and `pos_weight` or `weight` for rare classes.

### Questions

Question: What happens if you put softmax before CrossEntropyLoss?
Answer: Softmax is applied twice. The scores are squeezed into the range 0 to 1, so the loss cannot get close to zero and gradients are small. No error appears, the model just learns slowly and poorly.

Question: Why use BCEWithLogitsLoss and not a sigmoid followed by BCELoss?
Answer: The combined version uses a formula that stays exact for large scores. With separate steps, the sigmoid can round to exactly 0 or 1, and the logarithm then causes extreme values or a loss of information.

Question: Your ten-class model starts with a loss of 35. Is that a problem?
Answer: Yes. Equal scores would give log(10), about 2.3. A start of 35 means very large scores, usually from badly scaled inputs or starting weights. I would check the input range and the last layer before training.

Question: How do you choose between CrossEntropyLoss and BCEWithLogitsLoss?
Answer: Cross entropy is for exactly one correct class, because softmax makes the classes compete. BCE with logits treats each output as its own yes or no question, so it fits labels that can be true together, and a single yes or no output.
