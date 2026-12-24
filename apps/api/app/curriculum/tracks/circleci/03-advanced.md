---
title: Large pipelines in production
level: advanced
---

## Conditions, parameters and dynamic configuration
A repository contains an API, a website and a shared library. Somebody corrects a word on the website, and all 40 jobs run for 25 minutes. Or you want a nightly run with long tests that nobody needs at a push. For this the configuration must be able to decide.

### Pipeline parameters and conditions

```yaml
version: 2.1
parameters:
  nightly:
    type: boolean
    default: false
workflows:
  check:
    unless: << pipeline.parameters.nightly >>
    jobs: [lint, test]
  long-tests:
    when: << pipeline.parameters.nightly >>
    jobs: [load-test, browser-test]
```

A **pipeline parameter** is a value for the whole pipeline. `when` runs a workflow only if the condition is true, `unless` only if it is false. A push uses the default, so `check` runs. A **schedule**, which you create in the project settings, starts the pipeline every night with `nightly: true`. You can also start it by the API:

```bash
curl -X POST -H "Circle-Token: $CIRCLE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"branch": "main", "parameters": {"nightly": true}}' \
  "https://circleci.com/api/v2/project/gh/example-org/shop/pipeline"
```

Conditions can be combined with `and`, `or`, `not`, `equal` and `matches`:

```yaml
  release:
    when:
      and:
        - equal: [main, << pipeline.git.branch >>]
        - not: << pipeline.parameters.nightly >>
```

Inside a job there is the step type `when` with a condition and a list of steps. Do not confuse it with the attribute `when: always` of a `run` step. The first is decided **before** the start, the second during the run. So a step condition cannot react to a result from an earlier step. For this use shell, or end a job early and successfully with `circleci-agent step halt`.

### Dynamic configuration

Parameters come from outside. If the **content of the change** should decide, you need two phases. A small **setup** configuration runs first, looks at the change and then starts the real one with parameters:

```yaml
version: 2.1
setup: true
orbs:
  path-filtering: circleci/path-filtering@1.1.0
workflows:
  choose:
    jobs:
      - path-filtering/filter:
          base-revision: main
          config-path: .circleci/continue.yml
          mapping: |
            services/api/.* run-api true
            services/web/.* run-web true
            libs/.* run-api true
            libs/.* run-web true
```

`setup: true` marks the first phase. It must be allowed in the project settings. The orb compares the change with `main`. Each line of `mapping` has a pattern for paths, a parameter and its value. The second file, `continue.yml`, declares `run-api` and `run-web` as parameters with the default `false` and uses them in `when`.

You can also write a script that creates the second configuration itself and hands it over with the `continuation` orb. Then almost everything is possible, for example one job for each folder. But nobody can read the final file in the repository any more, so keep such scripts simple.

### The danger: skipping too much

```python
import re

RULES = [
    (r"services/api/.*", "api"),
    (r"services/web/.*", "web"),
    (r"libs/.*", "api"),
    (r"libs/.*", "web"),
]


def chosen(files):
    return sorted(
        {job for path in files for rule, job in RULES if re.match(rule, path)}
    )


print(chosen(["services/web/index.html"]))
print(chosen(["libs/money/round.py"]))
print(chosen(["docker/base.Dockerfile", ".circleci/continue.yml"]))
```

Output:
```text
['web']
['api', 'web']
[]
```

The third change concerns all services, but no rule fits, so nothing is tested. The pull request is green although nothing was checked. Rules for safety:

1. Shared folders, build files and `.circleci/` start everything.
2. On `main`, or at least once each night, everything runs.
3. If no rule fits, run everything, and not nothing.

### Required checks

In the Git host you mark checks as required before a merge. If a job was not started, its check never arrives, and the merge waits forever. Use one last job, such as `all-done`, that exists in every case and requires the others, and make only this one required. In the setup form, there must be a workflow for the case "nothing to do" as well, which contains only this job.

### Exercise

A monorepo has ten services and one folder `proto` with interface descriptions that all use. The team wrote one rule for each service folder. Last week, a change in `proto` broke three services on `main`. What do you change?

### Solution

Add rules that map `proto/.*` to all ten parameters, or a single parameter `run-all` that every service workflow accepts with `or`. Treat the build files at the top level and `.circleci/` in the same way. In addition, run everything on `main` or each night, because the next forgotten dependency will come. In the long run, a build tool that knows the dependencies between the folders can calculate the list, which is safer than rules by hand.

### Key points

- Pipeline parameters and `when` or `unless` choose workflows before the start.
- Dynamic configuration has a setup phase that looks at the change and starts the second phase.
- Shared folders must start everything that uses them, with a full run as a safety net.
- A final job that always reports solves the problem of required checks.

### Questions

Question: Your pipeline builds only services whose folder changed. How can a broken service still reach main?
Answer: A change in a shared library, a base image or the pipeline itself can break a service whose folder did not change. The rules must include these paths, and a complete run on main or each night finds what was forgotten.

Question: What is the difference between the when attribute of a run step and a when condition of a workflow?
Answer: The condition of a workflow is evaluated when the configuration is processed, before any job runs. The attribute of a run step is evaluated during the job and decides whether the step also runs after a failure. The first cannot know results of steps.

Question: How do you run long tests only at night?
Answer: I define a boolean pipeline parameter with the default false and put the workflow under a when condition. A scheduled pipeline sets the parameter to true at night. The normal workflow has the opposite condition, so both do not run together.

Question: What does setup: true do?
Answer: It marks the configuration as the first phase of dynamic configuration. Its workflow looks at the change or generates a configuration and then continues the pipeline with a second file and parameters. The project setting for this must be switched on.

## Deploying safely
Building is repeatable, and a mistake costs minutes. A deployment changes something that customers use. So other questions become important: what if two run at the same time? What if it stops halfway? How do we go back?

### The way to production

```yaml
workflows:
  release:
    jobs:
      - test
      - build
      - deploy:
          name: staging
          target: staging
          context: [shop-staging]
          requires: [test, build]
          filters: { branches: { only: main } }
          serial-group: << pipeline.project.slug >>/staging
      - smoke-test:
          requires: [staging]
      - approve:
          type: approval
          requires: [smoke-test]
      - deploy:
          name: production
          target: production
          context: [shop-production]
          requires: [approve]
          serial-group: << pipeline.project.slug >>/production
```

The same image goes through both environments. Only the target and the context change. The smoke test calls the most important pages after the deployment. It is short and checks that the system is alive.

### Two at the same time

Ana merges at 10:00 and Ben at 10:02. Both pipelines deploy. Without protection they can overlap, and the older one may finish last. Then the old version is running, and everybody believes it is the new one.

`serial-group` helps with the first part: jobs with the same group name run one after the other, across all pipelines of the organization. The project name in it prevents projects from blocking each other. The order still needs a thought: if somebody approves an old workflow later, an old version is deployed. So the deployment script should compare:

```bash
#!/usr/bin/env bash
set -euo pipefail
is_newer() {
  local running="$1" candidate="$2" history="$3"
  local a b
  a=$(grep -n "^$running$" <<<"$history" | cut -d: -f1)
  b=$(grep -n "^$candidate$" <<<"$history" | cut -d: -f1)
  (( b > a ))
}
history=$'c1\nc2\nc3'
for candidate in c1 c3; do
  if is_newer c2 "$candidate" "$history"; then
    echo "$candidate: deploy"
  else
    echo "$candidate: older than c2, stop"
  fi
done
```

Output:
```text
c1: older than c2, stop
c3: deploy
```

In a real project you ask Git: `git merge-base --is-ancestor "$RUNNING" "$CIRCLE_SHA1"` succeeds if the running commit is contained in the new one. For a deliberate step back you need a way around this check.

### What the job must do

1. Start the change, for example `kubectl set image deployment/shop web="$IMAGE@$DIGEST"`.
2. **Wait** for the result: `kubectl rollout status deployment/shop --timeout=5m`. Without waiting, the job is green although the new version crashes at the start.
3. Check from outside that the new version answers, best with a page that shows the commit.
4. If this fails, go back by itself and end with an error.

```bash
if ! kubectl rollout status deployment/shop --timeout=5m; then
  kubectl rollout undo deployment/shop
  exit 1
fi
```

`exit 1` is important. The going back worked, but the deployment did not, and people should see this.

### Going back

The fastest way is to deploy the last good image again, not to repair and build anew. Because each commit has an image, you start the deployment with an older version. Prepare this: a pipeline parameter `version` and a workflow only for this purpose, so that at night nobody has to think. Practice it once a quarter.

The database is the hard part. If the new version has deleted a column, the old one no longer works. So change the structure in steps that fit both versions: first add the new column, then use it, and remove the old one in a later release.

### Cancel, but not here

The project setting for automatic cancellation stops older runs on a branch when a new push comes. This saves money in pull requests. A deployment that is stopped in the middle leaves a mixture. The setting does not affect the default branch, and on release branches you should think about it. If you make deployments from other branches, keep them out of it.

### Who changes what?

An alternative is **GitOps**: the pipeline does not access the cluster at all. It writes the new digest into a repository with configuration, and a program inside the cluster, such as Argo CD, brings the cluster into this state. Then CircleCI needs no right in production. The price is one more system, and the pipeline does not know directly when the change has arrived.

### Exercise

The job `production` runs `kubectl apply -f deploy.yaml` and is green. Customers see errors, because the new pods do not start. What is missing in the job? And what happens to the old pods?

### Solution

The job does not wait. `apply` only hands over the wish. Add `kubectl rollout status` with a time limit, a return to the old version and an error at the end. With a rolling update, Kubernetes keeps the old pods until new ones are ready, so customers should notice nothing. As they do, the readiness check of the pods is probably missing or too simple: Kubernetes thinks the new ones are ready and removes the old ones. Both need repair.

### Key points

- One image for all environments; only target and secrets change.
- `serial-group` prevents deployments at the same time, and a check prevents an old version from winning.
- Wait for the result, check from outside, go back by itself, and end with an error.
- Database changes must fit the old and the new version.

### Questions

Question: Two merges follow shortly after each other. How do you prevent the older one from being deployed last?
Answer: I put the deployment jobs into a serial group so that they never overlap. In addition the script checks whether the running commit is contained in the new one, and stops if the candidate is older. For a wanted step back there is a separate workflow.

Question: The deployment job is green, but the new version does not run. How can that be?
Answer: The job only started the change and did not wait. I add a command that waits for the rollout with a time limit, and a check from outside for the version. If this fails, the job goes back to the old version and ends with an error.

Question: How do you design a rollback?
Answer: Each version is an unchanged image in the registry, so going back means deploying an older one, without a new build. A workflow with the version as a parameter does it. Database changes are made in small steps, so that the old version still works with the new structure.

Question: What speaks for and against letting the pipeline access the cluster directly?
Answer: For it: it is simple, and the pipeline knows the result at once. Against it: the pipeline needs powerful rights in production. With GitOps, a program in the cluster fetches the desired state from Git, so no outside access is needed, but there is one more system to run.

## Fast and economical pipelines
CircleCI counts usage in **credits**: each minute of a job costs a number that depends on the executor and the resource class. Storage and network can cost too. But the more expensive resource is the time of people who wait. A good pipeline is a balance, and it starts with measuring.

### Where does the time go?

Look at three levels:

1. **The workflow:** which chain of jobs is the longest? Only this one decides the total time.
2. **The job:** the list of steps with times. Often preparation is longer than the work.
3. **The queue:** jobs that wait for a free place because the plan allows a number of jobs at the same time.

The page **Insights** shows the duration over weeks, the success rate, the credits per job and the slowest tests. The tab **Resources** of a job shows the use of processor and memory. Begin there and not with a guess.

### The right size

```python
CREDITS = {"small": 5, "medium": 10, "large": 20, "xlarge": 40}
MINUTES = {
    "tests": {"small": 19, "medium": 10, "large": 5.5, "xlarge": 5},
    "lint": {"small": 1.2, "medium": 1.1, "large": 1.1, "xlarge": 1.1},
}
for job, times in MINUTES.items():
    for size, minutes in times.items():
        credits_used = minutes * CREDITS[size]
        print(f"{job:<6}{size:<7}{minutes:>5} min {credits_used:>6.0f} credits")
```

Output:
```text
tests small     19 min     95 credits
tests medium    10 min    100 credits
tests large    5.5 min    110 credits
tests xlarge     5 min    200 credits
lint  small    1.2 min      6 credits
lint  medium   1.1 min     11 credits
lint  large    1.1 min     22 credits
lint  xlarge   1.1 min     44 credits
```

The credit values are an example; the current ones are in the price list. The pattern is real. The tests use several processors, so `large` costs little more than `small` and is over three times faster. The lint uses one processor, so a larger class only costs more. If a job uses 20 percent of its processor, make it smaller. If it is at 100 percent all the time, try the next size.

A detail with test tools: some start one process for each processor they see. In a container they may see the processors of the whole host, start 36 processes and run out of memory. Set the number yourself, for example `npx jest --maxWorkers=4`.

### A list of measures, in the usual order

1. **Remove useless `requires`.** Costs nothing.
2. **Cancel old runs** of a branch when a new push arrives. A project setting.
3. **Do not run what is not needed:** no deployment jobs on branches, path filters in a monorepo, `[skip ci]` in the commit message for pure text changes.
4. **Cache packages,** and check that the cache is found.
5. **An image of your own** instead of an installation in each job.
6. **Shallow checkout** for large repositories, if no step needs the history.
7. **Split tests** by timing.
8. **Size** by the measured use.
9. **Repair flaky tests.** Each repetition costs the complete run and the trust.

### Fail early

Quick checks should give a result within two minutes, even if long ones are still running. They run in parallel, so no order is needed for this. For very long and expensive jobs it can be right to let them wait for the quick ones: if lint fails, you do not need an hour of browser tests on a Mac.

### Set a goal

Agree on a number, for example: "A pull request has its result within ten minutes in 90 of 100 cases." Look at it monthly. Without a goal, every new test adds 20 seconds, and after a year it is 30 minutes, without anybody having decided it.

### Exercise

A workflow lasts 24 minutes: checkout and installation 4, tests 16, build 4, all one after another in a single job. Suggest a new structure, and calculate the time. Assume that a cache lowers the installation to 1 minute.

### Solution

Two jobs at the same time: `build` needs 1 + 4 = 5 minutes. `test` with four copies needs 1 + 16 / 4 = 5 minutes if the split is even. The result is there after about 5 minutes instead of 24. The machine time is 5 + 4 x 5 = 25 minutes, so nearly the same as before. The gain comes from working at the same time and from the cache and not from larger machines.

### Key points

- Measure first: longest chain, steps, queue, use of processor and memory.
- A larger class pays off only if the job uses the processors.
- Cancel old runs, skip the unneeded, cache, split: in this order.
- Agree on a target time and look at it regularly.

### Questions

Question: A pipeline takes 25 minutes. How do you make it faster?
Answer: I look at the longest chain and at the times of the steps. Then I remove unnecessary dependencies, make sure the cache works, move the installation into an image and split tests by timing. I measure after each step and choose the resource class by the real use.

Question: You double the resource class, and the job is not faster. Why?
Answer: The job does not use the additional processors, for example because the tool works with one thread, or it waits for the network or a database. Then a larger class only costs more. The resource tab of the job shows the use.

Question: Tests are killed without an error message in a container with 4 GB. What do you suspect?
Answer: Too little memory. The test tool may start one process for each processor of the host. I limit the number of workers and look at the memory curve of the job. Only if this is not enough do I take a larger class.

Question: Does a faster pipeline always cost more?
Answer: No. Caches, fewer useless jobs and cancelled old runs make it faster and cheaper. Splitting costs little more as long as the preparation is short. Only larger machines and many copies with long preparation raise the cost clearly.

## Your own runners and a hardened setup
Some work cannot be done on foreign machines: tests with a special graphics card, a deployment into a closed network, code that must not leave the building. For this you provide the machine, and CircleCI sends it the work.

### How a self-hosted runner works

A **runner** is a program on your machine. It asks CircleCI again and again: "Is there work for my class?" It opens the connection **outward**, so you need no open port in the firewall. When it gets a job, it runs the steps locally and sends the output.

```yaml
jobs:
  hardware-test:
    machine: true
    resource_class: example-org/lab-gpu
    steps:
      - checkout
      - run: ./run-gpu-tests.sh
```

The `resource_class` with the name of your organization decides which runners get the job. There are two kinds:

| Point | Machine runner | Container runner |
|---|---|---|
| Runs | on a server, a virtual machine, a Mac | in a Kubernetes cluster |
| Each job | in the same system as the one before | in a new pod |
| Good for | hardware, special systems | many jobs, clean environment |

With the machine runner, **nothing is clean by itself**. Files, processes and changed settings of the last job are still there. This leads to builds that depend on history, and it is a danger. Clean the working folder, or better: create the machine anew for each job.

### Never for strangers

A pull request from a fork can contain any commands. On a hosted machine they run in an empty environment that is destroyed afterwards. On your runner they run inside your network. So never connect a public project with your own runners. Give the runner a user without special rights, its own part of the network, and access only to what its jobs need.

### Harden the project

Go through this list for each important project:

1. **Contexts** instead of project variables, restricted to branches or groups.
2. **OIDC** instead of stored cloud keys, and a rule in the cloud that names the project.
3. **Orbs and images** with full versions, images even with a digest for deployments.
4. **Forks:** no secrets, and builds of forks only if you need them.
5. **SSH access to jobs:** whoever may start a job again with SSH sees its environment, and thus its secrets. Allow it only to people who may know them.
6. **Reviews** for `.circleci/` by certain people, with the function for code owners in your Git host.
7. **Tokens for the API:** one for each purpose, with an owner, removed when no longer used.
8. **People:** login by the Git host with two factors, and a check of members twice a year.

### Rules for the whole organization

Larger organizations can use **config policies**. These are rules in the language Rego. CircleCI checks each configuration before it starts:

```rego
package org

import rego.v1

policy_name contains "pinned_images"

enable_rule contains "no_latest"

hard_fail contains "no_latest"

no_latest contains reason if {
	some name, job in input.jobs
	some container in job.docker
	endswith(container.image, ":latest")
	reason := sprintf("job %s uses a latest image", [name])
}
```

`hard_fail` stops the pipeline, while a soft one only reports. Begin softly, look at the violations for a few weeks, and help the teams to repair them. Whether config policies are available depends on your plan.

### When CircleCI itself had a problem

A hosted service can be attacked too, and then you must be able to replace all secrets in a day. So keep a list: which contexts and variables exist, what each opens, who can renew it. Each secret that you replaced by OIDC is one line less on this list.

### Exercise

A company has an open source project. A colleague wants to use the free capacity of a server in the office as a runner for it, "to save credits". Your answer?

### Solution

No. Anybody on the internet can open a pull request, and its commands would run in the office network. Even with approval for first-time contributors, one overlooked line is enough. Public projects belong on hosted machines that are destroyed after each job. The server can serve private projects, with its own user, a separate network and a clean-up after each job. To save credits, look at caches, cancelled old runs and the size of the jobs first.

### Key points

- A runner asks for work by itself, so no port must be opened.
- Machine runners do not clean up; use fresh machines or containers.
- Never run code from strangers on your own runners.
- Keep a list of all secrets and how to renew them.

### Questions

Question: When do you use a self-hosted runner?
Answer: For special hardware, systems that CircleCI does not offer, access to an internal network, or rules about where code may run. I accept that I must then care for updates, security and capacity. For normal builds the hosted machines are simpler.

Question: What is dangerous about a runner that is used for many jobs one after another?
Answer: Remains of one job can influence the next: files, processes, logins, changed tools. That makes builds unreliable, and a malicious job can spy on later ones. I use a new container or virtual machine for each job or at least a strict clean-up.

Question: Does a self-hosted runner need an open port to the internet?
Answer: No. The runner connects outward to CircleCI and asks for work. The firewall must allow only this outgoing connection. This is also the reason why it can deploy into networks that cannot be reached from outside.

Question: Your CI provider reports a security incident. What do you do first?
Answer: I replace all secrets that were stored there, beginning with those that open production, with the help of a list. Then I check the logs of the affected systems for foreign use in this time. Afterwards I reduce the number of stored secrets, for example with OIDC.

## Finding out why a job fails
A red job has a reason, and it is nearly always in the output. The skill is to know in which layer you are searching: the file, the start, your commands or the platform.

### Layer 1: the configuration

If the pipeline does not start at all, the file is wrong. The dashboard shows a message in place of the workflows.

```bash
circleci config validate
circleci config process .circleci/config.yml > expanded.yml
```

| Message or sign | Cause |
|---|---|
| `Cannot find a definition for command named ...` | typing mistake, or the orb is not declared |
| `Unexpected argument(s)` | a parameter that does not exist |
| `expected type: Mapping, found: ...` | wrong indentation |
| no pipeline after a push | project not set up, `[skip ci]`, or the file is not on this branch |
| pipeline without workflows | filters or conditions exclude all jobs |

The configuration is taken from the commit that you pushed. A correction on `main` does not help an old branch until it is merged there.

### Layer 2: the start

- **Image not found or no access:** name, version, or missing `auth`.
- **Unauthorized:** the person who started the workflow may not use the context.
- **Waiting for a long time:** the limit of parallel jobs, or no runner for this class.

### Layer 3: your commands

| Exit code or message | Meaning |
|---|---|
| 1 | general error; read the output above |
| 126 | the file is not executable: `git update-index --chmod=+x script.sh` |
| 127 | command not found: it is missing in the image, or `PATH` is different |
| 137 | the process was killed, usually for lack of memory |
| 143 | the process was asked to end, for example at a cancellation |
| `Too long with no output` | silent for 10 minutes: it hangs, or needs `no_output_timeout` |

The last one often has a simple cause: a program waits for an input that never comes, such as "Continue? (y/n)". Use the option for running without questions, such as `--yes`.

You can recognize signals by calculation: codes above 128 are 128 plus the number of the signal.

```bash
bash -c 'kill -9 $$' 2>/dev/null
code=$?
echo "exit code $code means signal $((code - 128))"
bash -c 'missing-program' 2>/dev/null
echo "command not found: $?"
```

Output:
```text
exit code 137 means signal 9
command not found: 127
```

### "It works on my machine"

Work through the differences in this order: the version of the language and tools; the files that are on your disk but not in Git; variables and settings; upper and lower case in file names, which Linux distinguishes and a Mac often does not; time zone and language; number of processors and memory; order of the tests.

The best check is the same image on your computer:

```bash
docker run --rm -it -v "$PWD:/home/circleci/project" \
  -w /home/circleci/project cimg/node:22.14 bash
```

There you type the commands of the job one after another. The CircleCI program can also run a complete job locally:

```bash
circleci config process .circleci/config.yml > process.yml
circleci local execute -c process.yml test
```

This has limits: no workflows, no secrets from contexts, no caches from the server.

### Look inside with SSH

In the dashboard you can choose "Rerun job with SSH". The job runs again, and its output shows an address for a login with your SSH key. After the end, the machine stays for some time. There you can look at files, variables and processes, and try commands.

When you log in, the shell is a normal one. Go into the project folder first. Leave the machine when you are ready, since the time is counted. And remember that you see the secrets of the job there.

### Only sometimes

If the same commit is red and then green, compare the two runs: which copy, which container, which time? Look at the list of flaky tests. Typical causes are tests that depend on order, a service that is not ready yet, the network, and midnight.

### When it is not you

If many projects suddenly fail at the start, look at the status page of CircleCI and of your Git host and registries. Do not change your configuration to work around a disturbance of an hour.

### Exercise

The job shows: `/bin/bash: ./deploy.sh: Permission denied` and `Exited with code exit status 126`. A colleague suggests `sudo ./deploy.sh`. What is right?

### Solution

The file has no executable mark in Git. It was perhaps created on Windows, where this mark does not exist. `sudo` does not repair this, and it would run the script with more rights than needed. Right is `git update-index --chmod=+x deploy.sh`, then commit. As a quick help, `bash deploy.sh` works too, because then `bash` is the program that is started, and the script is only read.

### Key points

- Decide first: file, start, commands or platform.
- `config process` shows what CircleCI really runs.
- 126 not executable, 127 not found, 137 killed for memory.
- Use the same image locally, and SSH only if this is not enough.

### Questions

Question: A job ends with exit code 137. What does this mean, and what do you do?
Answer: The process was ended with signal 9, usually because the memory was used up. I look at the memory curve of the job, limit parallel workers or the heap, remember that service containers share the memory, and only then choose a larger resource class.

Question: A test is green on your laptop and red in CircleCI. How do you proceed?
Answer: I start the same image locally and run the commands of the job in it. Then I compare versions, files that are not in Git, upper and lower case, variables, time zone and memory. If it still differs, I repeat the job with SSH and look around there.

Question: A job stops with "Too long with no output". What are two possible reasons?
Answer: A program is waiting for an input that nobody can give, so I use its option without questions. Or the step really works for longer than ten minutes without a message; then I make it print its progress or raise no_output_timeout.

Question: You corrected the configuration on main, but an open pull request still fails in the same way. Why?
Answer: CircleCI uses the configuration from the commit of the branch. The branch still has the old file. The branch must take over main by merge or rebase.
