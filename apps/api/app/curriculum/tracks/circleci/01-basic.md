---
title: The basics
level: basic
---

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

### Key points

- Each job runs in its own fresh environment.

### Questions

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

### Key points

- They can run at the same time, so the result comes earlier.

### Questions

Question: Lint and tests do not depend on each other. Why should you not make the test job require the lint job?
Answer: They can run at the same time, so the result comes earlier. A requires line would make tests wait for no reason and lengthen every build.
