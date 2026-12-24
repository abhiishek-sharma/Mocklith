---
title: Going further
level: intermediate
---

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

### Key points

- Failed readiness removes the pod from Service traffic, while failed liveness restarts the container.

### Questions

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

### Key points

- The scheduler counts the CPU that pods have requested, not what they really use.

### Questions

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

### Key points

- These objects only describe routing, and a controller must be running to carry it out.

### Questions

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

### Key points

- kubectl describe pod shows the events, the last exit code and reasons such as OOMKilled or a failed probe.

### Questions

Question: A pod is in CrashLoopBackOff. Which two commands do you run first, and what does each tell you?
Answer: kubectl describe pod shows the events, the last exit code and reasons such as OOMKilled or a failed probe. kubectl logs with --previous shows what the crashed container printed before it exited.
