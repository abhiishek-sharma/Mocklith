---
title: GitLab CI/CD
group: devops
summary: Build pipelines in GitLab that are fast, run at the right time and deploy with care.
aliases: GitLab CI, GitLab pipelines, gitlab-ci.yml, GitLab Runner
---

# Basic

## Pipelines, stages and jobs
A file named `.gitlab-ci.yml` in the root of the repository describes the pipeline. A pipeline has stages, and each stage has jobs. Jobs in one stage can run at the same time, and by default the next stage starts only when all jobs in the stage before it have passed. A job lists shell commands under `script`, and it fails when a command returns an error code other than zero. Each job starts from a clean copy of the project, so do not expect files from an earlier job unless you pass them on as artifacts.

```yaml
stages: [test, build]

unit-tests:
  stage: test
  image: python:3.13-slim
  script:
    - pip install -r requirements.txt
    - pytest

build-package:
  stage: build
  image: python:3.13-slim
  script:
    - pip install build
    - python -m build
```

Question: Two jobs are in the test stage and one is in the build stage. In what order do they run, and what if one test job fails?
Answer: The two test jobs can run at the same time, and the build job waits for both. If one test job fails, the build stage does not start, unless that job was allowed to fail.

## Runners and executors
GitLab stores the pipeline, but a runner does the work. A runner is a program that asks GitLab for jobs and runs them. GitLab offers shared runners, and you can install your own for private networks, special hardware or more speed. The executor decides how the runner works. The Docker executor starts a new container for each job from the `image` you name, so jobs stay separate. The shell executor runs commands directly on the machine, where one job can leave files or running processes behind for the next. Tags connect jobs to runners. If a job stays pending, there is often no online runner that accepts its tags.

```yaml
gpu-tests:
  image: python:3.13
  tags:
    - gpu
    - linux
  script:
    - python run_gpu_tests.py
```

Question: A job shows as pending for a long time and never starts. What do you check?
Answer: Check whether an online runner is available to the project and has all the tags the job asks for. It may also be busy with other jobs, or be limited to protected branches.

## CI/CD variables and how they are protected
Variables carry settings into jobs. GitLab defines many of its own, such as `CI_COMMIT_SHA` and `CI_DEFAULT_BRANCH`. Your secrets belong in the project or group settings, not in the YAML file, where everyone with access to the code can read them. A masked variable is hidden in the job log. A protected variable is given only to pipelines on protected branches and tags, so a random branch cannot read the production password. Masking is only a safety net, because a job can still encode the value and print it. A common surprise is a deploy that works on `main` and gets an empty password on a feature branch, which is the protection at work.

```yaml
publish:
  image: docker:28
  services: ["docker:28-dind"]
  script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"
    - docker build -t "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA" .
    - docker push "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
```

Question: What is the difference between a masked and a protected variable?
Answer: Masked means the value is hidden in the job log. Protected means only pipelines on protected branches or tags receive it. A production secret should be both, because hiding it in the log does not stop code on another branch from using it.

# Intermediate

## Rules that decide when a job runs
`rules` is a list that GitLab reads from top to bottom, and the first rule that matches decides. If no rule matches, the job is not added to the pipeline. Once you add merge request pipelines, one push can start two pipelines, one for the branch and one for the merge request. A `workflow` block with its own rules prevents that by deciding which pipelines exist at all. Another trap is a manual job. With `rules`, a manual job blocks the pipeline until someone starts it, unless you set `allow_failure: true`. Pipelines for tags also need a matching rule, or they silently never start.

```yaml
workflow:
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS
      when: never
    - if: $CI_COMMIT_BRANCH
    - if: $CI_COMMIT_TAG

lint-docs:
  script: ./scripts/lint-docs.sh
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      changes: ["docs/**/*"]
```

Question: Every push to a branch with an open merge request starts two pipelines. Why, and how do you stop it?
Answer: GitLab creates one pipeline for the branch and one for the merge request because the jobs match both. Add workflow rules that allow merge request pipelines and skip branch pipelines when a merge request is open.

## Passing results with artifacts, saving time with cache
Artifacts are the output of a job. GitLab stores them, and jobs in later stages download them by default. Use them for built files and test reports. A cache keeps downloaded packages to speed up later runs. It is best effort: another runner may not have it, so a job must still work when the cache is empty. Tie the cache key to the lock file, so it changes when the packages change. Set `expire_in` on artifacts, otherwise storage fills up. A job that needs no artifacts can set `dependencies: []` to skip the downloads and start sooner.

```yaml
build-site:
  stage: build
  image: node:24-slim
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
  script:
    - npm ci --cache .npm
    - npm run build
  artifacts:
    paths: [dist/]
    expire_in: 1 week
```

Question: A deploy job reads the built files from the cache, and it sometimes fails because they are missing. What is wrong with this design?
Answer: A cache is best effort and may be empty or old, for example when another runner takes the job. Built files are a result, so save them as artifacts, which GitLab stores and hands to later jobs.

## Faster pipelines with needs
Stages make every job wait for the slowest job of the stage before. The `needs` keyword connects a job to exactly the jobs it depends on, so it can start as soon as those finish. The pipeline then becomes a graph instead of a row of steps. A job with `needs` downloads artifacts only from the jobs it lists, so a missing entry often shows up as a missing file. An empty list, `needs: []`, lets a job start at once. Before you add `needs` everywhere, look for the longest chain in the pipeline. Only a shorter chain makes the whole pipeline faster.

```yaml
stages: [build, test, deploy]

build-api: { stage: build, script: ./build.sh api }
build-web: { stage: build, script: ./build.sh web }
lint: { stage: test, script: ./lint.sh, needs: [] }

test-api:
  stage: test
  needs: [build-api]
  script: ./test.sh api

deploy-api:
  stage: deploy
  needs: [test-api]
  script: ./deploy.sh api
```

Question: After you added needs to a job, it can no longer find a file that another job built. Why?
Answer: A job with needs downloads artifacts only from the jobs in that list, while without needs it gets them from all earlier stages. Add the job that builds the file to the needs list.

# Advanced

## Sharing configuration with include, extends and components
`extends` lets a job take settings from a hidden job, whose name starts with a dot. It merges keyed settings such as `variables`, but a list such as `script` is replaced completely, not joined. That often removes setup commands by accident. `include` pulls YAML from another file or project. For sharing across many teams, CI/CD components are the modern form: they have typed inputs and version numbers, and they can be listed in a catalog. Pin an included project or component to a version. If you point at the main branch of a shared project, one bad commit there breaks every team, and anyone who can write to it can run code in your pipeline.

```yaml
include:
  - component: $CI_SERVER_FQDN/platform/components/container-scan@2.1.0
    inputs:
      image: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA

.python-job:
  image: python:3.13-slim
  variables: { PIP_CACHE_DIR: "$CI_PROJECT_DIR/.pip" }
  before_script: [pip install -r requirements.txt]

unit-tests:
  extends: .python-job
  variables: { APP_ENV: test }
  script: [pytest]
```

Question: A job extends a template that has a before_script and also defines its own before_script. What happens to the commands in the template?
Answer: They are lost, because extends replaces lists instead of joining them. Only keyed settings such as variables are merged. Repeat the commands or use a reference to the template's list.

## Deployments with environments and locks
When a job names an `environment`, GitLab records each deployment there, so you can see which commit is live and run an earlier deployment again to roll back. Two things can go wrong when several merges land close together. Two deploy jobs can run at once, and an older pipeline can finish last and put old code live. `resource_group` lets only one job of that group run at a time. The project setting that prevents outdated deployment jobs covers the second case. For production, protect the environment so only chosen people can deploy, and ask for approval where your plan offers it. A rollback of code does not undo a database change, so keep changes to the schema compatible with the version before.

```yaml
deploy-production:
  stage: deploy
  script: ./deploy.sh production
  environment:
    name: production
    url: https://shop.example.com
  resource_group: production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

Question: Two merges land within a minute. What can go wrong with the deployments, and which two features help?
Answer: Both jobs may deploy at the same time, or the older one may finish last and put old code live. A resource group makes the jobs run one at a time, and the setting that blocks outdated deployment jobs stops the older one from replacing newer code.

## Short-lived identity for pipelines
A cloud key in a CI/CD variable stays valid after the job ends, so a leak is serious. With `id_tokens`, a job receives a signed token that says which project, branch and environment it runs for. The cloud or secret manager checks it and returns access that expires. The trust rule must match your exact project path and a protected branch, because a rule that accepts any project lets others in. Inside GitLab, `CI_JOB_TOKEN` plays a similar role: it works only while the job runs, and another project can limit which projects may use it through an allowlist. Remember too that a runner shared by all projects may run code from less trusted ones, so keep deploy runners protected and separate.

```yaml
deploy:
  stage: deploy
  image: registry.example.com/tools/deploy:1.8.0
  id_tokens:
    CLOUD_TOKEN:
      aud: https://cloud.example.com
  script:
    - ./sign-in-to-cloud.sh "$CLOUD_TOKEN"
    - ./deploy.sh production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

Question: Why is an ID token safer than a cloud key stored as a CI/CD variable, and what must the cloud side verify?
Answer: The token is short-lived and tied to one job, so a leaked copy soon stops working, while a stored key works until someone replaces it. The cloud must check the issuer and audience, and that the claims name your exact project and a protected branch or environment.
