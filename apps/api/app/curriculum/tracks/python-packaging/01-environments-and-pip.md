---
title: Environments and pip
level: basic
---

## Why every project needs its own environment
You write a small program that needs version 2 of a library. Next month you start another one that needs version 3 of the same library. Python installs packages into one folder, and this folder can hold only **one version** of each package. If both projects share it, installing for the second breaks the first. This is the problem that virtual environments solve.

### What an environment is

A **virtual environment** is a folder with its own Python command and its own place for packages. It does not copy Python itself. It points to an installed one and changes only where packages are looked for.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install requests
python -c "import requests; print(requests.__name__)"
deactivate
```

- `python3 -m venv .venv` runs the module `venv`, which comes with Python, and creates the folder `.venv`. The name is a convention that editors know.
- `source .venv/bin/activate` turns it on for this terminal. In PowerShell on Windows, the command is `.venv\Scripts\Activate.ps1`.
- `deactivate` returns to normal.

On Debian and Ubuntu you may first need the system package `python3-venv`.

### What is inside

```text
.venv/
  pyvenv.cfg
  bin/
    python -> /usr/bin/python3.13
    pip
    activate
  lib/python3.13/site-packages/
    requests/
    requests-2.34.2.dist-info/
```

The packages go into **site-packages**. The file `pyvenv.cfg` says which Python the environment was made from. When Python starts and finds this file next to its command, it uses the `site-packages` of the environment instead of the global one. You can see the difference in a program:

```python
import sys


def environment(prefix, base_prefix):
    return "virtual" if prefix != base_prefix else "global"


print(environment("/home/you/shop/.venv", "/usr"))
print(environment("/usr", "/usr"))
print(isinstance(sys.prefix, str), isinstance(sys.base_prefix, str))
```

Output:
```text
virtual
global
True True
```

In a real check you pass `sys.prefix` and `sys.base_prefix`. The first is the active environment, and the second is the Python it was made from.

### What activating does, and what it does not

Activating only puts `.venv/bin` at the front of the variable `PATH`. So the word `python` now finds the command in the environment. Nothing else changes, and it applies only to this terminal. You can leave it out and call the command directly:

```bash
.venv/bin/python app.py
.venv/bin/python -m pip list
```

This form is the best one for services, scheduled jobs and scripts, where nobody activates anything.

### Rules for daily work

- One environment per project, in the project's folder, with the name `.venv`.
- Do not commit it. Add `.venv/` to `.gitignore`. What you commit is the list of packages.
- Do not move or copy it. The scripts in `bin` contain the full path of the environment. Delete it and create it again, which takes seconds.
- After you install a new Python version, create it again too.

### "externally managed environment"

On many Linux systems, `pip install x` outside an environment stops with this message. The system's own tools use the same Python, and your install could break them. The option `--break-system-packages` has an honest name. The right answer is a virtual environment. Never use `sudo pip`.

### Exercise

You copy a project folder with its `.venv` to a new laptop, and `pip` reports "bad interpreter: no such file". Explain why, and list the commands that repair it. The project has a file `requirements.txt`.

### Solution

The script `.venv/bin/pip` begins with a line that names the full path of the Python in the old folder. On the new laptop this path does not exist.

```bash
rm -r .venv
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

The environment is a product of the list of packages, so building it again is always the simplest repair.

### Key points

- An environment holds one version of each package, so each project needs its own.
- Activating only changes `PATH` in one terminal, and `.venv/bin/python` works without it.
- Never commit, move or copy an environment, but create it again.
- Never install into the system's Python.

### Questions

Question: What problem does a virtual environment solve?
Answer: A Python environment can hold only one version of a package. A virtual environment gives each project its own set, so projects with different needs do not conflict and the system's Python stays untouched.

Question: What exactly happens when you activate an environment?
Answer: The script puts the environment's bin folder at the front of PATH in the current shell, so python and pip refer to it. The environment also works without activating if you call its python by the full path. Python recognizes it by the file pyvenv.cfg.

Question: A scheduled job fails with "No module named requests", but the script works in your terminal. Why?
Answer: In your terminal the environment is active, and the job starts the system's python. Use the full path of the environment's command in the job, such as /srv/shop/.venv/bin/python.

## Installing packages with pip
**pip** is the installer that comes with Python. It downloads packages from the **Python Package Index**, short PyPI, a public server on which anyone can publish.

### The commands you need

```bash
python -m pip install httpx              # newest version
python -m pip install "httpx==0.28.1"    # exactly this one
python -m pip install "httpx>=0.27,<1"   # a range
python -m pip install -U httpx           # upgrade it
python -m pip uninstall httpx
python -m pip list
python -m pip show httpx
```

Put ranges in quotes. Without them, the shell reads `>` as "write into a file".

Why `python -m pip` and not just `pip`? A machine often has several Pythons, and each has its own pip. The word `pip` may belong to another one than the word `python`. With `python -m pip` you ask this Python to run its own pip, so the package lands where your program will look. This avoids the most common beginner's problem: "I installed it, but the import fails".

### What an install does

1. pip asks the index for the list of files of the package.
2. It chooses a version that fits your request, your Python version and your system.
3. It reads which other packages this version needs, and does the same for them, until all needs fit together. Packages that come in this way are **transitive dependencies**.
4. It downloads the files, or takes them from its cache, and unpacks them into `site-packages`.

### Upgrading does not touch everything

`pip install -U httpx` upgrades `httpx`, but its dependencies only if the new version requires it. pip also does not look at packages that you installed before and that are not part of this command. So a later install can leave an older package with a version that does not fit. `pip check` finds such cases:

```bash
python -m pip check
```

```text
report-tool 1.2.0 has requirement jinja2<3.1, but you have jinja2 3.1.6.
```

### requirements.txt

To let others install the same packages, list them in a file, one per line:

```text
httpx>=0.27,<1
jinja2==3.1.6
tzdata; sys_platform == "win32"
```

```bash
python -m pip install -r requirements.txt
```

The third line has a **marker** after the semicolon. The package is installed only if the condition is true, here only on Windows.

`pip freeze` prints everything that is installed, with exact versions. People often write this into the file: `pip freeze > requirements.txt`. It makes the install repeatable, but it mixes two things. You no longer see which three packages you chose and which thirty came along with them. When you remove one of the three later, the thirty stay forever. A later lesson shows the better way: a short list that you write, and a full one that a tool creates.

### Where pip looks

`--index-url` names another server than PyPI, for example the one of your company. Settings can also stand in environment variables such as `PIP_INDEX_URL`, or in a file `pip.conf`. `python -m pip config list` shows what is active. If pip installs strange versions, or finds nothing, look there first.

You can also install from other sources: a local folder with `pip install .`, a file with `pip install ./price_tools-1.0.0-py3-none-any.whl`, or a Git repository with `pip install "git+https://git.example.com/shop/tool.git@v1.2.0"`.

### Exercise

A teammate runs `pip install rich`, then `python report.py`, and gets "No module named 'rich'". Write two commands that show the cause, and the command that installs the package in the right place.

### Solution

```bash
pip --version
python -c "import sys; print(sys.executable)"
python -m pip install rich
```

The first line prints the folder and the Python version that `pip` belongs to. The second prints which Python runs the program. If the two differ, the package went into the wrong place. The third command uses the pip of exactly this Python.

### Key points

- Use `python -m pip`, so that pip and python belong together.
- pip solves the needs of what you ask for now, and `pip check` finds older packages that no longer fit.
- `pip freeze` lists everything, so it hides which packages you chose.
- Quote version ranges in the shell.

### Questions

Question: You installed a package with pip, but Python says there is no module with that name. What is the likely cause, and how do you avoid it?
Answer: The pip command probably belongs to a different Python than the one you run. Use python -m pip with the same Python, inside the project's virtual environment, so both refer to the same place. It is also possible that the import name differs from the install name.

Question: What is the disadvantage of pip freeze as a way to record dependencies?
Answer: It prints all installed packages, including indirect ones and leftovers of experiments. You cannot see which ones the project really uses, so updating and removing gets hard. Keep a short list of direct dependencies and generate the full pinned list from it.

Question: What does python -m pip check do?
Answer: It compares the installed versions with the requirements of all installed packages and reports conflicts. They appear when packages are installed one after another, because a later install can replace a version that an earlier package needed.

## Distribution names, import names and the search path
`pip install PyYAML`, but `import yaml`. `pip install beautifulsoup4`, but `import bs4`. Beginners think this is a mistake. There are simply two kinds of names, and they need not agree.

### Two things called "package"

- A **distribution package** is what you download from the index. It has a name, a version and a list of dependencies.
- An **import package** is a folder with Python code that you load with `import`. A single file is a **module**.

One distribution can contain several import packages, or one with another name. Python itself gives you the connection:

```python
from importlib.metadata import version
from importlib.util import find_spec

print(find_spec("json") is not None)
print(find_spec("price_reader_that_is_missing") is not None)
print(version("pip").split(".")[0].isdigit())
```

Output:
```text
True
False
True
```

`find_spec` works with the import name, and tells you whether Python can find it without loading it. `version` works with the distribution name.

Because the names can differ, never answer `No module named 'xyz'` with a quick `pip install xyz`. The name on the index may belong to something else, and sometimes to an attacker who waits for exactly this. Look into the documentation of the library first.

### Names are normalized

For distributions, upper and lower case, `-`, `_` and `.` make no difference. `Price-List`, `price_list` and `price.list` are the same project on the index:

```python
import re


def normalize(name):
    return re.sub(r"[-_.]+", "-", name).lower()


print({normalize(n) for n in ["Price-List", "price_list", "price.list"]})
```

Output:
```text
{'price-list'}
```

For imports, every letter counts, and a hyphen is not allowed at all. So a distribution `price-list` usually contains the import package `price_list`.

### Where import looks

When you write `import money`, Python goes through a list of folders, `sys.path`, and takes the first match:

1. The folder of the script you started. With `python -m name` or in the interactive mode, it is the current folder.
2. Folders in the variable `PYTHONPATH`, if it is set.
3. The standard library.
4. `site-packages` of the active environment.

The first point leads to a classic trap. If you call your own file `random.py`, `email.py` or `requests.py`, your file is found before the real one, even when another library imports it:

```text
AttributeError: module 'random' has no attribute 'choice'
(consider renaming '/home/you/shop/random.py' since it has the same
name as the standard library module named 'random' and prevents
importing that standard library module)
```

Recent Python versions add this hint. In older ones you only see the first line. When an import behaves strangely, print where it came from:

```python
import json
from pathlib import Path

print(Path(json.__file__).parent.name, Path(json.__file__).name)
```

Output:
```text
json __init__.py
```

### Running a module

`python -m http.server` searches for a module like `import` does and runs it as a program. Three reasons to prefer `python -m tool` to `tool`: it surely belongs to this Python, it works when the scripts folder is not in `PATH`, and your own package can be started the same way if it contains a file `__main__.py`.

`python src/shop/report.py` is different. Then Python does not know that the file is part of the package `shop`, and an import such as `from . import prices` fails with "attempted relative import with no known parent package". Start it as `python -m shop.report` with the package installed or in the search path.

### Exercise

In a folder you have `email.py` with your own code and `send.py`, which contains `import http.client`. Running `python send.py` fails with an error about `email`. Your file `send.py` never mentions `email`. What happens?

### Solution

The standard module `http.client` itself imports the standard package `email`. Python searches the folder of the script first and finds your `email.py`, which lacks what the library needs. Rename your file, for example to `mail_text.py`, and delete the folder `__pycache__` if the old name is still in it.

### Key points

- The install name and the import name are two different names.
- Distribution names ignore case and treat `-`, `_` and `.` as equal, but import names are exact.
- The folder of the script comes first in `sys.path`, so your file can hide a library.
- `module.__file__` shows where an import came from.

### Questions

Question: Why is it risky to run pip install with the exact name from a missing import error?
Answer: The install name can differ from the import name. The same name on the index may be an unrelated or even harmful package, so look up the correct distribution name in the project's documentation first.

Question: How do you find out which file an imported module was loaded from?
Answer: Print module.__file__, or use importlib.util.find_spec with the name. If the path points into my own project instead of site-packages or the standard library, a file of mine has the same name and hides the real one.

Question: What is the difference between python shop/report.py and python -m shop.report?
Answer: The first puts the folder shop at the front of the search path and runs the file as a single script, so relative imports fail. The second searches for the package shop like an import and runs the module as part of it, so its imports work.

## Python versions and command line tools
Two needs are left before you begin a project. You need the right Python version, because a project may demand a newer one than your system has. And you want tools such as a formatter or a downloader on your machine, without creating an environment for each by hand.

### Several Pythons side by side

Do not replace the Python of your operating system. Install others next to it. The tool **uv** is a single program that manages Python versions, environments and packages, and it is very fast. It is not part of Python, so you install it once.

```bash
uv python install 3.14
uv python list
uv venv --python 3.14
```

The last line creates `.venv` with this version, and downloads Python first if it is missing. Other tools do the same job: **pyenv** installs versions and switches between them, and on Windows the command `py -3.14` starts a certain one.

A file `.python-version` in the project names the wanted version. uv and pyenv read it, so everybody uses the same.

### Tools that you use everywhere

Suppose you want the command `ruff`, a linter for Python. If you install it into the environment of one project, the other projects do not have it. If you install it into the system, you get the conflicts from the first lesson. The tools **pipx** and `uv tool` solve this. They create a hidden environment for each tool and put only its command into your path:

```bash
uv tool install ruff      # or: pipx install ruff
ruff check .
uv tool upgrade ruff
```

To run a tool once without keeping it, use `uvx` or `pipx run`:

```bash
uvx cowsay -t "done"
```

This downloads the package into a cache and runs it. As with every unknown package, check the name before you press Enter.

When does a tool belong in the project instead? When the result depends on its version, or when a colleague needs it to work on the project: test runner, type checker, linter. When it is only your personal comfort, install it for yourself.

### Scripts with their own dependencies

A single file script often needs one or two packages. There is a standard form to write them into the file, as a comment:

```python
# /// script
# requires-python = ">=3.12"
# dependencies = ["httpx>=0.27"]
# ///
import httpx

response = httpx.get("https://api.example.com/health")
print(response.status_code)
```

`uv run health.py` or `pipx run health.py` reads the block, creates an environment in the background and runs the file. For Python itself, these lines are only comments. This is a good way to share small helpers, because one file is enough.

### Which tool for which job

| Job | In the standard installation | Common alternatives |
|---|---|---|
| create an environment | `venv` | `uv venv`, `virtualenv` |
| install packages | `pip` | `uv pip`, Poetry, PDM |
| manage Python versions | none | `uv python`, pyenv |
| install personal tools | none | pipx, `uv tool` |
| manage a whole project | none | uv, Poetry, Hatch, PDM |
| packages beyond Python | none | conda |

**conda** is a world of its own. It has its own index and installs also things that are not Python, such as compilers and libraries for graphics cards. It is common in science. If you mix it with pip, install everything you can with conda first and use pip only at the end, because conda does not know what pip changes.

This course explains the ideas with pip, since every tool builds on them, and uses uv for projects, since it does the most with one command. The files are standard, so what you learn applies to the others too.

### Exercise

Decide for each case where to install it: (a) `pytest` for a shop project, (b) a command that downloads videos for you, (c) `black`, which formats the code of a team project, (d) `jupyter` for a data analysis project whose notebooks are shared.

### Solution

(a) and (c) belong in the project's development dependencies, because all colleagues and the build need the same version. (b) is personal: `uv tool install` or `pipx install`. (d) belongs in the project, too. The notebooks need the packages of the project's environment, and a tool in a hidden environment of its own cannot see them.

### Key points

- Install extra Python versions beside the system's one, never over it.
- pipx and `uv tool` give each command its own hidden environment.
- A script can name its dependencies in a comment block, and `uv run` or `pipx run` uses it.
- What the team needs belongs in the project, and personal tools do not.

### Questions

Question: Why use pipx or uv tool instead of installing a command with pip?
Answer: Each tool gets an environment of its own, so its dependencies cannot conflict with other tools or projects. The command is still available everywhere. With plain pip, all tools share one environment, and one install can break another tool.

Question: A colleague has Python 3.11 on the system, and the project needs 3.13. What do you advise?
Answer: Install 3.13 beside it with uv, pyenv or an installer, and create the project's environment with it. The system's Python stays as it is, because parts of the operating system may depend on it. A .python-version file records the choice for everybody.

Question: How can a single script declare the packages that it needs?
Answer: With a comment block that starts with "# /// script" and contains requires-python and dependencies. Tools such as uv run and pipx run read it, create a matching environment and start the script. Normal Python ignores it as a comment.
