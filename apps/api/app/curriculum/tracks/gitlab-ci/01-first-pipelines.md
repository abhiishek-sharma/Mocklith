---
title: First pipelines
level: basic
---

## What GitLab CI/CD does and your first pipeline
You change a line, and something far away breaks. If a person must remember to run the tests, sooner or later nobody does. **Continuous integration** means that a machine builds and tests every change. **Continuous delivery** means that the same machine also prepares or performs the release. GitLab has this built in. You add one file to your repository.

### The file

Create `.gitlab-ci.yml` in the root of the repository:

```yaml
stages:
  - test
  - build

unit-tests:
  stage: test
  image: python:3.13-slim
  script:
    - pip install -r requirements.txt
    - pytest

package:
  stage: build
  image: python:3.13-slim
  script:
    - pip install build
    - python -m build
```

- `stages` lists the phases in their order.
- `unit-tests` and `package` are **jobs**. You choose their names.
- `stage` says to which phase a job belongs.
- `image` names the container image in which the job runs.
- `script` lists the shell commands. This is the only part that a normal job must have.

Push the file. GitLab reads it and starts a **pipeline**. Open "Build", "Pipelines" in the project. You see the stages as columns and the jobs as buttons. A click on a job shows its log.

### How a pipeline runs

Jobs of the **same stage** run at the same time, if enough machines are free. The **next stage** begins when all jobs of the stage before it have passed. If a job fails, the later stages do not start, and the pipeline is red.

If you leave out `stages`, GitLab uses `build`, `test` and `deploy`. A job without `stage` belongs to `test`. There are also two special stages, `.pre` at the very beginning and `.post` at the very end.

Who runs the commands? A program called **GitLab Runner**. It asks GitLab for work, starts a container from the image, fetches your code into it, and runs the script. On the hosted version of GitLab, runners are ready for you. The third lesson explains them.

### Success and failure

GitLab looks at the **exit code** of each command. Zero is success, and any other number ends the job as failed. The next commands of the script are then not run:

```bash
job() {
  set -e
  echo "installing"
  test -f requirements.txt
  echo "testing"
}

(job)
echo "exit code: $?"
```

Output:
```text
installing
exit code: 1
```

The file does not exist in this small example, so `test` returns 1 and "testing" never appears. A real job behaves in the same way.

### Every job starts fresh

Each job gets a new container with a new copy of the code. The packages that `unit-tests` installed do not exist in `package`. This is why both install what they need. It seems wasteful, but it has a great advantage: a job depends only on what the file says, and not on what ran before. For files that must travel there are artifacts, and for speed there is a cache.

### YAML mistakes

The file is YAML. Indent with spaces and never with tabs. A frequent trap is a colon followed by a space inside a command, because YAML then sees a key and a value:

```yaml
notify:
  script:
    - 'echo "Result: good"'
```

The single quotes around the whole line solve it. GitLab has a **pipeline editor** under "Build". It checks the file while you type and shows the jobs as a picture. Use it before you push.

If you do not want a pipeline for a commit, write `[skip ci]` into its message, or push with `git push -o ci.skip`.

### Exercise

Add a job `lint` that runs `ruff check .` at the same time as the tests, and a job `goodbye` that prints a text at the very end. Then say what happens if `lint` fails.

### Solution

```yaml
lint:
  stage: test
  image: python:3.13-slim
  script:
    - pip install ruff
    - ruff check .

goodbye:
  stage: .post
  script:
    - echo "The pipeline is finished"
```

`lint` is in the stage `test`, so it runs beside `unit-tests`. If it fails, `unit-tests` still runs to its end, but `package` and `goodbye` do not start, because the default condition of a job is that everything before it succeeded.

### Key points

- `.gitlab-ci.yml` describes the pipeline, with stages and jobs.
- Jobs in one stage run in parallel, and the next stage waits for all of them.
- A command with an exit code other than zero fails the job.
- Each job starts in a new environment with a fresh copy of the code.

### Questions

Question: Explain pipeline, stage and job in GitLab.
Answer: A pipeline is one run of the whole process for a commit. It is divided into stages, which run one after another. A stage contains jobs, which run in parallel and hold the commands. If a job fails, the following stages do not start.

Question: Two jobs are in the stage test and one is in build. What happens if one test job fails?
Answer: The other test job still runs to its end, because both started together. The build job does not start, and the pipeline counts as failed. If the failed job has allow_failure set to true, the pipeline goes on with a warning.

Question: A package installed in one job is missing in the next. Why?
Answer: Every job runs in its own fresh container. Only the code from the repository is there. The second job must install it again, get it from a cache, or use an image that already contains it.

Question: Which stage does a job without a stage keyword belong to?
Answer: To the stage test. If the file defines its own list of stages without test, GitLab reports an error, so it is better to name the stage always.

## Jobs, scripts and images in detail
Most of your file consists of jobs. A few keywords make them short, clear and quick to understand when they fail.

### Three places for commands

```yaml
default:
  image: node:24-slim
  before_script:
    - node --version
    - npm ci

unit:
  stage: test
  script:
    - npm test
  after_script:
    - cat logs/debug.log || true

docs:
  stage: test
  before_script: []
  script:
    - ./scripts/check-links.sh
```

`before_script` runs before `script`. Both are joined into **one** shell, so a variable that you set in the first is visible in the second. `after_script` runs afterwards in a **new** shell, also when the script failed. It cannot see variables of the script, and its own failures do not change the result of the job. Use it for logs and clean-up.

`default` sets values for all jobs. A job that writes the same key replaces the value completely. `docs` needs no packages, so its empty list removes the common `before_script`.

### Choosing the image

Name a version: `node:24-slim` and not `node`, which means `latest`. Otherwise the same commit can pass today and fail tomorrow. For a job with several tools, build your own image once and store it in the registry of the project. Installing five packages in each job costs minutes every day.

An image must contain a shell. Some small images for programs start a tool directly. For them, clear the entry point:

```yaml
scan:
  image:
    name: registry.example.com/tools/scanner:2.1
    entrypoint: [""]
  script:
    - scanner --path .
```

### Long commands and readable logs

Use `|` for a block of several lines:

```yaml
release-notes:
  script:
    - |
      if [ -f CHANGES.md ]; then
        head -n 20 CHANGES.md
      else
        echo "No change log found"
        exit 1
      fi
```

If a block grows beyond ten lines, put it into a script in the repository. Then you can run and test it on your own computer.

A pipe hides failures: in `npm test | tee test.log`, only the result of `tee` counts. Images with bash get the option `pipefail` set by the runner, but many small images have only `sh`. Do not depend on it. Write the output to a file first, or set the option yourself.

### Allowing and repeating failures

| Keyword | Effect |
|---|---|
| `allow_failure: true` | the job may fail, and the pipeline shows a warning |
| `allow_failure: { exit_codes: [42] }` | only this exit code is allowed |
| `retry: 2` | run again up to two times after a failure |
| `timeout: 15 minutes` | stops a job that hangs |
| `interruptible: true` | the job may be cancelled when a newer commit arrives |
| `when: manual` | the job waits for a click |
| `when: on_failure` | runs only if an earlier job failed |

Limit `retry` to problems of the system. Otherwise it hides tests that fail at random:

```yaml
integration:
  script: ./scripts/integration.sh
  timeout: 20 minutes
  retry:
    max: 2
    when:
      - runner_system_failure
      - stuck_or_timeout_failure
```

### Getting the code

Before the script, the runner fetches your commit. By default it takes only the newest commits, which is called a shallow clone. Tools that need the whole history, for example to calculate a version from tags, then fail. Give this job all of it with a variable:

```yaml
version:
  variables:
    GIT_DEPTH: "0"
  script:
    - git describe --tags
```

A job that needs no code at all, such as a deployment of a finished image, can set `GIT_STRATEGY: none` and starts faster.

### Hidden jobs

A job whose name begins with a dot is not run. `.old-tests:` is a quick way to turn a job off, and such jobs also serve as templates, which a later lesson shows.

### Exercise

A job has `before_script: [export API_URL=http://localhost:3000]`, runs the tests in `script`, and sends the result in `after_script` with `./report.sh "$API_URL"`. The report gets an empty address. Explain, and repair it.

### Solution

```yaml
test:
  variables:
    API_URL: http://localhost:3000
  script:
    - npm test
  after_script:
    - ./report.sh "$API_URL"
```

`after_script` runs in a new shell, so exported variables are gone. A value under `variables` belongs to the job, and all three parts see it.

### Key points

- `before_script` and `script` share one shell, and `after_script` has its own.
- `default` sets values for all jobs, and a job replaces them completely.
- Use fixed image versions and your own image for many tools.
- Set `timeout`, and use `retry` only for problems of the system.

### Questions

Question: What is the difference between before_script and after_script?
Answer: before_script is joined with script in one shell, so a failure there fails the job, and variables stay visible. after_script runs in a separate shell, also after a failure, and does not influence the result. It is used for logs and clean-up.

Question: A tool that reads Git tags works locally but finds none in the pipeline. Why?
Answer: The runner makes a shallow clone with only the newest commits. I set GIT_DEPTH to 0 for this job so that the whole history and the tags are fetched.

Question: When do you use allow_failure?
Answer: For checks that inform but should not block yet, such as a new scanner, or for a specific exit code that means "nothing to do". For real tests it hides failures, because people stop looking at warnings.

Question: Why is image: node a bad choice?
Answer: Without a tag it means latest, which changes over time. The same commit could then behave differently from one day to the next. A fixed version makes builds repeatable, and changes happen on purpose.

## Runners and executors
GitLab itself does not run a single command of your pipeline. It stores the jobs, and a **runner** fetches them. Many riddles, such as "why does my job wait?" or "why is an old file here?", are questions about the runner.

### How it works

A runner is a small program on some machine. Every few seconds it asks GitLab over HTTPS: "Do you have a job for me?" The connection always goes out from the runner, so no port has to be open. It gets a job, runs it, and sends the log and the result back.

There are three kinds by reach:

- **Instance runners** serve all projects of the GitLab installation. The hosted GitLab offers these.
- **Group runners** serve the projects of a group.
- **Project runners** serve chosen projects, for example a machine with special hardware.

### Executors

The **executor** decides in what environment the script runs:

| Executor | Runs the job | Separate jobs? | Use |
|---|---|---|---|
| Docker | in a new container from `image` | yes | the usual choice |
| Kubernetes | in a new pod | yes | clusters, many jobs |
| Shell | directly on the machine | no | special devices, simple trials |
| Autoscaling | on machines that are created when needed | yes | changing load in a cloud |

With the **shell** executor, `image` is ignored. The commands use what is installed on the machine, and files or processes of one job can disturb the next. If a pipeline says "docker: command not found" or uses a wrong version although `image` is right, it often runs on a shell runner.

### Tags bring jobs and runners together

A runner can have **tags**, and a job can ask for them:

```yaml
gpu-tests:
  image: python:3.13
  tags:
    - gpu
    - linux
  script:
    - python run_gpu_tests.py
```

The runner must have **all** the tags of the job. A runner takes jobs without tags only if "Run untagged jobs" is turned on for it. The rule in a few lines:

```python
runners = {
    "shared": {"tags": {"linux"}, "untagged": True},
    "gpu-box": {"tags": {"linux", "gpu"}, "untagged": False},
}


def can_run(job_tags):
    found = []
    for name, runner in runners.items():
        if not job_tags and runner["untagged"]:
            found.append(name)
        elif job_tags and job_tags <= runner["tags"]:
            found.append(name)
    return found or "stuck"


print(can_run(set()))
print(can_run({"linux"}))
print(can_run({"gpu", "linux"}))
print(can_run({"gpu", "windows"}))
```

Output:
```text
['shared']
['shared', 'gpu-box']
['gpu-box']
stuck
```

These tags have nothing to do with Git tags. The equal name is an accident.

### When a job is pending

`pending` means that no runner has taken the job. GitLab writes "This job is stuck" if none fits. Check in this order:

1. Do the tags match a runner that is online? Look at Settings, CI/CD, "Runners".
2. Is the runner allowed for this project? A **protected** runner takes only jobs of protected branches and tags.
3. Are all runners busy? Each has a limit of parallel jobs.
4. On a hosted plan: are the compute minutes used up?

### Installing one of your own

```bash
sudo gitlab-runner register \
  --url https://gitlab.example.com \
  --token "$RUNNER_TOKEN" \
  --executor docker \
  --docker-image alpine:3.22
```

You first create the runner in the web page. There you set its tags and get the token. The settings land in `/etc/gitlab-runner/config.toml`. Two values matter at the beginning: `concurrent` at the top is the number of jobs on this machine in total, and `limit` is the number for one entry.

Reasons for your own runner are access to a private network, special hardware, more speed, or rules about where code may be processed. The price is your work: updates, disk space and security.

### Exercise

A team has a runner with the tags `docker` and `deploy`, which is protected and does not take untagged jobs. The job below stays pending on the branch `feature/search`. Name two reasons, and repair the job.

```yaml
test:
  tags: [docker, test]
  script: ./test.sh
```

### Solution

First, the runner has no tag `test`, and all tags of the job must be there. Second, the runner is protected, and `feature/search` is not a protected branch. Changing the tags alone would not help. Tests of normal branches need another runner that is not protected. The deploy runner should stay as it is, because it has access to production. With the instance runner of the installation, the job needs no `tags` at all.

### Key points

- GitLab stores jobs, and runners fetch and run them over an outgoing connection.
- The Docker executor gives each job a new container, and the shell executor does not separate jobs.
- A runner must have all the tags of a job.
- Protected runners take only jobs from protected branches and tags.

### Questions

Question: What is a GitLab Runner, and what is an executor?
Answer: The runner is the program that asks GitLab for jobs and runs them. The executor is the way in which it does that, for example in a Docker container, in a Kubernetes pod or directly in the shell of the machine.

Question: A job stays in the state pending. What do you check?
Answer: Whether an online runner is available for the project and has all tags of the job, whether the runner is protected while the branch is not, whether it takes untagged jobs, and whether all runners are busy or the minutes are used up.

Question: Why is the Docker executor better than the shell executor for most teams?
Answer: Each job starts in a clean container from a named image, so jobs do not influence each other and the tools are described in the repository. With the shell executor, files, processes and tool versions remain on the machine, and jobs can read each other's data.

## Variables and where they come from
The same job builds version 1 and version 2, and runs on test and on production. Everything that changes comes from **variables**. GitLab has many sources for them, and knowing which one wins saves hours.

### Variables that GitLab sets

| Variable | Content |
|---|---|
| `CI_COMMIT_SHA`, `CI_COMMIT_SHORT_SHA` | the commit, full or shortened |
| `CI_COMMIT_BRANCH` | the branch, empty for tags and merge requests |
| `CI_COMMIT_TAG` | the tag, only in tag pipelines |
| `CI_COMMIT_REF_SLUG` | branch or tag in a form that fits into an address |
| `CI_DEFAULT_BRANCH` | usually `main` |
| `CI_PIPELINE_SOURCE` | why the pipeline started, such as `push` |
| `CI_MERGE_REQUEST_IID` | number of the merge request |
| `CI_PROJECT_DIR` | folder of the code in the job |
| `CI_REGISTRY_IMAGE` | address of the project's image registry |
| `CI_JOB_TOKEN` | a short-lived token of this job |

The word "empty" in the second row causes trouble. In a merge request pipeline `CI_COMMIT_BRANCH` does not exist. Use `CI_MERGE_REQUEST_SOURCE_BRANCH_NAME` or `CI_COMMIT_REF_NAME` there.

`CI_COMMIT_REF_SLUG` turns a branch name into small letters and hyphens, at most 63 characters, so that it can be part of a host name. The idea:

```python
import re


def slug(name):
    text = re.sub(r"[^a-z0-9]", "-", name.lower())
    return text[:63].strip("-")


print(slug("feature/Search_V2"))
```

Output:
```text
feature-search-v2
```

### Your own variables in the file

```yaml
variables:
  APP_NAME: shop
  LOG_LEVEL: info

test:
  variables:
    LOG_LEVEL: debug
  script:
    - echo "$APP_NAME runs with $LOG_LEVEL"
```

The job prints `shop runs with debug`, because the value in the job is closer than the global one. All values are text. Put numbers and `true` in quotes, so that YAML does not change them.

### Variables in the settings

Under Settings, CI/CD, "Variables" you store values that do not belong into the repository, such as passwords. A project has its own, and it also gets those of its groups. Each has options:

- **Protected**: only pipelines of protected branches and tags get it. Use this for everything that touches production.
- **Masked**: the value is replaced by `[MASKED]` in logs. The value must follow some rules, for example a minimum length and no spaces.
- **Masked and hidden**: in addition, nobody can read it in the settings afterwards.
- **File**: GitLab writes the value into a temporary file, and the variable holds the path. This suits certificates and configuration files.
- **Environment scope**: the value applies only to jobs of one environment, so `DATABASE_URL` can differ between `staging` and `production`.

> A missing variable gives no error, only an empty text. The usual reason: it is protected, and your branch is not. The job then fails with "login failed", and people search for a wrong password.

### Which one wins

If a name exists in several places, this is the order, from strong to weak:

1. values that a person or an API call gives when starting the pipeline
2. project settings
3. group settings
4. instance settings
5. values that another job passed on
6. `variables` in the job
7. global `variables` in the file
8. the predefined ones

Notice that the **settings beat the file**. If you change `LOG_LEVEL` in the YAML and nothing happens, somebody has set it in the project or group.

### Asking before a manual start

A global variable with a `description` appears in the form "New pipeline":

```yaml
variables:
  DEPLOY_TARGET:
    value: staging
    options: [staging, production]
    description: Where should this pipeline deploy?
```

With `options` it becomes a list, which prevents spelling mistakes.

### Passing a value to later jobs

An `export` ends with the job. To pass a value on, write it to a file and declare it as a **dotenv report**:

```yaml
version:
  stage: build
  script:
    - echo "VERSION=2.4.$CI_PIPELINE_IID" >> build.env
  artifacts:
    reports:
      dotenv: build.env

publish:
  stage: deploy
  script:
    - echo "Publishing $VERSION"
```

`CI_PIPELINE_IID` is a counter of the pipelines in this project. Jobs in later stages get `VERSION` as a normal variable.

### Exercise

In the file stands `variables: { REGION: eu-west-1 }`, and in the project settings `REGION` is `us-east-1`. A person starts a pipeline by hand and enters `ap-south-1`. Which value does a job see in this pipeline, and which one in the next pipeline after a push?

### Solution

In the manual pipeline `ap-south-1`, because values given at the start are the strongest. After a push `us-east-1`, because the project settings beat the file. To let the file decide, remove the variable from the settings.

### Key points

- GitLab sets variables such as `CI_COMMIT_SHA` and `CI_PIPELINE_SOURCE` for every job.
- Settings of project and group beat the values in the YAML file.
- Protected variables reach only protected branches, and a missing variable is just empty.
- A dotenv report passes values to later jobs.

### Questions

Question: You change a variable in .gitlab-ci.yml, but the job still uses the old value. Why?
Answer: A variable with the same name is defined in the project, group or instance settings, and those have a higher priority than the file. I remove it there or change it there.

Question: A deployment works on main and fails on a feature branch with an empty password. Why?
Answer: The variable is protected, so only pipelines of protected branches and tags receive it. That is intended. Feature branches should use other credentials with fewer rights for a test system.

Question: How do you pass a calculated version number to a later job?
Answer: The first job writes NAME=value into a file and declares it under artifacts, reports, dotenv. Jobs in later stages, or jobs that need the first one, get it as an environment variable.

Question: What do masked and protected mean for a variable?
Answer: Masked hides the value in job logs when it appears in its exact form. Protected limits it to pipelines of protected branches and tags. Masking helps against accidents, while protection controls who can use the value.
