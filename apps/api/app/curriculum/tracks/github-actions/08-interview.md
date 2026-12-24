---
title: Interview preparation
level: advanced
---

## Quick review and facts that surprise people
Interviews about GitHub Actions seldom ask you to recite YAML. They ask how the parts fit together, what goes wrong and how you keep secrets safe. This lesson collects the facts that you need at once, and the cases that catch even experienced people.

### The words in one table

| Word | Meaning in one line |
|---|---|
| Workflow | a YAML file in `.github/workflows` |
| Event | what starts it, such as `push` or `pull_request` |
| Run | one execution of a workflow |
| Job | steps on one runner, parallel to other jobs |
| Step | a command or an action |
| Action | a reusable step |
| Runner | the machine that executes a job |
| Artifact | files kept with a run |
| Cache | files kept to save time, may disappear |
| Environment | a deployment target with secrets and rules |

### Limits worth knowing

- A job on a hosted runner ends after 6 hours at the latest, and the default for `timeout-minutes` is the same.
- A matrix creates at most 256 jobs.
- Schedules run at most every 5 minutes and are often late.
- Artifacts are kept for 90 days by default, and unused caches for 7 days.

### Where people fall

**Skipped counts as passed.** A required job that is skipped by a condition or by a failed `needs` does not block a merge. A workflow that is not started because of a path filter does block it, because its check never reports.

**The pull request commit is a merge.** `github.sha` in a `pull_request` run is a temporary merge commit. If you tag an image with it, you will not find this id in the history. Use `github.event.pull_request.head.sha` for the commit of the author.

**One permission removes the others.** With `permissions: packages: write`, the checkout of a private repository fails.

**Everything is text.** The output `false` is a text that is not empty. `if: steps.x.outputs.ready` is therefore true. Compare with `== 'true'`.

You can see the same effect in most languages, where a text that is not empty counts as true:

```javascript
const ready = "false";
console.log(ready ? "deploys" : "waits");
console.log(ready === "true" ? "deploys" : "waits");
```

Output:
```text
deploys
waits
```

**A failed secret is silent.** An unknown secret is an empty text.

**`always()` ignores the cancel button.** Use `!cancelled()` for normal work after a failure.

**A fixed cache key never updates.** The first content stays forever.

**`uses: ./action` needs a checkout**, but `uses: owner/repo@v1` does not.

**The token starts nothing.** A push made with `GITHUB_TOKEN` does not start other workflows.

### How the topic is asked

There are four typical forms:

1. **Definition**: "What is the difference between an action and a workflow?" Answer in two sentences and add an example from your work.
2. **Reading**: you see a file and explain what it does and what is wrong. Go through this list: trigger, permissions, checkout, secrets, untrusted input, pinned versions, timeouts, concurrency, conditions.
3. **Design**: "Build a pipeline for this product." Ask first about the target, the number of releases, the tests and the rollback.
4. **Trouble**: "It worked yesterday." Say how you narrow it down, step by step.

### Compared with other tools

| Question | GitHub Actions | GitLab CI/CD | Jenkins |
|---|---|---|---|
| Where the pipeline is | several files in `.github/workflows` | one main file, `.gitlab-ci.yml` | a `Jenkinsfile` |
| Who runs the server | GitHub | GitLab or you | you |
| Default order | parallel jobs, `needs` | stages in a row, `needs` | stages in a row |
| Reuse | actions, reusable workflows | includes, components | shared libraries, plugins |
| Main effort | security of foreign actions | runner setup | maintenance of the server |

Say this without taking sides. The best tool is mostly the one that sits next to the code and that the team can maintain.

### Exercise

Read this job and list at least five problems.

```yaml
on: pull_request_target
jobs:
  build:
    runs-on: ubuntu-latest
    env:
      NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
    steps:
      - uses: actions/checkout@v6
        with:
          ref: ${{ github.head_ref }}
      - run: npm install
      - run: echo "Building ${{ github.event.pull_request.title }}"
      - uses: someone/notify@main
```

### Solution

It runs foreign code with secrets, because `pull_request_target` checks out the branch of the pull request. The token is visible to all steps, and `npm install` runs scripts that the author controls. The title is pasted into the shell, so script injection is possible. `someone/notify@main` can change at any time and sees the token too. There are no `permissions` and no `timeout-minutes`. `npm install` may also change versions, so use `npm ci`. The repair: use `pull_request`, remove the secret, pass the title through `env`, and pin or remove the last action.

### Key points

- Know the ten words of the table and one example for each.
- Skipped jobs pass required checks, and workflows that never start block them.
- Read a workflow in a fixed order: trigger, permissions, code, secrets, input, versions, time limits.
- In design questions, ask about target, tests and rollback before you draw jobs.

### Questions

Question: What is the difference between a workflow, a job, a step and an action?
Answer: A workflow is the whole automated process in one file. It has jobs, which run on separate runners and in parallel by default. A job has steps that run in order and share the disk. An action is a packaged piece of work that a step uses.

Question: An output is the text false, but the step with if: steps.check.outputs.ready runs anyway. Why?
Answer: Outputs are always text, and a text that is not empty counts as true in a condition. The comparison must be written out, as in steps.check.outputs.ready == 'true'.

Question: How does GitHub Actions differ from Jenkins?
Answer: GitHub Actions is a service next to the repository, with pipelines in YAML and hosted machines, so there is no server to maintain. Jenkins is a server that you run yourself, with pipelines in Groovy and many plugins. Jenkins gives more freedom and works in closed networks, but updates, plugins and security are your job.

Question: How do you review a workflow file in a pull request?
Answer: I check which event starts it and whether strangers can trigger it, then the permissions, how secrets are used, whether untrusted text reaches a script, whether actions are pinned, and whether there are time limits and concurrency rules. Finally I ask whether the failure of each check really blocks the merge.

## Longer scenarios with full answers
In senior interviews you get a story instead of a question. There is no single right answer. The interviewer wants to see that you ask, order your thoughts, name the risks and give reasons. Say your answers aloud before you read on.

### A method for scenarios

1. Repeat the goal in one sentence, and ask for the facts that change the answer: team size, number of releases, target system, rules.
2. Name the immediate step, if something is burning.
3. Give a simple solution first, and then say when you would add more.
4. Name what can go wrong, and how you would notice.

### Scenario 1: a leaked key

*"A cloud key appeared in the log of a public repository an hour ago. What do you do?"*

First, disable the key in the cloud. Not in an hour, now, because programs search public logs all the time. Then look at the cloud's audit log for what the key did since it appeared, and check for new users, machines and keys that an attacker may have created. Tell the people who must know. Delete the log only after you saved a copy for the investigation.

Then the cause. How could the masked value appear? Perhaps a script encoded it, or a tool printed its settings. Repair that, and remove the reason that a permanent key existed at all: change to OpenID Connect with a role that only this environment may use.

### Scenario 2: from manual releases to delivery

*"We release every two weeks with a list of 40 manual steps. Where do you start?"*

Not with production. First, a build and the existing tests on each pull request, so that `main` stays healthy. Second, one artifact for each commit, stored with its id. Third, automate the deployment to a test system with exactly those 40 steps, as a script. Run it daily, and every hidden step will show itself. Fourth, use the same script for production, started by a person, with a tested way back. Only then release more often. Measure how long a change needs from commit to users and how many releases cause trouble. These two numbers convince a manager better than any tool name.

### Scenario 3: the shared pipeline broke everyone

*"Yesterday a change in our shared workflow stopped the releases of 60 repositories."*

The immediate step: go back to the last good version of the shared workflow, which with a movable tag takes one command. The cause is that all callers used a moving reference. The repair has three parts. Release versions with notes, and let callers choose when to update, helped by automatic pull requests. Test the shared workflow in a sample repository before each release. Roll out a new version in rings: first the platform team's own repositories, then ten volunteers, then the rest. Security fixes are the exception, so agree on a fast way for them.

### Scenario 4: costs doubled

*"Our minutes doubled in three months. Find out why."*

Start with the usage report, sorted by repository, workflow and system. Typical findings: double runs for `push` and `pull_request`, a matrix that grew, jobs on macOS that could run on Linux, a missing `timeout-minutes` with a test that hangs, schedules every ten minutes that nobody reads, and no cancelling of outdated runs. Repair the largest item first. Then prevent it from coming back: a default time limit in templates, a monthly look at the ten most expensive workflows, and an owner for each.

```python
runs = [
    ("ci push", 900, 9), ("ci pull_request", 880, 9),
    ("nightly", 30, 55), ("poll", 4300, 1),
]
total = sum(count * minutes for _, count, minutes in runs)
for name, count, minutes in sorted(runs, key=lambda r: -r[1] * r[2]):
    print(f"{name:16} {count * minutes:6} {100 * count * minutes / total:4.0f}%")
```

Output:
```text
ci push            8100   37%
ci pull_request    7920   36%
poll               4300   20%
nightly            1650    8%
```

The first two lines are nearly equal, which is the sign of double runs. The job `poll` takes only a minute, but it runs 4,300 times.

### Scenario 5: strict rules

*"An auditor wants proof that no single person can bring code to production."*

Show the chain and where each rule lives. The branch rules of `main` require a pull request, an approval from someone other than the author, and passing checks, and administrators are included. Files under `.github/` need a review from the platform team through `CODEOWNERS`. The environment `production` accepts only `main`, needs a reviewer, and forbids approving one's own run. The production credentials exist only there, through OpenID Connect, so no other way exists. Attestations connect the running image with a commit. The proof itself is the audit log and the deployment history. Also say honestly what remains: an owner of the organization can change the settings, so changes to them must raise an alert.

### Exercise

Prepare a two-minute answer to: "Tell me about a pipeline that you improved." Write five short notes.

### Solution

Use this order. **Situation**: what the project was and who suffered. **Problem in numbers**: for example "tests took 35 minutes, and one in five runs failed at random". **What you did and why**, in two or three steps, with one alternative that you rejected. **Result in numbers**. **What you would do differently today**. Practice with a real pipeline of your own, even a small one from a hobby project. The project in this course is enough material if you built it yourself.

### Key points

- In an emergency, stop the damage first, then look for the cause, then prevent the next one.
- Replace permanent keys with OpenID Connect and moving references with versions.
- Support every claim with a number: waiting time, failure rate, cost.
- Name the risk that remains, because a perfect answer is not believable.

### Questions

Question: A teammate wants to give all workflows an administrator token "to save time". What do you say?
Answer: Any compromised dependency in any workflow could then change every repository. I ask which step fails today and which right it needs. Usually it is one permission for the built-in token in one job, or a GitHub App with a narrow scope.

Question: How do you prove that what runs in production is what was reviewed?
Answer: Main accepts only reviewed pull requests, the pipeline builds one image per commit, and an attestation signs which workflow and commit made it. The deployment accepts only images with a valid attestation, and the program reports its commit, so I can compare it with the history at any time.

Question: Deployments fail about once a week, always for a different reason. How do you approach this?
Answer: I collect the last ten failures and group them, because "different" reasons often share a cause, such as network calls without retries or a manual step. I fix the biggest group first, make the failure visible with a clear message, and track the rate. I also make sure that a failed deployment leaves the old version running.

Question: When would you advise against GitHub Actions?
Answer: When the code is not on GitHub, when rules demand that everything runs in a closed network and the enterprise version is not an option, or when the pipeline is a long data process, for which a workflow scheduler fits better. If a team has a well-kept Jenkins, moving needs a clear benefit.
