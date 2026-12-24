---
title: Interview preparation
level: advanced
---

## Quick review and surprising cases
Interviews about GitLab CI/CD test two things: whether you can write a sensible file, and whether you know why a pipeline does something unexpected. This lesson collects the core in a form for the evening before.

### The keywords at a glance

| Keyword | One sentence |
|---|---|
| `stages` | phases in a row, jobs inside them in parallel |
| `rules` | the first fitting rule decides, no fit means no job |
| `workflow` | decides whether the pipeline exists at all |
| `needs` | start when these jobs are finished, take only their artifacts |
| `artifacts` | results, stored in GitLab |
| `cache` | downloads, may be missing |
| `extends` | take over a job, lists are replaced |
| `include` | take configuration from other files |
| `environment` | records what is deployed where |
| `resource_group` | one job of the group at a time |
| `trigger` | starts a child pipeline or another project |
| `id_tokens` | signed identity for a cloud login |

### Cases that surprise

**A manual job behaves in two ways.** In `rules`, it blocks the pipeline. As a simple `when: manual`, it is optional.

**Settings beat the file.** A variable from the project settings wins against `variables` in YAML.

**`changes` is true when nothing can be compared**, for example for tags, schedules and new branches.

**`CI_COMMIT_BRANCH` is empty** in merge request and tag pipelines.

**A scheduled pipeline has the branch `main`.** Rules that ask only for the branch fit at night too.

**`after_script` has its own shell**, and it cannot turn a red job green or a green one red.

**The trigger job is green too early** if `strategy: depend` is missing.

**Text comparison.** In rules, all values are text. `$COUNT == "10"` works, but there is no "greater than". For such a decision write a dotenv file, and test inside the script.

**Quotes in patterns.** `$CI_COMMIT_TAG =~ /^v\d+/` is a pattern. Write it between slashes and without quotes, or it is treated as ordinary text.

### Exit codes again

A frequent practical question: "Our job is green although the script failed. How can that be?" Go through the causes, and show that you can test them:

```bash
bash -c 'false; echo "last command decides"'; echo "a: $?"
bash -c 'false | cat'; echo "b: $?"
bash -c 'set -e; if false; then :; fi; echo "conditions are exempt"'; echo "c: $?"
bash -c 'set -e; false || true'; echo "d: $?"
```

Output:
```text
last command decides
a: 0
b: 0
conditions are exempt
c: 0
d: 0
```

Case a appears in a script of your own without `set -e`. The runner stops at a failing line of `script`, but not inside `./my-script.sh`. Case b is the pipe. Cases c and d are failures that somebody has handled. A fifth cause is `allow_failure: true` in the YAML.

### Comparing with other tools

| Question | GitLab CI/CD | GitHub Actions | Jenkins |
|---|---|---|---|
| Main file | one, with includes | several workflows | `Jenkinsfile` |
| Default order | stages | all jobs in parallel | stages |
| Reuse | components, includes | actions, reusable workflows | shared libraries |
| Work environment | an image for each job | a virtual machine, image optional | an agent, image optional |
| Strength | everything in one product | large choice of actions | full freedom |

A mature answer names no winner. If the code is in GitLab, its pipelines are the obvious choice, because permissions, registry, environments and merge requests work together.

### Exercise

Read the file, and say what happens for a push to a branch with an open merge request, and what is wrong with `deploy`.

```yaml
test:
  script: ./test.sh | tee test.log
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH
deploy:
  stage: deploy
  script: ./deploy.sh
  cache: { paths: [dist/] }
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
      when: manual
    - when: always
```

### Solution

The push creates two pipelines, one for the branch and one for the merge request, because `workflow` is missing. `deploy` has a last rule `when: always`, which fits everywhere else. So it deploys automatically from every branch and every merge request, even when the tests fail, because `always` ignores failures. On `main`, the only place where it should run, it waits for a click. It takes `dist/` from the cache, which may be old or empty. And `./test.sh | tee` can hide failed tests. Repairs: add `workflow`, delete the last rule, use artifacts, and set `pipefail` or write the log without a pipe.

### Key points

- First fitting rule wins, and no rule means no job.
- Know the difference between a manual job inside and outside of `rules`.
- Remember which variables are empty in which kind of pipeline.
- A green job with a failed script points to a pipe, a missing `set -e` in your own script, or `allow_failure`.

### Questions

Question: What is the difference between workflow rules and job rules?
Answer: workflow rules decide whether a pipeline is created at all. Job rules decide whether one job is part of it, and how it starts. If workflow says no, the job rules do not matter.

Question: A job is green although its script failed. Name three possible reasons.
Answer: The failure was in a pipe whose last command succeeded, the job calls a script of ours that has no set -e and ends with a successful command, or the job has allow_failure. Constructs such as || true have the same effect.

Question: When do you use needs, and when dependencies?
Answer: needs changes the order, so the job starts earlier, and it also limits the artifacts to the named jobs. dependencies only limits which artifacts are downloaded and leaves the order of stages as it is.

Question: How is GitLab CI/CD different from GitHub Actions?
Answer: GitLab has one main file with stages that run in a row, and each job normally runs in an image. GitHub has several workflow files, starts jobs in parallel by default, and offers many ready-made actions. The concepts of runners, artifacts, caches, environments and short-lived tokens exist in both.

## Long scenarios with answers
Here the interviewer wants to hear you think. Repeat the problem, ask one or two questions, give the first step, then the lasting solution, and name the risk that remains.

### Scenario 1: "Nobody merges any more, the pipeline takes 45 minutes"

First the numbers: how long do the jobs of the longest chain take, and how long do they wait for a runner? Suppose it is: 10 minutes waiting, 5 building, 25 end-to-end tests, 5 the rest.

The waiting time comes from too few runners, or from pipelines that nobody needs. `interruptible` and `workflow` rules cost nothing and often remove a third of the load. The end-to-end tests are the largest part. Look at which ones ever found an error. Keep the most important ones in the merge request, split them into four parallel parts, and move the rest into the nightly schedule. Tests of unchanged areas are left out with `changes`.

The result: about 5 + 7 + 5 minutes. Then prevent the return: a target of 15 minutes, a chart of the duration, and an owner. The risk: an error that only the nightly tests find comes to `main` half a day later. For most teams this is acceptable if the way back is quick.

### Scenario 2: "On Saturday, an old version went live"

Ask for the history of the environment. It shows two deployments: the newer commit at 14:02, and the older one at 14:05. The older pipeline had waited for a runner. Immediately: run the newer deployment again. Lasting: `resource_group` for order, and "Prevent outdated deployment jobs", so that an old job is refused. Also make the running version visible, so that a machine notices next time and not a customer.

Notice that `resource_group` alone would not have helped. It prevents two jobs at the same time but does not know which is newer.

### Scenario 3: "A contractor leaves. Is our pipeline safe?"

Collect what the person could reach. First their account: remove the membership, and also their personal tokens, SSH keys and schedules. A schedule runs with the rights of its owner, so nightly pipelines may fail afterwards, and somebody must take them over. Second, everything that they could **see**: variables in the settings of projects in which they had the role of a maintainer. Replace these values. Third, traces: deploy tokens, runners on their machines, webhooks to their addresses, changes in the last weeks to files under CI.

The lasting lesson is that the work is large because permanent secrets exist. With ID tokens and a secret manager, the list becomes short.

### Scenario 4: "Bring order to 80 projects"

A new platform team gets 80 projects, each with its own copied file. Do not begin with a big standard. First read ten files and find the five patterns that nearly all have: test Python, test Node, build an image, scan, deploy. Build a component for each, with few inputs, tests of its own and versions. Move three volunteers, and learn from their questions. Then offer merge requests to the others, prepared by a script, with the time saved as the argument.

How many projects would be hit by a bad release of a component? This small calculation shows why fixed versions and groups matter:

```python
projects = 80
follow_main = projects
by_rings = [3, 15, 62]

print("without versions, broken at once:", follow_main)
reached = 0
for day, size in enumerate(by_rings, start=1):
    reached += size
    print(f"day {day}: {reached} projects have the new version")
```

Output:
```text
without versions, broken at once: 80
day 1: 3 projects have the new version
day 2: 18 projects have the new version
day 3: 80 projects have the new version
```

If an error appears on the first day, three projects are affected and not eighty. The risk: some projects never update. So show the versions in use on a page, and set an end for old ones.

### Scenario 5: "The job works for everyone, only not for the new colleague"

The same commit, the same file, another result. So ask what depends on the **person**. They push to a branch in a fork, so the pipeline runs in the fork without variables and with other runners. Or they are not yet a member with enough rights: the token of their job cannot read the shared image from another project, because a job acts with the rights of the person who started it. The log says "denied" or "not found" at the first access. Give the missing right, and improve the message in the script, because the next colleague will come.

### Exercise

*"We store the production password as a masked variable in the group, so that all 30 projects can deploy. Is that all right?"* Answer in five sentences.

### Solution

Masking only hides the value in logs, so anyone who can push a job in one of the 30 projects can use or read the password. The first step is to make the variable protected and to limit it to the environment `production`, and to protect branches and runners. Better would be a separate password for each project, so that a leak in one does not open all others. The best way is no stored password: each project signs in with an ID token, and the target system gives it only its own rights. Until then I would replace the present password, because we do not know who has seen it.

### Key points

- Begin with numbers or the history, not with an opinion.
- Name the quick step and the lasting solution separately.
- Rights in GitLab belong to people, so changes of staff affect schedules, tokens and jobs.
- Introduce common parts with versions and in groups.

### Questions

Question: Scheduled pipelines fail since a colleague left the company. Why?
Answer: A schedule belongs to a user, and its pipelines run with the rights of this user. When the account is blocked or loses the membership, they fail. Another member must take ownership of the schedule, and important ones should belong to a service account.

Question: How would you cut a 45 minute pipeline to 15 minutes?
Answer: I measure waiting time and the longest chain first. Then I stop outdated pipelines, leave out jobs for unchanged parts, start jobs with needs, split the longest tests in parallel and move rare checks to a nightly schedule. After each step I measure again.

Question: Why does a resource group not fully prevent an old version from going live?
Answer: It only makes sure that the jobs run one after another. If the older one gets its turn last, it still replaces the newer version. The setting that prevents outdated deployment jobs closes this gap.

Question: What do you ask before you design a pipeline for a new team?
Answer: What they deliver and where it runs, how often they want to release, which tests exist and how long they take, which rules for security and approval apply, and how they go back today. The answers decide how much pipeline they need, and a small one is better at the start.
