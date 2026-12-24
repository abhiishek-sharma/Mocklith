---
title: Interview preparation
level: advanced
---

## Quick review, tricky cases and scenarios on GitOps
Interviewers use Argo CD to talk about delivery in general: how does a change reach production, who may do it, and what happens if it goes wrong? Knowledge of the buttons is less important than a clear picture of this way. This lesson helps you to say it in good order.

### The facts

| Term | Sentence |
|---|---|
| GitOps | Git holds the wish, an agent makes reality equal to it |
| Application | connects a source in Git with a target in a cluster |
| Synced / OutOfSync | equal to Git or not |
| Healthy / Degraded | works or not, the worst object counts |
| Prune | delete what left Git |
| Self-heal | undo manual changes |
| Hook | a Job in a phase such as PreSync |
| Wave | order inside a phase |
| ApplicationSet | one template, many applications |
| AppProject | limits sources, targets and kinds |

### Cases that surprise people

- `Synced` can be broken, and `Healthy` can be an old version.
- `helm list` shows nothing, because Argo CD only renders.
- Rollback is refused while automated sync is on.
- `ignoreDifferences` does not protect a field during a sync.
- A failed `PostSync` test does not roll back.
- Waves between applications do not wait without a health rule.
- If an element leaves an ApplicationSet, its application and its objects are deleted.
- A chart with random values is never synced.
- If Argo CD is down, everything keeps running.
- With automated sync, the right to merge is the right to deploy.

### Comparisons

| Question | Short answer |
|---|---|
| Argo CD or a pipeline with kubectl | pull instead of push: no cluster credentials outside, drift is visible, Git shows the state |
| Argo CD or Flux | the same principles; Argo CD has a page, projects and its own rights; Flux is a set of controllers without a page of its own in the core |
| Argo CD or Argo Workflows | delivery against running chains of jobs; only the family name is common |
| Argo CD or Argo Rollouts | brings the objects into the cluster, against shares and measurements for a new version |
| Terraform or Argo CD | Terraform creates clusters, networks and databases; Argo CD manages what runs inside the cluster |

### What interviewers listen for

- Do you separate the two questions "equal to Git?" and "does it work?".
- Do you know who may change production, and where this is enforced.
- Do you think of data, secrets and migrations when you say "rollback".
- Do you name the price: more commits, a review that must be fast, and a second repository.

### How to describe your delivery

Use one sentence for each station: commit, test, build once, tag into Git, review, sync, health, measurement, way back. Then name the gate of each station: who approves, and what stops a bad change. If you add a number, such as "from merge to production 12 minutes, way back 4 minutes", you show that you have done it.

### Exercise

Scenario: "We have 40 services on 3 clusters. Every team has a pipeline with an administrator kubeconfig. Nobody knows what runs where. How do you introduce GitOps?"

### Solution

"I begin with the risk: 40 pipelines with administrator rights. The aim is that none of them needs access to a cluster.

First, I install Argo CD for the test cluster and create the repository with the manifests, with a base and overlays. I write a project for each team, so that nobody can deploy into foreign namespaces, and connect the login of the company.

Then a pilot with one team that wants it. I export what is really running, clean it up, and commit it. The first step is manual sync without prune: Argo CD only shows the difference. When the difference is empty, Git describes the truth. Only then do I switch on automated sync, later self-heal, and prune at the end. The pipeline of this team loses its kubeconfig and gets the right to commit instead.

With the experience of the pilot, I write a template, and the other teams follow in groups. An ApplicationSet creates the applications. Production comes after the test cluster has run well for some weeks, with rules for reviews in the folders of production.

Two things I prepare early, because they stop everyone otherwise: a way for secrets, with an operator and a store, and a fast way for emergencies. I measure how many services are in Git, the time from the merge to production, and how often somebody changes something by hand."

The answer convinces because the order lowers the risk at each step, and because it takes people into account.

### Exercise

Scenario: "At 15:10, a merge in the repository deletes 12 services in production. Prune and self-heal are on. What do you do, and what do you change afterwards?"

### Solution

At once: `git revert` of the merge, with a quick approval, and a refresh, so that Argo CD does not wait. The services are created again within minutes. While this runs, I check volumes and data, since objects come back but deleted disks do not. If the revert takes longer, I switch off automated sync to prevent more damage. Then I look at what was deleted: Services of type LoadBalancer may have a new address, so I check DNS. Afterwards, the reasons: probably a moved folder or a changed ApplicationSet. Changes: the pipeline shows the rendered difference and warns if objects disappear, `Prune=false` for namespaces and volumes, `applicationsSync: create-update`, a reclaim policy `Retain` for volumes with data, and two reviewers for the folder of the platform. I would not switch off prune completely, because then old objects collect and nobody trusts Git any more.

### Key points

- Describe the way of a change with its gates, not the buttons.
- Introduce it step by step: show the difference, then sync, then self-heal, then prune.
- Always mention secrets, emergencies and data, because these are the hard parts.
- The merge is the deployment, so the protection of the branch is the main gate.

### Questions

Question: What happens from the merge to the running pod with Argo CD?
Answer: A webhook or the regular check tells Argo CD about the commit. The repo server renders the manifests, the controller compares them with the live objects and finds a difference. Automated sync runs the PreSync hooks, applies the objects by waves and waits for their health. Kubernetes rolls out the pods, and Argo CD shows Synced and Healthy.

Question: During an incident, you need more copies immediately. How do you do it with self-heal?
Answer: The normal way is a quick commit with an approval by one person, which takes a few minutes. If Git is not available, I switch off automated sync for this application, scale by hand and write it into Git afterwards. An autoscaler that owns the number of copies avoids the problem.

Question: How do you prove to an auditor who changed production and when?
Answer: With the history in Git: each change has an author, a time, a pull request with the approval and the reason. Argo CD shows which commit was applied when. Manual changes are visible as drift, and direct rights in the cluster are limited to a few people.

Question: When would you not use GitOps?
Answer: For systems that are not described declaratively, for a single small application with one developer, or if the team cannot make the review fast enough. Also not for data changes and tasks that run once. Those need other tools.

Question: Argo CD manages three clusters centrally. What are the risks, and what are alternatives?
Answer: The central instance holds the rights for all clusters, and its failure stops deployments everywhere. I protect its namespace, limit its rights in the clusters and prefer cloud identities to tokens. The alternative is an instance for each cluster or for each group, such as test and production, with more work for maintenance.
