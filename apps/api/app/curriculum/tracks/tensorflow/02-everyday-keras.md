---
title: Everyday work with Keras
level: intermediate
---

## Match the loss, the labels and the last layer
A wrong pair of loss and output seldom gives an error. The model just learns badly, and you search for days in the wrong place. This lesson gives the right pairs and explains the numbers you should expect.

### The pairs

| Task | Last layer | Labels | Loss |
|---|---|---|---|
| a number | `Dense(1)` | decimals | `"mse"`, `"mae"` or `Huber()` |
| yes or no | `Dense(1)` | 0 or 1 | `BinaryCrossentropy(from_logits=True)` |
| one of C classes | `Dense(C)` | class numbers | `SparseCategoricalCrossentropy(from_logits=True)` |
| one of C classes | `Dense(C)` | one-hot rows | `CategoricalCrossentropy(from_logits=True)` |
| several tags at once | `Dense(C)` | rows of 0 and 1 | `BinaryCrossentropy(from_logits=True)` |

**One-hot** means that class 2 of 4 is written as `[0, 0, 1, 0]`. "Sparse" in the name of a loss only means that labels are plain class numbers. It has nothing to do with sparse data.

**Logits** are raw scores without softmax or sigmoid. With `from_logits=True` the loss adds this step itself, in a form that is safe against rounding. With a softmax in the model, use the loss without this argument. Never both:

```python
import numpy as np


def softmax(z):
    e = np.exp(z - z.max(axis=1, keepdims=True))
    return e / e.sum(axis=1, keepdims=True)


def loss(p, labels):
    return float(-np.log(p[np.arange(len(labels)), labels]).mean())


scores = np.array([[8.0, 0.0, 0.0], [0.0, 9.0, 0.0]])
labels = np.array([0, 1])
print("right:       ", round(loss(softmax(scores), labels), 4))
print("softmax twice:", round(loss(softmax(softmax(scores)), labels), 4))
print("knows nothing:", round(loss(softmax(np.zeros((2, 3))), labels), 4))
```

Output:
```text
right:        0.0005
softmax twice: 0.5517
knows nothing: 1.0986
```

The model is nearly perfect, but with softmax twice the loss stays at 0.55 and cannot go lower with three classes. The last line gives a useful check: a new classifier should start near `log(C)`, which is 1.10 for 3 classes and 2.30 for 10.

### Metrics

A **metric** is only for people. It does not influence training. For yes or no there is one trap. The built-in accuracy, `Precision` and `Recall` expect probabilities and cut at 0.5. With logits the right cut would be 0, so these numbers are wrong. The simple way out: end the model with `Dense(1, activation="sigmoid")` and use `BinaryCrossentropy()` without the argument. Then all metrics fit. For uneven classes, `AUC(curve="PR")` is a good number to watch. It also accepts `from_logits=True`.

### Rare classes

`fit(..., class_weight={0: 1.0, 1: 9.0})` makes errors on class 1 count nine times as much. The predicted probabilities then become too high, so choose the cut on validation data. `sample_weight` gives each row its own weight.

### Your own loss and metric

A loss is a function of the truth and the prediction that returns one number per row. It must be built from operations with a gradient:

```python
import keras
from keras import ops


@keras.saving.register_keras_serializable()
def late_is_worse(y_true, y_pred):
    error = ops.cast(y_true, y_pred.dtype) - y_pred
    cost = ops.where(error > 0, 3.0 * error, -error)
    return ops.mean(cost, axis=-1)


model.compile(optimizer="adam", loss=late_is_worse, metrics=["mae"])
```

Here a prediction that is too low costs three times as much as one that is too high. The decorator lets Keras find the function when a saved model is loaded. Rounding, `argmax` and plain accuracy have no useful gradient, so they cannot be a loss.

### Exercise

A model has `Dense(4, activation="softmax")`, labels such as 0, 1, 2 and 3, and `loss="categorical_crossentropy"`. `fit` stops with a message about incompatible shapes. Give two ways to fix it.

### Solution

The loss expects one-hot rows of shape `(N, 4)`, and the labels are plain numbers. Either change the loss to `"sparse_categorical_crossentropy"`, which is simpler and needs less memory, or change the labels with `keras.utils.to_categorical(y, 4)`. One-hot rows are needed only when a label is a mixture, such as 0.9 and 0.1.

### Key points

- Last layer, label format and loss always go together.
- Use logits with `from_logits=True`, or softmax without it, never both.
- A classifier that knows nothing has a loss near `log(C)`.
- Metrics are for people; accuracy, precision and recall need probabilities and not logits.
- Register your own losses, so that saved models can be loaded.

### Questions

Question: What is the difference between categorical and sparse categorical cross-entropy?
Answer: They calculate the same loss. The first expects one-hot rows as labels, the second plain class numbers. Sparse labels need less memory, one-hot labels allow mixtures such as smoothed labels.

Question: What does from_logits=True mean?
Answer: The model returns raw scores, and the loss applies softmax or sigmoid itself with a stable formula. If the model already ends with softmax, the argument must stay False, or the step is done twice and learning suffers.

Question: Your binary model with logits shows 50 percent accuracy although the loss falls well. What do you check?
Answer: Whether the metric expects probabilities. The built-in accuracy cuts at 0.5, while raw scores must be cut at 0. A sigmoid at the end of the model, with the loss set to match, solves it. I also compute the accuracy by hand on one batch to confirm.

Question: Why can accuracy not be used as a loss?
Answer: It changes in jumps. A small change of a weight usually does not change it at all, so the gradient is zero and gives no direction. Cross-entropy changes smoothly and falls when the right class gets a higher share.

## Connect layers with the functional API
`Sequential` is a single line of layers. Real problems often have several inputs, such as a picture and a price, or several outputs, such as the kind of a damage and its cost. The **functional API** describes a model as a graph.

### Call a layer on a tensor

```python
import keras
from keras import layers

numbers = keras.Input(shape=(6,), name="numbers")
shop = keras.Input(shape=(1,), dtype="int32", name="shop")

s = layers.Embedding(input_dim=200, output_dim=8)(shop)
s = layers.Flatten()(s)
x = layers.Concatenate()([numbers, s])
x = layers.Dense(64, activation="relu")(x)
x = layers.Dropout(0.2)(x)
sales = layers.Dense(1, name="sales")(x)
closed = layers.Dense(1, activation="sigmoid", name="closed")(x)

model = keras.Model(inputs=[numbers, shop], outputs=[sales, closed])
```

A layer is created first and then called: `Dense(64)(x)` means "make the layer, then apply it to x". Keras notes the connections. `keras.Model` takes the start and the end and finds everything between.

An **embedding** is a table with one learned row per shop. The number of the shop picks its row of 8 numbers. That is much better than feeding the shop number itself, which would claim that shop 100 is twice shop 50.

### Train with names

Names let you pass data and losses as dictionaries, which prevents mix-ups:

```python
model.compile(
    optimizer="adam",
    loss={"sales": "mse", "closed": "binary_crossentropy"},
    loss_weights={"sales": 1.0, "closed": 0.2},
    metrics={"closed": ["accuracy"]},
)
model.fit(
    {"numbers": x_numbers, "shop": x_shop},
    {"sales": y_sales, "closed": y_closed},
    epochs=10, batch_size=64, validation_split=0.1,
)
```

The total loss is the weighted sum. Choose the weights so that no single loss is much larger than the others, or the model works only for that one.

### Skip connections

Deep chains are hard to train. A **skip connection** adds the input of a block to its output, so the block learns only a change, and gradients have a short way back:

```python
def block(x, units):
    y = layers.Dense(units, activation="relu")(x)
    y = layers.Dense(units)(y)
    return layers.Add()([x, y])         # shapes must be equal
```

The calculation itself is easy to follow in NumPy. With the last layer near zero, the block passes its input on unchanged:

```python
import numpy as np

x = np.array([[1.0, -2.0, 3.0]])
w1 = np.array([[0.5, 0.0, 0.2], [0.1, 0.3, 0.0], [0.0, 0.4, 0.1]])
for size in (0.0, 0.1):
    w2 = np.eye(3) * size
    y = np.maximum(x @ w1, 0) @ w2
    print("last weights", size, "->", (x + y).round(2))
```

Output:
```text
last weights 0.0 -> [[ 1. -2.  3.]]
last weights 0.1 -> [[ 1.03 -1.94  3.05]]
```

### Share and reuse

Call the same layer object on two inputs, and both use the same weights. You need this to compare two texts or pictures with the same reader. A whole model can be called like a layer too. And since the graph is known, you can cut out a part: `keras.Model(model.inputs, model.get_layer("dense").output)` returns the values in the middle, useful for search or for looking inside.

### Write a class when you must

For loops, conditions or unusual flows, subclass:

```python
class Residual(layers.Layer):
    def __init__(self, units, **kwargs):
        super().__init__(**kwargs)
        self.units = units
        self.first = layers.Dense(units, activation="relu")
        self.second = layers.Dense(units)

    def call(self, x):
        return x + self.second(self.first(x))

    def get_config(self):
        return {**super().get_config(), "units": self.units}
```

`__init__` creates parts, `call` connects them, and `get_config` returns the arguments, so the layer can be saved and built again. If the layer needs its own weights with a size that depends on the input, create them in `build(self, input_shape)` with `self.add_weight(...)`.

| Style | Good for | Weak point |
|---|---|---|
| Sequential | one straight chain | no branches |
| Functional | nearly everything | no Python loops over data |
| Subclassing | unusual flow | no `summary` of the inside, more work to save |

Prefer the functional style, with your own small layers inside.

### Exercise

You want to estimate the price of a flat from 8 numbers and one photo of `(128, 128, 3)`. Describe the model in the functional style, layer by layer.

### Solution

The photo goes through a pretrained image network with global average pooling, or a few convolution blocks, to a vector such as 64 numbers. The 8 numbers go through `Normalization` and `Dense(32, relu)`. `Concatenate` joins both to 96 numbers, then `Dense(64, relu)`, `Dropout(0.3)` and `Dense(1)`. Train on the logarithm of the price. As a check, train with only the numbers too, since the photo must earn its cost.

### Key points

- The functional API builds a graph: call layers on tensors and give `keras.Model` the start and the end.
- Named inputs and outputs let you pass data and losses as dictionaries.
- Use an embedding for ids, never the plain number.
- Your own layers need `get_config` to be saved.

### Questions

Question: When do you need the functional API and not Sequential?
Answer: With several inputs or outputs, skip connections, shared layers or branches. Sequential can only describe one chain where each layer has one input and one output.

Question: What is an embedding layer?
Answer: A table with one learned vector per id. The input is whole numbers, and each picks its row. Ids that behave alike get similar vectors during training. It replaces one-hot columns when there are many values.

Question: A model has two losses, and only one task gets good. What do you change?
Answer: The scale of the losses probably differs, so the larger one controls the shared layers. I set `loss_weights`, or scale the targets, so both contributions are of similar size, and watch the validation measure of each task.

Question: Why does a custom layer need get_config?
Answer: When a model is saved, Keras stores the arguments of each layer. `get_config` returns them, and loading calls the constructor with them. Without it, the layer cannot be built again from the file.

## Callbacks and tools against overfitting
You cannot sit next to a training run and stop it at the right moment. A **callback** is an object that `fit` calls at fixed moments: after each batch, after each epoch, at the end.

### The most useful ones

```python
import keras

callbacks = [
    keras.callbacks.EarlyStopping(
        monitor="val_loss", patience=8, restore_best_weights=True
    ),
    keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.3, patience=3),
    keras.callbacks.ModelCheckpoint("best.keras", save_best_only=True),
    keras.callbacks.TensorBoard(log_dir="logs/run1"),
]
model.fit(
    x_train, y_train, epochs=300,
    validation_data=(x_val, y_val), callbacks=callbacks,
)
```

- `EarlyStopping` ends training when the watched value has not improved for `patience` epochs. Set `restore_best_weights=True`, or you may keep weights from a worse epoch.
- `ReduceLROnPlateau` lowers the learning rate when progress stops. Its patience must be shorter than the one for stopping.
- `ModelCheckpoint` writes the best model to disk, so a crash costs little. `BackupAndRestore` lets an interrupted `fit` go on where it stopped.
- `TensorBoard` writes curves that you open with `tensorboard --logdir logs`.

This is the logic of early stopping. Follow it with a pencil:

```python
val_loss = [0.90, 0.71, 0.64, 0.66, 0.61, 0.63, 0.62, 0.65, 0.60, 0.58]
patience, best, waited, best_epoch = 3, float("inf"), 0, 0
for epoch, value in enumerate(val_loss, start=1):
    if value < best:
        best, best_epoch, waited = value, epoch, 0
    else:
        waited += 1
    if waited == patience:
        print("stopped after epoch", epoch)
        break
print("best epoch", best_epoch, "loss", best)
```

Output:
```text
stopped after epoch 8
best epoch 5 loss 0.61
```

The loss would have improved again in epoch 9. A small patience stops too early when the curve is noisy. A large one costs only time, since the best weights are kept.

### Your own callback

```python
class StopOnBadLoss(keras.callbacks.Callback):
    def on_epoch_end(self, epoch, logs=None):
        if logs["loss"] > 10:
            print("loss too high, stopping")
            self.model.stop_training = True
```

Other moments are `on_train_begin`, `on_batch_end` and so on. `logs` holds the loss and metrics. `TerminateOnNaN` is ready-made and stops when the loss is not a number.

### Learning rate schedules

A schedule changes the rate by step and not by result: `keras.optimizers.schedules.CosineDecay(1e-3, decay_steps=10000)` in place of a number for `learning_rate`. `decay_steps` counts batches, not epochs. Do not combine a schedule with `ReduceLROnPlateau`, because both want to set the rate, and this gives an error.

### Against overfitting

In the order in which I would try them:

1. More or more varied data, for pictures with augmentation.
2. Early stopping.
3. A smaller model.
4. `Dropout(0.2)` to `Dropout(0.5)` before the last dense layers.
5. Weight decay: `keras.optimizers.AdamW(weight_decay=1e-4)`, or `kernel_regularizer=keras.regularizers.L2(1e-4)` on a layer.

With `kernel_regularizer`, the penalty is part of the reported loss, so the training loss may be higher than you expect. Add one tool at a time and compare the best validation loss, or you will not know which one helped. If the training loss itself is high, none of these tools is right: the model does not even fit the data it sees, and then it needs more capacity, a better learning rate or better inputs.

### Search for good settings

To compare many settings, put the model into a function that takes them as arguments and returns a compiled model. A simple loop over ten random choices is a good start. The package `keras-tuner` does this for you: it calls your function with a `hp` object, `hp.Choice("units", [32, 64, 128])` gives a value, and the tuner keeps a list of results. Each try needs a fresh model and the same validation data. Keep the test data out of it, since the best of many tries is always a little lucky.

### Exercise

With `patience=3` and the rate reducer also at `patience=3`, training always ends at the moment the learning rate falls. Explain and fix it.

### Solution

Both callbacks count the same epochs without progress. When three have passed, the rate is lowered and training stops together, so the lower rate is never used. Give early stopping more patience, for example 8 to 10, and the reducer 3. Then there is time for two lower rates before the end.

### Key points

- Callbacks act during `fit`: stop, save, lower the rate, log.
- `restore_best_weights=True` returns to the best epoch.
- The patience for stopping must be longer than the one for lowering the rate.
- Schedules count steps, not epochs.
- Fight overfitting with data first and penalties last.

### Questions

Question: What does patience in EarlyStopping mean, and how do you choose it?
Answer: It is the number of epochs without improvement before training stops. Validation curves are noisy, so a very small value stops too early. I look at how long flat phases last in a test run and choose clearly more, with the best weights restored.

Question: Why use both EarlyStopping and ModelCheckpoint?
Answer: The first keeps the best weights in memory and ends the run. The second writes them to disk, so they survive a crash and can be used by another program. In short runs one of them is enough.

Question: Which value should EarlyStopping watch?
Answer: A value on validation data, usually `val_loss`, since the training loss nearly always falls. For uneven classes I may watch the area under the precision and recall curve, and then I must set `mode="max"`.

Question: How does dropout reduce overfitting?
Answer: In each training step it sets a random part of the values to zero. No neuron can rely on one certain other neuron, so the network learns more robust features. In prediction all neurons are active.

## Input pipelines with tf.data
Arrays in memory are fine for small data. When pictures lie on disk, when preparation is slow, or when the data is larger than memory, the graphics card waits for the next batch. `tf.data` builds a pipeline that loads and prepares batches while the model trains.

### A chain of steps

```python
import tensorflow as tf

AUTO = tf.data.AUTOTUNE


def load(path, label):
    data = tf.io.read_file(path)
    picture = tf.io.decode_jpeg(data, channels=3)
    picture = tf.image.resize(picture, (160, 160)) / 255.0
    return picture, label


train = (
    tf.data.Dataset.from_tensor_slices((paths, labels))
    .shuffle(len(paths), seed=1)
    .map(load, num_parallel_calls=AUTO)
    .batch(32)
    .prefetch(AUTO)
)
model.fit(train, epochs=10, validation_data=val)
```

- `from_tensor_slices` gives one element per row.
- `shuffle` mixes. Here paths are mixed, which are small, so the buffer can hold all of them.
- `map` prepares each element, several at a time. `AUTOTUNE` lets TensorFlow choose how many.
- `batch` joins 32 elements.
- `prefetch` prepares the next batch while the model works on the current one. It belongs at the end.

A dataset already has batches, so do not pass `batch_size` to `fit`.

### The order decides

`shuffle(n)` keeps a buffer of `n` elements and picks from it at random. With a small buffer and sorted data, hardly anything gets mixed. This plain Python version behaves the same way:

```python
import random


def shuffle(items, buffer_size, seed=0):
    rng, buffer = random.Random(seed), []
    for item in items:
        buffer.append(item)
        if len(buffer) == buffer_size:
            yield buffer.pop(rng.randrange(buffer_size))
    while buffer:
        yield buffer.pop(rng.randrange(len(buffer)))


rows = ["a"] * 6 + ["b"] * 6
print("buffer  2:", "".join(shuffle(rows, 2)))
print("buffer 12:", "".join(shuffle(rows, 12)))
```

Output:
```text
buffer  2: aaaaabbbbabb
buffer 12: bbaabaabbbaa
```

Rules for the order:

1. Shuffle before `batch`. After it, only whole batches change places.
2. `cache()` keeps the results of the steps before it after the first epoch, in memory or in a file. Put it after slow fixed steps and **before** shuffling and random changes. If random changes come first, every epoch sees the same "random" pictures.
3. Random changes after the cache, then batch, then prefetch.
4. For very cheap steps, use `batch` first and then a `map` on whole batches, which has fewer calls.

### Ready-made sources

- `keras.utils.image_dataset_from_directory("photos", image_size=(160, 160), batch_size=32)` reads one folder per class.
- `tf.data.TextLineDataset` reads lines, and `tf.data.experimental.make_csv_dataset` reads tables.
- `tf.data.Dataset.from_generator` wraps any Python generator. It needs an `output_signature` and runs in Python, so it is slow. Use it for unusual sources only.
- **TFRecord** files hold many examples in one file, as `tf.train.Example` records. Reading a few large files is much faster than a million small ones, mainly over a network. Write them with `tf.io.TFRecordWriter`, and read them with `tf.data.TFRecordDataset(files)` and `tf.io.parse_single_example`.

### Look at it

`for x, y in train.take(1): print(x.shape, y.shape)` shows one batch. Always do this first, and draw a few pictures with their labels. `train.cardinality()` gives the number of batches, if it is known.

Code inside `map` runs as a graph and not as normal Python. A Python `print` shows only once, and NumPy functions do not work on the tensors. Use `tf` functions. `tf.py_function` can wrap Python code when there is no other way, at a loss of speed.

### Exercise

Put these steps into a good order for training: `batch(64)`, `map(random_crop)`, `prefetch(AUTO)`, `cache()`, `map(decode_and_resize)`, `shuffle(5000)`. The decoded pictures fit in memory.

### Solution

`map(decode_and_resize)`, `cache()`, `shuffle(5000)`, `map(random_crop)`, `batch(64)`, `prefetch(AUTO)`. Decoding is slow and always gives the same result, so it is cached. Shuffling and the crop differ in each epoch, so they come after the cache. Prefetch is last, so that finished batches wait for the model.

### Key points

- A pipeline is a chain: source, shuffle, map, batch, prefetch.
- The shuffle buffer must be large, or sorted data stays sorted.
- Cache fixed work, and place random work after the cache.
- Use `num_parallel_calls=AUTOTUNE`, and end with `prefetch`.
- Code in `map` is a graph, so use `tf` operations there.

### Questions

Question: What does prefetch do?
Answer: It prepares one or more batches in the background while the model trains on the current one. Without it, loading and training take turns, and the graphics card is idle during loading.

Question: Your sorted dataset uses shuffle(100) and the model trains poorly. Why?
Answer: The buffer holds only 100 neighbors, so rows of the same class stay together and most batches have only one class. I use a buffer as large as the dataset, or shuffle the file names or indexes before loading.

Question: Where do you place cache, and why?
Answer: After expensive steps that always give the same result, such as decoding, and before shuffling and augmentation. Otherwise the random results of the first epoch are stored and repeated. The cached data must fit in memory or on a fast disk.

Question: When is TFRecord worth the effort?
Answer: With very many small files or data on a network store. Opening files is then the bottleneck, and a few large files that are read in order are much faster. For small data in memory it adds work without gain.

## Pictures: convolution, augmentation and pretrained models
A network for pictures should find a pattern wherever it appears. A **convolution** slides a small table of weights over the picture and uses the same weights everywhere. So it needs few weights and does not care about the position.

### A small network

```python
import keras
from keras import layers

augment = keras.Sequential(
    [
        layers.RandomFlip("horizontal"),
        layers.RandomRotation(0.05),
        layers.RandomZoom(0.1),
    ]
)
inputs = keras.Input(shape=(160, 160, 3))
x = augment(inputs)
x = layers.Rescaling(1 / 255)(x)
for filters in (32, 64, 128):
    x = layers.Conv2D(filters, 3, padding="same", use_bias=False)(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)
    x = layers.MaxPooling2D(2)(x)
x = layers.GlobalAveragePooling2D()(x)
x = layers.Dropout(0.3)(x)
model = keras.Model(inputs, layers.Dense(5)(x))
```

The picture gets smaller, 160, 80, 40, 20, while the number of channels grows. So the model trades the exact position of a pattern for a richer description of it. Early layers find edges, later ones find shapes. `BatchNormalization` keeps the values in a good range. It has its own shift, so the convolution needs no bias.

**Augmentation** changes each picture a little at random, so the model sees a new version in each epoch. As layers, these changes run only in training and are switched off in prediction. Choose only changes that keep the label: a number 6 turned by half a circle is a 9.

### What pooling and stride do to the size

```python
def out_size(size, kernel, stride=1, padding="valid"):
    if padding == "same":
        return -(-size // stride)               # round up
    return (size - kernel) // stride + 1


print(out_size(160, 3, padding="same"), out_size(160, 3))
print(out_size(160, 3, stride=2, padding="same"), out_size(161, 2, stride=2))
```

Output:
```text
160 158
80 80
```

`"same"` adds zeros at the edge, so the size only shrinks through the stride. `"valid"` adds nothing.

### Use what others have trained

With a few hundred or thousand pictures, do not start from zero. A model that was trained on a very large collection already knows edges, textures and shapes.

```python
base = keras.applications.EfficientNetV2B0(
    include_top=False, weights="imagenet", input_shape=(160, 160, 3)
)
base.trainable = False

inputs = keras.Input(shape=(160, 160, 3))
x = augment(inputs)
x = base(x, training=False)
x = layers.GlobalAveragePooling2D()(x)
model = keras.Model(inputs, layers.Dense(5)(layers.Dropout(0.3)(x)))
loss = keras.losses.SparseCategoricalCrossentropy(from_logits=True)
model.compile(keras.optimizers.Adam(1e-3), loss, metrics=["accuracy"])
model.fit(train, validation_data=val, epochs=10)

base.trainable = True                       # second phase: fine-tuning
model.compile(keras.optimizers.Adam(1e-5), loss, metrics=["accuracy"])
model.fit(train, validation_data=val, epochs=10)
```

1. `include_top=False` leaves out the old last layer. Add your own.
2. First train only the new layer. Its random start would otherwise send large errors into the good weights.
3. Then unfreeze and train everything with a very small rate. Compile again after changing `trainable`.
4. `training=False` keeps the stored averages of batch normalization, also in the second phase. With small batches, new averages would damage the model.

Each model family expects its own input range. This one contains the scaling and wants 0 to 255. Others need the matching `preprocess_input` function. A wrong range gives no error and poor results, so look it up.

### Exercise

A model for skin pictures reaches 91 percent in validation. The photos come from 300 patients with about 10 photos each, split at random. What is your doubt, and what do you do about it?

### Solution

Photos of one patient are in both parts. The model can recognize the skin, the lamp or the background, so 91 percent is probably too high. Split by patient, for example 240 for training and 60 for validation, and train again. Then look at the errors by skin tone and by camera, since a good average can hide a weak group.

### Key points

- Convolutions share weights over the picture, so they need few and find patterns anywhere.
- Augmentation layers act only in training and must keep the label.
- With little data, start from a pretrained model: train the new head, then fine-tune with a tiny rate.
- Keep batch normalization in prediction mode while fine-tuning.
- Use the input range that belongs to the pretrained model.

### Questions

Question: Why do you freeze the pretrained layers at first?
Answer: The new last layer starts with random weights, so its first errors are large. If they flowed into the pretrained layers, they would destroy useful features. After the head has learned, all layers can be adjusted with a small rate.

Question: What does data augmentation do, and where can it hurt?
Answer: It creates changed versions of training pictures, so the model learns what does not matter, such as position or light. It hurts when a change alters the label, for example mirrored text, or makes pictures that never appear in use.

Question: Why is training=False passed to the base model during fine-tuning?
Answer: It keeps batch normalization on its stored averages. With small batches the statistics of the batch are noisy and different from the ones the weights were trained with. Updating them would make results worse.

Question: How do you get from (20, 20, 128) features to 5 classes with few weights?
Answer: GlobalAveragePooling2D gives 128 numbers, and Dense(5) needs 128 * 5 + 5 = 645 weights. Flatten would give 51,200 numbers and more than 256,000 weights.

## Text and sequences
Words, sensor values and clicks have an order and different lengths. This lesson shows the way from text to numbers and which layers read a sequence.

### From text to numbers inside the model

```python
import keras
from keras import layers

vectorize = layers.TextVectorization(
    max_tokens=10000, output_mode="int", output_sequence_length=60
)
vectorize.adapt(train_texts)            # builds the vocabulary

model = keras.Sequential(
    [
        layers.Embedding(10000, 64, mask_zero=True),
        layers.Bidirectional(layers.LSTM(64)),
        layers.Dropout(0.3),
        layers.Dense(4),
    ]
)
train_ids = vectorize(train_texts)      # shape (N, 60), whole numbers
```

`TextVectorization` lowers the case, removes punctuation, splits at spaces and gives each word a number. Number 0 is for padding and 1 for unknown words. Longer texts are cut, shorter ones filled with 0. In NumPy terms:

```python
import numpy as np

vocab = {"": 0, "[UNK]": 1, "the": 2, "parcel": 3, "is": 4, "late": 5}


def encode(text, length=6):
    ids = [vocab.get(word, 1) for word in text.lower().split()][:length]
    return ids + [0] * (length - len(ids))


batch = np.array([encode("The parcel is very late"), encode("late")])
mask = batch != 0
vectors = np.arange(12.0).reshape(6, 2)[batch]          # an embedding table
mean = (vectors * mask[..., None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
print(batch)
print(mean)
```

Output:
```text
[[2 3 4 1 5 0]
 [5 0 0 0 0 0]]
[[ 6.  7.]
 [10. 11.]]
```

The second text has one word. Without the mask, five padding vectors would be averaged in. `mask_zero=True` passes this information through the model: recurrent layers then skip the padded steps, and `GlobalAveragePooling1D` ignores them. `Conv1D` does not use a mask.

Call `adapt` on training texts only.

### Layers that read in order

An **LSTM** reads step by step and keeps a memory. Gates decide what to forget and what to store, so information survives over many steps. A **GRU** is similar with fewer weights.

- `LSTM(64)` returns the last state, `(N, 64)`, for one answer per text.
- `LSTM(64, return_sequences=True)` returns the state at each step, `(N, 60, 64)`. You need it below a second LSTM and for one answer per word.
- `Bidirectional` reads from both ends. Use it when the whole text is known, never to predict the next value.

For a very fast baseline, replace the LSTM by `GlobalAveragePooling1D()`. For sorting short texts by topic, this is often almost as good.

### Attention

A recurrent layer must pass everything through one memory. **Attention** lets each word look at all others directly: it computes how well words fit together, turns this into shares and takes a weighted average. `MultiHeadAttention` does this several times in parallel. A **transformer** block joins it with a small dense network, normalization and skip connections:

```python
def transformer_block(x, heads=4, width=64, wide=256):
    a = layers.LayerNormalization()(x)
    a = layers.MultiHeadAttention(heads, width // heads)(a, a)
    x = layers.Add()([x, a])
    f = layers.LayerNormalization()(x)
    f = layers.Dense(wide, activation="gelu")(f)
    f = layers.Dense(width)(f)
    return layers.Add()([x, f])
```

Attention does not know the order of words, so add a second embedding for the position to the word vectors first. To predict the next word, pass `use_causal_mask=True`, so that no word sees the future. For real text tasks, start from a pretrained transformer, for example through the package `keras-hub`, and fine-tune it as with pictures.

### Numbers over time

For a forecast, cut the series into windows: the last 24 hours are the input, the next hour is the target. `keras.utils.timeseries_dataset_from_array` builds them. Split by time before you cut windows, or neighboring windows overlap between training and validation. Always compare with two baselines: "same as the last value" and "same as one day ago". Many networks lose against the second.

### Exercise

You stack two LSTM layers: `LSTM(64)` and then `LSTM(32)`. Keras reports "expected ndim=3, found ndim=2". Why, and how do you fix it?

### Solution

The first layer returns only its last state, of shape `(N, 64)`. The second needs a sequence, `(N, steps, features)`. Write `LSTM(64, return_sequences=True)` for the first. The last LSTM keeps the default, if you need one answer per text.

### Key points

- Text becomes numbers with a vocabulary, and an embedding turns numbers into vectors.
- Padding makes lengths equal, and a mask keeps it out of the result.
- `return_sequences=True` gives an output for each step.
- Attention looks at all positions at once and needs added position information.
- For forecasts, split by time and beat the simple baselines first.

### Questions

Question: What does mask_zero=True do in an Embedding layer?
Answer: It marks positions with the number 0 as padding and passes this mask to later layers. An LSTM then skips these steps, so the result of a short text does not depend on how much it was filled up.

Question: When do you need return_sequences=True?
Answer: When the next layer needs all steps, such as another recurrent layer or attention, or when each step needs its own answer, such as a tag for each word. For one answer per text, the last state is enough.

Question: Why does a transformer need position information?
Answer: Attention compares contents and does not see where a word stands. With the same words in another order, it would produce the same values. A position embedding or a similar signal adds the order.

Question: How do you build training data for a forecast without cheating?
Answer: I cut the series by date first and make windows inside each part, with a gap if windows overlap. Scaling values come from the training part only. The target lies after the window, and all features must be known at the time of the forecast.
