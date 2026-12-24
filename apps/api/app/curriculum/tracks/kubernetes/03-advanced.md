---
title: In depth
level: advanced
---

## What happens after kubectl apply
The API server checks who you are, whether you may do this, and then runs admission rules that can change or reject the object. Only then is it saved in etcd, the cluster's database. No step tells a node to run anything yet. Controllers watch the API and create the missing objects: Deployment, ReplicaSet, pods. The scheduler sees a pod with no node and assigns one. The kubelet on that node sees its new pod and starts the containers. Every part compares the desired and current state again and again, so a missed event is repaired later. If the control plane stops, running pods keep running, but nothing is rescheduled or changed.

```bash
kubectl apply -f shop.yaml
kubectl get deployment,replicaset,pods -l app=shop
kubectl get pod -l app=shop -o wide --watch
```

### Key points

- Containers on healthy nodes keep running and the kubelet can still restart them.

### Questions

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

### Key points

- Removal from the Service endpoints and SIGTERM happen in parallel, so some proxies still send new requests to a pod that is already closing.

### Questions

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

### Key points

- The old pod may still be running and writing, and Kubernetes cannot tell that from a dead node.

### Questions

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

### Key points

- No.

### Questions

Question: A user may create pods in a namespace but has no permission to read Secrets there. Are the Secrets safe from that user?
Answer: No. The user can create a pod that mounts a Secret or reads it as an environment variable, and then print it. The right to create workloads in a namespace gives indirect access to its Secrets, so separate sensitive workloads into their own namespace.
