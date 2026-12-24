---
title: Pods and Deployments
level: basic
---

## Pods and their life
You never start a container directly in Kubernetes. You create a **pod**, and the pod contains the container. This looks like a detour. The reason is that some containers belong so closely together that they must always run on the same machine and share things. The pod is this group.

### What the containers of a pod share

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: hello
  labels:
    app: hello
spec:
  containers:
    - name: web
      image: nginx:1.29
      ports:
        - containerPort: 80
      env:
        - name: GREETING
          value: "Hi"
```

- **One network.** The pod has one IP address. Its containers reach each other at `localhost`, and two of them cannot use the same port.
- **One node.** They are always placed together.
- **Volumes.** They can mount the same directories.
- **One life.** They are created and removed together.

The files of each container stay separate, and so do their processes, unless you share them explicitly. Most pods have exactly one container. Put two into a pod only if one helps the other directly, for example by shipping its logs. An API and its database do not belong in the same pod: they scale differently and are updated at different times.

`containerPort` is information, like `EXPOSE` in a Dockerfile. It opens and blocks nothing.

### Command and arguments

`command` in a pod replaces the `ENTRYPOINT` of the image, and `args` replaces its `CMD`. The names differ from those in Docker, which is a popular trap.

```yaml
containers:
  - name: job
    image: alpine:3.22
    command: ["sh", "-c"]
    args: ["echo working; sleep 3600"]
```

Without a program that keeps running, the container ends, and Kubernetes starts it again and again.

### Phases and container states

| Phase | Meaning |
|---|---|
| `Pending` | accepted, but not all containers were started: no node yet, or the image is loading |
| `Running` | on a node, and at least one container runs or is starting |
| `Succeeded` | all containers ended with code 0 and will not restart |
| `Failed` | all ended, at least one with an error |
| `Unknown` | the node does not answer |

The column `STATUS` of `kubectl get pods` shows more than the phase. `ContainerCreating`, `ImagePullBackOff`, `CrashLoopBackOff`, `Completed` and `Terminating` are reasons that kubectl computes from the state of the containers. Each container is in one of three states: `Waiting`, `Running` or `Terminated`.

`Running` does not mean that the application works. The column `READY` tells you whether the containers are ready for traffic. Look at both.

### Restarts

`restartPolicy` applies to the whole pod: `Always` is the default and right for services. `OnFailure` and `Never` are for work that ends. When a container ends, the kubelet starts it again on the **same** node, in the same pod. It waits longer each time:

```python
wait, total = 10, 0
steps = []
for _ in range(8):
    steps.append(wait)
    total += wait
    wait = min(wait * 2, 300)
print(steps)
print("minutes for eight tries:", round(total / 60, 1))
```

Output:
```text
[10, 20, 40, 80, 160, 300, 300, 300]
minutes for eight tries: 20.2
```

This waiting is `CrashLoopBackOff`: not an error of its own, but a pause between tries. If a container runs for ten minutes without a problem, the counter starts again.

### Pods are mortal

A pod is never moved. If its node fails, or if it is evicted, the pod is gone, and a controller creates a **new** one with a new name and address on another node. A pod that you created yourself, as above, has no controller. Nobody replaces it. So in practice you hardly ever write `kind: Pod`. You write a Deployment, a StatefulSet or a Job, and they create the pods.

For a quick look around, a temporary pod is useful:

```bash
kubectl run tmp --rm -it --image=busybox:1.37 --restart=Never -- sh
kubectl get pod hello -o wide
kubectl delete pod hello
```

### How a pod starts

1. The API server stores the pod. It is `Pending`.
2. The scheduler writes the name of a node into the pod.
3. The kubelet on this node pulls the images, prepares the network and the volumes, and starts the containers.
4. The kubelet reports the state back.

`imagePullPolicy` decides about the image: `IfNotPresent` uses a local copy, and `Always` asks the registry each time. If the tag is `latest` or missing, the default is `Always`, otherwise `IfNotPresent`. That is one more reason to give each release its own tag. With a reused tag, some nodes run the old image and others the new one.

### Exercise

A colleague wants to put WordPress and MySQL into one pod "because they belong together". Give three arguments against it, and name a case where two containers in a pod are right.

### Solution

They cannot be scaled separately: three copies of the website would mean three databases. An update of WordPress restarts the database too. And the pair must fit on one node, which makes placing harder. Two containers fit when one supports the other and is useless alone, for example a program that reads the log file of the main container and forwards it, or a local proxy that handles encryption for it.

### Key points

- A pod is one or more containers with one IP address on one node.
- `command` replaces ENTRYPOINT, and `args` replaces CMD.
- Containers are restarted in place, with growing pauses up to five minutes.
- Pods are replaced, never moved, and bare pods are not replaced at all.

### Questions

Question: Why does Kubernetes have pods and not just containers?
Answer: Some containers must run together: on the same node, with the same network and shared files. The pod is the unit that is scheduled, gets an address and lives and dies as a whole. For most applications it holds only one container.

Question: What do containers in the same pod share, and what not?
Answer: They share the IP address and ports, localhost, the node and the volumes that both mount. They do not share their image files, their process list by default, or their resource limits.

Question: What does CrashLoopBackOff mean?
Answer: The container starts, ends and is started again, over and over. Kubernetes waits longer between the tries, from 10 seconds up to 5 minutes. The status tells you only that it keeps crashing. The cause is in the logs of the previous run and in the exit code.

Question: A pod shows STATUS Running, but READY 0/1. What does that say?
Answer: The container runs, but it does not pass its readiness check, or it is still starting. So it gets no traffic from Services. I look at describe for failed probes and then at the logs.

## Init containers and sidecars
Sometimes work must be done before your application starts: wait for a database, download a file, set permissions. Sometimes a helper must run beside it all the time. You could build this into your image, but then every image contains tools it should not know about. Pods have a place for both.

### Init containers

**Init containers** run before the normal containers, one after another. Each must end successfully before the next begins. If one fails, it is started again, and the application waits.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: shop
spec:
  initContainers:
    - name: wait-for-db
      image: busybox:1.37
      command:
        - sh
        - -c
        - until nc -z db 5432; do echo waiting; sleep 2; done
    - name: fetch-data
      image: curlimages/curl:8.15.0
      command: ["curl", "-fsSo", "/data/rates.json"]
      args: ["https://example.com/rates.json"]
      volumeMounts:
        - name: data
          mountPath: /data
  containers:
    - name: web
      image: registry.example.com/shop:1.4.0
      volumeMounts:
        - name: data
          mountPath: /data
          readOnly: true
  volumes:
    - name: data
      emptyDir: {}
```

The first container tries every two seconds to reach port 5432 of the service `db`. The second downloads a file into a volume that both containers mount. `emptyDir` is an empty directory that lives as long as the pod.

The advantages are clear: the application image needs neither `curl` nor `nc`, and secrets for the download are visible only to the helper.

In `kubectl get pods` you see `Init:0/2` while the first one works, and `Init:CrashLoopBackOff` or `Init:Error` if it fails. Its log needs the name of the container: `kubectl logs shop -c wait-for-db`.

> Do not use an init container for database migrations in a Deployment with several copies. Every pod would run it, perhaps at the same time. Use a Job, which a later chapter explains.

Waiting for a database in an init container is also only half a solution. The database can fail later as well. A robust application tries again by itself, and then needs no waiting.

### Sidecars

A **sidecar** is a container that supports the main one during its whole life. Common examples are a program that forwards logs, a proxy of a service mesh, and an agent that keeps a file up to date.

For years, people simply wrote a second entry under `containers`. This has problems. The order of the start is not defined, so the application may start before its proxy. When the pod ends, the proxy may stop first and cut the last requests. And in a Job, the pod never finishes, because the sidecar keeps running.

Therefore there is a real form for it: an init container with `restartPolicy: Always`.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: shop
spec:
  initContainers:
    - name: log-shipper
      image: fluent/fluent-bit:4.0
      restartPolicy: Always
      volumeMounts:
        - { name: logs, mountPath: /logs, readOnly: true }
  containers:
    - name: web
      image: registry.example.com/shop:1.4.0
      volumeMounts:
        - { name: logs, mountPath: /var/log/shop }
  volumes:
    - name: logs
      emptyDir: {}
```

Such a container starts in its place in the list, but Kubernetes does not wait for its end, only until it has started, or until its startup probe succeeds if it has one. It is restarted if it crashes. It ends after the main containers, and it does not keep a Job from finishing. This form is stable since version 1.33.

| Point | Init container | Sidecar | Second normal container |
|---|---|---|---|
| Runs | once, before the start | during the whole life | during the whole life |
| Order | one after another | before the main container | not defined |
| Ends | before the main container | after the main container | at the same time |
| Blocks the end of a Job | no | no | yes |

### Patterns with a helper container

- **Forwarding**: the application writes files, the helper sends them away. If the application can write to standard output, you do not need this.
- **Ambassador**: the application talks to `localhost`, and a proxy in the pod handles encryption, retries or finding the right server.
- **Adapter**: the helper translates, for example the numbers of an old program into the format of your monitoring.

Each helper costs memory and CPU, multiplied by the number of pods. With 300 pods, a sidecar of 60 MB takes 18 GB. Ask whether one agent per node, as a DaemonSet, can do the same.

### Resources with init containers

The scheduler reserves the larger of two numbers: the biggest single init container, or the sum of the normal containers, with sidecars counted in both. So an init container that needs 2 GB for a moment makes the whole pod need 2 GB for scheduling.

### Exercise

A pod stays at `Init:0/1` for ten minutes. How do you find out why? The init container is `wait-for-db` from the example above, and the database runs in the namespace `data`.

### Solution

```bash
kubectl describe pod shop
kubectl logs shop -c wait-for-db
```

The log shows `waiting` again and again, so the container runs but never reaches the database. The name `db` is searched only in the namespace of the pod. The database is in `data`, so the name must be `db.data`. The lesson on DNS explains these names. If there were no log at all, `describe` would show whether the image could not be loaded.

### Key points

- Init containers run one after another before the application, and each must succeed.
- A sidecar is an init container with `restartPolicy: Always`.
- Sidecars start before and end after the main container, and do not block a Job.
- Use a Job and not an init container for migrations.

### Questions

Question: What is an init container good for?
Answer: For work that must be finished before the application starts, such as downloading data, creating files with the right permissions or waiting for a dependency. It uses its own image, so the application image stays free of these tools and secrets.

Question: How do you define a sidecar in current Kubernetes, and why not as a second normal container?
Answer: As an init container with restartPolicy Always. It is started before the application, runs beside it and is stopped after it. A second normal container has no defined order, and in a Job it keeps the pod from finishing.

Question: A pod shows Init:CrashLoopBackOff. Where do you look?
Answer: An init container keeps failing, so the application was never started. I read kubectl describe to see which one, and then kubectl logs with -c and the name of that init container, with --previous if needed.

Question: Why is a migration in an init container risky?
Answer: Every pod of the Deployment runs it, and during a rollout or scaling several run at the same time. They can block each other or apply a change twice. A Job runs it once before the rollout.

## Deployments and ReplicaSets
You want three copies of your application, at any time, whatever happens. A bare pod cannot promise this. A **Deployment** can. It is the object that you will write most often, because it fits every application that keeps no data of its own: websites, APIs, workers.

### The manifest

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 3
  selector:
    matchLabels:
      app: shop
  template:
    metadata:
      labels:
        app: shop
    spec:
      containers:
        - name: web
          image: registry.example.com/shop:1.4.0
          ports:
            - containerPort: 8080
```

- `replicas` is the number of pods you want.
- `template` describes the pods. It is a complete pod without `apiVersion`, `kind` and name.
- `selector` says which pods belong to this Deployment. It must match the labels in the template, and it cannot be changed later.

### Three levels

A Deployment does not manage pods directly. It creates a **ReplicaSet**, and the ReplicaSet creates the pods.

```bash
kubectl get deploy,rs,pods -l app=shop
```

```text
NAME                   READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/shop   3/3     3            3           2m

NAME                              DESIRED   CURRENT   READY   AGE
replicaset.apps/shop-5c9f6d7b8d   3         3         3       2m

NAME                        READY   STATUS    RESTARTS   AGE
pod/shop-5c9f6d7b8d-2wq9f   1/1     Running   0          2m
pod/shop-5c9f6d7b8d-9kd7x   1/1     Running   0          2m
pod/shop-5c9f6d7b8d-tz5lm   1/1     Running   0          2m
```

The names show the levels: the Deployment, then a hash of the pod template, then a random part. The ReplicaSet has one simple job: keep this number of pods with this template. The Deployment handles the change from one template to the next, by creating a second ReplicaSet for the new version. The old one stays with zero pods, so that you can go back.

You do not create ReplicaSets yourself. An older kind, the ReplicationController, does the same and is no longer used.

### Who owns what

Each pod carries a reference to its owner in `metadata.ownerReferences`. When you delete the Deployment, its ReplicaSets and pods are deleted too. To keep the pods, use `kubectl delete deployment shop --cascade=orphan`.

You can also use the label to take a pod out. Change its label, and it no longer belongs to the ReplicaSet, which starts a new one. The old pod keeps running, without traffic, and you can examine it in peace:

```bash
kubectl label pod shop-5c9f6d7b8d-2wq9f app=shop-debug --overwrite
```

Do not forget to delete it afterwards.

### Which changes start a rollout

Only a change of the **template** creates new pods: the image, a variable, a label in the template, the resources. A change of `replicas` just adds or removes pods. A changed ConfigMap changes nothing in the template, so the pods stay as they are. You can force new pods with the same template with `kubectl rollout restart deployment shop`. It writes the current time into an annotation of the template.

### Scaling

```bash
kubectl scale deployment shop --replicas=5
kubectl get deployment shop -o jsonpath='{.status.readyReplicas}'
```

If an autoscaler manages the number, leave `replicas` out of your file. Otherwise every `apply` sets it back to the number in the file.

### When a Deployment is wrong

| Need | Use |
|---|---|
| equal, replaceable copies | Deployment |
| fixed names and own storage per copy | StatefulSet |
| one pod on every node | DaemonSet |
| work that ends | Job or CronJob |

A Deployment assumes that all copies are equal and that any may be removed at any time. So your application must not keep important things in memory or on its own disk. Sessions belong into a shared store, files into object storage, and state into a database. This is called a **stateless** application.

### Exercise

A Deployment has `replicas: 3`. You run `kubectl delete rs -l app=shop`. What happens? And what happens if you create a pod by hand with the label `app: shop`?

### Solution

The Deployment notices that its ReplicaSet is missing and creates a new one, which starts three new pods. The old pods were deleted together with the ReplicaSet, so the application is briefly not available.

The pod made by hand matches the selector `app: shop`. But the ReplicaSet also looks for a label `pod-template-hash`, which the Deployment adds to its own pods. The pod does not have it, so it is ignored. A Service with the selector `app: shop`, however, would send traffic to it.

### Key points

- A Deployment manages ReplicaSets, and a ReplicaSet manages pods.
- Only a change of the pod template starts a rollout.
- The selector must match the labels in the template and cannot be changed.
- Deployments are for stateless applications with equal copies.

### Questions

Question: What is the relation between a Deployment, a ReplicaSet and pods?
Answer: The Deployment describes the application and its updates. For each version of the pod template it creates a ReplicaSet, and this keeps the wanted number of pods running. During an update there are two active ReplicaSets, one growing and one shrinking.

Question: You changed a ConfigMap, but the pods of the Deployment are not replaced. Why?
Answer: A rollout starts only when the pod template changes. The ConfigMap is another object, and the template still refers to the same name. Run kubectl rollout restart, or let a tool put a hash of the configuration into the template.

Question: How do you take one misbehaving pod out of service without deleting it?
Answer: Change the label that the selectors use. The Service stops sending traffic, and the ReplicaSet starts a replacement because one pod is missing. The old pod keeps running and can be examined with exec and logs.

Question: Why should an application in a Deployment be stateless?
Answer: Its pods can be replaced at any time, during updates, scaling or the failure of a node, and each request may reach another copy. Data in the memory or file system of a pod would be lost or visible only to some users. State belongs into a database or a shared store.

## Rolling updates and rollbacks
A new version should reach users without a break. If all old pods stop first and the new ones start afterwards, the service is down for a while. And if the new version is broken, you want to notice before the last old pod is gone. The Deployment solves both with a **rolling update**.

### What happens

```bash
kubectl set image deployment/shop web=registry.example.com/shop:1.5.0
kubectl rollout status deployment/shop
```

The Deployment creates a second ReplicaSet for the new template. Then it grows the new one and shrinks the old one, step by step. It continues only when new pods are **ready**. Two settings limit each step:

```yaml
spec:
  replicas: 4
  minReadySeconds: 10
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
```

- **`maxSurge`**: how many pods may exist above the wanted number.
- **`maxUnavailable`**: how many may be missing below it.

Both can be a number or a percentage, and the default is 25% for each. A share of `maxSurge` is rounded up, one of `maxUnavailable` is rounded down.

```python
import math


def limits(replicas, surge, unavailable):
    most = replicas + math.ceil(replicas * surge / 100)
    least = replicas - math.floor(replicas * unavailable / 100)
    return least, most


for replicas in (1, 4, 10):
    least, most = limits(replicas, 25, 25)
    print(f"{replicas} replicas: at least {least} available, at most {most} pods")
```

Output:
```text
1 replicas: at least 1 available, at most 2 pods
4 replicas: at least 3 available, at most 5 pods
10 replicas: at least 8 available, at most 13 pods
```

With `maxSurge: 1` and `maxUnavailable: 0`, as in the manifest, the full capacity is always there, but the cluster needs room for one more pod.

### Readiness is what makes it safe

Kubernetes knows only one sign that a new pod works: it is ready. Without a **readiness probe**, a container counts as ready as soon as it has started. Then the update replaces all pods within seconds, although the new version may answer every request with an error. So write a readiness probe, which a later lesson explains. `minReadySeconds` in addition demands that a pod stays ready for some time.

If new pods do not become ready, the update stops by itself, and the old pods keep serving. After 10 minutes (`progressDeadlineSeconds`), the Deployment is marked as failed, and `rollout status` ends with an error. **Nothing is rolled back automatically.** You or your pipeline must do that.

### Going back

```bash
kubectl rollout history deployment/shop
kubectl rollout undo deployment/shop
kubectl rollout undo deployment/shop --to-revision=3
kubectl rollout pause deployment/shop
```

`undo` scales the old ReplicaSet up again, with the same rules. The last ten versions are kept (`revisionHistoryLimit`). If your manifests are in Git, the better way is to revert the change there and apply it. Otherwise the cluster and Git disagree, and the next deployment brings the bad version back.

An undo restores only the pod template. A changed ConfigMap or database schema stays changed.

### Two versions at the same time

During the update, both versions serve users. A request may hit the new version and the next one the old. That has consequences:

- The database must work with both. Add a column first, and remove the old one a release later.
- APIs and messages between services must stay compatible.
- A page from the new version may ask an old pod for a file that it does not have.

If this is impossible, use `type: Recreate`. It stops all old pods first and then starts the new ones. There is an interruption, but never two versions.

### Other ways of releasing

| Way | Idea | Price |
|---|---|---|
| Rolling update | step by step | two versions at once |
| Recreate | stop, then start | interruption |
| Blue-green | full second set, then switch the Service | double resources for a while |
| Canary | a small share of users first | needs measuring and more tools |

For **blue-green**, you run two Deployments with labels such as `version: blue` and `version: green`, and change the selector of the Service. Going back is one more change. For a simple **canary**, run a second Deployment with few pods and the same Service label: 1 new among 10 pods gets about 10 percent of the requests. A Gateway or a tool such as Argo Rollouts can split by exact shares and go back automatically when the error rate rises.

### Exercise

A Deployment has `replicas: 2` and default settings. The cluster is full, and no further pod fits. What happens during an update, and how do you change the settings so that it works?

### Solution

25% of 2 is 0.5. `maxSurge` is rounded up to 1 and `maxUnavailable` down to 0. So Kubernetes must first start a third pod, but it stays `Pending`, because there is no room. The update hangs, and the old version keeps running. With `maxSurge: 0` and `maxUnavailable: 1`, one old pod is stopped first, and its place is used for the new one. For a moment, only one copy serves the users. The better long-term answer is a node with some free room.

### Key points

- A rolling update grows the new ReplicaSet and shrinks the old one, within `maxSurge` and `maxUnavailable`.
- Without a readiness probe, a broken version replaces everything.
- A stuck update does not roll back by itself.
- Both versions run at the same time, so schema and APIs must be compatible.

### Questions

Question: How does a rolling update avoid downtime?
Answer: New pods are started first or in small steps, and old ones are removed only when new ones are ready. maxSurge and maxUnavailable limit how far the number may move from the target. It needs a correct readiness probe and a clean shutdown of the old pods.

Question: A rollout is stuck. What does Kubernetes do, and what do you do?
Answer: The old pods that are left keep serving, and after progressDeadlineSeconds the Deployment reports a failure. There is no automatic rollback. I look at the new pods with describe and logs, and then run rollout undo or revert the change in Git.

Question: What is the difference between a blue-green and a canary release?
Answer: Blue-green runs the complete new version beside the old one and switches all traffic at once, so going back is fast but needs double resources. Canary sends a small share of the traffic to the new version, watches the errors, and raises the share step by step.

Question: Why must a database change be compatible with the previous version of the application?
Answer: During the rollout old and new pods work with the same database. After a rollback the old version must also still work. So changes are split: first add, then use, and remove the old part only when no version needs it any more.
