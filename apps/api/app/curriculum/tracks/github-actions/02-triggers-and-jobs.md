---
title: Triggers, jobs and expressions
level: basic
---

## Pushes, pull requests and filters
A workflow that runs too seldom misses mistakes, and one that runs too often wastes machines and hides the useful results. The section `on` decides this. Most workflows need only two events, `push` and `pull_request`, so learn these two well.

### The push event

`push` starts a run when commits or tags arrive at GitHub. Without a filter it runs for every branch and every tag. You can narrow it:

```yaml
on:
  push:
    branches: [main, "release/**"]
    tags: ["v*"]
    paths-ignore: ["docs/**"]
```

`branches` and `tags` take patterns. A single `*` matches any characters except a slash, and `**` matches slashes too. So `release/*` matches `release/2.4` but not `release/2.4/fix`. If you give `branches` and no `tags`, tag pushes start nothing, and the other way round. The filter `paths` compares the changed files. It is not used for tags.

### The pull_request event

`pull_request` runs when a pull request is opened, reopened, or gets new commits. Other actions, such as adding a label, need to be named with `types`:

```yaml
on:
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened, ready_for_review]
```

`synchronize` means "new commits arrived". Here `branches` means the **target** branch, the one that the pull request wants to merge into.

A detail explains many puzzles: for this event GitHub does not check out your branch as it is. It makes a test merge of your branch with the target and gives you that commit. So a pull request can fail although the branch passes on your computer, because someone changed `main` in a way that does not fit. If the two conflict, there is no merge commit, and the workflow does not run until you solve the conflict.

### Avoiding double runs

If you write `on: [push, pull_request]`, a push to a branch with an open pull request starts two runs that do almost the same. The usual cure is the pair below: pull requests are tested before the merge, and `main` is tested after it.

```yaml
on:
  push:
    branches: [main]
  pull_request:
```

### Path filters and required checks

A repository can demand that a check has passed before a merge. This is called a **required check**. Now suppose the workflow has `paths: ["src/**"]` and somebody changes only the README. The whole workflow is not started, so the check never reports, and the pull request waits forever.

A job that is skipped by an `if`, on the other hand, reports itself as passed. So for required checks, start the workflow always and decide inside it:

```yaml
on: pull_request
jobs:
  changes:
    runs-on: ubuntu-latest
    outputs:
      code: ${{ steps.diff.outputs.code }}
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0
      - id: diff
        env:
          BASE: ${{ github.event.pull_request.base.sha }}
        run: |
          if git diff --name-only "$BASE" HEAD | grep -q '^src/'; then
            echo "code=true" >> "$GITHUB_OUTPUT"
          else
            echo "code=false" >> "$GITHUB_OUTPUT"
          fi
  test:
    needs: changes
    if: needs.changes.outputs.code == 'true'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/test.sh
```

The first job lists the changed files and hands on one word. The second starts only when it is `true`. Outputs and conditions get their own lessons soon. `fetch-depth: 0` loads the whole history, because the checkout action normally loads a single commit, and a comparison needs two.

### Skipping on purpose

If the message of the last commit contains `[skip ci]`, GitHub does not start `push` and `pull_request` workflows for it. This suits a commit that corrects a text file. With required checks it blocks the merge, for the reason above.

### Exercise

Write the `on` section for a workflow that builds a release. It must run for tags such as `v2.4.0`, and it must also run as a trial for pull requests that change the file `Dockerfile` or something under `packaging/`. It must not run for normal pushes to branches.

### Solution

```yaml
on:
  push:
    tags: ["v[0-9]+.[0-9]+.[0-9]+"]
  pull_request:
    paths:
      - Dockerfile
      - "packaging/**"
```

Because `push` has only a `tags` filter, branch pushes do not match. The pattern uses `[0-9]+`, which means one or more digits. The step that publishes needs a condition, so that a pull request only builds.

### Key points

- `push` filters use the pushed branch, and `pull_request` filters use the target branch.
- A pull request run tests a temporary merge with the target branch, not your branch alone.
- Use `push` for `main` and `pull_request` for the rest to avoid double runs.
- A required check whose workflow is filtered out never reports, while a skipped job counts as passed.

### Questions

Question: Which commit does a workflow test when a pull request starts it?
Answer: A temporary merge commit of the pull request branch and the target branch, not the last commit of the branch itself. So the test shows whether the change works together with the current target. If there is a conflict, this commit cannot be made and the run does not start.

Question: A required check has a paths filter, and a pull request that changes only documentation cannot be merged. Why, and how do you fix it?
Answer: The filter stopped the whole workflow, so the check never reports and GitHub waits for it. I start the workflow for every pull request and put a condition on the expensive job. A skipped job reports as passed.

Question: Why do on push and on pull_request without filters often waste runs?
Answer: A push to a branch that has an open pull request matches both events, so the same commit is tested twice. Limiting push to the main branch leaves one run per change before the merge and one after it.

## Schedules, manual runs and other events
Not all work follows a code change. Dependencies age, reports are due each night, and sometimes a person wants a button. GitHub Actions has events for these cases too.

### Running on a schedule

`schedule` uses a **cron** line with five fields: minute, hour, day of the month, month and day of the week.

```yaml
on:
  schedule:
    - cron: "17 3 * * 1-5"
```

This runs at 03:17 from Monday to Friday, in UTC unless you say otherwise. A star means "every", `1-5` is a range, and `*/15` in the first field means every 15 minutes. Five things to know:

- The schedule is read from the file on the **default branch** only. On a feature branch it does nothing.
- The start can be delayed when GitHub is busy, most often at the full hour. Choose an odd minute, and never build something that needs an exact second.
- The shortest interval is five minutes.
- In a public repository, schedules are switched off after 60 days without activity.
- Nobody waits for the result, so let a failure send a message.

Good uses are a nightly run of slow tests, a check for outdated packages, and cleaning up old test systems.

### Running by hand

`workflow_dispatch` adds a "Run workflow" button to the Actions tab. It can ask for inputs:

```yaml
on:
  workflow_dispatch:
    inputs:
      environment:
        description: Where to deploy
        type: choice
        options: [staging, production]
        default: staging
      dry-run:
        description: Only show what would happen
        type: boolean
        default: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - env:
          TARGET: ${{ inputs.environment }}
          DRY_RUN: ${{ inputs.dry-run }}
        run: ./scripts/deploy.sh "$TARGET" "$DRY_RUN"
```

The types are `string`, `number`, `boolean`, `choice` and `environment`. The button appears only when the file is on the default branch. After that you can choose any branch to run. From the command line it is `gh workflow run deploy.yml -f environment=staging`.

### Events from other work

| Event | Starts when | Typical use |
|---|---|---|
| `release` with `types: [published]` | a release is published | upload packages |
| `issues`, `issue_comment` | something happens on an issue | labels, commands in comments |
| `workflow_run` | another workflow has finished | a second step with more rights |
| `repository_dispatch` | an outside system calls the API | start from another tool |
| `workflow_call` | another workflow calls this one | reuse, has its own lesson |
| `merge_group` | the merge queue tests a group | required checks with a queue |

Two traps hide in this table. `issue_comment` also runs for comments on pull requests, because GitHub treats a pull request as a kind of issue. And if you turn on a merge queue without `merge_group` in your workflow, the required checks never run for the queue, and nothing is merged.

### Runs that do not start other runs

Suppose a workflow makes a commit with the built-in token and pushes it. You might expect a new run for that push. None starts. GitHub blocks this on purpose, because a workflow could otherwise start itself forever. Events made with the built-in `GITHUB_TOKEN` start no workflows, with the exception of `workflow_dispatch` and `repository_dispatch`. If a chain is really needed, call the next workflow directly, or use the token of a GitHub App.

### Reading the event

GitHub stores the full description of the event as JSON. Its path is in the variable `GITHUB_EVENT_PATH`, and the same data is in the expression `github.event`. A script can read it with `jq`, which is installed on GitHub's runners. With a file that looks like an event, the command is this:

```bash
cat > event.json <<'END'
{"action": "opened", "pull_request": {"number": 57, "draft": false}}
END
python3 - <<'END'
import json

event = json.load(open("event.json"))
print(event["action"], event["pull_request"]["number"])
END
```

Output:
```text
opened 57
```

### Exercise

A team wants to run a load test every Sunday night, and also on request with a chosen number of users, 100 by default. The scheduled run has no inputs. Write `on` and the step so that both work.

### Solution

```yaml
on:
  schedule:
    - cron: "42 1 * * 0"
  workflow_dispatch:
    inputs:
      users:
        type: number
        default: 100
jobs:
  load:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - env:
          USERS: ${{ inputs.users || 100 }}
        run: ./scripts/load-test.sh "$USERS"
```

In a scheduled run `inputs.users` is empty, and `|| 100` supplies the value. Day 0 of the week is Sunday.

### Key points

- Schedules run from the default branch, in UTC by default, and may start late.
- `workflow_dispatch` gives a button with typed inputs.
- Events made with the built-in token do not start new runs, which prevents endless loops.
- With a merge queue, workflows for required checks need the `merge_group` event.

### Questions

Question: A scheduled workflow works when started by hand but never runs by itself. What are the possible reasons?
Answer: The file is not on the default branch, the cron line is in UTC and the person looks at the wrong hour, or the repository is public and had no activity for 60 days, so the schedule was switched off. A delay at busy times is also normal.

Question: A workflow pushes a version commit with GITHUB_TOKEN, and the test workflow does not start for it. Is this a bug?
Answer: No. Events created with the built-in token do not start new workflow runs, so that a workflow cannot trigger itself without end. If the tests must run, I call them in the same workflow or use a GitHub App token for the push.

Question: When do you use workflow_dispatch?
Answer: For work that a person starts, such as a deployment, a rollback, a load test or a repair job. The inputs are typed and can be limited to a list, which is safer than free text, and the run keeps a record of who started it.

## Jobs, needs and conditions
A workflow with one job is easy to read but slow, because everything runs in a row. Several jobs run at the same time, on separate machines. This lesson shows how to put them in order and how to decide which ones run.

### Jobs are parallel and separate

```yaml
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/lint.sh
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/test.sh
  deploy:
    needs: [lint, test]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/deploy.sh
```

`lint` and `test` start together. `deploy` waits for both because of `needs`. Each job has a **new machine**, so each checks out the code again, and a file that `test` makes does not exist in `deploy`. To move files you need artifacts, which come in the next chapter.

The jobs with their `needs` form a graph without circles. The run takes as long as the longest chain in this graph. Splitting work into jobs helps only when they can really run side by side, because each new job pays for starting a machine and installing tools.

### What happens after a failure

If a job fails, the jobs that need it are **skipped**, and so are the jobs that need those. Jobs that do not depend on it go on. You change this with status functions in `if`:

| Function | True when |
|---|---|
| `success()` | nothing before it failed or was cancelled, this is the default |
| `failure()` | something before it failed |
| `cancelled()` | the run was cancelled |
| `always()` | in every case, even after a cancel |

For a step, "before" means the earlier steps of the job. For a job, it means the jobs in its `needs` chain.

```yaml
steps:
  - uses: actions/checkout@v6
  - run: ./scripts/test.sh
  - name: Show the server log
    if: failure()
    run: cat server.log
  - name: Stop the test database
    if: always()
    run: ./scripts/stop-db.sh
```

GitHub adds `success()` by itself when your condition contains no status function. So `if: github.ref == 'refs/heads/main'` means "on main and nothing failed". As soon as you write `always()`, this protection is gone.

> Prefer `if: ${{ !cancelled() }}` to `always()` for long work. With `always()`, a step runs even after someone pressed "Cancel", so the run does not stop when you want it to.

### One job that collects the results

Branch rules can require checks by name. With many jobs, that list is hard to maintain. A common pattern is one last job that looks at all the others, and only that one is required:

```yaml
  all-green:
    needs: [lint, test]
    if: always()
    runs-on: ubuntu-latest
    steps:
      - env:
          RESULTS: ${{ join(needs.*.result, ' ') }}
        run: |
          echo "Results: $RESULTS"
          case "$RESULTS" in
            *failure*|*cancelled*) exit 1 ;;
          esac
```

Why `always()`? Without it, a failure in `test` would skip this job, and a skipped job counts as passed for a required check. The pull request could be merged with failed tests. This is a real mistake in many repositories. `needs.test.result` is one of `success`, `failure`, `cancelled` or `skipped`.

You can try the shell part alone:

```bash
check() {
  case "$1" in
    *failure*|*cancelled*) echo "$1 -> blocked" ;;
    *) echo "$1 -> can merge" ;;
  esac
}
check "success success"
check "success failure"
check "success skipped"
```

Output:
```text
success success -> can merge
success failure -> blocked
success skipped -> can merge
```

### Conditions on jobs and steps

A condition on a job decides before a machine is started, so it saves time. A condition on a step decides inside the running job. For "only on main" or "only when code changed", put it on the job.

### Exercise

You have the jobs `build`, `test` (needs `build`), `deploy` (needs `test`, only on `main`) and `notify`. The job `notify` must send a message when any of the other three failed, and stay silent otherwise. Write the head of `notify`.

### Solution

```yaml
  notify:
    needs: [build, test, deploy]
    if: failure()
    runs-on: ubuntu-latest
    steps:
      - run: echo "A job of this run has failed"
```

`failure()` looks at the whole chain, so it is true when `build` fails and the other two are skipped. If all jobs pass, or `deploy` is skipped because the branch is not `main`, nothing failed and `notify` is skipped.

### Key points

- Jobs run in parallel on separate machines unless `needs` orders them.
- When a job fails, jobs that need it are skipped.
- `always()`, `failure()` and `!cancelled()` replace the hidden `success()` in a condition.
- A collecting job for required checks needs `always()`, because a skipped job counts as passed.

### Questions

Question: How do you make one job wait for another, and what happens if the first one fails?
Answer: With needs, which takes one job id or a list. If a needed job fails or is skipped, the waiting job is skipped as well, unless its if uses a status function such as always() or failure().

Question: What is the danger of a required check that depends on other jobs without if: always()?
Answer: If one of those jobs fails, the dependent job is skipped, and GitHub treats a skipped job as passed for a required check. A pull request with failed tests can then be merged. The job must run always and look at the results itself.

Question: What is the difference between always() and !cancelled()?
Answer: Both run after a failure. always() also runs after the run was cancelled, which can keep a machine busy although someone wanted to stop it. !cancelled() respects the cancel. always() is right for cleaning up, such as removing a test system.

Question: Does splitting one job into five always make a workflow faster?
Answer: No. Each job starts a machine, checks out the code and installs tools again. It helps when the parts are long and independent. If they depend on each other or are short, the overhead makes the run slower.

## Contexts, expressions and variables
Workflows need values: the branch name, a version, the result of another job. GitHub supplies them in two worlds, and mixing the two up is the most common source of confusion. One world is **expressions**, which GitHub works out. The other is **environment variables**, which your shell reads.

### Expressions

Text between `${{` and `}}` is an expression. GitHub calculates it and puts the result into the file **before** the step starts. Expressions read from **contexts**, which are groups of values:

| Context | Contains | Example |
|---|---|---|
| `github` | the event, the repository, the commit | `github.ref_name` |
| `env` | variables set in the workflow | `env.PYTHON` |
| `vars` | settings from the repository | `vars.STAGING_URL` |
| `secrets` | secret values | `secrets.API_TOKEN` |
| `steps` | results of earlier steps in the job | `steps.meta.outputs.tag` |
| `needs` | results of the jobs that this one needs | `needs.build.result` |
| `matrix` | the values of this matrix copy | `matrix.os` |
| `inputs` | inputs of a manual or reused workflow | `inputs.environment` |
| `runner` | facts about the machine | `runner.os` |

Not every context exists everywhere. `runs-on` can read `matrix`, `needs`, `vars` and `inputs`, but not `env`. An `if` cannot read `secrets`.

### Operators and functions

You have `==`, `!=`, `<`, `>`, `&&`, `||`, `!` and brackets. Text stands in **single quotes**. Comparing text ignores upper and lower case. Useful functions are `contains`, `startsWith`, `endsWith`, `format`, `join`, `toJSON`, `fromJSON` and `hashFiles`.

```yaml
jobs:
  build:
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    env:
      CHANNEL: ${{ contains(github.ref_name, '-') && 'beta' || 'stable' }}
    steps:
      - run: echo "Channel is $CHANNEL"
```

`a && b || c` works like "if a then b else c". It has a trap: if `b` is empty, `0` or `false`, the result is `c`. In an `if` you may leave out the `${{ }}`, except when the condition starts with `!`, because YAML gives that sign another meaning.

### Environment variables

`env` sets variables for the whole workflow, for a job or for a step. The closest one wins. In a `run` step, read them like any shell variable:

```yaml
env:
  LOG_LEVEL: info
jobs:
  test:
    runs-on: ubuntu-latest
    env:
      LOG_LEVEL: debug
    steps:
      - run: echo "$LOG_LEVEL"
      - run: echo "$LOG_LEVEL"
        env:
          LOG_LEVEL: error
```

The first step prints `debug` and the second prints `error`. GitHub also sets many variables of its own:

| Variable | Meaning |
|---|---|
| `GITHUB_SHA` | the commit of the run |
| `GITHUB_REF_NAME` | the short branch or tag name |
| `GITHUB_REPOSITORY` | owner and name, such as `example-org/shop` |
| `GITHUB_WORKSPACE` | the folder of the checked out code |
| `GITHUB_RUN_NUMBER` | a counter for this workflow |
| `RUNNER_TEMP` | a folder that is emptied after the job |
| `CI` | always `true` |

### Why the difference matters

`echo "$TITLE"` hands a value to the shell as data. `echo "${{ github.event.pull_request.title }}"` pastes the text into the script, and the shell then reads it as **code**. If the title contains quotes or `$(...)`, the script breaks or runs a foreign command. So follow one rule everywhere: put expressions into `env`, and use quoted shell variables in `run`. The security chapter shows an attack that uses the unsafe form.

This also explains why an expression cannot see a variable that you just exported in the script. The expression was calculated before the script began.

### Seeing the values

When a condition does not do what you expect, print the context:

```yaml
- name: Show the event
  env:
    GITHUB_CONTEXT: ${{ toJSON(github) }}
  run: echo "$GITHUB_CONTEXT"
```

Remove the step afterwards. The log of a public repository can be read by everyone.

### Exercise

A step should run only when the pull request has the label `needs-db` and the pull request is not a draft. The labels are in `github.event.pull_request.labels`, a list of objects with a `name`. Write the condition.

### Solution

```yaml
- name: Database tests
  if: >
    contains(github.event.pull_request.labels.*.name, 'needs-db') &&
    github.event.pull_request.draft == false
  run: ./scripts/db-tests.sh
```

`labels.*.name` collects the names into a list, and `contains` looks for an exact item in it. With a list it compares whole items, while with text it looks for a part of the text.

### Key points

- Expressions in `${{ }}` are calculated by GitHub before the step starts, and shell variables are read while it runs.
- Contexts such as `github`, `steps`, `needs` and `matrix` supply the values.
- `env` can be set for workflow, job or step, and the closest one wins.
- Pass values through `env` and use quoted variables instead of pasting expressions into scripts.

### Questions

Question: What is the difference between ${{ env.NAME }} and $NAME in a run step?
Answer: The first is replaced by GitHub before the shell starts, so its text becomes part of the script. The second is read by the shell at run time. The shell form is safer, because the value stays data, and it also sees changes that were made during the script.

Question: How do you write an if-else as an expression, and what is the trap?
Answer: With condition && 'a' || 'b'. If the middle value is empty, 0 or false, the expression falls through to the last value even though the condition was true. So the middle value must be something that counts as true.

Question: Why does if: !cancelled() cause an error, and how do you write it?
Answer: In YAML an exclamation mark at the start marks a tag, so the parser does not read it as text. I write it in the expression form, if: ${{ !cancelled() }}, or in quotes.

Question: A condition on github.ref == 'main' is never true. Why?
Answer: github.ref holds the full name, such as refs/heads/main, or refs/pull/57/merge for a pull request. I compare with refs/heads/main or use github.ref_name, which holds the short name.
