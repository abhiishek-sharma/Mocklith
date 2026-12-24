---
title: Going further
level: intermediate
---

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

### Key points

- A workspace, because it reliably passes files to later jobs of the same workflow.

### Questions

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

### Key points

- A saved key works until someone changes it, so a leak can be used for a long time.

### Questions

Question: Why is a short-lived identity token safer than a cloud key saved as a pipeline variable?
Answer: A saved key works until someone changes it, so a leak can be used for a long time. The token ends soon and is tied to the project and job, and there is no stored key to steal.
