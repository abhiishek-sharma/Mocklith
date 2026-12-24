---
title: Interview preparation
level: advanced
---

## How notebooks are asked in interviews
Few interviews are only about Jupyter. But for jobs in data, you often get a notebook as a task or share your screen in one. Interviewers watch how you work: whether your results can be repeated, whether you explain, and whether you know the limits of the tool.

### The core in ten sentences

1. The file stores code, text and old outputs; the kernel holds the variables.
2. Cells run in the order you choose, and the run numbers show it.
3. Hidden state is every variable that the page does not explain.
4. "Restart and run all" is the only proof that a notebook works.
5. The import happens in the environment of the kernel, so use `%pip` and `sys.executable`.
6. Stable code belongs in modules with tests; `autoreload` shows your edits.
7. The `.ipynb` file is JSON with outputs, so strip them before Git.
8. Outputs can leak private data, and the history keeps them.
9. `nbconvert` runs and exports, papermill adds parameters.
10. A Jupyter server lets people run code, so it must never be open to the world.

### What does it print?

Cells are run in the order that is given. Decide first, then look.

| Cells, in order of running | Shown |
|---|---|
| `x = 5` | nothing |
| `x` then `x + 1` in one cell | only `6` |
| `[1, 2].append(3)` | nothing, because `append` returns `None` |
| `a = [1]`, then `b = a; b.append(2)`, then `a` | `[1, 2]` |
| `_` after a cell that showed 7 | `7` |
| `x + 1;` | nothing |

A common follow-up is state across runs. This program runs cells as a kernel does:

```python
def run(cells, order):
    names = {}
    for number in order:
        exec(cells[number], names)
    return names


cells = {
    1: "items = []",
    2: "items.append(len(items))",
    3: "count = len(items)",
}
print(run(cells, [1, 2, 3])["count"])
print(run(cells, [1, 2, 2, 2, 3])["items"])
print(run(cells, [1, 2, 3, 2])["count"], "but", run(cells, [1, 2, 3, 2])["items"])
```

Output:
```text
1
[0, 1, 2]
1 but [0, 1]
```

The last case is the dangerous one: `count` says 1 while the list has two items, and nothing on the page shows it.

### A task in a notebook: how to work

Suppose you get a file and 60 minutes. A good order:

1. Read the whole task and write the questions as headings. This is your plan, and it shows the interviewer your thinking.
2. Load the data in one cell and look at size, types, gaps and doubles. Write down what you notice.
3. Answer the simplest version of each question first, then improve.
4. Put repeated code into a function, with a small check.
5. Write one sentence under each result.
6. Keep ten minutes for the end: remove dead ends, restart, run all, and write a summary at the top with what you would do next.

Say aloud what you assume. "I treat negative amounts as refunds and leave them out of sales" is worth more than another chart.

### Mistakes that cost points

- A notebook that fails after a restart.
- Numbers without units, and charts without titles.
- `df`, `df2`, `df_new`, `df_final`.
- A full table printed over three screens.
- `except: pass`, or warnings that are switched off to hide a problem.
- No word on doubts, although the data has obvious gaps.

### Exercise

You take over this cell: `df = df.merge(prices)` followed by `df.shape`. After running the notebook from the top you see `(1000, 6)`. You run the cell again and see another shape or an error. Explain, and rewrite the cell.

### Solution

The cell overwrites its own input. The second run joins the prices to a table that already has them. Without `on`, pandas joins on all common columns, so the result depends on which columns exist by then. Write it so that it can run twice and checks itself:

```python
import pandas as pd

orders = pd.DataFrame({"item": ["pen", "cup", "pen"], "qty": [2, 1, 5]})
prices = pd.DataFrame({"item": ["pen", "cup"], "price": [1.5, 8.0]})

priced = orders.merge(prices, on="item", how="left", validate="many_to_one")
assert len(priced) == len(orders)
print(priced.shape, priced["price"].isna().sum())
```

Output:
```text
(3, 3) 0
```

The new name keeps `orders` as it was, `on` says what is joined, and `validate` stops the run if an item has two prices.

### Key points

- Explain the split between file and kernel, and hidden state with an example.
- In a task, plan with headings, answer simply first, and keep time for a clean run.
- State your assumptions and doubts in text.
- Every cell should survive being run twice.

### Questions

Question: What are the strengths and weaknesses of notebooks?
Answer: They are strong for exploring, explaining and reporting, since code, results and text stand together and each step answers at once. They are weak for reuse, tests, reviews and automatic runs, and hidden state can give results that cannot be repeated. I use them for the first part and move stable code into modules.

Question: How do you hand over a notebook to a colleague?
Answer: I restart and run all, remove dead ends, put the question, answer and data source at the top, and pin the package versions. I check outputs for private data. Functions they may need go into a module with a test.

Question: Why is "it runs on my machine" especially common with notebooks?
Answer: The kernel may hold variables from deleted or changed cells, and packages were installed by hand over months. A colleague starts with an empty kernel and another environment. A clean run in a fresh environment with fixed versions uncovers both.

Question: What do you check first when you open someone else's notebook?
Answer: The summary and the run numbers. If the numbers do not rise, I do not trust the results. I read the code for anything dangerous, look for hard-coded paths and secrets, and then run it from the top in a separate environment.

## Scenario questions about notebooks at work
These questions test whether you can bring order into the way a team works. Answer with a concrete step and its reason.

### Scenario 1: two results

"Two analysts run the same notebook and get different totals."

I compare the inputs first: the same file, the same date of the export, the same filter? Then the environment: the package versions, since a default may have changed, and time zones or language settings when dates and decimals are read from text. Then the order: I ask both to restart and run all. If the totals are now equal, it was hidden state. If not, I put a check after each step, with the number of rows and a sum, and find the first step where they differ. The fix that remains: a check cell with expected row counts, fixed versions, and the date of the data in the title.

### Scenario 2: the important notebook

"A notebook of 200 cells makes the numbers for the board each month. Only one person can run it. What do you do?"

I change nothing at first. I keep the last three monthly outputs as a reference. Then I make it run from top to bottom without a hand, on last month's data, and compare with the reference. Now I have a safety net. Step by step, I move the calculations into functions with tests, and after each step I compare again. Settings go into one cell with parameters. In the end, a scheduler runs it, a check stops it when data is missing, and a second person can do everything with a page of instructions. I would not rewrite it from zero, because 200 cells hold many small decisions that nobody remembers.

### Scenario 3: data in the repository

"You find customer names in the outputs of notebooks in your team's repository."

I tell the person responsible for data protection and find out who can read the repository, and whether it was ever public. The outputs must be removed from the current files and, since the history keeps them, from the history too, together with all copies. Then I prevent a repeat: a filter such as `nbstripout` for everybody, a check in the build that refuses notebooks with outputs, and examples that show counts and not people. I do not blame anyone. The tool makes this mistake easy, so the process must catch it.

### Scenario 4: notebook in production

"The data team wants to run its model notebooks directly as nightly jobs. Your view?"

It can be right for reports and for a first version, if they run with fixed versions, parameters, a time limit, stored outputs and an alarm. For jobs that others depend on, I would ask for more: logic in tested modules, steps that can be repeated alone, and logs that a normal tool can read. A fair middle way is a notebook of ten cells that calls a package. Then the change to a normal job later is small. I would write down a simple rule for the team, for example: "if another system reads the result, it is not a notebook".

### Scenario 5: slow start

"Each morning my notebook takes 25 minutes before I can work."

I would measure cell by cell with `%%time`. Usually one or two steps are guilty: loading everything from a database, or parsing text files. I select the needed columns and dates in the query, save the prepared table as a Parquet file, and load that in seconds. A cell checks the age of the file and makes a new one when needed. For trying out ideas, a sample of 5 percent is enough. The full data runs once at the end.

### Compare the tools

| Question | Jupyter notebook | Script or package | App (Voila, Streamlit) |
|---|---|---|---|
| Explore data | best | slow | no |
| Share a result | good, as HTML | no | good, if readers must try values |
| Tests and reuse | weak | best | medium |
| Runs each night | possible | best | no |
| Many users at once | no | no | limited |

### Exercise

Your new team has 60 notebooks in one folder named `Untitled1` to `Untitled60`. You have two days to improve things. What do you do, and what do you leave?

### Solution

First I ask which ones are used, since probably only five or six are. For these: a proper name with topic and date, a first cell with the question, owner and data source, one clean run in an environment with fixed versions, and functions that appear in several of them moved into one shared module with a few tests. All others go into an archive folder with a date, unchanged, and nobody spends time on them. Then I agree on a few rules with the team: a template with the standard first cells, the output filter for Git, and "restart and run all before you share". I leave out a big system for notebooks, because habits must come first.

### Key points

- Compare inputs, environment and order, in this sequence, when results differ.
- Save reference outputs before you change an important notebook.
- Solve leaks in the history and in the process, not only in the file.
- Notebooks can be jobs for reports; what other systems read belongs in packages.
- Improve the few notebooks that are used and archive the rest.

### Questions

Question: How do you turn an important notebook into reliable code without breaking it?
Answer: I store reference results, make the notebook run from top to bottom, and automate the comparison. Then I move one step after another into tested functions and compare after each change. The behavior stays the same while the structure improves.

Question: What rules would you give a team that works with notebooks?
Answer: Restart and run all before sharing, one question per notebook, shared functions in a package, no outputs in Git, fixed versions, and no secrets in cells. A template and automatic checks make the rules easy to follow.

Question: A manager wants to change the numbers in the report and see the effect. What do you offer?
Answer: For a few values and a few users, a notebook with widgets served by Voila, behind the company login. If it is used daily by many people, a proper app or dashboard. I first ask which decisions it is for, since sometimes three prepared cases on one page are enough.

Question: How do you decide between showing code and hiding it in a shared notebook?
Answer: By the reader. For colleagues who must check the method, the code is the point. For managers I export with `--no-input`, so they see text and charts, and add a link to the notebook for those who want details.
