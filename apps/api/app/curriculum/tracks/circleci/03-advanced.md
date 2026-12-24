---
title: In depth
level: advanced
---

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

### Key points

- Every copy repeats the same setup, so that time does not shrink.

### Questions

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

### Key points

- A change in a shared library or a common setting can break a service whose own folder did not change.

### Questions

Question: Your pipeline builds only the service whose folder changed. How can a broken service still reach main?
Answer: A change in a shared library or a common setting can break a service whose own folder did not change. The rules must include shared paths, and a full build on main or on a schedule should catch the rest.
