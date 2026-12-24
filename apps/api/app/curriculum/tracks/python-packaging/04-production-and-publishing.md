---
title: Security, builds and publishing
level: advanced
---

## Private indexes and supply chain attacks
Everyone can publish on PyPI, and `pip install` runs with your rights. An attack through a package that you install is called a **supply chain attack**. You cannot check every line of every dependency, but you can close the usual doors.

### The doors

- **A name that looks right.** `reqeusts` instead of `requests`, or the import name of a library that is installed under another name.
- **A stolen account.** A real project suddenly gets a bad version.
- **Dependency confusion**, explained below.
- **Code at install time.** A source distribution runs its build code during the install. A wheel does not. But a wheel can contain a file with the ending `.pth`, and lines in it that begin with `import` run at **every** start of Python in this environment.

### Dependency confusion

A company has a private index with a package `shop-billing`. The build uses this command:

```bash
pip install --extra-index-url https://pypi.acme.example/simple shop-billing
```

With `--extra-index-url`, pip asks both PyPI and the private index, treats them as equal, and takes the **highest version** from anywhere. An attacker who has seen the name in an error message uploads `shop-billing 99.0.0` to PyPI. The next build installs it.

Good protections, best first:

1. Use **one** index that you control, with `--index-url`. Let it pass on public packages, and let it never look outside for internal names.
2. Tie packages to an index. In uv:

```toml
[[tool.uv.index]]
name = "acme"
url = "https://pypi.acme.example/simple"
explicit = true

[tool.uv.sources]
shop-billing = { index = "acme" }
```

`explicit` means that this index is used only for packages that name it. Also without that, uv stops at the first index that knows a package, instead of comparing all.

3. Use a lock file with checksums. Another file does not fit, and the install stops.

### Checksums

```bash
pip install --require-hashes --only-binary :all: -r requirements.txt
```

`--require-hashes` demands a checksum for every package in the file, also for transitive ones. Then nobody can exchange the content, neither on the server nor on the way. `--only-binary :all:` avoids running build code. Install files made with `pip-compile --generate-hashes` contain what is needed, and `uv.lock` always contains checksums.

A checksum does not help if the version was already bad when you locked it.

### Waiting and checking

Many bad versions are found within days. So let others go first. uv has `exclude-newer`, and current pip versions have `--uploaded-prior-to P3D`, which accepts only files that are at least three days old. Use this when you **update** the lock file. For an urgent security fix, make an exception.

For known weaknesses there are scanners:

```bash
uvx pip-audit -r requirements.txt
```

`pip-audit` compares your versions with a public database of reports. As with every such tool, a clean result says only that nothing is **known**.

### Credentials

An index of your own needs a login. Do not write it into the address in `requirements.txt`, since this file is committed, and tools print addresses in logs. Use environment variables, `~/.netrc`, or the program `keyring`. For uv, the index with the name `acme` reads `UV_INDEX_ACME_USERNAME` and `UV_INDEX_ACME_PASSWORD`. In a build, give a token that may only read.

### Other habits

- Prefer few dependencies. Each one brings its own, and their authors.
- Separate the job that installs and tests from the job that holds the keys for production.
- Name a source for each package you add: who maintains it, when was the last release, is the source public?
- If a bad version ran on a machine, replace all secrets that this machine could read. Removing the package is not enough.

### Exercise

Your company's `Dockerfile` contains `RUN pip install --extra-index-url https://ci:s3cret@pypi.acme.example/simple -r requirements.txt`, and `requirements.txt` lists `acme-auth` without a version. Name three problems and describe a better setup.

### Solution

The password stands in the file, in the history of the repository and in the layers of the image. Internal names can be taken over on PyPI, because both indexes are equal. And without exact versions and checksums, every build may install something else. Better: one internal index as `--index-url` that passes on public packages, a locked file with checksums installed with `--require-hashes`, and the login as a build secret that is present only during this one step.

### Key points

- With `--extra-index-url`, the highest version wins, wherever it comes from.
- Use one controlled index, or tie each internal package to its index.
- Checksums stop exchanged files, and `--only-binary` stops code at install time.
- Let new versions wait some days, and scan for known weaknesses.

### Questions

Question: Why is adding a private index with the extra index option dangerous for internal package names?
Answer: Pip looks at all indexes together and picks the highest version. Anyone can publish the same name with a higher version on the public index, and your build would install that one. Use a single controlled index, or tie each name to its source.

Question: Does installing a package already run its code?
Answer: With a source distribution yes, because the build backend and possibly a setup.py run. With a wheel, the files are only unpacked. But its code runs at the first import, and a .pth file in it can even run at each start of Python.

Question: What do hashes in a lock file protect against, and what not?
Answer: They make sure that you get exactly the files that were locked, even if the index or the connection is manipulated. They do not tell you whether the locked version itself is good, and they do not find known weaknesses.

## Installs in containers and on build servers
An image for a small service has 1.5 GB, and each build takes six minutes. Both numbers usually come from the way packages are installed. With the right order of steps, a build after a code change takes seconds, and the image holds only what the program needs.

### A good Dockerfile

```dockerfile
FROM python:3.13-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --no-install-project
COPY src ./src
COPY README.md ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --no-editable

FROM python:3.13-slim
WORKDIR /app
COPY --from=build /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH"
USER 1000
CMD ["price-tools", "serve"]
```

Read it step by step:

1. Only the two files that describe the dependencies are copied first. Docker uses the stored result of the next step until one of them changes.
2. `--no-install-project` installs only the dependencies, because the source is not there yet. `--no-dev` leaves out the test tools.
3. The cache mount keeps downloaded files between builds, outside the image.
4. Then the source comes, and the project itself is installed. `--no-editable` copies it into the environment, so that the second stage does not need the folder `src`.
5. The second stage takes only the finished environment. Build tools and caches stay behind.

Both stages must have the same Python version and the same kind of system, because the environment refers to the path of Python and may contain compiled files. The environment must also stay at the same path.

`UV_COMPILE_BYTECODE` creates the `.pyc` files during the build. Python would otherwise do this at the first start, each time a new container begins.

### The same with pip

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir --require-hashes -r requirements.txt
COPY src ./src
ENV PYTHONPATH=/app/src
USER 1000
CMD ["python", "-m", "price_tools"]
```

`--no-cache-dir` prevents the download cache from ending up in the image. In a container, an environment is not strictly needed, because the container itself is separate. Many people use one anyway: it is easy to copy to the second stage, and it stays apart from packages of the system.

### Which base image?

| Image | Notes |
|---|---|
| `python:3.13` | large, with compilers, good for building |
| `python:3.13-slim` | small Debian, the best default |
| `python:3.13-alpine` | very small, but uses musl, so some wheels are missing |

Alpine saves some megabytes. If then a package has to be compiled, the build is slower, and with the compiler the image is larger than before. More and more packages offer `musllinux` wheels, so check yours before you decide.

### Common problems

- **`COPY . .` before the install.** Each changed line of code starts the whole install again.
- **`.venv` from the laptop in the image.** Write `.venv` into `.dockerignore`.
- **The program finds no packages.** The command uses the system's Python. Put the environment's `bin` into `PATH`, or call it with the full path.
- **Logs appear late.** Python stores output when it is not writing to a terminal. Set `PYTHONUNBUFFERED=1`.

### Build servers

```yaml
steps:
  - uses: actions/checkout@v6
  - uses: astral-sh/setup-uv@v7
    with:
      enable-cache: true
  - run: uv sync --locked
  - run: uv run pytest
```

The cache holds downloads and built wheels, and its key is the content of `uv.lock`. With pip, `actions/setup-python` offers `cache: pip`. In both cases the environment itself is built anew each time, which is fast when nothing must be downloaded.

If you support several Python versions, run the job once per version. `uv run --python 3.12 pytest` chooses one. **tox** and **nox** describe such a matrix of environments in a file, so that you can run it locally too.

### Exercise

An image based on `python:3.13` copies everything, runs `pip install .` and starts with `python -m shop`. It has 1.4 GB, contains `pytest`, and each build takes four minutes. List the changes in the order of their benefit.

### Solution

First, copy `pyproject.toml` and the lock file alone and install the dependencies before the source. Then a normal build takes seconds. Second, use two stages with a slim image at the end, which removes compilers and caches. Third, leave out the development group, so that `pytest` disappears. Fourth, install from the lock file instead of solving again. A `.dockerignore` with `.venv` and `.git` makes the copying fast and safe.

### Key points

- Install dependencies in a layer of their own, before you copy the source.
- Use a second stage that receives only the finished environment.
- Both stages need the same Python, system and path.
- Take `slim` as the default, and check wheels before you choose Alpine.

### Questions

Question: Why do you copy the lock file before the source code in a Dockerfile?
Answer: The layer with the installed packages depends only on that file, so Docker can reuse it when only the code changes. If the source is copied first, every change makes the install run again.

Question: Can you copy a virtual environment from one image stage to another?
Answer: Yes, if both stages have the same Python at the same path, the same type of system, and the environment stays at the same place. It contains full paths and maybe compiled files. The project itself must not be installed as editable, because then only a link to the source would be copied.

Question: Is Alpine a good base for Python images?
Answer: It depends on the packages. Alpine uses musl, so the common manylinux wheels do not fit. If a package has no musllinux wheel, it is compiled, which costs time and tools. For most services the slim Debian image is simpler and hardly larger.

## Project: publish a command line package
You will build `price-tools`, a small package with one command, test the built files, and publish it from a build server. Each step uses something from the earlier lessons.

### Step 1: create the project

```bash
uv init --package price-tools
cd price-tools
uv add --dev pytest
```

This creates `pyproject.toml`, the folder `src/price_tools`, a lock file and an environment. `--package` adds the build system, since the result will be installed.

### Step 2: write the code

```python
import argparse
import csv
import io


def total(text, column="cents"):
    rows = csv.DictReader(io.StringIO(text))
    return sum(int(row[column]) for row in rows)


def main(argv=None):
    parser = argparse.ArgumentParser(prog="price-tools")
    parser.add_argument("--column", default="cents")
    parser.add_argument("text", help="CSV text with a header line")
    args = parser.parse_args(argv)
    print(f"{total(args.text, args.column) / 100:.2f}")
    return 0


main(["name,cents\npen,250\nbook,1000"])
```

Output:
```text
12.50
```

In the package, this goes into `src/price_tools/cli.py`, without the last line. `main` accepts an optional list of arguments. So a test can call it directly, and the command line works as well, because `None` makes `argparse` read the real arguments.

### Step 3: describe it

```toml
[project]
name = "price-tools"
version = "0.1.0"
description = "Adds up prices in CSV data"
readme = "README.md"
requires-python = ">=3.12"
license = "MIT"
license-files = ["LICENSE"]
dependencies = []

[project.urls]
Source = "https://git.example.com/acme/price-tools"

[project.scripts]
price-tools = "price_tools.cli:main"
```

The value that `main` returns becomes the exit code, so 0 means success. `uv run price-tools "$(cat prices.csv)"` starts it during development. A real tool would read files. This version keeps the example short.

### Step 4: test the code and the package

```python
from price_tools.cli import main, total


def test_total():
    assert total("name,cents\npen,250\nbook,1000") == 1250


def test_command(capsys):
    assert main(["name,cents\npen,99"]) == 0
    assert capsys.readouterr().out == "0.99\n"
```

Then build, look inside, and run the finished wheel in an empty environment:

```bash
uv run pytest
uv build
python -m zipfile -l dist/price_tools-0.1.0-py3-none-any.whl
uv run --isolated --no-project --with dist/*.whl price-tools --help
```

The last line installs the wheel into a temporary environment without your project. If a file or a dependency is missing, it fails here and not at your users.

### Step 5: a trial run

There is a second index for practice, **TestPyPI**. It has its own accounts and is cleaned from time to time.

```bash
uv publish --publish-url https://test.pypi.org/legacy/ dist/*
```

Look at the page of the package there: does the description look right, are the links correct? With pip tools, `twine check dist/*` tests the description, and `twine upload dist/*` does the upload.

### Step 6: publish from the build server

Do not store a token that is valid forever. PyPI supports **trusted publishing**. On the website you state which repository and which workflow file may publish this package. The build server then proves its identity and gets a token for a few minutes.

```yaml
on:
  push:
    tags: ["v*"]
jobs:
  publish:
    runs-on: ubuntu-latest
    environment: pypi
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v6
      - uses: astral-sh/setup-uv@v7
      - run: uv sync --locked
      - run: uv run pytest
      - run: uv build
      - run: uv publish
```

`environment: pypi` allows a further rule: a person must confirm before the job runs.

A release is now: `uv version --bump minor`, write the change list, commit, set the tag `v0.2.0`, push.

### When a release is wrong

A file on PyPI can never be exchanged, and a deleted version number cannot be used again. So repair the mistake with a new version. Then **yank** the bad one on the website. Yanked versions are ignored by installers, except when somebody demands exactly this version. So existing lock files still work, and nobody new gets it.

### Key points

- Write `main(argv=None)`, so that tests and the command use the same function.
- Test the built wheel in an empty environment, not only the source.
- Try the upload on TestPyPI first, and publish with trusted publishing.
- Files on PyPI are final: release a new version and yank the bad one.

### Questions

Question: How does a command such as price-tools get onto the user's machine?
Answer: The project declares it under project.scripts with a module and a function. The wheel stores this as an entry point, and the installer writes a small start script into the environment's bin folder that imports the module and calls the function.

Question: What does it mean to yank a release?
Answer: The version stays on the index but is skipped when an installer looks for a version. Only an exact request, such as in a lock file, still gets it. So broken versions do not spread further, and existing builds do not fail.

Question: Why test the wheel when the tests already passed on the source?
Answer: The wheel can lack files, folders or dependencies that exist in the project folder. Installing it into a clean environment and calling the command shows exactly what a user would experience.
