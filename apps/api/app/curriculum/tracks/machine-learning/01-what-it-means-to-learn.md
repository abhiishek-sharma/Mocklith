---
title: What it means to learn from data
level: basic
---

## What machine learning is and when to use it
In ordinary programming you write the rules. To add tax to a price, you know the formula, so you type it in. Many useful problems have no formula that a person can write down. Nobody can list the exact rules that separate a spam message from a normal one, or that turn the facts about a flat into its price. In **machine learning** you collect examples and let a procedure find the rule from them. The result of that procedure is a **model**: a function whose inner numbers were set by data and not by hand.

### Features, labels and predictions

Think of the examples as a table. Each row is one thing you know about, such as one flat. The columns that you use as input are the **features**: size, floor, age. The column that you want to know for new rows is the **label**, also called the target. Finding the inner numbers of the model from the rows is **training** or fitting. Using the finished model on a new row is **prediction** or inference.

Here is a complete example with nothing but arithmetic. It fits the line `price = slope * size + base` to four flats.

```python
sizes = [40, 60, 80, 100]
prices = [92, 128, 171, 209]

mean_size = sum(sizes) / 4
mean_price = sum(prices) / 4
top = sum((s - mean_size) * (p - mean_price) for s, p in zip(sizes, prices))
bottom = sum((s - mean_size) ** 2 for s in sizes)

slope = top / bottom
base = mean_price - slope * mean_size
print("slope", round(slope, 2), "base", round(base, 2))
print("a flat of 70:", round(slope * 70 + base, 1))
```

Output:
```text
slope 1.97 base 12.1
a flat of 70: 150.0
```

You will see in a later chapter why these formulas give the best line. For now, look at what happened. No row has size 70, yet the model gives an answer for it. That is the goal: not to remember the examples, but to **generalize**, which means to do well on rows it has never seen.

### The kinds of learning

| Kind | What the data has | Typical task | Example |
|---|---|---|---|
| Supervised, regression | a label that is a number | predict an amount | price of a flat |
| Supervised, classification | a label that is a category | predict a class | spam or not spam |
| Unsupervised | no label | find structure | groups of similar customers |
| Self-supervised | a label made from the data itself | learn general patterns | guess a hidden word in a text |
| Reinforcement | rewards after actions | learn how to act | control of a robot arm |

Most work in companies is supervised learning on tables. This course spends most of its time there, and then covers unsupervised methods and neural networks.

The type of the label decides between regression and classification, not the way it is stored. A postal code is written with digits, but it is a category, because the difference between two codes has no meaning. A classifier with two possible classes is **binary**. With more than two it is **multi-class**. If one row can have several labels at once, such as the topics of an article, the task is **multi-label**.

### When machine learning is the right tool

Use it when all of these are true:

- There is a pattern, and you cannot write it down as a few clear rules.
- You have examples that look like the cases you will meet later.
- A wrong answer now and then is acceptable, because every model makes mistakes.
- The prediction changes a decision. A forecast that nobody acts on has no value.

If a simple rule does the job, take the rule. "Block an account after ten failed logins" is easy to test, to explain and to change. Rules are also a fine first version. They create the data that a model needs later, and they give you something to compare with.

> A model learns what is in the data, not what is true. If the old decisions in your data were unfair or wrong, the model learns to repeat them.

### Exercise

For each task, say whether it is regression, binary classification, multi-class classification or unsupervised, and name two features you would use. Task A: how many minutes a delivery will take. Task B: whether a customer will cancel next month. Task C: which of five teams should get a support ticket. Task D: which shops behave alike, when no groups are known.

### Solution

A is regression, because the label is an amount of time. Features could be the distance and the hour of the day. B is binary classification. Features could be the days since the last login and the number of open complaints. C is multi-class classification with five classes. Features could be the words of the ticket and the product it is about. D is unsupervised, because there is no label to learn from. You could describe each shop by its weekly sales and the share of returns.

The question to ask each time is: what does the answer look like for one new row?

### Key points

- A model is a function whose inner numbers are found from examples.
- Features are the inputs, and the label is the answer you want for new rows.
- A label that is an amount means regression. A label that is a category means classification.
- The goal is to do well on new rows, not to repeat the training rows.
- If a clear rule solves the problem, use the rule.

### Questions

Question: What is the difference between supervised and unsupervised learning?
Answer: Supervised learning has a label for each training row, and the model learns to predict it. Unsupervised learning has no label and looks for structure, such as groups or unusual rows. Because there is no answer to compare with, unsupervised results are harder to judge.

Question: How do you decide whether a problem is regression or classification?
Answer: I look at the meaning of the label. If it is an amount on a scale, where differences make sense, it is regression. If it is one of a set of categories, it is classification, even when the categories are written as numbers.

Question: When would you advise against machine learning?
Answer: When a simple rule works, when there are no examples like the future cases, when no decision depends on the answer, or when every single mistake is unacceptable. A model costs data, monitoring and upkeep, so it has to earn that.

Question: What does it mean that a model generalizes?
Answer: It performs well on rows that were not used in training, not only on those it has seen. That is why we always measure on data that the model never saw.

## Set up Python and train a first model
Almost all daily machine learning work is done in Python with a small set of packages. In this lesson you install them, train a model in a few lines, and learn the four steps that every later program follows.

### The packages

| Package | What it does |
|---|---|
| numpy | fast arrays of numbers, the base for everything else |
| pandas | tables with named columns, loading and cleaning |
| scikit-learn | classic models, splitting, metrics and pipelines |
| scipy | statistics and other numeric tools |
| matplotlib | charts |
| pytorch or tensorflow | neural networks |

Work in a **virtual environment**, a folder with its own packages, so that projects do not disturb each other.

```bash
python -m venv .venv
source .venv/bin/activate
pip install numpy pandas scipy scikit-learn matplotlib
```

On Windows the second line is `.venv\Scripts\activate`. The package is installed under the name `scikit-learn`, but you import it as `sklearn`. Write the versions you use into a file such as `requirements.txt`, because a model saved with one version may not load, or may behave differently, with another.

### Four steps in every program

1. Put the features in a table `X` and the label in a column `y`.
2. Split the rows into a part for training and a part for testing.
3. Call `fit` on the training part.
4. Call `predict` on the test part and compare with the truth.

The next program does this. We make the data ourselves, so that you know the true rule: a customer cancels when there are many complaints and few logins, plus some chance.

```python
import numpy as np
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

rng = np.random.default_rng(7)
complaints = rng.integers(0, 6, size=400)
logins = rng.integers(0, 30, size=400)
noise = rng.normal(0, 1, size=400)
cancels = (complaints - 0.2 * logins + noise > 0).astype(int)

X = np.column_stack([complaints, logins])
y = cancels
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.25, random_state=0
)

model = DecisionTreeClassifier(max_depth=3, random_state=0)
model.fit(X_train, y_train)
guesses = model.predict(X_test)
print("rows:", X_train.shape, X_test.shape)
print("accuracy:", round(accuracy_score(y_test, guesses), 2))
print("5 complaints, 2 logins:", model.predict([[5, 2]])[0])
print("0 complaints, 25 logins:", model.predict([[0, 25]])[0])
```

Output:
```text
rows: (300, 2) (100, 2)
accuracy: 0.87
5 complaints, 2 logins: 1
0 complaints, 25 logins: 0
```

### What each part does

`X` is a table with 400 rows and 2 columns. By habit it has a capital letter because it is a matrix, and `y` has a small one because it is a single column. `X.shape` tells you `(rows, features)`. Most errors that beginners meet are wrong shapes, so print it often.

`train_test_split` shuffles the rows and cuts them in two. The model never sees the 100 test rows during training. If you measured on the training rows, you would reward a model that only remembers.

`random_state=0` fixes the random numbers. Shuffling, sampling and many models use chance. With a fixed **seed** you get the same result each time, so you can tell whether a change in the score came from your change or from luck. The number itself does not matter.

`DecisionTreeClassifier` is the kind of model, and `max_depth=3` is a **hyperparameter**: a setting that you choose before training. The numbers that `fit` finds are the **parameters**. This difference comes up in nearly every interview.

`accuracy_score` gives the share of right answers. Later you will meet better measures, because accuracy hides a lot when one class is rare.

### All models share one interface

In scikit-learn every model is an object with `fit` and `predict`. To try another kind of model, you change one line. Things learned in `fit` are stored in attributes that end with an underscore, such as `model.classes_` or `model.feature_importances_`. If you use one before `fit`, you get an error.

> `predict` always wants a table, even for one row. That is why the program writes `[[5, 2]]` with two pairs of brackets. With `[5, 2]` you get an error about a 1D array.

### Exercise

Take the program above and replace the tree with `LogisticRegression()` from `sklearn.linear_model`. Print the accuracy for both models on the same test rows, in a loop over the two models.

### Solution

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

rng = np.random.default_rng(7)
complaints = rng.integers(0, 6, size=400)
logins = rng.integers(0, 30, size=400)
noise = rng.normal(0, 1, size=400)
y = (complaints - 0.2 * logins + noise > 0).astype(int)
X = np.column_stack([complaints, logins])
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.25, random_state=0
)

for model in (DecisionTreeClassifier(max_depth=3, random_state=0),
              LogisticRegression()):
    model.fit(X_train, y_train)
    print(type(model).__name__, round(model.score(X_test, y_test), 2))
```

Output:
```text
DecisionTreeClassifier 0.87
LogisticRegression 0.93
```

For a classifier, `score` is the accuracy. Both models must see the same split, or you compare luck and not models.

### Key points

- The four steps are: build X and y, split, fit on the training part, measure on the test part.
- Parameters are found by `fit`. Hyperparameters are chosen by you before training.
- Fix the seed with `random_state` so that results can be repeated and compared.
- `X` has the shape rows by features, also when it holds only one row.

### Questions

Question: What is the difference between a parameter and a hyperparameter?
Answer: A parameter is learned from the data during training, such as the slope of a line or the split points of a tree. A hyperparameter is set before training, such as the maximum depth of the tree. We choose hyperparameters by comparing results on validation data.

Question: Why do we measure a model on rows that it did not train on?
Answer: A flexible model can remember the training rows, so its score there says nothing about new cases. Rows it has never seen show how well it generalizes, and that is what matters in use.

Question: Why do we fix a random seed, and what does it not do?
Answer: It makes shuffling and random starts repeatable, so two runs can be compared. It does not make the model better, and one good seed can be luck. For an honest picture I look at the spread over several seeds or folds.

Question: You call predict with a single list of features and get an error about the dimension. What is wrong?
Answer: The model expects a table with rows and columns. A single example has to be passed as a table with one row, for example `[[5, 2]]`.

## Baselines and the life of a project
A model with 95 percent accuracy sounds good. Is it? If 95 percent of your customers stay, then a program that always says "stays" has the same score, and it learned nothing. Before you build anything clever, you need a number to beat. That number is the **baseline**.

### Simple baselines

- **Majority class**: always predict the most common class.
- **Mean or median**: for regression, always predict the middle of the training labels.
- **Last value**: for a series over time, predict that tomorrow will be like today, or like the same day last week.
- **The current process**: the rule or the person that does the job now. This is the baseline your colleagues care about.

```python
import numpy as np
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, recall_score

rng = np.random.default_rng(1)
X = rng.normal(size=(2000, 3))
y = (X[:, 0] + X[:, 1] + rng.normal(0, 0.7, 2000) > 2.6).astype(int)
X_train, X_test = X[:1500], X[1500:]
y_train, y_test = y[:1500], y[1500:]

for model in (DummyClassifier(strategy="most_frequent"), LogisticRegression()):
    guess = model.fit(X_train, y_train).predict(X_test)
    print(
        type(model).__name__,
        "accuracy", round(accuracy_score(y_test, guess), 3),
        "found", round(recall_score(y_test, guess), 2),
    )
```

Output:
```text
DummyClassifier accuracy 0.96 found 0.0
LogisticRegression accuracy 0.974 found 0.65
```

The two accuracies are close, because the class we look for is rare. The last column shows the share of real cases that were found. The baseline finds none. So the baseline teaches you two things: how much the model adds, and whether your measure can see it.

### The steps of a project

1. **Frame the problem.** Which decision will change? What is one row? What is the label, and when is it known? What does each kind of mistake cost?
2. **Get the data and look at it.** Check how it was collected, what is missing, and whether it looks like the cases you will meet in use.
3. **Split it.** Put a test part away before you explore too deeply.
4. **Set a baseline and a measure.** Agree on them with the people who will use the result.
5. **Build a simple model end to end.** Even a weak one, so that the whole path from data to decision exists.
6. **Improve.** Study the mistakes, add features, try other models, tune settings on validation data.
7. **Test once** on the part you put away.
8. **Release and watch.** Start small, compare with the old way, and keep measuring, because the world changes.

You go back and forth between these steps. In practice most of the time goes into steps 1, 2 and 6, and little of it into the choice of model.

### Framing is the hard part

Suppose a manager says: "Predict which customers will leave." You still need to decide a lot. Does "leave" mean that they closed the account, or that they bought nothing for 60 days? At which moment do you predict? You may use only facts that are known **at that moment**. How long before the event is the prediction still useful? If the team needs two weeks to act, a warning one day before is worthless.

Write this down as one sentence: "On the first day of each month, for each active customer, predict whether they will close the account in the following 30 days, using only data from before that day." From such a sentence, the table almost builds itself.

> A label that is easy to get is not always the thing you want. Clicks are easy to count, but a page that wins clicks can still leave readers unhappy.

### Error analysis

After the first model, do not guess what to improve. Take 50 to 100 wrong predictions and read them one by one. Give each a short reason, such as "label is wrong", "new product" or "very short text", and count. The largest group tells you what to do next. This simple habit often gives more than a week of trying other models.

### Exercise

You forecast the daily sales of a shop. The last eight days are 20, 22, 21, 30, 24, 23, 25, 33. For days 5 to 8, compute the mean absolute error of two baselines: "the same as yesterday" and "the same as four days ago". Which one should a model beat?

### Solution

```python
sales = [20, 22, 21, 30, 24, 23, 25, 33]


def error(lag):
    misses = [abs(sales[day] - sales[day - lag]) for day in range(4, 8)]
    return sum(misses) / len(misses)


print("yesterday:", error(1))
print("four days ago:", error(4))
```

Output:
```text
yesterday: 4.25
four days ago: 3.0
```

The series repeats every four days, so the second baseline is stronger. Always compare with the strongest simple baseline, not with the weakest.

### Key points

- A baseline is a simple prediction that every model has to beat.
- If a model hardly beats the baseline, check the measure, the features and the framing.
- Say exactly when the prediction is made, and use only facts known at that moment.
- Read wrong predictions one by one before you decide what to improve.

### Questions

Question: Your classifier has 97 percent accuracy. What do you ask before you are pleased?
Answer: I ask how common each class is and what a model scores that always predicts the most common class. If 97 percent of the rows belong to one class, the result adds nothing. Then I look at the rare class on its own.

Question: What does it mean to frame a machine learning problem?
Answer: It means turning a wish into an exact table: what one row is, what the label is, at which moment we predict, which facts are known then, and which decision depends on the answer. It also means naming the cost of each kind of mistake, because that decides the measure.

Question: Why build a simple model end to end before a strong one?
Answer: It proves that data, training, serving and the decision fit together, and it shows where the real problems are. It also gives a baseline that is hard to argue with. A strong model that cannot be used has no value.

Question: You have a first model and one week to improve it. How do you spend the time?
Answer: I read a sample of the wrong predictions and sort them by cause. The biggest group, such as wrong labels or a missing feature, is what I fix first. Trying many models without that step is mostly guessing.
