---
title: First models with Keras
level: basic
---

## What TensorFlow and Keras are
A neural network learns a task from examples by adjusting many numbers, its **weights**. Doing this by hand needs array math, gradients, a graphics card and a lot of repeated code. **TensorFlow** is a library that supplies the calculation: arrays, gradients, graphs that run without Python, input pipelines and tools for serving. **Keras** is the friendly layer on top: you describe a model as a list of building blocks, and Keras trains it for you.

Today Keras is a project of its own. Since version 3 the same Keras code can run on TensorFlow, JAX or PyTorch, the so-called **backend**. This course uses the TensorFlow backend. You will see two ways to import it, `import keras` and `from tensorflow import keras`. With TensorFlow 2.16 or later, both give Keras 3. Use one of them in a project and do not mix them.

### Install and check

```bash
python -m venv .venv
source .venv/bin/activate
pip install tensorflow
python -c "import tensorflow as tf; print(tf.config.list_physical_devices('GPU'))"
```

An empty list means that only the processor is used, which is fine for learning. On Linux with an NVIDIA card, install `tensorflow[and-cuda]`. On Windows, current versions reach the graphics card only through WSL2, the Linux system inside Windows.

### A first model

The task: predict one of three kinds of flowers from four measurements. The numbers here are random, so the model learns nothing useful. The point is the shape of the program.

```python
import keras
import numpy as np

rng = np.random.default_rng(0)
x = rng.normal(size=(600, 4)).astype("float32")
y = rng.integers(0, 3, size=600)

model = keras.Sequential(
    [
        keras.Input(shape=(4,)),
        keras.layers.Dense(16, activation="relu"),
        keras.layers.Dense(3, activation="softmax"),
    ]
)
model.compile(
    optimizer="adam",
    loss="sparse_categorical_crossentropy",
    metrics=["accuracy"],
)
model.fit(x, y, epochs=5, batch_size=32, validation_split=0.2)
shares = model.predict(x[:2])       # shape (2, 3), each row sums to 1
```

### The five steps

1. **Data**: `x` has one row per example, `y` holds the class numbers 0, 1 and 2.
2. **Model**: `Sequential` is a chain of layers. A `Dense` layer connects each input with each of its outputs. `relu` turns negative values into 0. `softmax` turns the last three numbers into shares that sum to 1.
3. **Compile**: choose the **loss**, the number to make small, the **optimizer**, which changes the weights, and measures for you to read.
4. **Fit**: go through the data several times. One pass is an **epoch**, and each update uses one **batch** of 32 rows.
5. **Predict**: ask the trained model.

### What one layer calculates

A dense layer has no secrets. It is a matrix product, plus a constant, plus the bend:

```python
import numpy as np

x = np.array([[1.0, 2.0]])                      # one row, two features
kernel = np.array([[1.0, -1.0, 0.5], [0.5, 1.0, -1.0]])
bias = np.array([0.0, 0.5, 0.0])

raw = x @ kernel + bias
print("before relu:", raw)
print("after relu: ", np.maximum(raw, 0))
```

Output:
```text
before relu: [[ 2.   1.5 -1.5]]
after relu:  [[2.  1.5 0. ]]
```

Two inputs become three outputs, because the **kernel**, the table of weights, has the shape `(2, 3)`. Training means finding good values for the kernel and the bias.

### When to use it

Networks are strong for pictures, sound, text and very large data. For a normal table with some thousand rows, gradient boosting is usually better and simpler. Between TensorFlow and PyTorch, the ideas are the same. TensorFlow has strong tools for small devices, browsers and serving, and many existing systems use it. In new research code PyTorch is more common.

### Exercise

Change the first model so that it predicts a yes or no answer from 10 features. Which three places change?

### Solution

The input becomes `keras.Input(shape=(10,))`. The last layer becomes `Dense(1, activation="sigmoid")`, which gives one number between 0 and 1. The loss becomes `"binary_crossentropy"`. The hidden layer, the optimizer and `fit` stay the same. The number of outputs, the last activation and the loss always change together.

### Key points

- TensorFlow calculates, Keras describes and trains models; Keras 3 can also run on other backends.
- The steps are data, model, compile, fit, predict.
- A dense layer is a matrix product plus a bias, followed by an activation.
- The last layer and the loss must fit the task.

### Questions

Question: What is the relation between TensorFlow and Keras?
Answer: Keras is the high-level interface for building and training networks. TensorFlow provides tensors, gradients, graphs, data pipelines and serving below it. Since version 3 Keras can also use JAX or PyTorch as its backend.

Question: What do compile and fit do?
Answer: `compile` sets the loss, the optimizer and the metrics and does no training. `fit` runs the training: it cuts the data into batches, computes the loss and gradients, updates the weights, and repeats this for each epoch, with a validation at the end of each.

Question: What is the difference between a batch and an epoch?
Answer: A batch is the group of rows used for one update of the weights. An epoch is one pass through all training rows. With 480 rows and batches of 32, an epoch has 15 updates.

Question: When would you not choose a neural network?
Answer: For small or medium tables, where boosted trees are usually as good, faster and easier to explain. Also when there is little data and no pretrained model, or when a simple rule solves the problem.

## Tensors, variables and types
Everything that flows through a model is a **tensor**: an array with a shape and one number type. You can use Keras for a while without touching tensors, but the first error message will be about a shape or a type, so learn to read them.

### Make and inspect

```python
import tensorflow as tf

a = tf.constant([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]])
print(a.shape, a.dtype)             # (2, 3) <dtype: 'float32'>
b = tf.zeros((2, 3))
c = tf.random.normal((2, 3), seed=1)
d = tf.range(6)                     # 0 to 5, int32
a.numpy()                           # back to a NumPy array
```

Decimals become `float32` and whole numbers `int32`. NumPy uses `float64` for decimals, so an array from NumPy keeps this type as a tensor. TensorFlow never converts types silently in its own operations: `tf.constant(1.0) + tf.constant(1)` is an error. Convert with `tf.cast(x, tf.float32)`. Keras layers are more friendly and convert their float input themselves.

### Tensors do not change

A tensor from `tf.constant` cannot be edited. `a[0, 0] = 9` fails. You make new tensors. Weights must change, so they are stored in a `tf.Variable`:

```python
import tensorflow as tf

w = tf.Variable([1.0, 2.0])
w.assign([3.0, 4.0])
w.assign_sub([0.5, 0.5])            # subtract in place: 2.5, 3.5
```

`w = w - 0.5` would not change the variable. It would make a plain tensor and give it the name `w`, and training would lose sight of the weight. Use the `assign` methods.

### Math and shapes

| Task | Call |
|---|---|
| matrix product | `tf.matmul(a, b)` or `a @ b` |
| sum or mean over an axis | `tf.reduce_sum(x, axis=1)`, `tf.reduce_mean(x)` |
| new shape | `tf.reshape(x, (-1, 28))` |
| swap axes | `tf.transpose(x, perm=[0, 2, 1])` |
| join | `tf.concat([a, b], axis=0)`, `tf.stack([a, b])` |
| add an axis | `x[:, tf.newaxis]`, `tf.expand_dims(x, 1)` |
| choose by condition | `tf.where(x > 0, x, 0.0)` |
| pick rows by number | `tf.gather(x, [0, 2])` |

`reduce_` means that an axis disappears. Shapes combine by **broadcasting**, as in NumPy: sizes are compared from the right and must be equal or 1.

```python
import numpy as np

scores = np.array([[2.0, 4.0, 6.0], [1.0, 1.0, 4.0]])
print(scores.mean(axis=0), scores.mean(axis=1))
shares = scores / scores.sum(axis=1, keepdims=True)
print(shares.round(2))
y_true, y_pred = np.array([1.0, 2.0, 3.0]), np.array([[1.0], [2.0], [3.0]])
print("shape of the difference:", (y_true - y_pred).shape)
```

Output:
```text
[1.5 2.5 5. ] [4. 2.]
[[0.17 0.33 0.5 ]
 [0.17 0.17 0.67]]
shape of the difference: (3, 3)
```

The last line is a well-known trap. Labels of shape `(3,)` minus predictions of shape `(3, 1)` give a table of all pairs, and a loss you write yourself is then wrong without any error. Keras tries to line up these two shapes in its own losses. In your own code, bring both to one shape first.

### The unknown batch size

`model.summary()` shows shapes such as `(None, 16)`. `None` is a size that is not fixed, here the batch. The shape you give to `keras.Input` never contains the batch. This is the most common source of the message "expected min_ndim=2, found ndim=1": a single example `x[0]` has the shape `(4,)`, and the model needs `(1, 4)`. Use `x[:1]`.

### Backend-neutral code

`keras.ops` has functions such as `keras.ops.mean` and `keras.ops.matmul` that work with every backend. Use them inside your own Keras layers and losses if the code should stay independent of TensorFlow. Use `tf.` functions for data pipelines and TensorFlow tools.

### Ragged and text data

TensorFlow also has string tensors and a `RaggedTensor` for rows of different length. They are useful while preparing data. Before the data enters a model, make it a normal table of numbers with padding.

### Exercise

A batch of gray pictures has the shape `(32, 28, 28)` and values from 0 to 255 of type `uint8`. Write the two steps to get `(32, 28, 28, 1)` with `float32` values from 0 to 1. Why must the order of the two operations inside the second step be right?

### Solution

```python
import tensorflow as tf

pictures = tf.zeros((32, 28, 28), dtype=tf.uint8)
with_channel = pictures[..., tf.newaxis]
ready = tf.cast(with_channel, tf.float32) / 255.0
```

Cast first and then divide. The type `uint8` holds only whole numbers from 0 to 255, so a share such as 0.5 cannot be stored in it. A convolution layer expects the last axis for the colors, therefore the extra axis of size 1.

### Key points

- A tensor has a shape and one type, and TensorFlow does not mix types silently.
- Tensors are fixed; weights live in `tf.Variable` and change with `assign`.
- `reduce_` functions remove the axis you name.
- `None` in a shape is the free batch size, and a single example still needs a batch axis.

### Questions

Question: What is the difference between tf.constant and tf.Variable?
Answer: A constant tensor never changes. A variable keeps a value that can be updated in place with `assign`, and gradients are tracked for it automatically. Weights of a model are variables.

Question: You call model.predict(x[0]) and get an error about dimensions. Why?
Answer: The model expects a batch, so the first axis is the number of examples. A single row has lost this axis. `x[:1]` keeps it, with size 1.

Question: Why does adding an int tensor and a float tensor fail in TensorFlow?
Answer: The library does not convert types on its own, because silent conversion costs memory and hides mistakes. I convert explicitly with `tf.cast`.

Question: What does None mean in the output shape of a layer?
Answer: The size is not fixed when the model is built. Usually it is the batch size, which may differ between training and prediction or for the last batch. It can also be a sequence length.

## Layers, shapes and counting weights
A Keras model is a chain or a network of layers. If you can say the shape after each layer and count its weights, you can find most mistakes on paper, before you wait for a training run.

### The common layers

| Layer | Input shape, without batch | Output |
|---|---|---|
| `Dense(64)` | `(features,)` | `(64,)` |
| `Conv2D(32, 3, padding="same")` | `(height, width, channels)` | `(height, width, 32)` |
| `MaxPooling2D(2)` | `(height, width, channels)` | half the height and width |
| `GlobalAveragePooling2D()` | `(height, width, channels)` | `(channels,)` |
| `Flatten()` | any | one long row |
| `Embedding(1000, 16)` | `(length,)` whole numbers | `(length, 16)` |
| `LSTM(32)` | `(length, features)` | `(32,)` |
| `Dropout(0.3)` | any | the same |
| `BatchNormalization()` | any | the same |

In TensorFlow, pictures have the color channel last. This is the opposite of PyTorch and a common mistake when you bring data from one to the other.

### Count the weights

```python
def dense(n_in, n_out):
    return n_in * n_out + n_out


def conv(size, c_in, c_out):
    return size * size * c_in * c_out + c_out


print("dense 4 to 16:", dense(4, 16))
print("dense 16 to 3:", dense(16, 3))
print("conv 3x3, 3 to 32:", conv(3, 3, 32))
print("conv 3x3, 32 to 64:", conv(3, 32, 64))
print("flatten 28 x 28 x 64, then dense 128:", dense(28 * 28 * 64, 128))
print("average per channel, then dense 128:", dense(64, 128))
```

Output:
```text
dense 4 to 16: 80
dense 16 to 3: 51
conv 3x3, 3 to 32: 896
conv 3x3, 32 to 64: 18496
flatten 28 x 28 x 64, then dense 128: 6422656
average per channel, then dense 128: 8320
```

Look at the last two lines. Flattening a large feature map before a dense layer creates millions of weights, more than all other layers together. `GlobalAveragePooling2D` reduces each channel to one number and avoids this. `model.summary()` prints these numbers for you.

### Activations

Between two dense layers there must be an activation. Without one, two layers are only one matrix product after another, and that equals a single layer. Use `relu` in hidden layers, or `gelu` in transformers. The last layer depends on the task: none for a number, `sigmoid` for yes or no, `softmax` for one of several classes.

### When weights are created

A layer can make its weights only when it knows the size of its input. With `keras.Input(...)` as the first item, the model is **built** at once and `summary()` works. Without it, the weights appear at the first call. Until then `summary()` shows unbuilt layers, and loading weights fails. So always give an `Input`.

### Layers that act differently in training

`Dropout` sets random values to zero while training, so that the network does not rely on single neurons. `BatchNormalization` uses the mean and spread of the current batch in training and stored averages later. `fit` and `predict` set the right mode. If you call the model yourself, say it: `model(x, training=False)`.

### Look inside

```python
import keras

model = keras.Sequential(
    [
        keras.Input(shape=(4,)),
        keras.layers.Dense(16, activation="relu", name="hidden"),
        keras.layers.Dense(3, name="scores"),
    ]
)
model.summary()
kernel, bias = model.get_layer("hidden").get_weights()
kernel.shape, bias.shape            # (4, 16) and (16,)
```

`get_weights` returns NumPy arrays, `set_weights` puts them back. `layer.trainable = False` freezes a layer. Changes to `trainable` count from the next `compile`, so compile again after them.

### Exercise

A model takes pictures of `(64, 64, 3)`. It has `Conv2D(16, 3, padding="same")`, `MaxPooling2D(2)`, `Conv2D(32, 3, padding="same")`, `GlobalAveragePooling2D()` and `Dense(5)`. Give the shape after each layer and the total number of weights.

### Solution

The shapes are `(64, 64, 16)`, `(32, 32, 16)`, `(32, 32, 32)`, `(32,)` and `(5,)`.

```python
total = (3 * 3 * 3 * 16 + 16) + (3 * 3 * 16 * 32 + 32) + (32 * 5 + 5)
print(total)
```

Output:
```text
5253
```

Pooling layers have no weights. The size of the picture does not appear in the calculation, because a convolution uses the same small kernel everywhere.

### Key points

- Dense: `inputs * outputs + outputs` weights. Convolution: `size * size * c_in * c_out + c_out`.
- TensorFlow puts the channel last.
- `Flatten` before a dense layer can create most of the weights; global pooling avoids it.
- Give an `Input`, so the model is built and `summary()` works.
- Dropout and batch normalization act differently in training and prediction.

### Questions

Question: How many weights has a Dense layer with 100 inputs and 50 units?
Answer: 100 * 50 weights plus 50 biases, so 5,050.

Question: Why do you need an activation function between dense layers?
Answer: A dense layer is a linear step, and a chain of linear steps equals one linear step. The activation adds a bend, so the network can represent curved relations.

Question: Why use GlobalAveragePooling2D and not Flatten?
Answer: Flatten keeps every position, so the next dense layer gets a huge number of weights and overfits easily. The average per channel gives a short vector, works for any picture size and has no weights.

Question: You set layer.trainable = False after compile, and the layer still changes. Why?
Answer: The training step was set up at `compile` with the list of trainable weights. After changing `trainable`, the model must be compiled again.

## Compile, fit, evaluate and predict
Four methods cover most of the daily work. They are easy to call and have a few traps that cost beginners days.

### Compile

```python
import keras

model.compile(
    optimizer=keras.optimizers.Adam(learning_rate=1e-3),
    loss=keras.losses.SparseCategoricalCrossentropy(from_logits=True),
    metrics=[keras.metrics.SparseCategoricalAccuracy(name="acc")],
)
```

You can pass names such as `"adam"` or objects. Objects let you change settings, above all the learning rate, which is the most important one. If the loss jumps, divide the rate by 3 to 10. If it falls very slowly, raise it.

### Fit

```python
history = model.fit(
    x_train, y_train,
    epochs=30,
    batch_size=64,
    validation_data=(x_val, y_val),
)
history.history["val_loss"]         # one number per epoch
```

What happens in one step can be written in a few lines. This is a complete training of a linear model, the same loop that `fit` runs for you:

```python
import numpy as np

rng = np.random.default_rng(0)
x = rng.normal(size=(256, 3))
y = x @ np.array([1.0, -2.0, 0.5]) + 4.0
w, b = np.zeros(3), 0.0

for epoch in range(1, 9):
    order = rng.permutation(256)                # shuffle each epoch
    for start in range(0, 256, 32):             # batches of 32
        rows = order[start : start + 32]
        error = x[rows] @ w + b - y[rows]
        w -= 0.1 * 2 * x[rows].T @ error / 32
        b -= 0.1 * 2 * error.mean()
    if epoch in (1, 2, 4, 8):
        loss = ((x @ w + b - y) ** 2).mean()
        print(f"epoch {epoch}: loss {loss:.4f}")
print(w.round(2), round(b, 2))
```

Output:
```text
epoch 1: loss 0.7491
epoch 2: loss 0.0309
epoch 4: loss 0.0001
epoch 8: loss 0.0000
[ 1.  -2.   0.5] 4.0
```

### Validation, and the trap in validation_split

`validation_split=0.2` takes the **last** 20 percent of the rows, before any shuffling. If your data is sorted by class, the validation part contains only the last class, and the numbers make no sense. Shuffle first, or make the split yourself and pass `validation_data`. If rows belong to groups or to a time order, always make it yourself.

### Read the numbers

- Both losses fall: go on.
- Training falls, validation rises: overfitting. Stop earlier, or use dropout, more data or a smaller model.
- Both stay high: the model is too small, the rate is wrong, or the inputs are not scaled.
- Validation is better than training: normal in early epochs, since dropout is active in training, and the training number is an average over the epoch while the weights were still improving.

A second call of `fit` **continues** with the current weights. It does not start again. In a notebook this leads to wrong comparisons. Build the model in a function, and call the function for a fresh start.

### Scale the inputs

Networks learn badly from columns with very different sizes, such as age and income. Bring numbers to a mean of about 0 and a spread of about 1. The layer `keras.layers.Normalization` can do this inside the model:

```python
scale = keras.layers.Normalization()
scale.adapt(x_train)                # learns mean and spread, once
```

Call `adapt` on training rows only, before `fit`. Then put the layer first in the model. A later lesson shows why this also helps in production.

### Evaluate and predict

`model.evaluate(x_test, y_test, return_dict=True)` gives the loss and the metrics on data that played no part in training or in your choices. `model.predict(x)` works in batches and returns a NumPy array. For a few rows inside a loop, call `model(x, training=False)`, because `predict` has a fixed cost for each call.

`predict` returns what the last layer returns. For classes you get scores or shares, not class numbers: use `predict(x).argmax(axis=1)`. For one sigmoid output use `predict(x)[:, 0] > 0.5`.

### Repeatable runs

`keras.utils.set_random_seed(1)` sets the seeds of Python, NumPy and the backend. Small differences can remain on a graphics card. `tf.config.experimental.enable_op_determinism()` removes most of them and makes training slower.

### Exercise

A colleague has 10,000 mails, the first 5,000 normal and the last 5,000 spam. They call `fit(x, y, validation_split=0.3)`. What does the model see, and what do the numbers show?

### Solution

The validation part is the last 3,000 rows, all spam. Training has 5,000 normal mails and 2,000 spam mails. The validation accuracy is really the share of found spam, and it says nothing about normal mails that are wrongly blocked. Shuffle the rows with one common random order for `x` and `y`, or split with equal shares per class.

### Key points

- `compile` sets up, `fit` trains and continues on a second call.
- `validation_split` takes the last rows before shuffling, so shuffle or split yourself.
- Scale the inputs; `Normalization` learns with `adapt` on training rows.
- `predict` returns what the last layer gives, so turn scores into classes yourself.

### Questions

Question: Why can validation_split give misleading results?
Answer: It cuts off the last part of the arrays before shuffling. If rows are sorted by class, time or source, the validation part is not like the training part. I shuffle first, or create the split on purpose, for example by group or by date.

Question: What happens if you call fit twice?
Answer: Training goes on from the current weights and the current state of the optimizer. It is useful for more epochs, but for a fair comparison of settings I must build and compile a new model each time.

Question: The validation loss is lower than the training loss. Is something wrong?
Answer: Usually not. Dropout and similar layers make training harder and are off in validation. The training loss is also an average over the epoch, while validation is measured at its end. If the gap stays large, I check whether the validation rows are easier.

Question: What is the first setting you tune, and how?
Answer: The learning rate. I try values that differ by a factor of about three, for a few epochs each, and take the largest one with a smooth fall of the loss. After that come batch size, model size and regularization.
