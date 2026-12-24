---
title: Projects and their dependencies
level: intermediate
---

## pyproject.toml, part by part
A project needs one place that says what it is called, which Python it needs and which packages it uses. For Python this is the file `pyproject.toml` in the root of the project. The format **TOML** consists of tables in square brackets with keys and values below.

```toml
[project]
name = "price-tools"
version = "1.2.0"
description = "Turns price lists into reports"
readme = "README.md"
requires-python = ">=3.12"
dependencies = [
    "httpx>=0.27",
    "tzdata; sys_platform == 'win32'",
]

[project.optional-dependencies]
excel = ["openpyxl>=3.1"]

[project.scripts]
price-tools = "price_tools.cli:main"

[dependency-groups]
dev = ["pytest>=8", "ruff"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.ruff]
line-length = 100
```

### The project table

`name` and `version` are the only things that a package cannot do without. `requires-python` protects users: pip on an older Python does not choose this version and looks for an earlier one that still fits. Give only a lower limit here. `dependencies` lists what the code needs when it runs, in the same form as in `requirements.txt`.

`[project.scripts]` creates commands. After an install there is a command `price-tools`. It imports the module `price_tools.cli` and calls the function `main`. This connection is called an **entry point**.

### Extras and groups

Two tables look similar and have different readers.

- `[project.optional-dependencies]` holds **extras**. They are features for users of the package. `pip install "price-tools[excel]"` installs the package and also `openpyxl`. Extras are part of what you publish.
- `[dependency-groups]` is for people who **work on** the project: tests, linter, documentation. Groups are not published. `pip install --group dev` installs one with current pip versions, and uv installs the group `dev` by default.

Before groups became a standard, projects used an extra with the name `dev`. You will still see this. It works, but it shows your private tools to every user.

### The build system

`[build-system]` says which tool turns the source into an installable package. `requires` lists what must be installed for this step, and `build-backend` names the object to call. Common choices are `hatchling`, `setuptools`, `uv_build`, `flit_core`, and `maturin` for code in Rust. For pure Python the choice matters little.

If the table is missing, tools assume setuptools for old projects. For an application that you never install as a package, you may leave it out. Then uv treats the project as "not a package" and only manages its dependencies.

### Settings of tools

Below `[tool.name]` each tool can keep its settings: `[tool.pytest.ini_options]`, `[tool.ruff]`, `[tool.mypy]`. So the root of the project stays free of ten small files.

### What came before

Older projects have a `setup.py`, a Python program that calls `setup(...)`. To know the name of the package, tools had to run it, with all risks. A `setup.cfg` was a step towards fixed data. With `pyproject.toml`, tools can read the facts without running foreign code. `setup.py` is still used when compiled parts need it, but the command `python setup.py install` is outdated. Use `pip install .` instead.

### Reading it yourself

Python can read the format since version 3.11:

```python
import tomllib

text = """
[project]
name = "price-tools"
dependencies = ["httpx>=0.27"]

[project.optional-dependencies]
excel = ["openpyxl>=3.1"]
"""
project = tomllib.loads(text)["project"]
print(project["name"], project["dependencies"])
print(sorted(project["optional-dependencies"]))
```

Output:
```text
price-tools ['httpx>=0.27']
['excel']
```

`tomllib` only reads. To change the file from a program, tools use other packages, and for the version there is `uv version --bump minor`.

### Exercise

A package reads CSV files always and Parquet files only for some users. The library for Parquet is large. Its developers use `pytest`. Write the dependency parts, and the command for a user who needs Parquet.

### Solution

```toml
[project]
name = "table-reader"
version = "0.3.0"
dependencies = []

[project.optional-dependencies]
parquet = ["pyarrow>=16"]

[dependency-groups]
dev = ["pytest>=8"]
```

```bash
python -m pip install "table-reader[parquet]"
```

CSV is part of the standard library, so no dependency is needed. In the code, import `pyarrow` inside the function that needs it, and explain in the error message which extra is missing.

### Key points

- `[project]` describes the package, and `[build-system]` names the tool that builds it.
- Extras are features for users, and dependency groups are tools for developers.
- `[project.scripts]` creates commands from functions.
- pyproject.toml is data, so tools can read it without running your code.

### Questions

Question: What is the difference between an optional dependency and a dependency group?
Answer: An optional dependency, or extra, is a published feature that users can choose to install. A dependency group is for people who work on the project, such as test tools, and is not part of the published package.

Question: What does the build-system table do?
Answer: It names the packages that are needed for building and the backend to call. pip or uv installs them into a temporary environment and asks the backend to create the package. So nobody has to know in advance which build tool a project uses.

Question: Why is pyproject.toml better than setup.py?
Answer: setup.py is a program that must run before a tool knows even the name of the package. That is slow, unsafe and can fail. pyproject.toml is data in a standard format, which every tool can read directly.

## Versions, ranges and how strict to be
Which version numbers exist, and what does `~=1.9` allow? Python has its own standard for this. It is similar to the semantic versioning of other languages, with differences that cause real bugs.

### The form of a version

A normal version is a list of numbers: `1.9.2`. Suffixes mark special ones:

| Version | Meaning |
|---|---|
| `2.0.0.dev3` | development state, before everything else |
| `2.0.0a1`, `2.0.0b2`, `2.0.0rc1` | alpha, beta, release candidate |
| `2.0.0` | the release |
| `2.0.0.post1` | the same release, repaired packaging |
| `2025.1` | a calendar version, year first |

They are compared by their parts, not as text. The package `packaging`, which most tools use, knows the rules:

```python
from packaging.specifiers import SpecifierSet
from packaging.version import Version

releases = ["1.4.0", "1.10.0", "1.9.2", "2.0.0rc1", "2.0.0"]
print(sorted(releases)[0], "comes first as text")
print([str(v) for v in sorted(map(Version, releases))])

for text in ["~=1.9", "~=1.9.0", ">=1.4,!=1.9.2", "==1.10.*"]:
    allowed = SpecifierSet(text).filter(releases)
    print(text, "->", ", ".join(allowed))
```

Output:
```text
1.10.0 comes first as text
['1.4.0', '1.9.2', '1.10.0', '2.0.0rc1', '2.0.0']
~=1.9 -> 1.10.0, 1.9.2
~=1.9.0 -> 1.9.2
>=1.4,!=1.9.2 -> 1.4.0, 1.10.0, 2.0.0
==1.10.* -> 1.10.0
```

### Reading the operators

- `==1.9.2` is exact, and `==1.10.*` allows every version that begins with 1.10.
- `>=1.4,<2` needs both conditions. The comma means "and".
- `!=1.9.2` leaves out one version, for example one with a known bug.
- `~=` means **compatible release**, and its meaning depends on how many parts you write. The last part may grow, the others stay. `~=1.9` allows 1.9 up to, but not including, 2.0. `~=1.9.0` allows 1.9.0 up to, but not including, 1.10.0. One small zero changes a lot.

Pre-releases are left out, as the output shows for `2.0.0rc1`. pip installs one only if you name it, if you pass `--pre`, or if nothing else exists.

There is no caret as in npm. Poetry knows `^1.9` in its own part of the file, but not the standard.

### Applications: exact

An application runs in places that you control. You want to deploy tomorrow what you tested today. So in the end every package is fixed to one version, including the transitive ones. You do not write this by hand. That is the job of the lock file in the next lesson.

### Libraries: open

A library is installed next to other packages, and there is only one version of each. If your library demands `httpx==0.27.0`, and another one demands `httpx>=0.28`, nobody can use both. So a library should ask for as little as possible:

- Give the **lowest version** that you have tested: `httpx>=0.27`.
- Exclude versions that are known to be broken.
- Add an upper limit only if you **know** that the next version breaks you.

The upper limit is a real dispute. With `<1`, users are safe from a surprise, but they cannot take the new version until you release again, even if it would work. In Python this blocks more than in Node, because two versions cannot live side by side. A limit that was wrong can be removed only in a new release of yours. Many experienced authors leave it out for this reason and test early against new versions instead.

If you leave out the lower limit, another problem appears. Somebody has an old `httpx` installed, your package accepts it, and your code fails at a function that did not exist then.

### What the numbers promise

Python projects follow semantic versioning only loosely. Some use the calendar, and some change behavior in minor releases after a warning phase. Read `DeprecationWarning` messages in your tests, because they announce what will break in the future.

### Exercise

Your library uses a function that was added in `httpx` 0.27. Version 0.28.0 has a bug that breaks you, and 0.28.1 repairs it. Write the requirement. Then say what an application should write instead.

### Solution

The library writes `httpx>=0.27,!=0.28.0`. It gives the lowest version that works and excludes only the one that is known to be bad. The application writes the same or a simple `httpx>=0.27` in `pyproject.toml`, and its lock file fixes one exact version, for example 0.28.1, for every install.

### Key points

- Versions are compared part by part, and pre-releases come before the release.
- `~=1.9` stays below 2, and `~=1.9.0` stays below 1.10.
- Libraries ask for a lower limit and few other things, and applications lock everything.
- Python can install only one version of a package per environment, so tight limits in libraries cause conflicts.

### Questions

Question: Why is an exact pin good in an application but harmful in a library?
Answer: An application controls its whole environment, so exact versions make installs repeatable. A library shares an environment with others, and an exact demand conflicts as soon as another package needs a different version.

Question: What is the difference between ~=2.1 and ~=2.1.0?
Answer: The last given part may grow. ~=2.1 allows 2.1 and higher, but below 3. ~=2.1.0 allows 2.1.0 and higher, but below 2.2. So the second one accepts only patch releases.

Question: Should a library set upper limits on its dependencies?
Answer: Only when a coming version is known to break it. A precaution such as <2 stops users from taking a new version that might work, and since only one version fits into an environment, it leads to conflicts. I set lower limits and run my tests regularly with the newest versions.

## Lock files and repeatable installs
Your `pyproject.toml` says `httpx>=0.27`. On Monday that means 0.28.1, and in March it means something newer, with other transitive packages. A **lock file** stores the complete answer: each package, its exact version, and checksums of its files. You write wishes, and the tool writes the result.

### Three ways to get one

**pip-tools** works with plain requirements files. You write `requirements.in`, and the tool writes `requirements.txt`:

```bash
pip-compile --generate-hashes requirements.in
pip-sync requirements.txt
```

```text
anyio==4.16.0 \
    --hash=sha256:5d0c0f...
    # via httpx
httpx==0.28.1 \
    --hash=sha256:75e98c...
    # via -r requirements.in
```

(The checksums are shortened.) The comments show who asked for each package. `pip-sync` makes the environment equal to the file and also removes what is not in it. A normal `pip install -r` never removes anything. `uv pip compile` creates the same format much faster.

**Project tools** such as uv, Poetry and PDM have a lock file of their own: `uv.lock`, `poetry.lock`, `pdm.lock`. They create it when you add a package, and install from it.

**pylock.toml** is a standard format for lock files. uv and PDM can write it, and pip can create one with the experimental command `pip lock`. It aims at a file that every installer can read. Until this is common everywhere, use the format of your project tool.

### The daily commands with uv

```bash
uv add httpx                          # pyproject.toml, uv.lock, environment
uv add --dev pytest                   # into the group dev
uv remove httpx
uv sync                               # environment equal to the lock file
uv sync --locked                      # fail if the lock file is out of date
uv run pytest                         # sync first, then run
uv lock --upgrade-package httpx       # update one package
uv tree                               # who needs what
```

`uv run` replaces activating. It makes sure that the environment fits the lock file before it starts the command. So the sentence "you forgot to install the new package" disappears.

In a build, use `--locked`. If somebody changed `pyproject.toml` and forgot the lock file, the build stops. The related option `--frozen` uses the lock file without this check.

### One file for all systems

A list made by plain `pip-compile` on Linux is right for Linux. On Windows, another set may be needed, because of markers such as `sys_platform == 'win32'`. `uv.lock` and `poetry.lock` are **universal**. They contain the answers for all systems and Python versions that the project allows, and each install picks the right part. With `uv pip compile --universal` you get the same for a requirements file.

This also explains some strange messages. If you say `requires-python = ">=3.9"`, the tool must find packages for 3.9 as well, although you use 3.13. When a dependency has stopped supporting 3.9, there may be no solution, or an old version is chosen. Raise the lower limit if you no longer need the old Python.

### Updating on purpose

A lock file does not make you safe from old versions. It only makes changes visible. Update regularly, in small steps, with a test run, and commit the file. A bot can open such changes for you. Reading the difference is worth it: a new transitive package that nobody expected deserves a question.

After a conflict in the lock file during a merge, do not edit it by hand. Take one side, correct `pyproject.toml`, and run `uv lock`. uv keeps the versions that are already in the file and adds only what is missing.

### Does a library need one?

For users it has no effect, because it is not part of the published package. For the people who work on the library it gives the same tools to all, so commit it as well. In addition, test sometimes with the newest and with the lowest allowed versions: `uv sync --upgrade` and `uv sync --resolution lowest-direct`.

### Exercise

A Docker image installs with `pip install -r requirements.txt`, and the file contains `httpx>=0.27` and `jinja2`. The image that was built today fails, and last week's works. Describe the cause and how you change the setup without a new project tool.

### Solution

The file has ranges and only direct packages, so each build gets the newest versions of everything. One of them changed. Move the two lines to `requirements.in`, create `requirements.txt` with `pip-compile --generate-hashes`, and commit both. From now on each build installs the same files, and the checksums make sure of it. To find the guilty package, compare `pip freeze` in the two images.

### Key points

- pyproject.toml holds wishes, and the lock file holds exact versions and checksums.
- `uv sync --locked` and `pip-sync` make an environment equal to the file.
- A universal lock file covers all systems and Python versions that the project allows.
- Commit the lock file, and update it on purpose in small steps.

### Questions

Question: You already list your dependencies in pyproject.toml. What does a lock file add?
Answer: The project file holds only your direct dependencies with ranges. The lock file fixes the exact version of every package, including indirect ones, so installs on other machines and later dates give the same set.

Question: What is the difference between pip install -r requirements.txt and pip-sync?
Answer: pip install adds and changes packages but leaves everything else in the environment. pip-sync also removes packages that are not in the file, so the environment is exactly what the file describes. Leftovers can hide a missing dependency.

Question: uv says that there is no solution for Python 3.9, but you use 3.13. Why does it care?
Answer: The project declares requires-python >=3.9, and the lock file must work for every allowed version. Some dependency has no release for 3.9 that fits. If 3.9 is no longer needed, raise the lower limit.

## Project layout, editable installs and data files
You have three modules and a few tests. Where do they go? The answer decides whether your tests check the same thing that your users will install.

### The src layout

```text
price-tools/
  pyproject.toml
  README.md
  src/
    price_tools/
      __init__.py
      cli.py
      report.py
      templates/
        report.html
  tests/
    test_report.py
```

The import package lives in `src/price_tools`. The other common form, the **flat layout**, puts `price_tools/` directly into the root.

The difference is in the search path. Python puts the current folder into it in many situations, for example with `python -m pytest`. With the flat layout, `import price_tools` then finds the folder in your project, even if the package was never installed. So a mistake in the packaging, such as a missing file, stays hidden: your tests are green, and the users get an error. With `src`, the package can be imported only if it is installed. Your tests then use it in the same way as everyone else.

### Editable installs

Must you install again after each change? No. An **editable install** puts a pointer into `site-packages` instead of copies:

```bash
python -m pip install -e .
```

After that, `import price_tools` loads the files from `src`, and a change is active at the next start. `uv sync` installs your own project in this way automatically. You need to repeat the install only if something in `pyproject.toml` changes, such as a new command in `[project.scripts]`.

### What makes a folder a package

A folder with a file `__init__.py` is a **regular package**. The file runs at the first import and may be empty. People often use it to offer the public functions in one place:

```python
# src/price_tools/__init__.py
from .report import build_report

__all__ = ["build_report"]
```

A folder without this file is a **namespace package**. Several distributions can put modules into the same namespace, for example `acme.billing` and `acme.mail`. This is useful for large companies and surprising for everyone else. If you forget `__init__.py` by accident, the import often works on your machine, and the build tool then leaves the folder out of the package. So always create the file.

### Data files

A package may need a template or a table. Do not open it with a path relative to the current folder, because the program can be started from anywhere. Ask Python for the files of the package:

```python
from importlib.resources import files


def read_text(package, name):
    return files(package).joinpath(name).read_text(encoding="utf-8")


first = read_text("json", "__init__.py").splitlines()[0]
print(first[:20])
```

Output:
```text
r"""JSON (JavaScript
```

The example reads a file of the standard package `json`. For your own you write `read_text("price_tools", "templates/report.html")`.

The file must also be part of the built package. Some backends, such as hatchling and uv_build, include all files inside the package folder. With setuptools you may have to name them under `[tool.setuptools.package-data]`. Do not trust, look:

```bash
uv build
python -m zipfile -l dist/price_tools-1.2.0-py3-none-any.whl
```

### The version in one place

A program wants to show its version with `--version`. Writing the number twice ends in two different numbers. Keep it in `pyproject.toml` and read it from the installed package:

```python
from importlib.metadata import PackageNotFoundError, version


def tool_version(name):
    try:
        return version(name)
    except PackageNotFoundError:
        return "not installed"


print(tool_version("price-tools-example-missing"))
```

Output:
```text
not installed
```

Some teams do it the other way round: the version comes from a Git tag, and the build backend writes it into the package.

### Tests outside the package

Keep `tests` beside `src`, so that they are not installed at users. Many small helpers with the name `tests` in `site-packages` are a known annoyance: two packages that both install a folder `tests` overwrite each other.

### Exercise

A package with the flat layout has the folders `shop/` and `shop/pdf/`. There is no `__init__.py` in `shop/pdf`. The tests pass, but a user reports "No module named 'shop.pdf'". Explain both observations and name two improvements.

### Solution

In the project folder, Python finds `shop/pdf` directly and treats it as a namespace package, so the import works. The build tool collected only folders with `__init__.py`, so `shop/pdf` is missing in the published package. First, add the file. Second, move to the `src` layout or test the built package in a clean environment, so that the next mistake of this kind shows up before a release.

### Key points

- With the `src` layout, tests use the installed package, so packaging mistakes are noticed.
- An editable install points to your source, so changes are active without a new install.
- Give every package folder an `__init__.py`.
- Read data files with `importlib.resources`, and check that they are in the built package.

### Questions

Question: Why do many projects put their code in src/package_name?
Answer: Python cannot import it by accident from the project folder. The tests must use the installed package, so a file or folder that is missing in the package leads to a failing test instead of a failing user.

Question: What is an editable install, and when do you need to repeat it?
Answer: It installs a link to the source instead of a copy, so changes in the code are used at the next start. It must be repeated when the metadata change, for example dependencies or commands in pyproject.toml, because these are written during the install.

Question: Your program opens "templates/report.html" and works in the project folder, but not after installation. Why?
Answer: The path is relative to the folder in which the program is started, not to the package. Use importlib.resources.files to find the file inside the package, and make sure that the build includes it.
