---
title: First steps with CircleCI
level: basic
---

## Your first pipeline
Three people work on one project. On Friday they join their work, and nothing runs any more. Whose change was it? With **continuous integration**, every push is built and tested by a machine. A mistake is found within minutes, by the person who made it, while it is still small.

**CircleCI** is a hosted service for this. It watches your repository, and at each push it starts machines that run your commands. You describe the work in one file in the repository.

### Connecting a project

1. Sign up with your account of GitHub, GitLab or Bitbucket.
2. Choose the repository in the list of projects and press the button to set it up.
3. Add the file `.circleci/config.yml`. The web page can propose one that fits your language.
4. Push. The run appears in the dashboard, and a mark appears at the commit in your Git host.

### The smallest useful file

```yaml
version: 2.1
jobs:
  test:
    docker:
      - image: cimg/node:22.14
    steps:
      - checkout
      - run: npm ci
      - run:
          name: Run the tests
          command: npm test
workflows:
  main:
    jobs:
      - test
```

Read it from the inside to the outside:

- A **step** is one action. `checkout` fetches your code. `run` executes shell commands. A `run` can have a name, which you see in the dashboard.
- A **job** is a list of steps that run one after another in one fresh environment. `docker` says that this environment is a container, and `image` names it. The images that begin with `cimg/` are made by CircleCI for building. They contain Git and other common tools.
- A **workflow** says which jobs run and in which order.
- One push starts a **pipeline**, which contains the workflows.

`version: 2.1` is the version of the file format, not of your program. Always write 2.1.

### What happens at a push

```text
push -> pipeline #57 -> workflow "main" -> job "test" -> steps
                                             |
                                 start container, checkout,
                                 npm ci, npm test
```

If a step ends with an error, that is, with an exit code other than 0, the job stops there and is **failed**. The later steps are skipped. The workflow is then failed as well, and the Git host shows a red mark. In the dashboard you open the job, and it shows the output of the failed step.

### Fresh every time

Each job starts with an empty environment. No file from yesterday is there, and no program that you installed by hand. This is a strength: the result does not depend on the history of a machine. If a job works, it works because everything it needs is in the repository or in the image. It also explains the first surprise of many beginners: a file that one job makes is not there in the next job. A later lesson shows how to pass files on.

### YAML: small file, strict rules

The file is YAML. Levels are shown by spaces, never by tabs. A list item begins with a dash. The most common mistake is an attribute at the wrong level:

```yaml
steps:
  - run:
      name: Right
      command: npm test
  - run:
    name: Wrong, these lines stand too far to the left
    command: npm test
```

In the second item, `name` is a neighbor of `run` and not its content. Check the file before you push:

```bash
circleci config validate
```

`circleci` is a small command line program that you install once on your computer. It saves you from ten commits named "fix ci".

### Fix the versions

`cimg/node:22.14` names an exact version. If you wrote `cimg/node:latest`, the image could change overnight, and a build could fail without any change of yours. The same holds for packages: `npm ci` installs exactly what the lock file says.

### Exercise

Write a configuration for a Python project. It should install the packages from `requirements.txt` and run `pytest`. The image is `cimg/python:3.13`.

### Solution

```yaml
version: 2.1
jobs:
  test:
    docker:
      - image: cimg/python:3.13
    steps:
      - checkout
      - run: pip install -r requirements.txt
      - run: pytest
workflows:
  main:
    jobs: [test]
```

`jobs: [test]` is the short form of a list with one item. If pytest finds an error, it ends with an exit code other than 0, and the job fails.

### Key points

- Pipeline, workflow, job, step: from large to small.
- The file is `.circleci/config.yml`, with `version: 2.1`.
- Each job starts in a fresh environment.
- A step with an exit code other than 0 stops the job.

### Questions

Question: What is the difference between a workflow, a job and a step in CircleCI?
Answer: A step is one action, such as running a command. A job is a list of steps in one fresh environment. A workflow connects jobs and defines their order and conditions. A push starts a pipeline that contains the workflows.

Question: How does CircleCI know that a step has failed?
Answer: By the exit code of the command. Zero means success, everything else means failure. The job then stops, and later steps are skipped, apart from those that are marked to run always or on failure.

Question: A build job creates a file, and the next job cannot find it. Why?
Answer: Each job runs in its own fresh environment, often on another machine. Files are not shared by themselves. They must be passed on, for example with a workspace.

Question: Why should you not use the latest tag for the build image?
Answer: The image behind it changes without notice. A build can then fail, or behave differently, although nobody changed the code, and an old commit can no longer be built in the same way. A fixed version makes changes visible and deliberate.

## Executors: where a job runs
"It works on my machine" is a sentence about environments. In CircleCI you choose the environment for each job. The choice decides about speed, price and about what is possible at all.

### The kinds

| Executor | What you get | Choose it for |
|---|---|---|
| `docker` | one or more containers, starts within seconds | most builds and tests |
| `machine` | a complete virtual Linux machine | building images, networks, system programs |
| `macos` | a Mac with Xcode | apps for iPhone and Mac |
| Windows | a virtual Windows machine | .NET Framework, Windows programs |
| your own runner | a machine that you provide | special hardware, internal network |

An **executor** is the technical word for this environment.

```yaml
jobs:
  unit:
    docker:
      - image: cimg/python:3.13
    resource_class: medium
    steps: [checkout, run: pytest tests/unit]
  image:
    machine:
      image: ubuntu-2404:current
    resource_class: large
    steps: [checkout, run: docker build -t shop .]
```

`resource_class` is the size: how much processor and memory the job gets. For Docker, `small` has 1 processor and 2 GB, `medium` 2 and 4 GB, `large` 4 and 8 GB. Larger costs more per minute, but can be finished earlier. A later lesson does this calculation. The tag `current` in the name of the machine image is moved to a newer tested image from time to time. If a build must not change by itself, take a tag with a date.

### Several containers: services

Your tests need a database. With `docker` you can list more than one image:

```yaml
jobs:
  integration:
    docker:
      - image: cimg/python:3.13
        environment:
          DATABASE_URL: postgresql://shop@localhost:5432/shop_test
      - image: cimg/postgres:17.2
        environment:
          POSTGRES_USER: shop
          POSTGRES_DB: shop_test
          POSTGRES_HOST_AUTH_METHOD: trust
    steps:
      - checkout
      - run: pip install -r requirements.txt
      - run:
          name: Wait for the database
          command: |
            for attempt in $(seq 1 30); do
              nc -z localhost 5432 && exit 0
              sleep 1
            done
            echo "database did not start" && exit 1
      - run: pytest tests/integration
```

- The **first** image is the primary container. All steps run there.
- The others run beside it. All share one network, so the database is at `localhost`. This is different from Docker Compose, where you use the name of the service.
- The containers start at the same time, but the database needs some seconds until it accepts connections. Without the waiting step, tests fail sometimes, depending on luck. `nc -z` only tests whether the port is open.
- `trust` allows a login without a password. This is fine for a test database that lives for three minutes.

All containers of a job share its memory. If the tests are killed without a message, the sum may be too large for the class.

### Docker or machine?

Take `docker` until you have a reason. It starts faster and gives you a prepared environment. Reasons for `machine`:

- You need to mount folders into containers that you start yourself.
- You start several containers with Compose in your tests.
- You need rights on the kernel, for example for network settings.

With `docker` you can build images too, with the step `setup_remote_docker`. A lesson of its own covers this.

### Image or installation?

If each job begins with three minutes of `apt-get install`, build an image of your own with these programs, and use it. Begin with a `cimg` image, because the tools that CircleCI needs are in it:

```dockerfile
FROM cimg/python:3.13
USER root
RUN apt-get update \
  && apt-get install -y --no-install-recommends graphviz \
  && rm -rf /var/lib/apt/lists/*
USER circleci
```

Give it a version, and build it anew every month because of security updates.

> Images from Docker Hub can be limited in the number of downloads without a login. For private images and for higher limits, add `auth` with a user name and a password from variables to the image.

### Exercise

Choose the executor for each: (a) lint of a JavaScript project, (b) tests that start five services with `docker compose`, (c) an app for the iPhone, (d) a deployment into a network that cannot be reached from the internet.

### Solution

(a) `docker` with a small class, because it needs little and starts fast. (b) `machine`, because Compose with folders and ports works there as on your own computer. (c) `macos`, since Xcode runs only there. (d) A runner of your own inside this network, because the machines of CircleCI cannot get in.

### Key points

- `docker` is the normal choice, `machine` gives a complete system.
- Steps run in the first container; the others are services at `localhost`.
- Wait actively for a service, because started does not mean ready.
- `resource_class` sets processor and memory for all containers together.

### Questions

Question: When do you choose the machine executor instead of docker?
Answer: When I need a complete system: mounting folders into my own containers, Docker Compose in tests, kernel rights or special network settings. For normal builds and tests, docker is right because it starts faster and has prepared images.

Question: Integration tests with a database fail at random. What is your first idea?
Answer: The database container is started but not yet ready when the tests begin. I add a step that checks the port or a query in a loop with a time limit. If failures remain, I look at memory and at tests that share data.

Question: Under which host name does a test reach a second container in the same job?
Answer: Under localhost, because all containers of a job share one network. So two services must not use the same port. In Docker Compose it is different: there you use the name of the service.

Question: What does resource_class do?
Answer: It sets how many processors and how much memory the job gets. The price per minute depends on it. A class that is too small makes the job slow or ends it for lack of memory, and one that is too large costs money without an effect.

## Workflows: order, branches and approvals
Your project has grown. Lint takes one minute, tests five, the build three, and then there is the deployment, which may only happen from `main` and only when a person agrees. A workflow puts this into order.

### At the same time or one after the other

Jobs start at the same time, unless you say otherwise. With `requires` a job waits for others:

```yaml
workflows:
  main:
    jobs:
      - lint
      - test
      - build:
          requires: [lint, test]
      - deploy:
          requires: [build]
```

`lint` and `test` run in parallel. `build` starts when **both** have succeeded. If one fails, `build` does not start. The total time is the longest chain:

```python
MINUTES = {"lint": 1, "test": 5, "build": 3, "deploy": 2}


def finish(job, requires):
    waits = [finish(name, requires) for name in requires.get(job, [])]
    return max(waits, default=0) + MINUTES[job]


chain = {"test": ["lint"], "build": ["test"], "deploy": ["build"]}
parallel = {"build": ["lint", "test"], "deploy": ["build"]}
early = {"deploy": ["lint", "test", "build"]}
for name, plan in (("chain", chain), ("parallel", parallel), ("early", early)):
    print(name, finish("deploy", plan), "minutes")
```

Output:
```text
chain 11 minutes
parallel 10 minutes
early 7 minutes
```

The last plan lets the build run together with the tests, and only the deployment waits for everything. If a test fails, the build was done for nothing. That is a small price for four saved minutes in every good run. So connect two jobs only if one really needs the result or the permission of the other.

### Only some branches

```yaml
      - deploy:
          requires: [build]
          filters:
            branches:
              only: main
```

`only` and `ignore` take names, lists or patterns between slashes, such as `/release-.*/`. The pattern must fit the whole name.

If a job is filtered out, all jobs that require it are left out too. They do not wait, they never appear.

### Tags need a filter everywhere

For a Git tag such as `v2.1.0`, CircleCI starts no job without an explicit filter. And the filter must stand on **every** job of the chain:

```yaml
      - test:
          filters: &version_tags
            tags: { only: /v.*/ }
      - release:
          requires: [test]
          filters:
            <<: *version_tags
            branches: { ignore: /.*/ }
```

`&version_tags` gives a piece of YAML a name, and `<<: *version_tags` inserts it again. The last line says: never for a branch, so only for tags. If you forget the filter on `test`, the job `release` waits for a job that does not exist for tags, and nothing happens. This is a favorite question in interviews.

### Waiting for a person

```yaml
      - ask-for-production:
          type: approval
          requires: [build]
          filters: { branches: { only: main } }
      - deploy:
          requires: [ask-for-production]
          filters: { branches: { only: main } }
```

A job of the type `approval` runs nothing. It stops the way until somebody presses the button in the dashboard. In this time no machine is busy, so waiting costs nothing. By itself, everybody with write access to the project can press it. If only certain people may do so, protect the secrets of the next job with a restricted context, which you will meet in the lesson on secrets.

### After a failure

Sometimes a job should run exactly when another has failed, for example to clean up a test environment:

```yaml
      - clean-up:
          requires:
            - integration: [success, failed, canceled]
```

Without a list, `requires` means success. With a list, you name the results that you accept.

### Starting again

In the dashboard, a failed workflow can be started "from failed". Then only the failed jobs and those after them run, with the same commit. Use this for a broken network connection. If a test fails and is green at the second try, it is not repaired. It is unreliable, and you have to look at it.

### Exercise

Write a workflow with the jobs `test`, `build` and `publish`. `test` and `build` run for every branch at the same time. `publish` runs only for tags such as `v1.4.0`, after both.

### Solution

```yaml
workflows:
  main:
    jobs:
      - test: &all_and_tags
          filters:
            tags: { only: /.*/ }
      - build: *all_and_tags
      - publish:
          requires: [test, build]
          filters:
            tags: { only: /v\d+\.\d+\.\d+/ }
            branches: { ignore: /.*/ }
```

`test` and `build` have a filter for tags, which adds tags to all branches. Without it they would not run for a tag, and `publish` would never start.

### Key points

- Without `requires`, jobs run at the same time.
- The longest chain decides the total time.
- For tags, every job in the chain needs a tag filter.
- An approval job waits without costing machine time.

### Questions

Question: Lint and tests do not depend on each other. Why should the test job not require lint?
Answer: They can run at the same time, and the result is there earlier. A requires line would make each run longer by the time of lint. Only the build or deployment should wait for both.

Question: You push the tag v1.2.0, and the release job does not start. What is wrong?
Answer: By default, jobs do not run for tags. The release job has a tag filter, but probably the jobs it requires do not. The filter must be on every job in the chain. I also check whether the pattern fits the whole name of the tag.

Question: How do you make sure that a person agrees before production?
Answer: With a job of the type approval between build and deployment. The workflow stops there until somebody confirms. To limit who can do it, the deployment job uses a context that is restricted to a security group.

Question: What happens to dependent jobs when a job is excluded by a branch filter?
Answer: They are not created either, because their requirement can never be fulfilled. The workflow simply contains only the jobs before. So the filter of the last job should fit the filters of the jobs it waits for.

## Steps, shell and environment variables
Ninety percent of a CircleCI file is shell. Whoever knows how these commands run avoids the strangest mistakes: a variable that is empty in the next step, or a test failure that nobody sees.

### Each run is a new shell

```yaml
steps:
  - run: export VERSION=1.4.0
  - run: echo "Version is $VERSION"
```

The second step prints an empty version. Each `run` starts a new shell process. Variables, `cd` and functions from the earlier one are gone. Files remain, because the environment is the same.

To pass a variable on, write it into the file whose path is in `BASH_ENV`. CircleCI reads this file at the start of each step:

```yaml
steps:
  - checkout
  - run: echo "export VERSION=$(cat VERSION)" >> "$BASH_ENV"
  - run: echo "Version is $VERSION"
```

You can try the principle on your own computer:

```bash
export BASH_ENV="$(mktemp)"
bash -c 'export LOST=yes'
bash -c 'echo "export KEPT=yes" >> "$BASH_ENV"'
bash -c 'echo "LOST=${LOST:-empty} KEPT=${KEPT:-empty}"'
rm "$BASH_ENV"
```

Output:
```text
LOST=empty KEPT=yes
```

### Errors and pipes

CircleCI runs commands with `bash -eo pipefail` on Linux. `-e` ends the shell at the first failed command. `pipefail` makes a chain such as `npm test | tee log.txt` fail if any part fails. If you write your own scripts and call them, these settings do **not** apply inside. So begin each script with `set -euo pipefail`.

```bash
bash -c 'false | cat; echo "without pipefail: goes on"'
bash -eo pipefail -c 'false | cat; echo "never printed"' || echo "with pipefail: stops"
```

Output:
```text
without pipefail: goes on
with pipefail: stops
```

### Attributes of a run step

| Attribute | Use |
|---|---|
| `name` | text in the dashboard |
| `command` | the commands; `\|` allows several lines |
| `working_directory` | the folder |
| `environment` | variables only for this step |
| `when` | `on_success`, `on_fail` or `always` |
| `background: true` | starts a server and goes on with the next step |
| `no_output_timeout` | how long a step may be silent, 10 minutes by default |

`when: always` is for things that you need most after a failure, such as storing logs:

```yaml
  - run:
      name: Collect the logs
      when: always
      command: cp -r logs /tmp/logs
  - store_artifacts:
      path: /tmp/logs
```

### Where variables come from

Several places can set the same variable. The nearest one wins, from strong to weak:

1. `export` inside the command
2. `environment` of the step
3. `environment` of the job
4. `environment` of the image
5. a context
6. the settings of the project
7. the variables that CircleCI sets

Some useful built-in ones: `CIRCLE_BRANCH`, `CIRCLE_TAG`, `CIRCLE_SHA1` with the full commit hash, `CIRCLE_BUILD_NUM`, `CIRCLE_PULL_REQUEST`, and `CIRCLE_PROJECT_REPONAME`.

In `environment`, the text is taken as it is. `PATH: $HOME/bin:$PATH` does not work there, because no shell reads it. Set such values with `BASH_ENV` in a step.

### Shell variable or pipeline value?

There is a second kind: **pipeline values**, written `<< pipeline.git.branch >>`. They are filled in when the file is read, before any job starts. So you can use them in places where no shell runs, such as conditions or cache keys. A shell variable like `$CIRCLE_BRANCH` exists only inside a running step.

> Be careful with values from outside, such as the name of a branch. A branch can be called `x;curl example.com`. If you insert `<< pipeline.git.branch >>` directly into a command, this text becomes a part of the command. Pass it in by `environment` and use it as `"$BRANCH"` in quotes.

### Exercise

This job is green, although the tests fail. Find the reasons.

```yaml
- run:
    command: |
      ./scripts/test.sh
      echo "tests finished"
```

```bash
#!/bin/bash
npm test | tee /tmp/test.log
echo "log written"
```

### Solution

The script starts with its own `bash`, so it does not have the strict settings. The pipe returns the exit code of `tee`, which is 0. And even without the pipe, the last command `echo` would decide the result. Write `set -euo pipefail` in the second line of the script. Then the script ends with an error, and the `-e` of the step stops the job before "tests finished".

### Key points

- Each `run` is a new shell; pass variables on with `BASH_ENV`.
- The strict shell settings do not apply inside your own scripts.
- `when: always` collects logs after a failure too.
- Pipeline values are filled in before the job, shell variables during it.

### Questions

Question: You export a variable in one run step, and it is empty in the next. Why, and what do you do?
Answer: Each run step is a new shell process, so exports end with it. I append the export line to the file in BASH_ENV, which is read at the start of each step. For a fixed value I would use environment at the job.

Question: A script calls npm test with a pipe to tee, and the job is green in spite of failed tests. Explain.
Answer: Without pipefail, a pipe has the exit code of its last command, here tee. CircleCI sets pipefail for commands in the configuration but not inside a script that starts its own bash. I add set -euo pipefail to the script.

Question: What is the difference between $CIRCLE_BRANCH and << pipeline.git.branch >>?
Answer: The first is an environment variable that the shell reads while the step runs. The second is filled in when the configuration is processed, before any job starts, so it can also be used in conditions and parameters. Inserting it directly into a command is risky, because the name comes from outside.

Question: How do you get log files from a job that failed?
Answer: With a step that has when: always, followed by store_artifacts. Without this setting, later run steps are skipped after an error. The files can then be downloaded from the page of the job.
