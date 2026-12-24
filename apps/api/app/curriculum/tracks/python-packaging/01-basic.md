---
title: The basics
level: basic
---

## Virtual environments keep projects apart
Python installs packages into an environment, and an environment holds only one version of each package. If two projects share one, they will sooner or later need different versions. A virtual environment is a folder with its own Python command and its own packages, so each project gets one. Activating it only puts its folder first in your `PATH`. You can also skip that step and call `.venv/bin/python` directly. Do not move or commit this folder. Delete it and build it again when something is wrong. On many Linux systems, installing into the system Python is refused with the message "externally managed environment", because system tools rely on it. The right answer is a virtual environment, not a force flag.

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
python -m pip install requests
deactivate
```

### Key points

- One environment can hold only one version of a package.

### Questions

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

### Key points

- The pip command probably belongs to a different Python than the one you run.

### Questions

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

### Key points

- The install name can differ from the import name.

### Questions

Question: Why is it risky to run pip install with the exact name from a missing import error?
Answer: The install name can differ from the import name. The same name on PyPI may be an unrelated or even harmful package, so look up the correct distribution name in the project's documentation first.
