---
title: In depth
level: advanced
---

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

### Key points

- The Python code runs only when the function is traced into a graph.

### Questions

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

### Key points

- The model then always uses the same mean and spread as in training.

### Questions

Question: Why is it safer to put scaling inside the saved model than in the code of the web service?
Answer: The model then always uses the same mean and spread as in training. If the service has its own copy of that logic, the two can drift apart, and wrong inputs give bad predictions without an error.
