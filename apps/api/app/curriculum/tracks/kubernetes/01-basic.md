---
title: The basics
level: basic
---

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

### Key points

- Only when they must run on the same node and work closely together, for example a helper that ships the main container's logs.

### Questions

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

### Key points

- The Deployment declares a desired number of replicas, and its ReplicaSet controller compares that with what is running.

### Questions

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

### Key points

- Check that the Service selector matches the pod labels, and that the pods are ready, because only ready matching pods become endpoints.

### Questions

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

### Key points

- Environment variables are read once, when the container starts.

### Questions

Question: You changed a ConfigMap that a Deployment uses for environment variables, but the app still shows the old value. Why?
Answer: Environment variables are read once, when the container starts. The pods must be restarted, for example with kubectl rollout restart, before they see the new value.
