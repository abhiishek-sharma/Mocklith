---
title: Networks for pictures and sequences
level: intermediate
---

## Convolutional networks for pictures
A picture of 224 by 224 pixels with 3 colors has 150,528 numbers. A linear layer with 1,000 neurons on top would need 150 million weights, and it would have to learn an edge separately for each place in the picture. A **convolution** solves both problems. It slides a small table of weights, the **kernel**, over the picture and uses the same weights at every place.

### What one kernel does

At each position the kernel is multiplied with the pixels below it, and the products are added.

```python
import numpy as np


def conv2d(picture, kernel):
    k = len(kernel)
    rows, cols = picture.shape[0] - k + 1, picture.shape[1] - k + 1
    out = np.zeros((rows, cols), dtype=int)
    for r in range(rows):
        for c in range(cols):
            out[r, c] = (picture[r : r + k, c : c + k] * kernel).sum()
    return out


picture = np.zeros((5, 6), dtype=int)
picture[:, 3:] = 9                                  # dark left, bright right
edge = np.array([[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]])
print(conv2d(picture, edge))
```

Output:
```text
[[ 0 27 27  0]
 [ 0 27 27  0]
 [ 0 27 27  0]]
```

The result is large where dark meets bright and zero elsewhere, so this kernel finds vertical edges. In a network the kernel values are learned. `nn.Conv2d(3, 32, kernel_size=3)` has 32 kernels, each covering all 3 input colors, and gives 32 output pictures, called **channels** or feature maps. Its size is `3 * 32 * 3 * 3 + 32 = 896` weights, for a picture of any size.

### Sizes

The input has the shape `(N, C, H, W)`: batch, channels, height, width. The output height is

`(H + 2 * padding - kernel) // stride + 1`

| Setting | 32 becomes |
|---|---|
| kernel 3 | 30 |
| kernel 3, padding 1 | 32 |
| kernel 3, padding 1, stride 2 | 16 |
| kernel 1 | 32 |
| `MaxPool2d(2)` | 16 |

**Padding** adds zeros around the edge. **Stride** is the step of the slide. A kernel of size 1 mixes channels without looking at neighbors, which is a cheap way to change their number.

### Stack them

Early layers see edges, later layers see corners, textures and parts, because each layer looks at results of the one before. The area of the picture that can influence one output value is its **receptive field**. Two layers of size 3 see 5 by 5 pixels with fewer weights than one layer of size 5. Making the maps smaller lets it grow quickly.

```python
import torch
from torch import nn


def block(c_in, c_out, stride=1):
    return nn.Sequential(
        nn.Conv2d(c_in, c_out, 3, stride=stride, padding=1, bias=False),
        nn.BatchNorm2d(c_out),
        nn.ReLU(inplace=True),
    )


model = nn.Sequential(
    block(3, 32),
    block(32, 64, stride=2),        # 32 x 32 becomes 16 x 16
    block(64, 128, stride=2),       # 8 x 8
    nn.AdaptiveAvgPool2d(1),        # one number per channel
    nn.Flatten(),
    nn.Linear(128, 10),
)
model(torch.rand(4, 3, 32, 32)).shape       # torch.Size([4, 10])
```

`AdaptiveAvgPool2d(1)` averages each map to one number, so the model accepts pictures of other sizes too. Without it you must compute the input size of the linear layer, and a wrong size gives the error "mat1 and mat2 shapes cannot be multiplied".

### Batch normalization

**Batch normalization** shifts and scales each channel to mean 0 and spread 1, computed over the batch and all pixels, and then applies a learned scale and shift. Training becomes faster and less sensitive to the learning rate. It has its own shift, so the convolution before it needs no bias. It keeps running averages for prediction, which is why `eval()` matters so much. With very small batches these statistics are poor. Then use `nn.GroupNorm`, which looks at one example only.

### Skip connections

Very deep plain networks train worse than shallow ones, even on the training data, because each layer must pass everything on. A **residual block** computes `x + f(x)`. If the block has nothing to add, `f` can stay near zero. In the backward pass, the plain `x` gives the gradient a direct way to earlier layers.

```python
class Residual(nn.Module):
    def __init__(self, channels):
        super().__init__()
        self.f = nn.Sequential(
            block(channels, channels),
            nn.Conv2d(channels, channels, 3, padding=1, bias=False),
            nn.BatchNorm2d(channels),
        )

    def forward(self, x):
        return torch.relu(x + self.f(x))
```

If the number of channels or the size changes, `x` passes through a convolution of size 1 first, so that the shapes match.

### Exercise

Compute the output shape for an input of `(8, 3, 64, 64)` after `Conv2d(3, 16, 5, stride=2, padding=2)` and then `MaxPool2d(2)`. How many weights does the convolution have?

### Solution

```python
size = (64 + 2 * 2 - 5) // 2 + 1
print("after conv:", size, "after pool:", size // 2)
print("weights:", 3 * 16 * 5 * 5 + 16)
```

Output:
```text
after conv: 32 after pool: 16
weights: 1216
```

The final shape is `(8, 16, 16, 16)`. Pooling has no weights.

### Key points

- A convolution reuses a small kernel everywhere, so it needs few weights and finds a pattern at any place.
- Output size: `(H + 2 * padding - kernel) // stride + 1`.
- Batch normalization steadies training, needs good batch sizes and depends on `eval()`.
- Skip connections give gradients a direct path and make deep networks trainable.

### Questions

Question: Why use a convolution and not a linear layer for pictures?
Answer: A convolution looks at small neighborhoods and shares its weights across all positions. So it needs far fewer weights and recognizes a pattern wherever it appears. A linear layer would need a weight for each pixel and learn each position separately.

Question: What problem do residual connections solve?
Answer: Deep plain networks are hard to optimize, and their training error can rise with depth. With `x + f(x)` a block only learns a change to its input, and gradients flow through the addition directly to earlier layers.

Question: How many parameters has a Conv2d layer with 64 input channels, 128 output channels and kernel size 3, without bias?
Answer: 64 * 128 * 3 * 3 = 73,728. The size of the picture does not matter.

Question: Predictions of a CNN are good for a batch of 64 but poor for single pictures. What is the cause?
Answer: The model is probably still in training mode, so batch normalization computes its mean and spread from the single picture. `model.eval()` makes it use the stored running averages.

## Transfer learning and image augmentation
Training a good image network from zero needs very many labeled pictures. You usually have a few hundred. **Transfer learning** starts from a model that was trained on a large collection. Its first layers already find edges, textures and shapes, and these are useful for almost any photo. You only replace the end and teach it your classes.

### Load and replace the head

The package `torchvision` holds pretrained models with the exact preparation of the pictures that belongs to them.

```python
import torch
from torch import nn
from torchvision import models

weights = models.ResNet18_Weights.DEFAULT
model = models.resnet18(weights=weights)
prepare = weights.transforms()              # resize, crop, normalize

for p in model.parameters():
    p.requires_grad_(False)                 # freeze everything
model.fc = nn.Linear(model.fc.in_features, 5)   # new layer, trainable

optimizer = torch.optim.AdamW(model.fc.parameters(), lr=1e-3)
```

`model.fc` is the last layer of this network. Other models use another name, such as `classifier` or `head`, so `print(model)` first. The new layer has `requires_grad=True`, because it was created after the freezing.

Using `prepare` matters. The network expects colors with a certain mean and spread. If you scale them in another way, nothing fails, but accuracy drops.

### Three ways to train

| Way | When |
|---|---|
| Train only the new layer | few pictures, similar to common photos |
| Train the new layer first, then all with a small rate | the usual way with some thousand pictures |
| Train everything from the start | much data, or very different pictures |

The second way is called **fine-tuning**. Use a rate for the old layers that is 10 to 100 times smaller than for a fresh layer, or large steps from the random head will damage what the body knows. Unfreezing is the same loop with `requires_grad_(True)` and an optimizer that includes the body.

There is a trap with frozen layers. Batch normalization updates its running averages in training mode, even when its weights are frozen. For small datasets keep these layers in eval mode: call `model.train()`, and then `.eval()` on every module that is a `nn.BatchNorm2d`.

If the body is frozen, you can also run it once over all pictures, store its outputs, and train the small head on the stored numbers. This takes seconds per epoch.

### Augmentation

**Augmentation** makes random changes that do not alter the label, so the model sees a slightly different picture each time. It is the cheapest protection against overfitting for pictures.

```python
import torch
from torchvision.transforms import v2

train_tf = v2.Compose(
    [
        v2.RandomResizedCrop(224, scale=(0.6, 1.0)),
        v2.RandomHorizontalFlip(),
        v2.ColorJitter(brightness=0.2, contrast=0.2),
        v2.ToImage(),
        v2.ToDtype(torch.float32, scale=True),
        v2.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ]
)
```

The last three steps turn a photo into a tensor with values from 0 to 1 and then normalize it with the numbers that common pretrained models expect. For validation use only the fixed steps: resize, center crop, normalize. A random validation set would give a different score each time.

Ask for each change whether the label survives. A flipped cat is a cat. A flipped "b" is a "d". In a medical picture left and right may matter. A strong change of color destroys a task about ripe fruit. Look at 20 augmented pictures with your own eyes before you train.

When pictures come with boxes or masks, these must change together with the picture. The `v2` transforms accept them all in one call.

Two stronger methods mix examples: **mixup** averages two pictures and their labels, and **cutmix** pastes a piece of one into another. They help mainly in long training runs.

### Beyond photos

The same method works for text, sound and other data: take a pretrained body, add a small head, train with small steps. For large models, adjusting all weights is too expensive. **LoRA** freezes each large weight table `W` and learns a small correction `A @ B`, where `A` is `(n, r)` and `B` is `(r, m)` with a small `r` such as 8. A table of 4096 by 4096 has about 16.8 million numbers, and its correction with `r = 8` only 65,536.

### Exercise

You have 400 pictures of 4 kinds of plant leaves. Describe your first training plan in four steps.

### Solution

1. Split by plant and not by picture, so two photos of one plant are never on both sides.
2. Take a small pretrained network with its own preparation, freeze it, replace the last layer with 4 outputs and train only that layer. Note the validation score as the baseline.
3. Add augmentation that keeps the label: crops, flips and rotation, but only weak changes of color, because leaf color may show the disease or kind.
4. Unfreeze the last block, then all layers, with a rate about 50 times smaller for the body, and stop early on the validation loss.

### Key points

- Start from pretrained weights unless you have a very large or very unusual dataset.
- Use the picture preparation that belongs to the weights.
- Give the old layers a much smaller learning rate than the new head.
- Frozen batch normalization still updates its averages in training mode.
- Augment only training data, and only in ways that keep the label.

### Questions

Question: You have 500 labeled pictures. How do you build a classifier?
Answer: I use a pretrained network, replace its last layer and train only this layer first. Then I unfreeze more layers with a small learning rate. I add augmentation that keeps the labels and check on a validation set that is split by subject.

Question: Why does fine-tuning use a small learning rate for the pretrained layers?
Answer: Their weights already hold useful features. Large steps, driven by the errors of a random new head, would destroy them. Small steps adapt them to the new data.

Question: Your fine-tuned model scores far worse than published results, although the code runs. What do you check first?
Answer: The preparation of the pictures: size, crop, value range, normalization and the order of the color channels. A mismatch with the pretraining gives no error. The weights object in torchvision returns the right transform.

Question: Why should validation data not be augmented?
Answer: Validation should measure the model on data as it will be in use, and in the same way each time. Random changes make the score noisy and usually lower. Only fixed steps such as resizing and normalizing belong there.

## Sequences: embeddings, padding and recurrent layers
Text, sensor readings and clicks are sequences: order matters and lengths differ. This lesson shows how a sequence becomes a tensor and how recurrent layers read it step by step.

### From text to numbers

A **tokenizer** cuts text into pieces, called **tokens**, and gives each a number. Pieces may be words, parts of words or characters. Two numbers are special: one for padding and one for unknown words. `nn.Embedding(vocab, dim)` then turns each number into a learned vector. It is a table lookup: row 17 for token 17.

```python
import numpy as np

vocab = {"<pad>": 0, "<unk>": 1, "late": 2, "order": 3, "was": 4, "fine": 5}
texts = ["order was late", "fine"]
ids = [[vocab.get(word, 1) for word in text.split()] for text in texts]
longest = max(len(row) for row in ids)
batch = np.array([row + [0] * (longest - len(row)) for row in ids])
table = np.arange(12).reshape(6, 2)         # 6 tokens, 2 numbers each
print(batch.tolist())
print(table[batch].shape, table[batch][1].tolist())
```

Output:
```text
[[3, 4, 2], [5, 0, 0]]
(2, 3, 2) [[10, 11], [0, 1], [0, 1]]
```

The batch is `(2, 3)` whole numbers, and after the embedding it is `(2, 3, 2)`: sentences, words, numbers per word. In PyTorch write `nn.Embedding(6, 2, padding_idx=0)`, so the row for padding stays at zero and is not trained. A token number that is not in the table gives "index out of range in self" on a CPU and a confusing device error on a GPU.

### Recurrent layers

A **recurrent layer** reads one step at a time and keeps a **hidden state**, a vector that sums up what came before: `h = tanh(x @ W + h @ U + b)`. The same weights are used at each step, so any length works.

A plain recurrent layer forgets. In the backward pass the gradient is multiplied by nearly the same table once for each step, so over 50 steps it fades to nothing or explodes. The **LSTM** adds a second vector, the cell state, that is changed mostly by adding. Three **gates**, values between 0 and 1, decide what to forget, what to write and what to show. The **GRU** is a simpler version with two gates and one state. Gradient clipping handles the exploding case.

```python
import torch
from torch import nn
from torch.nn.utils.rnn import pack_padded_sequence


class TicketModel(nn.Module):
    def __init__(self, vocab, classes, dim=64, hidden=128):
        super().__init__()
        self.embed = nn.Embedding(vocab, dim, padding_idx=0)
        self.lstm = nn.LSTM(dim, hidden, batch_first=True, bidirectional=True)
        self.head = nn.Linear(2 * hidden, classes)

    def forward(self, tokens, lengths):
        x = self.embed(tokens)                          # (N, T, dim)
        packed = pack_padded_sequence(
            x, lengths.cpu(), batch_first=True, enforce_sorted=False
        )
        _, (h, _) = self.lstm(packed)                   # h: (2, N, hidden)
        return self.head(torch.cat([h[0], h[1]], dim=1))
```

`batch_first=True` puts the batch on axis 0; without it, time comes first. An LSTM returns `output`, the hidden state at every step with shape `(N, T, directions * hidden)`, and a pair with the last hidden state and cell state. **Packing** tells the layer where each sentence ends. Without it, the last state of a short sentence has read a lot of padding. `bidirectional=True` runs a second layer from the end to the start. This is fine for labels on whole texts, and wrong for predicting the next value, because the layer would see the future.

### Masks for padding

If you average over the words, padding must not count:

```python
mask = (tokens != 0).unsqueeze(2)                       # (N, T, 1)
mean = (x * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1)
```

`clamp(min=1)` avoids a division by zero for an empty text. In a loss for every position, use `ignore_index=0`.

### Long sequences

To train on a very long series, cut it into pieces and carry the hidden state from piece to piece, but call `h = h.detach()` in between. The values continue, the gradient stops at the cut. This is **truncated backpropagation through time**.

### Which one to use

Recurrent layers are small, need memory that does not grow with the length when they predict step by step, and work well for short sensor data on small devices. But they cannot compute step 100 before step 99, so training on a GPU is slow. For most text tasks, transformers, the topic of the next two lessons, are the standard. For time series, compare with simple methods and with one-dimensional convolutions (`nn.Conv1d`) first.

### Exercise

An LSTM is created with `nn.LSTM(16, 32, num_layers=2, batch_first=True)` and gets an input of shape `(8, 50, 16)`. Give the shapes of `output`, `h` and `c`. Which part of `output` equals the last layer of `h` when no padding exists?

### Solution

`output` is `(8, 50, 32)`: the state of the top layer for each step. `h` and `c` are `(2, 8, 32)`: one for each layer. `output[:, -1]` equals `h[-1]`, the state of the top layer after the last step. Note that `h` keeps the layer on axis 0 even with `batch_first=True`.

### Key points

- Tokens become numbers, and an embedding table turns each number into a learned vector.
- Padding makes lengths equal; masks, packing or `ignore_index` keep it from counting.
- LSTM and GRU use gates and additive updates, so gradients survive over more steps.
- `batch_first=True` changes input and output, not the shape of the hidden state.
- Detach the hidden state between pieces of a long sequence.

### Questions

Question: What is an embedding layer, and how does it learn?
Answer: It is a table with one vector per token. A token number selects its row. The rows are normal weights: only the rows used in a batch get a gradient, so tokens that appear in similar contexts drift toward similar vectors.

Question: Why do plain recurrent networks have trouble with long sequences?
Answer: The gradient passes through the same multiplication at each step, so it shrinks or grows exponentially with the length. Early steps then have no influence or cause explosions. LSTM and GRU use gates and additive state updates, and clipping limits explosions.

Question: Your text classifier uses the last output of an LSTM and is bad for short texts. What is the reason?
Answer: Short texts are padded, so the last position belongs to padding and the state has been changed by many empty steps. Use packed sequences and the returned hidden state, or pick the output at the real last word.

Question: When would you still choose an LSTM or GRU over a transformer?
Answer: For streaming data on a small device, when each new value must be handled at once with fixed memory, or for small datasets with short sequences. A transformer needs attention over the stored past and usually more data.

## Attention from the ground up
A recurrent layer squeezes everything it has read into one vector. For a long text that loses details. **Attention** takes another way: when the model works on one word, it looks back at all words directly and decides which of them matter. Everything is computed at once, which suits a GPU.

### Query, key and value

Each position produces three vectors from its input, using three learned weight tables.

- The **query** says what this position is looking for.
- The **key** says what this position offers.
- The **value** is what it hands over if it is chosen.

The score between position `i` and position `j` is the dot product of query `i` and key `j`. Softmax turns the scores of one row into shares that sum to 1. The output for `i` is the average of all values, weighted by these shares. In one line: `softmax(Q @ K.T / sqrt(d)) @ V`.

```python
import numpy as np


def softmax(x):
    e = np.exp(x - x.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)


def attention(q, k, v, mask=None):
    scores = q @ k.swapaxes(-1, -2) / np.sqrt(q.shape[-1])
    if mask is not None:
        scores = np.where(mask, scores, -np.inf)
    weights = softmax(scores)
    return weights @ v, weights


rng = np.random.default_rng(3)
x = rng.normal(size=(4, 8))                             # 4 words, 8 numbers
wq, wk, wv = (rng.normal(scale=0.4, size=(8, 8)) for _ in range(3))
look_back = np.tril(np.ones((4, 4), dtype=bool))        # word i sees 0..i
out, weights = attention(x @ wq, x @ wk, x @ wv, look_back)
print(out.shape)
print(weights.round(2))
```

Output:
```text
(4, 8)
[[1.   0.   0.   0.  ]
 [0.   1.   0.   0.  ]
 [0.87 0.04 0.09 0.  ]
 [0.14 0.39 0.3  0.18]]
```

Each row sums to 1. The zeros above the diagonal come from the mask: a score of minus infinity becomes a share of exactly 0.

### Why divide by the root of d?

The dot product of two random vectors with `d` numbers has a spread of about `sqrt(d)`. Without the division, scores for large `d` are far apart, softmax gives almost all weight to one position, and its gradient nearly vanishes. You can see it:

```python
import numpy as np

rng = np.random.default_rng(0)
for d in (4, 64, 1024):
    q, k = rng.normal(size=(5000, d)), rng.normal(size=(5000, d))
    dots = (q * k).sum(axis=1)
    print(d, round(float(dots.std()), 1), round(float((dots / d**0.5).std()), 1))
```

Output:
```text
4 2.0 1.0
64 8.0 1.0
1024 32.1 1.0
```

### Masks

A **causal mask** lets a word see only itself and earlier words. A model that learns to predict the next word needs it, because otherwise it could read the answer. A **padding mask** hides filled positions. In PyTorch's `scaled_dot_product_attention`, `True` in a mask means "may take part". Older layers such as `nn.MultiheadAttention` use the opposite meaning in `key_padding_mask`: `True` means "ignore". Read the documentation of the layer each time, since a wrong meaning gives no error.

### Several heads

One attention finds one kind of relation. **Multi-head attention** splits the vector into parts, runs attention in each part and joins the results. With 512 numbers and 8 heads, each head works with 64. The cost is about the same as one big head.

```python
import torch
import torch.nn.functional as F
from torch import nn


class SelfAttention(nn.Module):
    def __init__(self, dim, heads):
        super().__init__()
        self.heads = heads
        self.qkv = nn.Linear(dim, 3 * dim, bias=False)
        self.out = nn.Linear(dim, dim, bias=False)

    def forward(self, x):
        n, t, d = x.shape
        q, k, v = self.qkv(x).chunk(3, dim=-1)
        # (n, t, d) to (n, heads, t, d / heads)
        q, k, v = (
            a.view(n, t, self.heads, -1).transpose(1, 2) for a in (q, k, v)
        )
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        return self.out(y.transpose(1, 2).reshape(n, t, d))
```

The function `scaled_dot_product_attention` chooses a fast implementation for your hardware that does not store the whole table of weights. Use it and not your own version in real models.

### What it costs

Every position looks at every other one, so time grows with the square of the length: twice the text, four times the work. The order is also lost. Without extra information, attention treats a sentence as a bag of words. That is why transformers add **positions**, which the next lesson shows. If queries come from one sequence and keys and values from another, it is called **cross-attention**. A translator uses it to look at the source sentence.

### Exercise

Input has the shape `(2, 100, 512)` and there are 8 heads. Give the shapes of the queries after the split, of the score table, and of the final output. How many scores are computed in total?

### Solution

Queries: `(2, 8, 100, 64)`. Scores: `(2, 8, 100, 100)`. Output: `(2, 100, 512)`. There are `2 * 8 * 100 * 100 = 160,000` scores. With 200 words it would be 640,000.

### Key points

- Attention is a weighted average of values, with weights from the match of query and key.
- Scores are divided by `sqrt(d)` so that softmax does not become extreme.
- A causal mask hides the future, a padding mask hides filler, and their True and False differ between functions.
- Heads look for different relations at about the same total cost.
- Cost grows with the square of the sequence length.

### Questions

Question: Explain query, key and value in your own words.
Answer: Each position asks a question with its query and describes itself with its key. The match between a query and all keys gives weights, and the output is the average of the values with these weights. All three are learned linear projections of the input.

Question: Why is the score divided by the square root of the key size?
Answer: The spread of a dot product grows with the root of the dimension. Large scores push softmax toward a single 1 with tiny gradients. The division keeps the spread near 1, whatever the size.

Question: What would happen if you trained a next-word model without the causal mask?
Answer: Each position could look at the very word it should predict. The training loss would fall close to zero, but generation would fail, because at that time the next words do not exist.

Question: Why does attention need position information?
Answer: The output is a sum over positions with weights that depend only on content. Without a causal mask, shuffling the words gives each word the same result, only in another place. Order must be added, for example with position embeddings or rotary positions.

## Build a small transformer
A **transformer** is a stack of equal blocks. Each block has two parts: attention, where positions exchange information, and a small network that works on each position by itself. This lesson builds one that writes text, and explains why each piece is there.

### The block

```python
import torch
from torch import nn


class Block(nn.Module):
    def __init__(self, dim, heads, dropout=0.1):
        super().__init__()
        self.norm1 = nn.LayerNorm(dim)
        self.attn = SelfAttention(dim, heads)       # from the last lesson
        self.norm2 = nn.LayerNorm(dim)
        self.mlp = nn.Sequential(
            nn.Linear(dim, 4 * dim),
            nn.GELU(),
            nn.Linear(4 * dim, dim),
            nn.Dropout(dropout),
        )

    def forward(self, x):
        x = x + self.attn(self.norm1(x))
        x = x + self.mlp(self.norm2(x))
        return x
```

- **Skip connections**, the `x +` parts, give gradients a direct path through many blocks, as in residual networks.
- **Layer normalization** shifts and scales the numbers of each position to mean 0 and spread 1. It does not look at other rows of the batch, so it acts the same in training and prediction and with any batch size. Placing it before each part, as here, is called **pre-norm** and trains more steadily than placing it after the addition.
- The **feed-forward network** first makes the vector four times wider and then narrow again. It holds about two thirds of the weights of a block.

### The model

```python
class TinyWriter(nn.Module):
    def __init__(self, vocab, dim=128, heads=4, layers=4, max_len=256):
        super().__init__()
        self.max_len = max_len
        self.token = nn.Embedding(vocab, dim)
        self.place = nn.Embedding(max_len, dim)
        self.blocks = nn.Sequential(*(Block(dim, heads) for _ in range(layers)))
        self.norm = nn.LayerNorm(dim)
        self.head = nn.Linear(dim, vocab, bias=False)
        nn.init.normal_(self.token.weight, std=0.02)
        self.head.weight = self.token.weight        # share one table

    def forward(self, ids):
        t = ids.shape[1]
        x = self.token(ids) + self.place(torch.arange(t, device=ids.device))
        return self.head(self.norm(self.blocks(x)))     # (N, T, vocab)
```

Each position gets its token vector plus a learned vector for its place. Many newer models use **rotary positions** in its place: they turn queries and keys by an angle that depends on the position, so scores depend on the distance between words. Sharing the table between input and output is called **weight tying** and saves many weights. The table then also produces the scores, so it starts with small numbers, or the first loss would be far above `log(vocab)`.

The targets are the same text, shifted by one. From one text of 256 tokens the model gets 255 lessons at once.

```python
import torch.nn.functional as F

ids = batch[:, :-1]                 # all but the last token
targets = batch[:, 1:]              # all but the first
logits = model(ids)
loss = F.cross_entropy(logits.reshape(-1, logits.shape[-1]), targets.reshape(-1))
```

`exp(loss)` is called **perplexity**. A value of 20 means that the model is as unsure as if it had to choose among 20 equally likely tokens.

### Generate text

The model gives scores for the next token. Pick one, attach it and repeat. Always taking the best token gives dull, repeating text. **Temperature** divides the scores before softmax: below 1 makes the choice safer, above 1 more varied. **Top-k** keeps only the k best, and **top-p** keeps the smallest set whose shares add up to p.

```python
import numpy as np


def shares(logits, temperature=1.0, top_k=None):
    z = np.array(logits, dtype=float) / temperature
    if top_k is not None:
        z[z < np.sort(z)[-top_k]] = -np.inf
    e = np.exp(z - z.max())
    return (e / e.sum()).round(3).tolist()


scores = [2.0, 1.0, 0.5, -1.0]
print(shares(scores))
print(shares(scores, temperature=0.5))
print(shares(scores, top_k=2))
```

Output:
```text
[0.609, 0.224, 0.136, 0.03]
[0.842, 0.114, 0.042, 0.002]
[0.731, 0.269, 0.0, 0.0]
```

With PyTorch, sample from the shares with `torch.multinomial(p, 1)`, under `inference_mode` and in eval mode. When the text is longer than `max_len`, give the model only the last `max_len` tokens.

Computing all earlier positions again for each new token is wasteful. A **key-value cache** stores the keys and values of past positions, so each step computes only the new one. The price is memory that grows with the length.

### Three families

| Family | Sees | Good for |
|---|---|---|
| Encoder | all words, both directions | classifying, search, tagging |
| Decoder | only the past | writing text, code |
| Encoder and decoder | source fully, target only the past | translation, summaries |

For a classifier, remove the causal mask, average the outputs over the real words and add a linear layer. The built-in `nn.TransformerEncoderLayer(dim, heads, batch_first=True, norm_first=True)` gives such a block. Transformers also work for pictures: cut the picture into patches and treat each patch as a word.

### Exercise

Compute the number of weights in one block with `dim=128`, as written above: `LayerNorm` has a scale and a shift of size `dim`, the attention layers have no bias, and the linear layers of the feed-forward part have one.

### Solution

```python
d = 128
norms = 2 * 2 * d
attention = d * 3 * d + d * d
mlp = (d * 4 * d + 4 * d) + (4 * d * d + d)
print(norms, attention, mlp, norms + attention + mlp)
print("share of the mlp:", round(mlp / (norms + attention + mlp), 2))
```

Output:
```text
512 65536 131712 197760
share of the mlp: 0.67
```

The attention needs `4 * d * d` and the feed-forward part about `8 * d * d` weights, so a block has roughly `12 * d * d`. The number of heads does not change this.

### Key points

- A block is attention plus a feed-forward network, each with a normalization and a skip connection.
- Targets are the inputs shifted by one, so one text gives many training examples.
- Layer normalization does not depend on the batch, unlike batch normalization.
- Temperature, top-k and top-p control how varied the generated text is.
- A key-value cache avoids computing the past again for each new token.

### Questions

Question: Why do transformers use layer normalization and not batch normalization?
Answer: Text batches have different lengths and padding, and generation often runs with one sequence, so statistics over the batch are unreliable. Layer normalization uses only the numbers of one position and acts the same in training and prediction.

Question: What does the feed-forward part do if attention already mixes everything?
Answer: Attention moves information between positions but is mostly a weighted average. The feed-forward network adds a nonlinear calculation at each position and holds most of the weights of a block. Both are needed.

Question: How does temperature change the output of a text model?
Answer: The scores are divided by the temperature before softmax. A low value makes the best token dominate, so the text is safe and repetitive. A high value flattens the shares, so the text is more varied and has more errors.

Question: What is a key-value cache, and what does it cost?
Answer: During generation, keys and values of earlier tokens do not change, so they are stored and only the new token is computed. This saves most of the calculation. The memory grows with length, number of layers and batch size, and it often limits how many users one GPU can serve.
