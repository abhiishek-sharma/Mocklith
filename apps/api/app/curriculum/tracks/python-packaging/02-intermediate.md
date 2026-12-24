---
title: Going further
level: intermediate
---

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

### Key points

- An optional dependency, or extra, is a published feature that users can choose to install.

### Questions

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

### Key points

- An application controls its whole environment, so exact versions make installs repeatable.

### Questions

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

### Key points

- The project file holds only your direct dependencies with ranges.

### Questions

Question: You already list your dependencies in pyproject.toml. What does a lock file add?
Answer: The project file holds only your direct dependencies with ranges. The lock file fixes the exact version of every package, including indirect ones, so installs on other machines and later dates give the same set.
