---
title: Inside Istio, ambient mode and operation
level: advanced
---

## From your YAML to a running proxy
You apply a `VirtualService`, and a second later 500 proxies behave differently. If you know what happens in between, you can find almost every problem, because you can look at each station.

### What istiod does

1. It **watches** the Kubernetes API: Services, EndpointSlices, pods and the objects of Istio.
2. It builds an internal model: which services exist, which pods are behind them, which rules count.
3. It **translates** this for each proxy into the configuration of Envoy.
4. It **pushes** changes over a permanent connection to each proxy. The protocol is called **xDS**.

At the same time, `istiod` is the authority that signs the certificates, and it answers the webhooks for the injection and for checking your objects.

After each change, the affected proxies get an update. No proxy must be restarted, and no connection is cut for normal changes of routes.

### The four kinds of configuration in Envoy

A request goes through these four in exactly this order:

| Part | Name in xDS | Question | Comes from |
|---|---|---|---|
| listener | LDS | on which address and port did it arrive? | Services, Gateway |
| route | RDS | which target for this host and path? | VirtualService, HTTPRoute |
| cluster | CDS | which target group, with which settings? | Service, DestinationRule |
| endpoint | EDS | which pod exactly? | EndpointSlices |

"Cluster" means a target group here, not a Kubernetes cluster. Such a name looks like this: `outbound|8080|v1|stock.shop.svc.cluster.local`, that is direction, port, subset, host.

You can look at each of them:

```bash
istioctl proxy-config listener deploy/checkout -n shop --port 8080
istioctl proxy-config route deploy/checkout -n shop --name 8080 -o yaml
istioctl proxy-config cluster deploy/checkout -n shop --fqdn \
  stock.shop.svc.cluster.local
istioctl proxy-config endpoint deploy/checkout -n shop \
  --cluster "outbound|8080|v1|stock.shop.svc.cluster.local"
```

Ask always the proxy of the **caller** when you search for a routing problem. If your rule is not in its routes, it does not count, whatever the YAML says.

### Inside of the pod

```text
program --> 15001 (outbound) --> proxy ---------> network
network --> 15006 (inbound)  --> proxy ---------> program
```

Rules of the kernel (iptables or nftables) redirect the connections. They are set either by an init container `istio-init`, which needs wide network rights, or by the **Istio CNI plugin** on the node. With the plugin, the pods need no special rights. This is the better choice for clusters with strict rules.

The proxy itself runs as the user 1337. Its own traffic is not redirected, or it would run in a circle.

| Port | Purpose |
|---|---|
| 15000 | administration of Envoy, only inside of the pod |
| 15001, 15006 | outgoing and incoming traffic |
| 15008 | tunnel for ambient mode (HBONE) |
| 15012 | istiod: configuration and certificates over TLS |
| 15014 | istiod: its own metrics |
| 15017 | istiod: webhooks |
| 15020 | combined metrics of agent, proxy and program |
| 15021 | health of the proxy |
| 15090 | metrics of Envoy |

### Why every proxy knows everything

By default, each proxy receives the configuration for **all** services of the mesh, since any program might call any other. With 1000 services, this needs much memory in each pod. And each change of an endpoint is sent to all proxies. The total grows with the product of both numbers:

```python
def total_mb(proxies, services_known, kb_per_service=30, base_mb=40):
    each = base_mb + services_known * kb_per_service / 1024
    return each, proxies * each / 1024


for known in (1000, 20):
    each, total = total_mb(proxies=2000, services_known=known)
    print(f"{known:5} services known: {each:3.0f} MB each, {total:4.0f} GB in all")
```

Output:
```text
 1000 services known:  69 MB each,  135 GB in all
   20 services known:  41 MB each,   79 GB in all
```

(The numbers per service are only an example. Measure your own.) The object `Sidecar` limits what a proxy must know:

```yaml
apiVersion: networking.istio.io/v1
kind: Sidecar
metadata:
  name: default
  namespace: shop
spec:
  egress:
    - hosts:
        - "./*"
        - "istio-system/*"
        - "payments/payment.payments.svc.cluster.local"
```

This is the most effective measure for the performance of a large mesh. An additional benefit: the dependencies of a namespace are written down. In a similar way, `discoverySelectors` limit which namespaces `istiod` looks at.

### EnvoyFilter, the last way

Not every function of Envoy has an object in Istio. With an `EnvoyFilter`, you change the generated configuration directly, for example for a local rate limit. It depends on internal names, which can change with each version, and so it is the most frequent reason for broken updates. Look first for a supported way, such as the Telemetry API or a `WasmPlugin`.

### Exercise

`istioctl proxy-config route` of `checkout` shows no trace of your new rule for `stock`, although `kubectl get virtualservice` lists it. Name four possible reasons and how you check each.

### Solution

1. `checkout` has no proxy, or its proxy is `STALE`: `istioctl proxy-status`.
2. The `VirtualService` is limited by `exportTo` or names only a gateway in `gateways`: read the YAML.
3. A `Sidecar` object in the namespace of `checkout` does not list the target: `kubectl get sidecar -n shop`.
4. The host name does not fit. A short name such as `stock` is completed with the namespace of the **rule**, not of the caller. In another namespace, it means another service. `istioctl analyze -A` reports unknown hosts.

### Key points

- `istiod` translates objects into Envoy configuration and pushes it over xDS.
- Search in the order listener, route, cluster, endpoint, at the proxy of the caller.
- By default, each proxy knows all services. A `Sidecar` object limits this.
- Use `EnvoyFilter` only when no supported object exists.

### Questions

Question: What happens between kubectl apply of a VirtualService and its effect?
Answer: The webhook of istiod checks the object, and the API server stores it. istiod sees the change, computes new routes for the affected proxies and pushes them over xDS. The proxies use them for new requests without a restart.

Question: Explain listener, route, cluster and endpoint in Envoy.
Answer: The listener accepts a connection on an address and port. The route chooses a target group by host, path and headers. The cluster is this group with settings such as TLS and limits. The endpoints are the single pod addresses in it.

Question: In a mesh with 1,500 services, each sidecar needs a lot of memory. What do you do?
Answer: By default, each proxy gets the configuration for all services. With a Sidecar object for each namespace, I limit it to the services that are really called. This reduces memory, the size of the updates and the load of istiod.

Question: Why is EnvoyFilter considered risky?
Answer: It changes the generated configuration by internal names that are not a stable interface. After an update, the filter may no longer fit or may do something else. If there is no other way, limit it to few workloads and test it before each update.

## Ambient mode: a mesh without sidecars
A sidecar in each of 3,000 pods costs a lot of memory, and an update of Istio means a restart of 3,000 pods. Many teams need only encryption and identity and pay for a complete HTTP proxy. **Ambient mode** divides the work into two layers, and you pay only for what you use.

### Two layers

```text
pod --> ztunnel (node A) ==== mTLS tunnel ====> ztunnel (node B) --> pod
                  \                             ^
                   +--> waypoint (only for HTTP rules)
```

**Layer 1: ztunnel.** One small proxy on each node, a DaemonSet. It handles the traffic of all mesh pods on this node. It understands connections, not HTTP. It gives mTLS with the identity of each pod, rules by identity and port, and metrics for connections. It is written in Rust and is small.

**Layer 2: waypoint.** A normal Envoy proxy as a Deployment, for a namespace or for single services. It is needed only for functions that must understand HTTP: shares for versions, retries, rules by method and path, JWT, HTTP metrics.

The connection between the nodes uses a tunnel called **HBONE**: HTTP/2 with mTLS on port 15008. Your network policies must allow this port.

### Switching it on

```bash
istioctl install --set profile=ambient -y
kubectl label namespace shop istio.io/dataplane-mode=ambient
istioctl ztunnel-config workloads
istioctl waypoint apply -n shop --enroll-namespace --wait
kubectl -n shop get gateway
```

The pods are **not** restarted and stay at `1/1`. A component on each node, `istio-cni`, redirects their traffic to the ztunnel. That is the great advantage for the introduction: a label, and the traffic is encrypted.

The third command creates a waypoint and uses it for the whole namespace, with the label `istio.io/use-waypoint`. In the background, it is a `Gateway` of the class `istio-waypoint`.

### Which rule works where

This is the most common trap. A rule that needs HTTP has no effect without a waypoint, or it refuses too much:

| Need | ztunnel | waypoint |
|---|---|---|
| encryption and identity | yes | not needed |
| allow a caller by service account | yes | yes |
| allow by port | yes | yes |
| allow by method or path | no | yes |
| check a JWT | no | yes |
| shares, retries, timeouts | no | yes |
| HTTP status codes in metrics | no | yes |

```python
HTTP_NEEDS = {"method", "path", "jwt", "weights", "retries", "http metrics"}


def plan(services):
    for name, needs in services.items():
        http = sorted(needs & HTTP_NEEDS)
        answer = f"waypoint for {', '.join(http)}" if http else "ztunnel is enough"
        print(f"{name:9}{answer}")


plan({
    "cache": {"mtls", "identity"},
    "payment": {"mtls", "identity", "method", "path"},
    "stock": {"mtls", "weights", "retries"},
})
```

Output:
```text
cache    ztunnel is enough
payment  waypoint for method, path
stock    waypoint for retries, weights
```

An authorization policy with a `selector` is carried out by the ztunnel. If it contains `methods` or `paths`, the ztunnel cannot check them. It treats such a rule on the safe side: an `ALLOW` rule with HTTP conditions never fits, so the traffic is refused. For the waypoint, attach the policy with `targetRefs`:

```yaml
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: payment-http
  namespace: shop
spec:
  targetRefs:
    - { group: "", kind: Service, name: payment }
  action: ALLOW
  rules:
    - from:
        - source:
            principals: ["cluster.local/ns/shop/sa/checkout"]
      to:
        - operation: { methods: ["POST"] }
```

For the traffic behind the waypoint, the caller is the waypoint. If somebody can reach the pod directly, the rule at the waypoint is not asked. So add a rule for the ztunnel that accepts traffic only from the identity of the waypoint.

For routing in ambient mode, use the objects of the Gateway API, such as `HTTPRoute`.

### Comparison

| Question | Sidecar | Ambient |
|---|---|---|
| start of use | restart of all pods | a label |
| memory | a proxy for each pod | a small proxy for each node, and waypoints |
| update of the proxies | restart of all pods | ztunnel for each node, waypoints separately |
| effect of a broken proxy | one pod | all mesh pods of the node (ztunnel) or of the service (waypoint) |
| HTTP functions | always there | only with a waypoint |
| settings for a single workload | very fine | coarser |
| maturity | many years | newer, stable for general use since 2024 |

Moving from sidecars to ambient is possible namespace by namespace, since both can live in the same mesh and talk to each other with mTLS.

### When which

Ambient is a good start for new meshes, especially if encryption is the main reason, and for many small pods. Sidecars remain a good choice for systems that already use them, for special settings of single workloads and for functions that ambient does not have yet. Look into the list of supported functions for your version before you decide.

### Exercise

In an ambient namespace without a waypoint, a team applies an `ALLOW` policy with a selector for `stock`, `principals: checkout` and `methods: ["GET"]`. All calls are refused at once, also those of `checkout`. Explain it and give two repairs.

### Solution

The ztunnel carries out the policy, and it does not understand methods. The rule can never fit. Since there is an `ALLOW` policy, everything is refused. Repair 1: remove `methods`, if the identity is enough. Repair 2: create a waypoint for `stock` and attach the policy to the Service with `targetRefs`. In addition, a small rule for the ztunnel should let in only the waypoint.

### Key points

- ztunnel gives mTLS, identity and rules for connections, one for each node.
- A waypoint is needed for everything that must understand HTTP.
- Bringing pods into ambient needs no restart.
- HTTP conditions in a policy for the ztunnel lead to a refusal, not to a loose check.

### Questions

Question: What is ambient mode, and which problem does it solve?
Answer: A form of Istio without a proxy in each pod. A ztunnel on each node handles mTLS and identity, and optional waypoint proxies handle HTTP. It saves resources, and pods need no restart for the introduction or for an update of the proxies.

Question: When do you need a waypoint?
Answer: When a function must understand HTTP: weighted routes, retries, timeouts, rules by method or path, JWT checks and HTTP metrics. For encryption and rules by identity and port, the ztunnel is enough.

Question: What is a disadvantage of a proxy for each node compared with a sidecar?
Answer: The effect of a failure is larger. If the ztunnel of a node has a problem, all mesh pods on this node are affected. A sidecar affects only its own pod. Also, settings for single workloads are less fine.

Question: Can sidecars and ambient exist in one mesh?
Answer: Yes. Namespaces can be moved one after the other, and both sides talk with mTLS and the same identities. A single pod uses only one of the two.

## Running a mesh in production
Istio stands in the way of every request. An error in its update is an error in all services. This lesson shows how you update without fear, what several clusters mean, and what you prepare before you go live.

### Updates with revisions

Istio publishes several versions a year, and each is supported only for a limited time. So updates are part of the work. Two ways exist:

- **In place**: the new control plane replaces the old one. Simple, but all proxies depend on it at once.
- **Canary with revisions**: old and new control plane run side by side, and you move one namespace after the other. This is the recommended way for important systems.

```bash
istioctl x precheck
istioctl install --set revision=1-30-1 -y
kubectl get pods -n istio-system
kubectl label namespace test istio-injection- istio.io/rev=1-30-1
kubectl -n test rollout restart deployment
istioctl proxy-status
```

The label `istio.io/rev` decides which control plane adds the proxy. After the restart, the pods have the new proxy. If something fails, set the old label and restart again. If everything runs, move the next namespace, and at the end remove the old control plane with `istioctl uninstall --revision OLD`.

With many namespaces, changing labels is much work. **Revision tags** help: the namespaces carry `istio.io/rev=stable`, and you move the tag:

```bash
istioctl tag set stable --revision 1-30-1 --overwrite
```

Move only one minor version at a time, read the upgrade notes, and test your `EnvoyFilter` objects. The control plane must not be older than the proxies. A sidecar changes its version only when its pod restarts, so after an update, look with `proxy-status` for proxies that were left behind.

### The control plane

- At least two copies of `istiod` in different zones, with a PodDisruptionBudget. If none is there, no pod with a sidecar can be created, because the webhook does not answer.
- The webhook has a rule for this case, `failurePolicy: Fail`. It prevents pods without a proxy, but it also stops new pods.
- Watch `pilot_proxy_convergence_time` (time until a change has arrived at the proxies), `pilot_total_xds_rejects` (configuration refused by Envoy) and the memory.

### Start and end of pods

Two classic mistakes happen at the edges of the life of a pod:

- **At the start:** the program calls another service before the proxy is ready, and gets `connection refused`. With native sidecars, the proxy starts first. In older setups, set `holdApplicationUntilProxyStarts: true`.
- **At the end:** the proxy ends before the program has finished its last requests. Here too, native sidecars solve the order. Otherwise raise `terminationDrainDuration`, and let the program end cleanly after SIGTERM.

### Resources

The proxy needs requests and limits like every container. Set them for the whole mesh and change them for busy services:

```yaml
metadata:
  annotations:
    sidecar.istio.io/proxyCPU: "200m"
    sidecar.istio.io/proxyMemory: "256Mi"
    proxy.istio.io/config: |
      concurrency: 2
```

CPU use grows with the requests per second, memory with the size of the configuration and the number of connections. Remember that an HPA on CPU of the pod counts the proxy as well. A CPU limit that is too small slows the proxy down, and then **every** request of this service is slow without a visible reason.

This calculation helps with planning. The values for each 1000 requests are examples that you replace by your own measurement:

```python
def proxy_budget(pods, rps_per_pod, cpu_per_1000=0.35, idle_cpu=0.01, mb=60):
    cpu = pods * (idle_cpu + rps_per_pod / 1000 * cpu_per_1000)
    return f"{cpu:5.1f} cores, {pods * mb / 1024:4.1f} GB"


print("400 quiet pods: ", proxy_budget(400, rps_per_pod=5))
print("40 busy pods:   ", proxy_budget(40, rps_per_pod=800))
```

Output:
```text
400 quiet pods:    4.7 cores, 23.4 GB
40 busy pods:     11.6 cores,  2.3 GB
```

### Several clusters

A mesh can span several clusters. Then `stock` in cluster A and `stock` in cluster B look like one service, and if A fails, the calls go to B. There are two questions:

1. **Network**: can the pods reach each other directly? If not, the traffic goes through **east-west gateways**.
2. **Control plane**: one for all, or one in each cluster (*multi-primary*)? The second is more robust.

All clusters need the same root of trust, and each `istiod` needs read access to the API of the others. The same name in the same namespace means the same service. This demands discipline with names. Begin with one cluster. Many companies find that separate meshes with a gateway between them are simpler and enough.

### Introduction step by step

1. Install and bring one unimportant namespace into the mesh. No other rules.
2. Use only the metrics for some weeks. This alone convinces most teams.
3. Bring in all namespaces, mTLS stays `PERMISSIVE`.
4. `STRICT`, namespace by namespace.
5. Timeouts and authorization rules, best with a base of "allow nothing".
6. Then canary releases and the rest.

Whoever starts with everything at once cannot tell which part caused the first failure.

Check rules in the pipeline with `istioctl analyze` before they reach a cluster, and manage them with GitOps like everything else.

### Exercise

After an update in place from version A to B, everything works. Three weeks later, during a quiet night, a node fails, its pods are created anew, and some of them get errors. How is this possible? How do you prevent it?

### Solution

The control plane was new, but the running pods still had the old proxy. Only the pods that were created again got the new one, and this one behaves differently, perhaps because of an `EnvoyFilter` that does not fit any more. So the real update happened by chance at night. After each update, restart the workloads on purpose, in groups and by day, and check with `istioctl proxy-status` that no old proxies are left. With revisions, the change would have been visible in the first namespace.

### Key points

- Update with revisions, namespace by namespace. The way back is a label and a restart.
- A sidecar gets its new version only when its pod restarts.
- Run several copies of `istiod`, or no new pods can be created.
- Introduce functions one after the other: first metrics, then mTLS, then rules.

### Questions

Question: How do you update Istio with little risk?
Answer: With a second control plane under a new revision. I move a test namespace with a label, restart its pods and watch. Then the other namespaces follow in groups. The old control plane is removed at the end. If there are problems, I set the old label again.

Question: What happens when all copies of istiod are down and a Deployment is scaled up?
Answer: The webhook for the injection does not answer. With the usual failure policy, the pods are not created. Existing pods and their traffic continue. So istiod needs several copies in different zones.

Question: A service became slower after joining the mesh, although the program itself is fast. What do you check?
Answer: The CPU of the proxy and whether it is throttled by its limit, the number of worker threads, and the size of its configuration. Then the request path, for example whether each request opens a new connection. The times of both reporters show at which proxy the time is lost.

Question: When does a mesh over several clusters make sense?
Answer: If a service must survive the failure of a cluster and calls should move by themselves. It needs a common root of trust, the same names and a connection between the clusters. If only a few services need each other, separate meshes with a gateway are simpler.

## When requests fail in the mesh: a troubleshooting guide
"Since we have Istio, we get 503." The mesh is always the first suspect, sometimes rightly. This lesson gives you a fixed order, so that you know after five minutes which layer is responsible.

### First: who answered?

Look at the access log of the **caller's** proxy, and then at that of the target.

```bash
kubectl -n shop logs deploy/checkout -c istio-proxy --tail 20
kubectl -n shop logs deploy/stock -c istio-proxy --tail 20
```

- The target has a line with this request and code 500 or 503 without a flag: the program answered. Go to its log.
- The target has no line: the request did not arrive. The flag at the caller says why.

### Then: tools in a fixed order

1. `istioctl analyze -n shop`: mistakes in your objects.
2. `istioctl proxy-status`: does every proxy have the current state?
3. `istioctl x describe pod NAME -n shop`: which rules count for this pod?
4. `istioctl proxy-config ...` at the caller: listener, route, cluster, endpoint.
5. The log level of one proxy, if nothing else helps:

```bash
istioctl proxy-config log deploy/stock -n shop --level rbac:debug
istioctl proxy-config log deploy/stock -n shop --level warning
```

With `rbac:debug`, the proxy writes which policy refused a request. The second command sets the level back.

### Table of signs

| Sign | Flag | Likely cause | Check |
|---|---|---|---|
| 503 at once, always | `UH` | no ready pod, or subset without pods | `proxy-config endpoint` |
| 503 at once, always | `NC` | the route names a subset that does not exist | `DestinationRule`, `analyze` |
| 503, `connection failure`, TLS in the text | `UF` | TLS modes do not agree | `DestinationRule` with `tls`, `PeerAuthentication` |
| 503 only at peaks | `UO` | connection limits | `connectionPool` |
| 503 rarely, under load | `UC` | program closes idle connections too early | its keepalive time |
| 504 | `UT` | timeout of the route | duration in the log, `timeout` |
| 403 `RBAC: access denied` | none | authorization policy | `rbac:debug` |
| 401 | none | invalid token | issuer, keys, clock |
| 404 from envoy | `NR` | no route for host or path | host name, gateway |
| `connection reset` without a proxy | none | target demands mTLS | bring the caller into the mesh |

### Three frequent cases

**The rare 503 with `UC`.** The proxy keeps connections to the program open and uses them again. If the program closes an idle connection after 5 seconds, it can happen at the same moment when the proxy sends a request. Set the keepalive time of the program longer than the idle time that the proxy uses, for example longer than an hour, or limit `idleTimeout` in the `connectionPool` to a value that is shorter than that of the program.

**The program listens on the wrong address.** Some programs listen only on `127.0.0.1` or only on the address of the pod. Since version 1.10, the proxy passes on the traffic to the real address of the pod. A program that listens only on `localhost` can then no longer be reached, as without a mesh. Let it listen on all addresses.

**The protocol is wrongly recognized.** A port with the name `http-data` carries raw TCP. The proxy tries to read HTTP and ends the connection. Correct the name to `tcp-data`.

### Rule out the mesh

A test that decides quickly: go past the mesh. Start a pod without a proxy, or call the program inside of its own pod:

```bash
kubectl -n shop exec deploy/stock -c stock -- \
  wget -qO- http://127.0.0.1:8080/health
kubectl -n shop port-forward deploy/stock 8080:8080
```

If the program does not answer here either, the mesh is innocent. If it does, test the next station: from the pod of the caller by name. This is the method of halving, and the following function shows its decisions:

```python
def suspect(in_own_pod, target_log_has_line, code, flag):
    if not in_own_pod:
        return "the program or its start"
    if target_log_has_line and flag == "-":
        return "the program, for this kind of request"
    if code == 403:
        return "authorization policy at the target"
    return {
        "UH": "readiness, labels or subset",
        "UF": "TLS modes or port",
        "UO": "connection limits at the caller",
        "NR": "route: host, path, gateway",
        "UT": "timeout of the route",
    }.get(flag, "network between the nodes, NetworkPolicy")


print(suspect(False, False, 503, "UF"))
print(suspect(True, True, 500, "-"))
print(suspect(True, False, 503, "UH"))
print(suspect(True, True, 403, ""))
```

Output:
```text
the program or its start
the program, for this kind of request
readiness, labels or subset
authorization policy at the target
```

### When you must act fast

If you suspect the mesh during an outage, there are small steps back, from harmless to hard: delete the newest rule (`git revert`), set the mTLS mode of the namespace to `PERMISSIVE`, or remove the label and restart a **single** Deployment without a proxy. The last step fails for callers if others demand mTLS from it, so think before you do it. Do not uninstall Istio as a whole in an outage.

For help from others, `istioctl bug-report` collects the state and logs into one archive. Check what is inside before you share it.

### Exercise

`checkout` calls `stock` and gets 503. The log of the caller shows `503 UH`. `kubectl get pods` shows three pods of `stock`, all `2/2 Running`. `kubectl get endpointslices` lists all three. The `VirtualService` sends 100 percent to the subset `v3`. What is your next command, and what do you expect?

### Solution

`istioctl proxy-config endpoint deploy/checkout -n shop --cluster "outbound|8080|v3|stock.shop.svc.cluster.local"`. I expect an empty list, or pods with the state of a failed outlier check. If it is empty, no pod carries the label `version: v3`: the Service finds the pods, since it asks only for `app: stock`, but the subset does not. `kubectl get pods --show-labels` confirms it. If the pods are listed but `UNHEALTHY`, outlier detection has removed them, and I look for the errors that led to it.

### Key points

- First find out whether the target program answered or the proxy.
- The response flag at the caller is the shortest way to the cause.
- `rbac:debug` shows which policy refused a request.
- Go past the mesh for a test, and halve the way until the faulty part is found.

### Questions

Question: A call in the mesh fails with 503. What are your first three steps?
Answer: I look into the access log of the calling proxy for the response flag, and into that of the target to see whether the request arrived. Then istioctl analyze and proxy-status. The flag decides the direction: missing pods, limits, TLS or timeout.

Question: You get 403 with RBAC: access denied. How do you find the responsible rule?
Answer: I set the log level rbac of the target's proxy to debug and repeat the request. The log names the policy and the identity of the caller. Often the identity is empty because the caller sends no mTLS, or the path differs in one character.

Question: Rare 503 errors with the flag UC appear under load. What is behind it?
Answer: The program closes idle connections at the same moment when the proxy uses one again. The keepalive time of the program must be longer than the idle time of the proxy, or the proxy must use a shorter one.

Question: How do you prove quickly that the mesh is not the reason?
Answer: I call the program inside its own pod on its port. If the error appears there too, it has nothing to do with Istio. If not, I test the next station, from the calling pod with the service name, and compare.
