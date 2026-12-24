---
title: Resources, health and scaling
level: intermediate
---

## Requests and limits
The scheduler must decide whether a pod still fits on a node. A node must decide what happens when its pods want more than it has. For both, you say how much each container needs. These two numbers, requests and limits, have more influence on cost and stability than any other setting in Kubernetes.

### The two numbers

```yaml
containers:
  - name: web
    image: registry.example.com/shop:1.4.0
    resources:
      requests:
        cpu: 250m
        memory: 256Mi
      limits:
        memory: 512Mi
```

A **request** is what the container gets reserved. The scheduler adds up the requests of all pods on a node and places a new pod only where enough is left. A **limit** is the most it may use. The kernel enforces it.

CPU is counted in cores. `250m` is 250 thousandths, a quarter of a core. Memory is counted in bytes: `Mi` is 1024 times 1024, and `M` is a million. Do not write `512m` for memory. It means half a byte, and it is a real mistake that people make.

### The scheduler counts promises, not use

```python
NODE = {"cpu": 4000, "memory": 8192}
PODS = [{"cpu": 1000, "memory": 1024}] * 3 + [{"cpu": 500, "memory": 2048}]


def fits(pod):
    return {
        kind: NODE[kind] - sum(p[kind] for p in PODS) - pod[kind] for kind in NODE
    }


for pod in ({"cpu": 500, "memory": 512}, {"cpu": 750, "memory": 512}):
    left = fits(pod)
    print(pod, "fits" if min(left.values()) >= 0 else "Pending", left)
```

Output:
```text
{'cpu': 500, 'memory': 512} fits {'cpu': 0, 'memory': 2560}
{'cpu': 750, 'memory': 512} Pending {'cpu': -250, 'memory': 2560}
```

The second pod stays `Pending` with `Insufficient cpu`, even if all pods on the node are asleep. The real use does not matter. So requests that are too high waste nodes, and requests that are too low put too many pods on one. `kubectl describe node worker-1` shows the sum under `Allocated resources`.

### At the limit

| Resource | What happens at the limit |
|---|---|
| CPU | the container is slowed down (throttling), nothing dies |
| Memory | a process is killed, the container restarts, the reason is `OOMKilled` |

When a node is busy, the CPU is divided in proportion to the requests. A container with a request of 500m gets twice as much as one with 250m. Free CPU goes to whoever wants it, up to the limit.

### Should you set CPU limits?

Opinions differ, and an interviewer may want to hear both sides. Against them: a container is slowed down although the node has free CPU, and this shows up as odd delays in the slowest answers. The request already guarantees a fair share. For them: predictable behavior, no surprise when the free capacity disappears one day, and protection when somebody sets the requests badly. A common compromise is: always a memory limit, always both requests, and a CPU limit only where it is needed, for example in a cluster shared by several customers.

For memory, many teams set the limit equal to the request. Memory cannot be taken away gently. If all pods use more than they requested, the node runs out, and somebody is killed.

### Finding the right numbers

1. Start with an estimate, and measure under real load for a week, with `kubectl top pods --containers` or a monitoring system.
2. Memory request: a little above the normal peak. Memory limit: the same or somewhat more.
3. CPU request: about what it uses in busy hours.
4. Check again after larger releases.

The runtime must know the limit. Java, Node.js and Go need settings so that their memory stays below it. For example, set `GOMEMLIMIT` or `-XX:MaxRAMPercentage`.

### Changing a running pod

For a long time, every change of these numbers replaced the pod. Current versions can **resize a pod in place**. This feature is stable since version 1.35:

```bash
kubectl patch pod shop-7d9c5-x --subresource resize --patch \
  '{"spec":{"containers":[{"name":"web","resources":{"requests":{"cpu":"800m"}}}]}}'
```

A change in the Deployment still starts a rolling update, because it changes the template.

### Exercise

A node has 4 cores and 16 GB. Each pod requests 100m CPU and 1Gi memory, and really uses 800m CPU and 300Mi memory under load. How many pods does the scheduler place, roughly, and what happens under load? Improve the numbers.

### Solution

Memory allows about 14 or 15 pods, since a part of the node is reserved for the system. By CPU, almost 40 would fit. Under load, 14 pods want about 11 cores, but there are 4. Each gets about a third of what it needs, and all are slow, while 70 percent of the reserved memory is unused. Better: `cpu: 700m` and `memory: 400Mi`. Then about 5 pods fit, limited by the CPU, and each works well. If more are needed, the cluster grows. Nodes with more cores and less memory would fit this application better.

### Key points

- The scheduler uses requests, and the kernel enforces limits.
- Over the memory limit a container is killed, over the CPU limit it is slowed down.
- `Pending` with `Insufficient cpu` is about reserved CPU, not about used CPU.
- Always set both requests and a memory limit, and base them on measurements.

### Questions

Question: What is the difference between a request and a limit?
Answer: The request is reserved for the container and decides on which node the pod fits. The limit is the most the container may use while it runs. CPU above the limit is throttled, memory above the limit leads to an OOM kill.

Question: A node is idle, but a new pod is Pending with "Insufficient cpu". How can that be?
Answer: The scheduler adds up the requests of the pods and not their real use. The requests already fill the node. Lower them to realistic values, or add nodes.

Question: What are the arguments for and against CPU limits?
Answer: Against: they slow a container down even when the node has free CPU, which raises latency. For: predictable behavior and protection of others in shared clusters. Requests give a fair share in any case. Many teams set limits for memory only, plus requests for both.

Question: What happens if you set no requests at all?
Answer: The scheduler thinks the pod needs nothing and may place too many on one node. When memory gets short, such pods are the first to be killed. Autoscaling by CPU percentage does not work either, since it is measured against the request.

## Quality of service, eviction, priority and quotas
A node runs out of memory. Which pod must go? Two teams share a cluster, and one of them uses everything. Who stops it? This lesson covers the rules for bad times.

### Three classes

Kubernetes puts each pod into a **quality of service class**, computed from its requests and limits. You cannot set it directly.

| Class | Condition |
|---|---|
| `Guaranteed` | every container has limits for CPU and memory, and the requests are equal to them |
| `Burstable` | not guaranteed, but at least one request or limit is set |
| `BestEffort` | nothing is set at all |

```bash
kubectl get pod shop-7d9c5-x -o jsonpath='{.status.qosClass}'
```

If you set only a limit, the request is taken from it, so a pod with nothing but limits for both is Guaranteed too.

If the kernel must kill a process because the whole node is out of memory, it hits BestEffort pods first, then Burstable ones that use much more than they requested, and Guaranteed ones last.

### Eviction by the kubelet

The kubelet tries to act before the kernel must. It watches memory and disk of its node. If less than a threshold is free, by default 100 MiB of memory or 10 percent of the disk, it **evicts** pods. An evicted pod ends with the status `Evicted`, and its controller creates a new one elsewhere.

The order for memory is: first pods that use more than they requested, among these the ones with the lowest priority, and then those that exceed their request the most. So a pod that stays below its request is quite safe. This is the best reason for honest requests.

The node also gets a condition such as `MemoryPressure` or `DiskPressure` and a matching taint, so that no new pods arrive for a while.

### Priority and preemption

If the cluster is full, an important pod can push out a less important one. You define classes with numbers:

```yaml
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: shop-critical
value: 100000
globalDefault: false
description: Services that earn money
```

A pod uses it with `priorityClassName: shop-critical`. If no node has room, the scheduler looks for a node where removing pods with a **lower** priority would make room. It evicts them, and they get their normal time to shut down. This is called **preemption**. With `preemptionPolicy: Never`, a pod waits at the front of the queue but pushes nobody out.

Kubernetes has two built-in classes, `system-cluster-critical` and `system-node-critical`, for its own parts. For your own use, a few levels are enough, such as critical, normal and batch. If every team calls its pods critical, nothing is.

> Keep an eye on who may use which class. Without a limit, any user can create pods that push out those of others. A ResourceQuota can restrict priority classes.

### Quotas for a namespace

A **ResourceQuota** limits the sum of a namespace:

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: team-blue
  namespace: blue
spec:
  hard:
    requests.cpu: "20"
    requests.memory: 64Gi
    limits.memory: 96Gi
    pods: "100"
    persistentvolumeclaims: "20"
    services.loadbalancers: "2"
```

When the sum is reached, new pods are refused. The refusal hits the ReplicaSet and not you. So `kubectl apply` succeeds, and simply no pods appear. The reason is in the events of the ReplicaSet: `exceeded quota: team-blue`. Many people search for this for a long time.

If a quota for CPU or memory exists, every pod must state its requests, or it is refused. A **LimitRange** helps: it sets default values for containers that say nothing, and allowed minimum and maximum values.

```yaml
apiVersion: v1
kind: LimitRange
metadata:
  name: defaults
  namespace: blue
spec:
  limits:
    - type: Container
      defaultRequest: { cpu: 100m, memory: 128Mi }
      default: { memory: 256Mi }
      max: { memory: 4Gi }
```

`default` is the default **limit**, which the name does not say. A LimitRange applies only to pods that are created afterwards.

### Exercise

On a node with 8 GB there are three pods: A requests 2 GB and uses 1.8, B requests 1 GB and uses 3.5, C requests nothing and uses 1.5 GB. The memory gets short. All have the same priority. Who is evicted first, and in which class is each, if only memory requests are set?

### Solution

A and B are Burstable, since a request but no equal limit is set. C is BestEffort. The kubelet looks first at pods above their request: B exceeds it by 2.5 GB, C by 1.5 GB because its request counts as zero, and A stays below. With equal priority, B goes first and then C. A is safe, although it uses more memory than C. If the kernel must act suddenly instead, C is the most likely victim, as BestEffort has the worst rating there.

### Key points

- The class follows from requests and limits: Guaranteed, Burstable or BestEffort.
- Under memory pressure, pods above their request are evicted first.
- Preemption removes pods of lower priority to make room for a more important one.
- A quota refuses new pods, and the message is in the events of the ReplicaSet.

### Questions

Question: What are the QoS classes, and why do they matter?
Answer: Guaranteed means that requests equal limits for CPU and memory in all containers, BestEffort means that nothing is set, and Burstable is everything between. When a node runs out of memory, BestEffort pods are killed first and Guaranteed ones last.

Question: You applied a Deployment, and no pods appear. There is no error. What could it be?
Answer: The ReplicaSet may be refused when it creates pods, for example by a quota or an admission rule. I look at kubectl describe replicaset or the events of the namespace. The message exceeded quota or forbidden is there.

Question: What is the difference between eviction and preemption?
Answer: Eviction by the kubelet happens because a node lacks memory or disk. Preemption is done by the scheduler: it removes pods with lower priority so that a pending pod with higher priority can be placed.

Question: What does a LimitRange do that a ResourceQuota does not?
Answer: It works on single containers or pods: it sets default requests and limits, and smallest and largest allowed values. A ResourceQuota limits the sum of a whole namespace.

## Liveness, readiness and startup probes
A process can run and still be useless, because it hangs or because it is still loading data. Kubernetes sees only the process. With **probes** you teach it to ask the application. There are three kinds, and mixing them up has caused real outages.

### Three questions

| Probe | Question | If it fails |
|---|---|---|
| `readinessProbe` | can you take requests now? | the pod gets no traffic from Services, and keeps running |
| `livenessProbe` | are you beyond help? | the container is restarted |
| `startupProbe` | have you finished starting? | until it succeeds, the other two do not run; if it never does, the container is restarted |

```yaml
containers:
  - name: web
    image: registry.example.com/shop:1.4.0
    ports:
      - { name: http, containerPort: 8080 }
    startupProbe:
      httpGet: { path: /livez, port: http }
      periodSeconds: 5
      failureThreshold: 30
    readinessProbe:
      httpGet: { path: /readyz, port: http }
      periodSeconds: 5
      timeoutSeconds: 2
      failureThreshold: 3
    livenessProbe:
      httpGet: { path: /livez, port: http }
      periodSeconds: 10
      timeoutSeconds: 2
      failureThreshold: 3
```

This application may take up to 150 seconds to start: 30 tries every 5 seconds. After that, readiness takes the pod out of the traffic after about 15 seconds of trouble, and liveness restarts it after about 30.

### Ways to ask

- `httpGet`: any answer from 200 to 399 is a success.
- `tcpSocket`: the port accepts a connection. That says little, because a program that hangs may still accept connections.
- `exec`: a command in the container ends with code 0. It starts a process each time, which costs something with short periods.
- `grpc`: for services that follow the gRPC health protocol.

The kubelet on the node asks, and not the Service. The default for `timeoutSeconds` is only 1 second. Under load, this is too short for many applications, and then healthy pods seem sick.

### What should the endpoints check?

This is the heart of the matter.

**Liveness checks only the process itself.** The simplest useful answer is a fixed "ok" from the normal web server. If the program cannot even answer this, a restart helps. Never check the database here. Imagine the database is slow for a minute. All pods fail their liveness probe, all are restarted at once, all open new connections at the same moment, and a small problem becomes an outage.

**Readiness checks whether this pod can do its work.** Has it loaded its data? Are its own workers free? Whether to check a shared database here is disputed. If the database is down, all pods become unready together, and users get a 503 from the proxy in place of a clear error page from the application. Often it is better to stay ready and answer with a good error. Check things that concern only this one pod.

> If you are not sure whether you need a liveness probe, leave it out. A program that ends when it breaks is restarted anyway. A bad liveness probe does more harm than none. A readiness probe, on the other hand, you nearly always need.

### The small state machine

In code, both endpoints are short. The important part is that readiness can change, also at the end of life:

```python
class Health:
    def __init__(self):
        self.loaded = False
        self.stopping = False

    def livez(self):
        return 200

    def readyz(self):
        return 200 if self.loaded and not self.stopping else 503


health = Health()
print("starting:", health.livez(), health.readyz())
health.loaded = True
print("serving: ", health.livez(), health.readyz())
health.stopping = True
print("stopping:", health.livez(), health.readyz())
```

Output:
```text
starting: 200 503
serving:  200 200
stopping: 200 503
```

### Reading failures

`kubectl describe pod` shows events such as these:

```text
Warning  Unhealthy  Readiness probe failed: HTTP probe failed with statuscode: 503
Warning  Unhealthy  Liveness probe failed: Get "http://10.244.1.8:8080/livez":
                    context deadline exceeded
Normal   Killing    Container web failed liveness probe, will be restarted
```

`context deadline exceeded` means that the answer took longer than the timeout. `connection refused` means that nothing listens on this port (yet). A pod with many restarts, exit code 137 or 143 and no `OOMKilled` was often killed by its own liveness probe.

### Exercise

A Java service needs 60 to 90 seconds to start. It has only a liveness probe with `initialDelaySeconds: 30`, `periodSeconds: 10` and `failureThreshold: 3`. What do you observe, and how do you repair it?

### Solution

After 30 seconds, the checks begin and fail. After the third failure, about 50 seconds after the start, the container is killed, before it was ever ready. This repeats forever, and the pod shows `CrashLoopBackOff`, although the program has no fault. Add a startup probe with enough patience, for example `periodSeconds: 5` and `failureThreshold: 36` for three minutes, and remove `initialDelaySeconds`. A larger delay would work too, but then a hang right after a fast start would be noticed late. Add a readiness probe as well. Without one, the pod gets traffic from the first second.

### Key points

- Readiness controls traffic, liveness restarts, and startup gives slow programs time.
- Liveness must never depend on a database or another service.
- The default timeout is one second, which is often too short.
- A readiness probe is needed for safe rolling updates.

### Questions

Question: What is the difference between a liveness and a readiness probe?
Answer: A failed readiness probe removes the pod from the endpoints of its Services, but it keeps running and can recover. A failed liveness probe restarts the container. Readiness answers "can it serve now", liveness answers "is a restart the only help".

Question: Why is it dangerous to check the database in a liveness probe?
Answer: If the database is slow or down, the probes of all pods fail and all are restarted at once. This does not help the database, and the reconnecting pods add load. A partial problem becomes a complete outage.

Question: What is a startup probe good for?
Answer: For programs that start slowly or take a varying time. Until it succeeds, the liveness and readiness probes do not run. So the liveness probe can be strict in normal operation without killing the program during its start.

Question: A pod restarts every few minutes, and its log shows no error. What do you suspect?
Answer: A liveness probe that fails, perhaps because the timeout is too short under load. kubectl describe shows events with "Liveness probe failed". The other candidate is an OOM kill, which is visible as the reason of the last state.

## Shutting down cleanly, disruption budgets and node drains
Pods end all the time: at each release, when the cluster shrinks, and when a node gets a new operating system. If each end costs some requests, users see errors every day. With a few settings, nobody notices anything.

### What happens when a pod ends

When a pod is deleted, several things start **at the same time**:

1. The pod is marked as `Terminating`, and it is taken out of the endpoints of its Services. This news travels to kube-proxy on all nodes and to the proxies of Ingress or Gateway. It takes a moment.
2. The kubelet runs the `preStop` hook, if there is one, and then sends SIGTERM to the main process of each container.
3. After `terminationGracePeriodSeconds`, 30 by default, whatever still runs is killed with SIGKILL. The time includes the hook.

The first two do not wait for each other. So your program may already refuse connections while some proxies still send new ones. Users see "connection refused" for a fraction of a second at each release. The remedy looks strange but is standard: wait a little before you stop.

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: web
      image: registry.example.com/shop:1.4.0
      lifecycle:
        preStop:
          sleep:
            seconds: 10
```

During these 10 seconds, the application keeps working as usual, and the news spreads. Then SIGTERM arrives. The program takes no new connections, finishes the open requests and ends. The older form of the hook is `exec: { command: ["sleep", "10"] }`, which needs a `sleep` program in the image.

The grace period must cover both: 10 seconds of waiting plus the longest request plus a reserve.

### The checklist for updates without errors

- a readiness probe that tells the truth
- `maxUnavailable: 0`, or enough copies to do without one
- a `preStop` sleep
- a program that handles SIGTERM, as process 1 in the container
- a sufficient grace period
- compatible versions, since both run at the same time

Leave out one of these, and you lose some requests.

### Disruption budgets

There are two kinds of interruptions. **Involuntary** ones are failures, such as a dead machine. **Voluntary** ones are planned: somebody drains a node, or the autoscaler removes one. For the second kind you can set a limit with a **PodDisruptionBudget**:

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: shop
spec:
  maxUnavailable: 1
  selector:
    matchLabels:
      app: shop
  unhealthyPodEvictionPolicy: AlwaysAllow
```

A drain asks the API to evict each pod. If this would break the budget, the request is refused, and the drain waits and tries again. So only one pod of the shop is missing at any time, and the next is evicted only when a replacement is ready. In place of `maxUnavailable`, you can use `minAvailable: 2`.

`AlwaysAllow` lets pods that are not ready anyway be evicted at any time. Otherwise a broken application can block a drain forever.

| Event | Does the budget apply? |
|---|---|
| `kubectl drain`, node upgrades, autoscaler | yes |
| crash of a node | no, but the missing pods count |
| `kubectl delete pod` | no |
| rolling update of a Deployment | no, that has its own settings |

A classic mistake is `minAvailable: 1` with a single replica, or `maxUnavailable: 0`. Then no eviction is ever allowed, and the upgrade of the nodes stops at this pod. A budget makes sense only from two copies on.

### Draining a node

```bash
kubectl drain worker-2 --ignore-daemonsets --delete-emptydir-data --timeout=10m
```

| Message | Meaning |
|---|---|
| `Cannot evict pod as it would violate the pod's disruption budget` | the drain waits; check whether the other copies are ready |
| `cannot delete DaemonSet-managed Pods` | add `--ignore-daemonsets` |
| `cannot delete Pods with local storage` | `emptyDir` data would be lost; confirm with the option |
| `cannot delete Pods that declare no controller` | nobody would replace the pod; `--force` deletes it anyway |

### Exercise

A service has 2 replicas, a budget with `minAvailable: 2`, and the platform team cannot upgrade the nodes. The owner of the service says that it must never have fewer than two copies. Find a solution that satisfies both.

### Solution

With 2 copies and at least 2 available, no pod can ever be evicted, because an eviction removes the old pod before a new one runs. Run 3 replicas. Then one may be missing, two remain, and the drain goes on as soon as the third is ready again elsewhere. The price is one more copy. The wish "never fewer than two" is not possible with exactly two copies anyway, because a crash of a node does not ask for permission.

### Key points

- Removal from the endpoints and SIGTERM happen in parallel, so a short `preStop` sleep prevents errors.
- The grace period covers the hook and the shutdown together.
- A disruption budget limits planned evictions, not crashes and not rollouts.
- A budget that allows no eviction blocks node upgrades.

### Questions

Question: Users see a few connection errors at every rollout, although the application handles SIGTERM. Why?
Answer: The pod gets SIGTERM while some proxies still have it in their list. New connections arrive at a program that no longer accepts them. A preStop sleep of a few seconds keeps it serving until the change has reached everybody.

Question: What is a PodDisruptionBudget, and what does it not protect against?
Answer: It limits how many pods of an application may be missing because of voluntary evictions, such as node drains and scaling down the cluster. It cannot prevent the failure of a node or a crash, and it does not apply to kubectl delete or to the rolling update of a Deployment.

Question: A node drain hangs for an hour. What do you look at?
Answer: Usually a disruption budget that allows no eviction: too few replicas, minAvailable equal to the number of copies, or pods that do not become ready. kubectl get pdb -A shows ALLOWED DISRUPTIONS 0 for the one responsible.

Question: What happens if a program needs longer than the grace period?
Answer: The kubelet sends SIGKILL, and the program ends at once in the middle of its work. Raise terminationGracePeriodSeconds, or make the work divisible, so that it can be interrupted and continued by another pod.

## Autoscaling pods with the HPA
In the morning ten users are there, at noon ten thousand. With a fixed number of pods you pay for noon all day, or you are too slow at noon. The **HorizontalPodAutoscaler**, short HPA, changes the number of replicas according to the load.

### The manifest

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: shop
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: shop
  minReplicas: 3
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60
```

It means: hold the average CPU use of the pods at 60 percent **of their request**. The numbers come from the **metrics server**, a small component that must be installed. Many managed clusters have it. If `kubectl top pods` works, it is there.

### The formula

Every 15 seconds, the HPA computes:

```text
wanted = ceil(current replicas * current value / target value)
```

```python
import math


def wanted(replicas, value, target, low, high, tolerance=0.1):
    ratio = value / target
    if abs(ratio - 1) <= tolerance:
        return replicas
    return max(low, min(high, math.ceil(replicas * ratio)))


for replicas, cpu in ((3, 90), (5, 64), (5, 30), (10, 180)):
    print(f"{replicas} pods at {cpu}% ->", wanted(replicas, cpu, 60, 3, 20))
```

Output:
```text
3 pods at 90% -> 5
5 pods at 64% -> 5
5 pods at 30% -> 3
10 pods at 180% -> 20
```

A difference of up to 10 percent is ignored, so that the number does not swing all the time. In the last line, the formula gives 30, but the maximum is 20. A HPA that stays at its maximum is a warning: raise the limit, or find out why so much is needed.

### Up fast, down slowly

By default, it grows quickly, but before it shrinks, it looks at the last five minutes and takes the highest number. This avoids removing pods in a short pause and starting them again a minute later. You can change both directions:

```yaml
spec:
  behavior:
    scaleUp:
      policies:
        - { type: Percent, value: 100, periodSeconds: 30 }
    scaleDown:
      stabilizationWindowSeconds: 600
      policies:
        - { type: Pods, value: 2, periodSeconds: 60 }
```

It now doubles at most every 30 seconds and removes at most two pods per minute.

### Why it does not react

| Symptom | Cause |
|---|---|
| `TARGETS` shows `<unknown>/60%` | no metrics server, or a container without a CPU request |
| the number jumps up and down | the target is too close to normal use, or readiness is wrong |
| it reacts too late | pods start slowly; keep more copies ready, or use an earlier signal |
| new pods stay `Pending` | the nodes are full; the cluster itself must grow |
| the number is reset at each release | `replicas` is in the file; remove it |

```bash
kubectl get hpa shop --watch
kubectl describe hpa shop
```

### Other signals

CPU fits work that computes. A service that waits for a database has little CPU use, even when it is overloaded. Memory is mostly a bad signal, because many programs do not give memory back, so the number never falls. Better signals are requests per second per pod, or the length of a queue. The HPA can use them as `Pods`, `Object` or `External` metrics, if an adapter provides them.

**KEDA** is a popular extension for this. It knows many sources, such as queues, databases and schedules, and it can scale to **zero**, which the plain HPA normally does not do. That is ideal for workers that have nothing to do at night.

### Autoscaling is no cure for everything

More pods help only if the pods are the bottleneck. If all wait for one database, twenty copies open more connections and make it worse. Set `maxReplicas` with this in mind: replicas times connections per pod must stay below what the database allows. And test the scaling with a load test before the big day.

### Exercise

A Deployment runs 4 pods with a CPU request of 200m. The HPA has a target of 50 percent. Under load, each pod uses 300m. How many pods will there be? A colleague then raises the request to 600m without changing anything else. What happens?

### Solution

300m of 200m is 150 percent. 4 * 150 / 50 = 12 pods. The load of 1200m is then spread to 100m each, which is 50 percent. With a request of 600m, the same total load is 1200m / 50 percent of 600m, so 4 pods are enough. The utilization always refers to the request, so changing the request changes the scaling too. Both settings must be decided together.

### Key points

- The HPA computes replicas from the ratio of current value to target value.
- CPU percentage refers to the request, so without a request it does not work.
- It scales up quickly and down after a stable window of five minutes.
- Choose a signal that follows the load, such as requests or queue length, and mind the database.

### Questions

Question: How does the HorizontalPodAutoscaler decide on the number of pods?
Answer: It multiplies the current number by the ratio of the measured average to the target and rounds up, within the minimum and maximum. Small differences are ignored. For CPU, the value is a percentage of the request.

Question: kubectl get hpa shows unknown as the current value. What is wrong?
Answer: The HPA gets no numbers. Either the metrics server is missing or broken, which kubectl top pods shows, or a container in the pods has no request for the resource, so no percentage can be computed.

Question: Why is memory often a poor metric for autoscaling?
Answer: Many programs keep memory for reuse and do not give it back when the load falls. The HPA then scales up but never down. More pods also do not reduce the memory of the existing ones. Requests per second or queue length follow the load better.

Question: Can you use the HPA for a worker that should have zero pods when the queue is empty?
Answer: The plain HPA normally keeps at least one pod, since it needs pods to measure CPU. An extension such as KEDA watches the queue from outside and can scale from zero to one and back.

## Scaling nodes, right sizing and cost
The HPA starts more pods, but the nodes are full. Or the opposite: the night is quiet, and you pay for thirty empty machines. The number of nodes must follow the pods, and the requests must fit the truth. This is also where the money is.

### Scaling the cluster

A node autoscaler watches for pods that are `Pending` because no node has room. It then orders a machine from the cloud. It also looks for nodes that are hardly used, moves their pods elsewhere and gives them back.

| Tool | How it works |
|---|---|
| Cluster Autoscaler | changes the size of node groups that you defined, each with one kind of machine |
| Karpenter | picks a fitting kind of machine directly for the waiting pods, without fixed groups |

A new machine needs one to several minutes to be ready. For sudden peaks, this is long. A trick is to keep a reserve with **placeholder pods**: pods that do nothing, with a very low priority. When real pods need room, the placeholders are pushed out at once and wait for a new node themselves.

The autoscaler counts requests, like the scheduler. If your pods request nothing, it never sees a reason to grow. If they request far too much, it buys machines that stay idle.

### Why a node is not removed

- A pod there has a disruption budget that allows no eviction.
- A pod has no controller, or uses local storage, depending on the settings.
- A pod has the annotation `cluster-autoscaler.kubernetes.io/safe-to-evict: "false"`.
- Strict affinity rules leave no other place.

### The right size of a pod

The **VerticalPodAutoscaler**, VPA, watches the real use and recommends requests. It is a separate installation.

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: shop
spec:
  targetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: shop
  updatePolicy:
    updateMode: "Off"
```

With the mode `Off`, it only recommends, and you read the numbers with `kubectl describe vpa shop`. This is the safest way to use it. In other modes it applies the values itself, which may restart pods. Do not let the HPA and the VPA both act on CPU for the same application, because they work against each other: one adds pods while the other makes them larger.

### Where the money goes

You pay for nodes, not for pods. So the question is how well the nodes are used. Compare three numbers for each application: what is requested, what is used, and what the node offers.

```python
apps = [("shop", 10, 1.0, 0.22), ("search", 4, 2.0, 1.60), ("report", 6, 1.5, 0.15)]
total = waste = 0
for name, pods, request, used in apps:
    reserved, idle = pods * request, pods * (request - used)
    total, waste = total + reserved, waste + idle
    print(f"{name:7} reserved {reserved:4.1f} cores, idle {idle:4.1f}")
print(f"idle share: {waste / total:.0%}")
```

Output:
```text
shop    reserved 10.0 cores, idle  7.8
search  reserved  8.0 cores, idle  1.6
report  reserved  9.0 cores, idle  8.1
idle share: 65%
```

Two thirds of the reserved CPU do nothing here. `report` and `shop` are the places to begin.

### What saves the most

1. **Correct requests.** This is nearly always the largest item.
2. **Remove what nobody uses**: old namespaces, disks without a claim, forgotten load balancers.
3. **Switch off test systems** at night and at weekends.
4. **Cheaper machines**: spot machines cost far less, but the provider takes them back with a short warning. They fit stateless services with several copies and jobs that can be repeated. Keep databases off them, with taints.
5. **Fewer, larger nodes** waste less on system pods. But the failure of one hurts more.
6. **Traffic between zones** costs money at many providers. With `trafficDistribution: PreferClose` in a Service, traffic prefers endpoints in the same zone.

For fairness, show each team its own costs, by labels or namespaces. Tools such as OpenCost do this. A team that sees its numbers acts by itself.

### Exercise

A cluster has 12 nodes. The autoscaler never goes below 12, although the average CPU use is 15 percent. List your steps to find the reason.

### Solution

First look at the reserved resources and not at the use: `kubectl describe nodes` under `Allocated resources`. If the requests fill 80 percent, the autoscaler is right, and the requests must be lowered with the help of the VPA recommendations. If they are low too, read the log or the status of the autoscaler, which names the reason for each node. Then look for budgets that allow no eviction (`kubectl get pdb -A`), pods without a controller, and system pods in `kube-system` that it may not move. Last, check the smallest size set for the node group. It may simply be 12.

### Key points

- Node autoscalers react to pending pods and to requests, not to real use.
- A new node takes minutes, so keep some reserve for peaks.
- The VPA in the mode `Off` is a good adviser for requests.
- Requests that are too high are the most common waste of money.

### Questions

Question: What is the difference between the HPA, the VPA and the cluster autoscaler?
Answer: The HPA changes the number of pods, the VPA changes the requests of the pods, and the cluster autoscaler changes the number of nodes. HPA and cluster autoscaler work well together: more pods become pending, and new nodes are added for them.

Question: How do you reduce the cost of a Kubernetes cluster?
Answer: I compare requests with real use and correct the largest differences first, because nodes are filled by requests. Then I remove unused objects, switch off test systems at night, let the number of nodes follow the load, and use spot machines for work that tolerates interruption.

Question: The HPA wants 20 pods, but 8 of them are Pending for three minutes. What is happening, and how can you soften it?
Answer: The nodes are full, and new machines are being started. To soften it, keep reserve capacity with low priority placeholder pods, scale earlier with a lower target, or use smaller images and faster starts, so that the time to the first request is shorter.

Question: Which workloads fit spot machines?
Answer: Stateless services with several copies spread over nodes, and jobs that can be repeated. They must handle SIGTERM quickly, because the machine disappears with a short warning. Databases and single copies do not fit.
