---
title: GitHub Actions
group: devops
summary: Test, build and release code from workflows in your repository, without leaking its secrets.
aliases: GitHub workflows, GHA, GitHub CI, GitHub runners
---

# Basic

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

Question: Tests pass for your team's branches but fail on pull requests from forks because a token is empty. Why does GitHub do this?
Answer: A fork can contain code from anyone, and that code could steal a secret, so secrets are not passed to normal pull request runs from forks. Make those tests work without secrets, and run the ones that need them after the merge or after a review.

# Intermediate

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

Question: Why would you cancel older runs for tests but not for deployments?
Answer: An old test result is useless once a newer commit exists, so cancelling saves time. Stopping a deployment halfway can leave the system in a mixed state, so let it finish and run the next one after it.

# Advanced

## Protecting workflows from untrusted input
Anyone who can open a pull request can choose its title, branch name and code. If you place a title straight into a `run` script with `${{ }}`, GitHub pastes the text before the shell starts, so a crafted title becomes a command. Pass it through `env` and quote the variable instead. The `pull_request_target` event is another risk. It can use secrets and a token with write access, so never check out and run the pull request's code in it. Actions from others also run with your job's rights, and a tag can be moved to new code. Pin them to a full commit id, and keep `permissions` small.

```yaml
on: pull_request
permissions:
  contents: read
jobs:
  check-title:
    runs-on: ubuntu-latest
    steps:
      # Unsafe: run: echo "${{ github.event.pull_request.title }}"
      - name: Check the title
        env:
          TITLE: ${{ github.event.pull_request.title }}
        run: |
          if [ "${#TITLE}" -gt 80 ]; then
            echo "The title is too long"
            exit 1
          fi
```

Question: Why is it dangerous to put a pull request title directly inside a run script, and what is the safe way?
Answer: GitHub inserts the text into the script before the shell reads it, so a crafted title can run commands with the job's rights. Put the title in an environment variable and use the quoted variable, so the shell treats it as data.

## Reaching a cloud without stored keys
A cloud key saved as a secret works from anywhere until someone replaces it. With OpenID Connect there is no stored key. The job asks GitHub for a short signed token that says which repository, branch or environment it runs for. The cloud checks the signature and the claims, and returns credentials that expire soon. The job needs `id-token: write` for this. The important part is on the cloud side: the trust rule must check the `sub` claim for the exact repository and the branch or environment. A rule that accepts any repository lets any workflow on GitHub use your role. Add an environment with required reviewers for production.

```yaml
permissions:
  contents: read
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v6
      - uses: aws-actions/configure-aws-credentials@v5
        with:
          role-to-assume: ${{ vars.DEPLOY_ROLE_ARN }}
          aws-region: eu-west-1
      - run: aws s3 sync ./site s3://example-site
```

Question: What must the cloud's trust rule check when GitHub Actions signs in with OpenID Connect, and what happens if it does not?
Answer: It must check the claim that names the exact repository and the branch or environment, along with the audience. If it only trusts GitHub as the issuer, workflows in other people's repositories could take the same role.

## Reusable workflows and composite actions
Copying the same YAML into thirty repositories makes every fix thirty times the work. There are two ways to share it. A composite action packs several steps into one, and it runs inside the job of the caller, on the same machine. A reusable workflow holds whole jobs and is called in place of a job's steps, so it chooses its own runners and can use environments. Pick a composite action for a common setup, and a reusable workflow for a full process such as build, scan and deploy. Secrets are not passed to a reusable workflow unless you list them or use `secrets: inherit`. Refer to a version tag or commit, so a change does not break all callers at once.

```yaml
# .github/workflows/release.yml in the calling repository
on:
  push:
    tags: ["v*"]
jobs:
  release:
    permissions:
      contents: read
      id-token: write
    uses: example-org/pipelines/.github/workflows/deploy.yml@v3
    with:
      environment: production
    secrets:
      registry_token: ${{ secrets.REGISTRY_TOKEN }}
```

Question: When do you choose a composite action, and when a reusable workflow?
Answer: Use a composite action to share a few steps that run inside the caller's job, such as setting up tools. Use a reusable workflow to share whole jobs, with their own runners, environments and approvals.
