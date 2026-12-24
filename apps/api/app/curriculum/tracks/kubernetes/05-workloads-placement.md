---
title: Stateful sets, jobs and placing pods
level: intermediate
---

## StatefulSets: pods with an identity
The pods of a Deployment are like chairs in a waiting room: any one is as good as another. The members of a database are different. One is the leader, each has its own data, and the others must find it by name. For this there is the **StatefulSet**.

### What it promises

- **Fixed names**: `db-0`, `db-1`, `db-2`. If `db-1` dies, the new pod is again called `db-1`.
- **Own storage**: each pod gets its own claim, and the new `db-1` gets the claim of the old one.
- **Own DNS name**: `db-1.db.shop.svc.cluster.local`, through a headless service.
- **Order**: the pods start one after another from 0 upward, each only when the one before is ready. They stop in the opposite direction.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: db
spec:
  clusterIP: None
  selector: { app: db }
  ports:
    - port: 5432
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: db
spec:
  serviceName: db
  replicas: 3
  selector:
    matchLabels: { app: db }
  template:
    metadata:
      labels: { app: db }
    spec:
      containers:
        - name: postgres
          image: postgres:17
          env:
            - name: POSTGRES_PASSWORD_FILE
              value: /run/secrets/db/password
            - name: PGDATA
              value: /var/lib/postgresql/data/pgdata
          volumeMounts:
            - { name: data, mountPath: /var/lib/postgresql/data }
            - { name: secret, mountPath: /run/secrets/db, readOnly: true }
      volumes:
        - name: secret
          secret: { secretName: shop-db }
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests: { storage: 20Gi }
```

`volumeClaimTemplates` is a pattern. Kubernetes creates one claim per pod from it: `data-db-0`, `data-db-1`, `data-db-2`. `PGDATA` points to a subdirectory, because a new disk often contains a directory `lost+found`, and PostgreSQL refuses a directory that is not empty.

### What it does not promise

This manifest starts three **separate** databases, each with its own data. It does not copy anything between them, and it does not choose a leader. A StatefulSet gives names and storage. The replication must come from the software itself or from an operator. This misunderstanding is common, and interviewers ask about it. For one database without copies, `replicas: 1` is right and useful.

### Updates

An update replaces the pods from the highest number to the lowest, one at a time, and waits until each is ready. With a **partition**, only some are updated:

```yaml
updateStrategy:
  type: RollingUpdate
  rollingUpdate:
    partition: 2
```

Now only pods with the number 2 or higher get the new version. You can watch `db-2` for a day and then lower the partition to 0. With `type: OnDelete`, a pod is updated only when you delete it yourself.

If an update breaks a pod so that it never gets ready, the StatefulSet waits. Going back to the old template may not be enough, because it keeps waiting for the broken pod. Then you must delete this pod by hand.

If order is not needed, `podManagementPolicy: Parallel` starts and stops all pods at once when you scale.

### Scaling down and deleting

When you scale from 3 to 2, the pod `db-2` is removed, but its claim stays. If you scale up again, it finds its old data. The same is true when the StatefulSet is deleted. This protects your data and also costs money, if nobody cleans up. The field `persistentVolumeClaimRetentionPolicy` changes the behavior.

### A lost node

Suppose the node of `db-1` stops answering. Kubernetes does not know whether the machine is dead or only cut off from the network. If it started a second `db-1`, two processes might write to the same data. So it waits. The pod stays in the state `Terminating`, and no replacement appears. If you are **sure** that the machine is off, delete the node object or force the deletion:

```bash
kubectl delete pod db-1 --grace-period=0 --force
```

> Never use the force on a StatefulSet pod just because it is slow. If the old process is still alive, you may damage the data.

### Should a database run in Kubernetes?

It works, and many companies do it, with an operator that handles failover, backups and upgrades. It is demanding, though. A managed database outside the cluster is the better choice for small teams. For caches and test systems, a plain StatefulSet is fine.

### Exercise

Which kind do you choose, and why: an image resizing service with a temporary cache; a RabbitMQ cluster of three members; a single Prometheus that stores its data on a disk?

### Solution

The resizing service is a Deployment, because the cache can be lost and the copies are equal. RabbitMQ is a StatefulSet: the members find each other by fixed names and each keeps its own data. The single Prometheus has only one copy, but it has its own disk. A StatefulSet with one replica is the clean choice, since it never runs two pods on the disk during an update. A Deployment with the strategy `Recreate` would also work.

### Key points

- A StatefulSet gives each pod a fixed name, its own claim and a DNS name.
- It does not replicate data and does not choose a leader.
- Claims stay when you scale down or delete the set.
- After a node failure it waits, because two pods with one identity could damage data.

### Questions

Question: What is the difference between a Deployment and a StatefulSet?
Answer: Pods of a Deployment are interchangeable, have random names and usually share no identity. Pods of a StatefulSet have fixed names, their own storage that follows them, and an order for start and update. Use it for databases, queues and other clustered software.

Question: You set replicas to 3 for a PostgreSQL StatefulSet. Do you have a replicated database now?
Answer: No, you have three independent databases. Kubernetes supplies names and disks, but replication and failover must be configured in PostgreSQL or handled by an operator.

Question: Why does a StatefulSet need a headless service?
Answer: It gives each pod a stable DNS name, such as db-0.db. Members and clients can then reach a specific pod, for example the leader. A normal Service would send each connection to a random member.

Question: A node is down, and the StatefulSet pod on it is not replaced. Is this a bug?
Answer: No, it is on purpose. Kubernetes cannot tell whether the pod still runs and writes. Two pods with the same identity could corrupt the data. An administrator confirms that the machine is off, and then deletes the node or forces the deletion of the pod.

## Jobs and CronJobs: work that ends
Not everything runs forever. A database migration, a nightly report or the import of a file has a beginning and an end. In a Deployment, such a program would be started again as soon as it finishes. A **Job** runs pods until the work is done, and then leaves them alone.

### A Job

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: migrate-1-5-0
spec:
  backoffLimit: 3
  activeDeadlineSeconds: 600
  ttlSecondsAfterFinished: 86400
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: registry.example.com/shop-api:1.5.0
          command: ["python", "migrate.py"]
```

- `restartPolicy` must be `Never` or `OnFailure`. With `Never`, each try is a new pod, so you can read the logs of every failure. With `OnFailure`, the container restarts in the same pod.
- `backoffLimit` is the number of further tries after failures, 6 by default. Then the Job is `Failed`.
- `activeDeadlineSeconds` stops the Job after this time, whatever it is doing.
- `ttlSecondsAfterFinished` deletes the finished Job with its pods after a day. Without it, they stay until somebody deletes them.

```bash
kubectl wait --for=condition=complete job/migrate-1-5-0 --timeout=10m
kubectl logs job/migrate-1-5-0
```

A Job cannot be changed much after its creation. The template is fixed. So put the version in the name, as above, or delete the old Job before the new one.

### Many pieces of work

`completions` says how many pods must succeed, and `parallelism` how many run at the same time. With `completionMode: Indexed`, each pod gets a number in the variable `JOB_COMPLETION_INDEX`:

```yaml
spec:
  completions: 10
  parallelism: 3
  completionMode: Indexed
```

The program uses the number to choose its part:

```python
def part(files, index, total):
    return files[index::total]


files = [f"day-{day:02}.csv" for day in range(1, 8)]
for index in range(3):
    print(index, part(files, index, 3))
```

Output:
```text
0 ['day-01.csv', 'day-04.csv', 'day-07.csv']
1 ['day-02.csv', 'day-05.csv']
2 ['day-03.csv', 'day-06.csv']
```

Each file belongs to exactly one index. If the number of tasks changes all the time, a queue with a Deployment of workers fits better.

### Work can run twice

If a node fails in the middle of a job, a new pod begins from the start. So the work must be **idempotent**: doing it twice gives the same result as doing it once. Write results with a fixed name that is overwritten, or mark finished steps in the database.

### A CronJob

A **CronJob** creates a Job at certain times.

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: nightly-report
spec:
  schedule: "30 2 * * *"
  timeZone: "Europe/Berlin"
  concurrencyPolicy: Forbid
  startingDeadlineSeconds: 600
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 3
  jobTemplate:
    spec:
      backoffLimit: 1
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: report
              image: registry.example.com/report:3.0.1
```

The five fields of the schedule are minute, hour, day of the month, month and day of the week. So this one runs every day at 2:30. `*/15 * * * *` means every 15 minutes, and `0 8 * * 1` means Mondays at 8. Without `timeZone`, the time zone of the control plane counts, which is usually UTC. In zones with daylight saving time, 2:30 may not exist on one day of the year or may occur twice. Choose another hour if this matters.

| `concurrencyPolicy` | If the last run is still busy |
|---|---|
| `Allow` (default) | a second one starts beside it |
| `Forbid` | the new run is skipped |
| `Replace` | the old run is stopped, the new one starts |

`startingDeadlineSeconds` says how late a run may still start, for example after the control plane was down.

```bash
kubectl create job --from=cronjob/nightly-report report-now
kubectl patch cronjob nightly-report -p '{"spec":{"suspend":true}}'
```

The first starts a run by hand, which is the best way to test. The second pauses the schedule.

> A CronJob that fails tells nobody. Watch for failed Jobs, and for the time of the last success. "The backup has not run for three weeks" is a story that every experienced administrator knows.

### Exercise

A CronJob runs every 5 minutes, and a run usually takes 2 minutes. On Mondays there is more data, and a run takes 40 minutes. On Monday morning, the database is slow, and there are eight pods of this CronJob. Explain it, and give the fix.

### Solution

The default policy `Allow` starts a new run every five minutes, although the earlier ones are not finished. After 40 minutes, eight work at the same time on the same data and slow each other down further. `concurrencyPolicy: Forbid` allows only one at a time. In addition, set `activeDeadlineSeconds`, so that a run that hangs does not block all later ones forever. And check whether two runs at once have written wrong data.

### Key points

- A Job runs pods until the wanted number has succeeded.
- `restartPolicy: Never` keeps failed pods with their logs, and `backoffLimit` limits the tries.
- Work must survive being done twice.
- For CronJobs, set `concurrencyPolicy`, a time zone and an alarm for missing success.

### Questions

Question: Why not run a migration in a Deployment?
Answer: A Deployment expects its pods to run forever and starts them again after they finish. A Job runs until the program succeeds, counts failures, and then stops. A pipeline can wait for its completion before it updates the application.

Question: What does idempotent mean, and why does it matter for Jobs?
Answer: An operation is idempotent if repeating it does not change the result further. A Job may start a pod again after a crash or node failure, and a CronJob can in rare cases create two Jobs for one time. So the work must not, for example, send all invoices twice.

Question: What do you set so that two runs of a CronJob never overlap?
Answer: concurrencyPolicy Forbid. A new run is then skipped while the old one is active. An activeDeadlineSeconds on the Job makes sure that a hanging run ends at some point.

Question: What is the difference between restartPolicy Never and OnFailure in a Job?
Answer: With Never, each failed try leaves its pod and a new pod is created, so all logs are kept. With OnFailure, the container is restarted within the same pod, which leaves fewer objects, but the logs of older tries are lost.

## Choosing nodes: affinity and spreading
The scheduler usually finds a good node by itself. But sometimes you know more: this pod needs a graphics card, these copies must not all be in one data center, and this cache should be close to the application. Kubernetes has several ways to say this, from very simple to very exact.

### nodeSelector

Nodes have labels, for example for their zone, their processor type, or labels that you set. The simplest rule demands some of them:

```bash
kubectl get nodes --show-labels
kubectl label node worker-2 disk=ssd
```

```yaml
spec:
  nodeSelector:
    disk: ssd
    kubernetes.io/arch: amd64
```

All labels must match. If no node fits, the pod stays `Pending`.

### Node affinity

**Affinity** can do more: lists of values, "not in", and a difference between must and should.

```yaml
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
          - matchExpressions:
              - key: topology.kubernetes.io/zone
                operator: In
                values: ["zone-a", "zone-b"]
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 80
          preference:
            matchExpressions:
              - key: disk
                operator: In
                values: ["ssd"]
```

The names are long but honest. `required...` must be fulfilled. `preferred...` is a wish with a weight from 1 to 100, and if it cannot be met, the pod is placed elsewhere. `IgnoredDuringExecution` means that a pod already running stays when the label of the node changes later.

### Spreading copies

If all three copies of a service run on one node, its failure takes down the whole service. The scheduler tries to avoid this a little, but it promises nothing. With **topology spread constraints** you can demand it:

```yaml
spec:
  topologySpreadConstraints:
    - maxSkew: 1
      topologyKey: topology.kubernetes.io/zone
      whenUnsatisfiable: DoNotSchedule
      labelSelector:
        matchLabels: { app: shop }
    - maxSkew: 1
      topologyKey: kubernetes.io/hostname
      whenUnsatisfiable: ScheduleAnyway
      labelSelector:
        matchLabels: { app: shop }
```

`topologyKey` is the label that forms the groups: here zones in the first rule and single nodes in the second. `maxSkew` is the largest allowed difference between the fullest and the emptiest group. The check looks like this:

```python
def allowed(counts, max_skew=1):
    result = []
    for zone in counts:
        after = {**counts, zone: counts[zone] + 1}
        if after[zone] - min(after.values()) <= max_skew:
            result.append(zone)
    return result


print(allowed({"a": 2, "b": 1, "c": 1}))
print(allowed({"a": 1, "b": 1, "c": 1}))
print(allowed({"a": 2, "b": 2, "c": 0}))
```

Output:
```text
['b', 'c']
['a', 'b', 'c']
['c']
```

In the last case, only zone c is possible. If it is full, a pod with `DoNotSchedule` stays `Pending`. With `ScheduleAnyway`, the rule is only a wish. A good mixture is strict for zones and soft for nodes, as above.

The rule is checked only when a pod is scheduled. After a node failure and its return, the pods may be badly spread, and nothing moves them. A tool named **descheduler** can evict pods so that they are placed anew.

### Pod affinity and anti-affinity

These rules refer to other **pods** and not to labels of the node. "Put me on a node where a pod of the cache runs" is `podAffinity`. "Never put me on a node with another copy of me" is `podAntiAffinity`:

```yaml
spec:
  affinity:
    podAntiAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        - topologyKey: kubernetes.io/hostname
          labelSelector:
            matchLabels: { app: db }
```

This is right for the members of a database: at most one per node. But a strict rule limits the number of copies to the number of nodes, and it can block an update, because the additional pod finds no place. For stateless services, spreading is the better tool.

### Which one?

| Wish | Tool |
|---|---|
| only nodes of a certain kind | `nodeSelector` or required node affinity |
| rather these nodes | preferred node affinity |
| copies spread over zones and nodes | topology spread constraints |
| at most one per node | required pod anti-affinity |
| close to another application | pod affinity |
| nodes reserved for some pods | taints, in the next lesson |

`nodeName: worker-2` in the pod skips the scheduler completely. It checks no free capacity and is no tool for daily work.

### Exercise

A Deployment has 4 replicas, required anti-affinity by `kubernetes.io/hostname` with its own label, and the cluster has 4 worker nodes. The service runs. Now you update it with the default strategy, and one pod stays `Pending` with `didn't match pod anti-affinity rules`. Why? Give two solutions.

### Solution

With 4 replicas, `maxSurge` is 1, so a fifth pod is started. Every node already has a pod with this label, so none is allowed. With `maxUnavailable` 25%, one old pod is stopped at the same time, so the update usually goes on slowly, but with `maxUnavailable: 0` it hangs forever. Solutions: set `maxSurge: 0` and `maxUnavailable: 1`, or replace the strict rule by a spread constraint with `ScheduleAnyway`, which prefers different nodes but does not block.

### Key points

- `nodeSelector` is enough for simple demands, and affinity adds lists and wishes.
- Spread constraints keep copies in different zones and nodes.
- Required anti-affinity limits the number of copies and can block updates.
- All these rules count only at the moment of scheduling.

### Questions

Question: What is the difference between required and preferred affinity rules?
Answer: A required rule must be met, otherwise the pod stays Pending. A preferred rule gives points to fitting nodes, and the pod is placed elsewhere if none is available. Both are checked only when the pod is scheduled.

Question: How do you make sure that the failure of one zone does not stop your service?
Answer: Run at least three copies and use a topology spread constraint with the zone label, maxSkew 1 and DoNotSchedule. The remaining copies must be able to carry the load. A disruption budget protects against losing several at once during planned work.

Question: All pods of a service ended up on one node after maintenance. Why does Kubernetes not fix it?
Answer: Placement is decided once, when a pod is created. The scheduler does not move running pods. A rollout restart places them again, or the descheduler evicts badly placed pods regularly.

## Taints, tolerations and DaemonSets
Affinity is a wish of the pod. Sometimes the node must say no: this machine with an expensive graphics card is not for everybody, and that one is about to be repaired. And some programs must run on every node, without anybody counting them. This lesson covers both.

### Taints and tolerations

A **taint** is a mark on a node that keeps pods away. A **toleration** in a pod says "I accept this mark".

```bash
kubectl taint nodes gpu-1 dedicated=gpu:NoSchedule
kubectl describe node gpu-1 | grep -A2 Taints
kubectl taint nodes gpu-1 dedicated=gpu:NoSchedule-
```

The minus sign at the end of the last line removes the taint. A pod that may go there needs:

```yaml
spec:
  tolerations:
    - key: dedicated
      operator: Equal
      value: gpu
      effect: NoSchedule
  nodeSelector:
    hardware: gpu
```

| Effect | New pods without toleration | Pods already running |
|---|---|---|
| `NoSchedule` | are not placed | stay |
| `PreferNoSchedule` | are avoided if possible | stay |
| `NoExecute` | are not placed | are evicted |

> A toleration only allows, it does not attract. The pod above needs the `nodeSelector` as well, or it may land on any other node. To reserve nodes you need both: the taint keeps others out, and the selector brings the right ones in.

### Taints that Kubernetes sets itself

The nodes of the control plane have the taint `node-role.kubernetes.io/control-plane:NoSchedule`, so your applications do not run there. When a node has a problem, the control plane adds taints such as `node.kubernetes.io/not-ready`, `unreachable`, `disk-pressure` or `memory-pressure`.

The first two have the effect `NoExecute`. But every pod automatically gets a toleration for them of 300 seconds. That is why the pods of a dead node are replaced only after about five minutes, plus the time until the failure is noticed. For a quicker reaction, set a shorter time yourself:

```yaml
tolerations:
  - key: node.kubernetes.io/unreachable
    operator: Exists
    effect: NoExecute
    tolerationSeconds: 60
```

If it is too short, a brief network problem moves many pods for nothing.

### cordon and drain

For planned work on a node:

```bash
kubectl cordon worker-2
kubectl drain worker-2 --ignore-daemonsets --delete-emptydir-data
kubectl uncordon worker-2
```

`cordon` marks the node as not available for new pods. `drain` does this too and evicts the pods in an orderly way, so that they start elsewhere. After the work, `uncordon` opens the node again. The pods do not come back by themselves. A later lesson explains how to do this without lost requests.

### DaemonSets

A **DaemonSet** runs one pod on every node, or on every node that fits. If a node is added, it gets its pod. There is no `replicas`.

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: log-agent
  namespace: logging
spec:
  selector:
    matchLabels: { app: log-agent }
  updateStrategy:
    type: RollingUpdate
    rollingUpdate: { maxUnavailable: 1 }
  template:
    metadata:
      labels: { app: log-agent }
    spec:
      tolerations:
        - operator: Exists
          effect: NoSchedule
      containers:
        - name: agent
          image: fluent/fluent-bit:4.0
          resources:
            requests: { cpu: 50m, memory: 64Mi }
            limits: { memory: 128Mi }
          volumeMounts:
            - { name: logs, mountPath: /var/log, readOnly: true }
      volumes:
        - name: logs
          hostPath: { path: /var/log }
```

A toleration with `operator: Exists` and no key accepts every taint with this effect. So the agent also runs on the control plane and on reserved nodes. For monitoring this is right.

Typical DaemonSets collect logs, measure the node, set up the network or the storage, or look for attacks. `kube-proxy` and most network plugins run in this way.

Each megabyte in a DaemonSet counts once per node. With 200 nodes, a request of 500 MB is 100 GB in total. So keep requests small and honest. An update goes through the nodes one after the other, so with many nodes it takes a while. `maxUnavailable: 10%` speeds it up.

```bash
kubectl get daemonset -A
kubectl rollout status daemonset/log-agent -n logging
```

In the list, `DESIRED` is the number of nodes that should have the pod, and `READY` how many do. A difference shows a node with a problem.

### Exercise

You have three nodes with fast disks, only for databases. The label `disk=fast` is already set on them. After you set the taint `role=db:NoSchedule`, two things happen: a web application that already runs on one of these nodes stays there, and the database pods, which have a toleration, start on normal nodes. Explain and correct both.

### Solution

`NoSchedule` applies only to new pods. The web application must be moved once: drain the node, or replace the pod with `kubectl delete pod`, and it starts elsewhere. A taint with `NoExecute` would evict it as well. The databases have a toleration, which only allows the special nodes. They also need `nodeSelector: { disk: fast }`, so that they go nowhere else.

### Key points

- A taint keeps pods away, and a toleration allows a pod to come anyway.
- Reserved nodes need both a taint and a node selector or affinity.
- After a node failure, pods are evicted after about five minutes by default.
- A DaemonSet runs one pod per fitting node and suits agents.

### Questions

Question: What is the difference between node affinity and taints?
Answer: Affinity is set on the pod and attracts it to certain nodes. A taint is set on the node and repels all pods that do not tolerate it. To reserve nodes for one application you need both.

Question: A pod has a toleration for a GPU node but runs elsewhere. Why?
Answer: A toleration is only a permission. The scheduler treats the GPU node as one of many. Add a nodeSelector or node affinity for a label of the GPU nodes.

Question: A node fails. How long does it take until its pods run elsewhere, and why so long?
Answer: The control plane first notices the missing signs of life, which takes about 40 to 50 seconds. Then the default toleration of 300 seconds must pass before the pods are evicted. The time avoids moving everything because of a short network problem, and it can be shortened per pod.

Question: When do you use a DaemonSet?
Answer: When a program must run on every node, or on every node of a kind: log collectors, monitoring agents, network and storage plugins. New nodes get the pod automatically, and it disappears with the node.
