---
title: In depth
level: advanced
---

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

### Key points

- No published wheel fits the container's system or Python version, so pip tried to build the source package and found no compiler.

### Questions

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

### Key points

- An environment holds only one version of each package, and an import finds just that one.

### Questions

Question: Two of your dependencies need versions of the same library that do not overlap. Why can Python not install both versions, and what can you do?
Answer: An environment holds only one version of each package, and an import finds just that one. Upgrade one of the two so their ranges overlap, replace one, or run them in separate environments.

## Private indexes and dependency confusion
Companies often keep internal packages on a private index. If you add it with `--extra-index-url`, pip treats all indexes as equal and takes the highest version it finds on any of them. An attacker who learns the name `shop-billing` can upload a version 99.0 to the public index, and your build installs theirs. This is dependency confusion. Use one index that you control as the only source, and let it pass through the public packages you allow. Some tools can tie a package to one index, and `uv` by default stops at the first index that has the name.

Hashes add a second layer. With `--require-hashes`, pip refuses any file that is not the one you locked. When you publish, prefer trusted publishing, where the build system gets a short lived credential, over a long lived token stored in a build setting. A released file cannot be replaced, so fix a bad release with a new version and yank the old one.

```bash
python -m pip install --index-url https://packages.example.com/simple \
  --require-hashes --only-binary :all: -r requirements.txt
```

### Key points

- Pip looks at all indexes together and picks the highest version.

### Questions

Question: Why is adding a private index with the extra index option dangerous for internal package names?
Answer: Pip looks at all indexes together and picks the highest version. Anyone can publish the same name with a higher version on the public index, and your build would install that one. Use a single controlled index, or tie each name to its source.
