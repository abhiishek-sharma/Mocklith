---
title: Kubernetes
group: devops
summary: Run containers across many machines, keep them healthy and release new versions safely.
aliases: K8s, kubectl, EKS, GKE, AKS
---

# Basic

## Pods are the smallest unit
Kubernetes runs containers across a group of machines called nodes. It does not schedule single containers. It schedules pods. A pod holds one or more containers that always run on the same node, share one IP address and can share storage. Most pods hold one main container, and an extra one is useful only when it closely supports the first, such as a log shipper. Pods are meant to be replaced. A new pod gets a new name and usually a new IP address, so you rarely create pods by hand or depend on one of them.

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
```

Question: When does it make sense to put two containers in the same pod instead of two separate pods?
Answer: Only when they must run on the same node and work closely together, for example a helper that ships the main container's logs. They share an address and a lifecycle and scale together, so independent services belong in separate pods.

## Deployments keep the number you asked for
In Kubernetes you declare the state you want, and controllers keep working until the cluster matches it. A Deployment says "keep three copies of this pod running". It manages a ReplicaSet, which replaces pods that are deleted or lost with a node. When you change the image, the Deployment creates a new ReplicaSet and moves pods over step by step, so you can roll back. A bare pod has no controller, so nobody recreates it when its node dies. Trap: the selector labels must match the labels in the pod template.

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
```

Question: You delete a pod that belongs to a Deployment and a new one appears. Why?
Answer: The Deployment declares a desired number of replicas, and its ReplicaSet controller compares that with what is running. One pod is missing, so it creates a replacement.

## Services give pods a stable address
Pods come and go, so their IP addresses cannot be used as a fixed target. A Service gives a group of pods one stable name and one virtual IP, and spreads connections over the ready pods whose labels match its selector. `ClusterIP` is the default and works only inside the cluster. `NodePort` opens a port on each node, and `LoadBalancer` asks the cloud for an external load balancer. If a Service has no endpoints, first compare its selector with the pod labels, then check whether the pods are ready.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop
spec:
  selector:
    app: shop
  ports:
    - port: 80
      targetPort: 8080
```

Question: A Service exists and the pods are running, but requests to the Service fail. What two things do you check first?
Answer: Check that the Service selector matches the pod labels, and that the pods are ready, because only ready matching pods become endpoints. After that, check that targetPort is the port the container listens on.

## ConfigMaps and Secrets
The same image should run in every environment, so settings live outside it. A ConfigMap holds normal settings and a Secret holds sensitive ones. Pods read both as environment variables or as mounted files. Environment variables are set when the container starts, so a changed ConfigMap has no effect on them until you restart the pods. Mounted files are updated after a short delay, unless you mount them with `subPath`. A Secret is only base64 encoded, which is not encryption. Limit who may read Secrets, and turn on encryption at rest for the cluster's data store.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-config
data:
  LOG_LEVEL: info
---
apiVersion: v1
kind: Pod
metadata:
  name: shop
spec:
  containers:
    - name: web
      image: registry.example.com/shop:1.4.0
      envFrom:
        - configMapRef:
            name: shop-config
```

Question: You changed a ConfigMap that a Deployment uses for environment variables, but the app still shows the old value. Why?
Answer: Environment variables are read once, when the container starts. The pods must be restarted, for example with kubectl rollout restart, before they see the new value.

# Intermediate

## Liveness, readiness and startup probes
The kubelet on each node can test your container, and each kind of probe leads to a different action. When readiness fails, the pod stops receiving Service traffic but keeps running. When liveness fails, the container is restarted. A startup probe holds back the other two until a slow app has started. The dangerous mistake is a liveness probe that checks the database. If the database is slow, every copy of the app restarts at once and the outage gets worse. Keep liveness simple, and let readiness answer whether this pod can serve now.

```yaml
containers:
  - name: web
    image: registry.example.com/shop:1.4.0
    startupProbe:
      httpGet: { path: /healthz, port: 8080 }
      periodSeconds: 5
      failureThreshold: 30
    readinessProbe:
      httpGet: { path: /ready, port: 8080 }
      periodSeconds: 5
    livenessProbe:
      httpGet: { path: /healthz, port: 8080 }
      periodSeconds: 10
```

Question: What happens when a readiness probe fails compared with a liveness probe, and why should liveness not check the database?
Answer: Failed readiness removes the pod from Service traffic, while failed liveness restarts the container. If liveness depends on the database, a database problem restarts every pod, which does not fix the cause and makes the outage worse.

## Requests and limits
A request is the amount of CPU or memory the scheduler reserves for a container. It picks a node whose unreserved capacity fits the requests, no matter how busy the node really is. A limit is the most the container may use. Going over a CPU limit slows the container down. Going over a memory limit gets it killed with the reason OOMKilled. When a node runs short of memory, pods that use more than they requested are the likely ones to be evicted first. Autoscaling on CPU percentage is also measured against the request, so a missing request breaks it.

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

Question: A node shows low real CPU use, yet a new pod stays Pending with "Insufficient cpu". How can that be?
Answer: The scheduler counts the CPU that pods have requested, not what they really use. The existing requests already reserve the node's capacity, so lower the requests to realistic values or add nodes.

## Routing outside traffic into the cluster
A `LoadBalancer` Service gives one external entry point per Service, which gets costly, and it usually balances connections without looking at HTTP hosts or paths. For HTTP you usually want one entry point that routes by host and path and handles TLS. The older API for this is Ingress. The newer one is the Gateway API, which separates the shared `Gateway` that a platform team owns from the `HTTPRoute` that each app team owns. New routing features go to the Gateway API, while Ingress still works but no longer gains features. In both cases the object does nothing by itself. A controller must be installed to act on it.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop
spec:
  parentRefs:
    - name: public-gateway
  hostnames: ["shop.example.com"]
  rules:
    - matches:
        - path: { type: PathPrefix, value: /api }
      backendRefs:
        - name: shop-api
          port: 80
```

Question: You created an Ingress or an HTTPRoute, kubectl accepted it, but no traffic arrives. What is a likely cause?
Answer: These objects only describe routing, and a controller must be running to carry it out. Check that a controller is installed, that the object refers to the right class or gateway, and that its backend Service has ready endpoints.

## Finding out why a pod is broken
Start with the pod status, because it tells you which stage failed. `Pending` usually means that no node fits, or that a volume is not available yet. `ImagePullBackOff` means the image name, tag or registry login is wrong. `CrashLoopBackOff` means the container starts and exits again and again, and Kubernetes waits longer between tries. Run `kubectl describe pod` to read the events, and `kubectl logs --previous` to read the output of the run that crashed. Without `--previous` you may see only the newest, almost empty log.

```bash
kubectl get pods
kubectl describe pod shop-7d9c5
kubectl logs shop-7d9c5 --previous
kubectl get events --sort-by=.lastTimestamp
kubectl debug -it shop-7d9c5 --image=busybox --target=web
```

Question: A pod is in CrashLoopBackOff. Which two commands do you run first, and what does each tell you?
Answer: kubectl describe pod shows the events, the last exit code and reasons such as OOMKilled or a failed probe. kubectl logs with --previous shows what the crashed container printed before it exited.

# Advanced

## What happens after kubectl apply
The API server checks who you are, whether you may do this, and then runs admission rules that can change or reject the object. Only then is it saved in etcd, the cluster's database. No step tells a node to run anything yet. Controllers watch the API and create the missing objects: Deployment, ReplicaSet, pods. The scheduler sees a pod with no node and assigns one. The kubelet on that node sees its new pod and starts the containers. Every part compares the desired and current state again and again, so a missed event is repaired later. If the control plane stops, running pods keep running, but nothing is rescheduled or changed.

```bash
kubectl apply -f shop.yaml
kubectl get deployment,replicaset,pods -l app=shop
kubectl get pod -l app=shop -o wide --watch
```

Question: The control plane of a cluster goes down for ten minutes. What happens to the apps that are already running?
Answer: Containers on healthy nodes keep running and the kubelet can still restart them. Nothing new can be created, scheduled, scaled or moved until the control plane returns, so a node failure in that time is not repaired.

## Rollouts and node drains without lost requests
When a pod is deleted, two things happen at the same time: the pod is removed from the Service endpoints, and its containers get SIGTERM. Some proxies learn about the removal late, so new requests can still arrive for a moment. A short `preStop` sleep keeps the app serving during that time. Then the app must finish its open requests before `terminationGracePeriodSeconds` ends. For planned work such as draining a node, a PodDisruptionBudget limits how many pods may be evicted at once. It does not protect against a node crash. A budget that allows no eviction can block node upgrades.

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: shop
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: shop
---
apiVersion: v1
kind: Pod
metadata:
  name: shop
  labels:
    app: shop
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

Question: Users see a few connection errors at every rollout, although the app handles SIGTERM. What is the likely cause?
Answer: Removal from the Service endpoints and SIGTERM happen in parallel, so some proxies still send new requests to a pod that is already closing. A short preStop delay keeps it serving until the change has spread, with a grace period long enough to finish.

## StatefulSets and persistent storage
Pods of a Deployment are interchangeable. A StatefulSet gives each pod a fixed name such as `db-0`, starts them in order, and gives each its own PersistentVolumeClaim that follows it to a new node. That suits databases and queues. It does not copy data between pods or choose a leader. The software or an operator must do that. If a node stops answering, the StatefulSet does not start a second `db-0` right away, because two copies writing the same data could damage it. The volumes are also kept by default when you scale down, so the data is safe but still uses space.

```yaml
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
        - name: db
          image: registry.example.com/db:3.2.0
          volumeMounts:
            - { name: data, mountPath: /var/lib/db }
  volumeClaimTemplates:
    - metadata: { name: data }
      spec:
        accessModes: ["ReadWriteOnce"]
        resources: { requests: { storage: 20Gi } }
```

Question: A node loses contact and a StatefulSet pod on it is not replaced for a long time. Why is Kubernetes so careful here?
Answer: The old pod may still be running and writing, and Kubernetes cannot tell that from a dead node. Starting a second pod with the same identity could put two writers on the same data, so it waits until the old pod is confirmed gone.

## Limiting access with RBAC and network policies
RBAC controls who may do what through the API. A Role lists allowed actions on resources in one namespace, and a RoleBinding gives it to a user, group or service account. Rules only add permissions, and there is no deny rule, so avoid broad grants. Be careful with permission to create pods: a pod can mount any Secret in its namespace, so this right can expose them. Network policies control traffic between pods. By default all pods can reach each other. Once a policy selects a pod for a direction, only listed traffic is allowed. The cluster's network plugin must support policies, or they are silently ignored.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-from-api-only
spec:
  podSelector:
    matchLabels: { app: db }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector:
            matchLabels: { app: api }
      ports:
        - port: 5432
```

Question: A user may create pods in a namespace but has no permission to read Secrets there. Are the Secrets safe from that user?
Answer: No. The user can create a pod that mounts a Secret or reads it as an environment variable, and then print it. The right to create workloads in a namespace gives indirect access to its Secrets, so separate sensitive workloads into their own namespace.
