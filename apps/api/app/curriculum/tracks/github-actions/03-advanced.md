---
title: In depth
level: advanced
---

## Protecting workflows from untrusted input
Anyone who can open a pull request can choose its title, branch name and code. If you place a title straight into a `run` script with `${{ }}`, GitHub pastes the text before the shell starts, so a crafted title becomes a command. Pass it through `env` and quote the variable instead. The `pull_request_target` event is another risk. It can use secrets and a token with write access, so never check out and run the pull request's code in it. Actions from others also run with your job's rights, and a tag can be moved to new code. Pin them to a full commit id, and keep `permissions` small.

```yaml
on: pull_request
permissions:
  contents: read
jobs:
  check-title:
    runs-on: ubuntu-latest
    steps:
      # Unsafe: run: echo "${{ github.event.pull_request.title }}"
      - name: Check the title
        env:
          TITLE: ${{ github.event.pull_request.title }}
        run: |
          if [ "${#TITLE}" -gt 80 ]; then
            echo "The title is too long"
            exit 1
          fi
```

### Key points

- GitHub inserts the text into the script before the shell reads it, so a crafted title can run commands with the job's rights.

### Questions

Question: Why is it dangerous to put a pull request title directly inside a run script, and what is the safe way?
Answer: GitHub inserts the text into the script before the shell reads it, so a crafted title can run commands with the job's rights. Put the title in an environment variable and use the quoted variable, so the shell treats it as data.

## Reaching a cloud without stored keys
A cloud key saved as a secret works from anywhere until someone replaces it. With OpenID Connect there is no stored key. The job asks GitHub for a short signed token that says which repository, branch or environment it runs for. The cloud checks the signature and the claims, and returns credentials that expire soon. The job needs `id-token: write` for this. The important part is on the cloud side: the trust rule must check the `sub` claim for the exact repository and the branch or environment. A rule that accepts any repository lets any workflow on GitHub use your role. Add an environment with required reviewers for production.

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

### Key points

- It must check the claim that names the exact repository and the branch or environment, along with the audience.

### Questions

Question: What must the cloud's trust rule check when GitHub Actions signs in with OpenID Connect, and what happens if it does not?
Answer: It must check the claim that names the exact repository and the branch or environment, along with the audience. If it only trusts GitHub as the issuer, workflows in other people's repositories could take the same role.

## Reusable workflows and composite actions
Copying the same YAML into thirty repositories makes every fix thirty times the work. There are two ways to share it. A composite action packs several steps into one, and it runs inside the job of the caller, on the same machine. A reusable workflow holds whole jobs and is called in place of a job's steps, so it chooses its own runners and can use environments. Pick a composite action for a common setup, and a reusable workflow for a full process such as build, scan and deploy. Secrets are not passed to a reusable workflow unless you list them or use `secrets: inherit`. Refer to a version tag or commit, so a change does not break all callers at once.

```yaml
# .github/workflows/release.yml in the calling repository
on:
  push:
    tags: ["v*"]
jobs:
  release:
    permissions:
      contents: read
      id-token: write
    uses: example-org/pipelines/.github/workflows/deploy.yml@v3
    with:
      environment: production
    secrets:
      registry_token: ${{ secrets.REGISTRY_TOKEN }}
```

### Key points

- Use a composite action to share a few steps that run inside the caller's job, such as setting up tools.

### Questions

Question: When do you choose a composite action, and when a reusable workflow?
Answer: Use a composite action to share a few steps that run inside the caller's job, such as setting up tools. Use a reusable workflow to share whole jobs, with their own runners, environments and approvals.
