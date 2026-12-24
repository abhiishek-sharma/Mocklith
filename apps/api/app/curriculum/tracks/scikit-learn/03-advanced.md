---
title: In depth
level: advanced
---

## Choosing a metric and a threshold
For classifiers, the default `score` is accuracy, which says little when classes are uneven. Pass `scoring` to searches and to cross-validation, for example `average_precision` for a rare class. `predict` normally cuts the probability at 0.5, which is only right if both kinds of mistake cost the same. You can pick a cutoff from `predict_proba` on validation data, or let `TunedThresholdClassifierCV`, available since version 1.5, choose one by cross-validation. `class_weight="balanced"` moves the decision too, but it also distorts the probabilities. If you need real probabilities, check them with a calibration curve and correct them with `CalibratedClassifierCV`.

```python
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import make_scorer
from sklearn.model_selection import TunedThresholdClassifierCV


def value(y_true, y_pred):
    misses = ((y_true == 1) & (y_pred == 0)).sum()
    alarms = ((y_true == 0) & (y_pred == 1)).sum()
    return -(10 * misses + alarms)


model = TunedThresholdClassifierCV(LogisticRegression(), scoring=make_scorer(value), cv=5)
model.fit(X_train, y_train)
model.best_threshold_
```

### Key points

- Lower the threshold so that more cases are flagged.

### Questions

Question: Missing a fraud costs ten times more than a false alarm. What should you change, and where should the choice come from?
Answer: Lower the threshold so that more cases are flagged. Choose it by measuring the total cost on validation data or with cross-validation, not on the test set and not by keeping 0.5.

## Saving a model for production
A fitted model is a Python object, and people often save it with `joblib` or `pickle`. There are two risks. Loading such a file can run any code inside it, so never load one from a source you do not trust. And the file is tied to the library: loading it with another version of scikit-learn is not supported and can fail or give wrong predictions, with only a warning. So save the whole pipeline, not only the model, and record the exact package versions, the training data and the test score with it. After loading, compare predictions on a few stored rows. Formats such as ONNX avoid Python at prediction time, but they do not support every step.

```python
import joblib
import sklearn

joblib.dump(
    {
        "pipeline": model,
        "sklearn": sklearn.__version__,
        "columns": ["age", "income", "city"],
        "check_rows": X_test[:5],
        "check_scores": model.predict_proba(X_test[:5]),
    },
    "churn-v3.joblib",
)
```

### Key points

- The server may run a different version of scikit-learn, or prepare the data in another way.

### Questions

Question: A saved model gives slightly different predictions on the server than on your laptop. What is a likely cause, and how would you have caught it?
Answer: The server may run a different version of scikit-learn, or prepare the data in another way. Pin the versions, save the whole pipeline, and compare predictions on stored check rows after loading.
