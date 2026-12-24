---
title: Data, tests, images, secrets and reuse
level: intermediate
---

## Caches, workspaces and artifacts
Every job starts empty. So each one installs 900 packages again, and the program that the build job made is missing in the deployment job. CircleCI has three ways to keep files. They look alike and serve three different purposes.

| Point | Cache | Workspace | Artifact |
|---|---|---|---|
| Purpose | make later runs faster | pass files to later jobs | keep files for people |
| Lives | across pipelines | within one workflow | some weeks, for download |
| Example | downloaded packages | the compiled program | test reports, screenshots |
| May it be missing? | yes, the job must work without it | no | does not matter for the job |

### The cache

```yaml
steps:
  - checkout
  - restore_cache:
      keys:
        - npm-v1-{{ arch }}-{{ checksum "package-lock.json" }}
        - npm-v1-{{ arch }}-
  - run: npm ci
  - save_cache:
      key: npm-v1-{{ arch }}-{{ checksum "package-lock.json" }}
      paths: [~/.npm]
```

A cache is found by its **key**. `{{ checksum "package-lock.json" }}` is a hash of this file. If a package changes, the hash changes, and with it the key. `{{ arch }}` separates kinds of processors.

At `restore_cache`, the keys are tried from top to bottom. A key also fits if it is the **beginning** of a stored key. Then the newest one that fits is taken. So the second line finds an older cache when the lock file has changed. Most packages are already there, and only the new ones are loaded.

```python
STORED = ["npm-v1-amd64-aaa", "npm-v1-amd64-bbb", "npm-v2-amd64-ccc"]


def restore(keys):
    for key in keys:
        fitting = [name for name in STORED if name.startswith(key)]
        if fitting:
            return fitting[-1]
    return None


print(restore(["npm-v1-amd64-aaa", "npm-v1-amd64-"]))
print(restore(["npm-v1-amd64-zzz", "npm-v1-amd64-"]))
print(restore(["pip-v1-amd64-"]))
```

Output:
```text
npm-v1-amd64-aaa
npm-v1-amd64-bbb
None
```

A stored cache **never changes**. If the key exists, `save_cache` does nothing. If a cache is broken, you cannot repair it. You raise `v1` to `v2` in the key, and a new one is created. This is why the key has such a part.

What do you put into it? For npm take `~/.npm`, the store of downloaded packages, together with `npm ci`. If you store `node_modules` itself, `npm ci` deletes it anyway. For Python take the folder of pip or a virtual environment, for Go the module and build cache.

### The workspace

```yaml
jobs:
  build:
    docker: [{ image: cimg/node:22.14 }]
    steps:
      - checkout
      - run: npm ci && npm run build
      - persist_to_workspace:
          root: .
          paths: [dist]
  deploy:
    docker: [{ image: cimg/base:current }]
    steps:
      - attach_workspace: { at: . }
      - run: ls dist
```

`persist_to_workspace` adds files, and `attach_workspace` in a later job brings them back. Between the two jobs there must be a chain of `requires`, or the files are not there yet. If two parallel jobs write the same file name, attaching ends with an error, so give each its own folder.

The most common mistake is to pass a build result through a **cache**. It often works. Then one day the deployment gets the program of another branch, because the key was the same. For a result that must be right, use the workspace.

### Artifacts

```yaml
  - store_artifacts:
      path: coverage
      destination: coverage-report
```

They appear in a tab of the job and can be downloaded. They are not for the next job. Do not store secrets in them, because everybody with access to the project can read them.

### Size matters

Packing, sending and unpacking take time. A cache of 2 GB that saves 30 seconds of installation and needs 60 seconds itself is a loss. Look at the times of the steps, and test once without the cache. How long the data is stored can be set in the plan settings, and storage counts toward the usage.

### Exercise

A job has `key: deps-{{ .Branch }}`. The first push on a branch takes long. After an update of a package, the job goes on installing the new package at every push. Explain both, and repair the key.

### Solution

The key contains only the branch, so a new branch finds nothing. After the update, the key is the same, so the old cache stays and is never replaced. The job loads the old state and adds the missing package each time. Use `deps-v1-{{ checksum "package-lock.json" }}` with `deps-v1-` as a second key to restore. All branches with the same lock file then share one cache.

### Key points

- Cache for speed, workspace for results, artifact for people.
- A cache cannot be changed; a version in the key helps to throw it away.
- Build the key from the lock file, with a shorter key as a fallback.
- The job must also work without the cache.

### Questions

Question: The deployment job needs the program from the build job. Cache or workspace, and why?
Answer: The workspace, because it passes files reliably to later jobs of the same workflow. A cache is only for speed. It can be missing or contain the result of another branch or an earlier run.

Question: You found a mistake in a cache and save it again, but nothing changes. Why?
Answer: Caches are immutable. If the key exists, saving is skipped. I raise a version number in the key, so that a new cache is created and the old one is no longer used.

Question: Why does restore_cache have a list of keys?
Answer: The first is exact, with the hash of the lock file. If it is not found, a shorter one fits the newest older cache by its beginning. This older cache contains most packages, so only the difference must be loaded.

Question: Does a cache always make a job faster?
Answer: No. Loading and storing take time too. With a very large folder or a fast installation, the cache can cost more than it saves. I compare the times of the steps with and without it.

## Test results and parallel tests
The tests take 20 minutes. People push, go for a coffee, forget the change and get the red mark when they are doing something else. With two features this becomes four minutes: test results that CircleCI understands, and splitting over several machines.

### Tell CircleCI what was tested

```yaml
  - run: npx jest --ci --reporters=default --reporters=jest-junit
  - store_test_results:
      path: junit.xml
```

Most test tools can write a report in the **JUnit format**, an XML file with name, duration and result of each test. After `store_test_results`, the dashboard shows the failed tests by name, and you do not have to search through 3,000 lines. CircleCI also collects the durations, finds slow tests and marks **flaky** ones, which are red and green for the same commit.

### Splitting

```yaml
jobs:
  test:
    docker:
      - image: cimg/node:22.14
    parallelism: 4
    steps:
      - checkout
      - run: npm ci
      - run:
          name: My part of the tests
          command: |
            circleci tests glob "tests/**/*.test.js" |
              circleci tests run --split-by=timings \
                --command="xargs npx jest --ci --reporters=jest-junit"
      - store_test_results:
          path: junit.xml
```

`parallelism: 4` starts four equal copies of the job. By itself, each would run **all** tests. The splitting is done by the command: `circleci tests glob` lists the files, and `circleci tests run` gives each copy its part. Each copy knows its number from `CIRCLE_NODE_INDEX`, 0 to 3, and the total from `CIRCLE_NODE_TOTAL`.

`--split-by=timings` uses the stored durations of earlier runs. Without it, the files are divided by name. The difference is large:

```python
FILES = {
    "a": 300, "b": 240, "c": 20, "d": 20,
    "e": 30, "f": 10, "g": 20, "h": 200,
}


def by_name(copies):
    parts = [0] * copies
    for position, name in enumerate(sorted(FILES)):
        parts[position % copies] += FILES[name]
    return parts


def by_time(copies):
    parts = [0] * copies
    for seconds in sorted(FILES.values(), reverse=True):
        parts[parts.index(min(parts))] += seconds
    return parts


print("by name:", by_name(4), "-> job takes", max(by_name(4)))
print("by time:", by_time(4), "-> job takes", max(by_time(4)))
```

Output:
```text
by name: [330, 250, 40, 220] -> job takes 330
by time: [300, 240, 200, 100] -> job takes 300
```

The job is finished when the slowest copy is finished. You also see a limit here: file `a` needs 300 seconds, and no number of copies makes the job faster than its longest file. Divide this file.

### More copies, less gain

Each copy repeats the preparation: start, checkout, installation. With two minutes of preparation and 16 minutes of tests you get:

```python
for copies in (1, 2, 4, 8, 16):
    wait = 2 + 16 / copies
    print(f"{copies:>2} copies: {wait:4.1f} min to wait, {wait * copies:4.0f} min paid")
```

Output:
```text
 1 copies: 18.0 min to wait,   18 min paid
 2 copies: 10.0 min to wait,   20 min paid
 4 copies:  6.0 min to wait,   24 min paid
 8 copies:  4.0 min to wait,   32 min paid
16 copies:  3.0 min to wait,   48 min paid
```

From 8 to 16 copies, one minute is saved and half as much again is paid. So shorten the preparation first, for example with a cache or an image of your own.

### Only the failed ones again

Because you use `circleci tests run` and store the results, the dashboard offers to repeat **only the failed tests**. After a short network failure, this takes seconds instead of minutes.

### Tests that depend on each other

When you split for the first time, some tests fail that were always green. They needed something that another test had left behind, such as a user in the database. Now this other test runs on a different machine. Splitting did not cause the mistake, it showed it. Let each test create what it needs. Do not solve it with a fixed order.

A flaky test is worse than none, because it teaches the team to ignore red. Take it out of the required run, give it an owner and a date, and repair the cause: fixed waiting times, shared data, the present time, dependence on order.

### Exercise

You change `parallelism` from 4 to 16, but the job is only 20 seconds faster. Name two likely reasons and how you check them.

### Solution

First, one slow file. The page of the job shows the duration for each copy. If 15 are done after one minute and one after five, divide its file. This also happens if no timings are stored, because then files are divided by name. Second, the preparation dominates. Compare the time of the steps before the tests with that of the test step. If the installation takes two minutes and the tests 20 seconds, more copies do not help.

### Key points

- `store_test_results` brings names, durations and flaky tests into the dashboard.
- `parallelism` only starts copies, and the split command divides the work.
- Split by timings, and store the results, or there are no timings.
- The slowest file and the preparation limit the gain.

### Questions

Question: You set parallelism to 4, but each copy runs all tests. Why?
Answer: Parallelism only starts four copies of the job. The files must be divided with circleci tests run or split, which gives each copy its part based on its index. Without this command all copies do the same.

Question: Why is splitting by timing data better than by name?
Answer: Names say nothing about duration, so one copy can get all slow files, and the job lasts as long as this copy. With timings from earlier runs, the parts have about the same duration. This needs stored test results.

Question: After splitting, some tests fail that were green before. What is the cause?
Answer: They depended on other tests, for example on data or an order. Now these run on another machine. I make each test independent by creating and cleaning up its own data.

Question: What do you do with a test that fails sometimes without a change in the code?
Answer: I treat it as a defect. I take it out of the blocking run so that red has a meaning again, give it an owner and look for the cause, usually timing, shared data or order. Automatic repetition alone hides real problems.

## Building and publishing images
Many projects deliver a container image. In CircleCI, a small puzzle comes with this: the job itself often runs in a container. How do you build an image inside a container? There are two ways.

### Way 1: remote Docker

```yaml
jobs:
  image:
    docker:
      - image: cimg/base:current
    environment:
      IMAGE: registry.example.com/shop
    steps:
      - checkout
      - setup_remote_docker
      - run:
          name: Log in
          command: |
            echo "$REGISTRY_PASSWORD" |
              docker login registry.example.com -u "$REGISTRY_USER" --password-stdin
      - run: docker build -t "$IMAGE:$CIRCLE_SHA1" .
      - run: docker push "$IMAGE:$CIRCLE_SHA1"
```

`setup_remote_docker` creates a separate machine with a Docker engine. The `docker` commands in your job talk to it. The folder with your code is sent there at `docker build`. This works well for building.

But a container that you start with `docker run` lives on the **other** machine. So two things do not work: `-v "$PWD:/app"` mounts a folder of the other machine and finds nothing, and `curl localhost:8080` in your step does not reach the container. For a short test you can run the command inside: `docker exec shop curl localhost:8080`.

### Way 2: the machine executor

```yaml
jobs:
  image:
    machine:
      image: ubuntu-2404:current
    steps:
      - checkout
      - run: docker compose up -d --wait
      - run: curl --fail localhost:8080/health
      - run: docker compose logs
```

Docker runs on the same machine as your commands. Folders and ports work as at home. The start takes a little longer. If your tests start containers, take this way.

### Which tag?

Give each image a tag that is unique: `$CIRCLE_SHA1`, the full commit hash. Then you can say for each running container which code is in it. In addition you can set `1.4.0` for people. Do not deploy `latest`, because nobody knows what it means tomorrow.

Build the image **once**, and use the same one for test, staging and production. If you build again for production, it is a different image: a package may have changed in between, and you ship something that was not tested.

### Faster builds

The machine for the build is empty, so Docker has no saved layers. Three ways help:

1. **Docker Layer Caching** of CircleCI: `docker_layer_caching: true` at `setup_remote_docker` or at `machine`. The layers are kept between runs. It costs extra per run, so check whether it pays off.
2. **The cache in the registry:**

```bash
docker buildx create --use
docker buildx build --push \
  --cache-from "type=registry,ref=$IMAGE:cache" \
  --cache-to "type=registry,ref=$IMAGE:cache,mode=max" \
  -t "$IMAGE:$CIRCLE_SHA1" .
```

3. **A good order in the Dockerfile:** the list of packages first, then the installation, then the code. Without this order, the other two help little.

### Check before you publish

Between build and push there is a good place for a scan for known vulnerabilities and a short start of the container. When the image is in the registry, others can use it already.

```yaml
      - run: docker build -t "$IMAGE:$CIRCLE_SHA1" .
      - run: ./scripts/scan.sh "$IMAGE:$CIRCLE_SHA1"
      - run: docker push "$IMAGE:$CIRCLE_SHA1"
```

### Exercise

This job fails with "connection refused". Why? Give two solutions.

```yaml
docker:
  - image: cimg/base:current
steps:
  - checkout
  - setup_remote_docker
  - run: docker build -t shop .
  - run: docker run -d -p 8080:8080 --name shop shop
  - run: curl --fail localhost:8080/health
```

### Solution

The container runs on the remote Docker machine, but `curl` runs in the job's container. `localhost` is therefore the wrong computer. Solution one: `docker exec shop curl --fail localhost:8080/health`, if `curl` is in the image, together with a short waiting loop. Solution two: change the job to the `machine` executor, where Docker and the commands share one system. The second one is better if more such tests will come.

### Key points

- Remote Docker is a separate machine: good for building, not for mounts and local ports.
- With `machine`, everything is on one system.
- One image per commit, built once and used everywhere.
- Layer caching helps only with a good order in the Dockerfile.

### Questions

Question: Why does a volume mount not work with setup_remote_docker?
Answer: The Docker engine runs on another machine. The path in the mount refers to that machine, where the project folder does not exist. I copy files with docker cp or in the build, or use the machine executor.

Question: Why should the image for production not be built again?
Answer: A new build can contain other packages or another base, so it is not what was tested. I build one image per commit, test it and promote exactly this one, best by its digest, through the environments.

Question: How do you pass the registry password safely to docker login?
Answer: It comes from a context or a cloud identity as an environment variable and goes in through standard input with --password-stdin. On the command line it could be seen in process lists and logs. Better still is a short-lived token by OIDC.

Question: Docker builds in CircleCI take ten minutes although only one line changed. What do you check?
Answer: Whether there is a layer cache at all, since every job gets a fresh machine. I switch on layer caching or use a cache in the registry. Then I check the Dockerfile: if the code is copied before the packages are installed, every change makes the installation run again.

## Secrets: contexts and short-lived access
The deployment job needs access to the cloud. If this key gets into the wrong hands, somebody else runs your servers. And a pipeline executes foreign code every day, for example in each installed package. So the question is not only where the key lies but which job can see it.

### Three places, one of them forbidden

- **In the configuration file:** never. It is in the Git history forever.
- **Project variables:** in the settings of the project. **Every** job of this project gets them, also the test job that installs foreign packages.
- **Contexts:** named groups of variables of the organization. Only jobs that name the context get them.

```yaml
workflows:
  main:
    jobs:
      - test
      - deploy:
          requires: [test]
          context: [shop-production]
          filters: { branches: { only: main } }
```

`test` knows nothing about the values in `shop-production`. A context can also be **restricted**: to security groups, so that only certain people can start such a job, to certain projects, or by an expression, for example only for the branch `main`. The last is important. The filter in the file above can be removed by anybody who may push a branch. The restriction of the context stands outside the repository, so it holds.

If a person without the right starts the workflow, the job ends as "unauthorized".

### Masking is no protection

CircleCI replaces known secret values in the output by stars. This helps against accidents. It does not help against intention, because a value that is written backward or in another encoding is not recognized. So avoid `set -x` and `printenv` in jobs with secrets, and trust only the question who can run code in this job.

### Better: no lasting key

A stored cloud key is valid until somebody changes it. With **OpenID Connect**, OIDC, no key is stored at all:

1. CircleCI gives each job a signed token that says: organization X, project Y, valid for a short time.
2. The job shows it to the cloud.
3. The cloud checks the signature and its rule: "project Y may use the role `deploy-shop`".
4. It returns access that ends after an hour or less.

```yaml
version: 2.1
orbs:
  aws-cli: circleci/aws-cli@5.1.0
jobs:
  deploy:
    docker: [{ image: cimg/aws:2024.03 }]
    steps:
      - checkout
      - aws-cli/setup:
          role_arn: arn:aws:iam::123456789012:role/deploy-shop
          region: eu-central-1
      - run: ./deploy.sh
```

The token is in the variable `CIRCLE_OIDC_TOKEN_V2`. The rule in the cloud is the critical point. It must check the project and not only the organization. This model shows it:

```python
from fnmatch import fnmatch

TOKEN = {"aud": "org-1", "sub": "org/org-1/project/blog/user/ana"}


def allowed(token, audience, subject):
    return token["aud"] == audience and fnmatch(token["sub"], subject)


print("rule for the organization:", allowed(TOKEN, "org-1", "org/org-1/*"))
print("rule for the shop project:", allowed(TOKEN, "org-1", "org/org-1/project/shop/*"))
```

Output:
```text
rule for the organization: True
rule for the shop project: False
```

With the first rule, the pipeline of the blog could deploy the shop.

### Pull requests from forks

In a public project, strangers send changes from their own copy, called a fork. If their runs received your secrets, a stranger could write `echo $KEY | rev` into the test. CircleCI therefore has a setting for passing secrets to builds from forks, and it is off. Leave it off. Tests must work without secrets.

### When a secret has leaked

Replace it at the service that issued it, then in the context. Look at what it was used for. Only then clean the log or the history. Practice the exchange once in quiet times, so that you know who is able to do it.

### Exercise

A project has the variables `AWS_KEY` and `NPM_TOKEN` in the project settings. There are the jobs `test`, `publish-package` and `deploy`. Improve this.

### Solution

Remove both from the project settings, because `test` gets them too. Create a context `shop-npm` with a token that may only publish this package, and use it only for `publish-package`. Replace the AWS key by OIDC with a role for this project, used in `deploy`. Restrict the context to the branch `main` or to the release group. Finally replace the old values at their services, because they were visible to foreign code for a long time.

### Key points

- Project variables reach every job, a context only the jobs that name it.
- Restrictions of the context hold even if somebody changes the configuration.
- OIDC replaces stored keys by access that ends soon.
- The rule in the cloud must name the project, not only the organization.

### Questions

Question: What is the difference between a project variable and a context?
Answer: A project variable is available in all jobs of one project. A context is a group of variables of the organization that only the named jobs get, and it can be used by several projects. It can also be restricted to groups, projects or conditions.

Question: Why is a short-lived identity token safer than a stored cloud key?
Answer: A stored key works until somebody replaces it, so a leak can be used for a long time. The OIDC token is made for one job, is valid only briefly and is bound to project and organization. There is no key that could be stolen from the settings.

Question: The deployment job has a filter for main. Is production protected by this?
Answer: Not alone. Whoever can push a branch can change the file and remove the filter in this branch. The protection must lie outside: a context restricted to main or to a group, a cloud rule for the project, and reviews for the main branch.

Question: Would you allow secrets for pull requests from forks?
Answer: No. The code of such a pull request is unknown and could send the values away. Tests for forks run without secrets. If something needs them, a member of the team starts it after reviewing the code.

## Reuse: commands, parameters, matrix and orbs
After a year the file has 900 lines. The same five steps for the installation stand in twelve jobs. Someone changes them in eleven. Format 2.1 has tools against this. They all work before the start: CircleCI expands them into a long simple file and then runs it.

### Commands: steps with a name

```yaml
version: 2.1
commands:
  install:
    description: Install packages with a cache
    parameters:
      folder:
        type: string
        default: "."
    steps:
      - restore_cache:
          keys:
            - npm-v1-{{ checksum "<< parameters.folder >>/package-lock.json" }}
      - run:
          working_directory: << parameters.folder >>
          command: npm ci
      - save_cache:
          key: npm-v1-{{ checksum "<< parameters.folder >>/package-lock.json" }}
          paths: [~/.npm]
jobs:
  test-web:
    docker: [{ image: cimg/node:22.14 }]
    steps:
      - checkout
      - install: { folder: web }
      - run: npm test --prefix web
```

A **command** is a list of steps with a name and **parameters**. The value is inserted with `<< parameters.folder >>`. The types are `string`, `boolean`, `integer`, `enum` for a fixed list, `steps` for a list of steps, `executor` and `env_var_name`. A parameter without a default must be given.

### Executors and jobs with parameters

```yaml
executors:
  node:
    parameters:
      version: { type: string }
    docker:
      - image: cimg/node:<< parameters.version >>
jobs:
  test:
    parameters:
      version: { type: string, default: "22.14" }
    executor:
      name: node
      version: << parameters.version >>
    steps: [checkout, install, run: npm test]
```

An **executor** with a name keeps the image in one place. A **job** with parameters can be used several times in a workflow. Give each use its own `name`, or they are called `test-1` and `test-2`.

### Matrix: all combinations

```yaml
workflows:
  main:
    jobs:
      - test:
          name: test-<< matrix.version >>
          matrix:
            parameters:
              version: ["20.19", "22.14", "24.0"]
      - publish:
          requires: [test-20.19, test-22.14, test-24.0]
```

One job for each value. With two parameters you get all combinations, so 3 versions and 4 databases are 12 jobs. Use `exclude` for combinations that make no sense. And ask what each one is for. If your program runs only on Node 24, test only Node 24.

Put version numbers in quotes. YAML reads `3.10` without quotes as the number 3.1, and then the wrong image is asked for.

### Orbs: packages of configuration

An **orb** is a published package with commands, jobs and executors.

```yaml
version: 2.1
orbs:
  node: circleci/node@6.3.0
jobs:
  test:
    docker: [{ image: cimg/node:22.14 }]
    steps:
      - checkout
      - node/install-packages
      - run: npm test
```

`node/install-packages` is a command from the orb with the name `node`, with a cache and everything else. An orb saves work for clouds, chat messages and known tools.

But an orb is **foreign code that runs in your job with your secrets**. So:

- Give the full version, `6.3.0`. With `6` or `volatile`, new code comes in without your doing.
- Published versions cannot be changed, which is good.
- There are certified ones by CircleCI, partner ones and community ones. The organization can switch off uncertified ones.
- Look at the source before use. If an orb only runs two lines of shell, write the two lines yourself.

Companies can write **private orbs**, which only their own organization sees. This is the way to give 60 projects the same deployment steps: one orb, with versions and tests.

### See what comes out

```bash
circleci config process .circleci/config.yml > expanded.yml
```

This prints the file after all commands, parameters and orbs have been expanded. If something surprises you, look here first.

### How much reuse?

Three equal lines are no problem. Make a command if a group of steps occurs several times **and** changes together. A file with six levels of parameters is harder to read than one with some repetition. A new colleague should understand it in ten minutes.

### Exercise

Two jobs differ only in the environment: `./deploy.sh staging` and `./deploy.sh production`. Write one job for both, and use it in a workflow with an approval in between.

### Solution

```yaml
jobs:
  deploy:
    parameters:
      target: { type: enum, enum: [staging, production] }
    docker: [{ image: cimg/base:current }]
    steps:
      - checkout
      - run: ./deploy.sh << parameters.target >>
workflows:
  main:
    jobs:
      - deploy: { name: staging, target: staging, context: [shop-staging] }
      - approve: { type: approval, requires: [staging] }
      - deploy:
          name: production
          target: production
          context: [shop-production]
          requires: [approve]
```

`enum` allows only these two words, so a typing mistake is found when the file is checked. Each use has its own context.

### Key points

- Commands, executors and jobs take parameters and are expanded before the start.
- A matrix creates a job for each combination.
- An orb is foreign code; give a full version and read it.
- `circleci config process` shows the real result.

### Questions

Question: What is an orb, and what do you look at before you use one?
Answer: An orb is a shared package with commands, jobs and executors. It runs in my jobs with my secrets, so I look at the publisher, read the source and give an exact version. For very small tasks I write the steps myself.

Question: What is the difference between a command and a job?
Answer: A command is a reusable list of steps inside a job and has no environment of its own. A job has an executor and is placed in a workflow. If I repeat steps in several jobs, I use a command. If I repeat the complete work with other values, I use a job with parameters.

Question: Why did a matrix with Python version 3.10 test version 3.1?
Answer: Without quotes, YAML reads 3.10 as a decimal number, and that is 3.1. The image tag is then wrong. Version numbers must always be written as text in quotes.

Question: How do you give 60 projects the same deployment steps?
Answer: With a private orb of the organization that contains the job, with versions and tests. Projects include a fixed version and pass their parameters. An improvement is published as a new version, and the projects are updated by automatic pull requests.
