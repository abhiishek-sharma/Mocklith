---
title: Containers and reusable parts
level: intermediate
---

## Service containers and jobs in a container
Your tests need a PostgreSQL database and a Redis server. You could install both in the job, start them and wait. Containers make this shorter: GitHub can start them beside your job and remove them afterwards. You should know what a container and an image are before this lesson.

### A database for the tests

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:17
        env:
          POSTGRES_PASSWORD: test
          POSTGRES_DB: shop_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 5s
          --health-timeout 3s
          --health-retries 10
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/test.sh
        env:
          DATABASE_URL: postgres://postgres:test@localhost:5432/shop_test
```

- `services` lists containers that live as long as the job. The name `postgres` is your choice.
- `env` sets variables **inside the container**. The image uses them to create the database.
- `ports` connects a port of the container to a port of the runner, so your steps reach it at `localhost`.
- `options` are passed to the command that creates the container. The health check asks the database whether it accepts connections.

The health check matters. GitHub waits until it reports success before it runs the first step. Without it, the container is started but the database is still preparing itself, and the first test fails now and then with "connection refused". Random failures of this kind are a classic.

The password `test` is not a secret. It protects an empty database that lives for three minutes on a machine that nobody can reach.

### Running the whole job in a container

By default steps run directly on the runner, which has many tools installed. With `container`, they run inside an image that you choose:

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    container:
      image: ghcr.io/example-org/build-tools:3.2
      credentials:
        username: ${{ github.actor }}
        password: ${{ secrets.GITHUB_TOKEN }}
    services:
      cache:
        image: redis:8
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/test.sh
        env:
          REDIS_URL: redis://cache:6379
```

This has two advantages. Developers can use the same image on their own computers, and the tools change only when you change the image. The `credentials` are needed only for private images.

Look at the address of Redis. When the job runs in a container, both containers are in one network and find each other **by the name of the service**. So the address is `cache` and no `ports` are needed. When the job runs directly on the runner, the address is `localhost` and `ports` are needed.

| Job runs | Address of the service | `ports` needed |
|---|---|---|
| on the runner | `localhost` | yes |
| in a container | the name of the service | no |

A wrong address is the most common error here. If "could not translate host name" appears, the job is probably not in a container. If `localhost` refuses the connection, it probably is.

### Limits

- Service containers and job containers need a **Linux** runner.
- A small image lacks tools. The checkout action works without `git`, but then it downloads an archive and there is no history. Actions written in JavaScript bring their own Node.js.
- The default shell in a container is `sh`, not bash. Write `shell: bash` only if the image has it.
- A service starts with the default command of its image. If you need more freedom, start the container yourself in a step.

### Using Compose instead

If your project already has a Compose file, use it. Docker Compose is installed on GitHub's Linux runners:

```yaml
steps:
  - uses: actions/checkout@v6
  - run: docker compose up --detach --wait db cache
  - run: ./scripts/test.sh
  - if: failure()
    run: docker compose logs
  - if: always()
    run: docker compose down --volumes
```

`--wait` returns when the containers are healthy. The advantage: the pipeline and the developers start the same thing in the same way.

### Exercise

A job runs with `container: node:24` and has the service `db` with the image `mysql:8.4` and the port line `3306:3306`. The tests connect to `localhost:3306` and fail. Correct it, and say which line you can delete.

### Solution

The job itself is in a container, so `localhost` is that container and not the runner. Connect to `db:3306`. The `ports` line can go, because containers in the same network reach each other directly. Also add a health check, for example `--health-cmd "mysqladmin ping"`, because MySQL takes several seconds to get ready.

### Key points

- `services` starts helper containers before the first step and removes them after the job.
- A health check makes GitHub wait until the service is ready.
- From the runner, use `localhost` with `ports`. From a job container, use the service name.
- Both features need a Linux runner.

### Questions

Question: How do you run integration tests against a real database in GitHub Actions?
Answer: I add a service container with the image of the database, set its test user through env, publish the port and add a health check. The tests connect to localhost, or to the service name if the job itself runs in a container. The database disappears with the job, so every run starts clean.

Question: Integration tests fail about one time in ten with "connection refused" at the start. What do you suspect?
Answer: The tests begin before the database is ready, because a started container is not yet a ready service. I add a health check through options, so that the steps wait for it, or a wait loop if I start the container myself.

Question: Why run a job in a container if the runner already has the tools?
Answer: The image fixes the versions of all tools, and developers can use the same one. The software on hosted runners is updated regularly, which can change a build without any change in the repository.

## Building and publishing container images
Many projects ship a container image. The pipeline must build it, give it a name that says what is inside, store it in a registry and not take ten minutes each time.

### A complete workflow

GitHub has its own registry at `ghcr.io`. The built-in token can log in to it.

```yaml
name: Image
on:
  push:
    branches: [main]
    tags: ["v*"]
  pull_request:

permissions:
  contents: read
  packages: write

jobs:
  image:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        if: github.event_name != 'pull_request'
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - id: meta
        uses: docker/metadata-action@v5
        with:
          images: ghcr.io/${{ github.repository }}
          tags: |
            type=sha
            type=ref,event=branch
            type=semver,pattern={{version}}
      - uses: docker/build-push-action@v6
        with:
          context: .
          push: ${{ github.event_name != 'pull_request' }}
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

Step by step:

1. `setup-buildx-action` prepares BuildKit, the builder that can use the caches below.
2. `login-action` signs in. For pull requests it is skipped, because nothing is pushed.
3. `metadata-action` works out the tags from the event and hands them on as an output.
4. `build-push-action` builds. For a pull request it only builds, which proves that the Dockerfile still works.

### Which tags

A **tag** is a movable name. Think about who needs which one:

| Event | Tags with this file |
|---|---|
| push to `main` | `sha-9fceb02`, `main` |
| tag `v2.4.0` | `sha-9fceb02`, `2.4.0`, and `latest` by default |
| pull request | built, not pushed |

Deploy with the commit tag, or better with the **digest**, which looks like `sha256:4f1c...` and always means exactly one image. The build step offers it as `steps.<id>.outputs.digest`. If you deploy `main` or `latest`, you cannot say later what was running, and a rollback has no target.

### The cache

A new runner has no image layers, so without help every build starts from nothing. `type=gha` stores the layers in the cache service of GitHub Actions. `mode=max` also stores the layers of the stages in a multi-stage build that do not reach the final image. The size limit and the branch rules of caches apply here too. Large images can fill the space, and then a cache in the registry is better: `type=registry,ref=ghcr.io/example-org/shop:buildcache`.

A cache helps only if the Dockerfile is in a good order: copy the lock file and install the packages first, and copy the source code after that.

### Several processors

For computers with other processors, add `platforms: linux/amd64,linux/arm64`. A processor that the runner does not have is then emulated, which needs `docker/setup-qemu-action` and is slow for compiled languages. GitHub also offers runners with Arm processors, so a matrix can build each platform on its own hardware, and a last job joins the results into one name.

### Test before you push

A build that succeeds does not mean that the program starts. Load the image into the local Docker, start it, and ask for its health page:

```yaml
- uses: docker/build-push-action@v6
  with:
    context: .
    load: true
    tags: shop:test
    cache-from: type=gha
- run: |
    docker run --detach --name shop --publish 8080:8080 shop:test
    curl --retry 10 --retry-connrefused --retry-delay 1 \
      --fail http://localhost:8080/health
- if: failure()
  run: docker logs shop
```

After this, a second build step with `push: true` takes everything from the cache and pushes it within seconds.

### Secrets in a build

If the build needs a token, for example for private packages, use a build secret. A build argument would stay visible in the history of the image.

```yaml
with:
  context: .
  secrets: |
    npm_token=${{ secrets.NPM_TOKEN }}
```

The Dockerfile reads it with `RUN --mount=type=secret,id=npm_token`.

### Exercise

A push to `ghcr.io` fails with "denied: permission_denied: write_package". The workflow has `permissions: contents: read`, and it logs in with `GITHUB_TOKEN`. What is missing? Name a second possible cause.

### Solution

The token lacks `packages: write`. If that is present and the error stays, the package was created earlier by hand or from another repository. Then the package's own settings must give this repository write access, under "Manage Actions access".

### Key points

- Log in, compute the tags, build with a cache, and push only outside pull requests.
- Deploy by commit tag or digest, never by `latest`.
- `type=gha` keeps layers between runs, and `mode=max` includes all stages.
- Start the image and check its health before you push it.

### Questions

Question: Which tags do you give an image in CI, and which one do you deploy?
Answer: One with the commit id for every build and one with the version for a release. I deploy by commit tag or digest, because they point to exactly one build. Tags such as latest move, so nobody can say what is running or roll back to it.

Question: Docker builds in CI take eight minutes although little changes. What do you do?
Answer: Each run starts on an empty machine, so I turn on a remote layer cache, such as type=gha or a registry cache, with mode=max. Then I order the Dockerfile so that dependencies are installed before the source is copied. For other processors I avoid emulation and use native runners.

Question: Why build the image on pull requests if you do not push it?
Answer: It shows that the Dockerfile still works with the change, before the merge. Pushing is left out because a pull request may contain untrusted code, and runs from forks have no write permission anyway.

## Reusable workflows
Your company has thirty services. Each repository has the same 120 lines of YAML, copied from the first one. Then the login to the registry changes, and somebody must edit thirty files. A **reusable workflow** holds the text once, and the others call it.

### Writing one

A workflow becomes reusable through the event `workflow_call`. It declares what it wants to receive:

```yaml
# .github/workflows/deploy.yml in example-org/pipelines
name: Deploy a service
on:
  workflow_call:
    inputs:
      service:
        required: true
        type: string
      environment:
        type: string
        default: staging
    secrets:
      deploy_key:
        required: true
    outputs:
      address:
        description: Where the service runs
        value: ${{ jobs.deploy.outputs.address }}

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: ${{ inputs.environment }}
    outputs:
      address: ${{ steps.run.outputs.address }}
    steps:
      - uses: actions/checkout@v6
      - id: run
        env:
          DEPLOY_KEY: ${{ secrets.deploy_key }}
          SERVICE: ${{ inputs.service }}
        run: |
          ./scripts/deploy.sh "$SERVICE"
          echo "address=https://$SERVICE.example.com" >> "$GITHUB_OUTPUT"
```

Inputs have a `type`, which is `string`, `number` or `boolean`. An output travels from the step to the job and from the job to the workflow.

### Calling it

The caller uses the workflow in place of the steps of a job:

```yaml
# .github/workflows/ci.yml in example-org/shop
jobs:
  deploy:
    uses: example-org/pipelines/.github/workflows/deploy.yml@v2
    permissions:
      contents: read
    with:
      service: shop
      environment: production
    secrets:
      deploy_key: ${{ secrets.SHOP_DEPLOY_KEY }}
  check:
    needs: deploy
    runs-on: ubuntu-latest
    steps:
      - env:
          ADDRESS: ${{ needs.deploy.outputs.address }}
        run: curl --fail "$ADDRESS/health"
```

The path always contains `.github/workflows`, because reusable workflows must be in that folder and not in a subfolder of it. For a file in the same repository, write `uses: ./.github/workflows/deploy.yml` without a version.

### What does not cross the border

- **Checkout**: the called workflow works with the repository of the **caller**. In the example, `./scripts/deploy.sh` must exist in `shop`. This surprises nearly everyone who writes the first one.
- **`env`** of the caller is not passed. Use inputs or `vars`.
- **Secrets** must be listed, or you write `secrets: inherit`, which passes all secrets that the caller can reach. Listing them shows what is really used.
- **Permissions**: the called workflow can have at most the rights of the calling job. It can lower them but not raise them.

### Reusable workflow or composite action

There is a second way to share: a **composite action**, which bundles steps. The next lesson shows how to write one.

| Question | Reusable workflow | Composite action |
|---|---|---|
| Contains | whole jobs | steps |
| Called | in place of the steps of a job | as one step in a job |
| Chooses runners and environments | yes | no, it uses those of the job |
| Several jobs in parallel | yes | no |
| Can read `secrets` | yes, when passed | no, pass them as inputs |
| In the log | separate jobs and steps | grouped under one step |

Choose a composite action for "prepare the tools" and a reusable workflow for "build, scan and deploy".

### Versions

If all callers use `@main`, one mistake stops the releases of all thirty services at once. Treat the shared workflow like a library: give it version tags, test it in a small repository, and let the callers move to the new version by themselves. Dependabot can suggest these updates. A private repository must also allow the access, under Settings, Actions, "Access".

### Do not hide too much

A shared workflow with twenty inputs and many conditions is harder to understand than two short copies. Share what is really the same, and what must be the same for security reasons. Leave the rest in the repositories.

### Exercise

Three workflows in one repository contain the same job: check out, install Node 24 with a cache, run `npm ci` and `npm run lint`. Make it reusable with one input for the Node version, 24 by default, and show the call.

### Solution

```yaml
# .github/workflows/lint.yml
on:
  workflow_call:
    inputs:
      node-version:
        type: string
        default: "24"
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: ${{ inputs.node-version }}
          cache: npm
      - run: npm ci
      - run: npm run lint
```

The call is a job with the single line `uses: ./.github/workflows/lint.yml`. No secrets are needed, so none are passed.

### Key points

- `on: workflow_call` makes a workflow reusable, with typed inputs, secrets and outputs.
- It is called as a job, and it checks out the repository of the caller.
- Secrets must be listed or inherited, and permissions can only be lowered.
- Refer to a version tag or commit, not to `main`.

### Questions

Question: When do you use a reusable workflow, and when a composite action?
Answer: A reusable workflow shares whole jobs, with their own runners, environments and approvals. A composite action shares a few steps inside a job of the caller. A common tool setup is a composite action, and a complete build and deploy process is a reusable workflow.

Question: A reusable workflow calls ./scripts/deploy.sh from its own repository, and the file is not found. Why?
Answer: The checkout in a called workflow gets the repository of the caller. The script is in the shared repository, so it is missing. I either check out the shared repository as well, with its version, or put the script into an action, because an action brings its own files.

Question: Forty repositories call a shared workflow at @main. What is the risk, and what do you change?
Answer: Every commit to that branch changes all forty pipelines at once, and anyone who can push there can run code with their secrets. I publish tagged versions or have callers pin a commit, protect the shared repository, and roll out updates step by step.

## Writing your own action
When the same steps appear in many jobs, or when some logic is too long for YAML, write an action. An action is a folder with a file `action.yml` that describes its inputs, its outputs and how it runs. There are three kinds.

| Kind | Made of | Good for | Runs on |
|---|---|---|---|
| Composite | steps like in a workflow | bundling commands and other actions | all systems |
| JavaScript | a Node.js program | logic, calls to APIs, clean-up at the end | all systems |
| Docker | an image | tools that need a special system | Linux only |

### A composite action

It can live in the same repository, for example at `.github/actions/setup-app/action.yml`:

```yaml
name: Set up the app
description: Installs Node.js and the packages
inputs:
  node-version:
    description: Version of Node.js
    default: "24"
outputs:
  app-version:
    description: Version from package.json
    value: ${{ steps.read.outputs.version }}
runs:
  using: composite
  steps:
    - uses: actions/setup-node@v6
      with:
        node-version: ${{ inputs.node-version }}
        cache: npm
    - run: npm ci
      shell: bash
    - id: read
      shell: bash
      run: |
        version=$(node -p "require('./package.json').version")
        echo "version=$version" >> "$GITHUB_OUTPUT"
```

In a composite action every `run` step must name its `shell`. The call:

```yaml
steps:
  - uses: actions/checkout@v6
  - id: app
    uses: ./.github/actions/setup-app
    with:
      node-version: "22"
  - run: echo "Version ${{ steps.app.outputs.app-version }}"
```

A local action is read from the workspace, so the checkout must come first. Files that belong to the action are found under `$GITHUB_ACTION_PATH`, for example `"$GITHUB_ACTION_PATH/check.sh"`.

### How inputs reach a program

For JavaScript and Docker actions, GitHub passes each input as an environment variable. The name is written in capitals, spaces become underscores, and `INPUT_` stands in front. Official helper packages read them for you, but nothing in it is magic. This is the core of an action that checks the title of a pull request:

```javascript
import { appendFileSync, readFileSync } from "node:fs";

process.env["INPUT_MAX-LENGTH"] = "20";
process.env.GITHUB_OUTPUT = "output.txt";

function getInput(name) {
  return (process.env[`INPUT_${name.toUpperCase()}`] ?? "").trim();
}

function setOutput(name, value) {
  appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

const title = "Repair the search for empty words";
const limit = Number(getInput("max-length"));
setOutput("length", title.length);
if (title.length > limit) {
  console.log(`::error::The title has ${title.length} characters, limit ${limit}`);
}
console.log(readFileSync("output.txt", "utf8").trim());
```

Output:
```text
::error::The title has 33 characters, limit 20
length=33
```

The first two lines of settings stand for what GitHub does. The line with `::error::` is a **workflow command**. GitHub reads it from the output of the program and shows it as an error on the page of the run. In a real action, set `process.exitCode = 1` as well, because the message alone does not fail the step.

The `action.yml` of a JavaScript action names the main file:

```yaml
name: Check the title
description: Fails when the title of a pull request is too long
inputs:
  max-length:
    description: Largest number of characters
    default: "72"
runs:
  using: node24
  main: dist/index.js
```

GitHub does not run `npm install` for an action. It downloads the repository and starts the file. So you must commit the finished program with all its packages in one file, normally in `dist/`, made by a bundler. A check in CI should build it again and compare, so that the committed file matches the source.

### Testing and releasing

- Move the logic into functions and test them with normal unit tests.
- Add a workflow to the action's repository that calls the action itself with `uses: ./` and checks its outputs.
- Release with tags. The custom is a full tag such as `v2.3.1` and a movable tag `v2`, which you move to the newest `2.x` release. Users who want safety pin the commit.
- Describe the inputs, the outputs and the needed `permissions` in the README.

### Before you write one

Ask whether a script in the repository is enough. A script runs on every computer and in every CI service. An action is right when several repositories need the same step, or when it must talk to GitHub.

### Exercise

Write a composite action with an input `file`. It fails with a clear message if the file does not exist, and otherwise sets the output `lines` to the number of lines.

### Solution

```yaml
name: Count lines
description: Counts the lines of a file
inputs:
  file:
    description: Path of the file
    required: true
outputs:
  lines:
    description: Number of lines
    value: ${{ steps.count.outputs.lines }}
runs:
  using: composite
  steps:
    - id: count
      shell: bash
      env:
        FILE: ${{ inputs.file }}
      run: |
        if [ ! -f "$FILE" ]; then
          echo "::error::The file $FILE does not exist"
          exit 1
        fi
        echo "lines=$(wc -l < "$FILE" | tr -d ' ')" >> "$GITHUB_OUTPUT"
```

The input goes through `env`, so a file name with strange characters cannot become a command. `required: true` is only information for people, because GitHub does not stop a call without the input. The test for the file covers that case.

### Key points

- An action is a folder with an `action.yml`, as composite, JavaScript or Docker.
- Composite actions need `shell` on every `run` step.
- Inputs arrive as `INPUT_` variables, and outputs go to `$GITHUB_OUTPUT`.
- A JavaScript action must contain its packages, because GitHub installs nothing.

### Questions

Question: Which kinds of actions exist, and how do you choose?
Answer: Composite actions bundle steps, JavaScript actions run a Node.js program, and Docker actions run an image. I use composite for sharing commands, JavaScript for logic and API calls on all systems, and Docker when a tool needs its own Linux environment. Docker actions start more slowly and run only on Linux.

Question: Why is the dist folder committed in JavaScript actions?
Answer: GitHub downloads the repository of the action and starts the file named under main without installing packages. So the program and its dependencies must be in the repository, usually bundled into one file. CI should check that it matches the source.

Question: How do you version an action for others?
Answer: Each release gets a full version tag, and a major tag such as v2 is moved to the newest compatible release. Breaking changes get a new major version. Users can pin the full commit id if they do not want to trust a movable tag.

Question: A local action at ./.github/actions/setup is not found. What did you forget?
Answer: The checkout step. A local action is read from the workspace of the runner, which is empty until the repository has been checked out.
