---
title: Reuse, security and a full project
level: advanced
---

## Sharing configuration with extends, include and components
After a year, your file has 600 lines, and twelve projects have a copy of it. A change of the base image then means twelve merge requests. GitLab offers several ways to write something once, from small to large.

### Within a file: extends

A hidden job holds the common part, and others take it over:

```yaml
.python:
  image: python:3.13-slim
  variables:
    PIP_CACHE_DIR: "$CI_PROJECT_DIR/.pip"
  before_script:
    - pip install -r requirements.txt

unit:
  extends: .python
  variables:
    APP_ENV: test
  script: [pytest]

types:
  extends: .python
  before_script:
    - pip install mypy
  script: [mypy shop]
```

The rule for merging is easy to say and easy to forget. **Keys with sub-keys are merged, and lists are replaced.** `unit` has both variables, because `variables` has sub-keys. `types` loses `pip install -r requirements.txt`, because `before_script` is a list. The same logic as a program:

```python
def merge(base, own):
    result = dict(base)
    for key, value in own.items():
        both_maps = isinstance(value, dict) and isinstance(result.get(key), dict)
        result[key] = merge(result[key], value) if both_maps else value
    return result


template = {"variables": {"CACHE": "on"}, "before_script": ["install packages"]}
job = {"variables": {"ENV": "test"}, "before_script": ["install mypy"]}
print(merge(template, job))
```

Output:
```text
{'variables': {'CACHE': 'on', 'ENV': 'test'}, 'before_script': ['install mypy']}
```

To keep the commands and add your own, insert the list with `!reference`:

```yaml
types:
  extends: .python
  before_script:
    - !reference [.python, before_script]
    - pip install mypy
  script: [mypy shop]
```

### Across files: include

| Form | Takes the file from |
|---|---|
| `include: local: /ci/test.yml` | the same repository |
| `include: project: ..., file: ..., ref: ...` | another project of the installation |
| `include: component: ...` | a published component |
| `include: template: Jobs/SAST.gitlab-ci.yml` | the templates of GitLab |
| `include: remote: https://...` | any web address |

```yaml
include:
  - local: /ci/build.yml
  - project: platform/pipelines
    ref: v3.2.0
    file: /jobs/deploy.yml
```

Always give a `ref`. Without it, you get the newest state of the default branch, and one mistake there stops all projects. Included files are merged with your own, and your file wins. So you can change a single key of an included job by writing the job with only this key.

### Components: like a function with parameters

An included file has a weakness. It communicates through global variables, and nobody sees which ones it needs. A **component** has declared **inputs** with types and defaults. It lives in the folder `templates/` of a project:

```yaml
# templates/python-test.yml
spec:
  inputs:
    python-version:
      default: "3.13"
    stage:
      default: test
    job-name:
      default: python-test
---
"$[[ inputs.job-name ]]":
  stage: $[[ inputs.stage ]]
  image: python:$[[ inputs.python-version ]]-slim
  script:
    - pip install -r requirements.txt
    - pytest --junitxml=report.xml
  artifacts:
    when: always
    reports:
      junit: report.xml
```

A project uses it like this:

```yaml
include:
  - component: $CI_SERVER_FQDN/platform/components/python-test@2.1.0
    inputs:
      python-version: "3.14"
```

`$[[ ]]` is filled in when the pipeline is **created**, before any variable exists. A wrong input stops the pipeline with a clear message. The project with components makes a release for each version, and it can appear in the **CI/CD Catalog**, a searchable list for everyone in the installation. Give the job name as an input, so that the component can be used twice in one pipeline.

### Which way when?

- Repetition within a file: `extends`.
- One long file: split it with `include: local`.
- The same process in many projects: components with versions.
- Rules that no project may avoid, such as a security scan: a policy of the group, where the plan offers it, because a project can simply leave out an `include`.

### Trust

Whoever can write to the included project runs commands in **your** pipeline, with your variables. So include only from projects that are protected like your own, and avoid `remote` addresses outside your control.

### Look at the result

The pipeline editor has the tab "Full configuration". It shows the file after all includes and merges. If a job does something unexpected, look there first.

### Exercise

A template has `script: [./scan.sh]` and `rules` for merge requests. A project extends it and writes its own `rules` for tags. After that, the scan no longer runs in merge requests. Explain, and repair it.

### Solution

`rules` is a list, so the project's list replaced that of the template. Repeat both parts:

```yaml
scan:
  extends: .scan
  rules:
    - !reference [.scan, rules]
    - if: $CI_COMMIT_TAG
```

`!reference` inserts the rules of the template, and the new one is added. The order counts, because the first fitting rule decides.

### Key points

- `extends` merges keys with sub-keys and replaces lists.
- `!reference` inserts a list from another job.
- Give every `include` from another project a fixed version.
- Components have typed inputs and versions, and they are the best form for many projects.

### Questions

Question: A job extends a template with a before_script and has a before_script of its own. What happens?
Answer: The list of the job replaces the list of the template, so the template's commands are not run. Only keys with sub-keys, such as variables, are merged. With !reference I can insert the template's commands into my list.

Question: What is the advantage of CI/CD components over include with a project file?
Answer: Components have declared inputs with types and defaults, are versioned by releases and can be found in a catalog. A wrong input gives an error when the pipeline is created. A plain include relies on global variables that nobody documents.

Question: Why is it dangerous to include a file from the main branch of a shared project?
Answer: Each commit there changes all pipelines at once, so one mistake stops every team. Also, anyone with write access could run commands with the variables of all projects. A fixed version and a protected repository reduce both risks.

Question: How do you find out what the final configuration looks like after several includes?
Answer: The pipeline editor shows the full, merged configuration, and the CI lint tool does the same. There I see which definition of a job has won.

## Child, multi-project and generated pipelines
A repository with fifteen services has a pipeline with 120 jobs. Nobody finds anything in the graph, and one mistake in the file blocks all services. Pipelines can be divided, and one can start another.

### Child pipelines

A **child pipeline** runs in the same project with its own file:

```yaml
stages: [services]

cart:
  stage: services
  trigger:
    include: services/cart/.gitlab-ci.yml
    strategy: depend
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      changes: [services/cart/**/*, libs/**/*]

search:
  stage: services
  trigger:
    include: services/search/.gitlab-ci.yml
    strategy: depend
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      changes: [services/search/**/*, libs/**/*]
```

A job with `trigger` runs no script. It starts another pipeline. Each service has its own file, with its own stages and names. `changes` starts only what is affected, and changes in `libs` start both.

`strategy: depend` is important. With it, the trigger job waits and takes over the result. Without it, the job is green as soon as the child has started, and a merge request could be merged although the tests in the child fail.

Inside a child pipeline, `CI_PIPELINE_SOURCE` has the value `parent_pipeline`. Rules that ask for `merge_request_event` do not fit there, and the child then has no jobs. The usual solution for its jobs is a `workflow` with `rules: [{ when: always }]`, since the parent has already decided.

### Multi-project pipelines

A pipeline can start one in **another project**, for example after a new version of a library:

```yaml
update-shop:
  stage: downstream
  trigger:
    project: shop/api
    branch: main
    strategy: depend
  variables:
    LIBRARY_VERSION: $CI_COMMIT_TAG
```

The person who started the pipeline needs the right to do so in the other project too. Variables of the trigger job arrive in the other pipeline.

Use this for real dependencies between projects. If each release needs five projects in a row, the borders between the projects are probably in the wrong place.

### Generated pipelines

Sometimes the list of jobs is known only during the run. Then a job writes the YAML, and a second one starts it:

```python
services = ["cart", "search"]

lines = ["stages: [test]"]
for name in services:
    lines += [
        f"test-{name}:",
        "  stage: test",
        "  image: python:3.13-slim",
        f"  script: ./scripts/test.sh services/{name}",
    ]
print("\n".join(lines))
```

Output:
```text
stages: [test]
test-cart:
  stage: test
  image: python:3.13-slim
  script: ./scripts/test.sh services/cart
test-search:
  stage: test
  image: python:3.13-slim
  script: ./scripts/test.sh services/search
```

```yaml
generate:
  stage: prepare
  image: python:3.13-slim
  script: python ci/generate.py > generated.yml
  artifacts:
    paths: [generated.yml]

run-tests:
  stage: test
  trigger:
    include:
      - artifact: generated.yml
        job: generate
    strategy: depend
```

In practice the program would find the changed services, for example from `git diff --name-only`. If the list is empty, write one job that only prints "nothing to do", because a pipeline without jobs is an error.

Before you generate, ask whether `parallel: matrix` with `rules` is enough. Generated files are powerful, but nobody can read them in the repository.

### Passing data

- From the parent to the child: with `variables` in the trigger job. The child can also fetch artifacts of the parent with `needs`, by giving the number of the parent pipeline and the job.
- Between projects: with `needs: project:` for artifacts, where the plan allows it, or better through a registry with a version.
- Do not pass secrets as trigger variables. They are visible to people who may see the pipeline.

### Comparison

| Need | Way |
|---|---|
| many parts in one repository | child pipelines with `changes` |
| the same job with other values | `parallel: matrix` |
| a list that is only known during the run | generated child pipeline |
| work in another repository | multi-project pipeline |

### Exercise

A merge request was merged although tests in the child pipeline had failed. The trigger job was green. Find the cause. Also, the child pipeline shows no jobs at all for merge requests of another service. Its jobs have `if: $CI_PIPELINE_SOURCE == "merge_request_event"`.

### Solution

`strategy: depend` is missing in the trigger job, so it only started the child and did not wait. For the second problem: in the child, the source is `parent_pipeline`, so this rule never fits. Remove the rules from the jobs of the child and add `workflow: { rules: [{ when: always }] }`. The decision about merge requests belongs in the trigger job of the parent.

### Key points

- Child pipelines divide a large file, and `changes` starts only the affected parts.
- `strategy: depend` passes the result of the child back to the parent.
- In a child, `CI_PIPELINE_SOURCE` is `parent_pipeline`.
- Generated pipelines are for lists that are known only during the run.

### Questions

Question: How do you organize pipelines for a repository with many services?
Answer: Each service has its own file, and a parent pipeline starts it as a child when files of the service or of shared libraries changed. The trigger jobs use strategy: depend, so that failures block the merge request. The result is a small graph, and each team owns its file.

Question: What does strategy: depend do?
Answer: The trigger job waits for the started pipeline and takes over its result. Without it, the job succeeds as soon as the other pipeline has been created, so failures there stay unnoticed.

Question: When would you generate a pipeline with a script?
Answer: When the jobs depend on data that is known only during the run, such as the changed parts of a large repository. If the values are fixed, a matrix is easier to read. The generating script must handle an empty list and should be tested like other code.

## Security of GitLab pipelines
A pipeline can reach your registry, your servers and your cloud. Whoever can change it, or place code in it, has the same reach. Security here means: give little, for a short time, and only to code that was reviewed.

### Protected things belong together

GitLab has several switches with the word "protected". They work only in combination:

1. **Protected branch** `main`: changes arrive only by merge request, with an approval.
2. **Protected tags** `v*`: only chosen people can create release tags.
3. **Protected variables**: they are given only to pipelines of protected branches and tags.
4. **Protected runners**: they take only jobs of protected branches and tags.

Now follow an attacker who can push to a feature branch. They change `.gitlab-ci.yml` so that it prints all variables. The branch is not protected, so the production password is not there, and the runner with access to production does not take the job. If a single one of the four switches is missing, there is a way through.

Also protect the file itself. With `CODEOWNERS`, where your plan enforces it, changes to `.gitlab-ci.yml` need a review by the responsible people.

### Tokens instead of passwords: ID tokens

A cloud key in a variable is valid until somebody replaces it. With `id_tokens`, a job receives a signed statement of who it is, and the cloud exchanges it for short access:

```yaml
deploy:
  image: registry.example.com/tools/deploy:1.8.0
  id_tokens:
    CLOUD_TOKEN:
      aud: https://cloud.example.com
  script:
    - ./scripts/sign-in-to-cloud.sh "$CLOUD_TOKEN"
    - ./scripts/deploy.sh production
  environment: production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

The rule in the cloud decides who gets in. It must check the audience (`aud`) and the subject (`sub`), which looks like this for a branch:

```text
project_path:shop/api:ref_type:branch:ref:main
```

On a shared installation, all projects get tokens from the same issuer. A rule that checks only the issuer lets in every project. A pattern such as `project_path:shop/api:*` lets in every branch, so every developer. Demand the exact branch, or also check the claims `ref_protected` and `environment`.

### The job token

`CI_JOB_TOKEN` is valid while the job runs. With it, a job can read packages and images of other projects. The other project has an **allowlist** under Settings, CI/CD, "Job token permissions". Only the projects on it get in. Keep this list short. For a `git clone` of another project:

```bash
git clone "https://gitlab-ci-token:$CI_JOB_TOKEN@gitlab.example.com/shop/tools.git"
```

### Foreign code in your job

- **Images**: name versions, for important jobs with the digest, and take them from your own registry.
- **Packages**: install from the lock file. Do not give the install job any secret variable of production. Limit variables with the environment scope.
- **Includes and components**: fixed versions from projects that you trust.
- **Scripts from the network**: never `curl ... | sh`.

GitLab brings scanners as templates. They search for secrets in commits, for weak places in the code, and for vulnerable packages:

```yaml
include:
  - template: Jobs/Secret-Detection.gitlab-ci.yml
  - template: Jobs/SAST.gitlab-ci.yml
```

They write their results as artifacts. The full view in the merge request depends on the plan. A scanner that only writes a report blocks nothing, so decide who reads it.

### Logs and masking

Masking hides the exact value and nothing else. A value that was encoded or cut is readable. The setting `CI_DEBUG_TRACE: "true"` prints **all** variables and commands. Turn it on only for a moment, in a job without important secrets, and delete the log afterwards.

Text from outside, such as a branch name or the title of a merge request, reaches your script as an environment variable. Always quote it, as in `"$CI_MERGE_REQUEST_TITLE"`, and never pass it to `eval`.

### Runners

A shared runner with the shell executor lets a job read the files of others. A privileged runner gives nearly root on the machine. So: separate runners for tests, for image builds and for deployments. Create machines new for each job where you can.

### Exercise

Check this setup: `main` is protected. The variable `PROD_KEY` is masked, but not protected. The runner `prod-runner` takes jobs of all branches with the tag `prod`. What can a developer without rights on `main` do? Name the repairs in order.

### Solution

The developer pushes a branch with a job that has the tag `prod` and uses `PROD_KEY`. The job runs on the production runner with the key. Masking helps nothing, because the job can use the key directly or send it encoded. Repairs: first make the variable protected and limit it to the environment `production`. Second, make the runner protected. Third, replace the key at its system, because it may already have been used. Later, change to `id_tokens`, so that no key exists at all.

### Key points

- Protected branch, tag, variable and runner work only together.
- `id_tokens` replace stored cloud keys, and the cloud must check the exact project and branch.
- The job token is short-lived, and an allowlist decides which projects may use it.
- Masking is a help against accidents and not a protection.

### Questions

Question: How do you make sure that only reviewed code can use production credentials?
Answer: The variable is protected and limited to the production environment, the branch is protected with required approvals, and the runner with access to production is protected. A changed pipeline on a feature branch then gets neither the value nor the runner.

Question: Why is an ID token safer than a cloud key in a variable, and what must the cloud check?
Answer: The token belongs to one job and expires soon, and the access it gives is short too. A stored key works until someone replaces it. The cloud must check issuer, audience and a subject with the exact project and protected branch or environment.

Question: What is CI_JOB_TOKEN used for?
Answer: It lets a job access GitLab itself, for example the registry, packages or other projects, without a stored password. It is valid only during the job. Other projects decide through an allowlist which projects may use it.

Question: A colleague turned on CI_DEBUG_TRACE to find an error. Why do you ask them to turn it off?
Answer: It writes every command and all variables, including secrets, into the log, which other members can read. After the search the log must be deleted, and any secret that appeared in it should be replaced.

## Running runners, debugging and speed
A pipeline that waits is as bad as one that fails. If you run your own runners, both are your problem. This lesson shows the settings that matter and a method for finding errors.

### The file of the runner

```text
concurrent = 8
check_interval = 3

[[runners]]
  name = "docker-1"
  url = "https://gitlab.example.com"
  executor = "docker"
  limit = 6
  [runners.docker]
    image = "alpine:3.22"
    privileged = false
    pull_policy = ["if-not-present"]
    volumes = ["/cache"]
```

- `concurrent` limits all jobs of this machine together, and `limit` those of this entry.
- `privileged = false` is the safe value.
- `pull_policy` `if-not-present` saves downloads. For tags that move, and for shared runners with private images, `always` is right, because otherwise a job could use an image that another project left there.

If eight jobs need 2 GB each, the machine needs 16 GB and more. If memory runs out, the system kills processes, and jobs end with exit code 137. Set `memory` in the Docker section, so that one job cannot take everything.

Several runners need a **common cache**, for example S3-compatible storage. Without it, each machine has its own cache, and jobs find it only by luck.

For changing load there are two ways: the Kubernetes executor, with a pod for each job, and the autoscaling executors, which create virtual machines in a cloud and delete them after the work.

### A method for errors

Look first at the **kind** of failure:

| Sign | Cause | Next step |
|---|---|---|
| no pipeline | `workflow` or all rules do not fit, YAML error | pipeline editor, "Validate" |
| job missing | its rules do not fit | print or check the variables of the rules |
| pending | no fitting runner | tags, protected, busy |
| "script failure" | your command | read the first error in the log |
| "runner system failure" | the runner or image | look at the runner, start again |
| exit code 137 | out of memory | limit, smaller job |
| "job execution timeout" | too slow or hanging | find the last line in the log |

The tab "Validate" of the pipeline editor can simulate the creation of a pipeline for a branch. It shows which jobs the rules would create, without a commit.

### Repeating it at home

The best check is the same image on your computer:

```bash
docker run --rm -it --volume "$PWD:/builds/app" --workdir /builds/app \
  --env CI=true python:3.13-slim bash
```

Then type the commands of the job. If it fails here too, it is your code or image. If it works, compare the variables. An empty protected variable is the first candidate.

Sections make long logs readable. The runner folds everything between two special lines:

```bash
start() { printf 'section_start:%s:%s\r%s\n' "$1" "$2" "$3"; }
finish() { printf 'section_end:%s:%s\r\n' "$1" "$2"; }

start 1767225600 install "Installing packages"
echo "120 packages"
finish 1767225660 install
```

The numbers are times in seconds, in real use from `date +%s`. In a real job there is also an escape code at the start of each line, `\e[0K`, which the documentation shows.

### Making it fast

Measure before you change anything. In the log of a job, look at the time before your first command. If "pulling image" takes 50 seconds, use a smaller image or keep it near. If "restoring cache" takes longer than downloading, remove the cache. Then:

1. Leave out jobs with `rules: changes`.
2. Stop old pipelines with `interruptible`.
3. Shorten the longest chain with `needs` and `parallel`.
4. Put tools into an image of your own, and do not install them each time.
5. Move heavy checks into a schedule at night.

### Fair use of shared runners

If one project starts 200 jobs, all others wait. `limit` for each entry, separate runners for large projects, and `parallel` with sensible numbers help. Look regularly at the waiting time. It tells you earlier than any complaint that you need more machines.

### Exercise

On a runner with 16 GB, `concurrent = 20` is set. In the morning, jobs from different projects fail with exit code 137. In the afternoon the same jobs pass. Explain, and give values for a job that needs about 2.5 GB.

### Solution

In the morning up to 20 jobs run together and need up to 50 GB. The system kills processes when the memory is used up, which gives 137. In the afternoon fewer jobs run. If about 2 GB stay for the system, 14 GB divided by 2.5 is 5.6. So set `concurrent = 5` and give each job a memory limit of 3 GB, so that an unusual one fails alone. Jobs then wait in the queue instead of failing. If the waiting time is too long, add machines.

### Key points

- `concurrent` must fit the memory, or jobs die with exit code 137.
- Several runners need a common cache store.
- The pipeline editor can simulate which jobs the rules create.
- Repeat a failure in the same image on your own computer.

### Questions

Question: Jobs fail randomly with exit code 137 at busy times. What do you do?
Answer: 137 means that the process was killed, usually because the memory of the machine was used up. I compare concurrent with the memory each job needs, lower it, set a memory limit for each job, and add machines if the queue becomes too long.

Question: A job works on your laptop but not in the pipeline. How do you proceed?
Answer: I start the same image with the same commands locally. If it still works, I compare variables, especially protected ones, the shallow clone, missing services and the user in the container. For a short time I print facts such as versions and folders in the job.

Question: How do you see whether a rule creates a job without pushing?
Answer: In the pipeline editor, the validation can simulate a pipeline for a branch and lists the jobs that would be created. It also shows the merged configuration with all includes.

Question: You add a second runner, and pipelines get slower. How can that be?
Answer: Each runner has its own local cache. Now about half of the jobs find an empty cache and download everything. A shared cache in object storage solves it.

## A complete pipeline step by step
In this project you build one file for a small Python service, `shop-api`, from the first test to production. Each step can be pushed and seen on its own. Do not type everything at once. If a step fails, you then know that the reason is in the last few lines.

### Step 1: decide which pipelines exist

```yaml
stages: [check, build, staging, production]

workflow:
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH

default:
  image: python:3.13-slim
  interruptible: true
  timeout: 15 minutes

variables:
  PIP_CACHE_DIR: "$CI_PROJECT_DIR/.pip"
  IMAGE: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA
```

There are only two kinds: for merge requests and for `main`. A push to a branch without a merge request starts nothing. People open a draft early, and nothing runs twice.

### Step 2: fast checks

```yaml
.python:
  cache:
    key: { files: [requirements.txt] }
    paths: [.pip/]
  before_script:
    - pip install -r requirements.txt -r requirements-dev.txt

lint:
  stage: check
  extends: .python
  script:
    - ruff check .
    - ruff format --check .

unit:
  stage: check
  extends: .python
  script:
    - pytest tests/unit --junitxml=unit.xml
  artifacts:
    when: always
    reports: { junit: unit.xml }
```

Both run side by side. Now go to the settings of the project, turn on "Pipelines must succeed", and protect `main`. Break a test on purpose and see that the merge button is locked.

### Step 3: tests with a real database

```yaml
integration:
  stage: check
  extends: .python
  services:
    - { name: "postgres:17", alias: db }
  variables:
    POSTGRES_PASSWORD: test
    DATABASE_URL: postgresql://postgres:test@db:5432/postgres
  script:
    - python scripts/wait_for_db.py
    - pytest tests/integration --junitxml=integration.xml
  artifacts:
    when: always
    reports: { junit: integration.xml }
```

The hidden job `.python` holds what all three test jobs share. The database is reached under its alias `db`. `wait_for_db.py` tries to connect once a second and gives up after 30 tries, because a started container is not yet a ready database.

### Step 4: one image for each commit

```yaml
build-image:
  stage: build
  needs: [unit, integration]
  image: docker:28
  services: ["docker:28-dind"]
  variables:
    DOCKER_TLS_CERTDIR: "/certs"
  script:
    - echo "$CI_REGISTRY_PASSWORD" |
      docker login "$CI_REGISTRY" --username "$CI_REGISTRY_USER" --password-stdin
    - docker build --pull --build-arg VERSION="$CI_COMMIT_SHA" --tag "$IMAGE" .
    - docker run --detach --name trial "$IMAGE"
    - sleep 3
    - docker exec trial python -m shop.selftest
    - |
      if [ "$CI_COMMIT_BRANCH" = "$CI_DEFAULT_BRANCH" ]; then
        docker push "$IMAGE"
      fi
```

In a merge request the image is only built and tried. This finds a broken Dockerfile before the merge. On `main` it is pushed. The self-test is a small module in the program that loads the settings and starts the application without a network. The job names `unit` and `integration` under `needs` but not `lint`, so a missing space does not delay the build. The pipeline as a whole still turns red.

Do not call this job simply `image`. Some words, such as `image`, `services`, `stages`, `cache` and `include`, are keywords at the top level and cannot be names of jobs.

### Step 5: staging, and a check that means something

```yaml
.deploy:
  image: registry.example.com/tools/deploy:1.8.0
  interruptible: false
  id_tokens:
    CLOUD_TOKEN: { aud: "https://cloud.example.com" }
  script:
    - ./scripts/deploy.sh "$CI_ENVIRONMENT_NAME" "$IMAGE"
    - ./scripts/wait-for-version.sh "$CI_ENVIRONMENT_URL" "$CI_COMMIT_SHA"

staging:
  stage: staging
  extends: .deploy
  environment: { name: staging, url: "https://staging.shop.example.com" }
  resource_group: staging
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

`CI_ENVIRONMENT_NAME` and `CI_ENVIRONMENT_URL` come from the block `environment`, so the script is the same for each target. `wait-for-version.sh` asks the address `/version` until the new commit answers. If the old one still answers after a minute, the job fails.

### Step 6: production

```yaml
production:
  stage: production
  extends: .deploy
  environment: { name: production, url: "https://shop.example.com" }
  resource_group: production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
      allow_failure: true
```

`allow_failure: true` keeps the pipeline from standing at "blocked" when a version is not released. Turn on "Prevent outdated deployment jobs". The cloud accepts only tokens of this project from `main`.

### Step 7: practice the way back

On the page of the environment `production`, choose an older deployment and run it again. The job deploys the image of that commit, which still exists in the registry. Do this once in a quiet hour, and write down how long it takes. Also define the clean-up rule of the registry, so that the images of the last 30 days remain.

### The result

A merge request gets its answer within a few minutes. After the merge, exactly one image goes to staging by itself and to production with a click. Every deployment is recorded, and no password of the cloud is stored anywhere.

### Exercise

The team wants the nightly security scan of the newest image, started by a schedule. Now the pipeline has only the two kinds from step 1. Add what is needed, and make sure that no other job runs at night.

### Solution

A scheduled pipeline on `main` also has `CI_COMMIT_BRANCH` set to `main`. It would therefore pass the `workflow` rules and start **all** jobs, including the deployment to staging. So the other jobs need a rule against it, and the scan one for it:

```yaml
.not-at-night: &not-at-night
  if: $CI_PIPELINE_SOURCE == "schedule"
  when: never

staging:
  rules:
    - *not-at-night
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH

scan:
  stage: check
  image: registry.example.com/tools/scanner:2.1
  script: scanner "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHA"
  rules:
    - if: $CI_PIPELINE_SOURCE == "schedule"
```

Jobs that had no rules until now, such as `lint`, get the first rule and then `- when: on_success`. `build-image` must also be left out, and `production` too.

### Key points

- Decide first with `workflow` which pipelines exist.
- Build and try the image in the merge request, and push it only from `main`.
- One hidden deploy job serves all environments through `CI_ENVIRONMENT_*`.
- Scheduled pipelines on `main` match rules for the branch, so exclude them on purpose.

### Questions

Question: Describe a pipeline that you would build for a web service in GitLab.
Answer: Workflow rules allow merge request pipelines and main. Lint, unit and integration tests run in parallel with reports. Then one image per commit is built and tried, and pushed from main. It is deployed to staging automatically and checked by its version, and to production with a manual job in a protected environment. Resource groups and short-lived tokens protect the deployments.

Question: A nightly schedule on main suddenly deploys to staging. Why?
Answer: In a scheduled pipeline CI_COMMIT_BRANCH is also main, so a rule that asks only for the branch fits. I add a rule before it that excludes the source schedule, or I use a variable of the schedule.

Question: Why check the version after a deployment and not only the exit code of the script?
Answer: The script can succeed although the old containers still answer, for example when the new ones do not start. Asking the running service for its commit proves that users get the new version.

Question: Why is the deploy job not interruptible?
Answer: With automatic cancelling, a new push would stop it in the middle and leave the system half changed. Tests may be cancelled, because an outdated result has no value.
