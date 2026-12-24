---
title: The basics
level: basic
---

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

### Key points

- A dense layer is a linear step, and several linear steps in a row are equal to one.

### Questions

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

### Key points

- The loss is what the optimizer makes smaller, so it must be smooth enough to give useful gradients.

### Questions

Question: What is the difference between the loss and a metric?
Answer: The loss is what the optimizer makes smaller, so it must be smooth enough to give useful gradients. A metric such as accuracy is only reported so that people can judge the model.
