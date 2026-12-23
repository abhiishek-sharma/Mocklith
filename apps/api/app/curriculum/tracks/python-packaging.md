---
title: Python packaging
group: tools
summary: Keep environments separate, pin what you install and publish your own package.
aliases: pip, virtualenv, venv, pyproject.toml, PyPI, uv package manager
---

# Basic

## Virtual environments keep projects apart
Python installs packages into an environment, and an environment holds only one version of each package. If two projects share one, they will sooner or later need different versions. A virtual environment is a folder with its own Python command and its own packages, so each project gets one. Activating it only puts its folder first in your `PATH`. You can also skip that step and call `.venv/bin/python` directly. Do not move or commit this folder. Delete it and build it again when something is wrong. On many Linux systems, installing into the system Python is refused with the message "externally managed environment", because system tools rely on it. The right answer is a virtual environment, not a force flag.

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
python -m pip install requests
deactivate
```

Question: What problem does a virtual environment solve?
Answer: One environment can hold only one version of a package. A virtual environment gives each project its own set, so projects with different needs do not conflict and the system Python stays untouched.

## Installing packages with pip
`pip` downloads packages from the Python Package Index, PyPI, and installs them with everything they need. A `requirements.txt` file lists packages, one per line, so others can install the same set. Run it as `python -m pip` rather than plain `pip`. Then you know which Python gets the package. The classic "I installed it but import fails" comes from a `pip` that belongs to another Python. `pip freeze` prints every installed package with its exact version, including those you never asked for by name, so the result does not show which ones your project really chose.

```bash
python -m pip install "httpx>=0.27"
python -m pip install -r requirements.txt
python -m pip freeze > requirements.txt
python -m pip show httpx
```

Question: You installed a package with pip, but Python says there is no module with that name. What is the likely cause, and how do you avoid it?
Answer: The pip command probably belongs to a different Python than the one you run. Use python -m pip with the same Python, inside the project's virtual environment, so both refer to the same place.

## Install names and import names
The name you install and the name you import can differ, because they are two different things. A distribution is what you download from PyPI. A module or import package is the Python code inside it. For example, you install `PyYAML` but write `import yaml`, and you install `beautifulsoup4` but write `import bs4`. So do not guess an install name from an import error. A name that looks right may belong to an unrelated or harmful package. Check the project's own documentation. Another trap is a file of yours named like a library, such as `random.py`, because Python may import your file instead.

```python
import importlib.util

for name in ["json", "yaml_parser_that_is_missing"]:
    found = importlib.util.find_spec(name) is not None
    print(name, "can be imported" if found else "was not found")
```

Output:
```text
json can be imported
yaml_parser_that_is_missing was not found
```

Question: Why is it risky to run pip install with the exact name from a missing import error?
Answer: The install name can differ from the import name. The same name on PyPI may be an unrelated or even harmful package, so look up the correct distribution name in the project's documentation first.

# Intermediate

## One pyproject.toml for the project
`pyproject.toml` is the standard file that describes a Python project. The `[project]` table gives the name, version, supported Python versions and dependencies. The `[build-system]` table names the tool that builds the package, such as hatchling or setuptools, so any installer can build it without running a script of yours first. Many tools keep their settings there too, under `[tool.name]`. It replaces the older `setup.py` for most projects. Extras under `[project.optional-dependencies]` are features users can choose. Tools that only developers need go in `[dependency-groups]`, which are not published with the package.

```toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[project]
name = "shop-reports"
version = "1.2.0"
requires-python = ">=3.11"
dependencies = ["httpx>=0.27"]

[project.optional-dependencies]
excel = ["openpyxl>=3.1"]

[dependency-groups]
dev = ["pytest>=8"]
```

Question: What is the difference between an optional dependency and a dependency group?
Answer: An optional dependency, or extra, is a published feature that users can choose to install. A dependency group is for people who work on the project, such as test tools, and is not part of the published package.

## Loose ranges for libraries, exact pins for apps
An application and a library have different needs. An application runs in one place you control, so pin every package, also the indirect ones, to an exact version. Then each install gives the same result. A library shares an environment with other packages. If it demands `httpx==0.27.0`, it cannot be installed next to anything that needs another version. So a library states the lowest version it really needs, and excludes only versions that are known not to work. `~=2.1` means at least 2.1 but below 3. Upper limits "just in case" cause conflicts for users later, while missing lower limits let someone run a version you never tried.

```python
def fits(version, low, high):
    parts = tuple(int(p) for p in version.split("."))
    return low <= parts < high


available = ["2.0.9", "2.1.0", "2.10.0", "3.0.0"]
print([v for v in available if fits(v, (2, 1), (3,))])
```

Output:
```text
['2.1.0', '2.10.0']
```

Question: Why is an exact pin good in an application but harmful in a library?
Answer: An application controls its whole environment, so exact versions make installs repeatable. A library shares an environment with others, and an exact demand conflicts as soon as another package needs a different version.

## Lock files and repeatable installs
A lock file records the full result of solving your dependencies: each package, its exact version and usually hashes of its files. You write short ranges in `pyproject.toml`, and a tool works out the rest. `pip-compile` from pip-tools writes a fully pinned requirements file. Poetry has its own lock file. `uv` is a fast tool that can manage Python versions, environments and locking in one place, and writes `uv.lock`. There is also a standard lock format, `pylock.toml`, which some tools can read or write. Commit the lock file, install from it in builds, and update it on purpose. A lock made on one system may not cover another unless the tool resolves for several platforms.

```bash
uv add httpx          # edits pyproject.toml, uv.lock and the environment
uv sync --locked      # fails if the lock file is out of date
uv run pytest
uv lock --upgrade-package httpx
```

Question: You already list your dependencies in pyproject.toml. What does a lock file add?
Answer: The project file holds only your direct dependencies with ranges. The lock file fixes the exact version of every package, including indirect ones, so installs on other machines and later dates give the same set.

# Advanced

## Wheels, source packages and compiled code
A project publishes two kinds of file. A wheel is ready to install: the installer unpacks it into place, and none of the package's code runs. A source distribution, or sdist, must be built first, which runs the build tool and may need a compiler. The wheel's name says where it fits. `py3-none-any` works everywhere, while `cp312-cp312-manylinux_2_28_x86_64` needs CPython 3.12 on a certain kind of Linux. If no wheel fits your system, pip falls back to the sdist. That is why an install that takes seconds on your laptop may take minutes or fail with a compiler error in a small container or on a very new Python version.

Before you publish, install the built wheel into a clean environment and run your tests there. With the `src` layout, where code sits in `src/name`, tests cannot import the local folder by accident, so files missing from the wheel are noticed.

```python
name = "fastgrid-2.4.0-cp312-cp312-manylinux_2_28_x86_64.whl"
dist, version, python, abi, platform = name.removesuffix(".whl").split("-")
print(dist, version)
print("python:", python)
print("platform:", platform)
```

Output:
```text
fastgrid 2.4.0
python: cp312
platform: manylinux_2_28_x86_64
```

Question: An install works on your laptop but fails with a compiler error in a container. What is the likely reason?
Answer: No published wheel fits the container's system or Python version, so pip tried to build the source package and found no compiler. Use a base image that a wheel supports, or build the wheel elsewhere and install that.

## How the resolver finds or fails to find versions
Since an environment holds one version of each package, the installer must find a set in which every requirement is met at once. It picks candidates, reads what they need and goes back when two demands conflict. In the worst case this search is very expensive, so an install that seems stuck is often pip trying many old versions one after another. A clear lower limit on the package it keeps trying shortens the search a lot. When no set exists, the error names the packages that disagree. Then upgrade one of them, look for a release that fits both, or run the two tools in separate environments. Unlike npm, Python cannot install two versions of a library side by side for different users of it.

The habit to avoid is installing packages one by one until it works. A later `pip install` can replace a version that an earlier package needed. `pip check` reports such damage.

```python
needs = {"app-a": {1, 2, 3}, "app-b": {3, 4}, "app-c": {4, 5}}


def shared(*apps):
    return sorted(set.intersection(*(needs[a] for a in apps)))


print(shared("app-a", "app-b"))
print(shared("app-a", "app-b", "app-c"))
```

Output:
```text
[3]
[]
```

Question: Two of your dependencies need versions of the same library that do not overlap. Why can Python not install both versions, and what can you do?
Answer: An environment holds only one version of each package, and an import finds just that one. Upgrade one of the two so their ranges overlap, replace one, or run them in separate environments.

## Private indexes and dependency confusion
Companies often keep internal packages on a private index. If you add it with `--extra-index-url`, pip treats all indexes as equal and takes the highest version it finds on any of them. An attacker who learns the name `shop-billing` can upload a version 99.0 to the public index, and your build installs theirs. This is dependency confusion. Use one index that you control as the only source, and let it pass through the public packages you allow. Some tools can tie a package to one index, and `uv` by default stops at the first index that has the name.

Hashes add a second layer. With `--require-hashes`, pip refuses any file that is not the one you locked. When you publish, prefer trusted publishing, where the build system gets a short lived credential, over a long lived token stored in a build setting. A released file cannot be replaced, so fix a bad release with a new version and yank the old one.

```bash
python -m pip install --index-url https://packages.example.com/simple \
  --require-hashes --only-binary :all: -r requirements.txt
```

Question: Why is adding a private index with the extra index option dangerous for internal package names?
Answer: Pip looks at all indexes together and picks the highest version. Anyone can publish the same name with a higher version on the public index, and your build would install that one. Use a single controlled index, or tie each name to its source.
