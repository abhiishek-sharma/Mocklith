---
title: CircleCI
group: devops
summary: Build, test and deploy on each push with jobs, workflows, caches and safe credentials.
aliases: Circle CI, CircleCI orbs
---

# Basic

## Jobs and steps
Continuous integration means that each push is built and tested automatically, so a mistake is found while it is small. In CircleCI you describe this in `.circleci/config.yml`. A job is a list of steps that run one after another in a fresh environment, called an executor, for example a Docker image or a virtual machine. The first step is normally `checkout`, which gets your code. If a step ends with an error, the job fails and the later normal steps are skipped. Each job starts empty. A file you made in one job does not exist in the next, unless you pass it on. Choose an image with a clear version, so that the build does not change by surprise.

```yaml
version: 2.1
jobs:
  test:
    docker:
      - image: cimg/node:22.14
    steps:
      - checkout
      - run: npm ci
      - run: npm test
workflows:
  main:
    jobs:
      - test
```

Question: A build job creates a file, but the next job cannot find it. Why?
Answer: Each job runs in its own fresh environment. Files are not shared by default, so you must pass them on, for example with a workspace.

## Workflows put jobs in order
A workflow says which jobs run and in what order. Jobs without a `requires` line start at the same time, which saves time. A job with `requires` waits until the named jobs have succeeded. Filters limit a job to certain branches or tags, so you deploy only from `main`. A job of type `approval` stops the workflow until a person presses a button, which is useful before production. Keep lint and quick tests at the start, so that a simple mistake fails after one minute and not after twenty. Do not connect jobs without need: each unnecessary `requires` makes the total time longer.

```yaml
workflows:
  main:
    jobs:
      - lint
      - test
      - hold:
          type: approval
          requires: [lint, test]
          filters:
            branches: { only: main }
      - deploy:
          requires: [hold]
          filters:
            branches: { only: main }
```

Question: Lint and tests do not depend on each other. Why should you not make the test job require the lint job?
Answer: They can run at the same time, so the result comes earlier. A requires line would make tests wait for no reason and lengthen every build.

# Intermediate

## Caches and workspaces
Both keep files, but for different purposes. A cache makes later builds faster, for example with downloaded packages. It is found by a key, and a good key includes a hash of the lock file, so a change of dependencies gives a new cache. A stored cache does not change: if the key exists, saving again does nothing. A cache can be missing at any time, so the build must work without it. A workspace moves files between jobs of one workflow, such as a compiled program from the build job to the deploy job. The common mistake is to use a cache to pass on a build result, because the next job could then receive an old one or none.

```yaml
steps:
  - checkout
  - restore_cache:
      keys:
        - npm-v1-{{ checksum "package-lock.json" }}
        - npm-v1-
  - run: npm ci
  - save_cache:
      key: npm-v1-{{ checksum "package-lock.json" }}
      paths: [~/.npm]
  - run: npm run build
  - persist_to_workspace:
      root: .
      paths: [dist]
```

Question: Your deploy job needs the program that the build job compiled. Do you use a cache or a workspace, and why?
Answer: A workspace, because it reliably passes files to later jobs of the same workflow. A cache is only for speed: it may be missing or hold the result of an earlier build.

## Contexts, orbs and credentials
Never write a secret into the configuration file. Project variables are available to all jobs of one project. A context is a named group of variables that several projects can use, and you can limit it to certain groups of people. Only jobs that name the context receive its values, so a test job cannot read deployment keys. For cloud access, the better way is OpenID Connect: CircleCI gives the job a short-lived identity token, the cloud checks it and returns temporary rights, and no fixed key is stored. Orbs are shared packages of configuration. An orb is code that runs with your secrets, so use trusted ones and set an exact version.

```yaml
version: 2.1
orbs:
  aws-cli: circleci/aws-cli@5.1.0
workflows:
  release:
    jobs:
      - deploy:
          context: [production]
          filters:
            branches: { only: main }
```

Question: Why is a short-lived identity token safer than a cloud key saved as a pipeline variable?
Answer: A saved key works until someone changes it, so a leak can be used for a long time. The token ends soon and is tied to the project and job, and there is no stored key to steal.

# Advanced

## Splitting tests over parallel machines
When tests take twenty minutes, people stop waiting for them. With `parallelism`, CircleCI starts several copies of the same job, and a command divides the test files between them. Dividing by name often gives one copy all the slow files, and the job is only as fast as its slowest copy. Dividing by timing uses the results of earlier runs, so you must store test results, or it has nothing to go on. More copies help less and less, because each one repeats the setup. If setup takes two minutes, work on that first. Parallel runs also show tests that depend on each other, since the order and the neighbors change. Fix those tests instead of running them again until they pass.

```yaml
jobs:
  test:
    docker:
      - image: cimg/node:22.14
    parallelism: 4
    steps:
      - checkout
      - run: npm ci
      - run: |
          circleci tests glob "tests/**/*.test.js" |
            circleci tests run --split-by=timings \
              --command="xargs npx jest --ci --reporters=jest-junit"
      - store_test_results:
          path: junit.xml
```

Question: You change parallelism from 4 to 16, but the job is only a little faster. What are two likely reasons?
Answer: Every copy repeats the same setup, so that time does not shrink. The split may also be uneven, for example one very slow file, and the job ends only when its slowest copy ends.

## Building only what changed
In a repository with many services, a change in one of them should not build all. Dynamic configuration solves this with two phases. A small setup workflow runs first and looks at which files changed compared with `main`. It then starts the real configuration with parameters, such as `run-api: true`. The danger is a build that skips too much. If a shared library changes, all services that use it must be tested, so include shared folders in the rules for each. Run everything on `main` or once a day as a safety net. Also check the required checks in your Git hosting: a job that never starts may block a merge, or may let it pass without a test, so use one final job that always reports.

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

Question: Your pipeline builds only the service whose folder changed. How can a broken service still reach main?
Answer: A change in a shared library or a common setting can break a service whose own folder did not change. The rules must include shared paths, and a full build on main or on a schedule should catch the rest.
