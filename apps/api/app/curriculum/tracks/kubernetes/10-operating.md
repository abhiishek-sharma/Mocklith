---
title: Operating a cluster
level: advanced
---

## Metrics, logs and traces
"The shop is slow." You have 200 pods on 15 nodes. Where do you start? Without preparation, you search in the dark. **Observability** means that the system tells you what is going on, through three kinds of data: numbers over time, texts of events, and the path of single requests.

### Metrics: numbers over time

The usual system for metrics is **Prometheus**. It visits its targets every 15 to 60 seconds and reads their numbers from an HTTP page, usually `/metrics`:

```text
# TYPE http_requests_total counter
http_requests_total{method="GET",code="200"} 48213
http_requests_total{method="GET",code="500"} 17
```

A **counter** only grows, and you ask for its rate. A **gauge** goes up and down, such as the memory in use. A **histogram** counts values in ranges, for example how many requests took less than 100 milliseconds.

| Source | Delivers |
|---|---|
| your applications | requests, errors, durations, business numbers |
| kubelet (cAdvisor) | CPU, memory and network per container |
| kube-state-metrics | the state of objects: wanted and available replicas, restarts |
| node exporter | disk, memory and load of the machines |
| the control plane | latency of the API server, etcd |

The **metrics server**, which `kubectl top` and the HPA use, is something else. It knows only the current CPU and memory and has no history.

With the Prometheus Operator, you add an application by an object:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: shop
spec:
  selector:
    matchLabels: { app: shop }
  endpoints:
    - port: metrics
      interval: 30s
```

`port` is the **name** of the port in the Service. If your numbers do not appear, this name or the labels are usually wrong.

### Questions worth asking

In PromQL, the query language of Prometheus:

```text
share of failed requests:
sum(rate(http_requests_total{code=~"5.."}[5m]))
  / sum(rate(http_requests_total[5m]))

containers that restarted more than three times in an hour:
increase(kube_pod_container_status_restarts_total[1h]) > 3

share of periods in which a container was slowed down by its CPU limit:
rate(container_cpu_cfs_throttled_periods_total[5m])
  / rate(container_cpu_cfs_periods_total[5m])
```

`rate` turns a counter into "per second" and handles restarts, after which a counter begins at zero.

For every service, watch the **rate**, the **errors** and the **duration** of requests. For every resource, watch how much is **used**, how long the **queue** is, and the **errors**. Look at the slowest one percent (the 99th percentile), not at the average:

```python
import statistics

times = [40] * 95 + [1200] * 5
ordered = sorted(times)
print("average:", statistics.mean(times), "ms")
print("median: ", statistics.median(times), "ms")
print("99th:   ", ordered[int(len(ordered) * 0.99) - 1], "ms")
```

Output:
```text
average: 98 ms
median:  40.0 ms
99th:    1200 ms
```

The average of 98 describes nobody. Most users wait 40 milliseconds, and one in twenty waits more than a second.

### Logs

Containers write to standard output. The runtime stores it on the node under `/var/log/pods`, and `kubectl logs` reads it from there. The files are rotated, and they vanish with the pod. So an agent on every node, a DaemonSet, sends the lines to a central system, such as Loki or OpenSearch, and adds the names of the namespace, pod and container. Write one JSON object per line, with an identifier for the request.

### Traces

A request passes through six services and takes two seconds. Which one was slow? A **trace** shows the request as a tree of steps with their times. The services hand on an identifier in a header. The standard for this is **OpenTelemetry**, with libraries for all common languages. A share of the requests is usually enough, for example one in a hundred plus all with errors.

### Alarms

An alarm should wake somebody only if users are affected and somebody must act now. So alert on **symptoms**: "more than 2 percent of the requests fail for 10 minutes", and not on causes such as "CPU over 80 percent". Causes belong on the dashboard that you open afterwards.

Good alarms for a cluster itself:

- a Deployment has fewer ready pods than wanted for 15 minutes
- a pod is `Pending` for 15 minutes
- a node is `NotReady`
- a volume will be full within a day at the current speed
- a certificate expires in less than 14 days
- a CronJob had no success for longer than expected

Each alarm needs a short text: what it means, what to check first, and who can help. If an alarm fires often and nobody does anything, delete it or repair the cause.

### Exercise

Between 14:00 and 14:20, users saw errors. Now, at 15:30, all is well. The pods were replaced in the meantime. Which data do you use to find the cause, and which commands no longer help?

### Solution

`kubectl logs` and `describe` show only the current pods, and events are gone after about an hour. You need the stored data. In the metrics, look at the error rate by service and by version around 14:00, at restarts, at replicas and at the time of releases. The central logs show the lines of the old pods, searched by namespace and time. A trace of a failed request shows which service failed first. If a release happened at 13:58, compare its changes. If all of this is missing, the first result of the incident is that it must be set up.

### Key points

- Metrics show that something is wrong, traces show where, and logs show why.
- The metrics server is for `top` and autoscaling only and has no history.
- Look at percentiles and not at averages.
- Alert on what users feel, and give each alarm a text that says what to do.

### Questions

Question: What is the difference between the metrics server and Prometheus?
Answer: The metrics server holds only the latest CPU and memory values of pods and nodes, for kubectl top and the autoscaler. Prometheus collects any metrics, stores them over time, and offers queries and alarms.

Question: Which metrics would you watch for a web service?
Answer: The rate of requests, the share of errors and the duration as percentiles. In addition restarts, CPU throttling, memory compared with its limit, and the number of ready pods compared with the wanted number.

Question: Why is an alarm on high CPU usually a bad idea?
Answer: High CPU can be perfectly fine, and users may notice nothing. The alarm wakes people without need, and soon nobody takes it seriously. Alert on failed or slow requests, and use CPU as information during the search.

Question: How do you find logs of a pod that no longer exists?
Answer: Only in a central log system. The files on the node are deleted with the pod. An agent on every node must have sent the lines away, together with the pod name, before.

## Upgrades and backups
Kubernetes releases a new version about three times a year, and each is supported for a bit more than a year. So upgrades are not a rare event but a regular duty. Teams that put them off for two years face a jump that is hard and risky. Teams that do them every few months hardly notice them.

### What may differ

During an upgrade, parts have different versions for a while. The allowed differences are fixed:

| Part | May be |
|---|---|
| API servers among each other | one minor version apart |
| scheduler, controller manager | equal to the API server, or one older |
| kubelet, kube-proxy | equal, or up to three older, never newer |
| kubectl | one newer or older |

This gives the order: first the control plane, then the nodes. The control plane goes through each minor version, one at a time: from 1.33 to 1.34 and then to 1.35. Nodes may skip some, as long as they stay within the limit.

### Before you begin

1. **Read the release notes** of the new version, above all the parts about removed things.
2. **Search for removed APIs.** Old versions of kinds are announced as deprecated and later removed. A manifest with a removed version is refused: `no matches for kind "CronJob" in version "batch/v1beta1"`. Objects that are already stored continue to work, but your files, Helm charts and tools must use the new version. Programs such as Pluto search your files, and the API server counts requests to deprecated versions in the metric `apiserver_requested_deprecated_apis`.
3. **Check the extensions**: network plugin, storage driver, ingress or gateway controller, operators. Each supports only certain versions of Kubernetes.
4. **Back up** etcd and the volumes.
5. **Try it** in a test cluster with the same extensions.

### Upgrading

In managed clusters you start the upgrade of the control plane with a click or a command, and then replace the groups of nodes. With kubeadm:

```bash
sudo kubeadm upgrade plan
sudo kubeadm upgrade apply v1.35.2
kubectl drain worker-1 --ignore-daemonsets --delete-emptydir-data
sudo kubeadm upgrade node
sudo systemctl daemon-reload && sudo systemctl restart kubelet
kubectl uncordon worker-1
```

The first two lines run on the first control plane node, after the new `kubeadm` package was installed. For each worker, you drain it, run `upgrade node` on it, install the new `kubelet` package, restart it, and open it again. One after another, or a few at a time.

A cleaner way is to **replace** nodes: start new machines with the new version, drain the old ones and delete them. No machine then collects remains of old versions. Cloud groups of nodes work this way.

There is no way back for the control plane to an older minor version. If something is seriously wrong, you go forward, or restore etcd into the old version. Some companies therefore build a second cluster with the new version and move the traffic over. This **blue-green** way costs more and is the safest, if all manifests are in Git.

### What decides whether users notice

Nothing on the side of Kubernetes, but the preparation of the applications: at least two copies, disruption budgets that allow one eviction, readiness probes, a clean shutdown. An upgrade is a test of all these. A single pod without a second copy will be down for a moment at every node.

### What to back up

| What | How |
|---|---|
| the objects of the cluster | Git, as the main source; in addition etcd snapshots or a tool |
| the data in volumes | snapshots plus copies in another place |
| databases | their own tools, such as a dump or an archive of the log |
| things outside | DNS entries, certificates, keys for encryption |

A well-known tool is **Velero**. It saves objects of chosen namespaces and snapshots of volumes into object storage, and can restore them into another cluster:

```bash
velero backup create shop-daily --include-namespaces shop --ttl 168h
velero restore create --from-backup shop-daily --namespace-mappings shop:shop-test
```

The second line restores into another namespace. This is the ideal way to test a backup without touching production.

Two numbers describe what you need. How much data may be lost, at most? This is the **recovery point objective**. How long may the restore take? This is the **recovery time objective**. A nightly backup means up to 24 hours of lost data. Agree on both with the people who own the product, before the accident.

### Exercise

A cluster runs version 1.32, and the current one is 1.35. The manifests are in Git, and there are two operators and an old ingress controller. Write a plan in order.

### Solution

First, list the versions of all extensions and find those that support both the old and the next version. Update them, and replace the old ingress controller if it is no longer maintained, because this may be the hardest part. Then search files and metrics for deprecated APIs and correct the files. Build a test cluster with 1.33, install everything from Git, and test. In production: back up, control plane to 1.33, check, 1.34, check, 1.35. The nodes at 1.32 are three versions behind at the end, which is the limit, so replace them right afterwards. Between the steps, watch the error rate for some days if the calendar allows it. Finally, plan the next upgrade in four months.

### Key points

- The control plane is upgraded first, one minor version at a time, and then the nodes.
- The kubelet may be up to three minor versions older, but never newer.
- Removed API versions and extensions cause more trouble than Kubernetes itself.
- Test the restore of your backups, and agree on how much loss and time is acceptable.

### Questions

Question: In which order do you upgrade a cluster?
Answer: Extensions that must support the new version, then the control plane by one minor version at a time, and then the nodes, by draining and replacing them one after another. kubectl should be within one version of the API server.

Question: A manifest fails after an upgrade with "no matches for kind". What happened?
Answer: The API version in the file was removed in the new release, for example a beta version. The kind still exists under a newer apiVersion. I change the file, check changed fields with kubectl explain, and search the other files for the same problem.

Question: How do you make sure that users notice nothing during node upgrades?
Answer: Every service has at least two copies on different nodes, a disruption budget that allows one eviction, a truthful readiness probe and a clean shutdown. The nodes are drained one at a time, and the next begins only when all pods are ready again.

Question: All manifests are in Git. Do you still need backups?
Answer: Yes. Git contains the wishes and not the data. Databases, volumes, and objects created at run time are not in it. Git makes the rebuild of the cluster fast, and backups bring the data back.

## Many teams in one cluster
Ten teams need Kubernetes. Ten clusters mean ten upgrades and ten control planes. One cluster for all is cheaper, but then the teams must not disturb each other. Sharing a cluster is called **multi tenancy**, and how far it can go depends on how much the tenants trust each other.

### Three models

| Model | Separation | Fits |
|---|---|---|
| a namespace per team | logical, shared kernel and control plane | teams of one company |
| a virtual cluster per team | own API server inside a shared cluster | teams that need their own CRDs or admin rights |
| a cluster per team | complete | strangers, strict rules, different regions |

Also, production and test usually get separate clusters. A mistake in an operator or a test of an upgrade then cannot hurt production.

Within one company, "soft" separation is enough: it prevents accidents and unfair use. Between customers that do not know each other and run their own code, it is not. They share the kernel of the nodes, and a hole there is a way to the neighbor. Then use separate node pools, stronger runtimes such as gVisor, or separate clusters.

### What a namespace needs

A bare namespace separates only names. For a real tenant, you add a package of objects:

1. **RBAC**: the team gets `edit` or `admin` in its namespaces only.
2. **ResourceQuota**: an upper limit for CPU, memory, storage, load balancers.
3. **LimitRange**: defaults for pods that say nothing.
4. **NetworkPolicy**: default deny, DNS, and the ways that are wanted.
5. **Pod Security**: labels that enforce `baseline` or `restricted`.
6. **Labels** for the owner and the cost center.

Create this package from a template, in Git, so that every team gets the same. In short form:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: team-blue
  labels:
    owner: team-blue
    pod-security.kubernetes.io/enforce: restricted
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: team-blue-edit
  namespace: team-blue
subjects:
  - kind: Group
    name: team-blue
    apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: ClusterRole
  name: edit
  apiGroup: rbac.authorization.k8s.io
```

### What stays shared

Some things have no namespace, and here the teams meet:

- **CRDs and operators.** There is one version of a CRD for the entire cluster. If team A needs the new version and team B the old one, they have a conflict.
- **The API server.** A script of one team that lists all objects in a loop slows it down for all. A built-in mechanism, **API Priority and Fairness**, limits the damage.
- **CoreDNS and the ingress controller.** One team can overload them.
- **Nodes.** Disk speed and network are hardly limited by Kubernetes. A pod that writes a lot slows its neighbors. This is the **noisy neighbor** problem.
- **Host names.** Two teams may both claim `shop.example.com` in their Ingress. An admission rule or the listeners of a Gateway decide who may use which.

### Own nodes for a tenant

Taints and node selectors give a team its own machines. This helps with noisy neighbors, special licenses and higher security. It costs money, since the free space of one pool cannot be used by another. An admission rule should set the selector and the toleration automatically by namespace. Otherwise a team can simply write the toleration for the nodes of others.

### The platform team

In a company with many teams, a small team runs the cluster as a product. It offers a paved way: a template for a service with Deployment, probes, monitoring, pipeline and alarms. The teams then do not need to know each detail of this course. A good sign is when a new service goes from an empty repository to production within a day, without a ticket. A bad sign is a wiki page with 40 steps.

### Exercise

Two teams share a cluster. Team A started 400 pods for a test, and new pods of team B stay `Pending`. Then a pod of team A wrote so much that team B's database on the same node became slow. Which measure prevents which problem? What remains?

### Solution

A ResourceQuota for team A limits the sum of its requests and the number of pods, so it cannot fill the cluster. In addition, the pods of the production database get a higher priority class. Quotas do not limit the speed of disks, so the second problem needs another measure: the database gets nodes of its own with a taint, or a network disk with a guaranteed speed. What remains is the shared control plane. If team A creates thousands of objects per minute, all feel it. A separate cluster for load tests is the clean solution.

### Key points

- Namespaces with RBAC, quotas, network policies and pod security separate teams that trust each other.
- Strangers with their own code need separate nodes with stronger runtimes, or separate clusters.
- CRDs, DNS, the API server and disk speed remain shared.
- Create the equipment of a namespace from a template in Git.

### Questions

Question: Is a namespace enough to separate two customers?
Answer: For customers who run their own code, no. Pods share the kernel of the nodes, the control plane and cluster-wide objects. I would use separate clusters or at least own nodes with a sandboxed runtime, plus RBAC, quotas and network policies.

Question: What do you set up when a new team gets a namespace?
Answer: A role binding for its group, a quota, default requests and limits, a default deny network policy with DNS allowed, the pod security level and labels for owner and costs. All of it comes from a template in Git, so that nothing is forgotten.

Question: What are the arguments for one large cluster and for many small ones?
Answer: One cluster uses its nodes better and needs only one upgrade and one set of tools. Many small ones limit the effect of a failure, separate teams completely and allow different versions. Many companies choose a middle way: a few clusters by environment and region, shared by teams.
