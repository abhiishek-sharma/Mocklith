---
title: Project and interview preparation
level: advanced
---

## Project: a complete pipeline for a small service
You build a pipeline for a Python web service in five steps. Each step works on its own, so commit after each one and look at the result. You need a free CircleCI account and a repository.

### Step 1: the service with a test

```python
from flask import Flask

app = Flask(__name__)


def with_tax(cents, percent=19):
    return cents + round(cents * percent / 100)


@app.get("/price/<int:cents>")
def price(cents):
    return {"total": with_tax(cents)}


def test_price():
    answer = app.test_client().get("/price/1000")
    assert answer.status_code == 200
    assert answer.get_json() == {"total": 1190}


test_price()
print("test passed")
```

Output:
```text
test passed
```

In the repository, put the service into `app.py` and the test into `tests/test_app.py`, without the last two lines. The file `requirements.txt` holds `flask`, `gunicorn` and `pytest` with fixed versions. The `Dockerfile` is short:

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
USER 10001
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "app:app"]
```

### Step 2: tests with cache and results

```yaml
version: 2.1
executors:
  python:
    docker:
      - image: cimg/python:3.13
    resource_class: small
commands:
  install:
    steps:
      - restore_cache:
          keys: ['pip-v1-{{ checksum "requirements.txt" }}', pip-v1-]
      - run: pip install --cache-dir ~/.cache/pip -r requirements.txt
      - save_cache:
          key: pip-v1-{{ checksum "requirements.txt" }}
          paths: [~/.cache/pip]
jobs:
  test:
    executor: python
    steps:
      - checkout
      - install
      - run: python -m pytest --junitxml=results/junit.xml
      - store_test_results: { path: results }
```

Push it with a workflow that contains only `test`. Break the test on purpose. The dashboard must show the name of the failed test. Repair it, and push again. Look at the step `restore_cache`: at the second run it should find the cache.

### Step 3: build and check the image

```yaml
  image:
    machine:
      image: ubuntu-2404:current
    steps:
      - checkout
      - run: docker build -t "shop:$CIRCLE_SHA1" .
      - run:
          name: Start it and call it
          command: |
            docker run -d --name shop -p 8000:8000 "shop:$CIRCLE_SHA1"
            curl --fail --retry 10 --retry-delay 1 --retry-all-errors \
              http://localhost:8000/price/1000
      - run:
          name: Show the log
          when: always
          command: docker logs shop
      - run: |
          mkdir -p out
          docker save "shop:$CIRCLE_SHA1" | gzip > out/shop.tar.gz
      - persist_to_workspace: { root: out, paths: [shop.tar.gz] }
```

The options of `curl` repeat the call until the service is ready. The image goes into the workspace as a file, because in this exercise there is no registry. In a real project, you push it to the registry here and pass on only its digest.

### Step 4: deliver

```yaml
jobs:
  # test and image stand here, as before
  deploy:
    parameters:
      target: { type: enum, enum: [staging, production] }
    machine:
      image: ubuntu-2404:current
    steps:
      - attach_workspace: { at: /tmp/in }
      - run: gunzip -c /tmp/in/shop.tar.gz | docker load
      - run: echo "deploy shop:$CIRCLE_SHA1 to << parameters.target >>"
workflows:
  main:
    jobs:
      - test
      - image
      - deploy:
          name: staging
          target: staging
          context: [shop-staging]
          requires: [test, image]
          filters: { branches: { only: main } }
          serial-group: << pipeline.project.slug >>/staging
      - approve:
          type: approval
          requires: [staging]
      - deploy:
          name: production
          target: production
          context: [shop-production]
          requires: [approve]
          serial-group: << pipeline.project.slug >>/production
```

Create the two contexts before you push, or the jobs cannot start. The `echo` stands for your real deployment command. `test` and `image` run at the same time. On a branch, only these two run. On `main`, the rest follows, and the last step waits for you.

### Step 5: make it hard and fast

- Restrict the context `shop-production` to your own group.
- Switch on the cancellation of old runs in the settings.
- Mark `test` and `image` as required checks in the Git host.
- Write down the duration of the workflow and its credits, and try one improvement.

### Exercise

Test your pipeline with three failures: (a) a wrong price in the test, (b) a mistake in the start command of the image, (c) a typing mistake in the configuration. Say before each push where the red mark will appear.

### Solution

(a) The job `test` is red, with the name of the test in the dashboard. `image` may be green, but `staging` does not start, because it requires both. (b) `test` is green, `image` is red at the step with `curl`, and "Show the log" still runs because of `when: always` and shows the reason. (c) No job starts at all, and the pipeline shows an error in the configuration. `circleci config validate` would have found it before the push.

### Key points

- Build the pipeline in small steps, and see each one work.
- Check the image by starting and calling it, not only by building it.
- `when: always` gives you the log when you need it.
- Break it on purpose to learn what each failure looks like.

### Questions

Question: Describe a pipeline that you have built.
Answer: At every push, tests with a cache and the build of the image run in parallel. The image is started and called once. On main it is deployed to staging, a person approves, and the same image goes to production. Contexts limit the secrets to the deployment jobs, and serial groups prevent overlapping deployments.

Question: Why do you start the image in the pipeline, although the unit tests are green?
Answer: The tests run in another environment. Only the start shows that the start command is right, all files were copied, the user has the needed rights and the port is open. This costs seconds and finds mistakes that would otherwise appear in staging.

Question: Why is the image handed over in a workspace or by the registry and not in a cache?
Answer: The deployment must get exactly the image that was tested in this workflow. A cache can be missing or come from another run. The registry with the digest is the usual way, and a workspace works for small images within one workflow.

## Quick review and tricky questions
Most questions about CircleCI are questions about continuous integration in general, plus a few special features. If you can explain **why** a feature exists, the exact spelling is less important.

### The words

| Term | Meaning |
|---|---|
| Pipeline | everything that one trigger starts |
| Workflow | jobs with order and conditions |
| Job | steps in one fresh environment |
| Executor | the environment: container, machine, Mac, Windows, own runner |
| Command | steps with a name and parameters |
| Orb | published package of configuration |
| Context | group of variables for named jobs, can be restricted |
| Workspace | files for later jobs of the same workflow |
| Cache | files that speed up later runs, unchangeable for a key |
| Artifact | files for people to download |

### Tricky cases

**"No job runs for my tag."** Each job in the chain needs a tag filter.

**"The variable is empty in the next step."** Each `run` is a new shell. Use `BASH_ENV`.

**"The cache is not updated."** A key is written only once. Change the key.

**"The database is not at `postgres:5432`."** In CircleCI, service containers are at `localhost`.

**"`docker run -v` shows an empty folder."** With remote Docker, the engine is on another machine.

**"The tests are split, but all copies do everything."** `parallelism` only copies. The split command divides.

**"The deployment is skipped without a message."** A filter excluded a job that it requires.

**"The version 3.10 became 3.1."** Quotes are missing in YAML.

### Commands and numbers

| Remember | For |
|---|---|
| `circleci config validate` | checking the file before the push |
| `circleci config process` | seeing the file with all orbs and parameters expanded |
| `circleci tests run --split-by=timings` | dividing tests over copies |
| exit codes 126, 127, 137 | not executable, not found, killed for memory |
| 10 minutes | how long a step may be silent by default |

### CircleCI and other systems

Compared with **GitHub Actions**: Actions lives directly in GitHub, has a very large number of ready-made steps and needs no second account. CircleCI works with several Git hosts, has strong functions for splitting tests, SSH into jobs, fine sizes and usage pages. The ideas are nearly the same: `jobs`, `steps`, `needs` instead of `requires`, actions instead of orbs.

Compared with **Jenkins**: Jenkins you run yourself, with full control and the full work of updates and plugins. CircleCI takes this from you, and in return you depend on the service and its price.

A mature answer ends with the situation: where is the code, are special machines needed, who has time for operation, what do the people know already? And: the build logic belongs in scripts that run everywhere, such as `make test`. Then the change to another system is days of work and not months.

### Good habits to mention

- The pipeline calls scripts that also run on a laptop.
- One image per commit, the same for all environments.
- Everything has a fixed version.
- The result of a pull request is there in ten minutes.
- Red is repaired at once, and nobody works on top of a red main branch.

### Exercise

Find five problems in this file:

```yaml
version: 2.1
jobs:
  all:
    docker:
      - image: cimg/node:latest
    environment:
      API_KEY: abc123
    steps:
      - checkout
      - run: npm install
      - run: npm test || true
      - run: ./deploy.sh production
workflows:
  main:
    jobs: [all]
```

### Solution

1. The image has no fixed version.
2. A key stands in the file and therefore in the Git history. It must be replaced and moved to a context.
3. `npm install` can change versions; `npm ci` follows the lock file. A cache is missing too.
4. `|| true` makes failed tests invisible.
5. Production is deployed from every branch, without a filter, an approval or a separate job. The foreign packages run in the same job as the deployment with its secrets.

### Key points

- Know the difference between cache, workspace and artifact without thinking.
- Tag filters, `BASH_ENV`, unchangeable caches and `localhost` are the classic traps.
- Compare systems by code host, operation, special needs and knowledge.
- Keep the logic in scripts, so that the system can be changed.

### Questions

Question: What is the difference between continuous integration, delivery and deployment?
Answer: Integration means that each change is joined, built and tested often. Delivery means that each good state could go to production at any time, with a person who decides. Deployment means that every good change goes there automatically. In CircleCI, the approval job is the difference between the last two.

Question: How would you move a pipeline from Jenkins to CircleCI?
Answer: First I move the logic into scripts that run anywhere. Then I rebuild one small project, with jobs, cache and contexts, and run both systems side by side until the results agree. Secrets are created anew instead of copied. After that I move project by project and build an orb for common parts.

Question: What do you do when the main branch is red?
Answer: It has priority over new features, because everybody builds on it. If the cause is not found in a few minutes, I revert the change and search in peace. Then I ask why the pull request did not show the problem, for example because of a missing required check or two changes that only fail together.

Question: Why should build logic be in scripts and not in config.yml?
Answer: Scripts can be run and tested on a laptop, and they work in every CI system. The configuration then only describes environments, order, caches and secrets. That makes debugging faster and a later change of the system much cheaper.

## Longer scenarios with full answers
For each case, decide first what you would look at. Interviewers like short plans in a good order: protect, find, repair, prevent.

### Scenario 1: 45 minutes

*"Our pipeline takes 45 minutes. Developers collect changes and push once a day. Help."*

Measure: Insights for the workflow, then the longest chain, then the steps. Suppose you find: installation 6 minutes in five jobs that run one after another, tests 18 minutes in one job, browser tests 9 minutes, and 5 minutes of waiting for a free place.

Step 1, on the same day: remove `requires` lines without a need, switch on cancelling old runs. This shortens the chain and the queue. Step 2, this week: repair the cache or build an image, so that installation takes one minute. Step 3: split the tests over four copies by timing, and the browser tests over three. Step 4: move rarely needed browser tests to the night, and keep the most important five in the pull request.

Result: about 8 to 10 minutes. Show the curve to the team and agree on ten minutes as the limit. The larger gain is the change in behavior: small changes, many times a day.

### Scenario 2: secrets in the log

*"A developer printed all variables for debugging, in a public project. What now?"*

At once: which job was it, and which contexts did it have? Replace all these values at their services, even if the log shows stars. The masking may have missed one, and the time until the discovery is unknown. Then look for use in the logs of the services. Remove the output if possible, but only as the last step.

Prevention: no secrets in test jobs, OIDC for the cloud, short-lived tokens for the registry, a restricted context for the release, and a short explanation in the team, without blame, of how to debug safely: check whether a variable is set, not what it contains, with `[ -n "$KEY" ]`.

### Scenario 3: red at random

*"One run in five fails, always somewhere else. Everybody presses rerun."*

Collect two weeks of failures with the job, step, message and copy. You will probably get three groups: certain tests, a service that starts slowly, network errors at downloads. For the tests: take the flaky ones out of the required run, with an owner. For the service: wait for its port or a health call. For downloads: a cache, a mirror or a limited repetition around **this** command, not around the whole job.

Then a rule: a rerun without a noted reason is not allowed. And a number on the wall: the share of runs of `main` that were green at the first try. Above 95 percent, people believe in red again.

### Scenario 4: the wrong version won

*"After a hectic afternoon, production has an old version, although all jobs are green."*

Look at the list of the deployment jobs with time and commit. Probably two ran at the same time, or somebody pressed the approval of an old workflow later. First deploy the right version. Then: a serial group for the job, a check that the running commit is an ancestor of the new one, and the version as a visible value in the service and in the monitoring. Also cancel old workflows that wait for an approval when a new one has been deployed.

### Scenario 5: a monorepo for 30 teams

*"One repository, 80 services, 30 teams. How do you build the pipeline?"*

1. **Choose what to build:** dynamic configuration. A tool that knows the dependencies between folders calculates the affected services, and a simple rule starts everything when shared files change.
2. **A standard:** a private orb with the jobs `test`, `image` and `deploy`. Each service has a small file with its settings. The setup phase creates the configuration from these.
3. **Speed:** a common cache for each language, own images, a limit for how many jobs run for one change, a full run at night.
4. **Rights:** a context for each team and environment, reviews by code owners for `.circleci/` and the orb.
5. **Merging:** with 30 teams, two good changes can be bad together. A merge queue in the Git host tests changes in the order in which they will be merged.
6. **Overview:** duration, cost and success rate for each service, visible for its team.
7. **Care:** a small platform team with a channel for questions. Changes to the orb come as versions, first with two volunteers.

The risk is that the generated configuration becomes a program that only one person understands. So keep it small, test it, and write down how to run one service by hand.

### Exercise

*"A pull request is green. After the merge, main is red. Nobody touched anything else."* Name three possible reasons and one measure against each.

### Solution

1. Another change was merged in between, and the two do not fit together. Measure: demand that a branch is up to date before the merge, or use a merge queue.
2. On `main`, jobs run that did not run in the pull request, such as integration tests or path rules with a full run. Measure: run the most important ones in the pull request as well.
3. Something outside has changed: an image without a fixed version, a new package, an expired token. Measure: fixed versions, and a nightly run of `main`, so that such changes appear at night and not on the back of a developer.

### Key points

- Fewer unnecessary dependencies and a working cache come before larger machines.
- After a leak, replace all values that the job could see.
- Flaky runs are grouped by cause, and each group has its own cure.
- Large repositories need a calculated selection, a common orb and a full run as a net.

### Questions

Question: How do you reduce a pipeline from 45 to 10 minutes?
Answer: I look for the longest chain and measure the steps. Then I remove unneeded dependencies, cancel old runs, shorten the installation with a cache or an own image and split tests by timing. Rare, long tests go to the night. After each step I measure again.

Question: Two pull requests are green alone, but main fails after both are merged. How do you prevent this?
Answer: Each was tested against an older main, and the combination was never tested. I demand up-to-date branches before merging, or with many merges a merge queue, which tests every change together with those before it.

Question: How do you debug a missing secret without showing it?
Answer: I check only whether the variable is set and perhaps its length, never its content. Then I look at whether the job names the right context, whether the person or branch is allowed to use it, and whether the name has a typing mistake. Pull requests from forks get no secrets on purpose.

Question: What share of failed runs without a code problem is acceptable?
Answer: A very small one, a few percent at most, because otherwise nobody takes red seriously. I measure how often main is green at the first try and work on the most frequent causes first. Automatic repetition is allowed only for clearly named network steps.
