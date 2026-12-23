---
title: Istio and service mesh
group: devops
summary: Control, secure and observe traffic between services without changing their code.
aliases: Istio, service mesh, Envoy Proxy, Linkerd
---

# Basic

## What a service mesh does
When you have many services, each one needs timeouts, encryption, access rules and metrics for its calls. Building this into every service, in several languages, gives many slightly different versions. A service mesh moves it out of the code. Proxies stand in the path of the traffic between services, and a central part tells them the rules. Your code makes a normal call, and the proxy encrypts it, measures it and applies the rules. The cost is real: more parts to run, some added delay, and one more place to look when something fails. With five services and one language, a library or the basic features of Kubernetes are often enough.

Question: When is a service mesh probably not worth it?
Answer: When there are only a few services, especially in one language, because a shared library can handle timeouts and metrics. The mesh adds parts, delay and knowledge that a small team must maintain.

## Control plane and data plane
The data plane is the set of proxies that carry the traffic. In the sidecar mode, Istio adds an Envoy proxy to each Pod, next to your container, and network rules send traffic through it. The control plane is a program called `istiod`. It reads your settings, turns them into proxy configuration and gives each proxy a certificate. Traffic does not pass through `istiod`. So if it stops, existing proxies keep working with their last settings, but new settings and new certificates do not arrive. In the sidecar mode the proxy is added when a Pod is created, so Pods that were already running need a restart before they join the mesh.

```bash
kubectl label namespace shop istio-injection=enabled
kubectl rollout restart deployment --namespace shop
istioctl proxy-status
```

Question: istiod is down for ten minutes. What happens to traffic between your services?
Answer: It keeps flowing, because the proxies carry it and still have their last configuration. What stops is change: new rules, new Pods' configuration and new certificates have to wait.

# Intermediate

## Splitting traffic between versions
A rollout in plain Kubernetes ties the traffic share to the number of Pods. Istio lets you choose it freely, so you can send 5 percent of requests to a new version that already has all its Pods. A DestinationRule names subsets of a service by their labels, such as `v1` and `v2`. A VirtualService says which requests go to which subset, by weight or by a header, for example only for testers. Raise the weight in steps while you compare errors and response times of both versions. The trap is a VirtualService that names a subset nobody defined: those requests fail with 503. So create the DestinationRule first. Istio also supports the Kubernetes Gateway API, whose HTTPRoute can split by weight too.

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata:
  name: checkout
spec:
  host: checkout
  subsets:
    - name: v1
      labels: { version: v1 }
    - name: v2
      labels: { version: v2 }
---
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata:
  name: checkout
spec:
  hosts: [checkout]
  http:
    - route:
        - destination: { host: checkout, subset: v1 }
          weight: 95
        - destination: { host: checkout, subset: v2 }
          weight: 5
```

Question: How is a 5 percent release with Istio different from running 1 new Pod next to 19 old ones?
Answer: The share does not depend on the number of Pods. The new version can have its full capacity and still get 5 percent, and you can change the share or choose certain users without scaling anything.

## Encryption and access between services
With mutual TLS, both sides of a connection show a certificate. The traffic is encrypted, and each side knows who the other is. Istio gives every workload an identity based on its Kubernetes service account and renews the certificates. By default a service accepts both encrypted and plain traffic, so that you can move step by step. Change to `STRICT` when all callers are in the mesh, or plain callers will be refused. Encryption alone does not limit who may call. For that you write an AuthorizationPolicy that allows certain identities, methods and paths. Once a workload has an allow policy, everything that does not match is denied.

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default
  namespace: shop
spec:
  mtls:
    mode: STRICT
---
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: payments
  namespace: shop
spec:
  selector:
    matchLabels: { app: payments }
  action: ALLOW
  rules:
    - from:
        - source:
            principals: ["cluster.local/ns/shop/sa/checkout"]
      to:
        - operation:
            methods: ["POST"]
```

Question: All traffic in the mesh is encrypted with mutual TLS. Why do you still need authorization policies?
Answer: Mutual TLS proves who is calling and hides the content, but it does not say who may call. Without a policy, any service in the mesh could call the payment service.

# Advanced

## Retries, timeouts and ejection
A mesh makes it easy to add retries, and easy to add too many. If the proxy tries three times and your code also tries three times, one request can become nine. Retry only calls that are safe to repeat, and keep the total timeout shorter than the caller's patience. Istio already retries some connection failures by default, while it sets no overall request timeout unless you add one. Outlier detection removes a Pod from the list for a while after several errors in a row. Limit how many Pods may be removed at once. If the errors come from a shared database, every Pod looks bad, and removing half of them only makes the others work harder.

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata:
  name: stock
spec:
  host: stock
  trafficPolicy:
    connectionPool:
      http:
        http1MaxPendingRequests: 100
    outlierDetection:
      consecutive5xxErrors: 5
      interval: 10s
      baseEjectionTime: 30s
      maxEjectionPercent: 30
```

Question: Outlier detection removes failing Pods. Why should you limit the share that can be removed?
Answer: If the cause is shared, such as a slow database, all Pods return errors. Without a limit, most would be removed, and the few that remain would get all traffic and fail as well.

## Sidecars or ambient mode
A sidecar in each Pod uses memory and CPU many times over, and updating the proxy means restarting your Pods. Istio's ambient mode works without sidecars. A shared proxy on each node, called ztunnel, handles encryption, identity and simple network rules. If you need rules that look into HTTP, such as weights, retries or access by path, you add a waypoint proxy for a namespace or service. So you pay for the heavier part only where you use it. The trade is a wider effect of a failure: a problem in the node proxy touches all mesh Pods on that node. A common mistake is to write an HTTP rule without a waypoint. The node proxy cannot read HTTP, so the rule does not work as intended.

```bash
kubectl label namespace shop istio.io/dataplane-mode=ambient
istioctl waypoint apply --namespace shop --enroll-namespace
```

Question: In ambient mode, when do you need a waypoint proxy and when is the node proxy enough?
Answer: The node proxy is enough for encryption, identity and rules about who may connect. You need a waypoint when rules must understand HTTP, such as traffic weights, retries or access by path and method.
