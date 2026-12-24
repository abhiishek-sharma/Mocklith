---
title: Going further
level: intermediate
---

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

### Key points

- It is the number of epochs without improvement to wait before stopping.

### Questions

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

### Key points

- The cache stores the result once and repeats it.

### Questions

Question: Why does the cache step come before the random flip and not after it?
Answer: The cache stores the result once and repeats it. If the flip came first, every epoch would see the same flipped pictures, so the random changes would add no variety.
