---
title: TensorFlow and Keras
group: data
summary: Build models with Keras, feed them well and serve them without surprises.
aliases: TensorFlow, Keras, tf.keras
---

# Basic

## Building a model from layers
Keras is the high level interface of TensorFlow. A model is a set of layers, and each layer turns its input into an output that the next layer reads. `Sequential` is enough when the layers form a single line. Use the functional style when there are several inputs or branches. Without an activation such as `relu` between them, two dense layers can do no more than one, because a chain of linear steps is still linear. The shape you give is for one example, without the batch size. Call `summary()` to see the output shape and the number of weights in each layer.

```python
import keras

model = keras.Sequential(
    [
        keras.Input(shape=(4,)),
        keras.layers.Dense(16, activation="relu"),
        keras.layers.Dense(3),
    ]
)
model.summary()
# First dense layer: 4 * 16 + 16 = 80 weights
# Second dense layer: 16 * 3 + 3 = 51 weights
```

Question: Why do you put an activation such as relu between dense layers?
Answer: A dense layer is a linear step, and several linear steps in a row are equal to one. The activation adds a bend between them, so the model can learn patterns that are not straight lines.

## Compile, fit and evaluate
`compile` sets three things: the optimizer, which changes the weights, the loss, which the training makes small, and the metrics, which are numbers for people to read. `fit` then trains for several epochs, each one a full pass over the data. The loss must match the labels and the output. With whole number labels use sparse categorical cross-entropy, and with one-hot labels use the plain categorical one. If the last layer has no softmax, pass `from_logits=True`. A wrong match often gives no error, only a model that learns badly. Watch the validation loss next to the training loss.

```python
import keras

model.compile(
    optimizer=keras.optimizers.Adam(learning_rate=1e-3),
    loss=keras.losses.SparseCategoricalCrossentropy(from_logits=True),
    metrics=["accuracy"],
)
history = model.fit(x_train, y_train, epochs=20, batch_size=32, validation_split=0.2)
model.evaluate(x_test, y_test)
```

Question: What is the difference between the loss and a metric?
Answer: The loss is what the optimizer makes smaller, so it must be smooth enough to give useful gradients. A metric such as accuracy is only reported so that people can judge the model.

# Intermediate

## Callbacks and early stopping
A callback runs at set moments during `fit`, such as the end of each epoch. `EarlyStopping` watches the validation loss and ends the training when it has not improved for some epochs, which saves time and limits overfitting. Set `restore_best_weights=True`, or you may keep the weights from the last epoch, which are worse than the best ones. `ModelCheckpoint` saves the best model so far, so a crash does not cost you the whole run. `ReduceLROnPlateau` lowers the learning rate when progress stops. Note that `validation_split` takes the last part of the data before shuffling, so sorted data gives a misleading validation set.

```python
import keras

callbacks = [
    keras.callbacks.EarlyStopping(monitor="val_loss", patience=5, restore_best_weights=True),
    keras.callbacks.ModelCheckpoint("best.keras", save_best_only=True),
]
model.fit(
    x_train,
    y_train,
    epochs=200,
    validation_data=(x_val, y_val),
    callbacks=callbacks,
)
```

Question: What does patience do in EarlyStopping, and what goes wrong if it is too small?
Answer: It is the number of epochs without improvement to wait before stopping. The validation loss moves up and down a little, so a very small value can stop the training before the model has finished learning.

## Input pipelines with tf.data
If the data does not fit in memory, or preparing it is slow, use `tf.data`. A dataset is a chain of steps that produces batches while the model trains. Order matters. Cache after expensive fixed steps and before random changes, or every epoch sees the same random picture. Shuffle single examples before you batch them, because shuffling after `batch` only reorders whole batches. `shuffle` mixes inside a buffer, so a small buffer on sorted data mixes very little. End with `prefetch`, so the next batch is prepared while the current one trains. `num_parallel_calls` spreads the work over several processor cores.

```python
import tensorflow as tf

dataset = (
    tf.data.Dataset.from_tensor_slices((paths, labels))
    .map(load_image, num_parallel_calls=tf.data.AUTOTUNE)
    .cache()
    .shuffle(10_000)
    .map(random_flip, num_parallel_calls=tf.data.AUTOTUNE)
    .batch(64)
    .prefetch(tf.data.AUTOTUNE)
)
model.fit(dataset, epochs=10)
```

Question: Why does the cache step come before the random flip and not after it?
Answer: The cache stores the result once and repeats it. If the flip came first, every epoch would see the same flipped pictures, so the random changes would add no variety.

# Advanced

## Graphs, tracing and retracing
Normal TensorFlow code runs line by line. `tf.function` turns a Python function into a graph, which can be optimized and run without Python. To do that, TensorFlow calls your function once with symbolic inputs, called tracing, and then reuses the graph. So Python side effects, such as `print` or adding to a list, happen only while tracing, and an `if` on a plain Python value is fixed at that time. A new input shape or type causes a new trace, and so does each new Python number passed as an argument. Constant retracing can be slower than no graph at all. Pass tensors, not Python numbers, and set an `input_signature` when batch sizes vary.

```python
import tensorflow as tf


@tf.function(input_signature=[tf.TensorSpec(shape=[None], dtype=tf.float32)])
def mean_square(values):
    print("tracing")  # Python: runs while tracing
    tf.print("running")  # TensorFlow: runs on every call
    return tf.reduce_mean(values**2)


mean_square(tf.constant([1.0, 2.0]))
mean_square(tf.constant([1.0, 2.0, 3.0]))
```

Question: A Python print inside a tf.function shows its text once, although you call the function many times. Why?
Answer: The Python code runs only when the function is traced into a graph. Later calls run the graph without Python, so print does not run again. Use tf.print to print on every call.

## Keep preprocessing with the model
A common production fault is a difference between how data was prepared in training and how the server prepares it. The model gets numbers on another scale and gives bad answers without an error. Put the preparation inside the model where you can. A `Normalization` layer learns the mean and spread with `adapt`, on training data only, and is saved with the weights. Use the `.keras` format to save a model you will load again in Python. Use `export` to write a SavedModel with a fixed prediction function for a serving system. Custom layers need `get_config`, or loading fails. Compare the exported model with the original on the same rows before release.

```python
import keras

scale = keras.layers.Normalization()
scale.adapt(x_train)

model = keras.Sequential(
    [
        keras.Input(shape=(4,)),
        scale,
        keras.layers.Dense(16, activation="relu"),
        keras.layers.Dense(1),
    ]
)
# compile and fit here
model.save("price.keras")
model.export("price_serving")
```

Question: Why is it safer to put scaling inside the saved model than in the code of the web service?
Answer: The model then always uses the same mean and spread as in training. If the service has its own copy of that logic, the two can drift apart, and wrong inputs give bad predictions without an error.
