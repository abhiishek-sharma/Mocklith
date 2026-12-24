---
title: Kubernetes interview preparation
level: advanced
---

## Quick review and facts that surprise people
A Kubernetes interview often begins with "What happens when you run kubectl apply?" and goes deeper from there. The interviewer wants to find out whether you only know commands or understand the idea behind them. This lesson collects the central sentences, the comparisons, and the facts that catch even experienced people.

### How to answer

Direct answer, reason, case, stop. For "What is a Service?": "A stable name and virtual address for a changing group of pods. It is needed because pods get new addresses with every replacement. It finds the pods by labels, so if it has no endpoints, I compare the labels first." That is 15 seconds, and it shows experience.

Bring almost every answer back to the central idea: somebody writes down a wish, and a controller compares it with reality. Deployments, autoscalers, operators and GitOps are all the same loop.

### The map

| Topic | The sentence to remember |
|---|---|
| API server | the only door; everything else watches it |
| etcd | the memory; needs a majority; back it up |
| Scheduler | filters, scores, decides once, by requests |
| Pod | containers with one address on one node |
| Deployment | manages ReplicaSets, one per version of the template |
| Service | labels, endpoints, balancing per connection |
| Ingress, Gateway | rules only; a controller must follow them |
| ConfigMap, Secret | variables never change in a running pod; base64 is no protection |
| StatefulSet | names and disks, no replication |
| Probes | readiness is traffic, liveness is restart |
| Requests, limits | placement and enforcement |
| RBAC | rights only add up |
| Network policy | a selected pod is closed except for what is allowed |

### Facts that surprise people

**A Deployment does not roll back by itself.** A stuck update stays stuck.

**A liveness probe can cause an outage**, when it depends on something shared.

**`kubectl apply` succeeds, and no pods appear.** The refusal is in the events of the ReplicaSet.

**A pod with low real use can still fill a node**, because only requests count.

**A toleration attracts nothing.** It only permits.

**Network policies may have no effect at all**, if the plugin does not support them.

**`kubectl delete pod` ignores disruption budgets.** Only evictions respect them.

**The right to create pods includes the Secrets** of the namespace.

**A dead node costs more than five minutes** with default settings.

**Deleting a CRD deletes all its objects** in the whole cluster.

**A StatefulSet keeps its disks** after it is deleted, but a namespace deletion takes the claims with it.

**`port-forward` to a Service does not test the Service.** It goes directly to one pod.

### Compare in one sentence

| Pair | Difference |
|---|---|
| Deployment and StatefulSet | equal copies, and copies with a name and a disk |
| Deployment and DaemonSet | a number of copies, and one per node |
| Job and CronJob | runs once until done, and creates Jobs by the clock |
| ClusterIP and headless | one virtual address, and the list of all pods |
| Ingress and LoadBalancer | HTTP rules for many services, and one external address for one Service |
| Role and ClusterRole | one namespace, and the whole cluster or reusable |
| taint and affinity | the node repels, and the pod chooses |
| HPA and VPA | more pods, and larger pods |
| eviction and preemption | the node is short, and a more important pod needs room |
| requests and limits | reserved, and enforced |
| Helm and Kustomize | templates with releases, and patches on plain files |
| `cordon` and `drain` | no new pods, and also move the old ones |

### Reading a manifest aloud

You often get a file and the question "What would you improve?" Use a fixed list:

1. Is the image tag fixed? Is it from a trusted registry?
2. Are there requests and a memory limit?
3. Readiness, liveness and startup probes, and none depends on the database?
4. More than one replica, spread over nodes, with a disruption budget?
5. A security context: not root, no capabilities, read-only?
6. Secrets as files, not in plain text?
7. Do the labels of selector, template and Service match?
8. Does it end cleanly: grace period, `preStop`?

### Exercise

Review this manifest aloud: a Deployment `pay` with `replicas: 1`, the image `pay:latest`, an environment variable `DB_PASSWORD: "abc123"`, a liveness probe on `/health/db` with a timeout of 1 second, no resources, and a Service whose selector is `app: payment` while the pods have the label `app: pay`.

### Solution

The Service has no endpoints, because the labels differ, so nothing works at all. Say this first. Then the liveness probe: it checks the database, so a slow database restarts the payment service. Then the password in plain text, which also lies in Git now and must be changed. One replica means an interruption at every node maintenance. `latest` makes releases and rollbacks impossible to trace, and it pulls from the registry at each start. Without requests, the pod is BestEffort: first to be killed, badly placed, and no autoscaling by CPU. Finally I would add a readiness probe and a security context. Naming the order of importance is what makes the answer strong.

### Key points

- Lead answers back to the loop of wish and reality.
- Know the pairs that are often confused, in one sentence each.
- Review manifests with a fixed list, and name the most serious problem first.
- Facts about failure behavior show practical experience.

### Questions

Question: Explain Kubernetes in three sentences to a developer who knows Docker.
Answer: Docker runs containers on one machine. Kubernetes runs them on many: you describe the number of copies and how to reach them, and it chooses machines, replaces what fails and updates without interruption. It does this with control loops that constantly compare the description with reality.

Question: What is the difference between a pod restart and a pod replacement?
Answer: In a restart, the kubelet starts the container again in the same pod, on the same node, with the same address and emptyDir. In a replacement, a controller creates a new pod with a new name and address, possibly on another node, and local data is gone.

Question: Which single setting would you check first in an unknown cluster with frequent outages?
Answer: The probes and requests of the affected applications, because wrong liveness probes and missing requests cause most repeated problems. I would look at restarts and their reasons, OOMKilled or failed probes, and at how full the nodes are by requests.

Question: Is Kubernetes necessary for microservices?
Answer: No. Microservices need a way to deploy, find and watch many services. Kubernetes offers this in a standard way, but a managed container platform or even Compose can be enough. It is worth it when the number of services, machines and teams grows.

## Scenario questions, tasks at the keyboard and a study plan
In the second part, you solve problems. Some interviewers describe a case, others give you a terminal with a broken cluster. Both test the same: do you have an order, do you test your ideas, and do you think about the users first?

### Scenario: the release goes wrong

"After a release, 30 percent of the requests fail. What do you do?"

"First I limit the damage: `kubectl rollout undo`, or a revert in Git if a GitOps tool manages the cluster, because it would otherwise undo my undo. I check whether the release contained a migration that the old version does not survive. When the error rate is normal, I search: 30 percent suggests that only some pods were bad, so I compare errors by version and pod, and read the logs of the new ones. Then prevention: a readiness probe that would have noticed it, a canary with 5 percent, and a rollback that is triggered by the error rate."

### Scenario: everything is slow at noon

"I look at the path of one slow request, best in a trace. If the API itself is slow, I check throttling: the CPU use looks low on average, but the counter of throttled periods rises. If the time is lost in waiting for the database, more pods would make it worse. If pods are `Pending`, the nodes are full, and I look at requests and the autoscaler. I would not raise the replicas before I know which of these it is."

### Scenario: design a platform for five teams

"I ask about the number of services, the rules for data, the budget and who operates it. Then: a managed control plane, one cluster for production and one for everything else, nodes in three zones. Each team gets namespaces from a template with quota, RBAC, default deny and pod security. Delivery through GitOps, one Gateway for the entrance, certificates by cert-manager, secrets from a central store. Databases as a managed service. Monitoring with alarms on what users feel. I would begin with one team and one service, and grow from there."

### Scenario: move an old application into the cluster

"It writes sessions and uploads to the local disk, and runs on one server. Sessions go into Redis or the database, uploads into object storage. Settings come from variables, logs go to standard output. Then an image, probes, and a first run beside the old system with a small share of the traffic. If the disk cannot be removed quickly, one replica with a volume and the strategy `Recreate` is an honest first step, but it has no protection against failures."

### Typical tasks in a terminal

| Task | The quick way |
|---|---|
| create a Deployment and expose it | `kubectl create deploy`, `kubectl expose` |
| give an existing pod a volume or a variable | `--dry-run=client -o yaml`, edit, `replace --force` |
| find out why a pod is `Pending` | `describe`, last lines |
| allow a ServiceAccount to list pods | `create role`, `create rolebinding`, `auth can-i --as` |
| let only `app=api` reach the database | a NetworkPolicy, then test from two pods |
| take a node out of service | `drain`, and `uncordon` afterwards |
| go back to the last version | `rollout undo` |

Practice them with a clock. Set `alias k=kubectl` and use `kubectl explain` when you forget a field. In certification exams and many interviews, the official documentation is allowed, so know where the examples are.

### Questions that go deeper

Be ready for a chain, where each answer leads to the next question:

"What is a Service?" "How does it find the pods?" "What if the labels fit but it still does not work?" "How does a packet get from the virtual address to the pod?" "What happens to it if the pod dies in the middle?"

The last answer: the connection breaks, and the client must connect again. The kernel then chooses another endpoint. For a short moment, the dead address may still be in the rules, and a connection attempt can fail. So clients need retries, and requests should be safe to repeat.

### A plan for two weeks

| Days | Do this |
|---|---|
| 1 and 2 | the first three chapters again; draw the path of a request and of a Deployment on paper |
| 3 to 5 | build the project from empty files, without copying |
| 6 and 7 | the chapter on resources and health; change probes and limits until things break |
| 8 and 9 | security: write policies and roles from memory, and prove that they block |
| 10 | the inside: explain etcd, the scheduler and the kubelet aloud |
| 11 and 12 | let a friend break your cluster, or break it yourself, and use the troubleshooting chapter |
| 13 | the scenarios of this lesson aloud, two minutes each |
| 14 | the questions of all lessons, only the weak ones |

A small list for "break it yourself": a wrong label in the Service, a wrong image tag, a missing Secret, a memory limit of 20 MB, a liveness probe on a wrong path, a request larger than any node, a policy without DNS, a claim with a class that does not exist.

### Exercise

Prepare an answer for this case, in about two minutes: "A customer reports that our service is not reachable. `kubectl get pods` shows three pods `Running` and `0/1`. They were fine an hour ago, and there was no release."

### Solution

"`Running` with `0/1` means that the containers live but are not ready, so the Service has no endpoints and users get a 503. All three at the same time points to something shared and not to one bad pod. `kubectl describe pod` shows which probe fails and how: a status code, a timeout or a refused connection. I guess that the readiness probe checks the database. So I look at the logs of the pods and at the database: is it up, is the connection limit reached, has a password or certificate expired, was a network policy changed? 'No release' does not mean 'no change', so I look at the events and at the history of Git for the whole namespace.

I repair the cause, for example by freeing connections. The pods then become ready by themselves, without a restart. Afterwards I ask two questions. Should readiness depend on the database at all? And why did a customer tell us before our alarm did? An alarm on missing ready pods for five minutes is my first improvement."

### Key points

- Help the users first, then search for the cause, then prevent it.
- A failure of all pods at once points to something shared.
- "No release" is not "no change".
- Practice with broken clusters, since that is what practical interviews use.

### Questions

Question: A rollback with kubectl rollout undo is reverted a minute later. Why?
Answer: A GitOps controller manages the cluster and restores the state from Git, which still contains the bad version. The rollback must be a revert in the repository, or the automatic sync must be paused during the emergency.

Question: Half of your pods run in one zone, and that zone fails. What happens, step by step?
Answer: The load balancer and the endpoints drop the unreachable pods after a short time, but some requests fail until then. After about six minutes, replacement pods are created in the other zones, if there is room or the autoscaler adds nodes. Pods with disks bound to the failed zone cannot move. So the remaining half must be able to carry the load for some minutes.

Question: How would you give a new developer safe access to production?
Answer: A personal login through the company identity, in a group with read access to workloads and logs in the namespaces of the team, without Secrets and exec. Changes go through Git. For emergencies there is a stronger role for a limited time that is granted on request and recorded in the audit log.

Question: Your cluster costs twice as much as planned. What are your first three steps?
Answer: Compare the requests with the real use per application and correct the largest gaps. List what nobody uses: old namespaces, disks without claims, load balancers, test systems running at night. Then check whether the nodes scale down and whether part of the load can run on spot machines. After that I show each team its own costs.
