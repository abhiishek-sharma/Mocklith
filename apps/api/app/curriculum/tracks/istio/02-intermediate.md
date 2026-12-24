---
title: Going further
level: intermediate
---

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

### Key points

- The share does not depend on the number of Pods.

### Questions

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

### Key points

- Mutual TLS proves who is calling and hides the content, but it does not say who may call.

### Questions

Question: All traffic in the mesh is encrypted with mutual TLS. Why do you still need authorization policies?
Answer: Mutual TLS proves who is calling and hides the content, but it does not say who may call. Without a policy, any service in the mesh could call the payment service.
