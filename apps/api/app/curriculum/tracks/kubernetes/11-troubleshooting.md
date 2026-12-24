---
title: Troubleshooting walk-throughs
level: advanced
---

## A method, and pods that never start: Pending and image errors
Something is broken, and people are waiting. The worst thing you can do now is to change random things. Kubernetes tells you a lot, if you ask in the right order. This chapter walks through every common error state. Keep it open the next time something fails.

### The order of questions

```bash
kubectl get pods -o wide
kubectl describe pod NAME
kubectl logs NAME --all-containers --previous
kubectl get events --sort-by=.lastTimestamp | tail -30
kubectl rollout history deployment/shop
```

First the **status**, since it tells you which stage failed. Then `describe`, whose events name the reason. Then the logs, but only if a container ran at all. Then ask **what changed**. If a release was just made and users suffer, roll back first and search afterwards.

| Status | Stage that failed | First tool |
|---|---|---|
| no pods at all | creation | events of the ReplicaSet |
| `Pending` | finding a node, or a volume | `describe pod` |
| `ContainerCreating` | sandbox, volumes | `describe pod` |
| `ErrImagePull`, `ImagePullBackOff` | loading the image | `describe pod` |
| `CreateContainerConfigError` | ConfigMap or Secret | `describe pod` |
| `Init:...` | an init container | `logs -c` |
| `CrashLoopBackOff`, `Error` | the program itself | `logs --previous` |
| `Running`, but `0/1` | readiness | `describe pod`, `logs` |
| `Running 1/1`, but no answer | network or program | the lesson on traffic |

### No pods at all

`kubectl get deploy` shows `0/3`, and there are no pods. The ReplicaSet was refused when it tried to create them. `kubectl describe rs -l app=shop` shows why: a quota is used up, a missing request in a namespace with a quota, a violation of Pod Security, a webhook that does not answer, or a ServiceAccount that does not exist.

### Pending

Look at the event `FailedScheduling`. Its text is a list with counts.

| Part of the message | Cause | Remedy |
|---|---|---|
| `Insufficient cpu` or `memory` | the requests do not fit anywhere | lower the requests, more nodes |
| `didn't match Pod's node affinity/selector` | no node has the label | check the labels with `get nodes --show-labels` |
| `had untolerated taint` | nodes are reserved or have a problem | toleration, or repair the node |
| `didn't match pod anti-affinity rules` | more copies than nodes | relax the rule |
| `didn't match pod topology spread constraints` | one zone is full | `ScheduleAnyway`, more nodes there |
| `pod has unbound immediate PersistentVolumeClaims` | the claim has no volume | look at the claim, class and driver |
| `volume node affinity conflict` | the disk is in another zone | a node in that zone, or a new disk |
| `Too many pods` | the node has reached its number of pods | more nodes |

If a pod is `Pending` and has **no** event from the scheduler, the scheduler may not be running, or the field `schedulerName` names one that does not exist.

A request larger than the largest node never fits, no matter how many nodes the autoscaler adds. Compare with `kubectl describe node` and its line `Allocatable`, which is less than the size of the machine, because a part is reserved for the system.

### Image errors

`ErrImagePull` is the first failure, and `ImagePullBackOff` is the pause before the next try. It is the same problem. The event tells you which:

- **`not found`** or `manifest unknown`: a typing error in the name or tag, or the pipeline has not pushed this tag.
- **`pull access denied`**, `unauthorized`, `403`: the credentials are missing. Check that `imagePullSecrets` is set, that the Secret is in the **same namespace**, and that its login is still valid.
- **`no match for platform in manifest`**: the image exists, but not for the processor type of this node.
- **`i/o timeout`**, `no such host`: the node does not reach the registry. The node pulls the image, not your laptop, so a VPN on your side does not help.
- **`toomanyrequests`**: the limit of a public registry. Use credentials or a mirror of your own.
- **`x509: certificate signed by unknown authority`**: a registry with a certificate that the node does not trust.

`InvalidImageName` means a syntax error, for example capital letters or a leading `https://`. `ErrImageNeverPull` appears when `imagePullPolicy: Never` is set and the image is not on the node. This is common with kind, when `kind load docker-image` was forgotten.

### A complete walk-through

```text
$ kubectl get pods
NAME                    READY   STATUS             RESTARTS   AGE
shop-6d5f9c7b9-k2x8p    0/1     ImagePullBackOff   0          4m
shop-7c8b9d6f5-9xw2l    1/1     Running            0          2d
$ kubectl describe pod shop-6d5f9c7b9-k2x8p
  Failed to pull image "registry.example.com/shop:1.5.O": not found
```

The old pod still serves, so users notice nothing. The rolling update waits. The tag ends with the letter O in place of a zero. Correct the file, apply it, and the update goes on. The mistake cost nothing, because `maxUnavailable` kept the old pods.

### Exercise

An event says: `0/6 nodes are available: 3 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 2 Insufficient memory, 1 node(s) didn't match Pod's node affinity/selector.` The pod requests 12 GB and has `nodeSelector: { disk: ssd }`. The workers have 8, 8 and 32 GB. Explain each number and give two solutions.

### Solution

The three control plane nodes are reserved, which is right. The two workers with 8 GB have the label but too little memory. The third has 32 GB, but not the label `disk=ssd`. The counts give 6, so no node is left over. If the large node has an SSD, the label is simply missing: `kubectl label node worker-3 disk=ssd`. If not, the pod needs either less memory, or the rule for the disk must become a wish with `preferred...`. Another 8 GB node would not help.

### Key points

- Status, describe, logs, events, and what changed: in this order.
- The text of `FailedScheduling` counts the nodes by reason, and the numbers add up.
- For image errors, the event tells whether the name, the login, the platform or the network is wrong.
- No pods at all means that the ReplicaSet was refused.

### Questions

Question: A pod is Pending. How do you proceed?
Answer: kubectl describe pod and read the FailedScheduling event. It counts the nodes by reason, such as insufficient CPU, taints, affinity or volumes. I compare the requests with the allocatable resources and check claims, and then change the pod or add a fitting node.

Question: ImagePullBackOff appears, but docker pull works on your laptop. Why?
Answer: The node pulls the image with other credentials and from another network. Probably the imagePullSecret is missing or in another namespace, or the node cannot reach the registry. The laptop is logged in, and perhaps it also has another processor type.

Question: What is the difference between ErrImagePull and ImagePullBackOff?
Answer: They belong to the same failure. ErrImagePull is shown right after a failed attempt. ImagePullBackOff means that the kubelet waits before it tries again, with growing pauses.

Question: A Deployment shows 0 of 3 ready, and there is no pod. Where do you look?
Answer: At the events of the ReplicaSet, because it creates the pods. Typical reasons are an exceeded quota, a Pod Security violation, a missing ServiceAccount or a failing admission webhook.

## Crashing containers: CrashLoopBackOff, OOMKilled and configuration errors
The pod found a node, and the image is there, but the program does not stay alive. `CrashLoopBackOff` is the most famous status in Kubernetes. It is not a cause. It only says: "it ended again, and I am waiting before the next try".

### Three pieces of evidence

```bash
kubectl describe pod shop-6d5f9c7b9-k2x8p
kubectl logs shop-6d5f9c7b9-k2x8p --previous
kubectl get pod shop-6d5f9c7b9-k2x8p \
  -o jsonpath='{.status.containerStatuses[0].lastState.terminated}'
```

In `describe`, look for `Last State`:

```text
    State:          Waiting
      Reason:       CrashLoopBackOff
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
      Started:      Mon, 04 May 2026 10:12:03 +0200
      Finished:     Mon, 04 May 2026 10:14:41 +0200
    Restart Count:  7
```

Four facts are here: the reason, the exit code, how long it lived, and how often it has happened. A program that dies after two seconds has another problem than one that dies after three minutes.

### What the exit code says

| Code | Usual meaning | Next step |
|---|---|---|
| 0 | the program finished its work | a Deployment needs a program that keeps running; use a Job |
| 1 or 2 | an error in the program or its settings | read the log |
| 126, 127 | the command cannot run or was not found | check `command`, `args` and the image |
| 137 with `OOMKilled` | above the memory limit | see below |
| 137 without it | killed from outside | liveness probe, or the grace period ran out |
| 139 | invalid memory access | native code, wrong base image |
| 143 | ended by SIGTERM | liveness probe, or a normal stop |

### The log says nothing

If `--previous` is empty, the program may have died before it wrote something, or it holds its output in a buffer. Start the same image with another command and look around:

```bash
kubectl debug shop-6d5f9c7b9-k2x8p -it --copy-to=shop-debug \
  --container=web -- sh
```

This makes a copy of the pod in which the container `web` starts a shell in place of the program. The variables and mounts are the same. Start the program by hand, and you see its error. Delete the copy afterwards.

For an image without a shell, add a container with tools to the running pod:

```bash
kubectl debug -it shop-7c8b9d6f5-9xw2l --image=busybox:1.37 --target=web
```

This is an **ephemeral container**. With `--target`, it sees the processes of `web`. It is not restarted, and it cannot be removed from the pod again, which does no harm.

### Configuration

Most crashes right after a release come from settings: a variable is missing, a Secret has another key, an address is wrong. Compare what the program sees with what you think:

```bash
kubectl exec deploy/shop -- env | sort
kubectl get deploy shop -o yaml | kubectl neat
kubectl rollout history deploy/shop --revision=7
```

(`neat` is an additional plugin that removes the noise.) If the container does not even start and shows `CreateContainerConfigError`, a named ConfigMap, Secret or key does not exist in this namespace. With `CreateContainerError` or `RunContainerError`, the runtime could not start it: the command does not exist, or a mount is impossible.

### OOMKilled

The container needed more than its limit. First ask how the memory grows, in your monitoring:

- **A quick jump** at the start or with certain requests: the limit is too small for the work, or one request loads too much at once.
- **A slow rise over hours or days**: a leak. A higher limit only delays the crash. Get a memory profile.
- **A plateau just below the limit**: the runtime uses what it is given. Tell it the limit, for example with `-XX:MaxRAMPercentage`.

If the pod was `Evicted`, that is something else: the node was short of memory or disk, not the container.

### Killed by its own probe

The events show `Liveness probe failed` and then `Killing`. The program is perhaps healthy but slow. Look at the time: does it always die after the same number of seconds after the start? Then a startup probe is missing. Does it die under load? Then the timeout of one second is too short. For a moment, you can remove the liveness probe to see whether the program lives without it.

### A dependency is missing

`connection refused` or `could not translate host name` in the log: the database is not ready, has another name, or a network policy blocks the way. A program that ends in this case is restarted until the database is there. That is acceptable, but repeated attempts within the program are better, because the pauses of Kubernetes grow up to five minutes.

### Exercise

A pod has 14 restarts. `Last State` says `Reason: Error, Exit Code: 137`, not `OOMKilled`, and it lived 95 seconds each time. The logs end in the middle of normal messages about loading data. The liveness probe has `initialDelaySeconds: 60`, `periodSeconds: 10`, `failureThreshold: 3`. What is happening?

### Solution

The program is still loading data. The probe begins after 60 seconds and fails at 60, 70 and 80. After the third failure, the kubelet sends SIGTERM. The program does not react, since it is busy or has no handler, and after the grace period it is killed with SIGKILL, so 137. The reason is not `OOMKilled`, because memory was not the problem. (The exact seconds depend on the moment of the first probe and the grace period.) Add a startup probe that allows several minutes. And let the program handle SIGTERM.

### Key points

- `CrashLoopBackOff` is a pause and not a cause; read `Last State` and `logs --previous`.
- The exit code separates program errors, missing commands, memory and probes.
- `kubectl debug` gives you a copy with a shell or adds a container with tools.
- A slow rise of memory is a leak, and a higher limit only delays it.

### Questions

Question: A pod is in CrashLoopBackOff. Which commands do you run, and what do you look for?
Answer: kubectl describe pod for the last state: reason, exit code, run time and events about probes. kubectl logs with --previous for the last words of the program. Depending on the result, I check settings and Secrets, the memory limit or the liveness probe.

Question: Exit code 137, but the reason is not OOMKilled. What are the candidates?
Answer: The container was killed with SIGKILL from outside. Usually its liveness probe failed and it did not stop within the grace period. Or the node as a whole ran out of memory and the kernel chose this process.

Question: How do you debug a container that dies immediately and has no useful log?
Answer: With kubectl debug and --copy-to I create a copy of the pod where the container starts a shell in place of its command. It has the same variables and mounts. Then I start the program by hand and see the error.

Question: The exit code is 0 and the pod is still in CrashLoopBackOff. Why?
Answer: The program ends successfully, but a Deployment expects it to run forever and restarts it. Either the main process puts itself into the background, or the work is a task with an end and belongs into a Job.

## Broken traffic: Services, DNS, Ingress and timeouts
All pods are `Running` and `1/1`, and still users get errors. Now the problem lies on the path between the user and the pod. The path has about six stations. You test them one after another, from the inside to the outside, and the first one that fails is your suspect.

### Station 1: the pod itself

```bash
kubectl port-forward pod/shop-7c8b9d6f5-9xw2l 8080:8080
curl -i http://localhost:8080/readyz
```

`port-forward` skips Services, DNS and Ingress. If this fails, the problem is the program: it hangs, listens on another port, or has an error. If it works, go on. Attention: `port-forward` connects to `localhost` in the pod. So it also works for a program that listens only on `127.0.0.1`, which others cannot reach.

### Station 2: the pod address from another pod

```bash
kubectl run net --rm -it --image=nicolaka/netshoot --restart=Never -- bash
curl -m 3 http://10.244.2.5:8080/readyz
```

| Result | Meaning |
|---|---|
| an answer | the network works |
| `connection refused` | the program listens only on 127.0.0.1, or on another port |
| a timeout | a network policy, a firewall or the network plugin |

"Refused" is an answer: somebody said no. A timeout means that nobody said anything. This difference shows you the direction.

### Station 3: the Service

```bash
kubectl get endpointslices -l kubernetes.io/service-name=shop
curl -m 3 http://shop/readyz
```

No endpoints: the labels do not match, or the pods are not ready. Endpoints with the wrong port: `targetPort`. Endpoints are right, but only every third request fails: one of three pods is broken although it is ready. Test each address by itself. And if a selector is too wide, for example only `app: shop`, it may also find the pods of the worker or of the database, which do not speak HTTP at all.

### Station 4: the name

```bash
nslookup shop
nslookup shop.shop-prod.svc.cluster.local
```

If the full name works and the short one does not, you are in another namespace. If both time out, look at CoreDNS and at policies for port 53. If names fail only sometimes under load, CoreDNS may have too little CPU, or a program asks far too often.

### Station 5: Ingress or Gateway

```bash
kubectl describe ingress shop
kubectl describe httproute shop
kubectl logs -n ingress deploy/traefik --tail=50
curl -v --resolve shop.example.com:443:203.0.113.10 https://shop.example.com/
```

With `--resolve` you test the entry without the public DNS. A 404 comes from a rule that does not fit, a 502 from a bad connection to the pod, a 503 from missing endpoints and a 504 from a pod that is too slow. If the log of the controller shows the request and that of the application does not, the problem is between the two.

### Station 6: outside

Public DNS, certificate, load balancer, firewall of the provider. `kubectl get svc -n ingress` shows whether there is an external address. If the load balancer reports its targets as unhealthy, check its health test and `externalTrafficPolicy`.

### Errors that come and go

They are the hardest. Ask for a pattern:

- **Only during releases**: missing `preStop` sleep, no readiness probe, or no handling of SIGTERM.
- **A fixed share of requests**: one of several pods or nodes is bad. Compare the errors by pod and by node.
- **After a quiet time**: a connection was closed by a firewall or load balancer in between, and the program uses it again. The idle time of the server must be longer than that of the proxy in front of it.
- **Only large answers**: a wrong MTU, or a limit of the proxy.
- **Only under load**: CPU throttling, too few connections in a pool, or a queue in the program.

The third is a classic behind 502 errors that nobody can explain. Many web servers close an idle connection after 5 seconds, while the proxy keeps it for 60. At the wrong moment, the proxy sends a request on a connection that is just being closed.

### Exercise

Users see a 502 for about one quarter of the requests to `https://shop.example.com`. All three pods are `1/1`. `kubectl get endpointslices` lists **four** addresses. The Service has the selector `app: shop`. What could be the reason, and how do you confirm it?

### Solution

There are three pods of the website, but four endpoints. So the selector finds one more pod, for example a debug copy or a worker with the same label. `kubectl get pods -l app=shop -o wide` shows its name and address. Nothing listens on this port there, so one connection in four fails, and the controller answers with a 502. Confirm it by asking the four addresses one by one with `curl`. Remove the pod, or make the selector more exact, for example with a second label `component: web` in both the pods and the Service.

### Key points

- Test the path station by station: pod, pod address, Service, name, Ingress, outside.
- Refused means that somebody answered, and a timeout means that packets are lost.
- A Service with too wide a selector sends traffic to foreign pods.
- For errors that come and go, look for a pattern: releases, one pod, idle time, size, load.

### Questions

Question: All pods are ready, but users get a 503. How do you find the fault?
Answer: I follow the path. First the pod by port-forward, then its address from another pod, then the endpoints of the Service, the DNS name, and the rules and log of the ingress controller. A 503 from the controller usually means that it sees no ready endpoints: wrong selector, wrong port name or wrong namespace.

Question: What is the difference between "connection refused" and a timeout in diagnosis?
Answer: Refused is an active answer: the machine was reached, but nothing listens on this port or address. A timeout means that the packets disappear, typically because of a network policy, a firewall or a routing problem.

Question: kubectl port-forward works, but the Service does not. What can that mean?
Answer: The program itself works. It may listen only on 127.0.0.1, which port-forward reaches but other pods do not. Or the Service is wrong: no endpoints because of labels, or a wrong targetPort. A network policy is also possible.

Question: Users see rare 502 errors without any error in the application log. What could it be?
Answer: The proxy reuses an idle connection at the moment when the application closes it. The application never sees the request. Set the keep alive time of the application longer than the idle time of the proxy. If the errors fall together with releases, the clean shutdown is missing.

## Node problems, volumes and objects that will not go away
The last group of problems does not begin in your pod but below it: a node is ill, a disk hangs, or an object refuses to be deleted. These states look frightening, but there are only a few causes.

### A node is NotReady

```bash
kubectl get nodes
kubectl describe node worker-2
kubectl get pods -A --field-selector spec.nodeName=worker-2 -o wide
```

`describe node` shows the conditions:

| Condition | Meaning |
|---|---|
| `Ready: Unknown` | the kubelet does not report: machine off, network cut, kubelet dead |
| `Ready: False` | the kubelet reports a problem, for example `container runtime is down` or `cni plugin not initialized` |
| `MemoryPressure`, `DiskPressure`, `PIDPressure` | a resource is running out, and pods are evicted |

If you can reach the machine:

```bash
sudo systemctl status kubelet containerd
sudo journalctl -u kubelet --since "15 min ago" | tail -50
df -h; free -m
```

Frequent causes are a full disk, a kubelet without memory, an expired certificate, a broken network plugin and a failed update of the system. In a cloud, do not repair for long. Drain the node if possible, delete it, and let a new one take its place. Keep the log for the search afterwards.

### Evicted

```text
$ kubectl get pods
shop-7c8b9d6f5-9xw2l   0/1   Evicted   0   3h
$ kubectl describe pod shop-7c8b9d6f5-9xw2l
Status:   Failed
Reason:   Evicted
Message:  The node was low on resource: ephemeral-storage. Threshold quantity: ...
```

The node was short of disk space or memory, and this pod was chosen. Its replacement probably runs already. The evicted object remains only as information. Find out **who** used the space: a container that writes logs without end, an `emptyDir` without `sizeLimit`, or simply requests that are too small. Clean up the entries with `kubectl delete pods --field-selector=status.phase=Failed`.

### ContainerCreating with volumes

| Event | Cause | Remedy |
|---|---|---|
| `MountVolume.SetUp failed ... configmap "x" not found` | the object is missing | create it, check the namespace |
| `Multi-Attach error for volume` | the disk is still attached to another node | wait for the old pod to end; strategy `Recreate` |
| `AttachVolume.Attach failed ... timed out` | the storage driver or the cloud does not answer | log of the CSI driver, limit of disks per machine |
| `Unable to attach or mount volumes: timed out` | a summary of the ones above | read the other events |

After the hard failure of a node, a disk may still count as attached to it. Kubernetes waits several minutes before it detaches it by force, because two writers would destroy the data. If you **know** that the machine is off, you can mark the node with the taint `node.kubernetes.io/out-of-service=nodeshutdown:NoExecute`. The pods and disks are then released at once.

### Stuck in Terminating

- **A pod.** The program ignores SIGTERM and waits for the end of the grace period. If it takes longer, the node may be gone, so nobody confirms the end. If the machine is really off, use `--grace-period=0 --force`. This only removes the entry from the API. It does not kill a process on a node that is still alive.
- **A persistent volume claim.** A pod still uses it. The protection is intended. `kubectl describe pvc` shows it under `Used By`.
- **A namespace or a custom resource.** A finalizer waits for a controller that no longer exists. See the lesson on operators.

### Errors of kubectl

| Message | Meaning |
|---|---|
| `Forbidden` | the message names the user, the action and the resource; it is about RBAC |
| `Unauthorized` | the login has expired |
| `error validating data: unknown field` | spelling or indentation |
| `field is immutable` | delete and create again, for example with a Job or a selector |
| `the server could not find the requested resource` | an API version that this cluster does not know |
| `failed calling webhook` | an admission service does not answer |
| `metadata.resourceVersion: Invalid value` | you applied an exported object; remove the fields that the server sets |

### Certificates

A cluster built with kubeadm creates certificates that are valid for one year. They are renewed with each upgrade. If a cluster is never upgraded, it stops after exactly a year: `x509: certificate has expired or is not yet valid`. Check with `kubeadm certs check-expiration`, and renew with `kubeadm certs renew all`, followed by a restart of the control plane pods.

### After the repair

Write down, without blame: what happened, how it was noticed, how long it took, what helped, and which change prevents it. Almost every failure in this chapter can be turned into an alarm or an admission rule. "Pod pending for 15 minutes" and "disk full in a day" find most of them before the users do.

### Exercise

At 3:10 a machine fails. It ran `db-0` of a StatefulSet and one of three pods of the website. At 3:20 the website has three pods again, but `db-0` is `Terminating`, and the shop is down. Explain the difference and the next steps.

### Solution

The website belongs to a Deployment. After about six minutes, the pod counted as lost, and a new one with another name was started. The StatefulSet does not start a second `db-0` as long as the first might still be running. First make sure in the console of the provider that the machine is off, or switch it off. Then set the taint `out-of-service` on the node, or delete the node object, so that the pod and its disk are released. `db-0` starts on another node with its old data. Afterwards discuss a database with replication and automatic failover, by an operator or as a managed service, so that nobody has to be awake for this.

### Key points

- `Ready: Unknown` means silence from the kubelet, and `False` means that it reports a problem.
- Evicted pods point to a shortage on the node, so search for the pod that used too much.
- Objects in `Terminating` wait for somebody: a node, a pod that uses them, or a controller.
- Force the deletion only when you are sure that the old process is gone.

### Questions

Question: A node becomes NotReady. What happens to its pods, and what do you do?
Answer: After a grace time and the default toleration of 300 seconds, the pods are evicted, and controllers start replacements elsewhere, except for StatefulSets, which wait. I look at the conditions, the kubelet log, the disk and the memory, and in a cloud I usually replace the machine.

Question: What does kubectl delete pod --force really do?
Answer: It removes the pod from the API at once, without waiting for the kubelet to confirm the end. The process may still run on the node. For a StatefulSet this can lead to two writers on the same data, so it is allowed only if the machine is surely off.

Question: Pods show Evicted with "low on resource: ephemeral-storage". What is the cause, and how do you prevent it?
Answer: The disk of the node was filling up, because of logs, writable layers or emptyDir volumes. Set requests and limits for ephemeral storage and a sizeLimit for emptyDir, reduce the logs, and add an alarm for the disk of the nodes.

Question: A cluster that ran for a year without problems suddenly refuses all connections with an x509 error. What happened?
Answer: The certificates of the control plane, which kubeadm issues for one year, have expired. They are renewed automatically with an upgrade, but none was made. Renew them with kubeadm certs renew all, restart the control plane components, and upgrade regularly.
