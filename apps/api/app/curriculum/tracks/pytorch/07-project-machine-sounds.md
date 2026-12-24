---
title: Project, know a machine by its vibration
level: advanced
---

## Project: data, split and a baseline
In this project you build a complete small system. A factory has pumps with a vibration sensor. Each recording has 256 values, about one second. The model must say whether the pump is fine, has a worn bearing or is out of balance. You will create the data, set an honest baseline, train a network and prepare it for use.

### The data

Real recordings would come from files. Here you create them, so that everything can be repeated. Each kind of fault leaves a trace in the signal: an unbalanced pump swings more strongly at the speed of its turning, and a worn bearing adds short clicks at regular distances. Each pump also has its own speed, strength and noise.

```python
import numpy as np

KINDS = ["fine", "bearing", "unbalanced"]


def record(rng, kind, speed, size, noise):
    t = np.arange(256) / 256
    strength = 1.7 * size if kind == "unbalanced" else size
    wave = strength * np.sin(2 * np.pi * (speed * t + rng.random()))
    if kind == "bearing":
        wave[rng.integers(0, 20) :: 20] += 2.0
    return (wave + rng.normal(0, noise, 256)).astype(np.float32)


def make_data(pumps, per_kind, seed=0):
    rng = np.random.default_rng(seed)
    x, y, pump = [], [], []
    for p in range(pumps):
        speed, size = rng.uniform(4, 9), rng.uniform(0.8, 1.3)
        noise = rng.uniform(0.3, 0.9)
        for k, kind in enumerate(KINDS):
            for _ in range(per_kind):
                x.append(record(rng, kind, speed, size, noise))
                y.append(k)
                pump.append(p)
    return np.stack(x), np.array(y), np.array(pump)


x, y, pump = make_data(pumps=30, per_kind=20)
print(x.shape, x.dtype, np.bincount(y))
for k, kind in enumerate(KINDS):
    part = x[y == k]
    print(f"{kind:11} spread {part.std():.2f}  largest {np.abs(part).max():.2f}")
```

Output:
```text
(1800, 256) float32 [600 600 600]
fine        spread 0.97  largest 4.18
bearing     spread 1.06  largest 5.98
unbalanced  spread 1.40  largest 5.29
```

Save this as `data.py`, without the last lines that print. Even with invented data, look at the numbers first. The kinds differ in spread and in extremes, so a simple method may already do well.

### Split by pump

There are 60 recordings of each pump. If recordings of one pump were in both training and test, the model could learn the pump and not the fault. The question is "does it work for a pump it has never heard?", so whole pumps go to one side:

- pumps 0 to 19 for training
- pumps 20 to 24 for validation, to choose settings
- pumps 25 to 29 for the final test, used once

### A baseline without a network

Compute three simple numbers per recording: spread, largest value and the share of extreme values. For each kind, take the average of these numbers over the training data. A new recording gets the kind whose average is nearest. This is called a nearest centroid classifier.

```python
from data import KINDS, make_data
import numpy as np


def features(x):
    spread = x.std(axis=1)
    peak = np.abs(x).max(axis=1)
    return np.stack([spread, peak, peak / spread], axis=1)


x, y, pump = make_data(pumps=30, per_kind=20)
train, val = pump < 20, (pump >= 20) & (pump < 25)
f = features(x)
mean, scale = f[train].mean(axis=0), f[train].std(axis=0)
f = (f - mean) / scale
centers = np.stack([f[train & (y == k)].mean(axis=0) for k in range(3)])
distance = ((f[:, None] - centers) ** 2).sum(axis=2)
right = distance.argmin(axis=1) == y
print("training", right[train].mean(), "validation", right[val].mean())
```

This prints about 0.85 for the training pumps and 0.83 for the validation pumps. Now you know what a network must beat. Guessing would give 0.33. The unbalanced pumps are all found, but more than a third of the fine recordings in the validation part are called faulty: strong noise looks like clicks to these three numbers. A network can learn that real clicks come at regular distances.

### Wrap it for PyTorch

A one-dimensional convolution expects the shape `(N, channels, length)`, so each recording gets a channel axis. Divide by one fixed number for all recordings, the spread of the training data. Dividing each recording by its own spread would remove the strength, which is exactly what tells an unbalanced pump.

```python
import torch
from torch.utils.data import DataLoader, TensorDataset

from data import make_data


def make_loaders(batch_size=64, seed=0):
    x, y, pump = make_data(pumps=30, per_kind=20, seed=seed)
    scale = float(x[pump < 20].std())
    parts = {
        "train": pump < 20,
        "val": (pump >= 20) & (pump < 25),
        "test": pump >= 25,
    }
    loaders = {}
    for name, rows in parts.items():
        inputs = torch.from_numpy(x[rows]).unsqueeze(1) / scale
        labels = torch.from_numpy(y[rows])
        loaders[name] = DataLoader(
            TensorDataset(inputs, labels), batch_size, shuffle=name == "train"
        )
    return loaders, scale
```

The function returns `scale`, because it must be saved with the model. Prediction later needs the same number.

### Exercise

What would happen to the validation score if you split the 1,800 recordings at random? Would the model in use be better or worse?

### Solution

The score would probably rise, because each pump of the validation part would also be in training, with its own speed and noise. The model in use would not be better at all. It meets new pumps, so the random split only hides how well it does on them. The higher number would be an error of measurement.

### Key points

- Look at simple statistics for each class before you build a network.
- Split by the thing that will be new in use, here the pump.
- A cheap baseline tells you whether the network is worth its cost.
- Fixed numbers from preparation belong to the model and must be saved with it.

### Questions

Question: Why did you build a baseline with three hand-made features?
Answer: It shows how hard the task is and gives a number that the network must beat. It takes minutes, is easy to explain, and sometimes it is good enough. If a network scores below it, I know that something is wrong with the network.

Question: How do you split data when there are many recordings of each machine?
Answer: By machine, so that all recordings of one machine are in the same part. Otherwise the model can recognize the machine, and the test score is too good. The split should copy the situation in use, where new machines appear.

Question: Why not normalize each recording by its own spread?
Answer: The strength of the signal carries information about the fault, and dividing by the own spread removes it. A fixed scale from the training data keeps it. In other tasks, such as speech at different volume, removing the strength can be right.

## Project: model, training script, tests and delivery
Now you build the network, a training script that can be repeated, tests that run in seconds, and a function for use. The files are `data.py` and `loaders.py` from the last lesson, and `model.py`, `train.py`, `test_model.py` and `predict.py`.

### The model

Clicks are short local events that may come at any time, so a one-dimensional convolution fits. Three blocks shorten the signal, and at the end the average and the maximum over time are joined. The maximum keeps rare events that an average would hide.

```python
import torch
from torch import nn


def block(c_in, c_out, kernel):
    return nn.Sequential(
        nn.Conv1d(c_in, c_out, kernel, stride=2, padding=kernel // 2, bias=False),
        nn.BatchNorm1d(c_out),
        nn.ReLU(),
    )


class PumpNet(nn.Module):
    def __init__(self, width=16, classes=3, dropout=0.2):
        super().__init__()
        self.body = nn.Sequential(
            block(1, width, 9),
            block(width, 2 * width, 9),
            block(2 * width, 4 * width, 5),
        )
        self.head = nn.Sequential(
            nn.Dropout(dropout), nn.Linear(8 * width, classes)
        )

    def forward(self, x):                       # (N, 1, 256)
        h = self.body(x)                        # (N, 4 * width, 32)
        return self.head(torch.cat([h.mean(dim=2), h.amax(dim=2)], dim=1))
```

Check the length by the rule from the lesson on convolutions: 256, 128, 64, 32.

### The training script

All settings stand in one place, and the file that is saved holds everything needed later.

```python
import json
from dataclasses import asdict, dataclass

import torch
from torch import nn

from loaders import make_loaders
from model import PumpNet


@dataclass
class Config:
    width: int = 16
    dropout: float = 0.2
    lr: float = 3e-3
    weight_decay: float = 0.01
    epochs: int = 30
    batch_size: int = 64
    seed: int = 0


@torch.inference_mode()
def evaluate(model, loader, device):
    model.eval()
    table = torch.zeros(3, 3, dtype=torch.long)
    for x, y in loader:
        guess = model(x.to(device)).argmax(dim=1).cpu()
        for truth, g in zip(y, guess):
            table[truth, g] += 1
    return table
```

`evaluate` returns a **confusion matrix**: one row per true kind, one column per guess. From it you get accuracy and also which kinds are mixed up. The training function stands in the same file, below:

```python
def train(cfg):
    torch.manual_seed(cfg.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    loaders, scale = make_loaders(cfg.batch_size)
    model = PumpNet(cfg.width, dropout=cfg.dropout).to(device)
    optimizer = torch.optim.AdamW(
        model.parameters(), lr=cfg.lr, weight_decay=cfg.weight_decay
    )
    steps = cfg.epochs * len(loaders["train"])
    schedule = torch.optim.lr_scheduler.OneCycleLR(
        optimizer, max_lr=cfg.lr, total_steps=steps
    )
    loss_fn, best = nn.CrossEntropyLoss(), 0.0
    for epoch in range(cfg.epochs):
        model.train()
        for x, y in loaders["train"]:
            loss = loss_fn(model(x.to(device)), y.to(device))
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            schedule.step()
        table = evaluate(model, loaders["val"], device)
        score = table.diag().sum().item() / table.sum().item()
        print(json.dumps({"epoch": epoch, "val": round(score, 4)}))
        if score > best:
            best = score
            torch.save(
                {"model": model.state_dict(), "scale": scale,
                 "config": asdict(cfg), "val": score},
                "pump.pt",
            )


if __name__ == "__main__":
    train(Config())
```

For the factory, a worn bearing called "fine" is the expensive mistake, so read that cell of the table first.

### Tests that run in seconds

```python
import torch
from torch import nn

from model import PumpNet


def test_shape_for_any_batch():
    model = PumpNet().eval()
    for n in (1, 7):
        assert model(torch.rand(n, 1, 256)).shape == (n, 3)


def test_every_weight_gets_a_gradient():
    model = PumpNet()
    nn.functional.cross_entropy(
        model(torch.rand(8, 1, 256)), torch.arange(8) % 3
    ).backward()
    assert all(p.grad is not None for p in model.parameters())


def test_can_overfit_one_batch():
    torch.manual_seed(0)
    model = PumpNet(dropout=0.0)
    x, y = torch.randn(12, 1, 256), torch.arange(12) % 3
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-2)
    for _ in range(200):
        loss = nn.functional.cross_entropy(model(x), y)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
    assert loss.item() < 0.1
```

Run them with `pytest`. The last test is the "one batch" check from the lesson on debugging, now kept forever.

### Predict

```python
import torch

from data import KINDS
from model import PumpNet


class Predictor:
    def __init__(self, path="pump.pt"):
        saved = torch.load(path, map_location="cpu", weights_only=True)
        self.scale = saved["scale"]
        self.model = PumpNet(saved["config"]["width"])
        self.model.load_state_dict(saved["model"])
        self.model.eval()

    @torch.inference_mode()
    def __call__(self, values):
        x = torch.as_tensor(values, dtype=torch.float32)
        if x.shape != (256,) or not torch.isfinite(x).all():
            raise ValueError("a recording needs 256 finite numbers")
        p = self.model(x.reshape(1, 1, -1) / self.scale).softmax(dim=1)[0]
        return KINDS[int(p.argmax())], round(p.max().item(), 3)
```

The class owns the preparation, so no caller can forget the scale. It rejects input that the model cannot understand, since a network answers any numbers with some kind.

### Finish

Train with three seeds and note mean and spread of the validation score. Change one setting at a time. At the very end, run the test pumps once and write down that number together with the baseline on the same pumps. In use, log the shares of predicted kinds per week. If "bearing" jumps from 5 to 40 percent, either the pumps or the sensor changed, and someone must look.

### Exercise

The sensor will soon send 512 values and not 256, at the same number of values per second. What in the project must change, and what not?

### Solution

The network itself accepts other lengths, because the mean and the maximum over time remove the axis. The check in `Predictor` and the tests must allow the new length. A longer recording has more clicks and a more stable average, so scores may shift a little. Test it on 512 values before release, and train on crops of both lengths if the results differ.

### Key points

- Keep all settings in one config and save it with the weights and the preparation numbers.
- A confusion matrix shows which mistakes happen, not only how many.
- Tests for shape, gradients and overfitting run on a CPU in seconds.
- The prediction class should own preparation and input checks.
- Use the test set once, and report it next to the baseline.

### Questions

Question: What do you store in the file next to the weights, and why?
Answer: The configuration that builds the model, the numbers used in preparation such as the scale, the class names or their order, and the validation score. Then the model can be rebuilt and used without guessing, and old and new versions can be compared.

Question: Why does the model combine the average and the maximum over time?
Answer: The average describes the general level, such as strong swinging. The maximum keeps short rare events, such as clicks, that would almost vanish in an average. Together they give the last layer both kinds of information, for any length of recording.

Question: Which tests would you write for a model?
Answer: Output shape for different batch sizes, gradients for all weights, the ability to overfit one batch, equal outputs after saving and loading, and rejection of bad input. They use tiny data, so they run in each build.
