---
title: Neural networks from the inside
level: advanced
---

## A neural network from scratch
Logistic regression draws one straight boundary. To solve problems with curves you had to invent features by hand. A **neural network** learns its own features: it stacks simple steps, and each layer computes new columns from the columns before. In this lesson you write one with NumPy, including its training.

### Neurons and layers

A **neuron** takes numbers, computes a weighted sum plus a constant (the **bias**), and passes the result through a simple curved function, the **activation**. A **layer** is many neurons that see the same inputs. In matrix form, a layer is `activation(X @ W + b)`.

Why the activation? Without it, two layers `(X @ W1) @ W2` equal one layer with the weights `W1 @ W2`, so depth would be useless. The bend is what makes the stack powerful.

| Activation | Formula | Used |
|---|---|---|
| ReLU | `max(0, z)` | default in hidden layers |
| GELU | a smooth relative of ReLU | transformers |
| Sigmoid | `1 / (1 + e**(-z))` | output for yes or no, gates |
| Tanh | from -1 to 1 | recurrent networks |
| Softmax | probabilities that sum to 1 | output for several classes |

The output layer fits the task: no activation for regression, sigmoid for two classes, softmax for more.

### Forward and backward

Training repeats three steps. The **forward pass** computes the prediction layer by layer and the loss at the end. The **backward pass** computes the gradient for every weight, starting at the loss and going back layer by layer with the chain rule. This is **backpropagation**. Then each weight moves a small step against its gradient.

The backward pass needs three rules. Let `d` be the gradient of the loss with respect to the output of a step:

- for `Z = A @ W + b`: the gradient for `W` is `A.T @ d`, for `b` it is the sum of `d` over the rows, and for `A` it is `d @ W.T`
- for ReLU: `d` passes where the input was positive and is 0 elsewhere
- for sigmoid with log loss: the gradient for the score is simply `p - y`

We solve XOR: the label is 1 when exactly one of two inputs is 1. No straight line can separate it.

```python
import numpy as np

X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
y = np.array([[0], [1], [1], [0]], dtype=float)

rng = np.random.default_rng(1)
W1, b1 = rng.normal(0, 1, (2, 8)), np.zeros(8)
W2, b2 = rng.normal(0, 1, (8, 1)), np.zeros(1)

for step in range(1, 2001):
    Z = X @ W1 + b1
    A = np.maximum(0, Z)
    p = 1 / (1 + np.exp(-(A @ W2 + b2)))
    loss = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))

    d2 = (p - y) / len(X)
    d1 = (d2 @ W2.T) * (Z > 0)
    W2 -= 0.5 * A.T @ d2
    b2 -= 0.5 * d2.sum(axis=0)
    W1 -= 0.5 * X.T @ d1
    b1 -= 0.5 * d1.sum(axis=0)
    if step in (1, 100, 2000):
        print("step", step, "loss", round(float(loss), 3))
print(p.round(2).ravel())
```

Output:
```text
step 1 loss 0.729
step 100 loss 0.064
step 2000 loss 0.001
[0. 1. 1. 0.]
```

Read the shapes once with care. `X` is `(4, 2)`, `W1` is `(2, 8)`, so `A` is `(4, 8)`: eight new features for each row. `d1` is computed **before** `W2` changes, because it belongs to the old weights.

### Why backward?

A network has many weights and one loss. Going backward, each intermediate result is computed once and reused for all weights before it. So all gradients together cost only about two to three times as much as one forward pass. Measuring each weight with a small nudge would need one forward pass per weight, which is hopeless with millions of them. But the nudge is the right **test** for your code:

```python
import numpy as np

rng = np.random.default_rng(0)
A, W = rng.normal(size=(5, 3)), rng.normal(size=(3, 1))
y = np.array([[1], [0], [1], [1], [0]], dtype=float)


def loss(W):
    p = 1 / (1 + np.exp(-(A @ W)))
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


p = 1 / (1 + np.exp(-(A @ W)))
by_rule = A.T @ (p - y) / len(y)
nudge = np.zeros_like(W)
nudge[1] = 1e-5
measured = (loss(W + nudge) - loss(W - nudge)) / 2e-5
print(round(float(by_rule[1, 0]), 6), round(measured, 6))
```

Output:
```text
-0.20049 -0.20049
```

### In a real project

Frameworks such as PyTorch and TensorFlow record the forward steps and create the backward pass for you. This is called **automatic differentiation**. They also run on graphics processors. You still need to know what happens inside, because shapes, exploding gradients and dead neurons are your problem and not the framework's.

One hidden layer with enough neurons can approximate any continuous function on a limited range. That is a statement about what exists, not about what training finds. In practice, several layers need fewer neurons, because later layers build on the features of earlier ones.

### Exercise

A network has 20 inputs, a hidden layer with 64 neurons and 3 outputs. How many parameters does it have, with biases?

### Solution

```python
hidden = 20 * 64 + 64
output = 64 * 3 + 3
print(hidden, output, hidden + output)
```

Output:
```text
1344 195 1539
```

Each neuron has one weight for each input and one bias. Interviewers like this calculation, so do it a few times.

### Key points

- A layer is a matrix product plus a bias, followed by an activation.
- Without a nonlinear activation, any number of layers equals one linear layer.
- Backpropagation is the chain rule from the loss back to the first layer, and it reuses intermediate results.
- For sigmoid with log loss, and also for softmax with cross-entropy, the gradient at the score is prediction minus label.

### Questions

Question: Why does a neural network need activation functions?
Answer: The product of several matrices is again one matrix. Without a nonlinear step between the layers, a deep network could only express a linear function. The activation lets the layers bend the space and build new features.

Question: Explain backpropagation.
Answer: The forward pass computes and stores the output of each layer and the loss. The backward pass applies the chain rule from the loss to the first layer. Each layer receives the gradient of its output and computes the gradients of its weights and of its input. All gradients together cost only a small multiple of one forward pass.

Question: Can one hidden layer solve XOR, and can logistic regression?
Answer: Logistic regression cannot, because no straight line separates the classes. One hidden layer with a few nonlinear neurons can, since it creates new features in which the classes become separable.

Question: What is a dead ReLU?
Answer: A neuron whose input is negative for all rows. Its output and its gradient are zero, so it never learns again. It often follows from a learning rate that is too large. A smaller rate, better initialization or a leaky version of ReLU helps.

## Training deep networks well
A deep network that is written correctly can still fail to learn. The loss stays flat, jumps around or becomes `nan`, or the training score is perfect and the validation score is poor. This lesson collects the tools that make training work, and a plan for finding the cause when it does not.

### Start with good weights

If all weights are zero, all neurons of a layer compute the same and receive the same gradient, so they stay copies for ever. So start with random numbers. Their size matters: with many layers, the signal is multiplied again and again. Slightly too large, and it explodes. Slightly too small, and it fades.

```python
import numpy as np

rng = np.random.default_rng(0)
X = rng.normal(size=(500, 256))
for name, scale in (
    ("too small", 0.01), ("too large", 0.5), ("he", np.sqrt(2 / 256))
):
    A = X
    for _ in range(20):
        A = np.maximum(0, A @ rng.normal(0, scale, (256, 256)))
    print(f"{name:10} spread after 20 layers: {A.std():.1e}")
```

Output:
```text
too small  spread after 20 layers: 1.3e-19
too large  spread after 20 layers: 9.9e+14
he         spread after 20 layers: 5.1e-01
```

**He initialization** uses the standard deviation `sqrt(2 / inputs)` for ReLU layers and keeps the signal in a normal range. **Xavier** initialization is the version for tanh.

### Better steps than plain gradient descent

- **Momentum** adds up past gradients, so steps in a steady direction get faster and zigzag is damped.
- **Adam** keeps a running mean of the gradient and of its square, and gives each weight its own step size. It works well with default settings and a rate near 0.001.
- **AdamW** is Adam with a cleaner form of weight decay. It is the usual choice for transformers.
- A **learning rate schedule** starts with a short **warmup**, reaches the full rate and then lowers it, often along a cosine curve.

```python
import numpy as np


def loss_and_gradient(w):
    return 0.5 * (100 * w[0] ** 2 + w[1] ** 2), np.array([100 * w[0], w[1]])


def run(method, rate, steps=100):
    w, m, v = np.array([1.0, 1.0]), np.zeros(2), np.zeros(2)
    for t in range(1, steps + 1):
        g = loss_and_gradient(w)[1]
        if method == "plain":
            w = w - rate * g
        elif method == "momentum":
            m = 0.9 * m + g
            w = w - rate * m
        else:
            m, v = 0.9 * m + 0.1 * g, 0.999 * v + 0.001 * g**2
            w = w - rate * (m / (1 - 0.9**t)) / (np.sqrt(v / (1 - 0.999**t)) + 1e-8)
    return float(loss_and_gradient(w)[0])


for method, rate in (("plain", 0.015), ("momentum", 0.015), ("adam", 0.1)):
    print(f"{method:9} loss {run(method, rate):.6f}")
```

Output:
```text
plain     loss 0.024334
momentum  loss 0.000063
adam      loss 0.000436
```

The valley is 100 times steeper in one direction. Plain descent must use a small rate for the steep side and crawls along the flat one. The other two do much better in the same number of steps.

### Normalization and skip connections

**Batch normalization** scales the outputs of a layer to mean 0 and variance 1 over the batch, and then lets the network learn a new scale and shift. Training becomes faster and less sensitive to the start. During training it uses the numbers of the batch, and in use it takes stored averages. So you must switch the mode, for example with `model.eval()` in PyTorch. Forgetting this is a classic bug. **Layer normalization** does it over the features of one row, so it does not depend on the batch. Transformers use it.

A **skip connection** adds the input of a block to its output: `out = x + block(x)`. The gradient has a direct way back, so networks with a hundred layers can be trained. Without it, gradients shrink on their way through many layers. This is the **vanishing gradient** problem.

### Against overfitting

| Tool | What it does |
|---|---|
| More data and augmentation | shift, flip or crop pictures, change words |
| Weight decay | an L2 pull toward zero |
| Dropout | switch off random neurons in training, all are on in use |
| Early stopping | keep the weights with the best validation loss |
| Label smoothing | aim at 0.9 and not at 1.0, so the model stays less sure |
| Transfer learning | start from a network that was trained on much data |

**Transfer learning** is the most useful of all. Take a network that has learned general patterns, replace the last layer, train this layer first, and then **fine-tune** the rest with a small learning rate. A few hundred labeled rows can be enough.

### When it does not learn

1. **Overfit ten rows.** Train on them only. If the loss does not go to nearly zero, there is a bug in the model, the loss or the labels.
2. **Check the first loss.** With 10 classes and random weights it should be near `log(10)`, about 2.3.
3. **Look at the inputs** exactly as the network gets them, after all preparation, together with their labels.
4. **Try learning rates** by factors of 10. A flat loss can be too small, a jumping or `nan` loss is too large.
5. **Watch the size of the gradients** for each layer. Cut them at a limit (**gradient clipping**) if they explode.
6. Add one thing at a time.

### Exercise

A picture model gives 95 percent on training rows with dropout switched on, and 97 percent on validation rows. A colleague says this is impossible. Explain.

### Solution

It is possible. During training, dropout switches off neurons, and augmentation makes the pictures harder, so the training score is measured under worse conditions. In validation all neurons work and the pictures are clean. To compare fairly, I measure the training rows once more in evaluation mode without augmentation. If the validation rows still win by far, I check for a leak or an easier validation set.

### Key points

- Random weights of the right size keep the signal alive through many layers.
- Adam or AdamW with warmup and a falling rate is a good default.
- Normalization and skip connections make deep networks trainable.
- Dropout and batch normalization behave differently in training and in use, so switch the mode.
- If training fails, first try to overfit ten rows.

### Questions

Question: What are vanishing and exploding gradients, and what helps?
Answer: Going back through many layers, the gradient is multiplied again and again, so it can shrink toward zero or grow without limit. Good initialization, ReLU-like activations, normalization and skip connections help against vanishing. Gradient clipping and a smaller learning rate help against exploding.

Question: How does Adam differ from plain gradient descent?
Answer: It keeps running averages of the gradient and of its square. The first works like momentum, and dividing by the root of the second gives each weight its own step size. So it needs less tuning, especially when gradients have very different sizes.

Question: What does dropout do, and what happens at prediction time?
Answer: In training it sets a random share of the activations to zero and scales up the rest, so neurons cannot rely on single partners. At prediction time it is switched off and all neurons are used. If I forget to switch the mode, predictions are noisy and worse.

Question: The training loss does not fall at all. How do you debug it?
Answer: I try to overfit a handful of rows. If that fails, I look for a bug: wrong labels, a wrong loss, a missing gradient or a last activation that does not fit the loss. Then I check the prepared inputs and test learning rates over several powers of ten.

## Convolutional networks for images
A picture with 200 by 200 pixels and 3 colors has 120,000 numbers. A normal layer with 1000 neurons would need 120 million weights and would still have to learn a cat again for each place in the picture. A **convolutional network**, CNN, uses two facts: neighboring pixels belong together, and a pattern means the same everywhere.

### The filter

A **filter** or kernel is a small table of weights, for example 3 by 3. It slides over the picture. At each place it takes the dot product with the pixels under it. The result is a new picture, the **feature map**, that is bright where the pattern was found. Here is a filter that finds vertical edges.

```python
import numpy as np


def convolve(image, kernel):
    size = kernel.shape[0]
    rows, cols = image.shape[0] - size + 1, image.shape[1] - size + 1
    out = np.zeros((rows, cols))
    for r in range(rows):
        for c in range(cols):
            out[r, c] = (image[r:r + size, c:c + size] * kernel).sum()
    return out


image = np.zeros((5, 6))
image[:, 3:] = 9
edge = np.array([[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]])
print(image.astype(int))
print(convolve(image, edge).astype(int))
```

Output:
```text
[[0 0 0 9 9 9]
 [0 0 0 9 9 9]
 [0 0 0 9 9 9]
 [0 0 0 9 9 9]
 [0 0 0 9 9 9]]
[[ 0 27 27  0]
 [ 0 27 27  0]
 [ 0 27 27  0]]
```

The filter gives zero on the even parts and a high value where dark meets bright. In a CNN, nobody writes these numbers. They are weights that training finds.

### Why this saves so much

- **Weight sharing**: the same 9 weights are used at every place.
- **Local view**: each output depends only on a small window.
- **Shift**: if the object moves, the feature map moves with it. A pattern learned in one corner is found in all others.

### Sizes

A real layer has many filters, and each covers all input channels. Two settings change the size: the **stride** is how far the filter moves, and **padding** adds zeros around the picture.

```text
output size = (input + 2 * padding - kernel) / stride + 1      (rounded down)
```

```python
def output_size(size, kernel, stride=1, padding=0):
    return (size + 2 * padding - kernel) // stride + 1


def weights(kernel, channels_in, filters):
    return (kernel * kernel * channels_in + 1) * filters


print("3x3, padding 1:", output_size(224, 3, padding=1))
print("7x7, stride 2, padding 3:", output_size(224, 7, stride=2, padding=3))
print("weights of 64 filters 3x3 on 3 channels:", weights(3, 3, 64))
print("weights of 128 filters 3x3 on 64 channels:", weights(3, 64, 128))
```

Output:
```text
3x3, padding 1: 224
7x7, stride 2, padding 3: 112
weights of 64 filters 3x3 on 3 channels: 1792
weights of 128 filters 3x3 on 64 channels: 73856
```

The number of weights does not depend on the size of the picture.

### Building a network

A typical CNN repeats a block: convolution, normalization, ReLU. From time to time the picture gets smaller, by **max pooling**, which keeps the largest value of each 2 by 2 window, or by a stride of 2. At the same time, the number of filters grows. At the end, a mean over each feature map and one linear layer give the classes.

```text
224x224x3 -> 112x112x64 -> 56x56x128 -> 28x28x256 -> mean -> 256 -> classes
```

Early layers find edges and colors, middle layers find textures and corners, late layers find parts of objects. Each step sees a larger area of the original picture, its **receptive field**. Two layers of 3 by 3 see 5 by 5 pixels, with fewer weights than one 5 by 5 filter and one more activation.

### Tasks and families

| Task | Output |
|---|---|
| Classification | one label for the picture |
| Object detection | boxes with labels |
| Segmentation | a label for each pixel |
| Embedding | a vector, for search by similarity |

**ResNet** made very deep networks trainable with skip connections and is still a solid start. **EfficientNet** and **ConvNeXt** are later designs. **Vision transformers** cut the picture into patches and treat them like words. They shine with very much training data, and CNNs are often better with little.

### In practice

- Take a network trained on a large collection of pictures and fine-tune it. Training from zero is rarely sensible.
- Prepare new pictures in **exactly** the way of the training: same size, same order of color channels, same scaling. A mistake here gives no error, only bad predictions.
- Use augmentation that keeps the label true. A mirrored cat is a cat, but a mirrored letter b is not.
- Look at the wrong predictions as pictures. You will see patterns that no number shows, such as the hospital's stamp in one corner that gives away the label.

Convolutions also work on sound and other series, with a filter that slides along the time.

### Exercise

A picture of 32 by 32 goes through: convolution 5 by 5 without padding, pooling with 2 by 2 and stride 2, convolution 3 by 3 without padding. What is the size at the end?

### Solution

```python
def output_size(size, kernel, stride=1, padding=0):
    return (size + 2 * padding - kernel) // stride + 1


size = 32
for kernel, stride in ((5, 1), (2, 2), (3, 1)):
    size = output_size(size, kernel, stride)
    print(size)
```

Output:
```text
28
14
12
```

Pooling follows the same formula, with the window as the kernel.

### Key points

- A filter is a small set of shared weights that slides over the picture and finds one pattern.
- Output size is `(input + 2 * padding - kernel) / stride + 1`, rounded down.
- Deeper layers see larger areas and more complex patterns.
- Start from a trained network and fine-tune it.
- The preparation of pictures must be the same in training and in use.

### Questions

Question: Why use convolutions and not fully connected layers for images?
Answer: A fully connected layer needs a weight for each pixel and learns each pattern again for each place. A convolution shares a small filter over all places, so it has far fewer weights, uses the fact that neighboring pixels belong together, and finds a pattern wherever it is.

Question: What does pooling do?
Answer: It shrinks the feature map by keeping, for example, the largest value in each small window. That lowers the cost, enlarges the area that later layers see, and makes the result less sensitive to small shifts. It also loses exact positions, which matters for segmentation.

Question: You have 800 labeled pictures. How do you build a classifier?
Answer: I take a network trained on a large image collection, replace the last layer and train only that one first. Then I unfreeze later layers with a small learning rate. I use augmentation that keeps the labels true, split by source, and watch the validation loss for early stopping.

Question: How many weights does a layer with 32 filters of 3 by 3 on 16 channels have?
Answer: Each filter has 3 times 3 times 16, that is 144 weights, plus one bias, so 145. With 32 filters this gives 4640, whatever the size of the picture.

## Recurrent networks for sequences
A sentence, a melody and the readings of a sensor have something that a table row does not have: an order and a changing length. "Dog bites man" and "man bites dog" have the same words. A **recurrent neural network**, RNN, reads a sequence step by step and keeps a memory of what it has seen.

### The loop

At each step the network takes the new input and its last **hidden state**, a vector that serves as memory, and computes the next state:

```text
h_new = tanh(x @ Wx + h_old @ Wh + b)
```

The same weights are used at every step, so the network can read sequences of any length. The last state can feed a classifier for the whole sequence, or each state can give an output for its step.

```python
import numpy as np


def read(sequence, Wx, Wh):
    h = np.zeros(Wh.shape[0])
    for x in sequence:
        h = np.tanh(x @ Wx + h @ Wh)
    return h


rng = np.random.default_rng(0)
Wx, Wh = rng.normal(0, 1, (3, 4)), rng.normal(0, 0.5, (4, 4))
dog, bites, man = np.eye(3)
print("dog bites man:", read([dog, bites, man], Wx, Wh).round(2))
print("man bites dog:", read([man, bites, dog], Wx, Wh).round(2))
```

Output:
```text
dog bites man: [ 0.05 -0.64 -0.57  0.37]
man bites dog: [-0.23  0.43 -0.1  -0.04]
```

The final states differ, so the network can tell the order. `np.eye(3)` gives one-hot rows for the three words.

### Why plain RNNs forget

Training unrolls the loop and sends the gradient back through all steps. At each step it is multiplied by the same weights and by the slope of tanh. After many steps, almost nothing is left, or it explodes. So the network cannot learn that a word at the start decides something at the end.

```python
import numpy as np

for weight in (0.5, 1.0, 1.5):
    gradient = 1.0
    for _ in range(50):
        gradient *= weight
    print(f"weight {weight}: after 50 steps {gradient:.1e}")
```

Output:
```text
weight 0.5: after 50 steps 8.9e-16
weight 1.0: after 50 steps 1.0e+00
weight 1.5: after 50 steps 6.4e+08
```

Even in this simplest form, with one weight and no tanh, anything but a factor of 1 vanishes or explodes. Cutting large gradients to a limit repairs the second problem. The first needs another design.

### LSTM and GRU

The **LSTM** adds a second memory, the cell state, that runs through time with almost no change. Three **gates** control it. Each gate is a small layer with a sigmoid, so it gives numbers between 0 (closed) and 1 (open).

- The **forget gate** decides what to erase from the memory.
- The **input gate** decides what to write.
- The **output gate** decides what to show as the hidden state.

The cell is updated by **adding**: `cell = forget * cell + input * candidate`. While the forget gate stays near 1, the gradient passes through many steps without shrinking much. That is the whole secret. The **GRU** is a simpler version with two gates and no separate cell. It is a bit faster and often equally good.

### Shapes of tasks

| Input | Output | Example |
|---|---|---|
| sequence | one value | mood of a review |
| sequence | a value for each step | name or not for each word |
| sequence | another sequence | translation |
| one value | sequence | text for a picture |

For the third kind, an **encoder** reads the input into one vector, and a **decoder** writes the output from it. For long sentences this one vector is a bottleneck: everything must fit into it. A **bidirectional** RNN reads from both sides, which helps when the whole sequence is known. It cannot be used for predicting the future.

### Practical points

- Sequences in a batch have different lengths. Fill the short ones with a special value (**padding**) and use a **mask**, so that the filled places do not count in the loss.
- Sort or group sequences by length to waste less work.
- For very long sequences, cut the backward pass after some hundred steps.

### Where they stand today

An RNN must finish step 5 before it starts step 6, so it cannot use a graphics processor well. Transformers, the topic of the next lesson, look at all steps at once and have replaced RNNs for language. Recurrent models are still useful for small devices, for streams where each new value must be handled at once with little memory, and for short series. Newer recurrent designs, such as state space models, bring the idea back for very long sequences.

### Exercise

An LSTM cell holds the value 0.8. In one step the forget gate is 0.9, the input gate is 0.2 and the candidate value is -1. What is the new cell value? What would it be with the gates 1 and 0?

### Solution

```python
def update(cell, forget, write, candidate):
    return forget * cell + write * candidate


print(round(update(0.8, 0.9, 0.2, -1), 2))
print(round(update(0.8, 1.0, 0.0, -1), 2))
```

Output:
```text
0.52
0.8
```

With an open forget gate and a closed input gate, the memory passes unchanged. That is how an LSTM carries information over long distances.

### Key points

- An RNN uses the same weights at each step and carries a hidden state as memory.
- Plain RNNs lose long connections because the gradient is multiplied at every step.
- LSTM and GRU use gates and an additive memory, so information and gradients survive longer.
- They work step by step, which makes them slow on parallel hardware.

### Questions

Question: Why do RNNs suffer from vanishing gradients?
Answer: The gradient flows back through every time step and is multiplied each time by the recurrent weights and the slope of the activation. If these factors are below one, it shrinks exponentially, so early inputs have almost no influence on learning.

Question: How does an LSTM solve this?
Answer: It has a cell state that is updated by adding, controlled by gates. When the forget gate is close to one, the state and its gradient pass through many steps almost unchanged. So the network can learn connections over longer distances.

Question: Why did transformers replace RNNs for language?
Answer: An RNN processes the steps one after another and must squeeze the past into one vector. A transformer connects every position directly with every other and computes all positions in parallel, so it learns long connections better and trains much faster on modern hardware.

Question: What are padding and masking?
Answer: Sequences in a batch must have the same length, so the short ones are filled with a special value. The mask marks these places so that they do not influence the state, the attention or the loss.

## Attention and transformers
Read the sentence: "The key did not fit the lock because it was bent." To understand "it", you look back at "key". **Attention** lets a network do that: each word looks at all words and decides which of them matter. The **transformer** is a network built from attention, and it is the base of today's models for language, and of many for pictures and sound.

### Tokens and embeddings

A text is cut into **tokens**, which are words or parts of words. Each token gets a learned vector, its **embedding**. Tokens with similar meaning get similar vectors. Attention itself does not know the order, so information about the **position** is added to the vectors or worked into the attention.

### Self-attention

Each token makes three vectors by multiplying its embedding with three learned matrices:

- the **query**: what am I looking for?
- the **key**: what do I offer?
- the **value**: what do I pass on if somebody chooses me?

The score between two tokens is the dot product of the query of one with the key of the other. Softmax turns the scores of one token into weights that sum to 1. Its new vector is the weighted mean of all values.

```text
attention = softmax(Q @ K.T / sqrt(d)) @ V
```

Dividing by the root of the vector length `d` keeps the scores from growing with it. Without this, softmax would give nearly all weight to one token, and the gradient would vanish.

```python
import numpy as np


def softmax(scores):
    powers = np.exp(scores - scores.max(axis=-1, keepdims=True))
    return powers / powers.sum(axis=-1, keepdims=True)


def attention(Q, K, V, mask=None):
    scores = Q @ K.T / np.sqrt(K.shape[1])
    if mask is not None:
        scores = np.where(mask, scores, -np.inf)
    weights = softmax(scores)
    return weights @ V, weights


words = ["key", "lock", "it"]
X = np.array([[4.0, 0.0], [0.0, 4.0], [3.0, 1.0]])
_, weights = attention(X, X, X)
print(words)
print(weights.round(2))

past_only = np.tril(np.ones((3, 3), dtype=bool))
_, weights = attention(X, X, X, past_only)
print("with a mask:")
print(weights.round(2))
```

Output:
```text
['key', 'lock', 'it']
[[0.94 0.   0.06]
 [0.   1.   0.  ]
 [0.8  0.   0.2 ]]
with a mask:
[[1.  0.  0. ]
 [0.  1.  0. ]
 [0.8 0.  0.2]]
```

For simplicity, the three matrices are left out, so queries, keys and values are the embeddings themselves. The last row shows that "it" puts most of its attention on "key". The second table uses a **causal mask**: a token may only look at itself and at earlier ones. A model that writes text word by word needs this, or it could look at the answer during training.

### The block

One attention looks for one kind of relation. **Multi-head** attention runs several in parallel with smaller vectors and joins the results. A transformer block is then:

1. multi-head attention, with a skip connection and layer normalization
2. a small network with two layers, applied to each token alone, again with a skip connection and normalization

Attention moves information **between** tokens, and the small network works on each token **alone**. A model stacks from a dozen to around a hundred such blocks.

### Three families

| Family | Sees | Trained by | Good for |
|---|---|---|---|
| Encoder | the whole text | guessing hidden words | classification, search, embeddings |
| Decoder | only the past | guessing the next token | writing text |
| Encoder and decoder | whole input, past output | rebuilding or translating | translation, summaries |

Both kinds of training need no labels from people, so they can use huge amounts of text. After this **pretraining**, the model is adapted. **Fine-tuning** continues training on your task. Often only small added matrices are trained (**LoRA**), which saves memory. Large decoder models can also solve tasks from instructions and examples in the input, without any training.

### Cost and limits

The table of weights has one entry for each pair of tokens, so time and memory grow with the **square** of the text length. That is why there is a maximum length. When a model writes, it keeps the keys and values of earlier tokens (the **KV cache**), so that it does not compute them again for each new token.

A language model predicts likely text, not true text. It can state wrong things fluently. For answers that must be right, give it the relevant documents in the input (**retrieval-augmented generation**) and check the result.

### Embeddings in daily work

You do not have to train a transformer to use one. A ready encoder turns texts into vectors, and similar meaning gives a high cosine similarity. Logistic regression on such vectors is a very strong classifier with a few hundred labels. The same vectors power search, duplicate detection and clustering of texts.

### Exercise

A token has the attention scores `[2.0, 2.0, 0.0]` after scaling. Compute the weights. What are they if the third token is masked?

### Solution

```python
import numpy as np


def softmax(scores):
    powers = np.exp(scores - scores.max())
    return powers / powers.sum()


print(softmax(np.array([2.0, 2.0, 0.0])).round(2))
print(softmax(np.array([2.0, 2.0, -np.inf])).round(2))
```

Output:
```text
[0.47 0.47 0.06]
[0.5 0.5 0. ]
```

The mask sets the score to minus infinity, and `e` to that power is 0. The other weights still sum to 1, which would not be so if you set the weight to zero after the softmax.

### Key points

- Attention gives each token a weighted mean of the values of all tokens, with weights from query and key.
- The scores are divided by the root of the vector length to keep softmax in a useful range.
- A causal mask hides the future for models that write text.
- A block is attention plus a small network, both with skip connections and normalization.
- The cost grows with the square of the length.

### Questions

Question: Explain queries, keys and values.
Answer: Each token has a query that says what it looks for, a key that says what it offers, and a value that holds the information it passes on. The dot product of a query with all keys gives scores, softmax turns them into weights, and the output is the weighted sum of the values.

Question: Why is the dot product divided by the square root of d?
Answer: The dot product of long vectors tends to have a large size, and its spread grows with the root of the dimension. Large scores push softmax to nearly one and zero, where the gradient is tiny. The division keeps the scores in a normal range.

Question: Why does a transformer need position information?
Answer: Attention treats its input as a set. If I shuffle the tokens, the outputs are only shuffled in the same way. Without positions, "dog bites man" and "man bites dog" would look alike, so position encodings are added or built into the attention.

Question: You have 500 labeled support tickets. How do you use a transformer?
Answer: I start with a ready encoder that turns each ticket into an embedding and train logistic regression on it. That is fast and needs little data. If it is not enough, I fine-tune a small encoder with a low learning rate and early stopping, and compare both on the same folds.
