---
title: The basics
level: basic
---

## What a service mesh does
When you have many services, each one needs timeouts, encryption, access rules and metrics for its calls. Building this into every service, in several languages, gives many slightly different versions. A service mesh moves it out of the code. Proxies stand in the path of the traffic between services, and a central part tells them the rules. Your code makes a normal call, and the proxy encrypts it, measures it and applies the rules. The cost is real: more parts to run, some added delay, and one more place to look when something fails. With five services and one language, a library or the basic features of Kubernetes are often enough.

### Key points

- When there are only a few services, especially in one language, because a shared library can handle timeouts and metrics.

### Questions

Question: When is a service mesh probably not worth it?
Answer: When there are only a few services, especially in one language, because a shared library can handle timeouts and metrics. The mesh adds parts, delay and knowledge that a small team must maintain.

## Control plane and data plane
The data plane is the set of proxies that carry the traffic. In the sidecar mode, Istio adds an Envoy proxy to each Pod, next to your container, and network rules send traffic through it. The control plane is a program called `istiod`. It reads your settings, turns them into proxy configuration and gives each proxy a certificate. Traffic does not pass through `istiod`. So if it stops, existing proxies keep working with their last settings, but new settings and new certificates do not arrive. In the sidecar mode the proxy is added when a Pod is created, so Pods that were already running need a restart before they join the mesh.

```bash
kubectl label namespace shop istio-injection=enabled
kubectl rollout restart deployment --namespace shop
istioctl proxy-status
```

### Key points

- It keeps flowing, because the proxies carry it and still have their last configuration.

### Questions

Question: istiod is down for ten minutes. What happens to traffic between your services?
Answer: It keeps flowing, because the proxies carry it and still have their last configuration. What stops is change: new rules, new Pods' configuration and new certificates have to wait.
