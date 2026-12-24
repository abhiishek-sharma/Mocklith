---
title: The basics
level: basic
---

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

### Key points

- The two test jobs can run at the same time, and the build job waits for both.

### Questions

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

### Key points

- Check whether an online runner is available to the project and has all the tags the job asks for.

### Questions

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

### Key points

- Masked means the value is hidden in the job log.

### Questions

Question: What is the difference between a masked and a protected variable?
Answer: Masked means the value is hidden in the job log. Protected means only pipelines on protected branches or tags receive it. A production secret should be both, because hiding it in the log does not stop code on another branch from using it.
