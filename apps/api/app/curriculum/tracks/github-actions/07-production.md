---
title: Pipelines in production and a full project
level: advanced
---

## Deployment strategies and rollback
The simplest deployment stops the old version and starts the new one. Users see errors in between, and if the new version is bad, all of them have the problem at once. Better strategies replace the program without a gap and limit the damage of a mistake.

### The strategies

| Strategy | How it works | Strength | Price |
|---|---|---|---|
| Recreate | stop old, start new | simple, never two versions | a gap without service |
| Rolling | replace a few instances at a time | no gap, no extra machines | two versions run together, slow way back |
| Blue-green | build a second full environment, then switch the traffic | switch back in seconds | double the machines for a while |
| Canary | send a small part of the traffic to the new version, then more | few users see a mistake | needs good metrics and traffic control |

A **feature flag** is a different tool: the new code is live but switched off, and you turn it on for some users by a setting. It separates "the code is on the server" from "users see it". Many teams use rolling deployments together with flags.

### The deployment job

Whatever strategy you use, the job has the same shape: deploy, check, and go back if the check fails.

```yaml
jobs:
  production:
    runs-on: ubuntu-latest
    environment: production
    concurrency: deploy-production
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v6
      - name: Deploy
        run: ./scripts/deploy.sh "$GITHUB_SHA"
      - name: Check the new version
        id: check
        run: ./scripts/check.sh https://shop.example.com
      - name: Go back
        if: failure() && steps.check.outcome == 'failure'
        run: ./scripts/rollback.sh
```

`steps.check.outcome` is the result of that step. The condition makes sure that the rollback runs when the check failed, and not when the deployment never started.

The check is more than "the page answers". Good checks ask for a health address that also tests the database, compare the version that the server reports with the expected commit, and watch the rate of errors for some minutes. For a canary, this decision is made at each stage. The core is a small comparison:

```python
def decide(old_errors, old_requests, new_errors, new_requests):
    if new_requests < 500:
        return "wait"
    old_rate = old_errors / old_requests
    new_rate = new_errors / new_requests
    return "roll back" if new_rate > old_rate + 0.01 else "continue"


print(decide(20, 10_000, 0, 120))
print(decide(20, 10_000, 3, 1_000))
print(decide(20, 10_000, 45, 1_000))
```

Output:
```text
wait
continue
roll back
```

With too few requests, no decision is possible. Otherwise the new version may be at most one percentage point worse than the old one.

### Going back

Prepare the rollback before you need it. The fastest way is to deploy the previous artifact again. That works only if you kept it and gave it a clear name, such as the commit. Offer it as a manual workflow with the version as an input, so that anyone on duty can do it at night:

```yaml
on:
  workflow_dispatch:
    inputs:
      version:
        description: Commit id of a version that worked
        required: true
        type: string
```

`git revert` with a new run also works, but it takes the time of the whole pipeline. Do the fast rollback first, and correct the code in peace afterwards.

### The database decides

You can put old code back in seconds, but not old data. With a rolling, blue-green or canary deployment, the old and the new version work on the **same database** at the same time. So each change must fit both. The pattern is called **expand and contract**. To rename a column:

1. Add the new column. The old code ignores it.
2. Deploy code that writes to both columns and reads the old one.
3. Copy the old values.
4. Deploy code that reads and writes only the new column.
5. Remove the old column, some days later.

At every step you can go back by one version. A migration that deletes a column in the same release as the code that stops using it breaks the old instances that are still running.

### Exercise

Your shop runs on ten servers behind a load balancer. A release changes the calculation of discounts. The team fears mistakes, but there is no money for a second set of servers. Choose a strategy and describe the steps, including the point where you go back.

### Solution

A canary on the existing servers. Take one server out of the load balancer, deploy, check its health, and put it back, so that about 10 percent of the users get the new version. Compare its error rate and the average discount with the other nine for 30 minutes. If they differ, put the old version back on this one server. Otherwise go on in groups of three. A flag for the new calculation would be even better, because it could be switched off without any deployment.

### Key points

- Rolling needs no extra machines, blue-green switches back fastest, and canary shows a mistake to few users.
- A deployment job deploys, checks and goes back when the check fails.
- Keep old artifacts under clear names, so that a rollback is a normal deployment.
- Database changes must fit the old and the new code at the same time.

### Questions

Question: Compare rolling, blue-green and canary deployments.
Answer: Rolling replaces instances in small groups and needs no extra capacity, but both versions run together and going back takes as long as going forward. Blue-green prepares a full second environment and switches all traffic at once, so the way back is instant, at double cost. Canary sends a small share of traffic first and grows it while metrics stay good, which limits the damage but needs monitoring and traffic control.

Question: How do you roll back a bad release quickly?
Answer: I deploy the previous artifact again through the same pipeline, for example with a manual workflow that takes the commit id. Nothing is built, so it takes only as long as the deployment. A revert commit follows afterwards. It works only if the database is still compatible with the old code.

Question: How do you rename a database column without downtime?
Answer: With expand and contract. First I add the new column, then deploy code that writes both, copy the old values, deploy code that uses only the new one, and drop the old column in a later release. Each step works with the version before it.

Question: What is the difference between a feature flag and a canary release?
Answer: A canary is about which servers or requests get a new version. A flag is about which users see a function in code that is already deployed everywhere. A flag can be switched off without a deployment, but it leaves extra branches in the code that must be removed later.

## Finding out why a workflow fails
A red cross appears. You could change a line, push, wait five minutes and hope. After ten such commits you have lost an afternoon. A fixed method is faster.

### Read first

Open the failed step and read the **first** error, not the last. The last line is often only `Process completed with exit code 1`, which says that a command failed but not why. From the command line you get the log of the failed steps only:

```bash
gh run list --workflow ci.yml --limit 5
gh run view 1234567890 --log-failed
```

Then ask which kind of problem it is:

| Sign | Kind |
|---|---|
| no run at all, or a run without jobs | trigger or YAML error |
| the job is waiting | no runner, approval, or concurrency |
| "command not found", "no such file" | tool or checkout missing, wrong folder |
| exit code 137 | killed, usually out of memory |
| exit code 143 or "operation was canceled" | cancelled or time limit |
| 403, "Resource not accessible by integration" | permissions of the token |
| passes on the second try | flaky test or network |

### Get more information

Start the run again with "Enable debug logging", or set the variable `ACTIONS_STEP_DEBUG` to `true` in the repository. The log then shows how each expression was calculated. In your own scripts, write messages that appear only in this mode with `echo "::debug::text"`.

`set -x` at the start of a script prints each command with its real values. Look at the condition of the machine right after a failure:

```yaml
- name: Collect facts
  if: failure()
  run: |
    df -h
    free -m
    docker ps --all
    ls -la
- uses: actions/upload-artifact@v6
  if: failure()
  with:
    name: failure-files
    path: |
      logs/
      test-results/
```

Workflow commands make a log easier to read. `::group::Title` and `::endgroup::` fold lines together. `::error file=src/cart.py,line=12::Text` shows the message beside that line in the pull request.

### Make it small

- Can you repeat it at home? Run the same command in the same image, for example `docker run --rm -it -v "$PWD:/w" -w /w python:3.13 bash`. "Works for me" usually has a reason in this list: another tool version, a file that is not committed, a package that you installed long ago, another time zone, upper and lower case in file names, or the order of the tests.
- Reduce the workflow. Put a copy with the one failing job on a branch, triggered by `push`, and delete everything that is not needed.
- The open source program `act` runs workflows in Docker on your computer. It is useful for quick tests, but it is not the same as GitHub, so the last proof is a real run.

### Check before you push

`actionlint` finds spelling mistakes in keys, wrong types and unknown contexts, and it also runs a shell checker on your scripts. Put it into the editor or a pre-commit hook. It avoids most of the "fix ci" commits.

### Flaky tests

A test that sometimes fails is worse than none, because people begin to press "Re-run" without reading. The usual causes are waiting for a fixed time instead of a condition, tests that depend on each other, the current time, and shared data. An honest way to deal with them:

1. Count them. A test that passed on the second try of the same commit is flaky.
2. Move it to a separate job that does not block, with a ticket and an owner.
3. Repair the cause, or delete it.

Repeating a test automatically is acceptable for a real network call, but not as a general setting. It hides mistakes such as a race between two threads that will also happen to users.

### Exercise

A job fails with `Error: Process completed with exit code 137` in the step `npm run build`, on the hosted runner only. On your laptop it works. What does the number mean, and what are your next two steps?

### Solution

137 is 128 plus 9, so the process was ended with signal 9. On a runner this nearly always means that the memory was used up. First, confirm it: print `free -m` before the step and watch the memory in the build. Second, reduce the need, for example by running fewer workers in parallel. If the program really needs more, use a larger runner. Your laptop has more memory, so it never showed the problem.

### Key points

- Read the first error and name the kind of problem before you change anything.
- Turn on debug logging, and collect logs and facts with `if: failure()`.
- Repeat the failure locally in the same image, and check files with `actionlint`.
- Separate flaky tests, give them an owner, and do not hide them with repeats.

### Questions

Question: A test passes on your laptop and fails in CI. How do you find the reason?
Answer: I compare the environments: tool versions, uncommitted files, environment variables, time zone, upper and lower case in file names, memory and the order of tests. Then I run the same command in the same container image. If it still passes, I add debug logging and upload the test files as an artifact after the failure.

Question: How do you turn on more detailed logs?
Answer: I re-run the job with debug logging enabled, or set ACTIONS_STEP_DEBUG to true. In shell steps I use set -x, taking care that no secret is printed in a changed form.

Question: Your team re-runs failed jobs until they are green. What is wrong with that, and what do you do?
Answer: Real errors are ignored, and time is lost. I find the flaky tests by looking for commits that failed and then passed, move them out of the required checks, give each one an owner, and repair the causes, such as fixed waiting times and shared data.

Question: What does exit code 137 tell you?
Answer: The process was killed with signal 9, because 137 is 128 plus 9. In CI the usual cause is a lack of memory. I check the memory use, reduce parallel work or choose a bigger runner.

## Making slow pipelines fast
A pipeline that takes forty minutes changes how people work. They start something else, forget the context, and collect changes into large ones. Speed is therefore part of quality. The aim is a fast answer for the person who waits, not the smallest number of minutes.

### Measure first

Open a run and look at the graph and at the time of each step. Two numbers count: the **longest chain** of jobs, which decides how long people wait, and the **waiting time** before a job starts, which better code cannot reduce. Making a job faster that is not part of the longest chain changes nothing.

```python
jobs = {
    "lint": (2, []),
    "unit": (6, []),
    "build": (5, ["lint"]),
    "browser": (14, ["build"]),
    "deploy": (3, ["unit", "browser"]),
}


def finished(name):
    minutes, needs = jobs[name]
    return minutes + max((finished(n) for n in needs), default=0)


print("total minutes used:", sum(minutes for minutes, _ in jobs.values()))
print("people wait:", finished("deploy"))
jobs["browser"] = (5, ["build"])
print("with faster browser tests:", finished("deploy"))
```

Output:
```text
total minutes used: 30
people wait: 24
with faster browser tests: 15
```

Unit tests could take zero minutes, and people would still wait 24. The browser tests are the place to work.

### What to do, in this order

1. **Do less.** Cancel old runs with `concurrency`. Skip the tests of parts that did not change. Run rare checks at night.
2. **Fail early.** Lint and unit tests answer within two minutes. Do not start the long tests before they pass, or start them in parallel if people wait more than machines cost.
3. **Do not repeat.** Build once and pass the artifact on. Cache packages and image layers.
4. **Work in parallel.** Split long suites into shards with a matrix, and use all cores in one job, for example `pytest -n auto` with the right plugin.
5. **Use bigger machines** for work that uses many cores, such as compiling. A machine with twice the cores can cost the same if it finishes in half the time.

### Small losses that add up

- `fetch-depth: 0` on a large repository loads the whole history. The default loads one commit. If you need history for a comparison, try `filter: blob:none`, which fetches old file contents only when they are needed.
- Installing system packages with `apt-get` in each job takes a minute. Put them into an image, and use it with `container`.
- Ten tiny jobs each pay for starting a machine and installing tools. Join them into one.
- Tests that wait with fixed sleeps. Wait for a condition instead.

### Many projects in one repository

In a **monorepo** a change in one service should not test the other twenty. There are three levels:

| Way | Good for | Weak point |
|---|---|---|
| one workflow for each service with `paths` | independent services | required checks never report when skipped |
| a first job that finds changed parts, then a matrix | some shared code | you must maintain the list of dependencies |
| a build tool that knows the dependency graph | many parts that depend on each other | the tool must be learned and maintained |

The second way needs a rule for shared code: if `libs/` changes, all services that use it must be tested.

```bash
changed="services/cart/app.py
libs/money/round.py"

if echo "$changed" | grep -q '^libs/'; then
  echo "test all services"
else
  echo "$changed" | cut -d/ -f2 | sort -u
fi
```

Output:
```text
test all services
```

### Merge queues

When many people merge, each pull request must be tested against the newest `main`. If branch rules demand this, everyone updates and waits again after every merge. A **merge queue** does it for you: it takes approved pull requests, tests them together in their future order, and merges them if they pass. Your workflow needs the event `merge_group`.

### Keep it fast

Write down a target, such as ten minutes for a pull request, and look at it each month. Pipelines get slower by a few seconds each week, and nobody notices a single step.

### Exercise

A pipeline runs `lint` (1 minute), then `unit` (8), then `integration` (12), then `build` (4), each needing the one before. All jobs need only the source code. How long do people wait now? Arrange the jobs so that the wait is as short as possible, without cutting any test.

### Solution

Now it is 25 minutes. If all four start together, the wait is 12, the time of `integration`. Split `integration` into three shards of about 4 minutes, plus one for the setup, and split `unit` into two of 4. The wait is then about 5 minutes. Keep one last job that needs all of them, for the branch rules. The price is that a style mistake no longer saves the other machines, which is acceptable for most teams.

### Key points

- Look for the longest chain, because only shortening it reduces the wait.
- First do less, then fail early, then cache, then work in parallel, then buy bigger machines.
- In a monorepo, test what changed and everything that depends on it.
- A merge queue tests pull requests in their future order and needs `merge_group`.

### Questions

Question: A pipeline takes 40 minutes. How do you make it faster?
Answer: I look at the times and find the longest chain of jobs. Then I remove unnecessary work, such as outdated runs and tests of unchanged parts, cache dependencies and image layers, build only once, and split the slowest suite into parallel shards. After each change I measure again, because the longest chain moves.

Question: Why can a pipeline stay slow after you made a job twice as fast?
Answer: The job was not on the longest chain of dependent jobs, or the time is lost by waiting for free runners. Total time is decided by the chain, not by the sum of all jobs.

Question: How do you avoid testing everything in a monorepo?
Answer: A first job finds the changed folders and the parts that depend on them, and passes them on as a matrix. Changes in shared libraries start the tests of all users of the library. For large repositories I use a build tool that knows the dependency graph and caches results.

## Project part 1: from an empty repository to tested pull requests
In this project you build the pipeline of a small web service, and each step adds one idea. The service calculates delivery costs. Follow along in a repository of your own. The program is short on purpose, because the pipeline is the subject.

Work in this order, and do not copy everything at once. After each step, push and look at the result. If something breaks, you know that the last step caused it. This is continuous integration applied to the pipeline itself.

### The program

`app.py`:

```python
from flask import Flask, jsonify, request

app = Flask(__name__)


def delivery_cents(weight_grams):
    if weight_grams <= 0:
        raise ValueError("weight must be positive")
    return 490 if weight_grams <= 2000 else 890


@app.get("/health")
def health():
    return jsonify(status="ok")


@app.get("/delivery")
def delivery():
    try:
        cents = delivery_cents(int(request.args.get("weight", "")))
    except ValueError:
        return jsonify(error="weight must be a positive number"), 400
    return jsonify(cents=cents)


with app.test_client() as client:
    print(client.get("/delivery?weight=2500").get_json())
    print(client.get("/delivery?weight=abc").status_code)
```

Output:
```text
{'cents': 890}
400
```

The last three lines are only a quick trial. Move them into `test_app.py` as real tests:

```python
import pytest
from app import app, delivery_cents


@pytest.mark.parametrize("grams, cents", [(1, 490), (2000, 490), (2001, 890)])
def test_price(grams, cents):
    assert delivery_cents(grams) == cents


def test_wrong_input_is_a_400():
    assert app.test_client().get("/delivery?weight=abc").status_code == 400
```

`requirements.txt` has the lines `flask` and `gunicorn`, and `requirements-dev.txt` has `pytest` and `ruff`, each with a fixed version.

### Step 1: one job that tests

Begin with the smallest thing that is useful, `.github/workflows/ci.yml`:

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-python@v6
        with:
          python-version: "3.13"
          cache: pip
          cache-dependency-path: "requirements*.txt"
      - run: pip install -r requirements.txt -r requirements-dev.txt
      - run: pytest
```

Three decisions are already in it: no double runs, read-only rights, and a time limit. Push it on a branch and open a pull request. Then break a test on purpose and see that the check turns red. A check that you never saw fail is not proven.

### Step 2: more checks, still fast

Add linting as a second job. It needs no packages of the program, so it answers within seconds:

```yaml
  lint:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-python@v6
        with:
          python-version: "3.13"
      - run: pip install "$(grep '^ruff' requirements-dev.txt)"
      - run: ruff check .
      - run: ruff format --check .
```

The first command checks for mistakes such as unused imports and unknown names. The second fails if a file is not formatted in the agreed way, and it changes nothing. Both jobs run side by side, so the linter costs no waiting time. The version of the linter comes from the same file that the developers use. Otherwise the pipeline complains about things that nobody sees at home.

### Step 3: a report for people

Change the test step so that the result can be downloaded, also after a failure:

```yaml
      - run: pytest --junitxml=reports/junit.xml
      - uses: actions/upload-artifact@v6
        if: ${{ !cancelled() }}
        with:
          name: test-report
          path: reports/
          retention-days: 14
```

### Step 4: stop outdated runs

At the top of the file, beside `permissions`:

```yaml
concurrency:
  group: >-
    ci-${{ github.event_name == 'pull_request' && github.ref || github.run_id }}
  cancel-in-progress: true
```

For a pull request the group is its branch, so a new commit stops the old run. On `main` the group is the number of the run itself, so each run stands alone. This matters later: a run that waits for the approval of a release must not block the next merge.

### Step 5: make it a rule

A pipeline that can be ignored will be ignored. Add the collecting job `all-green` from the lesson about conditions, with `needs: [lint, test]` and `if: always()`. Then create a rule for `main` in the settings: a pull request is required, one approval is required, and the check `all-green` must pass. From now on you can add jobs without touching the settings.

### What you have

Every change gets an answer within about two minutes. `main` can receive only tested code. The rights are minimal. This is continuous integration. Part 2 adds the delivery.

### Exercise

Two weeks later, the tests need PostgreSQL. Change the `test` job. The program reads the address from `DATABASE_URL`.

### Solution

Add the service with a health check, and pass the address to the test step only:

```yaml
    services:
      db:
        image: postgres:17
        env:
          POSTGRES_PASSWORD: test
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 5s --health-retries 10
```

The step gets `env: DATABASE_URL: postgres://postgres:test@localhost:5432/postgres`. The job runs directly on the runner, so the host is `localhost` and the port must be published. `all-green` needs no change.

### Key points

- Start with one job, and add one idea at a time.
- Break something on purpose to prove that the check works.
- Use the same tool versions in the pipeline and on the developers' machines.
- One collecting job as the required check keeps the branch rules stable.

### Questions

Question: You set up CI for a new repository. What are the first things you add?
Answer: A workflow for pull requests and for main that installs from the lock file and runs the tests, with read-only permissions and a time limit. Then linting, caching, a test report and the cancelling of outdated runs. Finally a branch rule that makes the result required, because otherwise people can merge red changes.

Question: Why should the linter version in CI be the same as on the laptops?
Answer: Different versions have different rules, so CI would reject code that is clean locally, or the other way round. I read the version from one file in the repository and use it in both places.

Question: Why test that a check can fail?
Answer: A check can be green because it does nothing, for example when the test command finds no files or its failure is lost in a pipe. Breaking a test on purpose shows that the failure really reaches the pull request.

## Project part 2: image, staging, production and rollback
Part 1 ended with tested code on `main`. Now each commit on `main` becomes a container image, goes to staging by itself, is checked there, and goes to production after an approval. The server is a Linux machine with Docker that you reach over SSH. The same shape works with any other target, and only one script changes.

### Step 6: the image

`Dockerfile`:

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
ARG VERSION=dev
ENV APP_VERSION=$VERSION
USER 10001
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "app:app"]
```

Change the health address of the program so that it also returns `APP_VERSION`. Then a check can prove **which** version answers. The new job in `ci.yml`:

```yaml
  image:
    needs: all-green
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v6
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          push: true
          tags: ghcr.io/example-org/delivery:${{ github.sha }}
          build-args: VERSION=${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

The image is built once, and its tag is the commit. Everything that follows only moves this image.

### Step 7: the deploy script

`scripts/deploy.sh` runs on the runner and works on the server through SSH:

```bash
#!/usr/bin/env bash
set -euo pipefail
host="$1"
version="$2"
image="ghcr.io/example-org/delivery:$version"

ssh "deploy@$host" bash -s -- "$image" <<'REMOTE'
set -euo pipefail
docker pull "$1"
docker rm --force delivery || true
docker run --detach --name delivery --restart unless-stopped \
  --publish 8000:8000 "$1"
REMOTE

for attempt in $(seq 1 20); do
  if curl --silent --fail "https://$host/health" | grep -q "$version"; then
    echo "$host runs $version"
    exit 0
  fi
  sleep 3
done
echo "::error::$host does not answer with version $version"
exit 1
```

The part between the two words `REMOTE` runs on the server, and the image name is handed over as its first argument. If the package is private, log in to the registry once on the server with a token that may only read packages. The script succeeds only if the server reports the new version. This finds a frequent mistake: the deployment fails quietly, the old program still answers, and everything looks fine. This simple form has a gap of a few seconds between the two containers. A second container behind a proxy would close it.

### Step 8: a reusable deployment

Staging and production need the same steps, so they become one reusable workflow, `.github/workflows/deploy.yml`:

```yaml
name: Deploy
on:
  workflow_call:
    inputs:
      environment: { type: string, required: true }
      version: { type: string, required: true }
  workflow_dispatch:
    inputs:
      environment:
        type: choice
        options: [staging, production]
      version: { type: string, required: true }

permissions:
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    environment: ${{ inputs.environment }}
    concurrency: deploy-${{ inputs.environment }}
    steps:
      - uses: actions/checkout@v6
      - name: Prepare SSH
        env:
          KEY: ${{ secrets.DEPLOY_SSH_KEY }}
          KNOWN_HOST: ${{ vars.KNOWN_HOST }}
        run: |
          mkdir -p ~/.ssh
          (umask 077 && echo "$KEY" > ~/.ssh/id_ed25519)
          echo "$KNOWN_HOST" >> ~/.ssh/known_hosts
      - env:
          HOST: ${{ vars.HOST }}
          VERSION: ${{ inputs.version }}
        run: ./scripts/deploy.sh "$HOST" "$VERSION"
```

`KNOWN_HOST` holds the public key of the server. Many examples on the internet turn this check off with `StrictHostKeyChecking=no`. Then your job would talk to any machine that pretends to be your server.

Create the environments `staging` and `production` in the settings. Each has its own `DEPLOY_SSH_KEY`, `HOST` and `KNOWN_HOST`. `production` accepts only `main` and needs a reviewer.

### Step 9: the chain

```yaml
  staging:
    needs: image
    uses: ./.github/workflows/deploy.yml
    with:
      environment: staging
      version: ${{ github.sha }}
    secrets: inherit
  production:
    needs: staging
    uses: ./.github/workflows/deploy.yml
    with:
      environment: production
      version: ${{ github.sha }}
    secrets: inherit
```

A merge now builds the image, deploys to staging, checks the version and then waits for the reviewer. If staging fails, production is skipped, because it needs staging.

There is a trap for later. The hidden condition `success()` looks at the whole chain of needed jobs, not only at the last one. Suppose you one day skip `test` for changes in the documentation. `all-green` still passes, but `image` is skipped, because a job further up was skipped. Then `image` needs a condition that asks for exactly what you mean: `!cancelled()` together with `needs.all-green.result == 'success'` and the test for the branch.

### Step 10: rollback

The workflow from step 8 also has `workflow_dispatch`. To go back, somebody starts it with `production` and the commit id of the last good version. Nothing is built. Try it on a quiet day, because a rollback that was never tested is only a hope.

### Exercise

The team wants a message in the chat when a production deployment failed. The address for messages is the secret `CHAT_URL`. Write the job.

### Solution

```yaml
  report:
    needs: [staging, production]
    if: failure()
    runs-on: ubuntu-latest
    steps:
      - env:
          CHAT_URL: ${{ secrets.CHAT_URL }}
          TEXT: "Deployment of ${{ github.sha }} failed, run ${{ github.run_id }}"
        run: |
          jq --null-input --arg text "$TEXT" '{text: $text}' |
            curl --fail --json @- "$CHAT_URL"
```

`failure()` is true when any job in the chain failed. `jq` builds correct JSON, so quotes in the text cannot break it.

### Key points

- Build one image per commit, and move this same image through the environments.
- A deployment is successful only when the server reports the new version.
- One reusable workflow serves staging, production and the rollback.
- Secrets and addresses belong to the environment, so the same file works for all targets.

### Questions

Question: Describe a complete pipeline from commit to production.
Answer: A pull request runs lint and tests with read-only rights, and a branch rule requires them. After the merge, the pipeline builds one image tagged with the commit and pushes it. It deploys that image to staging, checks health and version, waits for approval of the production environment, deploys the same image there and checks again. A manual workflow can deploy any older version.

Question: Why compare the version after a deployment and not only the health status?
Answer: If the deployment failed quietly, the old version is still running and answers with "ok". Only the version shows that the new code is live. It also catches a wrong target or an old cached image.

Question: Why is StrictHostKeyChecking=no dangerous in a deploy job?
Answer: SSH then accepts any server that answers at the address, so an attacker in the network path could receive the deployment and its data. The right way is to store the public key of the server in known_hosts.

Question: How can the same workflow file deploy to staging and production with different passwords?
Answer: The job names the environment through an input, and each environment has its own secrets and variables with the same names. The values are chosen when the job starts. Production also has a reviewer and accepts only the main branch.
