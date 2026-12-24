---
title: Going further
level: intermediate
---

## Testing many versions with a matrix
A matrix runs the same job once for each combination of values, such as three language versions on two operating systems. The copies run in parallel, so you learn quickly which combination breaks. By default `fail-fast` is on: when one copy fails, the others are cancelled. Turn it off when you want to see every failure. Use `include` to add one special combination and `exclude` to drop one that makes no sense. Combinations multiply fast, and each one uses runner time, so test the full matrix only where it can really find different bugs.

```yaml
jobs:
  test:
    runs-on: ${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
        python: ["3.12", "3.13"]
        exclude:
          - os: windows-latest
            python: "3.12"
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-python@v6
        with:
          python-version: ${{ matrix.python }}
      - run: python -m unittest
```

### Key points

- The default fail-fast setting cancels the remaining jobs after the first failure.

### Questions

Question: One matrix job fails and the rest show as cancelled. How do you see whether the other versions fail too?
Answer: The default fail-fast setting cancels the remaining jobs after the first failure. Set fail-fast to false so every combination runs to the end.

## Caches and artifacts
Both store files outside the runner, but for different reasons. A cache makes later runs faster, for example by keeping downloaded packages. It may be missing at any time, so the job must also work without it. An artifact is a result you want to keep or pass on, such as a test report or a built package. A cache entry never changes once it is saved under a key, so put a hash of the lock file in the key. When the packages change, the key changes and a new entry is made. A run can read caches from its own branch and from the default branch, but not from an unrelated branch.

```yaml
steps:
  - uses: actions/checkout@v6
  - uses: actions/cache@v5
    with:
      path: ~/.cache/pip
      key: pip-${{ runner.os }}-${{ hashFiles('requirements.txt') }}
      restore-keys: pip-${{ runner.os }}-
  - run: pip install -r requirements.txt
  - run: python -m build
  - uses: actions/upload-artifact@v6
    with:
      name: package
      path: dist/
```

### Key points

- From an artifact, because it belongs to that run and is stored on purpose as a result.

### Questions

Question: Should a deploy job get the built package from a cache or from an artifact, and why?
Answer: From an artifact, because it belongs to that run and is stored on purpose as a result. A cache can be missing or come from another run, so it is only safe for things the job can create again.

## Ordering jobs and stopping stale runs
Jobs run in parallel unless you connect them with `needs`. A job with `needs` waits, and it is skipped when a job it needs fails. To clean up even after a failure, add `if: always()` or the narrower `if: failure()`. A job passes small values on through `outputs`, which a step writes to the file named in `$GITHUB_OUTPUT`. The `concurrency` setting limits runs that share a group name. For tests, cancel the older run when a new commit arrives. For deployments, do not cancel, because stopping halfway can leave the system half updated. By default only one run waits in a group, and a newer one replaces it.

```yaml
concurrency:
  group: deploy-production
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      tag: ${{ steps.meta.outputs.tag }}
    steps:
      - id: meta
        run: echo "tag=build-${GITHUB_SHA::8}" >> "$GITHUB_OUTPUT"
  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying ${{ needs.build.outputs.tag }}"
```

### Key points

- An old test result is useless once a newer commit exists, so cancelling saves time.

### Questions

Question: Why would you cancel older runs for tests but not for deployments?
Answer: An old test result is useless once a newer commit exists, so cancelling saves time. Stopping a deployment halfway can leave the system in a mixed state, so let it finish and run the next one after it.
