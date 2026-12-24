---
title: Going further
level: intermediate
---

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

### Key points

- The loss applies softmax itself.

### Questions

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

### Key points

- eval changes how layers such as dropout and batch normalization behave.

### Questions

Question: What is the difference between model.eval() and torch.inference_mode()?
Answer: eval changes how layers such as dropout and batch normalization behave. inference_mode stops the recording of the gradient graph, which saves memory and time. Prediction code usually needs both.
