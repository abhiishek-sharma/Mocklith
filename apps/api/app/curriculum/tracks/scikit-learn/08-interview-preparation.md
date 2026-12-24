---
title: Interview preparation
level: advanced
---

## How scikit-learn is asked in interviews
Interviewers seldom ask for the name of an argument. They want to see whether you can test a model honestly, whether you notice leakage, and whether you can write a clean pipeline in ten minutes. This lesson collects the core and trains the typical forms.

### The core in twelve sentences

1. Estimators have `fit`; predictors add `predict`, transformers add `transform`.
2. `fit` sees training rows only.
3. Learned values end in an underscore, and settings go into the constructor.
4. A pipeline trains all steps again in each fold, which prevents leakage.
5. A `ColumnTransformer` drops columns that you do not name.
6. An integer `cv` does not shuffle and is stratified for classifiers.
7. Scorers follow "larger is better", so errors are negative.
8. After a search, the best settings are trained again on all training rows.
9. `best_score_` is too optimistic; the test part decides.
10. The cut at 0.5 is only a default and should follow from the costs.
11. Trees need no scaling; distances, penalties and kernels do.
12. Models are saved as pickle files, which must be trusted and match the version.

### Which model would you try first?

| Situation | First choice | Reason |
|---|---|---|
| Any new problem | dummy, then a linear model | a number to beat, quick to explain |
| Table with mixed columns, more than about 1,000 rows | histogram gradient boosting | strong with little preparation |
| Few rows, many columns | linear with a strong penalty | few ways to overfit |
| Text with some thousand examples | TF-IDF and a linear model | fast and good |
| Must give a formula or rules | linear model or small tree | can be read |
| Predict beyond known values | linear model | trees cannot go outside the range |
| No labels, find groups | k-means after scaling | simple start |

Give the reason with the choice. The reason is what earns the point.

### Find the mistakes

This code runs and prints 0.97. Find four problems before you read on.

```python
df = pd.read_csv("clients.csv").dropna()
X = pd.get_dummies(df.drop(columns="left"))
X = StandardScaler().fit_transform(X)
X = SelectKBest(k=10).fit_transform(X, df["left"])
X_train, X_test, y_train, y_test = train_test_split(X, df["left"])
best = 0
for depth in range(1, 30):
    model = RandomForestClassifier(max_depth=depth).fit(X_train, y_train)
    best = max(best, model.score(X_test, y_test))
print(best)
```

1. The scaler and, much worse, the feature selection have seen the test rows and their answers.
2. The best of 29 depths is chosen on the test part, so the printed number is too good. This needs validation data or a search with cross-validation.
3. Accuracy is printed although "left" is probably rare. There is no baseline to compare with.
4. `dropna` removes all clients with a gap, and in production they still need an answer.

There is more: no `random_state`, no `stratify`, the dummy columns may differ for new data, and nothing is left that could be saved and used. Order your answer by damage: selection before the split and choice on the test part first.

### Write a pipeline from memory

You should be able to write this without help, for a table with number and text columns:

```python
import pandas as pd
from sklearn.compose import make_column_selector, make_column_transformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

table = pd.DataFrame(
    {
        "age": [23, 41, None, 35, 52, 29, 60, 33] * 5,
        "plan": ["a", "b", "b", None, "a", "a", "b", "a"] * 5,
        "left": [1, 0, 0, 0, 1, 1, 0, 1] * 5,
    }
)
X, y = table.drop(columns="left"), table["left"]
prepare = make_column_transformer(
    (
        make_pipeline(SimpleImputer(strategy="median"), StandardScaler()),
        make_column_selector(dtype_include="number"),
    ),
    (
        OneHotEncoder(handle_unknown="ignore"),
        make_column_selector(dtype_exclude="number"),
    ),
)
model = make_pipeline(prepare, LogisticRegression())
print(cross_val_score(model, X, y, cv=5, scoring="roc_auc").mean().round(2))
```

Output:
```text
1.0
```

A score of 1.0 on such a table should make you say something: the rows are repeated, so each test row also stands in the training part. Interviewers like it when you doubt your own result. `OneHotEncoder` treats a missing value as a category of its own, so the text column needs no imputer.

### Numbers to know by heart

- 5 folds and 20 combinations: 101 fits with the refit.
- A forest leaves out about 37 percent of the rows for each tree.
- A cut from costs: `cost of alarm / (cost of alarm + cost of miss)` if only wrong alarms cost.
- One against one needs `k * (k - 1) / 2` models.
- F1 of precision 0.5 and recall 1.0 is 0.67, not 0.75.

### Exercise

You get a table with 50,000 rows and have 30 minutes. The task: "predict whether a user will subscribe". Write down your plan with minutes.

### Solution

- 0 to 5: look at the columns, the share of the target, gaps, dates and ids. Ask when the prediction is needed and what a mistake costs.
- 5 to 10: split by time or by user, set the measure, run the dummy.
- 10 to 18: a pipeline with a linear model, then with histogram gradient boosting, both with cross-validation.
- 18 to 23: read the errors by group and check the strongest columns for leakage.
- 23 to 27: a small random search, or one new feature from the errors.
- 27 to 30: one measurement on the test part, the choice of the cut, and what I would do next.

A clean simple solution with a clear explanation beats a complex one that you cannot defend.

### Key points

- Know the interface and the reason behind each rule.
- Name the most harmful mistake first when you review code.
- Doubt results that are too good, also your own.
- Practice writing a complete pipeline with cross-validation by hand.

### Questions

Question: What is the difference between a hyperparameter and a parameter?
Answer: A parameter is learned by `fit`, such as the weights in `coef_`. A hyperparameter is set before, such as the depth of a tree. Hyperparameters are chosen by comparing models on validation data.

Question: You have a score of 1.0 in cross-validation. What do you check?
Answer: Duplicated rows on both sides of the split, a column that contains or follows from the target, groups that are split up, and preparation outside the pipeline. I also look at the importance of each column, since a single column with nearly all of it is a typical sign of leakage.

Question: Why do you begin with a simple model?
Answer: It shows whether the whole path works and gives a number that others must beat. It trains fast, so mistakes in data show early. Sometimes it is good enough, and then I save cost and upkeep.

Question: What happens if you call fit twice on the same estimator?
Answer: The second call starts from nothing and replaces what was learned, unless `warm_start` is set or the method is `partial_fit`. So new data does not add to the old. To learn from both, fit on both together.

## Scenario questions and tricky cases
These questions have no short answer. Think aloud, ask for missing facts, and say what would change your mind.

### Scenario 1: worse than in the tests

"Cross-validation gave a ROC AUC of 0.88, and in the first month of use it is 0.71."

First I check the calculation. I take logged inputs of last month and run them through the saved pipeline in my own environment. If the answers differ from the logged ones, the service prepares the data in another way or uses other versions. If they agree, the test was too easy or the world changed. I look at how the folds were made: were customers or later dates on both sides? I repeat the measurement with a split by time. If the score drops to about 0.72, I have the explanation, and the 0.88 was never true. If not, I compare the distribution of each column with the training data and look for a new kind of customer or a column that is now empty.

While I search, I check whether the model still beats the simple rule that was used before it. If not, I switch back.

### Scenario 2: explain to a manager

"We have a model with 94 percent accuracy. Should we use it?"

I would ask how often the case appears. If 94 percent of clients stay anyway, the model may do nothing. I would show a small table for 1,000 clients: how many are flagged, how many of these really leave, how many are missed. Then I would put money on it: what does a call cost, what is a kept client worth? I would compare with calling nobody, everybody, and those with a simple rule. The answer is a yes only if the model wins this comparison on rows it has not seen, and I would propose to start with a part of the clients to test it.

### Scenario 3: too many columns

"We have 300 patients and 20,000 gene values. Another group reports 95 percent."

With so many columns, some fit any target by chance. My first question is whether the columns were chosen inside or outside the cross-validation. I would build a pipeline with scaling, selection and a linear model with a strong penalty, and use nested cross-validation, repeated with several seeds. As a test of the method itself, I shuffle the target and run everything again. The score must fall to chance. If it does not, the procedure leaks. The function `permutation_test_score` does this.

### Scenario 4: the retrained model

"A new version is better by 0.003 on the test part. Do you release it?"

Not for this reason alone. I look at the difference per fold and at its spread over seeds. I count for how many customers the decision changes, and read a sample of them. I check the groups, since a small gain on average can hide a loss for one group. If the release is cheap and the checks are fine, a new version with fresher data can be right even without a gain. If it brings a new package or a slower answer, 0.003 is not enough.

### Tricky short cases

```python
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.metrics import f1_score, r2_score
from sklearn.model_selection import KFold, cross_val_score
from sklearn.preprocessing import StandardScaler

print(StandardScaler().fit_transform([[5.0], [5.0]]).ravel())
print(round(f1_score([1, 1, 0, 0], [1, 1, 1, 1]), 2))
print(r2_score([1, 2, 3], [3, 2, 1]))

X = np.arange(30.0).reshape(-1, 1)
y = (X.ravel() - 15) ** 2
for folds in (KFold(3), KFold(3, shuffle=True, random_state=0)):
    print(cross_val_score(LinearRegression(), X, y, cv=folds).round(1))
```

Output:
```text
[0. 0.]
0.67
-3.0
[ -11.9 -163.7  -14.7]
[-0.5 -0.  -0.1]
```

- A constant column has a spread of 0. The scaler divides by 1 in this case, so you get zeros and no error.
- Predicting "yes" for all gives a precision of 0.5 and a recall of 1.0, so F1 is 0.67. A dummy can look decent in F1.
- R squared can be far below zero. -3 means much worse than the mean.
- Sorted rows with folds that are not shuffled test the model outside the range it has learned. The scores are terrible, and the shuffled ones only bad. Neither is wrong: they answer different questions.

### Phrases that show experience

- "Before I tune, I want to know how much the score varies between folds."
- "This column is filled in after the event, so I cannot use it."
- "The test part has been used three times now, so I trust it less."
- "I would rather have better labels than a better model."

### Exercise

Answer in about two minutes: "Our model for loan defaults uses 40 columns. The law team wants no more than 10, and each must be explained. What do you do?"

### Solution

I first ask which columns are not allowed at all and remove them. Then I reduce in a way that is honest and stable: group related columns and keep one of each group, chosen together with the experts. Then I use a logistic regression with an L1 penalty or a stepwise selection inside cross-validation. I repeat it on samples and keep columns that are chosen nearly every time. I plot quality against the number of columns, so the team sees the price of the limit, for example an AUC of 0.79 in place of 0.81. The final model is linear, with weights that have a plain direction, checked for sense: more missed payments must never lower the risk. For boosting, the monotonic constraint could ensure the same. I also check the results for each protected group, because leaving out a column does not remove its effect if other columns follow it.

### Key points

- Separate "the calculation differs" from "the data differs" from "the test was too easy".
- Translate scores into cases and money, and compare with simple rules.
- Shuffle the target to test the procedure itself.
- Judge small gains by their spread, by changed decisions and by groups.

### Questions

Question: How do you test that your evaluation has no leakage?
Answer: I shuffle the target and run the full procedure. The score must be at the level of chance. I also check single columns that predict too well, and repeat the measurement with a split by time or group. Everything that learns must be inside the pipeline.

Question: A constant feature appears in the data. What does it do to common models?
Answer: It carries no information. StandardScaler turns it into zeros, trees never split on it, and in a linear model it only competes with the constant term. I drop it with VarianceThreshold, but I also ask why it is constant, since it may be a broken source.

Question: How would you compare two models that are close in quality?
Answer: I use the same folds for both, repeated with several shuffles, and look at the differences per fold. If the mean difference is small compared with its spread, I treat them as equal and choose the simpler, faster or easier to explain one.

Question: The data has 1 million rows, and boosting trains in 5 minutes. Your colleague wants a neural network. What do you say?
Answer: I ask what the network should bring. For tables, boosting is usually equal or better and much easier to run. If there are text or pictures next to the table, I would turn them into vectors with a pretrained model and add these as columns. A fair comparison on the same split can settle it.
