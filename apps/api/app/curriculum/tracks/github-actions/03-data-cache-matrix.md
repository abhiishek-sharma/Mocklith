---
title: Moving data, caching and matrices
level: intermediate
---

## Passing values and files between steps and jobs
A build job knows the version number, and the deploy job needs it. The build job also has the finished package on its disk, and that disk disappears when the job ends. GitHub offers one way for small values and another for files.

### Values between steps

Each step can write to a few special files. Their paths are in environment variables:

| File | What you write | Who sees it |
|---|---|---|
| `$GITHUB_OUTPUT` | `name=value` | other steps, through `steps.<id>.outputs` |
| `$GITHUB_ENV` | `NAME=value` | later steps, as an environment variable |
| `$GITHUB_PATH` | a folder | later steps, added to `PATH` |
| `$GITHUB_STEP_SUMMARY` | Markdown text | people, on the page of the run |

```yaml
steps:
  - uses: actions/checkout@v6
  - id: meta
    run: |
      version=$(cat VERSION)
      echo "tag=$version-${GITHUB_SHA::8}" >> "$GITHUB_OUTPUT"
  - env:
      TAG: ${{ steps.meta.outputs.tag }}
    run: ./scripts/build.sh "$TAG"
```

`${GITHUB_SHA::8}` is a bash form that takes the first eight characters. The step needs an `id`, or nobody can refer to it. Write with `>>`, which adds a line. A single `>` would erase what the step wrote before.

These are ordinary files, so you can try a script without GitHub:

```bash
export GITHUB_OUTPUT=output.txt GITHUB_SHA=9fceb02d0ae598e95dc970b74767f19372d61af8
version=2.4.0
echo "tag=$version-${GITHUB_SHA::8}" >> "$GITHUB_OUTPUT"
{
  echo "notes<<END_OF_NOTES"
  printf 'Fixes login\nFaster search\n'
  echo "END_OF_NOTES"
} >> "$GITHUB_OUTPUT"
cat "$GITHUB_OUTPUT"
```

Output:
```text
tag=2.4.0-9fceb02d
notes<<END_OF_NOTES
Fixes login
Faster search
END_OF_NOTES
```

The second part shows the form for a value with several lines. Choose an end mark that cannot appear in the text.

### Values between jobs

A job must publish its outputs, and the reader must list the job in `needs`:

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      tag: ${{ steps.meta.outputs.tag }}
    steps:
      - uses: actions/checkout@v6
      - id: meta
        run: echo "tag=$(cat VERSION)" >> "$GITHUB_OUTPUT"
  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - env:
          TAG: ${{ needs.build.outputs.tag }}
        run: echo "Deploying $TAG"
```

All outputs are text, so compare with `'true'` and not with `true`. If GitHub believes that an output contains a secret, it leaves the output empty and shows a warning.

### Files between jobs: artifacts

An **artifact** in GitHub Actions is a file or folder that GitHub stores with the run.

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/build.sh
      - uses: actions/upload-artifact@v6
        with:
          name: site
          path: dist/
          retention-days: 7
          if-no-files-found: error
  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v7
        with:
          name: site
          path: dist
      - run: ls -R dist
```

`if-no-files-found: error` is worth the line. By default a wrong path gives only a warning, and the failure appears later in another job. `retention-days` limits how long GitHub keeps the files. Without it, the setting of the repository applies, 90 days by default.

Some facts that surprise people:

- An artifact cannot be changed after the upload. Two jobs that upload the same name fail, unless you give each one its own name, for example with the matrix values.
- Rights are lost. If a program was marked as executable, pack it with `tar` first, or run `chmod +x` after the download.
- Files and folders whose names begin with a dot are left out, unless you set `include-hidden-files: true`.
- Anyone who can read the repository can download artifacts. Never put secrets into them.

### Results for people

A test report should not hide in a long log. Write a summary, and it appears on the page of the run:

```bash
export GITHUB_STEP_SUMMARY=summary.md
passed=118
failed=2
{
  echo "### Test results"
  echo ""
  echo "| Passed | Failed |"
  echo "|---|---|"
  echo "| $passed | $failed |"
} >> "$GITHUB_STEP_SUMMARY"
cat summary.md
```

Output:
```text
### Test results

| Passed | Failed |
|---|---|
| 118 | 2 |
```

### Exercise

A test job writes a report to `reports/junit.xml`. You want to download the report from the website, above all when the tests failed. Write the two steps.

### Solution

```yaml
- run: pytest --junitxml=reports/junit.xml
- uses: actions/upload-artifact@v6
  if: ${{ !cancelled() }}
  with:
    name: test-report
    path: reports/junit.xml
```

Without the condition, the upload would be skipped exactly when the tests fail, because a failed step ends the normal order.

### Key points

- Write `name=value` to `$GITHUB_OUTPUT` for outputs and to `$GITHUB_ENV` for variables of later steps.
- To cross jobs, publish `outputs` on the job and read them through `needs`.
- Files need artifacts, because every job has its own disk.
- Upload reports with a condition that is true after a failure.

### Questions

Question: How do you pass a value from one job to another?
Answer: A step writes it to the file named in GITHUB_OUTPUT, the job lists it under outputs, and the second job has the first in needs and reads needs.job.outputs.name. For files I use an artifact, because the jobs run on different machines.

Question: What is the difference between GITHUB_ENV and GITHUB_OUTPUT?
Answer: GITHUB_ENV sets an environment variable for all later steps of the same job. GITHUB_OUTPUT sets a named result of one step, which expressions can read and which the job can publish to other jobs. Outputs are clearer, because you see where a value comes from.

Question: The deploy job runs a downloaded program and gets "permission denied". Why?
Answer: Uploading an artifact does not keep the file permissions, so the executable mark is lost. I either pack the files in a tar archive before the upload or run chmod +x after the download.

Question: The test report is only uploaded when tests pass. What is missing?
Answer: A condition on the upload step. A failed step makes all later steps skip, because the hidden condition is success(). With if: !cancelled() in an expression, or always(), the report is uploaded after a failure too.

## Caching dependencies
Every job starts on an empty machine, so every job downloads the same packages again. For a large project this can take longer than the tests. A **cache** keeps such files between runs.

### The easy way

The setup actions for common languages can cache by themselves:

```yaml
- uses: actions/setup-node@v6
  with:
    node-version: "24"
    cache: npm
- run: npm ci
```

This stores the download folder of npm, not `node_modules`. The packages are still installed, but nothing is fetched from the network. For most projects this one line is enough. The actions for Python, Java, Go and .NET have a similar input.

### How a cache entry works

For everything else there is `actions/cache`:

```yaml
- uses: actions/cache@v5
  with:
    path: ~/.cache/tool
    key: tool-${{ runner.os }}-${{ hashFiles('**/tool.lock') }}
    restore-keys: |
      tool-${{ runner.os }}-
```

The step does two things. At its place in the job, it looks for an entry with this exact **key** and restores the files. At the end of a successful job, it saves the folder under the key, if there was no exact match.

`hashFiles` calculates a fingerprint of the lock file, the file that lists the exact version of every dependency. When a dependency changes, the fingerprint changes, and so does the key. An entry is **never updated**. This is the most important fact about it: with a fixed key such as `tool-cache`, the first content stays forever.

`restore-keys` is a list of beginnings. If there is no exact match, GitHub takes the newest entry whose key begins this way. It is a bit old but still saves most of the downloads, and a new entry is saved at the end.

The fingerprint idea in a few lines:

```python
import hashlib


def cache_key(system, lock_text):
    digest = hashlib.sha256(lock_text.encode()).hexdigest()
    return f"tool-{system}-{digest[:8]}"


print(cache_key("Linux", "parser 1.0.0\n"))
print(cache_key("Linux", "parser 1.0.0\n"))
changed = cache_key("Linux", "parser 1.0.1\n")
print(changed == cache_key("Linux", "parser 1.0.0\n"))
```

Output:
```text
tool-Linux-bdd8932d
tool-Linux-bdd8932d
False
```

### Who can read which cache

A run can restore entries from its own branch and from the default branch. It cannot read those of another feature branch. For a pull request, the base branch counts too. This is a security border, because otherwise any branch could place changed files into the runs of others. It has a practical result: if your workflow never runs on `main`, there is no entry on `main`, and every new pull request begins with an empty cache. So let the job also run on pushes to `main`.

GitHub deletes entries that nobody used for seven days, and it deletes the oldest ones when the repository goes over its size limit, 10 GB by default. Many large keys push each other out, and then the cache is useless.

### Cache or artifact

| Question | Cache | Artifact |
|---|---|---|
| Purpose | save time | keep a result |
| May it be missing? | yes, at any time | no, the run fails or warns |
| Lives | across runs | belongs to one run |
| Content | things you can make again | reports, packages, builds |

Never deploy from a cache. It may be missing, or it may come from another commit.

### When caching does harm

A cache is itself downloaded and unpacked. For a small set of packages, that can take longer than a fresh install. Measure before and after. A broken cache can also cause failures that nobody can repeat on their own computer. The quick test: change the beginning of the key, for example from `tool-` to `tool-v2-`. All old entries are then ignored. You can also list and delete entries with `gh cache list` and `gh cache delete`.

> Do not put secrets or files with login data into a cache. A pull request from a fork can read the caches of the target branch.

### Exercise

This step never seems to pick up new packages, and the job gets slower from month to month. Explain why, and repair it: `path: ~/.gradle/caches`, `key: gradle-cache`.

### Solution

```yaml
- uses: actions/cache@v5
  with:
    path: |
      ~/.gradle/caches
      ~/.gradle/wrapper
    key: gradle-${{ runner.os }}-${{ hashFiles('**/*.gradle*', '**/*.properties') }}
    restore-keys: |
      gradle-${{ runner.os }}-
```

The key never changed, so the entry from the first run was restored every time and never replaced. More and more packages were missing from it and had to be downloaded. Now each change of the build files makes a new entry, and the old one is a starting point. In practice, the input `cache` of the Java setup action does this for you.

### Key points

- An entry is saved once under its key and never changed, so the key must contain a hash of the lock file.
- `restore-keys` finds an older entry with the same beginning.
- Runs can read caches of their own branch and of the default branch.
- A cache may vanish at any time, so use artifacts for results.

### Questions

Question: Why does the cache key contain a hash of the lock file?
Answer: A cache entry cannot be changed after it was saved. When the dependencies change, the hash gives a new key, so a new entry with the right packages is saved. With a fixed key the first content would be restored forever.

Question: Should a deploy job take the built files from a cache or from an artifact?
Answer: From an artifact. It belongs to the run and holds exactly what was built and tested. A cache can be missing, can be deleted by GitHub, and can come from another commit, so it is only for things that the job can create again.

Question: Caching is set up, but every new pull request starts without a cache. Why?
Answer: A run can only read caches from its own branch and the default or base branch. If the workflow runs only for pull requests, no entry is ever saved on main. Running the job on pushes to main creates one that all pull requests can use.

Question: How do you find out whether a strange failure comes from a cache?
Answer: I change the prefix of the key, so no old entry matches, and run again. If the failure disappears, the cache held bad or outdated files. Then I delete the old entries and correct the key so that it covers everything the content depends on.

## Testing many versions with a matrix
Your library promises to work with three versions of Python on two operating systems. That is six jobs with nearly the same text. A **matrix** writes them once and lets GitHub multiply.

### A first matrix

```yaml
jobs:
  test:
    runs-on: ${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
        python: ["3.12", "3.13", "3.14"]
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-python@v6
        with:
          python-version: ${{ matrix.python }}
      - run: python -m unittest
        shell: bash
```

GitHub takes every combination and starts a job for each. In a job, `matrix.os` and `matrix.python` hold its values. The names `os` and `python` are your own choice. The jobs appear as `test (ubuntu-latest, 3.12)` and so on.

### Removing and adding combinations

`exclude` drops combinations. `include` adds values or whole combinations. GitHub applies `exclude` first and `include` after it.

```yaml
matrix:
  os: [ubuntu-latest, windows-latest]
  python: ["3.12", "3.14"]
  exclude:
    - os: windows-latest
      python: "3.12"
  include:
    - os: ubuntu-latest
      python: "3.14"
      coverage: true
    - os: macos-latest
      python: "3.14"
```

The first `include` fits an existing combination, so it only adds the value `coverage` to it. The second would change an existing `os`, so it becomes a new job. This small program does the same calculation:

```python
from itertools import product

systems = ["ubuntu", "windows"]
versions = ["3.12", "3.14"]
excluded = [("windows", "3.12")]

jobs = [pair for pair in product(systems, versions) if pair not in excluded]
jobs.append(("macos", "3.14"))
for system, version in jobs:
    print(system, version)
```

Output:
```text
ubuntu 3.12
ubuntu 3.14
windows 3.14
macos 3.14
```

### Stopping early or not

By default `fail-fast` is true: if one job fails, GitHub cancels the others that are still running. That saves machines, but you learn about only one failure. With `fail-fast: false` you see that the program fails on Windows with all versions, which tells you where to look. Use `false` for compatibility tests, and `true` when any failure means the same.

`max-parallel` limits how many run at the same time, for example when all of them use one shared test database.

To let one combination fail without failing the run, for example a version that is not released yet, combine two features: `continue-on-error: ${{ matrix.experimental == true }}` on the job, and an `include` that sets `experimental: true`.

### A matrix that is calculated

The list can come from another job. That job prints JSON, and `fromJSON` turns it into a list:

```yaml
jobs:
  find:
    runs-on: ubuntu-latest
    outputs:
      services: ${{ steps.list.outputs.services }}
    steps:
      - uses: actions/checkout@v6
      - id: list
        run: |
          list=$(ls services | jq -R . | jq -cs .)
          echo "services=$list" >> "$GITHUB_OUTPUT"
  test:
    needs: find
    runs-on: ubuntu-latest
    strategy:
      matrix:
        service: ${{ fromJSON(needs.find.outputs.services) }}
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/test.sh "services/${{ matrix.service }}"
```

`jq -R .` turns each line into a JSON string, and `jq -cs .` collects them into one list on one line. If the list is empty, the job fails with an error about the matrix, so add a condition such as `if: needs.find.outputs.services != '[]'`.

### Splitting one test suite

A matrix can also cut a slow test suite into parts, called **shards**. Use `shard: [1, 2, 3, 4]` and tell your test tool to run part `${{ matrix.shard }}` of 4. Many tools have such an option. The time drops to that of the slowest shard.

### The cost

Three values with four choices each give 64 jobs, and a workflow may not create more than 256 jobs from one matrix. Test the whole matrix only on `main` or at night, and test the oldest and the newest version on pull requests. That finds most problems at a fraction of the cost.

### Exercise

You need these jobs: Linux with Node 22 and 24, and Windows only with Node 24. Only the Linux job with Node 24 should upload the coverage report. Write the matrix and the condition of the upload step.

### Solution

```yaml
strategy:
  matrix:
    include:
      - { os: ubuntu-latest, node: "22" }
      - { os: ubuntu-latest, node: "24", coverage: true }
      - { os: windows-latest, node: "24" }
```

The upload step gets `if: matrix.coverage`. A matrix that consists only of `include` entries is a plain list of jobs. For a few irregular combinations, this is easier to read than a product with exclusions.

### Key points

- A matrix starts one job for each combination of its values.
- `exclude` removes combinations, and `include` adds values or new combinations.
- `fail-fast` cancels the rest after the first failure unless you set it to false.
- With `fromJSON`, another job can calculate the list.

### Questions

Question: What is a matrix, and when do you set fail-fast to false?
Answer: A matrix runs the same job once for each combination of values, such as versions and systems. By default the first failure cancels the others. I set fail-fast to false when I want to know which combinations fail, for example for a library that supports many versions.

Question: How would you test only the services that changed in a large repository?
Answer: A first job compares the changed files with the base commit and writes a JSON list of services to its output. The second job uses fromJSON on that output as its matrix. A condition skips it when the list is empty.

Question: A matrix with four systems, four versions and four databases makes the pipeline slow and expensive. What do you change?
Answer: It creates 64 jobs. On pull requests I test a few combinations that find most problems, such as the oldest and newest version on the main system, and run the full matrix on main or once a night. I also check whether all combinations are really supported.

Question: All matrix jobs upload an artifact named report, and most of them fail. Why?
Answer: Artifact names must be unique within a run, and an artifact cannot be changed after the upload. I put the matrix values into the name, for example report-${{ matrix.os }}-${{ matrix.python }}, and merge them in a later job if one file is needed.
