---
title: Troubleshooting and interview preparation
level: advanced
---

## Finding the cause of install and import errors
Packaging questions in interviews are often small mysteries: "It works here and not there." Solve them in a fixed order, from the interpreter to the package. Say the steps aloud, because the interviewer wants to see the method.

### Four questions

1. **Which Python runs?** `python -c "import sys; print(sys.executable, sys.version)"`
2. **Where does it look?** `python -m site` prints the search path.
3. **What is installed there?** `python -m pip list`, `pip show -f name`, `pip check`.
4. **Which file is loaded?** `python -c "import x; print(x.__file__)"`

Most import errors end at the first question.

### Import errors

| Message | Usual cause |
|---|---|
| `No module named 'x'` | wrong environment, or install name differs from import name |
| `No module named 'x.y'` | your own file `x.py` hides the package, or a folder is missing in the wheel |
| `cannot import name 'f' from 'x'` | other version than expected, or a circular import |
| `attempted relative import with no known parent package` | a file of a package was started directly |
| `undefined symbol`, `DLL load failed` | compiled part does not fit the system or another library |

### Install errors

| Message | Usual cause |
|---|---|
| `externally-managed-environment` | install into the system's Python |
| `No matching distribution found` | wrong name, wrong index, or no version for this Python |
| `requires a different Python` | `requires-python` excludes yours |
| `Failed building wheel` | no fitting wheel, and the source build failed |
| `conflicting dependencies` | ranges that do not overlap |
| `THESE PACKAGES DO NOT MATCH THE HASHES` | other file than the locked one |

`No matching distribution found` deserves a second look. pip prints the versions it knows in brackets. If the list is `none`, the name or the index is wrong. If versions are listed but not yours, then the others need another Python version, or only wheels for other systems exist and `--only-binary` is active.

For `Failed building wheel`, scroll up to the **first** error of the build. The last lines only repeat that something went wrong.

### Case 1: the notebook that finds nothing

"I ran `pip install pandas` in the terminal. In the notebook, `import pandas` fails."

The notebook runs in a **kernel**, which is a Python of its own, maybe from another environment. Print `sys.executable` in a cell, and compare it with the terminal. Install into the right one with `%pip install pandas` inside the notebook, which uses the kernel's Python. Or register the project's environment as a kernel and choose it in the menu.

### Case 2: works for me, fails in the test system

"Same commit, same Dockerfile, but one server has an error in a date function."

Compare `pip freeze` from both. If they differ, the install is not locked, or one image was built earlier. If they are equal, compare the Python version, the base image and environment variables, such as the time zone. The lasting repair is one image that is built once and moves through all systems, with packages from a lock file.

### Case 3: a circular import

```python
import sys
import types

orders = types.ModuleType("orders")
sys.modules["orders"] = orders
try:
    from orders import create_order
except ImportError as error:
    print(str(error).split(" (")[0])
orders.create_order = lambda: "created"
print(orders.create_order())
```

Output:
```text
cannot import name 'create_order' from 'orders'
created
```

The import fails first, and a moment later the function exists. The example imitates what happens when `orders` imports `customers`, and `customers` imports back from `orders`. Python puts a module into `sys.modules` **before** it has run completely. The second import gets this half filled module, in which the function does not exist yet. Move the shared part into a third module, or do the import inside the function that needs it.

### Exercise

`python -m pip show shop-core` says version 2.1. In the program, `shop_core.__version__` is "1.8". Name two possible reasons and the command that decides between them.

### Solution

Either another copy is found first, for example a folder `shop_core` in the project or an entry in `PYTHONPATH`, or the author forgot to raise the number in the source. `python -c "import shop_core; print(shop_core.__file__)"` decides. If the path is outside `site-packages`, an old copy hides the installed one. If it is inside, the text in the package is wrong, and `importlib.metadata.version("shop-core")` gives the reliable answer.

### Key points

- First find out which Python runs, then where it looks, then what is installed.
- Read the first error of a failed build, not the last.
- In a notebook, install with `%pip`, so that the kernel's Python is used.
- A circular import meets a module that is only half loaded.

### Questions

Question: "No matching distribution found" appears for a package that exists on PyPI. What are the possible reasons?
Answer: pip may ask another index, the version may need a newer Python, or no file fits the system while source builds are forbidden. A typing mistake in the name or version is also common. The list of versions in the message shows which case it is.

Question: A package is installed, but the import fails only in the notebook. What do you check?
Answer: Which Python the kernel uses, by printing sys.executable in a cell. It is usually another environment than the one in the terminal. I install with %pip inside the notebook or select the right kernel.

Question: How would you make sure that test and production run the same packages?
Answer: I build one image from a lock file with exact versions and hashes, and promote the same image from test to production instead of building it again. Differences then can only come from configuration and data.

## Interview questions and longer scenarios
Interviewers use packaging to see whether you have worked on real projects. Beginners answer with commands. Experienced people explain which problem each tool solves and what can go wrong. Here are the comparisons and scenarios that come up most.

### Tools in one table

| Tool | What it is | Say in an interview |
|---|---|---|
| pip | installer | standard, solves versions, no lock file in the usual workflow |
| venv | creates environments | part of Python |
| pip-tools | locks requirements files | small addition to pip |
| Poetry | project manager | own lock file, mature, long in use |
| uv | project manager, installer, Python versions | very fast, one program |
| conda | packages and environments beyond Python | science, compiled libraries, own index |
| pipx | personal tools | one environment per tool |

If they ask which one is best, answer with a situation. A new service: uv, because one tool covers everything and builds are fast. An existing project with Poetry: keep it, since a change brings little. A science team with special libraries: conda, or uv if all wheels exist.

### Scenario 1: order in an old project

"You take over a Django application. There is a `requirements.txt` with 140 lines from `pip freeze`, Python 3.9, and nobody dares to update."

First make the present state repeatable: build an environment from the file, run the tests, and note what is missing. Then find the direct dependencies. Search the source for imports, and compare with the list. A tree tool such as `pipdeptree` shows which packages nobody asks for. Write perhaps 20 names into `pyproject.toml`, first with the present versions as lower limits, and create a lock file that keeps the old versions. Now the state is the same as before, but readable. After that, go in small steps: known weaknesses first, then Python itself, one minor version after another, then the framework by the path that its authors describe. Each step is one change with green tests. Say that you would add tests for the most important functions before the first update, if there are none.

### Scenario 2: a shared library for six teams

"Six services copy the same code for login. Make a package of it."

Discuss the content first: only what really is the same. Then the form. An internal package `acme-auth` on a private index, a small public interface, a lower limit for dependencies and no upper ones, and a change list. Six teams will not update on the same day, so the package must support old behavior for some time. Remove things only after a warning phase, in a major version. Run the tests against the lowest and the highest allowed versions of the web framework. Protect the name against confusion with public packages. Also mention the other choice: if all six services live in one repository, a **workspace** in uv lets them use the library directly, without publishing.

### Scenario 3: the broken Monday

"On Monday morning all builds fail in a package that you do not know. Nobody has merged anything."

The package has a new version, and the builds are not locked for it. Look into the last green log for the old version. As a quick step, pin that version, or lock the state of Friday, so that people can work again. Then find out who asks for the package with `uv tree --invert --package name`, or `pip show`. Report the bug, and look whether a repaired version exists. The lasting measure is a lock file in every project, plus a planned job that updates it and runs the tests. Then such news arrives as a red update proposal and not as a stop for everyone.

### Short questions

- **Is `requirements.txt` a lock file?** Only if it contains exact versions of all packages, best with checksums.
- **What does `-e` do?** It installs a link to the source, so that changes are active at once.
- **Why `python -m pip`?** To use the pip of exactly this Python.
- **What is in `dist-info`?** Name, version, dependencies, entry points and the list of installed files.
- **Can you delete `.venv`?** Yes, at any time, if the list of packages is complete.

### Exercise

Answer in one minute: "Why do Python developers have so many packaging tools, and which parts are the same for all?"

### Solution

"For a long time there was only a low level installer and setup scripts, so different groups built tools for their needs: locking, publishing, science packages, several Python versions. In the last years the formats were standardized. All tools read `pyproject.toml`, install the same wheels from the same index, follow the same version rules, and use normal virtual environments. They differ in speed, in the lock file and in how many jobs they cover. So I learn the standards, and choose the tool that the team has or that needs the fewest extra steps." The answer names history, common ground and a criterion.

### Key points

- Explain tools by the problem that they solve.
- With an old project, first make the present state repeatable, then change it in small steps.
- A shared library needs a small interface, open ranges and a calm way to remove things.
- An unlocked build can break without any change on your side.

### Questions

Question: What is the difference between pip and conda?
Answer: pip installs Python packages from PyPI into any environment. conda is a package and environment manager with its own index that also provides Python itself and libraries in other languages. In a conda environment, pip should be used only for what conda does not have, and at the end.

Question: How do you find out which of 140 installed packages your project really needs?
Answer: I collect the imports in the source, map them to distribution names, and compare them with the installed list. A dependency tree shows packages that only came in through others. Then I build a fresh environment from the short list and run the tests, because some are loaded only by name, such as database drivers.

Question: When would you use a workspace instead of a private index for shared code?
Answer: When all users of the code are in one repository and change together with it. A workspace links the packages directly and has one lock file. A private index is better if the users live in other repositories and update at different times.

Question: Your library supports Python 3.11 to 3.14. How do you test that?
Answer: The build runs the tests once per version, for example with a matrix of uv run --python, or with nox. I add one run with the lowest allowed versions of the dependencies and one with the newest, because users will have both.
