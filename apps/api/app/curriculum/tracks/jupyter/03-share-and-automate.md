---
title: Inside, sharing and automation
level: advanced
---

## Inside a notebook file
A notebook looks like a document, but the file is plain text in **JSON** format: nested lists and dictionaries. If you know its structure, you can check, clean and change notebooks with a few lines of Python, and you understand why they behave so badly in version control.

### The structure

```python
import json

notebook = {
    "nbformat": 4,
    "nbformat_minor": 5,
    "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3"}},
    "cells": [
        {"id": "intro", "cell_type": "markdown", "metadata": {},
         "source": ["# Sales\n", "First look."]},
        {"id": "sum", "cell_type": "code", "metadata": {"tags": ["check"]},
         "execution_count": 4,
         "source": ["total = 3 + 4\n", "print(total)"],
         "outputs": [{"output_type": "stream", "name": "stdout",
                      "text": ["7\n"]}]},
    ],
}
text = json.dumps(notebook, indent=1)
loaded = json.loads(text)
for cell in loaded["cells"]:
    source = "".join(cell["source"])
    print(cell["cell_type"], "|", source.splitlines()[0], "|", cell["metadata"])
print("bytes:", len(text))
```

Output:
```text
markdown | # Sales | {}
code | total = 3 + 4 | {'tags': ['check']}
bytes: 590
```

| Key | Holds |
|---|---|
| `nbformat`, `nbformat_minor` | version of the format |
| `metadata` | kernel and language for the whole notebook |
| `cells` | the list of cells in the order of the page |
| `id` | a short fixed name of a cell |
| `source` | the text, as one string or a list of lines |
| `execution_count` | the number in brackets, or null |
| `outputs` | everything that was shown |
| `metadata.tags` | your own marks for tools |

### What outputs look like

There are four types. `stream` is printed text. `execute_result` is the value of the last expression, and `display_data` comes from `display`. Both hold a dictionary with several versions of the same thing, such as `text/plain`, `text/html` and `image/png`. The fourth, `error`, holds the name, the message and the traceback. A picture is stored as **base64**, which writes binary data as letters. This makes it about a third larger, and one chart can be longer than all your code together.

So the results in a file are a copy from the past. They are not connected to the code any more. Someone can change the code without running it, and the file then shows results that this code never made.

### A checker in twenty lines

```python
def problems(notebook):
    found = []
    counts = [
        c["execution_count"] for c in notebook["cells"] if c["cell_type"] == "code"
    ]
    if None in counts:
        found.append("a code cell was not run")
    done = [n for n in counts if n is not None]
    if done != list(range(1, len(done) + 1)):
        found.append(f"not run from top to bottom: {done}")
    for number, cell in enumerate(notebook["cells"], start=1):
        for output in cell.get("outputs", []):
            if output["output_type"] == "error":
                found.append(f"cell {number} ends with {output['ename']}")
    return found


def code(count, *outputs):
    return {"cell_type": "code", "execution_count": count, "outputs": outputs}


bad = {"cells": [code(3), code(1), code(None),
                 code(4, {"output_type": "error", "ename": "KeyError"})]}
for line in problems(bad):
    print("-", line)
print(problems({"cells": [code(1), code(2)]}))
```

Output:
```text
- a code cell was not run
- not run from top to bottom: [3, 1, 4]
- cell 4 ends with KeyError
[]
```

A team can run such a check before each merge. It does not prove that the results are right, but it finds notebooks that were obviously never run in order.

### Use the library for real work

The package `nbformat` reads and writes notebooks and checks them against the format: `nb = nbformat.read("report.ipynb", as_version=4)`, `nbformat.validate(nb)`, `nbformat.write(nb, "report.ipynb")`. Functions such as `nbformat.v4.new_code_cell("x = 1")` build cells. So you can create a notebook for each customer from a template. `nbclient` runs a notebook from Python.

### Exercise

Write a function `words(notebook)` that counts the words in all Markdown cells. A cell's `source` can be a string or a list of lines. Test it with one cell of each kind and one code cell.

### Solution

```python
def words(notebook):
    total = 0
    for cell in notebook["cells"]:
        if cell["cell_type"] == "markdown":
            total += len("".join(cell["source"]).split())
    return total


sample = {"cells": [
    {"cell_type": "markdown", "source": "Two words"},
    {"cell_type": "markdown", "source": ["Three more\n", "words"]},
    {"cell_type": "code", "source": "x = 1"},
]}
print(words(sample))
```

Output:
```text
5
```

`"".join` works for both, because joining a string gives the same string and joining a list of lines gives the full text.

### Key points

- A notebook is JSON with a list of cells, and outputs are stored next to the code.
- Outputs are copies from an earlier run and need not match the code.
- Pictures are stored as text and make files large.
- Rising `execution_count` values are a sign of a clean run.
- Use `nbformat` to read, check and build notebooks.

### Questions

Question: What is inside an .ipynb file?
Answer: JSON with the format version, metadata such as the kernel, and a list of cells. Each cell has a type, its source and its metadata. Code cells also store the run number and all outputs, including pictures as base64 text.

Question: Can you trust the output that you see in a notebook somebody sent you?
Answer: Not without running it. The outputs are stored text and may come from other code, other data or another order. I look at the run numbers for a hint, and then restart and run all in a clean environment.

Question: How would you create 50 notebooks from one template?
Answer: I use `nbformat` to load the template, change or add cells for each case, and write the files, or I run one notebook with other parameters with papermill. The second is better when only values differ.

Question: Why can a small notebook have a huge file size?
Answer: The outputs are part of the file. Charts, interactive figures with their data and long tables are stored as text. Clearing the outputs reduces the file to the size of the code.

## Keep notebooks in Git without pain and leaks
Version control works line by line on text. A notebook is text, but one that changes in many places when you only run it. This gives large differences, conflicts, and sometimes leaked data. There are good cures, and a team should agree on one.

### What goes wrong

```python
import difflib
import json


def notebook(count, value, seconds):
    cell = {"cell_type": "code", "execution_count": count,
            "source": ["show(sales)"],
            "outputs": [{"text": [f"{value} rows in {seconds} s"]}]}
    return json.dumps({"cells": [cell]}, indent=1).splitlines()


before, after = notebook(3, 120, 0.8), notebook(17, 120, 1.1)
changes = [
    line for line in difflib.unified_diff(before, after, lineterm="", n=0)
    if line[0] in "+-" and line[:3] not in ("+++", "---")
]
print("\n".join(changes))
```

Output:
```text
-   "execution_count": 3,
+   "execution_count": 17,
-      "120 rows in 0.8 s"
+      "120 rows in 1.1 s"
```

Nobody changed the code, and still four lines differ. With charts, thousands of letters change. A reviewer cannot see what matters, and when two people run the same notebook, Git reports a conflict. If the conflict marks land inside the JSON, the file does not open any more.

### Cure 1: no outputs in the repository

```bash
pip install nbstripout
nbstripout --install
```

This installs a **filter** for the repository. When you add a notebook, Git stores it without outputs and run numbers, while your own file keeps them. Each person must run the install command once per clone, so many teams also add the check to `pre-commit` and to the build.

By hand, use `jupyter nbconvert --clear-output --inplace report.ipynb`.

The core of such a filter is short:

```python
import json


def strip(text):
    notebook = json.loads(text)
    for cell in notebook["cells"]:
        if cell["cell_type"] == "code":
            cell["outputs"], cell["execution_count"] = [], None
    return json.dumps(notebook, indent=1) + "\n"


cell = {"cell_type": "code", "execution_count": 9, "source": "df.head()",
        "outputs": [{"text": "Ana, 5000 EUR"}]}
secret = {"cells": [cell]}
clean = strip(json.dumps(secret))
print("Ana" in json.dumps(secret), "Ana" in clean)
print(json.loads(clean)["cells"][0])
```

Output:
```text
True False
{'cell_type': 'code', 'execution_count': None, 'source': 'df.head()', 'outputs': []}
```

### Cure 2: a text twin

**Jupytext** keeps a notebook and a plain `.py` file in step:

```bash
pip install jupytext
jupytext --set-formats ipynb,py:percent report.ipynb
```

The `.py` file holds all cells, marked with `# %%`, and is easy to read, compare and merge. You commit the `.py` file and ignore the `.ipynb`. When you open the pair, Jupytext builds the notebook again and takes the outputs from your local copy.

### Cure 3: better comparisons

If outputs must be in the repository, because the notebook is the report, install **nbdime**. `nbdiff-web old.ipynb new.ipynb` shows differences cell by cell, with charts side by side, and `nbdime config-git --enable` makes Git use it on your computer.

| Case | Advice |
|---|---|
| Team works on analysis code | strip outputs, or Jupytext |
| Published report with results | export HTML and store it elsewhere; code without outputs in Git |
| Teaching material | keep outputs, run in the build so they are right |

### Leaks

The output of `df.head()` can show names, salaries or health data. An error message can show a connection string with a password. Once pushed, it stays in the **history**, even if you delete it in the next commit.

- Never write a password in a cell. Read it from an environment variable or ask with `getpass.getpass()`, which does not show the input.
- Do not print settings objects or `os.environ`.
- Show counts and sums, not rows with people.
- If a secret was pushed, change the secret first. Cleaning the history comes second, because others may already have a copy.

### Exercise

A colleague pushed a notebook in which an error output shows a database password. They then cleared the output and pushed again. Is everything fine now? What are the next steps?

### Solution

No. The old version is still in the history, and everybody who can read the repository can open it. First, change the password at once and look in the database log for strange access. Second, remove the output from the history if the rules of the company demand it, and tell all who have a clone. Third, prevent it: install `nbstripout`, add a scan for secrets to the build, and read the password from the environment.

### Key points

- Running a notebook changes the file although the code is the same.
- Strip outputs with a filter, or pair the notebook with a text file.
- nbdime shows differences by cell.
- Outputs can hold private data and secrets that stay in the history.
- A leaked secret must be changed, not only deleted.

### Questions

Question: Why are notebooks hard to review in a pull request?
Answer: The file is JSON with outputs and run numbers, so running it changes many lines, and pictures are long texts. The real change of code is hidden. Stripping outputs, a paired text file or a tool that compares by cell solves this.

Question: How do you keep outputs out of Git automatically?
Answer: With `nbstripout` as a Git filter. It removes outputs and counters when a file is added, and leaves the local file as it is. As a safety net, the build checks that no notebook contains outputs.

Question: What do you do when a password was committed in an output?
Answer: I change the password immediately, because it must be treated as known. Then I check for misuse, clean the history if needed, inform the team, and add a filter and a secret scan so that it does not happen again.

Question: What is Jupytext good for?
Answer: It keeps a script and a notebook with the same cells in step. The script is easy to compare, merge and check with normal tools, and the notebook is comfortable to run. Only the script needs to be in Git.

## Run, test and export notebooks without a click
A report that is made each Monday should not depend on a person who clicks "Run All". Notebooks can run from the command line, with other values each time, and come out as a web page.

### Run and export

```bash
jupyter nbconvert --to notebook --execute report.ipynb --output report-done.ipynb
jupyter nbconvert --to html --execute --no-input report.ipynb
```

`nbconvert` starts a fresh kernel, runs all cells from top to bottom and saves the results. If a cell fails, the command stops with an error code, so a scheduler notices. `--no-input` hides the code, which is what most readers want. Other targets are `script`, `markdown`, `slides` and `pdf`. The last needs a LaTeX installation, while `webpdf` uses a browser. By default there is no time limit for a cell. Set one with `--ExecutePreprocessor.timeout=600`.

### Parameters with papermill

One notebook, many regions: give the cell with settings the tag `parameters`, using the panel with the gear symbol at the right side of JupyterLab. Then:

```bash
pip install papermill
papermill report.ipynb out/north.ipynb -p region north -p month 2026-03
```

**Papermill** adds a cell with your values right after the tagged cell, runs everything and saves a new notebook. The input is never changed. The output file is also the log: if a cell fails, you see the error and all results before it. From Python, call `papermill.execute_notebook(...)` in a loop over regions.

How this works can be shown with a tiny runner:

```python
import contextlib
import io


def execute(cells, parameters):
    names, log = {}, []
    lines = "\n".join(f"{k} = {v!r}" for k, v in parameters.items())
    for tag, source in cells:
        steps = [source]
        if tag == "parameters":
            steps.append(lines)                 # the added cell
        for step in steps:
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                exec(step, names)
            log.append(out.getvalue().strip())
    return [entry for entry in log if entry]


report = [
    ("parameters", "region = 'all'\nlimit = 10"),
    ("", "sales = {'north': 42, 'south': 7, 'all': 49}"),
    ("", "print(region, sales[region], 'ok' if sales[region] > limit else 'LOW')"),
]
print(execute(report, {}))
print(execute(report, {"region": "south"}))
```

Output:
```text
['all 49 ok']
['south 7 LOW']
```

The defaults stay valid for work by hand, and `limit` keeps its default when you do not pass it. Calculate nothing in the tagged cell from these values, because that would happen before your values arrive.

### Test notebooks

- **Does it run?** `pytest --nbmake notebooks/` with the package `nbmake` runs each notebook and reports the cell that fails. Put this into the build, with small test data.
- **Are results the same?** `pytest --nbval` compares new outputs with the stored ones. This is strict and breaks with times and pictures. `--nbval-lax` compares only cells that you mark.
- **Is the logic right?** Test functions in modules with plain `pytest`. This is where most tests belong.

### When a notebook is the wrong job

Scheduled notebooks are good when the result is a document with charts. They are weak as a base of important data flows: no reuse, hard reviews, one long state, and restarts only from the top. A good compromise is a thin notebook that calls tested functions. If other systems depend on the output, write a normal program and let the notebook only show the result.

For repeated runs, also think of these: fixed package versions, an output name with the date so nothing is overwritten, a check cell at the start, an alarm on failure, and running the same day twice without double results.

### Exercise

You must send each of 12 shops its own HTML report every month. Describe the steps and what happens if shop 7 has no data.

### Solution

1. One notebook with a cell tagged `parameters` for `shop` and `month`, and a check cell that raises a clear error if there are no rows.
2. A script that loops over the shops, calls `papermill.execute_notebook` for each, catches the error for one shop, notes it, and goes on.
3. `nbconvert --to html --no-input` for each finished notebook.
4. At the end, a list of successful and failed shops. If any failed, the script exits with an error code, so the scheduler raises an alarm.

Shop 7 then has a notebook that shows the error, 11 reports are ready, and a person decides about the last.

### Key points

- `nbconvert --execute` runs a notebook in a fresh kernel and fails loudly.
- `--no-input` gives a report without code.
- Papermill adds your values after the cell tagged `parameters`.
- Run notebooks in the build, and test logic in modules.
- Use notebooks as jobs for reports, not as the base of data flows.

### Questions

Question: How do you run a notebook automatically every week?
Answer: A scheduler calls papermill or `nbconvert --execute` with the parameters of the week, in an environment with fixed versions. The output gets a name with the date, a failed cell gives an error code and an alarm, and the result is exported as HTML.

Question: What does papermill do with the parameters?
Answer: It looks for the cell tagged `parameters` and inserts a new cell right after it, which sets the given names. Values that are not given keep their defaults. The changed notebook is saved as a new file with all outputs.

Question: How do you test a notebook in continuous integration?
Answer: I run it from top to bottom on small data with a tool such as nbmake and fail the build on any error. Calculations live in modules with unit tests. Comparing stored outputs is possible but fragile.

Question: When should a scheduled notebook become a normal program?
Answer: When other systems depend on its result, when it needs retries for single steps, or when several people change it. Then tested modules and a pipeline tool are better, and the notebook can stay as a view of the result.

## Widgets and small apps
Sometimes the reader should try values: another year, another limit. You need not build a web application for this. **Widgets** are controls such as sliders and menus that live in a notebook and call your Python functions.

### The quick way

```python
from ipywidgets import interact


@interact(rate=(0.0, 10.0, 0.5), years=(1, 30))
def growth(rate=3.0, years=10):
    value = 1000 * (1 + rate / 100) ** years
    print(f"1,000 becomes {value:,.0f}")
```

Install the package with `pip install ipywidgets`. `interact` looks at the arguments and makes a fitting control for each:

| Argument | Control |
|---|---|
| `(0, 100, 5)` | slider for whole numbers with a step |
| `(0.0, 1.0)` | slider for decimals |
| `True` | check box |
| `"text"` | text field |
| `["north", "south"]` | menu |
| `{"North": 1, "South": 2}` | menu with labels and values |

Each change calls the function again and replaces the output below. For a slow function, use `interact_manual`, which adds a button, or pass a slider with `continuous_update=False`, which reacts only when you let go.

### Build your own layout

```python
import ipywidgets as widgets
from IPython.display import display

region = widgets.Dropdown(options=["north", "south"], description="Region")
button = widgets.Button(description="Show")
out = widgets.Output()


def on_click(_):
    with out:
        out.clear_output(wait=True)
        display(sales[sales["region"] == region.value].describe())


button.on_click(on_click)
display(widgets.VBox([widgets.HBox([region, button]), out]))
```

A widget has a `value` that you can read and set. `observe` calls a function when it changes. Text that is printed in such a **callback** would get lost, so catch it with an `Output` widget. Errors in callbacks are easy to miss as well: they appear in the log and not below the cell. Use the `Output` widget or a `try` block.

### What happens behind the control

A slider lives in two places: a Python object in the kernel and a picture of it in the browser. When you move it, the browser sends the new value to the kernel, and the kernel calls the functions that listen. The idea in plain Python:

```python
class Slider:
    def __init__(self, value):
        self._value, self._listeners = value, []

    def observe(self, function):
        self._listeners.append(function)

    @property
    def value(self):
        return self._value

    @value.setter
    def value(self, new):
        old, self._value = self._value, new
        if new != old:
            for function in self._listeners:
                function({"old": old, "new": new})


limit = Slider(10)
limit.observe(lambda change: print("from", change["old"], "to", change["new"]))
limit.value = 20
limit.value = 20
limit.value = 5
```

Output:
```text
from 10 to 20
from 20 to 5
```

Setting the same value again calls nobody. The real `observe` works the same way, with `names="value"` as a second argument, because a widget has other properties too.

From this picture follow two limits. Without a running kernel, widgets do nothing: in an HTML export or on a page that only shows notebooks, the slider does not move the result. And each user needs a kernel, which means memory on the server.

### From a notebook to an app

**Voila** serves a notebook as a web page: it runs all cells, hides the code and keeps the widgets alive. The command is `voila report.ipynb`. Each visitor gets a kernel of their own. This is good for a few colleagues inside a company. Other tools such as Streamlit, Dash and Panel start from a script and suit larger apps better. For a public site with many users, build a normal web application with an API.

Remember that an app lets other people send values to your Python code. Never pass text from a field to `eval`, to a shell command or into a database query without the safe form with parameters.

### Exercise

The function `load(month)` takes 20 seconds, and `draw(table, limit)` takes 0.1 seconds. With `interact` on both month and limit, each move of the limit slider takes 20 seconds. How do you change this?

### Solution

Separate loading from drawing, and remember what was loaded. Put `@functools.lru_cache(maxsize=12)` on `load`, so each month is loaded only once. Then `interact` calls `load` again, but it returns at once from memory. The returned table must not be changed in `draw`, because all calls share it. In addition, set `continuous_update=False` for the slider, so that it does not call the function for each step in between.

### Key points

- `interact` makes controls from the arguments of a function.
- Use `Output` to catch what callbacks print and the errors they raise.
- Widgets need a running kernel, so a static export is not interactive.
- Voila shows a notebook as an app, with one kernel per visitor.
- Treat values from controls as input from strangers.

### Questions

Question: How do ipywidgets work?
Answer: Each control has a Python object in the kernel and a view in the browser that stay in step through messages. When the user moves a slider, the kernel gets the new value and calls the functions registered for this change.

Question: You export a notebook with sliders to HTML, and they do nothing. Why?
Answer: The functions run in Python in the kernel, and an HTML file has no kernel. For an interactive result without a server, I use a chart library that works in the browser. Otherwise I serve the notebook with Voila.

Question: When would you use Voila, and when not?
Answer: For a small number of known users who need to change a few values of an analysis. Not for many users or public sites, since each visitor starts a kernel and the structure of a notebook is hard to test and extend.

Question: A slider makes the notebook slow. What can you do?
Answer: Avoid repeated work by storing loaded data, react only when the slider is released with `continuous_update=False`, or use a button through `interact_manual`. I also draw a sample if the chart has very many points.

## How Jupyter works, remote servers and security
Behind the page are three programs that talk to each other. If you know who does what, you can use a strong machine from your laptop, and you see why an open notebook server is one of the most dangerous things to leave on the internet.

### From the key press to the result

1. You press Shift+Enter. The page in the browser sends the code over a **WebSocket**, a connection that stays open in both directions, to the server.
2. The server passes the message to the kernel, a separate process.
3. The kernel runs the code. It first says "busy", then sends outputs as they appear, then "idle".
4. The server passes these messages back, and the page draws them.

Between server and kernel, messages travel through **ZeroMQ**, a messaging library, on five channels:

| Channel | Carries |
|---|---|
| shell | requests to run code, and the answers |
| iopub | outputs and the state, sent to all who listen |
| stdin | questions to the user, such as `input()` |
| control | interrupt and shut down, which must not wait behind running code |
| heartbeat | "are you still there?" |

This explains some behavior. The server saves the file, not the kernel, so you can save while code runs. If you close the browser, the kernel goes on, but outputs that arrive while nobody listens may be missing when you come back. For long work, write results and logs to files. And two tabs with the same notebook share one kernel and its variables.

A message is a small dictionary:

```python
import json


def request(code, number):
    return {
        "header": {"msg_type": "execute_request", "msg_id": f"m{number}"},
        "content": {"code": code, "silent": False},
    }


def tiny_kernel(message, names):
    parent = message["header"]["msg_id"]
    yield "busy", parent, ""
    try:
        value = eval(message["content"]["code"], names)
        yield "execute_result", parent, repr(value)
    except Exception as error:
        yield "error", parent, type(error).__name__
    yield "idle", parent, ""


memory = {"x": 20}
for number, code in enumerate(["x + 1", "y"], start=1):
    wire = json.dumps(request(code, number))            # as sent
    for answer in tiny_kernel(json.loads(wire), memory):
        print(*answer)
```

Output:
```text
busy m1
execute_result m1 21
idle m1
busy m2
error m2 NameError
idle m2
```

Each answer names the request that it belongs to. This is how the page knows under which cell to put an output.

### Work on a remote machine

The server can run on a strong machine while you use the browser at home. The safe way is an SSH tunnel:

```bash
# on the remote machine
jupyter lab --no-browser --port 8888

# on your own computer
ssh -N -L 8888:localhost:8888 ana@gpu.example.com
```

Then open `http://localhost:8888` on your computer. The server listens only on the remote machine itself, and SSH protects the way. Start the server inside `tmux`, so that it survives when the connection breaks.

### Security

A notebook server runs any code that a user types, and it offers a terminal. So access to it equals access to the machine with your rights.

- Never start it with `--ip=0.0.0.0` and an empty token on a machine that others can reach. Automatic programs search for such servers and take them over.
- Keep the token or a password. If the server must be reachable, put it behind HTTPS and a login.
- Do not run it as root.
- A notebook from a stranger is a program from a stranger. Read it before you run it.

What about only opening a file? Outputs can contain HTML with scripts. Jupyter therefore **trusts** only notebooks that you ran or saved yourself, by keeping a signature. In others it does not run the scripts in outputs. `jupyter trust report.ipynb` marks a file as trusted, so use it only for files you have checked.

### Many users: JupyterHub

**JupyterHub** gives each person of a team or class an own server after a login. It has three parts: a proxy that receives all requests, a hub that handles logins, and a spawner that starts the servers, for example as containers in Kubernetes. The administrator sets limits for memory and processors, and shuts down servers that nobody uses. The home folders are stored outside the containers, so files survive a restart. The variables in the kernels do not.

### Exercise

A student writes: "I started training a model in a notebook on the university server, closed my laptop, and in the morning the output was gone." What happened, and what do you recommend?

### Solution

The kernel probably went on, but the page was closed, so outputs sent in the meantime were not all kept. It is also possible that the server was shut down for being unused. Recommendation: write progress to a log file and store the model regularly as files. For work of many hours, use a script, started in `tmux` or as a job of the cluster. Use the notebook to prepare it and to look at the results.

### Key points

- The browser shows, the server passes on and saves, the kernel calculates.
- Messages have types and name the request they answer.
- Reach remote servers through an SSH tunnel, not through an open port.
- Access to a Jupyter server means the right to run any code there.
- Opening an untrusted notebook does not run its scripts, but running its cells does.

### Questions

Question: What happens when you run a cell?
Answer: The browser sends the code to the server over a WebSocket, and the server hands it to the kernel as an execute request. The kernel reports busy, runs the code, sends outputs as separate messages and reports idle. The page places the outputs under the cell that made the request.

Question: Why is a public Jupyter server without a password dangerous?
Answer: Anyone who finds it can run code and open a terminal with the rights of the owner. They can read data and keys or use the machine for their own purposes. It should listen only locally, or stand behind HTTPS and a login.

Question: What is JupyterHub?
Answer: A system that gives many users their own notebook servers. A proxy and a hub handle requests and logins, and a spawner starts a server for each user, often as a container with fixed limits. It is common in schools and data teams.

Question: Does a kernel stop when you close the browser?
Answer: No, it goes on until it is shut down or the server stops. Outputs that arrive while no page is connected may be lost, so long jobs should write to files. A hub may also stop unused servers after some time.
