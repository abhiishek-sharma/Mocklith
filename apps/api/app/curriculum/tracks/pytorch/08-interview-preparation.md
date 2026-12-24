---
title: Interview preparation
level: advanced
---

## How PyTorch is asked in interviews
PyTorch questions come in three forms: short questions on concepts, reading code that has a bug, and writing a small piece such as a training loop or attention without help. This lesson trains all three.

### The core in twelve sentences

1. A tensor has a shape, a dtype and a device, and all three must fit.
2. Autograd records operations in the forward pass and applies the chain rule backward.
3. `backward()` adds to `.grad`, and `optimizer.step()` changes the weights.
4. Classification losses take logits, not probabilities.
5. `eval()` changes layers, `no_grad()` stops recording.
6. `reshape` keeps reading order, `permute` moves axes.
7. A module registers only parts assigned to `self`, and lists need `ModuleList`.
8. AdamW separates weight decay from the gradient.
9. Attention is `softmax(QK^T / sqrt(d))V`, with cost that grows with the square of the length.
10. Mixed precision runs products in 16 bits and keeps weights in 32.
11. DDP averages gradients; FSDP also splits weights and optimizer state.
12. GPU work is asynchronous, so `.item()` waits and clocks lie.

If you can explain each one with an example, you can answer most first-round questions.

### What does it give?

Cover the right column and answer aloud.

| Code | Result |
|---|---|
| `torch.tensor([1, 2]).dtype` | `torch.int64` |
| `torch.tensor([1, 2]) / 2` | `0.5, 1.0`, a float tensor |
| `torch.rand(4, 1) - torch.rand(4)` | shape `(4, 4)` |
| `torch.rand(2, 3, 4).permute(2, 0, 1).shape` | `(4, 2, 3)` |
| `torch.rand(2, 3, 4).flatten(1).shape` | `(2, 12)` |
| `torch.stack([a, b]).shape` for two `(3, 4)` | `(2, 3, 4)` |
| `nn.Linear(10, 5).weight.shape` | `(5, 10)` |
| `nn.Conv2d(3, 8, 3)(x).shape` for `(1, 3, 28, 28)` | `(1, 8, 26, 26)` |
| `nn.Embedding(100, 16)(ids).shape` for ids `(4, 7)` | `(4, 7, 16)` |
| `x.sum(dim=1, keepdim=True).shape` for `(5, 3)` | `(5, 1)` |

### Find the bugs

This is the most common practical task. The code runs without an error, but the model performs badly. Find five problems before you read on.

```python
model = nn.Sequential(
    nn.Linear(20, 64), nn.ReLU(), nn.Dropout(0.5),
    nn.Linear(64, 3), nn.Softmax(dim=1),
)
optimizer = torch.optim.Adam(model.parameters(), lr=0.1)
loss_fn = nn.CrossEntropyLoss()

for epoch in range(20):
    history = 0
    for x, y in train_loader:
        loss = loss_fn(model(x), y)
        loss.backward()
        optimizer.step()
        history += loss
    correct = 0
    for x, y in test_loader:
        correct += (model(x).argmax(dim=1) == y).sum()
    if correct > best:
        best = correct
        torch.save(model, "best.pt")
```

1. Softmax before `CrossEntropyLoss` applies it twice.
2. `zero_grad()` is missing, so gradients of all batches add up.
3. The evaluation has no `eval()`, so dropout is active, and no `inference_mode`, so graphs are built for nothing.
4. `history += loss` keeps history from every step in memory.
5. The best epoch is chosen on test data, so the reported score is too good. A validation set is needed.

There is more: a rate of 0.1 is very high for Adam, and saving the whole object ties the file to the code. Say the serious ones first, and name the effect of each. That shows more than a list.

### Write it from memory

Practice until you can write these without looking: a Dataset class, a training loop with validation, a module with a skip connection, scaled dot-product attention with a causal mask, and cross entropy from logits. Interviewers often ask for the last two in NumPy, to see that you know what the library hides.

```python
import numpy as np


def layer_norm(x, eps=1e-5):
    mean = x.mean(axis=-1, keepdims=True)
    var = x.var(axis=-1, keepdims=True)
    return (x - mean) / np.sqrt(var + eps)


def dropout(x, p, training, rng):
    if not training or p == 0:
        return x
    keep = rng.random(x.shape) >= p
    return x * keep / (1 - p)


rng = np.random.default_rng(0)
x = np.array([[1.0, 2.0, 3.0], [10.0, 20.0, 30.0]])
print(layer_norm(x).round(3))
many = np.ones(100_000)
print("mean after dropout:", round(float(dropout(many, 0.3, True, rng).mean()), 2))
print("same in eval mode:", bool((dropout(many, 0.3, False, rng) == many).all()))
```

Output:
```text
[[-1.225  0.     1.225]
 [-1.225  0.     1.225]]
mean after dropout: 1.0
same in eval mode: True
```

Two things to say while writing. Layer normalization works on the last axis, so each row is handled alone, and rows that differ only in scale come out equal. Dropout divides by `1 - p` in training, so the average stays the same and nothing must change in eval mode.

### While you code

Say the shape of every tensor as you write it, and put it into a comment. Ask what the input looks like. Mention what you would check first: the first loss, one batch overfitted. Admit what you would look up, such as the exact name of a scheduler. Nobody expects you to know all arguments.

### Exercise

Without running it, say what `w.grad` holds after this code, and why: `w = torch.tensor(2.0, requires_grad=True)`, then twice `(w ** 3).backward()`, then `(w * 5).detach()`.

### Solution

The slope of `w ** 3` is `3 * w ** 2 = 12`. Each call builds a new graph, so the second `backward()` is allowed, and the gradients add up to 24. The last line has no `backward()` and is detached, so it changes nothing.

### Key points

- Be able to explain twelve core facts with an example each.
- In a bug hunt, name the effect of each bug and start with the most serious.
- Practice a training loop, attention, cross entropy, layer normalization and dropout by hand.
- Speak the shapes aloud while you write.

### Questions

Question: Why can the evaluation in a script with dropout give different results in each run?
Answer: Without `model.eval()`, dropout still removes random values during evaluation. After `eval()`, dropout passes its input through unchanged and the results are repeatable.

Question: Why does dropout divide by 1 - p during training?
Answer: A share p of the values is set to zero, so the average would fall. Dividing the rest by 1 - p restores it. Then the next layer sees the same average in training and in prediction, and nothing needs to be scaled at prediction time.

Question: What is wrong with choosing the best epoch by the test score?
Answer: The test set then takes part in a choice, so its score is the best of many tries and too optimistic. The epoch should be chosen on validation data, and the test set is used once at the end.

Question: What is the shape of the weight in nn.Linear(10, 5), and why?
Answer: (5, 10): output size first. The layer computes `x @ weight.T + bias`, which follows the usual way of writing a matrix times a column vector. The bias has the shape (5,).

## Scenario questions with full answers
Senior interviews ask about situations. There is no single right answer. You are judged on the order of your steps, on whether you measure before you act, and on whether you know the costs.

### Scenario 1: loss becomes NaN after two hours

"Your transformer trains well with `float16`, and after 9,000 steps the loss is NaN. What do you do?"

I first look at the logs before the event: gradient size, learning rate, loss scale. A gradient that rises over hundreds of steps points to an unstable model. A sudden jump points to one bad batch. I load the last good checkpoint and run on with the same data order, and check each batch with `isfinite`. If a batch is the cause, I look at it: an empty text gives a softmax over a row that is fully masked, and that is NaN.

If it is instability, I check that clipping is active and comes after `unscale_`, lower the rate or lengthen the warmup, and try `bfloat16`, which has a larger range. To prevent it in future, the loop skips a step when the loss is not finite, counts such steps, and stops with an alarm when there are several in a row.

### Scenario 2: training is too slow

"One epoch takes ten hours on one GPU. It must take two."

I measure before I buy. First, one fixed batch on the GPU against the real loop. Suppose 500 ms against 300 ms: 40 percent of the time is waiting for data. More workers, faster decoding and pinned memory bring me to six hours. Next, mixed precision often gives a large gain on modern cards, say to 3.5 hours, and compile some more. I then have about three hours without new hardware. Two GPUs with DDP bring it below two hours, if the loader keeps up. After each step I compare the validation curve with the old one, because fast and wrong is worthless.

### Scenario 3: great offline, poor online

"The model had 95 percent in tests, and users say it is bad."

I collect real inputs with their predictions and have some of them labeled. Then I ask three questions in order. Is the calculation the same? I run logged inputs through the training code and compare the tensors before the model and the outputs. Is the data the same? I compare distributions: other cameras, languages, lengths, or classes that did not exist in training. Was the test honest? Duplicates or the same customers on both sides make a test too easy.

The first cause is fixed by sharing the preparation code, the second by new training data and monitoring, the third by a new split. For the time until then, I send uncertain cases to a person or return to the earlier version.

### Scenario 4: choose the approach

"We have 2,000 labeled support messages in 12 classes. Design the model."

I start with a simple baseline: word counts with a linear classifier. It trains in seconds and shows how hard the task is. Then I take a small pretrained text encoder, add a linear layer and fine-tune with a small rate, warmup and early stopping. I split by customer and by time, and I report results per class, because some classes will have only 40 examples. If two classes are often mixed up, I read those messages: the labels may be unclear, and better labels help more than a larger model. If the gain over the baseline is small, I would ship the baseline, since it is cheap to run and easy to explain.

### Scenario 5: memory

"The model fits in training but runs out of memory during validation."

This looks odd, because validation should need less. Likely reasons: `inference_mode` is missing, so graphs are kept, all outputs are collected on the GPU in a list, or the validation batch or the inputs are larger, for example full-size pictures and not crops. I check these in that order. Outputs that I need go to the CPU batch by batch, or I only keep counts.

### The pattern behind the answers

- Say what you would look at first, and what each result would tell you.
- Split the system into halves: data or model, preparation or network, one card or many.
- Change one thing at a time and compare on the same validation set.
- Give rough numbers. They show that you have a feeling for the size of effects, and mark them as guesses.
- End with prevention: a test, a log, an alarm.

### Exercise

Answer aloud in about two minutes: "We trained on 1 GPU and got 88 percent. With 8 GPUs and the same script settings we get 84 percent in the same number of epochs. Why, and what do you do?"

### Solution

With the same batch size per card, the total batch is eight times larger, so there are only an eighth of the updates per epoch, and the rate was not adapted. I raise the learning rate step by step with a warmup and check the validation loss, or train more epochs, which still take less time. I also check the setup. Is `set_epoch` called? Is the metric summed over all processes, or measured on one part only? Does batch normalization now work with small batches per card? And I test that one GPU with accumulation over eight batches gives a similar 84 percent. If it does, the cause is the batch size and not a bug in the distributed code.

### Key points

- Measure, split the problem in halves, change one thing, compare.
- For NaN: logs first, then the batch, then precision and rate.
- For speed: data path, precision, compile, and only then more GPUs.
- For poor results in use: compare the input tensors before you blame the model.
- Finish with how you would prevent it.

### Questions

Question: What do you log during a long training run?
Answer: Training and validation loss, the learning rate, the size of the gradients, time per step, waiting time for data, memory use, and the loss scale or skipped steps with float16. In addition, the configuration, the code version and some example outputs. With these I can explain most failures afterwards.

Question: When is a neural network the wrong choice?
Answer: For small tables with mixed columns, boosted trees are usually as good or better, faster to train and easier to explain. Also when a rule solves the problem, when data is very scarce and no pretrained model fits, or when each decision must be explained exactly.

Question: How do you decide between fine-tuning a pretrained model and training from the start?
Answer: Fine-tuning is the default, since it needs less data and time. I train from the start only when the input is very different from anything that pretrained models have seen, when I have a lot of data, or when size limits demand a special small network. I would still compare both on a small budget.

Question: How do you make sure that a refactoring of the training code did not break anything?
Answer: I fix the seed and compare the losses of the first 50 steps with the old version, first on a CPU, where runs are more repeatable. Tests check shapes, gradients and overfitting of one batch. Then I run one short training and compare the validation curve within the usual spread between seeds.
