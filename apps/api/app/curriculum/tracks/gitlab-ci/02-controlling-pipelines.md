---
title: Rules, data and faster pipelines
level: intermediate
---

## Rules that decide when a job runs
Unit tests should run for every change, a deployment only on `main`, and a check of the documentation only when it changed. The keyword `rules` expresses all of this. It is also the part of GitLab CI/CD that causes the most questions.

### How a list of rules is read

```yaml
deploy-staging:
  stage: deploy
  script: ./scripts/deploy.sh staging
  rules:
    - if: $CI_PIPELINE_SOURCE == "schedule"
      when: never
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
    - if: $CI_COMMIT_TAG
      when: manual
```

GitLab goes through the list from top to bottom. The **first rule that fits decides**, and the rest is ignored. If **no** rule fits, the job is not part of the pipeline. So in this example: never in a scheduled pipeline, automatically on the main branch, with a click for tags, and otherwise not at all.

A job without `rules` runs in branch and tag pipelines, but **not** in merge request pipelines, as long as the file has no `workflow` rules. This surprises people when they add rules to some of the jobs only.

This program follows the same logic:

```python
def decide(rules, **facts):
    for condition, action in rules:
        if condition(facts):
            return action
    return "not in the pipeline"


rules = [
    (lambda f: f.get("source") == "schedule", "never"),
    (lambda f: f.get("branch") == "main", "runs"),
    (lambda f: f.get("tag"), "waits for a click"),
]
print(decide(rules, source="push", branch="main"))
print(decide(rules, source="schedule", branch="main"))
print(decide(rules, source="push", tag="v2.4"))
print(decide(rules, source="push", branch="feature"))
```

Output:
```text
runs
never
waits for a click
not in the pipeline
```

### The parts of a rule

| Part | Meaning |
|---|---|
| `if` | condition with variables, `==`, `!=`, `&&`, `\|\|` |
| `=~` in `if` | compares with a pattern, as in `$CI_COMMIT_TAG =~ /^v\d+/` |
| `changes` | at least one of these files changed |
| `exists` | one of these files is in the repository |
| `when` | `on_success`, `manual`, `always`, `on_failure`, `delayed`, `never` |
| `allow_failure` | for this case only |
| `variables` | values for this case only |

A variable alone, as in `if: $CI_COMMIT_TAG`, is true when it exists and is not empty. Several parts in **one** rule mean "and". Several rules mean "or, in this order".

### Changed files

```yaml
web-tests:
  script: cd web && npm ci && npm test
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      changes:
        - web/**/*
        - package-lock.json
```

In a merge request, GitLab compares with the target branch, which is what you want. In a branch pipeline it compares with the previous push, so the answer depends on what you pushed last. For a new branch, a schedule or a tag there is nothing to compare, and `changes` counts as **true**. So combine `changes` with an `if` on merge requests, as above.

### Manual jobs

A manual job made with `rules` **blocks** the pipeline: it stands at "blocked", and later stages wait for the click. If the job is optional, add `allow_failure: true`. Outside of `rules`, with a simple `when: manual` in the job, the job is optional from the beginning. The same word therefore behaves in two ways.

### Two pipelines for one push

As soon as jobs fit both to branches and to merge requests, a push to a branch with an open merge request creates two pipelines. `workflow` decides which pipelines exist at all:

```yaml
workflow:
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS
      when: never
    - if: $CI_COMMIT_BRANCH
    - if: $CI_COMMIT_TAG
```

Read it as: a merge request pipeline, yes. A branch pipeline while a merge request is open, no. All other branches, yes. Tags, yes. Put this block into every project. The last line is easy to forget, and then tags start nothing without any message.

### Schedules

You create a schedule in the web page, under "Build", "Pipeline schedules", and not in the file. The jobs recognize it by `$CI_PIPELINE_SOURCE == "schedule"`. If you have several, give each a variable, such as `TASK=nightly`, and test it in the rules.

Old files use `only` and `except`. They still work but are no longer developed, and they cannot be mixed with `rules` in one job.

### Exercise

Write the rules for a job `e2e`: in merge requests it runs automatically when the title of the merge request contains `[e2e]`, and otherwise as an optional manual job. On `main` it always runs. The title is in `$CI_MERGE_REQUEST_TITLE`.

### Solution

```yaml
e2e:
  script: ./scripts/e2e.sh
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
    - if: $CI_MERGE_REQUEST_TITLE =~ /\[e2e\]/
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      when: manual
      allow_failure: true
```

The special case stands before the general one, because the first fitting rule wins. The square brackets need a backslash, because they have a meaning in patterns.

### Key points

- The first fitting rule decides, and without a fitting rule the job is left out.
- `workflow: rules` decides whether a pipeline exists and prevents double pipelines.
- `changes` is true when there is nothing to compare, so combine it with merge requests.
- A manual job in `rules` blocks later stages unless `allow_failure` is true.

### Questions

Question: Every push creates two pipelines. Why, and how do you stop it?
Answer: A merge request is open, and jobs match both the branch pipeline and the merge request pipeline. I add workflow rules that create merge request pipelines and skip branch pipelines while a merge request is open.

Question: You add rules to a job, and it disappears from the pipeline. Why?
Answer: None of the rules fits, and then a job is not added. There is no automatic fallback to running. I check the values of the variables, for example that CI_COMMIT_BRANCH is empty in merge request pipelines, or add a last rule with when: on_success.

Question: How does rules: changes behave in a scheduled pipeline?
Answer: It counts as true, because there is no push to compare with. The job runs although nothing changed. To avoid this I combine it with a condition on merge requests or on pushes.

Question: A pipeline is shown as blocked. What does it mean?
Answer: A manual job must be started before the pipeline goes on. If the job should be optional, it needs allow_failure: true in its rule.

## Artifacts and cache
Every job starts empty. That is clean, but a build job makes files that a deploy job needs, and downloading 800 packages in each job is slow. GitLab has two tools, and they are mixed up all the time.

### Artifacts: results that travel

```yaml
build-site:
  stage: build
  image: node:24-slim
  script:
    - npm ci
    - npm run build
  artifacts:
    paths:
      - dist/
    exclude:
      - dist/**/*.map
    expire_in: 1 week

deploy-site:
  stage: deploy
  script:
    - ls dist
```

After the job, the runner packs `dist/` and sends it to GitLab. Jobs in **later stages** download it automatically and find it at the same path. Artifacts are stored in GitLab, so it does not matter which runner takes which job. People can download them on the page of the job.

Important details:

- Only files **inside** the project folder can be artifacts.
- `expire_in` limits the time. Without it, the default of the installation applies, often 30 days. GitLab normally keeps the artifacts of the newest successful pipeline of each branch longer.
- By default, artifacts are saved only when the job succeeds. For logs and reports use `when: always` or `when: on_failure`.
- A job that needs none can say `dependencies: []` and starts faster.

```yaml
browser-tests:
  script: npm run test:browser
  artifacts:
    when: on_failure
    paths: [screenshots/]
    expire_in: 3 days
```

### Cache: saving time

```yaml
unit:
  image: node:24-slim
  cache:
    key:
      files:
        - package-lock.json
    paths:
      - .npm/
  script:
    - npm ci --cache .npm --prefer-offline
    - npm test
```

The runner keeps `.npm/` after the job and puts it back the next time. The **key** decides which cache is used. `files` calculates it from the lock file, so new dependencies give a new cache. Jobs with the same key share it.

A cache is a favor and not a promise. By default it is stored on the machine of the runner. If another runner takes the next job, the cache is not there, unless the administrator has set up a common store. So a job must always work without it, only slower.

Notice what is cached: the **download folder** of npm and not `node_modules`. `npm ci` deletes `node_modules` anyway. For Python use `PIP_CACHE_DIR: "$CI_PROJECT_DIR/.pip"`, because a cache can only contain folders inside the project.

### Choosing

| Question | Artifacts | Cache |
|---|---|---|
| Purpose | pass on a result | save downloads |
| Stored in | GitLab | runner or common store |
| Reaches | later jobs of the same pipeline | later pipelines too |
| May be missing | no | yes, at any time |
| Example | `dist/`, reports | `.npm/`, `.m2/` |

> A deployment that takes its files from the cache works until a different runner takes the job. Then it fails, or it deploys old files. Results always belong into artifacts.

### Less work with policies

By default each job loads the cache at the beginning and uploads it at the end. With ten test jobs that change nothing, ten uploads are wasted. Let one job prepare it and the others only read:

```yaml
.npm-cache: &npm-cache
  key: { files: [package-lock.json] }
  paths: [.npm/]

install:
  stage: .pre
  cache: { <<: *npm-cache, policy: pull-push }
  script: npm ci --cache .npm

lint:
  cache: { <<: *npm-cache, policy: pull }
  script: npm ci --cache .npm --prefer-offline && npm run lint
```

`&npm-cache` gives a piece of YAML a name, and `<<: *npm-cache` inserts it. This is a feature of YAML called an anchor.

Protected branches have a separate cache from all others by default. So a merge request cannot smuggle files into the cache of `main`.

### When the cache is broken

If a job fails strangely and works on your computer, the cache may hold bad files. Press "Clear runner caches" on the page of the pipelines, or change the key. If this helps, the key did not cover everything on which the content depends, such as the version of Node.js. Add `prefix: node24` to the key.

### Exercise

A pipeline has `cache: { paths: [dist/, node_modules/] }` at the top, a job `build` that makes `dist/`, and a job `deploy` that uploads `dist/`. About once a week an old version goes live. Explain, and rewrite the parts.

### Solution

`dist/` is passed through the cache. All branches without a key share one, so `deploy` may get `dist/` of another pipeline. Make it an artifact, and cache only downloads:

```yaml
build:
  stage: build
  cache:
    key: { files: [package-lock.json] }
    paths: [.npm/]
  script:
    - npm ci --cache .npm
    - npm run build
  artifacts:
    paths: [dist/]
    expire_in: 1 week
deploy:
  stage: deploy
  script: ./scripts/upload.sh dist
```

### Key points

- Artifacts pass results to later jobs, and a cache only saves time.
- A cache may be missing or old at any time, so never deploy from it.
- Tie the cache key to the lock file, and cache the download folder.
- Use `when: always` or `on_failure` for logs, and set `expire_in`.

### Questions

Question: What is the difference between cache and artifacts in GitLab?
Answer: Artifacts are results that GitLab stores and hands to later jobs of the same pipeline, and people can download them. A cache speeds up repeated work such as downloading packages, lives on the runner or in a shared store, and may be missing. Results belong in artifacts, dependencies in the cache.

Question: A deployment sometimes uploads an old build. The build folder is in the cache. Why does it happen?
Answer: The cache is shared between pipelines and depends on the runner, so the job can receive the folder of another pipeline or none. The build output must be an artifact, which belongs to exactly this pipeline.

Question: Why is a cache not found although it was saved a minute ago?
Answer: Perhaps another runner took the job and there is no shared cache store, or the key is different because the lock file changed, or one job runs on a protected branch and the other does not. The first lines of the job log show the key and whether something was found.

Question: How do you reduce the time that jobs spend with the cache?
Answer: One job writes it with the policy pull-push, and all others only read with pull. I cache only the download folder and keep it small. If restoring takes longer than downloading, I remove the cache.

## Faster pipelines with needs and parallel jobs
Stages are simple, but they wait. If the web application is built in one minute and the server in eight, the tests of the web application wait seven minutes for nothing. The keyword `needs` connects jobs directly.

### From stages to a graph

```yaml
stages: [build, test, deploy]

build-api:
  stage: build
  script: ./build.sh api
build-web:
  stage: build
  script: ./build.sh web

lint:
  stage: test
  needs: []
  script: ./lint.sh

test-api:
  stage: test
  needs: [build-api]
  script: ./test.sh api
test-web:
  stage: test
  needs: [build-web]
  script: ./test.sh web

deploy-web:
  stage: deploy
  needs: [test-web]
  script: ./deploy.sh web
```

A job with `needs` starts as soon as the jobs in its list are finished, without waiting for the stage. `lint` has an **empty** list, so it starts at once. The web part can already be live while `build-api` is still running. Jobs without `needs` still wait for the whole stage before them.

The time of the pipeline is the time of its longest chain:

```python
jobs = {
    "build-api": (8, []), "build-web": (1, []), "lint": (1, []),
    "test-api": (4, ["build-api"]), "test-web": (2, ["build-web"]),
    "deploy-web": (1, ["test-web"]),
}


def end(name):
    minutes, needs = jobs[name]
    return minutes + max((end(other) for other in needs), default=0)


print("web is live after", end("deploy-web"), "minutes")
print("with stages only:", max(8, 1) + max(1, 4, 2) + 1, "minutes")
```

Output:
```text
web is live after 4 minutes
with stages only: 13 minutes
```

### Artifacts follow needs

This is the trap. A job **without** `needs` downloads the artifacts of all earlier stages. A job **with** `needs` downloads only those of the jobs in its list. If you add `needs` to a job and a file is suddenly missing, the job that makes it is not in the list. You can also need a job without its files:

```yaml
deploy:
  stage: deploy
  needs:
    - job: build-image
    - job: scan
      artifacts: false
  script: ./deploy.sh
```

### Jobs that do not always exist

If `scan` is left out by its `rules`, GitLab refuses to create the pipeline: "'deploy' job needs 'scan' job, but 'scan' does not exist in the pipeline". Mark such a dependency with `optional: true`:

```yaml
  needs:
    - job: scan
      optional: true
```

### Several copies of a job

`parallel` starts the same job several times, and each copy gets a number:

```yaml
unit:
  parallel: 4
  script:
    - ./scripts/run-shard.sh "$CI_NODE_INDEX" "$CI_NODE_TOTAL"
```

`CI_NODE_INDEX` goes from 1 to 4. Your script or test tool picks its part of the tests. With `parallel: matrix`, each copy gets its own values:

```yaml
compatibility:
  parallel:
    matrix:
      - PYTHON: ["3.12", "3.13", "3.14"]
        DATABASE: [postgres, sqlite]
  image: python:$PYTHON
  script:
    - ./scripts/test.sh "$DATABASE"
```

This makes six jobs. Several list entries under `matrix` are added together, so you can also describe irregular combinations.

### Stop what nobody needs

When you push twice, the result of the first pipeline is worthless. Mark jobs that may be stopped with `interruptible: true`. With the project setting "Auto-cancel redundant pipelines", GitLab stops the older pipeline as long as only such jobs have started. Never mark deployments.

```yaml
default:
  interruptible: true

deploy:
  interruptible: false
  script: ./deploy.sh
```

### How to make a pipeline faster

1. Open the graph with the times and look for the longest chain.
2. Remove what does not have to be there, for example with `changes`.
3. Break the chain with `needs`.
4. Split the slowest test job with `parallel`.
5. Look at the first minute of each job: a smaller image, a ready image with tools, a cache, a shallow clone.

Splitting has a limit. Each job costs time for its start. Twenty jobs of 20 seconds are often slower than four jobs of two minutes, above all when runners are scarce.

### Exercise

The stages are `build` (one job, 5 minutes), `test` (unit 3, e2e 10) and `deploy` (1 minute). `unit` does not need the build. How long does the pipeline take? Then use `needs` and `parallel` so that it takes at most 10 minutes.

### Solution

Now it takes 5 + 10 + 1 = 16 minutes. `unit` gets `needs: []` and starts at once, but this does not shorten the longest chain. Split `e2e` with `parallel: 3`, so that each part takes about 4 minutes. The chain is now 5 + 4 + 1 = 10 minutes. Only a change on the longest chain helps, and here that is `build`, `e2e` and `deploy`.

### Key points

- `needs` lets a job start as soon as certain jobs are finished, and `needs: []` starts it at once.
- With `needs`, a job gets artifacts only from the jobs in the list.
- `parallel` splits a job, and `parallel: matrix` gives each copy its own values.
- Only a shorter longest chain makes the pipeline faster.

### Questions

Question: What does needs change compared with stages?
Answer: The order no longer follows the stages but a graph of dependencies. A job starts when the jobs that it names are finished, even if other jobs of that stage are still running. This shortens the pipeline when some branches of the graph are fast.

Question: After adding needs, a job cannot find a file any more. Why?
Answer: With needs it downloads artifacts only from the jobs in the list. Before, it received those of all earlier stages. I add the job that creates the file to the list.

Question: A pipeline cannot be created because a needed job does not exist. How can this happen?
Answer: The needed job was left out by its own rules, for example because no relevant file changed. I mark the entry with optional: true or give both jobs matching rules.

Question: Can needs: [] make a pipeline faster?
Answer: It lets a job start immediately, so its result appears earlier. The total time drops only if the job was part of the longest chain. For lint it is still useful, because the developer sees the mistake after a minute.

## Merge requests, reports and services
The most important moment for a pipeline is the merge request. Here the results should be visible without opening a log: which test failed, how the coverage changed, what the scanner found.

### Merge request pipelines

A pipeline with the source `merge_request_event` knows the merge request: its number, its target branch and its title. Jobs take part when one of their rules allows it, or when they have no rules and the `workflow` block allows such pipelines:

```yaml
unit:
  stage: test
  script: pytest --junitxml=report.xml
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

Such a pipeline tests your branch as it is. If `main` has moved on in the meantime, both can be fine alone and broken together. Two functions help, and they depend on your plan:

- **Merged results pipelines** test a temporary merge of your branch with the target.
- **Merge trains** put approved merge requests in a row and test each together with those before it. A failure removes only the guilty one.

In the project settings under "Merge requests" you choose "Pipelines must succeed". Only then does a red pipeline really prevent the merge.

### Test reports

```yaml
unit:
  image: python:3.13-slim
  script:
    - pip install -r requirements.txt pytest pytest-cov
    - pytest --junitxml=report.xml --cov=shop --cov-report=xml --cov-report=term
  coverage: '/^TOTAL.+?(\d+)%$/'
  artifacts:
    when: always
    reports:
      junit: report.xml
      coverage_report:
        coverage_format: cobertura
        path: coverage.xml
```

- `junit` reads the XML format that nearly every test tool can write. The merge request then shows new failures by name.
- `coverage` is a pattern that finds the total number in the log.
- `coverage_report` marks the lines in the diff that no test has reached.
- `when: always` is essential. Without it, the report is missing exactly when tests fail.

You can try the pattern before you push:

```python
import re

log = """shop/cart.py      40      4    90%
TOTAL            200     30    85%"""
match = re.search(r"^TOTAL.+?(\d+)%$", log, re.M)
print(match.group(1))
```

Output:
```text
85
```

Other kinds of reports exist for code quality, security scans and more. Some appear in the merge request only on higher plans.

### Services: a database beside the job

```yaml
integration:
  image: python:3.13-slim
  services:
    - name: postgres:17
      alias: db
  variables:
    POSTGRES_DB: shop_test
    POSTGRES_PASSWORD: test
    DATABASE_URL: postgresql://postgres:test@db:5432/shop_test
  script:
    - pip install -r requirements.txt
    - pytest tests/integration
```

`services` starts more containers for the time of the job. The job reaches them under their **alias**, here `db`, and not under `localhost`. Exactly that is the most frequent mistake with the Docker executor. (With the Kubernetes executor, all containers share one pod, so there `localhost` works.) The variables of the job are also given to the services, so PostgreSQL creates the database and the password.

The runner waits a short time until the service accepts connections, but it does not know whether the database is really ready. If the first test sometimes fails, wait in the script:

```yaml
  script:
    - |
      for attempt in $(seq 1 30); do
        python scripts/can_connect.py && break
        sleep 1
      done
    - pytest tests/integration
```

Services need an executor with containers. They do not work with the shell executor.

### Merge requests from forks

In open projects, strangers open merge requests from their forks. The pipeline then runs in the **fork**, with its runners and without your variables. A member can start it in the parent project after looking at the changes. Read the change to `.gitlab-ci.yml` and to all scripts first, because from this moment it runs with the rights of your project.

### Exercise

In a merge request, the box "test summary" shows results only when all tests pass. When a test fails, there is nothing. Also, the integration tests cannot reach the database at `localhost:5432`. Correct both.

### Solution

```yaml
integration:
  services:
    - name: postgres:17
      alias: db
  variables:
    POSTGRES_PASSWORD: test
    DATABASE_URL: postgresql://postgres:test@db:5432/postgres
  script: pytest --junitxml=report.xml
  artifacts:
    when: always
    reports:
      junit: report.xml
```

Artifacts are saved only on success by default, so `when: always` was missing. The service runs in its own container, so its address is the alias `db`.

### Key points

- Merge request pipelines need fitting rules in the jobs or in `workflow`, and "Pipelines must succeed" makes them binding.
- Reports show failed tests and coverage in the merge request, with `when: always`.
- A service is reached by its alias and not by `localhost` with the Docker executor.
- Pipelines of forks run in the fork without your variables.

### Questions

Question: How do you show failed tests directly in a merge request?
Answer: The test tool writes a JUnit XML file, and the job declares it under artifacts, reports, junit with when: always. GitLab compares it with the target branch and lists new failures by name.

Question: Two merge requests were green, but main is broken after both were merged. How do you prevent this?
Answer: Each was tested without the other. Merged results pipelines test the combination with the current target, and merge trains test the requests in the order in which they will be merged. Where these are not available, requiring an up-to-date branch before the merge reduces the problem.

Question: Integration tests cannot connect to postgres at localhost. What is wrong?
Answer: With the Docker executor, the service runs in its own container and is reached by its name or alias, for example db. localhost is the container of the job itself. In the Kubernetes executor, localhost would work.

Question: Is it safe to run a pipeline for a merge request from an unknown fork in your project?
Answer: Only after reading the changes. The pipeline file and scripts come from the stranger and would run with access to the variables and runners of the project. By default GitLab runs it in the fork, which is the safe place.
