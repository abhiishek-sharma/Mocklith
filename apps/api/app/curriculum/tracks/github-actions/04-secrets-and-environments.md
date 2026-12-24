---
title: Secrets, permissions and environments
level: intermediate
---

## Secrets and configuration variables
A deployment needs a password for the server. If you write it into the workflow file, everyone who can read the repository has it, and it stays in the Git history even after you delete the line. GitHub stores such values for you, outside the code.

### Two kinds of settings

A **secret** is stored encrypted. After you save it, nobody can read it back on the website, you can only replace it. A **configuration variable** is for values that are not sensitive, such as an address or a region, and it stays readable.

```yaml
steps:
  - uses: actions/checkout@v6
  - name: Upload the report
    env:
      API_URL: ${{ vars.REPORT_URL }}
      API_TOKEN: ${{ secrets.REPORT_TOKEN }}
    run: ./scripts/upload.sh
```

You create them under Settings, "Secrets and variables", or with the command line tool: `gh secret set REPORT_TOKEN` asks for the value, so that it does not land in your shell history. `gh variable set REPORT_URL --body "https://reports.example.com"` sets a variable.

### Three places

| Level | Who can use it | Example |
|---|---|---|
| Organization | the repositories that you choose | token for a shared package registry |
| Repository | all workflows of one repository | token of a test service |
| Environment | only jobs that name this environment | password of production |

If the same name exists at several levels, the closest one wins: environment, then repository, then organization. So a job that names the environment `staging` and one that names `production` can both read `DATABASE_URL` and get different values.

### Give a secret to one step

Put a secret into the `env` of the single step that needs it, not of the whole job. Every program in a step can read its environment, and that includes foreign code such as the install scripts of your packages. If `npm ci` runs in a step that has the production password, each of your dependencies could read it.

Hand a secret to a program through the environment or through standard input. An argument on the command line can be seen by other processes on the machine.

```yaml
- env:
    REGISTRY_TOKEN: ${{ secrets.REGISTRY_TOKEN }}
  run: |
    echo "$REGISTRY_TOKEN" |
      docker login registry.example.com --username ci --password-stdin
```

### What masking does and does not do

GitHub replaces secret values in the log with `***`. This protects you from accidents, not from intent. The search is for the exact text. If a script encodes, cuts or reverses the value, the result is visible:

```bash
secret="blue-harbor-42"
mask() { sed "s/$secret/***/g"; }

echo "token is $secret" | mask
echo "token is $secret" | base64 | mask
echo "token starts with ${secret:0:4}" | mask
```

Output:
```text
token is ***
dG9rZW4gaXMgYmx1ZS1oYXJib3ItNDIK
token starts with blue
```

If your script creates a sensitive value itself, such as a session token, register it: `echo "::add-mask::$TOKEN"`. From then on it is hidden too. Do not store a whole JSON document as one secret, because the single fields inside it are not masked. Store the fields separately.

### Rules of the platform

- A secret that does not exist gives an **empty text** and no error. A spelling mistake therefore shows up as "login failed". Check for it at the start of a script: `: "${API_TOKEN:?is missing}"`.
- Secrets cannot be used directly in an `if`. Copy the test into a variable first: `env: HAS_TOKEN: ${{ secrets.TOKEN != '' }}`, and then compare `env.HAS_TOKEN == 'true'`.
- Workflows for pull requests from forks get no secrets.
- Workflows that Dependabot starts get only the separate Dependabot secrets.
- Anyone who may push a workflow file to the repository can write a job that uses its secrets. Write access is therefore close to access to the repository secrets.

### When a secret has leaked

Deleting the log or the commit is not enough, because someone may have copied the value. First make a new value at the service and revoke the old one. Then update the secret, look at the service's log for misuse, and only then clean up.

### Exercise

A job has `env: DB_PASSWORD: ${{ secrets.DB_PASSWORD }}` at the top, and its steps are checkout, `npm ci`, `npm test`, and `node migrate.js`. Only the migration uses the database. Improve the job, and make a missing secret visible.

### Solution

```yaml
steps:
  - uses: actions/checkout@v6
  - run: npm ci
  - run: npm test
  - name: Migrate the database
    env:
      DB_PASSWORD: ${{ secrets.DB_PASSWORD }}
    run: |
      : "${DB_PASSWORD:?The secret DB_PASSWORD is not set}"
      node migrate.js
```

The install scripts and the tests no longer see the password. The line with the colon ends the script with this message if the variable is empty.

### Key points

- Secrets are encrypted and cannot be read back, and variables are for values that may be seen.
- The closest level wins: environment, repository, organization.
- Masking replaces the exact text only, so encoded or cut values stay visible.
- A missing secret is an empty text, and a leaked one must be replaced at the service.

### Questions

Question: Where do you store a database password for a workflow, and how does a step get it?
Answer: As a secret, at best in the environment that needs it, for example production. The step reads it with secrets.NAME in its own env block and uses the shell variable. It should not be set for the whole job, because every program in the job could read it.

Question: Can a developer with write access read the value of a repository secret?
Answer: Not on the website, but in practice yes. They can push a workflow that uses the secret and sends it somewhere or prints it in an encoded form, which masking does not catch. Important secrets belong in an environment that is limited to protected branches and needs approval.

Question: A secret was printed in a public log. What do you do first?
Answer: I revoke it at the service and create a new one, because it must be treated as known to others. Then I update the stored secret, check the service for misuse, delete the log and fix the step that printed it.

Question: A login fails in the workflow although the token is right. What simple mistake could be the reason?
Answer: The name of the secret is misspelled, or it exists only in an environment that the job does not name, or the run comes from a fork. In all these cases the expression gives an empty text without an error.

## The built-in token and its permissions
Many workflows talk to GitHub itself: they fetch the code, write a comment, create a release or push an image. For this, GitHub makes a fresh token for every job. It is called `GITHUB_TOKEN`, and you do not have to create or store anything.

### Using it

The token is in `secrets.GITHUB_TOKEN` and also in `github.token`. It works for this one repository and expires when the job ends. The command line tool `gh` is installed on GitHub's runners and reads it from `GH_TOKEN`:

```yaml
on:
  issues:
    types: [opened]
permissions:
  issues: write
jobs:
  greet:
    runs-on: ubuntu-latest
    steps:
      - env:
          GH_TOKEN: ${{ github.token }}
          NUMBER: ${{ github.event.issue.number }}
          REPO: ${{ github.repository }}
        run: |
          gh issue comment "$NUMBER" --repo "$REPO" \
            --body "Thank you. We will look at this within two days."
```

Actions can use the token without being told, because `github.token` is a normal default for their inputs. So the token is available to every action that you run.

### Permissions

The section `permissions` says what the token may do. Each area has the value `read`, `write` or `none`:

| Permission | With `write` a job can |
|---|---|
| `contents` | push commits and tags, create releases |
| `pull-requests` | comment on pull requests, change labels |
| `issues` | create and comment on issues |
| `packages` | publish packages and container images |
| `deployments` | record deployments |
| `checks`, `statuses` | report results on a commit |
| `security-events` | upload the results of a security scan |
| `id-token` | ask for an identity token for a cloud |

There is one rule that you must know: as soon as you name **one** permission, all that you did not name are set to `none`. The example above can write issues, but it cannot even read the code of a private repository.

You can set `permissions` for the whole workflow and again for a job. The job's version replaces that of the workflow completely, it is not added to it.

```yaml
permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/test.sh
  release:
    needs: test
    if: startsWith(github.ref, 'refs/tags/v')
    permissions:
      contents: write
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - env:
          GH_TOKEN: ${{ github.token }}
        run: gh release create "$GITHUB_REF_NAME" --generate-notes
```

This is the shape to aim for: read access at the top, and one small job with more rights. If a package in the test job is malicious, it cannot push to your repository.

If a workflow has no `permissions`, the default of the repository or organization applies. In newer repositories it allows only reading, but in old ones it may allow writing nearly everywhere. You cannot see this in the file, so always write the section.

### Typical errors

- `Resource not accessible by integration` or a status 403 means that the token lacks a permission. The documentation of the API call names the needed one.
- `Repository not found` at the checkout of a private repository often means that `contents: read` is missing, because another permission was named.
- Runs from forks have a read-only token, whatever the file says.

### When the built-in token is not enough

The token cannot reach other repositories, and what it does starts no new workflows. For these cases there are two alternatives:

- A **GitHub App**: you install it in chosen repositories with chosen rights, and a step exchanges its key for a token that is valid for one hour. This is the better way for organizations, because it does not depend on a person.
- A **fine-grained personal access token**: it belongs to a person, is limited to chosen repositories, and has an end date. It stops working when the person leaves.

> The checkout action stores the token in the working copy, so that later `git` commands can use it. If the job never pushes, set `persist-credentials: false`. Then a later step cannot take the token from there.

### Exercise

A workflow runs tests on pull requests and then writes a comment with the test coverage. Write the `permissions` for a workflow with the jobs `test` and `comment`. Say what happens for a pull request from a fork.

### Solution

```yaml
permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/test.sh
  comment:
    needs: test
    permissions:
      pull-requests: write
    runs-on: ubuntu-latest
    steps:
      - run: echo "write the comment here"
```

For a fork, the token is read-only, so the comment fails with 403. Skip the job for forks, or write the numbers into the job summary, which needs no permission at all.

### Key points

- Every job gets its own `GITHUB_TOKEN`, valid for this repository and this job.
- Naming one permission sets all others to `none`.
- Set `contents: read` at the top and give more rights only to the job that needs them.
- For other repositories, or to start further workflows, use a GitHub App.

### Questions

Question: What is GITHUB_TOKEN, and why is it better than a personal token?
Answer: It is a token that GitHub creates for each job. It works only for the current repository, has only the permissions in the workflow and expires after the job. A personal token lives longer, reaches everything its owner allows and stops working when that person leaves.

Question: After you added permissions: packages: write, the checkout of a private repository fails. Why?
Answer: Naming one permission sets all the others to none, so contents: read is gone. I add contents: read next to it.

Question: Why should a workflow declare permissions even if everything works without them?
Answer: Without the section, the default of the repository applies, which may include write access. A compromised dependency or action in any job could then push code. Declaring read access and giving write access to a single job limits the damage.

Question: How can a workflow open a pull request in another repository?
Answer: Not with GITHUB_TOKEN, because it is limited to its own repository. I use a GitHub App that is installed in the target repository with only the needed rights, and create a short-lived token from it in the job.

## Environments, approvals and concurrency
Deploying is different from testing. A wrong test run costs nothing, but a wrong deployment reaches users. You want to know who released what, you may want a person to agree, and two deployments must never run over each other.

### Environments

An **environment** is a named target such as `staging` or `production`. You create it in the settings of the repository, and a job names it:

```yaml
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: production
      url: https://shop.example.com
    steps:
      - uses: actions/checkout@v6
      - env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
        run: ./scripts/deploy.sh production
```

This does three things. GitHub records the deployment, so the page of the repository shows which commit is live. The job can read the secrets of this environment. And the **protection rules** of the environment apply before the job starts:

- **Required reviewers**: the job waits until one of the listed people approves. You can forbid that a person approves their own run.
- **Wait timer**: the job waits for a number of minutes.
- **Deployment branches and tags**: only the named branches may deploy, for example `main`.

A waiting job uses no machine. If nobody approves, it fails after 30 days. Some of these rules are available for private repositories only on certain plans, so check yours.

The rule about branches is the most valuable one for security. A secret of the repository can be used from any branch. A secret of `production` can be used only by a job that names the environment, and only from an allowed branch. So a person who pushes a changed workflow to a feature branch gets nothing.

> If a workflow names an environment that does not exist, GitHub creates it, without any rules. A spelling mistake such as `prodution` gives you an unprotected deployment with empty secrets.

### Concurrency: one at a time

Two merges land within a minute, so two deployments start. The first may finish last and put the older code live. `concurrency` prevents this. Runs or jobs with the same **group** name do not run together:

```yaml
concurrency:
  group: deploy-production
  cancel-in-progress: false
```

With `cancel-in-progress: false`, the second one waits for the first. By default only one can wait in a group. If a third arrives, it takes the place of the waiting one, which is cancelled. For deployments this is right: you want the newest version, and versions in between can be skipped.

For tests you want the opposite. When a new commit arrives on a pull request, the result for the old commit is worthless:

```yaml
concurrency:
  group: >-
    tests-${{ github.event_name == 'pull_request' && github.ref || github.run_id }}
  cancel-in-progress: true
```

For a pull request, the group contains its branch, so pull requests do not stop each other. In all other cases the group contains the number of the run, which is different each time, so nothing waits and nothing is cancelled. On `main` every commit keeps its result.

| Situation | Group | Cancel the running one? |
|---|---|---|
| Tests of a pull request | one for each branch | yes |
| Tests on `main` | one for each run | no, nothing is shared |
| Deployment | one fixed name for each target | no |
| Changes to infrastructure | one fixed name for each target | never |

Never cancel a deployment or a tool such as Terraform in the middle. A system that is half changed is worse than an old one.

### A chain of environments

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: echo "build and upload the package"
  staging:
    needs: build
    environment: staging
    runs-on: ubuntu-latest
    steps:
      - run: echo "deploy and check staging"
  production:
    needs: staging
    environment: production
    concurrency: deploy-production
    runs-on: ubuntu-latest
    steps:
      - run: echo "deploy the same package"
```

With a required reviewer on `production`, this is continuous delivery. Remove the reviewer, and it is continuous deployment. The workflow file stays the same.

### Exercise

A workflow has `concurrency: deploy` at the top, and the workflow contains both the tests and the deployment. The team complains that tests on pull requests wait for each other, and that a test run was cancelled by another pull request. Explain, and repair it.

### Solution

The group is the same for all branches, so in the whole repository only one run is active and one waits. A third run removes the waiting one. Give the deploy job its own group, and the tests one for each branch:

```yaml
concurrency:
  group: >-
    ci-${{ github.event_name == 'pull_request' && github.ref || github.run_id }}
  cancel-in-progress: true
jobs:
  deploy:
    concurrency:
      group: deploy-production
      cancel-in-progress: false
    runs-on: ubuntu-latest
    steps:
      - run: ./scripts/deploy.sh
```

### Key points

- An environment records deployments, holds its own secrets and applies protection rules.
- Limit `production` to protected branches and require a reviewer.
- `concurrency` lets one run of a group work at a time, and only one waits by default.
- Cancel old test runs, but never cancel a deployment halfway.

### Questions

Question: What does an environment give you that a repository secret does not?
Answer: Its secrets are available only to jobs that name the environment and only from allowed branches, after required reviewers have approved. It also records which commit was deployed when. A repository secret can be used by any workflow on any branch.

Question: Two merges happen within a minute. How do you make sure that the newer code ends up in production?
Answer: I give the deploy job a concurrency group with cancel-in-progress set to false. The second deployment waits for the first and then runs, so the order is kept. If more arrive, only the newest waits, which is what I want.

Question: Why cancel old runs for tests and not for deployments?
Answer: The test result of an outdated commit has no value, so cancelling saves time. A deployment that is stopped in the middle can leave a mixture of old and new parts, so it must finish.

Question: A job waits for approval, and someone says that anybody could just change the workflow file to avoid it. Is that right?
Answer: The rule belongs to the environment, not to the file. A changed file that names no environment gets no secrets of production. A changed file that names it must still pass the reviewers and the branch rule. It only works if the production credentials are stored nowhere else.
