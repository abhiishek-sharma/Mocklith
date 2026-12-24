---
title: Interview preparation
level: advanced
---

## How TensorFlow and Keras are asked
Interviewers use TensorFlow questions to see whether you understand networks or only call methods. They ask what a line does inside, why a model does not learn, and how it gets to users. This lesson collects the core and the typical short tasks.

### The core in twelve sentences

1. Keras describes and trains models; TensorFlow supplies tensors, gradients, graphs, pipelines and serving.
2. Tensors are fixed, variables can change.
3. A dense layer has `inputs * units + units` weights.
4. The last layer, the label format and the loss go together.
5. Softmax belongs in the model or in the loss, never in both.
6. `validation_split` takes the last rows before shuffling.
7. A second `fit` continues the training.
8. Cache fixed steps, shuffle and augment after that, and end with prefetch.
9. `GradientTape` records operations and applies the chain rule backward.
10. `tf.function` traces Python once per signature, and side effects happen only then.
11. `.keras` files are for further work in Python, `export` is for serving.
12. Preparation inside the model prevents a difference between training and serving.

### What is the shape?

| Input | Layer | Output |
|---|---|---|
| `(32, 10)` | `Dense(4)` | `(32, 4)` |
| `(32, 28, 28, 1)` | `Conv2D(8, 3)` | `(32, 26, 26, 8)` |
| `(32, 28, 28, 1)` | `Conv2D(8, 3, strides=2, padding="same")` | `(32, 14, 14, 8)` |
| `(32, 7, 7, 64)` | `Flatten()` | `(32, 3136)` |
| `(32, 7, 7, 64)` | `GlobalAveragePooling2D()` | `(32, 64)` |
| `(32, 20)` whole numbers | `Embedding(1000, 16)` | `(32, 20, 16)` |
| `(32, 20, 16)` | `LSTM(8)` | `(32, 8)` |
| `(32, 20, 16)` | `Bidirectional(LSTM(8, return_sequences=True))` | `(32, 20, 16)` |

In the last line, both directions give 8 numbers each, and they are joined.

### Find the mistakes

The code runs, and the accuracy stays poor. Find four problems before you read on.

```python
x = np.concatenate([cats, dogs]).astype("float32")      # values 0 to 255
y = np.array([0] * len(cats) + [1] * len(dogs))

model = keras.Sequential([
    keras.Input((64, 64, 3)),
    layers.Conv2D(32, 3), layers.MaxPooling2D(2),
    layers.Conv2D(64, 3), layers.MaxPooling2D(2),
    layers.Flatten(),
    layers.Dense(1, activation="softmax"),
])
model.compile("adam", "binary_crossentropy", metrics=["accuracy"])
model.fit(x, y, epochs=10, validation_split=0.2)
```

1. Softmax over a single output always gives 1. It must be `sigmoid`, or two outputs with softmax.
2. The rows are sorted by class, so `validation_split` takes only dogs.
3. The convolutions have no activation. Pooling gives a small bend, but the network is much weaker than it should be.
4. The pixels go in as 0 to 255. A `Rescaling(1 / 255)` layer is missing.

Say the effect of each, starting with the first, because it alone makes learning impossible.

### Write it in NumPy

Interviewers like to ask for a layer without the library, to see that you know what is inside. A short version of dropout and of a one-dimensional convolution:

```python
import numpy as np


def dropout(x, rate, training, rng):
    if not training:
        return x
    return x * (rng.random(x.shape) >= rate) / (1 - rate)


def conv1d(x, kernel):                          # x: (time,), no padding
    k = len(kernel)
    return np.array([x[i : i + k] @ kernel for i in range(len(x) - k + 1)])


rng = np.random.default_rng(0)
ones = np.ones(10000)
print(sorted(set(dropout(ones, 0.2, True, rng).tolist())))
print("mean:", round(float(dropout(ones, 0.2, True, rng).mean()), 2))
print(conv1d(np.array([1.0, 2.0, 4.0, 7.0, 7.0]), np.array([-1.0, 1.0])))
```

Output:
```text
[0.0, 1.25]
mean: 1.01
[1. 2. 3. 0.]
```

Dropout in training gives 0 or 1.25, and the mean stays close to 1. The convolution with the kernel `-1, 1` computes the change from step to step.

### Compared with PyTorch

You will be asked. Stay factual. Keras gives you a ready training loop, PyTorch expects you to write it, and both allow both ways. TensorFlow has the channel last, PyTorch first. Dense kernels are stored as `(inputs, units)` in Keras and the other way round in PyTorch. TensorFlow has mature paths to phones, browsers and serving. PyTorch leads in research and in most open models. Keras 3 can use either of them. The choice usually follows the existing system and the team.

### Exercise

You get ten minutes at a whiteboard: "Build a classifier for 3,000 product photos in 12 classes with Keras." Say what you write, step by step.

### Solution

1. Read the folders with `image_dataset_from_directory`, with a fixed seed and 20 percent for validation. Ask whether one product has several photos; if so, split by product.
2. `prefetch`, and augmentation layers that suit products: small rotation, zoom, brightness.
3. A pretrained network without its top, frozen, with its own input range, then global pooling, dropout and `Dense(12)`.
4. Cross-entropy with logits, Adam at 1e-3, early stopping with the best weights. Then fine-tuning at 1e-5 after a new `compile`.
5. A confusion matrix, a look at the 30 worst photos, and one final test.

### Key points

- Be able to state shapes and weight counts without a computer.
- In a bug hunt, name the effect and start with what stops learning.
- Practice dropout, softmax with cross-entropy and a convolution in NumPy.
- Compare frameworks by facts and by the needs of the project.

### Questions

Question: Why does a single output with softmax always return 1?
Answer: Softmax divides each value by the sum of all values. With one value this is the value divided by itself, so 1. The prediction does not depend on the input, and the model cannot learn. Use sigmoid for one output.

Question: How many weights has Conv2D(64, 3) on an input with 32 channels?
Answer: 3 * 3 * 32 * 64 weights plus 64 biases, so 18,496. The size of the picture has no influence.

Question: What is the difference between a metric and a loss?
Answer: The optimizer makes the loss smaller, so it must have a useful gradient. A metric is only computed for people and may be anything, such as accuracy. The two can move in different directions, for example when a model becomes too sure of wrong answers.

Question: Why does training accuracy sometimes stay at the share of the largest class?
Answer: The model predicts one class for all rows. Causes are a wrong last layer, unscaled inputs, a learning rate that is too high, or very uneven classes. I check the spread of the predictions and try to overfit one small balanced batch.

## Scenario questions with full answers
Here the way you think is judged. State what you would measure first, and what each result would mean.

### Scenario 1: good in the notebook, bad on the phone

"The model has 93 percent in the notebook. On the phone it is wrong half of the time."

I separate three parts: the picture, the preparation and the converted model. First I take one photo from the phone as the tensor that enters the model, and compare it with the tensor that the notebook makes from the same photo. Size, color order, range of values and rotation are typical differences. Then I run the converted model on a computer with 200 test photos. If it scores 93 there, the conversion is fine, and the app prepares inputs wrongly. If it is worse, I convert without 8-bit numbers to see whether rounding is the cause. If all of this is right, the photos themselves differ: darker, more blurred, other angles. Then I need training photos from phones. To prevent the first cause, I put resizing and scaling into the model.

### Scenario 2: training is slow

"One epoch takes 40 minutes on a card that should need 10."

I train on one repeated batch. If this gives the speed of 10 minutes, the input is the limit. I check whether `map` runs in parallel, whether `prefetch` is there, whether small files come from a network disk, and whether pictures are stored much larger than needed. If the repeated batch is slow too, I look for retracing warnings, a very small batch size, a missing graphics card in `tf.config.list_physical_devices`, or `run_eagerly=True` that someone left in the code. After that come mixed precision and compiling.

### Scenario 3: the loss is NaN

"After 300 steps the loss is NaN."

I look at the loss before that point. A rise means instability: I lower the learning rate and add `global_clipnorm=1.0`. A sudden jump means a bad batch: I check the data for NaN, infinite values and wrong labels with `tf.debugging.check_numerics` or a simple loop. In my own loss I look for `log` of zero, division by zero and square roots at zero. With `mixed_float16` I make sure that the last layer and the loss use 32 bits. To find the first operation with a bad value, `tf.debugging.enable_check_numerics()` stops the program there. It is slow, so I use it only for this search.

### Scenario 4: design

"A bank wants to sort 5,000 scanned letters per day into 20 groups. Design it."

I ask what a wrong group costs, how long a letter may wait, and how many labeled letters exist. The output is a group with a share, and letters below a limit go to a person. I start with text recognition and a simple text classifier, since the words usually decide. As a second step I test a pretrained text model, and a picture model only for forms that are recognized by their layout. I split by sender and by time. There is no need for a service with fast answers: a job every hour is enough. The letters are private, so the model runs inside the bank, logs hold ids and not contents, and access is limited. I measure the share that goes to people, the errors among the automatic ones by weekly samples, and new kinds of letters. Corrections by people become new training data.

### Scenario 5: an old project

"You take over a model from 2019 written for TensorFlow 1. What do you do?"

First I make it repeatable as it is: the old version in a container, the stored model, and a set of inputs with outputs. That is my reference. If only the model must run, I may keep the graph and serve it, since a SavedModel does not need the old code. If it must be trained again, I rebuild it in current Keras rather than translate sessions and placeholders line by line, copy the weights layer by layer, and compare the outputs of each layer with the reference. Then I train it anew and compare quality. I look into how the old code prepared its data with special care, because this knowledge is most often lost.

### What good answers share

- They split the problem in two and test one half.
- They compare tensors, not opinions.
- They name a cheap step before an expensive one.
- They end with how to notice the problem earlier next time.

### Exercise

Answer aloud: "Our model has 99 percent on the training data and 70 percent on validation data. The boss wants a bigger model." What do you say?

### Solution

The model already fits the training data almost perfectly, so size is not what is missing. The gap shows overfitting, or a validation part that differs from the training part. I first check the split: groups on both sides would make the gap smaller, not larger, but another source or time can make validation harder. Then I read validation errors and count wrong labels. Next come more varied data, augmentation, a pretrained base, early stopping and stronger dropout or weight decay. A smaller model is worth a try as well. I would agree on a target with the boss, since perhaps two people agree on only 85 percent of the labels, and then 99 can never be reached.

### Key points

- Compare the tensor that enters the model in both places before anything else.
- A repeated batch separates slow data from a slow model.
- For NaN: rate, data, own formulas, precision, in this order.
- In a design, ask for costs, waiting time and labels first, and plan for uncertain cases.

### Questions

Question: How would you notice in production that a model gets worse?
Answer: I log inputs, outputs and version. Without fresh labels, I compare the distribution of inputs and predicted classes with training and watch the share of uncertain answers. When labels arrive, or from weekly samples checked by people, I compute the real quality and set a limit that triggers an alarm.

Question: When do you use a pretrained model, and what are its risks?
Answer: Nearly always when there is little data for pictures, text or sound. Risks are a wrong input range, a license that does not allow the use, unwanted patterns from the original data, and a size that is too large for the target device. I check all four before I start.

Question: How do you compare two trained networks fairly?
Answer: The same data split, the same measure, equal effort in tuning, and several seeds each, because the seed alone changes the result. I report mean and spread. Then I add size and speed, since a gain of 0.2 percent may not be worth three times the time.

Question: What do you do if labels are partly wrong?
Answer: I estimate the share by checking a random sample, and look first at rows with a high loss, since wrong labels gather there. I correct the validation and test part before anything else, because otherwise I cannot measure. In training, some noise is tolerable, and label smoothing or early stopping reduces its effect.
