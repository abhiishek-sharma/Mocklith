---
title: The basics
level: basic
---

## Workflows, jobs and steps
A workflow is a YAML file in `.github/workflows` that runs when something happens in the repository. It has jobs, and each job has steps. Steps in one job run in order on the same machine, called a runner, so they share files. Separate jobs run in parallel by default, and on GitHub-hosted runners each job gets a fresh machine. That is why a file you build in one job is missing in the next. Because the machine starts without your code, most jobs begin with the checkout action. A step either runs a shell command with `run` or uses a packaged action with `uses`.

```yaml
name: Tests
on: push
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-python@v6
        with:
          python-version: "3.13"
      - run: pip install -r requirements.txt
      - run: pytest
```

### Key points

- Each job runs on its own fresh machine, so files are not shared between jobs.

### Questions

Question: One job builds a file and another job cannot find it. Why?
Answer: Each job runs on its own fresh machine, so files are not shared between jobs. Upload the file as an artifact and download it in the second job, or do both steps in one job.

## Choosing when a workflow runs
The `on` section lists the events that start a workflow. `pull_request` runs when a pull request is opened or gets new commits, `push` runs on pushed commits, `schedule` runs at set times, in UTC by default, and `workflow_dispatch` adds a button to start it by hand. You can filter by branch or by changed paths. Listing both `push` and `pull_request` with no branch filter often runs the same tests twice, so limit `push` to `main`. Be careful with path filters on a required check. If the filter skips the whole workflow, the check never reports and the pull request stays blocked.

```yaml
on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:
```

### Key points

- The filter skipped the workflow, so the required check never reported a result and GitHub keeps waiting for it.

### Questions

Question: A required check uses a path filter, and a pull request that only edits a text file cannot be merged. Why?
Answer: The filter skipped the workflow, so the required check never reported a result and GitHub keeps waiting for it. Start the workflow every time and skip the slow job with a condition instead, because a skipped job counts as passed.

## Secrets, variables and the built-in token
Do not write passwords in a workflow file, because everyone who can read the repository can see them. Store them as secrets and read them through `secrets`. Settings that are not sensitive belong in `vars`. GitHub hides secret values in the log, but only when they appear in the same form, so a value that was encoded or cut can still show. Each run also gets a temporary `GITHUB_TOKEN` for the repository. Give it only the rights it needs with `permissions`. A normal `pull_request` run from a fork gets no secrets and only a read-only token, so its tests must work without them.

```yaml
permissions:
  contents: read

jobs:
  smoke:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/smoke-test.sh
        env:
          API_URL: ${{ vars.STAGING_URL }}
          API_TOKEN: ${{ secrets.STAGING_TOKEN }}
```

### Key points

- A fork can contain code from anyone, and that code could steal a secret, so secrets are not passed to normal pull request runs from forks.

### Questions

Question: Tests pass for your team's branches but fail on pull requests from forks because a token is empty. Why does GitHub do this?
Answer: A fork can contain code from anyone, and that code could steal a secret, so secrets are not passed to normal pull request runs from forks. Make those tests work without secrets, and run the ones that need them after the merge or after a review.
