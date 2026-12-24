---
title: Inside TensorFlow and into production
level: advanced
---

## Gradients and your own training step
`fit` covers most cases. Sometimes you need more: two networks that train against each other, a penalty on gradients, or simply the wish to see what happens. Then you compute gradients yourself.

### GradientTape

A **gradient** says how the loss changes when a weight changes. TensorFlow records the operations inside a `tf.GradientTape` block, like a tape recorder, and plays them backward to apply the chain rule.

```python
import tensorflow as tf

w = tf.Variable(3.0)
with tf.GradientTape() as tape:
    loss = (w * 2.0 - 10.0) ** 2        # (6 - 10) squared is 16
grad = tape.gradient(loss, w)           # -16.0
w.assign_sub(0.1 * grad)                # 3 + 1.6 = 4.6
```

Variables are recorded automatically. For a constant tensor call `tape.watch(x)` first. A tape can be used once. For several calls of `gradient`, create it with `persistent=True` and delete it afterwards.

If `gradient` returns `None`, there is no recorded path from the weight to the loss. Typical reasons: the calculation went through NumPy, the variable was replaced by a normal tensor, the operation happened outside the block, or it works on whole numbers, which have no gradient.

### Check a gradient

You can test any gradient by moving the weight a little in both directions:

```python
def loss(w):
    return (w * 2.0 - 10.0) ** 2


w, step = 3.0, 1e-4
measured = (loss(w + step) - loss(w - step)) / (2 * step)
by_rule = 2 * (w * 2.0 - 10.0) * 2.0
print(round(measured, 4), by_rule)
for _ in range(5):
    w -= 0.1 * 2 * (w * 2.0 - 10.0) * 2.0
print(round(w, 4))
```

Output:
```text
-16.0 -16.0
4.9994
```

### A training loop by hand

```python
optimizer = keras.optimizers.Adam(1e-3)
loss_fn = keras.losses.SparseCategoricalCrossentropy(from_logits=True)


@tf.function
def train_step(x, y):
    with tf.GradientTape() as tape:
        scores = model(x, training=True)
        loss = loss_fn(y, scores)
        if model.losses:
            loss += tf.add_n(model.losses)      # penalties of layers
    grads = tape.gradient(loss, model.trainable_variables)
    grads, size = tf.clip_by_global_norm(grads, 1.0)
    optimizer.apply_gradients(zip(grads, model.trainable_variables))
    return loss, size


for epoch in range(10):
    for x, y in train:
        loss, size = train_step(x, y)
```

- `training=True` switches dropout and batch normalization to training mode. Forgetting it is the most common mistake here.
- `model.losses` holds penalties such as L2. `fit` adds them for you, and your loop must do it as well.
- `clip_by_global_norm` limits the size of the whole gradient, so one strange batch cannot ruin the weights.
- `@tf.function` turns the step into a graph. The next lesson explains it.

If you only want clipping, `keras.optimizers.Adam(1e-3, global_clipnorm=1.0)` does it inside `fit`.

### Keep fit, change the step

Often you want your own calculation but also callbacks, progress and several devices. Then change only `train_step` of a model class:

```python
class PairModel(keras.Model):
    def train_step(self, data):
        x, y = data
        with tf.GradientTape() as tape:
            y_pred = self(x, training=True)
            loss = self.compute_loss(x=x, y=y, y_pred=y_pred)
        grads = tape.gradient(loss, self.trainable_variables)
        self.optimizer.apply_gradients(zip(grads, self.trainable_variables))
        for metric in self.metrics:
            if metric.name == "loss":
                metric.update_state(loss)
            else:
                metric.update_state(y, y_pred)
        return {m.name: m.result() for m in self.metrics}
```

Create it like a functional model, `PairModel(inputs, outputs)`, then `compile` and `fit` as usual. This form is tied to the TensorFlow backend, because it uses the tape.

### Debug

`model.compile(..., run_eagerly=True)` runs the step as normal Python, line by line, so `print` and a debugger work. It is slow, so use it for a few batches. As with any network, first try to overfit one batch of 16 rows. If the loss does not go near zero, there is a mistake in the model, the loss or the labels.

### Exercise

A colleague's own loop gives clearly worse results than `fit` with the same model, which has dropout and `kernel_regularizer`. Name the two likely differences.

### Solution

First, the model is called without `training=True`, so dropout is off, and batch normalization uses its starting averages and never updates them. Second, the penalties in `model.losses` are not added, so the regularizer has no effect. Both omissions give no error. Other places to compare are the order of the data and the learning rate.

### Key points

- `GradientTape` records operations and plays them backward.
- A gradient of `None` means that weight and loss are not connected.
- In your own loop, pass `training=True` and add `model.losses`.
- Overriding `train_step` keeps the comfort of `fit`.
- `run_eagerly=True` makes a step easy to debug.

### Questions

Question: What does tf.GradientTape do?
Answer: It records operations on variables while the block runs. `tape.gradient(loss, weights)` then goes through them backward and applies the chain rule, which gives one gradient per weight. The optimizer uses these to update the weights.

Question: When would you override train_step and not write a whole loop?
Answer: When only the calculation of one step is special, such as two losses or a gradient penalty. Callbacks, metrics, validation and distribution still come from `fit`. A full loop is needed only when the flow between steps is unusual.

Question: tape.gradient returns None for one layer. What are the possible reasons?
Answer: The layer was not used for this loss, its output was converted to NumPy or to whole numbers, or the call was outside the tape. It can also be that the variable was replaced by a tensor through a normal assignment.

Question: What does gradient clipping prevent?
Answer: Very large steps after an unusual batch or with long sequences, which can turn the weights into huge numbers or NaN. Clipping by the global norm shortens all gradients by the same factor and keeps the direction.

## Graphs, tracing and tf.function
By default TensorFlow runs each operation at once, as Python reaches it. This is called **eager** mode and is easy to follow. But Python is slow between small operations, and nothing can be optimized as a whole. `tf.function` turns a Python function into a **graph**, a fixed plan of operations that runs without Python.

### Trace once, run many times

At the first call, TensorFlow runs your Python code with placeholder tensors, which have a type and a shape but no values. It notes the operations. This is **tracing**. Later calls with the same types and shapes run the graph directly.

```python
import tensorflow as tf


@tf.function
def add_tax(price):
    print("Python runs")                # only while tracing
    tf.print("graph runs")              # at every call
    return price * 1.2


add_tax(tf.constant([1.0, 2.0]))
add_tax(tf.constant([3.0, 4.0]))
```

You see "Python runs" once and "graph runs" twice. So everything in Python that is not a tensor operation happens only while tracing: `print`, adding to a list, a counter, `random.random()`, `time.time()`. The random number of the first call would be stored in the graph forever. Use `tf.random` functions for values that must be new in each call.

### Retracing

Each new combination of input types and shapes gets its own graph. A plain Python number is part of the key too, so each new value causes a new trace. This small model of the mechanism shows it:

```python
graphs = {}


def call(value):
    if isinstance(value, list):                     # stands for a tensor
        key = ("tensor", type(value[0]).__name__, len(value))
    else:
        key = ("python", value)
    new = key not in graphs
    graphs.setdefault(key, "graph")
    return "trace" if new else "reuse"


print([call(v) for v in ([1.0, 2.0], [5.0, 6.0], [1.0, 2.0, 3.0])])
print([call(v) for v in (1, 2, 3, 3)])
print("graphs kept:", len(graphs))
```

Output:
```text
['trace', 'reuse', 'trace']
['trace', 'trace', 'trace', 'reuse']
graphs kept: 5
```

Tracing is slow, and each graph needs memory. If a loop passes a new Python number each time, or batches of many lengths, it can be slower than no graph at all. TensorFlow warns: "triggered tf.function retracing". Three cures:

1. Pass tensors, not Python numbers: `tf.constant(step)`.
2. Fix the signature, with `None` for a free size: `@tf.function(input_signature=[tf.TensorSpec([None, 4], tf.float32)])`. `reduce_retracing=True` asks TensorFlow to find a general shape by itself.
3. Keep batch sizes equal with `drop_remainder=True`, and pad to a few lengths.

### Conditions and loops

An `if` on a tensor is translated into a graph condition by a part called AutoGraph, and `for` over a tensor or dataset becomes a graph loop. An `if` on a Python value is decided once, while tracing, and only the chosen branch exists in the graph. A `for` over `range(100)` is unrolled into 100 copies; over `tf.range(100)` it is one loop. To collect results inside a graph loop, use `tf.TensorArray`, not a Python list.

Create variables only once, outside or in the constructor of a class. A `tf.Variable` that is created at each call gives an error.

### Where graphs are used without your request

`fit`, `evaluate` and `predict` build graphs, and so does `Dataset.map`. This is why a Python `print` in a custom layer appears only once or twice in training, and why `.numpy()` fails there: there is no value yet. For debugging, use `run_eagerly=True` in `compile` or `tf.config.run_functions_eagerly(True)`.

### XLA

With `jit_compile=True`, a compiler named **XLA** joins operations of the graph into faster machine code. `model.compile` has the same argument, and its default `"auto"` uses it where the model allows it. It needs fixed shapes to be effective, since each new shape is compiled again. Compiling costs time at the start.

### Exercise

This function should return a different number of points in each call, but always returns the same one. Why, and what is right?

```python
import random

import tensorflow as tf


@tf.function
def bonus(points):
    return points + random.randint(1, 100)
```

### Solution

`random.randint` is Python. It runs once while tracing, and its result is stored in the graph as a constant. Use `tf.random.uniform([], 1, 101, dtype=points.dtype)` for a whole number type. This is an operation in the graph and gives a new value in each call. The upper end is not included, so it must be 101.

### Key points

- `tf.function` traces Python once per signature and then runs a graph.
- Python side effects happen only while tracing; use `tf.print` and `tf.random`.
- New shapes, types and Python values cause retracing.
- Pass tensors and use an `input_signature` when sizes vary.
- `fit` and `Dataset.map` use graphs too.

### Questions

Question: A print inside a tf.function shows its text only once. Why?
Answer: Python code runs only while the function is traced into a graph. Later calls run the graph without Python. `tf.print` is an operation in the graph, so it prints at every call.

Question: What is retracing, and when is it a problem?
Answer: TensorFlow builds a new graph for each new combination of types, shapes and Python values. Some traces at the start are normal. It is a problem when they keep coming, for example with changing batch lengths or Python numbers as arguments, since tracing is slow and uses memory.

Question: What is the difference between eager mode and graph mode?
Answer: In eager mode each operation runs at once and returns values, which is easy to debug. In graph mode operations are first collected and then run as a whole, which allows optimization, parallel work and running without Python, for example in serving.

Question: Why does .numpy() fail inside a tf.function?
Answer: While tracing, tensors are placeholders with a type and shape but no value. There is nothing to convert. I either use tensor operations, or move the conversion outside the function.

## Faster training and several graphics cards
A slow training run has one main reason at a time: the data, the graphics card, or Python between the steps. Find it first. Then the right tool is usually clear.

### Find the bottleneck

- `nvidia-smi` shows how busy the card is. If the value jumps between 0 and 100 percent, the card waits for data.
- Replace the dataset with one repeated batch: `train.take(1).cache().repeat()` with `steps_per_epoch`. If training is now much faster, the input pipeline is the limit.
- The TensorBoard callback with `profile_batch=(10, 20)` records steps 10 to 20. Its profile page shows how long each step waited for input.

For a slow pipeline, use `num_parallel_calls`, `cache`, `prefetch`, smaller stored pictures and larger files.

### How much can you win?

```python
def step_time(load_ms, train_ms, prefetch):
    return max(load_ms, train_ms) if prefetch else load_ms + train_ms


for load, train in ((80, 100), (300, 100)):
    print(
        f"load {load}, train {train}:",
        "one after another", step_time(load, train, False),
        "with prefetch", step_time(load, train, True),
    )
```

Output:
```text
load 80, train 100: one after another 180 with prefetch 100
load 300, train 100: one after another 400 with prefetch 300
```

With prefetch, loading and training overlap, so the slower one decides. In the second case the card still waits two thirds of the time, and only faster loading helps. A faster model would change nothing.

### Mixed precision

Modern cards calculate faster with 16-bit numbers. One line at the start of the program switches it on:

```python
keras.config.set_dtype_policy("mixed_float16")
```

Calculations then run in 16 bits, while the weights stay in 32 bits, because small updates would get lost otherwise. The last layer should give 32-bit results: `Dense(5, dtype="float32")`. The type `float16` cannot hold very small gradients, so Keras multiplies the loss by a large factor and divides the gradients again; in `fit` this happens by itself. On newer cards and on TPUs, `"mixed_bfloat16"` has a wider range and does not need this scaling. Less memory per value also allows larger batches.

### Several cards

`MirroredStrategy` copies the model to each card of one machine. Each copy works on its part of the batch, and the gradients are combined before the update, so all copies stay equal.

```python
strategy = tf.distribute.MirroredStrategy()
batch = 64 * strategy.num_replicas_in_sync

with strategy.scope():
    model = build_model()
    model.compile("adam", loss_fn, metrics=["accuracy"])
model.fit(train.unbatch().batch(batch), epochs=10)
```

Create the model and compile it inside `scope()`, so that the variables are made on all cards. The batch you set is the total. With 4 cards and 64 each it is 256, so there are fewer updates per epoch, and you often need a higher learning rate with a short warmup. `MultiWorkerMirroredStrategy` does the same over several machines, and `TPUStrategy` is for TPUs.

If you write your own loop, divide the sum of the losses by the total batch size and not by the size on one card. Otherwise the gradients are too large by the number of cards.

### Other levers

- `jit_compile=True` in `compile` joins operations. It works best with equal shapes.
- `steps_per_execution=50` in `compile` runs 50 steps before Python gets control again. This helps small models with short steps. Callbacks for batches then run only every 50 steps.
- Larger batches use the card better, up to the limit of its memory.

### Memory

TensorFlow takes nearly all memory of the card at the start. This is normal and does not show what the model needs. To share a card with other programs, call `tf.config.experimental.set_memory_growth(gpu, True)` for each card before anything else runs. An "OOM" error means out of memory: lower the batch size, use mixed precision or smaller inputs. In a notebook, `keras.backend.clear_session()` removes models that you no longer use.

### Exercise

A step takes 250 ms. With one repeated batch it takes 90 ms. The team wants to buy a second card. What do you advise?

### Solution

The model needs 90 ms, so about 160 ms per step are spent waiting for data. A second card would only wait as well, because each step then needs twice the data. First speed up the pipeline until a step takes about 90 ms, which is nearly three times faster at no cost. Then try mixed precision. Only after that measure what a second card brings.

### Key points

- Measure with a repeated batch to separate data from model.
- With prefetch, the slower of loading and training decides the step time.
- Mixed precision speeds up modern cards; keep the last layer in 32 bits.
- Build and compile inside the scope of a strategy, and raise the total batch size.
- TensorFlow reserves the memory of the card by default.

### Questions

Question: How do you find out if the input pipeline limits training?
Answer: I train on one cached batch that repeats, which removes the loading. If the step is much faster, the pipeline is the limit. The profiler in TensorBoard confirms it by showing the waiting time per step.

Question: What does MirroredStrategy do?
Answer: It keeps one copy of the model on each card, splits each batch among them and combines the gradients after the backward pass. All copies make the same update. The model must be created and compiled inside the scope of the strategy.

Question: Why should the last layer use float32 with mixed precision?
Answer: Softmax and the loss are sensitive to rounding. In 16 bits, scores can overflow or lose small differences, and the loss may become wrong or NaN. With 32 bits at the end this is avoided at almost no cost.

Question: nvidia-smi shows all 24 GB in use for a tiny model. Is there a leak?
Answer: No. TensorFlow reserves nearly the whole memory at the start to avoid many small requests. With memory growth switched on, it takes only what it needs. The memory view of the profiler shows the real use.

## Save, export and serve a model
A trained model must survive the program that made it. There are two different needs: to continue working with it in Python, and to run it somewhere else without your code.

### The formats

| Call | Contains | Use |
|---|---|---|
| `model.save("m.keras")` | structure, weights, optimizer | go on in Python with Keras |
| `model.save_weights("m.weights.h5")` | weights only | you build the same model in code |
| `model.export("serving/1")` | a graph with weights, called SavedModel | serving without Python classes |
| LiteRT file (`.tflite`) | small converted model | phones and small devices |

```python
import keras

model.save("price.keras")
again = keras.models.load_model("price.keras")

model.export("serving/price/1")
```

The `.keras` file can be trained further. If the model has your own layers or losses, they must be registered with `@keras.saving.register_keras_serializable()` or passed as `custom_objects`, and the layers need `get_config`. An exported model has a fixed function for prediction and cannot be trained with `fit` any more. Older projects use `.h5` files for whole models, which Keras can still read.

After saving, load the model in a fresh process and compare predictions for some stored rows. Do not load models from unknown sources. A model can contain code, for example in a `Lambda` layer, which Keras refuses to load by default.

### Keep the preparation in the model

The most common fault in production is that the server prepares inputs in another way than training did. Nothing fails, and the answers are bad. Put the preparation into layers:

```python
scale = keras.layers.Normalization()
scale.adapt(x_train)
city = keras.layers.StringLookup(output_mode="one_hot")
city.adapt(cities_train)

numbers_in = keras.Input(shape=(4,), name="numbers")
city_in = keras.Input(shape=(1,), dtype="string", name="city")
x = keras.layers.Concatenate()([scale(numbers_in), city(city_in)])
x = keras.layers.Dense(32, activation="relu")(x)
model = keras.Model([numbers_in, city_in], keras.layers.Dense(1)(x))
```

The mean, the spread and the list of cities are saved together with the weights. The server sends raw values. What the first layer does is simple, and you can check it by hand:

```python
import numpy as np

train = np.array([[10.0], [20.0], [30.0]])
mean, variance = train.mean(axis=0), train.var(axis=0)
new = np.array([[40.0]])
print("same numbers as in training:", ((new - mean) / np.sqrt(variance)).round(2))
print("server uses its own mean:   ", new - new.mean(axis=0))
```

Output:
```text
same numbers as in training: [[2.45]]
server uses its own mean:    [[0.]]
```

### Serve it

**TensorFlow Serving** is a program that loads exported models and answers over HTTP or gRPC. It watches a folder: `serving/price/1`, `serving/price/2` and so on. When a new number appears, it loads that version and switches without a break.

```bash
docker run -p 8501:8501 \
    -v "$PWD/serving/price:/models/price" \
    -e MODEL_NAME=price tensorflow/serving

curl -X POST http://localhost:8501/v1/models/price:predict \
    -d '{"instances": [{"numbers": [1, 2, 3, 4], "city": ["Oslo"]}]}'
```

The names in a request must match the inputs of the exported function, and `saved_model_cli show --dir serving/price/1 --all` prints them. The program can also group requests that arrive at nearly the same time into one batch, which uses a graphics card much better. For small loads, a web service in Python that loads the model once at the start is enough. Call `model(x, training=False)` or the exported function there, since `predict` has a high fixed cost for single rows.

### Small devices and browsers

**LiteRT**, for a long time called TensorFlow Lite, runs models on phones and small boards. You convert a model and can store the weights as 8-bit numbers, which makes the file about four times smaller:

```python
converter = tf.lite.TFLiteConverter.from_keras_model(model)
converter.optimizations = [tf.lite.Optimize.DEFAULT]
with open("price.tflite", "wb") as f:
    f.write(converter.convert())
```

Not each operation is supported, so try the conversion early in a project and not at the end. Measure accuracy again after making the numbers smaller. For the browser there is TensorFlow.js.

### After the release

Log the version with each answer, keep the last version ready, and compare the distribution of inputs and answers with those from training. Send a small part of the requests to a new version first.

### Exercise

A model was saved with `model.save("m.keras")`. Loading fails on the server with "Could not locate class 'Residual'". Explain, and give two solutions.

### Solution

The file stores the structure with the names of the classes and not their code. The server does not know your class `Residual`. Either import the module that defines it, with the class registered by `@keras.saving.register_keras_serializable()`, or pass `custom_objects={"Residual": Residual}` to `load_model`. If the server should not need your code at all, use `model.export` and serve the graph.

### Key points

- `.keras` is for going on in Python, `export` is for serving.
- Own classes must be registered and need `get_config`.
- Put scaling and encoding into the model, so that server and training agree.
- Serving loads numbered version folders and can group requests.
- Compare stored predictions after each save, export or conversion.

### Questions

Question: What is the difference between model.save and model.export?
Answer: `save` writes a Keras file with structure, weights and the state of the optimizer, so training can go on in Python. `export` writes a graph with a fixed prediction function, which serving systems can run without your classes, but which you cannot train with `fit`.

Question: Why should preprocessing layers be part of the model?
Answer: Then the same mean, spread and vocabulary are used in training and in production, and they are saved with the weights. If the server has its own copy of this logic, both can drift apart and give bad predictions without any error.

Question: How do you deploy a new version without downtime?
Answer: With TensorFlow Serving I export into a folder with the next number. The server loads it, switches when it is ready, and releases the old one. Before that I test the version on stored rows and send it only a small share of the traffic.

Question: The converted phone model is less accurate than the original. What do you do?
Answer: I compare both on the same inputs to see where they differ, and check the input preparation on the phone first. If the 8-bit numbers are the cause, I convert with a representative set of samples, keep sensitive parts in higher precision, or train with the rounding in mind.
