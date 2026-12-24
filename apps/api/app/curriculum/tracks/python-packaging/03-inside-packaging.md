---
title: How packaging works inside
level: advanced
---

## Wheels and source distributions
When you publish a version, you upload two kinds of files. One is ready to use, and the other is raw material. Which one pip picks decides whether an install takes a second or ends in a page of compiler errors.

### The wheel

A **wheel** is a zip file with the ending `.whl`. It holds the files as they will lie in `site-packages`, plus a folder with information. Installing it means unpacking it. No code of the package runs. You can prove how simple the format is by making one by hand:

```python
import sys
import tempfile
import zipfile
from importlib.metadata import version
from pathlib import Path

folder = Path(tempfile.mkdtemp())
wheel = folder / "priceline-1.0.0-py3-none-any.whl"
info = "priceline-1.0.0.dist-info"
code = "def euros(cents):\n    return f'{cents / 100:.2f} EUR'\n"
files = {
    "priceline/__init__.py": code,
    f"{info}/METADATA": "Metadata-Version: 2.4\nName: priceline\n"
    "Version: 1.0.0\n",
    f"{info}/WHEEL": "Wheel-Version: 1.0\nRoot-Is-Purelib: true\n"
    "Tag: py3-none-any\n",
}
with zipfile.ZipFile(wheel, "w") as archive:
    for name, text in files.items():
        archive.writestr(name, text)

site = folder / "site-packages"
with zipfile.ZipFile(wheel) as archive:
    archive.extractall(site)
sys.path.insert(0, str(site))
import priceline

print(priceline.euros(1250), "from version", version("priceline"))
```

Output:
```text
12.50 EUR from version 1.0.0
```

The folder `priceline-1.0.0.dist-info` is what `pip list` and `importlib.metadata` read. A real wheel also has a file `RECORD` with each path and its checksum. pip uses it to remove exactly these files later. A file `entry_points.txt` lists the commands, and pip creates a small start script for each one.

### Reading the name

```text
fastgrid-2.4.0-cp313-cp313-manylinux_2_28_x86_64.whl
```

The name has the parts: distribution, version, Python tag, ABI tag, platform tag.

| Part | Example | Meaning |
|---|---|---|
| Python tag | `cp313`, `py3` | CPython 3.13, or any Python 3 |
| ABI tag | `cp313`, `abi3`, `none` | binary interface that compiled parts need |
| Platform tag | `any`, `win_amd64`, `macosx_11_0_arm64` | operating system and processor |

`py3-none-any` fits everywhere, because it is pure Python. `manylinux_2_28` means: works on Linux systems whose C library glibc has version 2.28 or newer. `musllinux` is for systems with the library musl, above all Alpine Linux. `abi3` marks compiled code that works with several Python versions.

pip has a list of tags that fit your machine, best first. It takes the best match among the files of the version.

### The source distribution

A **source distribution**, short sdist, is an archive `fastgrid-2.4.0.tar.gz` with the source and `pyproject.toml`. If no wheel fits, pip downloads it, creates a temporary environment, installs the build tools into it and builds a wheel on **your** machine. This can need a compiler and system libraries, and it runs code of the package during the install.

So one sentence explains many problems: no wheel fits, so pip builds from source. Typical reasons are a brand new Python version, a rare processor, or an Alpine image with a package that has only `manylinux` wheels.

Upload both files. The wheel serves nearly all users, and the sdist serves special systems and people who want to check or package your source.

### Looking and forcing

```bash
python -m pip download --no-deps fastgrid     # which file is chosen?
python -m pip install --only-binary :all: fastgrid
python -m pip debug --verbose                 # the tags that fit here
```

`--only-binary :all:` forbids source builds. The install then fails at once with a clear message, instead of after ten minutes in a compiler. It is a good setting for production images, and it is also safer.

### Exercise

A package offers these files for version 3.0: `x-3.0-cp312-cp312-manylinux_2_28_x86_64.whl`, `x-3.0-cp313-cp313-win_amd64.whl` and `x-3.0.tar.gz`. What does pip do (a) with Python 3.12 on Debian on an Intel computer, (b) with Python 3.13 on the same system, (c) with Python 3.12 in an Alpine image?

### Solution

(a) It takes the first wheel, because all tags fit. (b) The Linux wheel is for 3.12, and the 3.13 wheel is for Windows, so none fits. pip builds from the `.tar.gz` and needs a compiler. (c) Python fits, but Alpine uses musl and `manylinux` needs glibc, so it builds from source as well. For (b) and (c), another Python version or a Debian based image is the simple way out.

### Key points

- A wheel is a zip file that is unpacked, and no code of the package runs.
- The tags in the file name say which Python, binary interface and platform it fits.
- Without a fitting wheel, pip builds from the source distribution on your machine.
- `--only-binary :all:` turns such surprises into a clear error.

### Questions

Question: An install works on your laptop but fails with a compiler error in a container. What is the likely reason?
Answer: No published wheel fits the container's system or Python version, so pip tried to build the source package and found no compiler. Use a base image that a wheel supports, or build the wheel elsewhere and install that.

Question: What is the difference between a wheel and a source distribution?
Answer: A wheel is the finished result. It is unpacked into site-packages without running any code of the package. A source distribution contains the source and must be built first, which runs the build backend and may need a compiler.

Question: What does py3-none-any in a file name tell you?
Answer: The wheel works with any Python 3, needs no particular binary interface and runs on every platform. That is the case for pure Python packages. Packages with compiled parts need one wheel per platform and often per Python version.

## What a build backend does
You run `pip install .` or `uv build`, and a wheel appears, whichever tool the project uses. This works because the two sides agreed on a small interface. Knowing it takes the mystery out of build errors.

### Frontend and backend

- The **frontend** is what you call: `pip`, `uv build`, or `python -m build`. It reads `[build-system]`, creates an empty temporary environment, installs the packages from `requires` into it, and then calls the backend.
- The **backend** knows how to turn your source into files. It is a Python object with a few functions. The two required ones are `build_wheel` and `build_sdist`.

Before this agreement, every tool simply ran `setup.py` and hoped that setuptools was installed. The new way allows different backends to compete, and users never have to know which one is used.

### A working backend

The interface is small enough to write a backend yourself. This one handles projects with a few single modules:

```python
# tools/backend.py
import base64
import hashlib
import tomllib
import zipfile
from pathlib import Path


def build_wheel(wheel_directory, config_settings=None, metadata_directory=None):
    project = tomllib.loads(Path("pyproject.toml").read_text())["project"]
    name, version = project["name"], project["version"]
    info = f"{name}-{version}.dist-info"
    files = {p.name: p.read_bytes() for p in Path().glob("*.py")}
    meta = f"Metadata-Version: 2.4\nName: {name}\nVersion: {version}\n"
    files[f"{info}/METADATA"] = meta.encode()
    tags = "Wheel-Version: 1.0\nRoot-Is-Purelib: true\nTag: py3-none-any\n"
    files[f"{info}/WHEEL"] = tags.encode()
    record = ""
    for path, data in files.items():
        digest = base64.urlsafe_b64encode(hashlib.sha256(data).digest())
        record += f"{path},sha256={digest.decode().rstrip('=')},{len(data)}\n"
    files[f"{info}/RECORD"] = f"{record}{info}/RECORD,,\n".encode()
    filename = f"{name}-{version}-py3-none-any.whl"
    with zipfile.ZipFile(Path(wheel_directory) / filename, "w") as wheel:
        for path, data in files.items():
            wheel.writestr(path, data)
    return filename
```

```toml
[project]
name = "greeter"
version = "0.1.0"

[build-system]
requires = []
build-backend = "backend"
backend-path = ["tools"]
```

With a file `greeter.py` beside it, `pip install .` really installs the project. pip changes into the project folder, calls `build_wheel` with a target folder, and gets back the file name. `backend-path` allows a backend that lives in the project itself. Use a real backend for your work, since this one ignores dependencies, commands and folders.

### Build isolation

The temporary environment is called **build isolation**. Its effect surprises people: the build does **not** see the packages in your environment. If `setup.py` imports `numpy` and the build fails with "No module named numpy", although numpy is installed, then `numpy` is missing in `requires`. `--no-build-isolation` turns the isolation off, and then you are responsible for all build tools yourself. That is useful only for special cases, such as a build without a network.

### The common backends

| Backend | Good for |
|---|---|
| `hatchling` | pure Python, sensible defaults, plugins |
| `setuptools` | old projects, C extensions, many special cases |
| `uv_build` | pure Python in projects with uv |
| `flit_core` | small pure Python packages |
| `scikit-build-core`, `meson-python` | C, C++ and Fortran with CMake or Meson |
| `maturin` | Rust |

They differ in which files they include by default. This is the most frequent source of errors, so check the list of files of your wheel after each change of the backend.

### Why build twice?

`python -m build` and `uv build` create the source distribution first, and then build the wheel **from it**, not from your folder. So they notice if a file is missing in the source distribution. A wheel that you build directly from the folder would hide that.

### Dynamic values

Some values are not fixed in the file, for example a version that comes from a Git tag. They must be announced:

```toml
[project]
name = "price-tools"
dynamic = ["version"]

[tool.hatch.version]
source = "vcs"

[build-system]
requires = ["hatchling", "hatch-vcs"]
build-backend = "hatchling.build"
```

Then a tool cannot read the version without calling the backend. In a build server, remember that a shallow Git checkout has no tags, so the version would be wrong. Fetch the full history there.

### Exercise

`pip install .` fails with `ModuleNotFoundError: No module named 'Cython'`. The developer answers: "But I installed Cython with pip!" Explain in two sentences and give the correction.

### Solution

pip builds in a temporary environment that contains only the packages in `[build-system] requires`, so the installed Cython is not visible there. Add it to the list:

```toml
[build-system]
requires = ["setuptools>=77", "cython>=3"]
build-backend = "setuptools.build_meta"
```

Now it works on every machine, also for users who never heard of Cython.

### Key points

- The frontend prepares an environment, and the backend creates the files.
- `build_wheel` and `build_sdist` are the heart of the interface.
- Build isolation hides your own environment, so list every build tool in `requires`.
- Backends differ in which files they include, so look into the wheel.

### Questions

Question: What happens when you run pip install . in a project?
Answer: pip reads the build-system table, creates a temporary environment with the named build requirements, and asks the backend to build a wheel. Then it resolves and installs the dependencies and unpacks the wheel into site-packages, including the commands from the entry points.

Question: Why does a build not find a package that is clearly installed in your environment?
Answer: Because of build isolation. The build runs in a separate temporary environment with only the packages from the requires list. Add the missing one there.

Question: Why is it good that the wheel is built from the source distribution?
Answer: It proves that the source distribution is complete. If a file is missing in it, the wheel build fails on your side and not later at a user whose system has no fitting wheel.

## How the resolver finds versions
You ask for two packages, and pip works for five minutes, or it says that there is a conflict. The part that thinks is the **resolver**. It must find one version for each package so that all requirements are met at once.

### Why this is hard

The requirements are not known at the beginning. Each version of each package has its own list. So the resolver has to choose a version, read its needs, and go on. If two needs contradict each other, it goes back and tries another version. This method is called **backtracking**. In theory the number of combinations is enormous. In practice good strategies avoid most of them.

A small resolver shows the principle:

```python
INDEX = {
    "web": {3: {"http": {2}}, 2: {"http": {1, 2}}},
    "report": {5: {"http": {1}, "pdf": {1}}},
    "http": {2: {}, 1: {}},
    "pdf": {1: {}},
}


def solve(needs, chosen, depth=0):
    waiting = [name for name in needs if name not in chosen]
    if not waiting:
        return chosen
    name = waiting[0]
    for version in sorted(needs[name] & INDEX[name].keys(), reverse=True):
        print("  " * depth + f"try {name} {version}")
        merged = dict(needs)
        for other, allowed in INDEX[name][version].items():
            merged[other] = merged.get(other, allowed) & allowed
        picked = {**chosen, name: version}
        if all(merged.values()) and all(picked[n] in merged[n] for n in picked):
            if result := solve(merged, picked, depth + 1):
                return result
        print("  " * depth + f"drop {name} {version}")
    return None


print(solve({"web": {2, 3}, "report": {5}}, {}))
```

Output:
```text
try web 3
  try report 5
  drop report 5
drop web 3
try web 2
  try report 5
    try http 1
      try pdf 1
{'web': 2, 'report': 5, 'http': 1, 'pdf': 1}
```

`web 3` needs `http 2`, and `report 5` needs `http 1`. No version of `http` is in both sets, so the resolver returns to the last choice and takes the older `web 2`. The newest version of each package is therefore not always what you get.

### Why it can take so long

To know the needs of a version, the resolver must download its metadata. PyPI offers them as a small separate file for most wheels. For a source distribution, the tool may have to build it, only to read its list. If a package has 200 old versions without wheels, this can take very long. The log shows a line such as "This is taking longer than usual. You might need to provide the dependency resolver with stricter constraints".

Help the resolver:

1. Look which package is tried again and again. Give it a sensible lower limit.
2. Install everything in **one** command. Then the resolver sees all needs at once.
3. Use a lock file. Then nothing has to be solved during an install.
4. Use a faster tool. uv uses a method named **PubGrub**, which learns from each conflict and skips all combinations with the same problem. It also explains conflicts better.

### Reading a conflict

```text
ERROR: Cannot install report==5 and web==3 because these package versions
have conflicting dependencies.

The conflict is caused by:
    web 3 depends on http>=2
    report 5 depends on http<2
```

The message names the two sides. You have these options:

- Allow an older version of one side, here `web 2`, by loosening your own range.
- Look for a newer `report` that accepts `http 2`.
- Replace one of the packages.
- Run the two parts in separate environments, for example as two services or with one of them as a command line tool under `uv tool`.

### Why not simply both versions?

Node can install two versions of a library side by side. Python cannot. An import looks up a name in `sys.modules`, a table with one entry per name, and in `site-packages` there is one folder per name. If two versions existed, objects of one would be passed to functions of the other. So one environment means one version.

### Constraints and overrides

A **constraints file** limits versions without asking for the package: `pip install -r requirements.txt -c constraints.txt`. Large organizations use one to keep many projects on the same versions.

If you know better than a package's metadata, uv offers an override in `pyproject.toml`: `override-dependencies = ["http>=2"]` under `[tool.uv]`. The resolver then ignores what others say about `http`. This is a loan. You are responsible for the test, and the entry should disappear when the package is repaired.

### Exercise

In the small resolver, change `INDEX["web"][2]` to `{"http": {2}}`. What does `solve` print at the end? What would you tell a user in words?

### Solution

It prints `None`, after trying and dropping both versions of `web`. Every version of `web` needs `http 2`, and the only version of `report` needs `http 1`. In words: "web and report cannot be installed together, because they need different versions of http. Use a version of report that supports http 2, or separate environments."

### Key points

- The resolver searches for one version per package that satisfies all requirements.
- It backtracks at conflicts, so an older version of one package may be the solution.
- Packages without wheels and without lower limits make the search slow.
- Python loads one version per environment, so a real conflict needs a changed choice or two environments.

### Questions

Question: Two of your dependencies need versions of the same library that do not overlap. Why can Python not install both versions, and what can you do?
Answer: An environment holds only one version of each package, and an import finds just that one. Upgrade one of the two so that their ranges overlap, replace one, or run them in separate environments.

Question: pip downloads twenty versions of the same package during one install. What is going on?
Answer: The resolver backtracks. The newer versions conflict with something, so it tries older ones and has to read the metadata of each. Find out what the conflict is, set a lower limit for that package, or use a lock file so that nothing has to be solved.

Question: What is the difference between a requirement and a constraint?
Answer: A requirement asks for a package and limits its version. A constraint only limits the version if something else brings the package in. So a constraints file can be shared by many projects without installing anything by itself.

## Compiled extensions and binary wheels
Python is slow for heavy calculations, so libraries such as NumPy do them in C, C++, Rust or Fortran. Such a part is an **extension module**, a compiled file that Python can import. For you as a user it matters because it causes most of the hard install problems. For an author it changes the whole release.

### What is different

A compiled file fits one processor type, one operating system and, normally, one Python version. In `site-packages` you recognize it by its name:

```text
fastgrid/
  __init__.py
  _core.cpython-313-x86_64-linux-gnu.so
```

On Windows the ending is `.pyd`. Python itself tells you which endings it accepts:

```python
from importlib.machinery import EXTENSION_SUFFIXES

print(len(EXTENSION_SUFFIXES) >= 2)
print(any(suffix in (".so", ".pyd") for suffix in EXTENSION_SUFFIXES))
```

Output:
```text
True
True
```

If you copy such a package from Python 3.12 to 3.13, or mount the environment of a Mac into a Linux container, the import fails with `No module named 'fastgrid._core'`, although the file seems to be there. The name does not fit, so Python does not see it.

### Who builds for whom

The author must supply a wheel for each combination that users have. Four Python versions, times Linux, macOS and Windows, times two processors gives more than twenty files. The tool **cibuildwheel** runs on a build server and makes them all:

```yaml
- uses: pypa/cibuildwheel@v3.3
  env:
    CIBW_BUILD: "cp312-* cp313-* cp314-*"
    CIBW_TEST_COMMAND: "python -m pytest {project}/tests"
```

It builds each wheel, installs it into a fresh environment and runs the tests there.

If the code uses only the **stable ABI**, a fixed part of Python's C interface, one wheel with the tag `abi3` works for that Python version and all later ones. For Rust and Cython projects this saves many files and avoids the gap after each new Python release.

### The Linux problem

A program that is built on a new Linux may need functions of the system library that an old Linux does not have. The other direction works. So `manylinux` wheels are built in a container with an old glibc. The tool `auditwheel` checks the file and copies further needed libraries, for example for image formats, into the wheel. That is why `pip install` of an image library works without installing anything in the system. On macOS, `delocate` does the same.

This also explains size: a wheel with its own libraries can have 50 MB or more.

### When you must compile

If no wheel fits, you need tools on your machine:

| Message | Missing |
|---|---|
| `error: command 'gcc' failed: No such file` | C compiler, `build-essential` on Debian |
| `Python.h: No such file or directory` | headers, `python3-dev` |
| `Microsoft Visual C++ 14.0 or greater is required` | build tools on Windows |
| `pg_config executable not found` | development files of the PostgreSQL client |
| `can't find Rust compiler` | Rust |

Before you install all this, ask whether you should. In most cases an older Python version or another base image has a ready wheel. A new Python version needs some months until all large libraries have wheels, so production systems often stay one version behind.

### Choosing how to write one

- **Cython** turns Python with type notes into C. Good for speeding up loops in existing code.
- **pybind11** or **nanobind** connect C++ libraries.
- **PyO3 with maturin** connects Rust, with a pleasant workflow.
- **ctypes** and **cffi** call an existing shared library without compiling an extension of your own.

Think of **pure Python fallbacks** too. If your package works without the compiled part, only slower, users on rare systems can still use it.

First measure whether you need a compiled part at all. A better algorithm or NumPy often brings enough, and you keep a package with a single small wheel.

### Exercise

A data team mounts a folder with an environment that was created on macOS into a Linux container to save time. Pure Python packages work, but `import numpy` fails. Explain it and suggest a fast alternative.

### Solution

NumPy contains compiled files for macOS, with other names and another format, and Linux cannot load them. Pure Python packages consist of text, so they work by chance. Build the environment inside the image from the lock file, in a layer that is cached, or mount only the download cache of uv or pip. Then the right wheels are chosen for Linux, and repeated builds are still fast.

### Key points

- Compiled packages need one wheel per platform and usually per Python version.
- `manylinux` wheels are built on old systems, so that they run on newer ones.
- An environment cannot be shared between operating systems.
- Before you install a compiler, look for a Python version or image that has a ready wheel.

### Questions

Question: Why do packages such as NumPy publish dozens of files for one version?
Answer: They contain compiled code, which fits only one combination of operating system, processor and usually Python version. A wheel is built for each combination, so that users can install without a compiler.

Question: What does the tag abi3 mean?
Answer: The compiled code uses only Python's stable binary interface. So one wheel works for the Python version it names and for all later versions. The author does not have to publish a new file for each Python release.

Question: Why do many teams wait before they move to a new Python version?
Answer: Compiled packages need new wheels for it, and some libraries take weeks or months. Until then pip builds from source, which is slow or fails. The team checks that all its dependencies have wheels and then moves.
