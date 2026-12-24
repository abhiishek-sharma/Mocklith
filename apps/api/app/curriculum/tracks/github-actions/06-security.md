---
title: Security and runners
level: advanced
---

## Untrusted input and pull requests from strangers
A workflow runs commands on a machine that may hold your secrets. In a public repository, any person in the world can open a pull request, choose its title, its branch name and its code. An attacker looks for a way to turn one of these into a command in your workflow. Two mistakes make it possible.

### Mistake one: pasting text into a script

This step looks harmless:

```yaml
- run: echo "Checking ${{ github.event.pull_request.title }}"
```

GitHub replaces the expression **before** the shell starts, so the title becomes part of the program. This script does the same replacement with a hostile title:

```bash
title='Fix"; echo "commands of a stranger run here'
printf 'echo "Checking %s"\n' "$title" > unsafe.sh
echo "unsafe:"
bash unsafe.sh
echo "safe:"
TITLE="$title" bash -c 'echo "Checking $TITLE"'
```

Output:
```text
unsafe:
Checking Fix
commands of a stranger run here
safe:
Checking Fix"; echo "commands of a stranger run here
```

The quotation mark in the title closed the text, and the rest became a second command. A real attacker would send your token to a server. This is called **script injection**. In the safe version, the shell gets the title as the value of a variable. It is data, whatever it contains. So the rule is:

```yaml
- env:
    TITLE: ${{ github.event.pull_request.title }}
  run: echo "Checking $TITLE"
```

Text that strangers control includes titles, descriptions, comments, branch names (`github.head_ref`), commit messages, names and e-mail addresses of authors, and the names of changed files. The same danger exists in actions that take a script as an input, and in `inputs` of a manual workflow. If you always use `env`, you do not have to think about which value is safe.

### Mistake two: running foreign code with your rights

The event `pull_request` is built for strangers. For a fork, GitHub gives the job a read-only token and no secrets. Their code may run, but there is nothing to steal. For people who contribute for the first time, a maintainer must also approve the run, depending on the settings.

Some jobs need more: to add a label or to write a comment on a pull request from a fork. For them there is `pull_request_target`. It uses the workflow file from the default branch of **your** repository, with a token that can write and with access to secrets. That is safe as long as the job works only with facts about the pull request, such as its number.

It becomes dangerous with two extra lines:

```yaml
on: pull_request_target
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          ref: ${{ github.event.pull_request.head.sha }}
      - run: npm ci && npm test
```

Now the stranger's code is on the machine, and `npm ci` executes the install scripts that the stranger wrote, next to your secrets and a token with write access. **Never combine `pull_request_target` with code from the pull request.** It does not matter that you run only the linter. Its configuration file can also contain code.

### The safe way with two workflows

If the tests produce a report that should become a comment, split the work:

1. A workflow on `pull_request` runs the tests without rights and uploads the report as an artifact.
2. A second workflow on `workflow_run` starts when the first is finished. It has write access, downloads the artifact, and writes the comment. It never runs code from the pull request.

Treat the artifact in the second workflow as untrusted too. The stranger's code created it. Read numbers from it, check that they are numbers, and do not execute or source it.

### Other doors

- A **self-hosted runner** in a public repository lets strangers run code in your network. The lesson about runners explains it.
- A **label as permission** ("run the tests when a maintainer adds `safe`") has a gap: new commits can arrive after the label. Remove the label at each new commit, or tie the permission to one commit.
- **Caches** can carry harm from one run to another. A release job should not restore a cache that less trusted jobs can write.

> Scan your workflows for these patterns automatically. GitHub's code scanning supports workflow files, and there are open source linters that find script injection and dangerous events.

### Exercise

Find the two problems in this step of a workflow on `issue_comment`, and repair them: `run: ./scripts/deploy-preview.sh ${{ github.event.comment.body }}`. The idea is that a maintainer writes `/preview staging`.

### Solution

```yaml
jobs:
  preview:
    if: >
      startsWith(github.event.comment.body, '/preview ') &&
      contains(fromJSON('["OWNER", "MEMBER"]'),
               github.event.comment.author_association)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - env:
          BODY: ${{ github.event.comment.body }}
        run: |
          target="${BODY#/preview }"
          case "$target" in
            staging|demo) ./scripts/deploy-preview.sh "$target" ;;
            *) echo "Unknown target"; exit 1 ;;
          esac
```

First, the comment was pasted into the script. Second, anyone who can comment could start it. Now only owners and members count, the text is data, and only two known values are accepted.

### Key points

- Expressions are pasted into the script, so pass untrusted text through `env` and quote it.
- `pull_request` from a fork has no secrets and a read-only token.
- Never check out and run pull request code in `pull_request_target`.
- Split work into an unprivileged run and a privileged one that handles only data.

### Questions

Question: What is script injection in GitHub Actions, and how do you prevent it?
Answer: An expression such as the pull request title is inserted into the run script before the shell reads it. A crafted title can close the quotes and add commands, which run with the job's token and secrets. I put the value into an environment variable and use the quoted variable, so the shell treats it as data.

Question: What is the difference between pull_request and pull_request_target?
Answer: pull_request runs the version from the pull request, and for forks it has no secrets and a read-only token. pull_request_target uses the workflow of the default branch with secrets and possibly write access, also for forks. It is meant for labels and comments, and it must never run code from the pull request.

Question: How can you comment test results on pull requests from forks safely?
Answer: The tests run on pull_request without rights and upload the result as an artifact. A second workflow, started by workflow_run, has permission to write comments and only reads the artifact. It checks the content, because the artifact comes from untrusted code.

Question: Is it safe to run only a linter on fork code in a pull_request_target workflow?
Answer: No. Linters load configuration files, plugins and sometimes package scripts from the checked out code, and all of these can execute commands. Any tool that reads the foreign repository may run foreign code.

## Pinning actions and protecting the supply chain
Your workflow is ten lines long, but it runs thousands of lines that others wrote: actions, packages, base images and tools. All of this is your **supply chain**. If one part is taken over by an attacker, the harmful code runs inside your job, with your token and your secrets.

### A version tag can move

`uses: example-org/setup-tool@v3` names a Git tag. Whoever controls that repository can move the tag to other code at any time. This has happened with widely used actions: an attacker got access, moved the tags, and the changed code printed the secrets of thousands of repositories into their logs. Nobody had changed a line in their own workflow.

A full commit id cannot be moved:

```yaml
steps:
  - uses: example-org/setup-tool@3f1c2a9b8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a # v3.4.1
```

This is called **pinning**. The comment tells people which version it is. A short id is not accepted. Pinning has a price: security fixes do not arrive by themselves. So let a tool update the pins with a pull request that you can read. Dependabot is built into GitHub and updates the id and the comment:

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
    cooldown:
      default-days: 7
    groups:
      actions:
        patterns: ["*"]
```

`groups` puts all updates into one pull request. `cooldown` waits some days after a release before it suggests it, because harmful versions are often discovered within the first days.

| Reference | Who can change what runs | Use for |
|---|---|---|
| `@main` | anyone who can push there, at any time | never |
| `@v3` | the owner, by moving the tag | your own and trusted owners |
| full commit id | nobody | all others, and all jobs with secrets |

An organization can enforce this. In the settings you can allow only actions of chosen owners and demand full commit ids.

### Choose fewer actions

Before you add an action, ask whether three lines of shell do the same. If you add one, look at its source, its owner and its activity. An action also has dependencies of its own, so a pinned composite action can still call an unpinned one inside.

### Your packages

- Install exactly what the lock file says: `npm ci` instead of `npm install`, or `pip install --require-hashes -r requirements.txt`.
- Give the install step no secrets, because install scripts of packages run there.
- Pin base images in Dockerfiles by digest, and let Dependabot update them too.
- Check the changes of dependencies in a pull request with `actions/dependency-review-action`, which can block a known vulnerable version.

### Proving where a build came from

The person who downloads your program wants to know that it really came from your pipeline and was not replaced on the way. An **attestation** answers this. It is a signed statement: "the file with this fingerprint was built by this workflow, from this commit".

```yaml
jobs:
  build:
    permissions:
      contents: read
      id-token: write
      attestations: write
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/build.sh
      - uses: actions/attest-build-provenance@v3
        with:
          subject-path: dist/shop.tar.gz
```

Anyone can check the file afterwards:

```bash
gh attestation verify shop.tar.gz --repo example-org/shop
```

There is no key to store. The job proves its identity with a short-lived token, and the signature is bound to that. An attestation says where a file came from. It does not say that the code is free of errors. It helps only if somebody checks it, for example the deployment, which refuses images without a valid one.

A related document is the **SBOM**, the list of all components inside a program. When a new vulnerability becomes known, you can search your SBOMs and know within minutes which releases are affected.

### Publishing without a stored token

Package registries for several languages support **trusted publishing**. You register your repository and workflow at the registry, and the job then signs in with its identity token. A stored publishing token, which could be stolen, is no longer needed.

### Exercise

Rate these three lines for a job that has the publishing token of your company: `actions/checkout@v6`, `someone/upload-everywhere@main`, and `run: curl https://tools.example.com/install.sh | bash`. Improve each one.

### Solution

The first is from GitHub itself, so a tag is acceptable, although a pinned commit is better in a job with a secret. The second is the worst: an unknown owner and a branch that moves with every push. Replace it with the official command line tool of the registry, or read its code and pin a commit. The third runs whatever the server sends today. Download a fixed version, compare its checksum with one that is written in your repository, and only then run it.

### Key points

- Tags can be moved, and a full commit id cannot, so pin actions in jobs that have secrets.
- Let Dependabot update the pins, and wait a few days before taking a new release.
- Install from the lock file, without secrets in the same step.
- An attestation proves which workflow and commit made a file.

### Questions

Question: Why do security teams ask for actions to be pinned to a full commit id?
Answer: A tag or branch can be moved to other code by whoever controls the repository, including an attacker who took it over. The new code then runs in my job with my secrets, without any change on my side. A full commit id always means the same code.

Question: What is the disadvantage of pinning, and how do you deal with it?
Answer: Updates and security fixes no longer arrive by themselves. I let Dependabot or a similar tool open pull requests that raise the pins, with the version in a comment, a short waiting time after a release, and a review.

Question: What does a build attestation prove, and what does it not prove?
Answer: It proves with a signature that a file with a certain fingerprint was built by a certain workflow from a certain commit. It does not prove that the source is free of bugs or harmful code. It has an effect only when someone verifies it before using the file.

Question: How can a compromised npm package hurt your pipeline, and how do you limit it?
Answer: Its install script runs on the runner and can read the environment, the token and the files. I limit it with a lock file and npm ci, no secrets in the install step, read-only permissions, a waiting time for new versions, and separate jobs for building and publishing.

## Signing in to a cloud without stored keys
To deploy, a job must sign in to your cloud. The old way is a permanent key, saved as a secret. It works from anywhere, for anyone who has it, until somebody replaces it, and often nobody does. With **OpenID Connect**, or OIDC, there is no key to steal.

### How it works

1. The job asks GitHub for an **identity token**. It is a small signed document that says which repository, branch and environment the job belongs to.
2. The job sends it to the cloud.
3. The cloud checks the signature with GitHub's public key and compares the contents with a rule that you wrote.
4. If all fits, the cloud returns credentials that expire soon, usually within an hour.

You could compare the stored key with a copy of a door key, and OIDC with showing a passport each time.

### What is in the token

The token is a JWT: three parts in base64, separated by dots. The middle part holds the statements, which are called **claims**. This program builds such a middle part and reads it again:

```python
import base64
import json

claims = {
    "iss": "https://token.actions.githubusercontent.com",
    "aud": "sts.amazonaws.com",
    "sub": "repo:example-org/shop:environment:production",
}
raw = json.dumps(claims).encode()
middle = base64.urlsafe_b64encode(raw).decode().rstrip("=")

padded = middle + "=" * (-len(middle) % 4)
for name, value in json.loads(base64.urlsafe_b64decode(padded)).items():
    print(name, value)
```

Output:
```text
iss https://token.actions.githubusercontent.com
aud sts.amazonaws.com
sub repo:example-org/shop:environment:production
```

`iss` is who issued the token. `aud` is for whom it is meant. `sub`, the **subject**, is who asks. Its usual form depends on the job:

| Job | Subject |
|---|---|
| on a branch | `repo:example-org/shop:ref:refs/heads/main` |
| on a tag | `repo:example-org/shop:ref:refs/tags/v2.4.0` |
| with an environment | `repo:example-org/shop:environment:production` |
| for a pull request | `repo:example-org/shop:pull_request` |

If a job names an environment, the branch is not in the subject. Organizations can change the form of the subject, so print the claims once and copy what you really get.

### The workflow side

```yaml
permissions:
  contents: read
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v6
      - uses: aws-actions/configure-aws-credentials@v5
        with:
          role-to-assume: ${{ vars.DEPLOY_ROLE_ARN }}
          aws-region: eu-west-1
      - run: aws s3 sync ./site s3://example-site
```

`id-token: write` allows the job to request the token. It gives no right to write anything. Other clouds have similar login actions. The name of the role is not a secret, so a variable is enough.

### The cloud side

This is the part that decides the security. In AWS the rule is the trust policy of a role:

```json
{
  "Effect": "Allow",
  "Principal": { "Federated": "ARN of GitHub's identity provider" },
  "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": {
    "StringEquals": {
      "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub":
        "repo:example-org/shop:environment:production"
    }
  }
}
```

GitHub signs tokens for **every** repository on GitHub. If the rule checks only the issuer, any person with a free account can write a workflow that takes your role. This small test shows how loose patterns behave:

```python
from fnmatch import fnmatchcase

rules = [
    "repo:*",
    "repo:example-org/*",
    "repo:example-org/shop:environment:production",
]
subjects = [
    "repo:stranger/tool:ref:refs/heads/main",
    "repo:example-org/shop:pull_request",
    "repo:example-org/shop:environment:production",
]
for rule in rules:
    print(rule)
    for subject in subjects:
        print("  ", fnmatchcase(subject, rule), subject)
```

Output:
```text
repo:*
   True repo:stranger/tool:ref:refs/heads/main
   True repo:example-org/shop:pull_request
   True repo:example-org/shop:environment:production
repo:example-org/*
   False repo:stranger/tool:ref:refs/heads/main
   True repo:example-org/shop:pull_request
   True repo:example-org/shop:environment:production
repo:example-org/shop:environment:production
   False repo:stranger/tool:ref:refs/heads/main
   False repo:example-org/shop:pull_request
   True repo:example-org/shop:environment:production
```

The first rule lets strangers in. The second lets every repository and every pull request inside the company deploy. Only the third is right for production. Combine it with an environment that accepts only `main` and has reviewers.

Then give the role itself few rights: to upload to this one bucket, not to administer the account. Use two roles, one for reading in pull requests and one for deploying.

### Errors

- "Unable to get ACTIONS_ID_TOKEN_REQUEST_URL" means that `id-token: write` is missing, or that the run comes from a fork.
- "Not authorized to perform sts:AssumeRoleWithWebIdentity" means that the claims do not fit the rule. Usually the environment was added to the job later, and the subject changed.

### Exercise

A job without an environment deploys from `main` through OIDC. The team adds `environment: production`, and the login fails. Explain, and give the correct subject for the rule.

### Solution

The subject was `repo:example-org/shop:ref:refs/heads/main`. With an environment it becomes `repo:example-org/shop:environment:production`. Change the rule to the new subject. The branch is no longer checked by the cloud, so the environment itself must allow deployments only from `main`.

### Key points

- OIDC replaces a stored cloud key with a signed token for each job and credentials that expire.
- The job needs `id-token: write`.
- The rule in the cloud must check audience and subject, exactly down to the environment or branch.
- Give the role only the rights that the deployment needs.

### Questions

Question: Why is OpenID Connect better than a cloud key in a secret?
Answer: There is no long-lived key that can leak or be forgotten. Each job gets a signed token that states its repository and environment, and the cloud exchanges it for credentials that expire soon. Access can be limited to one environment of one repository.

Question: What must the trust rule check, and what happens if it does not?
Answer: The issuer, the audience, and above all the subject with the exact repository and the branch or environment. GitHub issues tokens for all its repositories, so a rule without the subject lets any workflow on GitHub take the role.

Question: What does id-token: write allow?
Answer: It allows the job to request an identity token from GitHub. It gives no write access to the repository or to the cloud. What the token is worth is decided by the trust rule on the other side.

Question: OIDC login worked and fails after you added an environment to the job. Why?
Answer: The subject claim changes. With an environment it ends in environment:name instead of the branch reference. The rule in the cloud still expects the branch form, so I update it and limit the environment to the protected branch.

## Hosted and self-hosted runners
The runner is the machine that does the work. GitHub supplies machines, and you can also connect your own. The choice affects speed, cost, access to your network, and security more than most teams expect.

### Runners from GitHub

`runs-on: ubuntu-latest` gives you a new virtual machine for each job, which is deleted afterwards. Nothing remains, so jobs cannot disturb each other. Labels such as `ubuntu-24.04`, `windows-latest`, `macos-latest` and `ubuntu-24.04-arm` name the system.

`latest` moves to a new version of the system from time to time, and tools can disappear with it. Name the version if your build depends on it, and plan the change yourself. The first lines of a job log show the exact image and a link to its list of software.

Public repositories can use the standard runners without a charge. In private repositories, minutes are counted, and Windows and macOS count more than Linux. Organizations can also order larger machines, machines with a GPU, and machines with fixed network addresses.

### Your own runners

A self-hosted runner is a small program on your machine that asks GitHub for jobs over an outgoing HTTPS connection. You need no open port. Good reasons are access to a private network, special hardware, very large builds, or rules about where code may be processed.

```bash
./config.sh --url https://github.com/example-org/shop \
  --token "$REGISTRATION_TOKEN" --labels gpu,big --ephemeral
./run.sh
```

A job chooses it by labels, and all of them must match:

```yaml
jobs:
  train:
    runs-on: [self-hosted, linux, gpu]
    timeout-minutes: 90
    steps:
      - uses: actions/checkout@v6
      - run: ./scripts/train.sh
```

If no runner with these labels is online, the job waits, and after 24 hours it fails.

| Point | Hosted by GitHub | Self-hosted |
|---|---|---|
| Machine | new for each job | the same, unless you make it new |
| Updates and patches | done by GitHub | your work |
| Private network | only with extra setup | yes |
| Disk cache | no, use the cache service | yes, fast and local |
| Longest job | 6 hours | 5 days |

### The danger of a machine that stays

A normal self-hosted runner is not cleaned. The next job finds files, running processes, Docker images and login data of the previous one. That causes two kinds of trouble. The harmless kind: a build passes because of an old file and fails elsewhere. The dangerous kind: a harmful job leaves a program behind that watches all later jobs and steals their secrets.

So follow these rules:

- **Never use self-hosted runners for public repositories.** A pull request from a stranger could run code inside your network.
- Use `--ephemeral`. The runner then accepts one job and unregisters. A script or a service creates a new, clean one.
- Run it as a normal user without administrator rights. Keep in mind that access to the Docker socket is as good as root.
- Put runners for deployment into their own **runner group**, and allow only certain repositories or workflows to use it.
- Place the machines in their own network zone, with access only to what the jobs need.
- On a cloud machine, block the address of the metadata service, or the job can take the role of the machine.

### Scaling

A few permanent machines are too many at night and too few in the morning. On Kubernetes, the **Actions Runner Controller** solves this. It asks GitHub how many jobs are waiting, starts one pod for each job, and removes it at the end. You set a minimum and a maximum. A job uses the name of the runner set in `runs-on`. This gives you clean runners and automatic scaling in one step. Building container images inside such pods needs planning, because Docker in a container normally needs a privileged pod.

### Choosing

Start with hosted runners. Change to larger hosted machines if a build is too slow. Run your own only when the network, the hardware or the amount of work gives a clear reason, and count the work for patching and cleaning as part of the cost.

### Exercise

A company has one strong machine as a self-hosted runner for all 40 repositories, including two public ones. It runs as root, and "sometimes builds fail until somebody deletes the folder". Name the three most urgent problems and a target.

### Solution

First, the public repositories: strangers can run code as root in the company network. Move them to hosted runners today. Second, the machine is never cleaned, so jobs influence each other, and one compromised build can reach the secrets of all others. Third, it runs as root. The target is a group of ephemeral runners, one clean container or machine for each job, as a normal user, with a separate group for deployments.

### Key points

- Hosted runners are new for each job, and self-hosted ones keep everything unless you use `--ephemeral`.
- Never connect a self-hosted runner to a public repository.
- Labels choose the runner, and runner groups decide who may use it.
- The Actions Runner Controller creates one pod per job on Kubernetes.

### Questions

Question: When would you use self-hosted runners?
Answer: When jobs need a private network, special hardware such as a GPU, much more power than hosted machines offer at a sensible cost, or when rules demand that code stays in the company. Otherwise hosted runners are better, because GitHub patches them and each job gets a clean machine.

Question: Why are self-hosted runners dangerous for public repositories?
Answer: Anyone can open a pull request, and its code would run on a machine inside your network. It could reach internal systems or stay on the machine and steal secrets from later jobs.

Question: What is an ephemeral runner?
Answer: A runner that accepts exactly one job and is then removed and replaced by a fresh one. It prevents files and harmful processes of one job from affecting the next, so it brings the main security advantage of hosted machines to your own.

Question: A job stays in the state "queued" for an hour. What do you check?
Answer: Whether a runner exists that has all labels in runs-on, is online and is free, and whether its group allows this repository. A spelling mistake in a label also leads to endless waiting. For hosted runners I check the limit of parallel jobs, the concurrency groups and the status page.
