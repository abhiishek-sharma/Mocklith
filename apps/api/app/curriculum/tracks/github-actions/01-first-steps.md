---
title: CI/CD from zero
level: basic
---

## What continuous integration and delivery mean
Imagine five developers who each work alone for three weeks. On the last day they put their changes together. The code does not compile, two people changed the same function, and nobody knows which change broke the login. The work was finished, but joining it takes another week. This is the problem that **continuous integration** solves.

### Continuous integration

Continuous integration, or **CI**, is a habit with a tool behind it. The habit: everyone merges small changes into one shared branch often, at least daily. The tool: a server takes each change, builds the program and runs the tests, without anyone asking for it. When something breaks, you know within minutes, and the cause is one small change.

A CI server needs three things from you:

- a repository that holds everything needed to build the program
- one command that builds it and one command that tests it
- tests that you trust, because a green result means only "the tests passed"

### Delivery and deployment

**Continuous delivery** goes one step further. After the tests, the pipeline packages the program and prepares a release, so that any good version could go to users at any time. A person still decides when. With **continuous deployment**, nobody decides. Every change that passes all checks goes live by itself. Both are shortened to **CD**, so ask which one a person means.

| Practice | What happens by itself | What a person does |
|---|---|---|
| Continuous integration | build and test for every change | review and merge |
| Continuous delivery | the above, plus a release that is ready | press the button |
| Continuous deployment | the above, plus the release to users | watch the results |

### The pipeline

The chain of automatic work is called a **pipeline**. A typical one has these parts:

1. **Lint**: check style and simple mistakes without running the program.
2. **Test**: run fast tests first, slow ones later.
3. **Build**: make the thing that you will ship, for example a package or a container image.
4. **Deploy to staging**: put it on a copy of the real system.
5. **Deploy to production**: put it where users are.

Each part starts only if the parts before it succeeded. The computer decides this with the **exit code** of each command. Zero means success and any other number means failure. You can see the whole idea in a small shell script:

```bash
run_part() {
  echo "== $1"
  shift
  "$@" || { echo "pipeline stopped"; exit 1; }
}

run_part "lint" true
run_part "test" false
run_part "deploy" echo "new version is live"
```

Output:
```text
== lint
== test
pipeline stopped
```

`true` is a command that always succeeds and `false` one that always fails. The test failed, so the deploy never ran. A CI service does the same with real machines, logs, history and access control around it.

### Build once

The thing that a build produces is called an **artifact**. A good pipeline builds it once and moves this same artifact from staging to production. If you build again for production, you ship something that nobody tested, because a dependency may have changed in the meantime. Settings that differ, such as an address or a password, stay outside the artifact.

### What it costs

A pipeline is code that must be maintained. Slow pipelines make people collect changes into large ones, which is the opposite of the goal. Tests that fail at random, called **flaky** tests, teach people to ignore red results. So a team that wants CI must also keep the pipeline fast and honest. A common target is feedback on a pull request within about ten minutes.

### Where GitHub Actions fits

**GitHub Actions** is the CI/CD service that is built into GitHub. The pipeline is a file in your repository, GitHub starts it when something happens there, and it runs on machines that GitHub supplies or that you supply. Jenkins, GitLab CI/CD and CircleCI solve the same problem. The ideas in this course carry over, and only the words change.

### Exercise

A team says "we do continuous deployment". They merge once a day, tests run at night, and on Fridays an engineer builds the program on a laptop and copies it to the server. Which practices are missing? Name the first two changes that you would make.

### Solution

It is not continuous deployment and not even full continuous integration, because tests do not run for each change. First, run the build and the tests automatically on every pull request. Second, let the pipeline build the artifact and keep it, so that the laptop disappears from the process. After that, a deployment from the pipeline with one button gives continuous delivery. Removing the button comes last, when the team trusts its tests.

### Key points

- CI means merging small changes often, with an automatic build and test for each one.
- Continuous delivery keeps every good version ready for release, and continuous deployment also releases it without a person.
- A pipeline decides by exit codes: zero goes on, anything else stops.
- Build an artifact once and move the same one through all environments.

### Questions

Question: What is the difference between continuous delivery and continuous deployment?
Answer: In both, every change that passes the pipeline becomes a release that could go live. With continuous delivery a person decides when to release it. With continuous deployment the pipeline releases it to users without a manual step, so the tests and the monitoring must be very reliable.

Question: Which problem does continuous integration solve?
Answer: Late and painful merging. When developers integrate small changes daily and each change is built and tested automatically, a conflict or a bug is found within minutes and its cause is one small change instead of weeks of work.

Question: Why should a pipeline build an artifact only once?
Answer: A second build can pick up other versions of dependencies or tools, so production would get something that was never tested. Building once and promoting the same artifact guarantees that what passed in staging is what users get.

Question: How does a CI tool know that a step failed?
Answer: By the exit code of the process. Zero is success, everything else is failure. A script that prints an error but ends with zero looks fine to the pipeline, so scripts must pass failures on.

## Your first workflow
A pipeline in GitHub Actions is called a **workflow**. It is a text file in the folder `.github/workflows/` of your repository. Because it lives beside the code, it is reviewed like code, it has a history, and each branch can carry its own version.

### The file

Suppose your repository has a small Python program with tests. Create the file `.github/workflows/test.yml`:

```yaml
name: Tests

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - name: Get the code
        uses: actions/checkout@v6
      - name: Install Python
        uses: actions/setup-python@v6
        with:
          python-version: "3.13"
      - name: Install packages
        run: pip install -r requirements.txt
      - name: Run the tests
        run: pytest
```

Read it from the top:

- `name` is the title that you see on the website.
- `on` lists the **events** that start the workflow. Here it runs for pushes to `main` and for pull requests.
- `jobs` holds one or more **jobs**. This one has the id `test`, a name that you choose.
- `runs-on` asks for a machine, called a **runner**. `ubuntu-latest` is a fresh Linux machine from GitHub.
- `steps` is a list. Steps run one after another on that machine.
- `uses` runs a ready-made piece called an **action**. `run` executes a shell command.

The first step surprises many beginners. The runner starts without your code, so nearly every job begins with the checkout action. The number after `@` is the version of the action. Actions get new major versions from time to time, so look at the action's page for the current one.

### Seeing it run

Commit the file, push it on a branch, and open a pull request. GitHub finds the file and starts a **run**. On the pull request you see a **check** with a yellow dot, then a green tick or a red cross. The tab "Actions" of the repository lists all runs. Click on a run, then on the job, then on a step, and you see its log.

If the tests fail, the step gets a red cross, the remaining steps are skipped, and the job and the run count as failed. Fix the code, push again, and a new run starts for the new commit.

### The YAML rules that matter

The file is written in **YAML**, a format for structured data. Most first errors are YAML errors, so learn these rules:

- Indentation shows what belongs together. Use two spaces for each level and never a tab.
- `key: value` makes a mapping, and the space after the colon is required.
- A line that starts with `- ` is an item of a list. `[main, dev]` is the short form of a list.
- `#` starts a comment.
- Quote versions. Without quotes, `3.10` is a number, and a number loses its last zero, so you would ask for version `3.1`.
- Quote values that begin with `*`, `!`, `{` or `[`, or that contain a colon followed by a space.

For several commands in one step, use a **block**. The sign `|` keeps the line breaks. The sign `>` joins the lines into a single one, which is useful for a long command.

```yaml
steps:
  - name: Several commands
    run: |
      python --version
      pytest --maxfail=1
  - name: One long command
    run: >
      pytest --cov=shop
      --cov-report=term
      tests/unit
```

### When nothing happens

If no run appears, check these points in order. The folder is exactly `.github/workflows`, with the dot and the final "s". The file ends in `.yml` or `.yaml`. The event matches: with the file above, a push to another branch without a pull request starts nothing. If the YAML is broken, the Actions tab shows a failed run named after the file, with the line of the error.

> Install the GitHub Actions extension in your editor, or run the program `actionlint` on your files. Both find wrong keys and bad indentation before you push.

### Exercise

This file has four mistakes. Find them: the path is `.github/workflow/ci.yml`, and the content is below.

```yaml
on: pull_request
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-python@v6
        with:
          python-version: 3.10
      - run: pytest
      - run:pip install -r requirements.txt
```

### Solution

```yaml
on: pull_request
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-python@v6
        with:
          python-version: "3.10"
      - run: pip install -r requirements.txt
      - run: pytest
```

The folder must be `workflows`. The checkout step was missing, so there was no code. The version needs quotes. The last line had no space after `run:`, and it also stood after the tests, although the packages are needed before them.

### Key points

- A workflow is a YAML file in `.github/workflows/`, started by events and made of jobs and steps.
- A runner starts empty, so check out the code first.
- `run` executes a command, and `uses` runs an action with the inputs under `with`.
- Quote version numbers, indent with spaces, and use `|` for several commands.

### Questions

Question: Explain the parts of a GitHub Actions workflow.
Answer: Events under on start the workflow. It contains jobs, and each job runs on its own runner. A job has steps that run in order, and a step either runs a shell command with run or an action with uses. The file lives in .github/workflows in the repository.

Question: A step says "no such file or directory: requirements.txt", but the file is in the repository. What is the likely cause?
Answer: The job did not check out the code. A runner starts without the repository, so actions/checkout must run first. If it did, the file may be in a subfolder, and the step needs a working-directory.

Question: Why does python-version: 3.10 install Python 3.1 or fail?
Answer: Without quotes, YAML reads 3.10 as a number, and as a number it equals 3.1. In quotes it stays the text 3.10. For this reason all versions should be written in quotes.

Question: You pushed a new workflow file to a feature branch, and no run started. What do you check?
Answer: The folder name and the file ending, then whether an event matches: a push filter for main ignores a feature branch, and pull_request needs an open pull request. Then I look at the Actions tab for a YAML error.

## Steps, shells and exit codes
A job is a list of steps, and most of your own work happens in `run` steps. They look like normal shell commands, but a few details decide whether a failure is noticed, and why a variable from one step is gone in the next.

### What steps share

All steps of a job run on the same machine, in the same folder, which is called the **workspace**. Files that one step writes are there for the next. But each `run` step starts a **new shell process**. So these things are lost at the end of a step:

- the current directory after `cd`
- shell variables, and variables set with `export`
- shell options such as `set -x`

```yaml
steps:
  - uses: actions/checkout@v6
  - run: cd web && npm ci
  - run: npm test
    working-directory: web
```

The second `run` step needs `working-directory`, because the `cd` of the step before has no effect on it. To set it for all steps of a job, use `defaults`:

```yaml
jobs:
  web:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: web
        shell: bash
```

`defaults` applies only to `run` steps. A `uses` step takes paths from the root of the workspace.

### The keys of a step

| Key | Meaning |
|---|---|
| `name` | title in the log |
| `id` | short name, needed when others read the results of the step |
| `run` or `uses` | the work, one of the two |
| `with` | inputs for an action |
| `env` | environment variables for this step only |
| `working-directory` | folder for `run` |
| `shell` | which shell runs the commands |
| `if` | condition, the step is skipped when it is false |
| `continue-on-error` | the job goes on even if the step fails |
| `timeout-minutes` | stops a step that hangs |

### How failures are noticed

A step fails when its shell ends with an exit code other than zero. On Linux and macOS GitHub starts the shell with the option `-e`, so the script stops at the first command that fails. That is a good default, with one hole: pipes. In `pytest | tee report.txt`, the exit code of the line is that of `tee`, which nearly always succeeds. You can see the hole in any shell:

```bash
bash -e -c 'false | cat; echo "still running"'
echo "exit code: $?"
bash -e -o pipefail -c 'false | cat; echo "still running"'
echo "exit code: $?"
```

Output:
```text
still running
exit code: 0
exit code: 1
```

With `pipefail`, a pipe fails if any part of it fails. If you write `shell: bash` in a step or in `defaults`, GitHub adds `pipefail` for you. If you leave `shell` out, bash is used as well, but without `pipefail`. So write `shell: bash` in `defaults` in every workflow that uses pipes.

On Windows runners the default shell is PowerShell. There, `$env:NAME` reads a variable instead of `$NAME`. Write `shell: bash` when the same step must work on all systems, because the Windows runners from GitHub also have bash.

### Allowing a failure

Sometimes a step may fail, for example a check with a new tool that still reports old problems. `continue-on-error: true` shows the failure in the log, but the job goes on and can still be green. Use it for experiments, and set a date to remove it, because nobody looks at a warning that never stops anything.

A command that fails on purpose needs care too. `grep` returns 1 when it finds nothing, and with `-e` this ends the step. Handle it in the script:

```yaml
- name: Forbid debug prints
  shell: bash
  run: |
    if grep -rn "print(" src/; then
      echo "Remove the debug prints listed above"
      exit 1
    fi
```

A command in an `if` does not trigger `-e`. When `grep` finds something, the script itself ends with 1 and fails the step.

### Keep logic out of YAML

A step with thirty lines of shell is hard to test, because you must push to try it. Put longer logic in a script in the repository, such as `scripts/check.sh`, and call it with one line. Then you can run it on your own computer, and you can also move it to another CI service.

> Set `timeout-minutes` on every job. The default limit is six hours, so a test that hangs can hold a machine for a long time before anyone notices.

### Exercise

A job runs `npm audit --json | node scripts/summary.js`. The audit command fails when it finds problems, but the step is always green. Why? Change the step so that the summary is written and the step still fails when `npm audit` fails.

### Solution

```yaml
- name: Audit packages
  shell: bash
  run: npm audit --json | node scripts/summary.js
```

The exit code of a pipe is that of its last command, and the summary script succeeds. `shell: bash` turns on `pipefail`, so the failure of `npm audit` counts. The summary is still written, because both parts of the pipe run to their end.

### Key points

- Steps of a job share files, but every `run` step starts a new shell, so `cd` and `export` do not last.
- A step fails when its shell returns a code other than zero.
- Write `shell: bash` to get `pipefail`, otherwise a failure inside a pipe is lost.
- Put long logic into scripts and set `timeout-minutes`.

### Questions

Question: You run export VERSION=2 in one step, and the next step sees an empty VERSION. Why?
Answer: Each run step is a separate shell process, and exported variables end with it. Only files stay. To hand a variable to later steps, write it to the file that GITHUB_ENV names, or set it as a step output.

Question: Tests run as pytest | tee log.txt, some tests fail, and the step is green. What happened?
Answer: The exit code of a pipe is that of the last command, which is tee. Setting shell: bash makes GitHub start bash with pipefail, so the failure of pytest fails the step.

Question: What does continue-on-error do, and when would you use it?
Answer: The step may fail without failing the job, and later steps still run. It suits a new check that is being tried out or a step whose result is only information. For real checks it hides problems, so I use it only for a limited time.

Question: Why put build logic in scripts instead of long run blocks?
Answer: A script can be run and tested on a developer's machine, checked with a linter and reused in other jobs or another CI service. Logic inside YAML can only be tried by pushing a commit.
