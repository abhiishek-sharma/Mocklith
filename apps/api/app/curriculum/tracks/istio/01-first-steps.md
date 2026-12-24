---
title: First steps with a service mesh
level: basic
---

## Which problem a service mesh solves
An online shop has grown to 40 services, written in five languages. One day the security team wants all traffic between them encrypted. The operations team wants to know which service is slow. The developers want to send 5 percent of the users to a new version. Without help, each wish means the same work in 40 services and five languages.

A **service mesh** moves this work out of the programs. It places a **proxy** beside each service. All network traffic goes through the proxies. They encrypt, measure, repeat, limit and route it. The programs still send a normal request to `http://stock:8080` and notice nothing.

### Two parts

```text
        control plane:  istiod
             |  configuration, certificates
     +-------+--------+
     v                v
 [checkout]        [stock]
   proxy  <------>  proxy        data plane
```

- The **data plane** is all the proxies. They touch every request. Istio uses **Envoy** as the proxy.
- The **control plane** is a program called `istiod`. It watches Kubernetes, turns your rules into proxy settings, sends them to all proxies and gives out certificates. No request goes through it.

This separation has an important consequence. If `istiod` stops, the running proxies continue with their last settings. Only changes, new pods and new certificates must wait.

In the classic form, the proxy is a second container in each pod, called a **sidecar**. Newer versions of Istio also have a form without sidecars, called **ambient mode**. A later lesson compares them. Until then, this course uses sidecars.

### What you get

| Area | Function |
|---|---|
| traffic | shares for versions, routing by header, mirroring, timeouts, retries |
| security | encryption and identity for each service, rules about who may call whom |
| observation | the same metrics, logs and trace data for all services |
| resilience | leaving out broken pods, limits for connections, test failures on purpose |

### Why Kubernetes alone is not enough

A Kubernetes Service divides **connections**, not requests. It knows no HTTP paths, no percentages and no retries. NetworkPolicies work with addresses and ports, not with methods and identities. And the traffic between pods is not encrypted by default. This small model shows the difference in a rollout. One new pod stands beside three old ones:

```python
def share_by_pods(old, new):
    return round(100 * new / (old + new))


def pods_needed(percent, new=1):
    return round(new * 100 / percent) - new


print("1 new pod, 3 old pods:", share_by_pods(3, 1), "% of the traffic")
print("old pods needed for 5 %:", pods_needed(5))
print("with a mesh: any share, whatever the number of pods")
```

Output:
```text
1 new pod, 3 old pods: 25 % of the traffic
old pods needed for 5 %: 19
with a mesh: any share, whatever the number of pods
```

### What it costs

- **Resources.** Each pod gets a proxy that needs memory and CPU.
- **Time.** Each request passes two more proxies. This adds a small delay, often around a millisecond or a few, depending on load and settings.
- **Knowledge.** There is one more layer that can be wrong. When a request fails, you must find out whether the program, Kubernetes or the mesh is the reason.
- **Updates.** Istio needs regular updates, and they touch all services.

### When not to use one

With five services in one language, a good HTTP library gives you timeouts and retries with less effort. If you need only an entry from outside, an ingress controller or the Gateway API is enough. If you need only encryption, some network plugins offer this. A mesh pays off with many services, several languages or teams, and strict rules for security. Name the one or two functions that you really need, and look whether something smaller can do it.

**Linkerd** is another well-known mesh. It has its own small proxy and fewer functions, and it is easier to learn. The network plugin **Cilium** offers some of the functions in the kernel and with a proxy for each node.

### Exercise

For each wish, decide whether a mesh is a good answer: (a) 60 services in four languages must encrypt all internal traffic. (b) One application with three services needs HTTPS for the browser. (c) A service must save each order exactly once, even if the call is repeated.

### Solution

(a) Yes. This is a strong reason: many services, many languages, one rule. (b) No. One gateway with a certificate is enough. (c) No. A mesh can repeat calls, but whether a repeated order is harmful is decided by the program. It needs an idempotency key. A mesh can even make this problem larger, when it repeats requests.

### Key points

- A mesh puts proxies beside the services and moves network tasks out of the code.
- The data plane carries the traffic, and the control plane configures it.
- If `istiod` fails, existing traffic continues.
- A mesh costs resources, delay and knowledge, so you need a clear reason.

### Questions

Question: What is a service mesh, and which problem does it solve?
Answer: A layer of proxies beside the services that handles all traffic between them. It gives encryption, identity, routing, retries and metrics in the same way for all services, without changes in the code and whatever the language.

Question: What is the difference between the data plane and the control plane?
Answer: The data plane is the proxies that carry each request. The control plane, istiod, reads rules and services, configures the proxies and issues certificates. No request passes through it.

Question: What happens to the traffic if istiod is down?
Answer: Existing proxies keep their configuration and go on. New pods get no configuration, changes are not distributed, and certificates cannot be renewed. Since they are valid for a day by default, there is some time for the repair.

Question: When would you advise against a mesh?
Answer: With few services in one language, or if the team is still learning Kubernetes. The extra layer costs resources and makes the search for errors harder. A library, an ingress controller or network policies may be enough.

## Installing Istio and adding a first application
You need a practice cluster with some memory, for example `kind` or `minikube` with 8 GB. In this lesson, you install the control plane, bring two small services into the mesh and check that the proxies work.

### Install

```bash
istioctl version --remote=false
istioctl x precheck
istioctl install --set profile=default -y
kubectl -n istio-system get pods
```

`istioctl` is the command line tool. You download it from the project's releases, and its version decides which Istio is installed. `precheck` looks for problems before the installation. The **profile** is a prepared set of parts:

| Profile | Contains |
|---|---|
| `default` | istiod and an ingress gateway, for production as a start |
| `demo` | more parts and more logging, for learning |
| `minimal` | only istiod |
| `ambient` | the form without sidecars |

For production, many teams use the Helm charts, because the values fit into Git: `base` for the definitions, `istiod`, and `gateway`.

### Put a namespace into the mesh

```bash
kubectl create namespace shop
kubectl label namespace shop istio-injection=enabled
kubectl -n shop create deployment stock --image=nginx:1.28 --port=80
kubectl -n shop expose deployment stock --port=80 --name=stock
kubectl -n shop create deployment client --image=curlimages/curl:8.10.1 \
  -- sleep infinity
kubectl -n shop get pods
```

```text
NAME                      READY   STATUS    RESTARTS   AGE
client-6f7c9d8b5-x2lqp    2/2     Running   0          20s
stock-7d5b8c6f9-9kfzt     2/2     Running   0          25s
```

`2/2` is the important part. You asked for one container, and there are two. When a pod is created, Kubernetes asks a webhook of `istiod`, and this adds the proxy `istio-proxy`. This is called **injection**.

It happens only at the **creation** of a pod. If you label a namespace that already has pods, nothing changes for them. Restart them: `kubectl -n shop rollout restart deployment`.

> In newer versions, the proxy is a sidecar container in the Kubernetes sense: an init container that keeps running. It starts before the program and ends after it. In older versions, it was a normal container. Then a Job never finished, because the proxy went on running, and a program could start before its proxy.

### Exceptions

The label of the namespace says yes for all. A label on the pod template says no for one:

```yaml
template:
  metadata:
    labels:
      sidecar.istio.io/inject: "false"
```

A label on the Deployment itself has no effect. It must be at the pod template.

### Does the traffic go through the proxy?

```bash
kubectl -n shop exec deploy/client -c client -- \
  curl -sI http://stock | grep -i server
kubectl -n shop logs deploy/stock -c istio-proxy --tail 3
istioctl proxy-status
istioctl analyze -n shop
```

- The answer contains `server: envoy`. The proxy wrote this header, although `stock` runs Nginx.
- The log of the container `istio-proxy` shows the state of the proxy, and each request if access logs are on.
- `proxy-status` lists all proxies and whether they have the newest configuration. `SYNCED` is good, `STALE` is not.
- `analyze` checks your objects for typical mistakes. Get used to it, because it finds many errors before you search.

### How the traffic gets into the proxy

The program does not know about the proxy. During the start, rules for the kernel are set in the network of the pod: outgoing connections go to port 15001 of the proxy, and incoming ones to port 15006. The proxy looks at them and passes them on. So `curl http://stock` really means: program, own proxy, proxy of the other pod, other program.

### Name your ports

The proxy must know which protocol it sees. If it is HTTP, it can route by path and count status codes. If it does not know, it handles only bytes. Istio reads the name of the port in the **Service**, or the field `appProtocol`:

```yaml
spec:
  ports:
    - name: http-web
      port: 80
      targetPort: 8080
    - name: grpc-api
      port: 9000
    - name: tcp-db
      port: 5432
      appProtocol: tcp
```

The name begins with the protocol: `http`, `http2`, `grpc`, `https`, `tls`, `tcp`, `mongo`, `redis`. Without a name, Istio tries to recognize HTTP by itself. This works often but not always, for example not when the server speaks first, as MySQL does.

### Remove everything

```bash
kubectl label namespace shop istio-injection-
kubectl -n shop rollout restart deployment
istioctl uninstall --purge -y
```

First the pods lose their proxies, then the control plane goes. If you do it in the other order, the proxies lose their control plane.

### Exercise

A colleague has labeled the namespace `pay` and sees `1/1` for all pods. An hour later, a new pod shows `2/2`, and an older one still `1/1`. Explain it. Which two commands bring everything into the mesh and confirm it?

### Solution

The proxy is added only when a pod is created. Old pods stay as they are. `kubectl -n pay rollout restart deployment` replaces all pods of Deployments, and StatefulSets need the same command with `statefulset`. `istioctl proxy-status` or `kubectl -n pay get pods` then shows whether each pod has its proxy.

### Key points

- A label on the namespace switches on the injection, and only new pods get a proxy.
- Pods in the mesh show `2/2`, and answers come from `envoy`.
- Name the ports of a Service with their protocol, or set `appProtocol`.
- `istioctl analyze` and `istioctl proxy-status` are the first tools for a check.

### Questions

Question: How does the sidecar get into the pod?
Answer: When a pod is created, Kubernetes calls the mutating webhook of istiod. If the namespace or the pod has the right label, it adds the proxy container and the setup of the network rules. Existing pods must be created again.

Question: Your program sends a normal HTTP request. How does it reach the proxy?
Answer: Rules in the network of the pod redirect outgoing connections to port 15001 and incoming ones to port 15006 of the proxy. The program notices nothing.

Question: Why is the name of a Service port important in Istio?
Answer: From the prefix, such as http or grpc, Istio learns the protocol. Only with HTTP can it route by path, repeat requests and count status codes. Without a name, it must guess, and with a wrong name, connections fail.

Question: A Job in the mesh never finishes. What can be the reason?
Answer: In older versions, the proxy is a normal container and goes on running after the program ended. Newer versions use native sidecar containers, which Kubernetes stops at the end. Otherwise exclude the Job from the injection or let the program stop the proxy.

## Letting traffic in through a gateway
The services in the mesh can talk to each other. Now a browser from outside must reach the shop. For this, Istio has a **gateway**: an Envoy proxy that does not stand beside a program but alone at the edge of the mesh. It takes the job of an ingress controller.

### Two languages for the same thing

Istio understands two sets of objects:

- the **Gateway API** of Kubernetes with `Gateway` and `HTTPRoute`. It works with many products and is the recommended way for new setups.
- the older API of Istio with its own `Gateway` and `VirtualService`. Many existing systems use it, and it has some functions that the other lacks.

Both `Gateway` objects have the same name but belong to different groups: `gateway.networking.k8s.io` and `networking.istio.io`. Look at `apiVersion` first when you read somebody else's files.

### With the Gateway API

The definitions of the Gateway API must exist in the cluster. Many platforms include them. Otherwise you install them from the project.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: public
  namespace: edge
spec:
  gatewayClassName: istio
  listeners:
    - name: https
      port: 443
      protocol: HTTPS
      hostname: "*.example.com"
      tls:
        mode: Terminate
        certificateRefs:
          - name: example-com-tls
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels: { public: "true" }
```

Istio sees the class `istio` and creates a Deployment and a Service of type LoadBalancer for this gateway. `allowedRoutes` says which namespaces may attach routes. The team of the shop then writes its own route:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop
  namespace: shop
spec:
  parentRefs:
    - name: public
      namespace: edge
  hostnames: ["shop.example.com"]
  rules:
    - matches:
        - path: { type: PathPrefix, value: /api }
      backendRefs:
        - name: api
          port: 8080
    - backendRefs:
        - name: web
          port: 80
```

So the platform team owns the entry and the certificate, and each application team its own paths.

### With the API of Istio

```yaml
apiVersion: networking.istio.io/v1
kind: Gateway
metadata:
  name: public
  namespace: istio-system
spec:
  selector:
    istio: ingressgateway
  servers:
    - port: { number: 443, name: https, protocol: HTTPS }
      hosts: ["shop.example.com"]
      tls:
        mode: SIMPLE
        credentialName: example-com-tls
---
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata:
  name: shop
  namespace: shop
spec:
  hosts: ["shop.example.com"]
  gateways: ["istio-system/public"]
  http:
    - route:
        - destination: { host: web, port: { number: 80 } }
```

This `Gateway` creates no pods. It only configures existing gateway pods, which it selects by the label `istio: ingressgateway`. The `VirtualService` must name the gateway, or its rules count only for traffic inside of the mesh.

### Where the certificate must be

The Secret with the certificate must be in the namespace of the gateway **pods**. With the API of Istio, this is usually `istio-system`. If it is in the wrong namespace, the connection breaks during the TLS handshake. The log of `istiod` or of the gateway names the missing Secret.

| TLS mode | Meaning |
|---|---|
| `SIMPLE` or `Terminate` | the gateway ends the encryption |
| `MUTUAL` | the client must show a certificate too |
| `PASSTHROUGH` | the gateway passes on encrypted bytes and selects only by name (SNI) |

With passthrough, the gateway cannot see paths or headers, so routing by path is impossible.

### Test

```bash
kubectl -n edge get gateway public
kubectl -n shop describe httproute shop
GW=$(kubectl -n edge get gateway public \
  -o jsonpath='{.status.addresses[0].value}')
curl --resolve "shop.example.com:443:$GW" https://shop.example.com/api/health
```

On a laptop, no load balancer gives an address. Then use `kubectl port-forward` to the Service of the gateway. In the status of the route, look for `Accepted` and `ResolvedRefs`. Both must be `True`.

### What the codes tell you

- `404` with `server: istio-envoy`: the request reached the gateway, but no route fits the name or the path.
- `503`: a route fits, but there is no working target, or the encryption between the gateway and the service does not agree.
- connection refused: nothing listens on this port, or the load balancer is wrong.
- a TLS error: certificate or its place.

### The address of the client

Behind a load balancer, the gateway often sees the address of a node. For real addresses, set `externalTrafficPolicy: Local` at the Service of the gateway, or configure how many trusted proxies stand in front (`numTrustedProxies`), so that `X-Forwarded-For` is read correctly. This matters for rules by address.

### Exercise

A `VirtualService` with `hosts: ["shop.example.com"]` has no field `gateways`. From outside, every request gives 404. `istioctl analyze` reports nothing serious. What is wrong?

### Solution

Without `gateways`, the reserved value `mesh` counts: the rules are valid only for the proxies inside of the mesh, not for the gateway. So the gateway has no route and answers 404. Add `gateways: ["istio-system/public"]`. If the rules should count for both, list `mesh` as well.

### Key points

- A gateway is a proxy at the edge of the mesh, without a program beside it.
- For new setups, use `Gateway` and `HTTPRoute` of the Gateway API.
- A `VirtualService` counts at a gateway only if it names it.
- The Secret with the certificate must be where the gateway pods run.

### Questions

Question: What is the difference between an Istio gateway and a sidecar?
Answer: Both are Envoy proxies. The sidecar stands beside one program and handles its traffic. The gateway stands alone at the edge and takes traffic from outside for many services, often with TLS termination.

Question: From outside, you get 404 with the header server istio-envoy. What do you check?
Answer: The request reached the gateway, so network and DNS work. No route fits. I check the host name in the gateway and the route, the path, and whether the VirtualService names the gateway or the HTTPRoute was accepted by it.

Question: Why do you use the Gateway API and not Ingress?
Answer: Ingress knows only hosts and paths, and everything else needs annotations of the product. The Gateway API has shares, header rules and separate roles: the platform team owns the gateway, the application teams own their routes.

Question: What does TLS passthrough mean, and what do you lose?
Answer: The gateway does not decrypt but forwards the bytes to the service, which has the certificate. It can choose the target only by the name in the handshake. Routing by path, header rules and HTTP metrics at the gateway are not possible.
