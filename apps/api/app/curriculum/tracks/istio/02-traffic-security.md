---
title: Traffic, security and observation
level: intermediate
---

## Routing between versions
Version 2 of the service `stock` is ready. You want your own testers to use it first, then 5 percent of the users, and then everybody. A Kubernetes Service cannot do this. In the mesh, two objects work together: one says **where** a request goes, the other says **which groups of pods** exist.

### Destination: subsets

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata:
  name: stock
  namespace: shop
spec:
  host: stock
  subsets:
    - name: v1
      labels: { version: v1 }
    - name: v2
      labels: { version: v2 }
```

A **subset** is a part of the pods behind a Service, chosen by labels. There are two Deployments, `stock-v1` and `stock-v2`. Both have the label `app: stock`, which the Service selects, and different labels `version`.

### Route: the VirtualService

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata:
  name: stock
  namespace: shop
spec:
  hosts: ["stock"]
  http:
    - match:
        - headers:
            x-tester: { exact: "yes" }
      route:
        - destination: { host: stock, subset: v2 }
    - route:
        - destination: { host: stock, subset: v1 }
          weight: 95
        - destination: { host: stock, subset: v2 }
          weight: 5
```

The rules under `http` are checked **from top to bottom, and the first that fits is used**. So special cases come first, and the general rule without `match` comes last. In one `match` entry, all conditions must be true. Several entries in the list mean "or".

The rules are carried out by the proxy of the **caller**. The proxy of `checkout` decides which pod of `stock` it calls. So the caller must be in the mesh, or the rules have no effect for it.

This program does what the proxy does, with a counter instead of a random number:

```python
rules = [
    {"match": {"x-tester": "yes"}, "route": [("v2", 100)]},
    {"match": {}, "route": [("v1", 95), ("v2", 5)]},
]


def pick(headers, number):
    for rule in rules:
        if all(headers.get(k) == v for k, v in rule["match"].items()):
            position = number % 100
            for subset, weight in rule["route"]:
                if position < weight:
                    return subset
                position -= weight


counts = {"v1": 0, "v2": 0}
for number in range(1000):
    counts[pick({}, number)] += 1
print(counts)
print("tester:", pick({"x-tester": "yes"}, 0))
```

Output:
```text
{'v1': 950, 'v2': 50}
tester: v2
```

The share is counted by requests, not by users. The same person can get version 1 and then version 2. If this disturbs, for example with a changed page, decide by a header or a cookie that your entry sets for a fixed part of the users.

The header `x-tester` must reach the call to `stock`. If the browser sends it to `web`, and `web` calls `stock`, then the **program** `web` must pass it on. The proxy cannot know which outgoing request belongs to which incoming one.

### The same with HTTPRoute

The Gateway API can do this inside of the mesh too. Here each version needs its own Service, and the route is attached to the common one:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: stock
  namespace: shop
spec:
  parentRefs:
    - { group: "", kind: Service, name: stock, port: 8080 }
  rules:
    - backendRefs:
        - { name: stock-v1, port: 8080, weight: 95 }
        - { name: stock-v2, port: 8080, weight: 5 }
```

Do not use both kinds for the same service. It is hard to say then which one counts.

### Order of changes

If a route names a subset that does not exist yet, the proxy answers **503**. So work in this order:

1. Start the pods of the new version.
2. Add the subset to the `DestinationRule`, and wait a few seconds until all proxies know it.
3. Change the `VirtualService`.
4. When you clean up, go backwards: first the route, then the subset, then the pods.

A service without a rule needs nothing. All its pods are used equally.

### Mirroring

With a **mirror**, the new version gets a copy of real requests. Its answers are thrown away, so users notice nothing:

```yaml
http:
  - route:
      - destination: { host: stock, subset: v1 }
    mirror: { host: stock, subset: v2 }
    mirrorPercentage: { value: 10.0 }
```

Use it only for requests that change nothing. A mirrored order would be a second order, if both versions write into the same database.

### Other things a route can do

- `rewrite` changes the path or the host, `redirect` sends another address back.
- `headers` adds or removes headers of requests and answers.
- `fault`, `timeout` and `retries` are the subject of the next lesson.

### Exercise

You have this order in `http`: first a rule with the weights 95 and 5 without `match`, then a rule for `x-tester: yes`. Testers complain that they see the old version nearly always. Explain it. What does a service without a last general rule do with a request that fits nothing?

### Solution

The first rule has no condition, so it fits every request, and the second one is never reached. Put the rule for testers first. If no rule fits, there is no route, and the proxy answers 404. This is why the last rule should be without a condition.

### Key points

- `DestinationRule` defines groups of pods, `VirtualService` decides who goes where.
- Rules are checked from top to bottom, and the first match counts.
- The proxy of the caller carries out the routing.
- Create the subset before the route that uses it, or you get 503.

### Questions

Question: What is the difference between a VirtualService and a DestinationRule?
Answer: The VirtualService chooses the target for a request by host, path, header or weight. The DestinationRule describes the target: its subsets and the settings for the connection, such as load balancing, limits and TLS. First the route is chosen, then the rules of the destination are applied.

Question: How does a canary release with Istio differ from more pods of the new version?
Answer: The share does not depend on the number of pods. One pod can get exactly 5 percent, or both versions can be at full size while the new one gets little. You can also choose certain users by header.

Question: A new subset is used in a route, and users get 503 for some seconds. Why?
Answer: The route arrived at the proxies before the definition of the subset, or the pods of the subset are not ready. Create the pods and the subset first, wait, and then change the route.

Question: What is traffic mirroring good for, and what is its danger?
Answer: It sends copies of real requests to a new version and ignores the answers, so you can test under real load without risk for users. The danger is side effects, such as double writes or emails.

## Timeouts, retries and test failures
The service `stock` needs 30 seconds today instead of 30 milliseconds. All services that call it wait too, their connections fill up, and in the end the start page is down because of the display "3 pieces left". Istio can stop this chain, but wrong settings make it worse.

### Timeouts

```yaml
http:
  - route:
      - destination: { host: stock }
    timeout: 2s
    retries:
      attempts: 2
      perTryTimeout: 800ms
      retryOn: connect-failure,refused-stream,unavailable
```

`timeout` is the limit for the whole request, with all attempts. After it, the caller gets `504`. By default, Istio sets **no** limit for HTTP requests. So a hanging service holds its callers until their own limit.

Which number is right? Look at the measured times of the service: a bit above the value that 99 or 99.9 percent of the requests reach. And consider the whole chain: the outer limit must be longer than the inner one. If the start page waits 3 seconds and `stock` may use 2 seconds, there is a second left for an answer without the stock.

### Retries

A **retry** hides short failures, for example a pod that is just ending. Istio does it already without your help: up to two more attempts for certain connection failures. `attempts: 2` means two attempts **in addition** to the first.

| Value in `retryOn` | Repeat when |
|---|---|
| `connect-failure` | no connection was made |
| `refused-stream` | the server refused before it did any work |
| `reset` | the connection broke, the work may have been done |
| `5xx` | any answer from 500 on, the work may have been done |
| `gateway-error` | 502, 503, 504 |

The first two are always safe, because the server has done nothing yet. The others are safe only if a repeated request does no harm. A repeated `POST /orders` can create a second order. Set retries for reading requests separately from writing ones.

### When retries multiply

A repeats B three times, B repeats C three times, and C repeats the database three times. If the database fails, one click becomes 27 requests, and the database has no chance to recover:

```python
def calls(attempts_by_layer):
    total = 1
    for attempts in attempts_by_layer:
        total *= attempts
    return total


print("one layer repeats: ", calls([3, 1, 1]))
print("each layer repeats:", calls([3, 3, 3]))
print("proxy and library: ", calls([3 * 3, 3 * 3, 3 * 3]))
```

Output:
```text
one layer repeats:  3
each layer repeats: 27
proxy and library:  729
```

The third line is typical after the introduction of a mesh: the program has a library with retries, and now the proxy repeats too. Decide on **one** layer. Repeat near the failure, or at the edge, but not everywhere. And set a small number, at most one or two.

Also check the sum: `attempts` with `perTryTimeout` must fit into `timeout`. With a limit of 2 seconds and 800 milliseconds for each attempt, there is room for two full attempts, and the third is cut off.

Between attempts, Envoy waits a short time with a random part, so that not all callers come back at the same moment.

### Test failures on purpose

How does your shop behave if `stock` is slow? You can find out without changing `stock`:

```yaml
http:
  - match:
      - headers:
          x-chaos: { exact: "stock" }
    fault:
      delay:
        percentage: { value: 100 }
        fixedDelay: 5s
      abort:
        percentage: { value: 10 }
        httpStatus: 503
    route:
      - destination: { host: stock }
  - route:
      - destination: { host: stock }
```

Only requests with the header `x-chaos: stock` are affected, so you can do this even in production with care. The failure is created in the proxy of the caller. The request with `abort` never reaches `stock`.

This finds errors that nobody expects: a library with a fixed limit of 4 seconds, an exception that is not caught, a page that stays empty although only a small box is missing.

> When you test a delay together with a timeout, note that a fault and a timeout or retry on the **same** route do not work together as you may expect. Put the fault on the inner service and watch the timeout of the outer one.

### What the mesh cannot do

A proxy can end the waiting. It cannot decide what to show instead. If `stock` does not answer, the program must have a **fallback**: "Stock is being checked", or the last known value. Timeouts in the mesh do not replace the handling of errors in the program. The program also needs its own time limits for work that is not HTTP, such as database queries.

### Exercise

The start page calls `prices`, and `prices` calls `rates`. The start page has a timeout of 1 second. `prices` calls `rates` with a timeout of 3 seconds and 3 attempts. `rates` hangs. What happens, and which values would be sensible?

### Solution

After 1 second, the start page gives up and shows an error. `prices` goes on for two more seconds with work that nobody needs any more, and repeats it for each new visitor. The load on `rates` grows. Inner limits must be shorter than outer ones: for example 300 milliseconds for each attempt, one repetition, 700 milliseconds in total. Then `prices` still has time to answer with an old rate before the second is over.

### Key points

- There is no HTTP timeout by default. Set one, and make inner limits shorter than outer ones.
- Retry only what is safe to repeat, in one layer, with small numbers.
- `attempts` counts the repetitions after the first try.
- With injected faults, you can test the behavior of callers without changing any code.

### Questions

Question: Why can retries turn a small failure into a large one?
Answer: They add load at the moment when a service is already weak. If several layers repeat, the numbers multiply: three layers with three attempts give 27 calls. So repeat in one layer, few times, with pauses, and combine it with limits.

Question: Which requests may a mesh repeat without asking the developers?
Answer: Those where the connection failed before the server did any work, and reading requests that change nothing. For writing requests, a repetition can do the work twice, unless the service recognizes repeated requests by a key.

Question: How do you choose a timeout?
Answer: From measured times: a bit above the 99th or 99.9th percentile, and shorter than the limit of the caller. A limit that is far too long protects nobody, and one that is too short produces errors under normal load.

Question: How do you test what happens when a dependency is slow?
Answer: With fault injection in a VirtualService: a fixed delay for requests with a certain header. Then I check whether the page still answers within its limit and shows a fallback. The dependency itself is not changed.

## Load balancing, limits and removing bad pods
One of ten pods of `stock` has a broken connection to its database. It is `ready`, answers quickly, and always with an error. One in ten customers sees a failure. Worse, because it answers so fast, a balancer that looks for the least busy pod may send it even more. This lesson shows the tools against it. They are all in the `DestinationRule`.

### Choosing a pod

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata:
  name: stock
  namespace: shop
spec:
  host: stock
  trafficPolicy:
    loadBalancer:
      simple: LEAST_REQUEST
    connectionPool:
      tcp:
        maxConnections: 200
        connectTimeout: 1s
      http:
        http1MaxPendingRequests: 100
        http2MaxRequests: 500
        maxRequestsPerConnection: 1000
    outlierDetection:
      consecutive5xxErrors: 5
      interval: 10s
      baseEjectionTime: 30s
      maxEjectionPercent: 30
```

| Method | Rule |
|---|---|
| `LEAST_REQUEST` | the less busy of a few random pods; the default |
| `ROUND_ROBIN` | one after the other |
| `RANDOM` | by chance |
| `consistentHash` | the same header, cookie or address goes to the same pod |

The proxy chooses for **each request**, not for each connection. So gRPC and HTTP/2, which keep one connection for hours, are divided evenly over the pods. This is one of the strongest everyday reasons for a mesh.

`consistentHash` is good for local caches in the pods. It is not a guarantee: when pods come and go, some keys move to other pods.

### Outlier detection

The proxy counts errors for each pod. After five errors in a row, it takes the pod out of its list for 30 seconds. If the pod fails again, the time grows with each removal.

`maxEjectionPercent` is the safety net. If the database of all pods is broken, every pod returns errors. Without a limit, most pods would be removed, and the rest would be crushed by the full load. This simulation shows ten pods with one that is broken:

```python
def run(broken, pods=10, limit_percent=30, rounds=30, trigger=5):
    errors_in_row = [0] * pods
    removed, failed = set(), 0
    for number in range(rounds * pods):
        active = [p for p in range(pods) if p not in removed]
        pod = active[number % len(active)]
        if pod in broken:
            failed += 1
            errors_in_row[pod] += 1
            may_remove = (len(removed) + 1) * 100 <= limit_percent * pods
            if errors_in_row[pod] >= trigger and may_remove:
                removed.add(pod)
        else:
            errors_in_row[pod] = 0
    return f"{len(removed)} removed, {failed} of {rounds * pods} requests failed"


print("one bad pod: ", run({3}))
print("all bad:     ", run(set(range(10))))
print("no detection:", run({3}, limit_percent=0))
```

Output:
```text
one bad pod:  1 removed, 5 of 300 requests failed
all bad:      3 removed, 300 of 300 requests failed
no detection: 0 removed, 30 of 300 requests failed
```

With one bad pod, only five customers notice it instead of thirty. When everything is broken, the detection cannot help, but thanks to the limit it does no harm either.

Every proxy counts for itself. With 20 callers, the bad pod can produce up to 20 times five errors until all have removed it. With few requests for each caller, it may never reach five in a row. And for small numbers of pods, check whether the percentage allows even one removal.

Outlier detection does not replace the readiness probe. The probe asks from the inside "am I well?" and works for all callers. The detection sees the real answers.

### Limits for connections

`connectionPool` protects the called service. If more than 100 requests wait or more than 500 run at the same time, the proxy refuses further ones at once with `503`. This is a **circuit breaker** in the sense of Istio: better a quick no than a long wait. In the access log, such requests have the flag `UO`, for upstream overflow.

Set the numbers from measurements, a good deal above the usual peak. Values that are too small are a frequent reason for mysterious 503 errors after "we have added a circuit breaker". The limit again counts for each calling proxy, not for all together.

### Staying near

If your cluster has several zones, calls to another zone take longer and may cost money. With outlier detection switched on, Istio can prefer pods in the same zone and go to others only if too few are healthy there:

```yaml
trafficPolicy:
  loadBalancer:
    localityLbSetting:
      enabled: true
      failover:
        - from: eu-west
          to: eu-central
  outlierDetection:
    consecutive5xxErrors: 5
```

Attention: if 80 percent of the callers are in zone A, but the pods are spread equally, the pods in zone A get too much work. Scale each zone for itself.

### Exercise

A service has 3 pods. The rule says `maxEjectionPercent: 10`. One pod is broken. A colleague expects that it is removed after five errors. Think about the arithmetic, and suggest a value.

### Solution

10 percent of 3 pods is 0.3 of a pod. Depending on how the proxy rounds, the removal may be refused or a single pod may still be allowed, so nobody should rely on it. For three pods, a value of 34 or 50 states clearly that one pod may be removed. Then two pods must be able to carry the full load. If they cannot, a removal makes things worse, and you need four pods.

### Key points

- The proxy balances each request, which also helps with gRPC.
- Outlier detection removes pods that fail in a row, and `maxEjectionPercent` prevents that too many go.
- Connection limits refuse at once with 503 and the flag `UO`.
- All counters exist separately in each calling proxy.

### Questions

Question: After scaling a gRPC service, the new pods get no traffic. How does Istio help?
Answer: Kubernetes balances connections, and gRPC keeps one open for a long time. The proxy understands HTTP/2 and sends each request to one of the pods, so new pods get work as soon as they are ready.

Question: What does outlier detection do, and how is it different from a readiness probe?
Answer: The calling proxy counts failed answers of each pod and leaves out a pod after several errors in a row. The probe is asked by Kubernetes, and a failure removes the pod for everybody. The detection finds pods that call themselves healthy but give errors.

Question: Why should maxEjectionPercent not be 100?
Answer: If the cause is shared, for example a slow database, all pods give errors. If all or nearly all are removed, the rest gets the complete load and fails too. The limit keeps enough pods in use.

Question: Since a circuit breaker was added, callers get 503 at the busiest time, and the service itself is bored. What is the reason?
Answer: The limits in connectionPool are too small. The proxy refuses the requests itself, and the log shows the flag UO. Measure the real peak for each caller and set the limits clearly above it.

## Mutual TLS and the identity of a service
Inside of a cluster, many teams trust the network. But whoever breaks into one pod can listen and can call every service. The payment service sees only an address and has no idea who is calling. **Mutual TLS** gives both sides a proof of identity and encrypts the way.

### Normal and mutual TLS

With normal TLS, only the server shows a certificate. Your browser checks the bank, but the bank does not check the browser. With **mutual TLS**, short mTLS, both show one. After that, each side knows who the other is, and nobody in between can read or change anything.

### Identity in Istio

Each pod has a Kubernetes service account. Istio makes an identity from it:

```text
spiffe://cluster.local/ns/shop/sa/checkout
```

It consists of the trust domain, the namespace and the service account. `istiod` signs a certificate with this name for each proxy. By default it is valid for 24 hours and is replaced in time, without a restart. The private key is created in the pod and never leaves it.

From this follows a rule: give **each service its own service account**. If all use `default`, all have the same identity, and no rule can tell them apart.

### Switching it on

Two sides must agree. The **sending** proxy uses mTLS automatically when the target has a proxy. This is called auto mTLS, and you need not do anything. The **receiving** side decides what it accepts, with a `PeerAuthentication`:

| Mode | Accepts |
|---|---|
| `PERMISSIVE` | both encrypted and plain traffic; the default |
| `STRICT` | only mTLS |
| `DISABLE` | only plain traffic |

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default
  namespace: istio-system
spec:
  mtls:
    mode: STRICT
```

In the namespace of the installation (`istio-system`), the rule counts for the whole mesh. In another namespace, it counts there. With a `selector`, it counts for certain pods. The narrowest one wins.

The default is a compromise for the introduction: services inside of the mesh talk encrypted, and callers without a proxy still work. It also means that an attacker without a certificate can connect. So `PERMISSIVE` is a stage and not the goal.

### Moving to STRICT without an outage

1. Bring all callers into the mesh.
2. Find out who still sends plain traffic. The metric `istio_requests_total` has the label `connection_security_policy`. Its value is `mutual_tls` or `none`, as reported by the receiving side.
3. Set `STRICT` for one namespace, watch, and go on with the next.
4. At the end, set it for the whole mesh.

This small evaluation shows step 2:

```python
samples = [
    ("checkout", "payment", "mutual_tls", 9200),
    ("admin", "payment", "mutual_tls", 310),
    ("unknown", "payment", "none", 24),
    ("checkout", "stock", "mutual_tls", 15000),
]


def blockers(service):
    return [(src, n) for src, dst, policy, n in samples
            if dst == service and policy != "mutual_tls"]


for service in ("payment", "stock"):
    found = blockers(service)
    print(service, "ready for STRICT" if not found else f"wait: {found}")
```

Output:
```text
payment wait: [('unknown', 24)]
stock ready for STRICT
```

`unknown` means that the caller has no identity. Typical cases are a monitoring system without a proxy, a cron job in an old namespace, or a load balancer that calls the pod directly.

### Exceptions

If a single port must stay open for plain traffic, for example for metrics, set it for this port:

```yaml
spec:
  selector:
    matchLabels: { app: payment }
  mtls: { mode: STRICT }
  portLevelMtls:
    "9090": { mode: PERMISSIVE }
```

`portLevelMtls` uses the port of the **pod**, not of the Service. The health checks of the kubelet need no exception. Istio redirects HTTP checks to its agent in the pod, which passes them on.

### Typical errors

| Sign | Cause |
|---|---|
| `connection reset by peer` from a pod without a proxy | target is `STRICT` |
| 503 with `upstream connect error ... TLS` | a `DestinationRule` with `tls: { mode: DISABLE }` or another wrong mode |
| works in the mesh, not from outside | caller goes past the gateway |

A `DestinationRule` that sets `tls` switches off the automatic choice for this target. The mode for the mesh would be `ISTIO_MUTUAL`. Usually it is best to write nothing at all.

```bash
istioctl x describe pod payment-6d4cf56db-7hj2k -n shop
istioctl proxy-config secret deploy/payment -n shop
```

The first command says which rules count for a pod. The second shows the certificate with its end date.

### The authority behind it

`istiod` creates its own authority during the installation. For several clusters, or if your company has one, give Istio an intermediate certificate from your own root (a Secret named `cacerts`), or connect cert-manager. Plan this at the beginning. A later change of the root needs a phase in which both are trusted.

### Exercise

After `STRICT` in the namespace `shop`, the dashboard of an old monitoring system without a proxy is empty. It collects from port 9090 of all pods. Give two solutions and judge them.

### Solution

First: `portLevelMtls` with `PERMISSIVE` for port 9090. This is quick, and only this port accepts plain traffic. The metrics can then be read by everyone in the network, so add a NetworkPolicy. Second: bring the monitoring system into the mesh or give it a certificate. This is cleaner, because then all traffic has an identity, but it means more work. Setting the whole namespace back to `PERMISSIVE` would be the wrong solution, since it opens all ports.

### Key points

- mTLS encrypts and proves the identity of both sides.
- The identity comes from the namespace and the service account, so each service needs its own.
- `PERMISSIVE` is the default and only a stage. The goal is `STRICT`.
- Check the metrics for plain traffic before you change the mode.

### Questions

Question: What is mutual TLS, and what do you get beyond encryption?
Answer: Both sides show a certificate. So each knows who the other is. In Istio, this is the service account of the workload. On this identity you can build rules about who may call whom.

Question: What does the mode PERMISSIVE mean, and why should it not stay?
Answer: The proxy accepts encrypted and plain traffic. This allows an introduction step by step. But an attacker without a certificate can still connect, and plain requests have no identity, so it should become STRICT when all callers are in the mesh.

Question: How do the certificates get to the proxies, and who renews them?
Answer: The agent in the pod creates a key and sends a signing request with the token of its service account to istiod. istiod checks the token and signs. The certificate is valid for a day by default, and the agent renews it in time without a restart.

Question: After switching to STRICT, a caller gets connection reset by peer. What is the likely cause?
Answer: The caller has no proxy and sends plain traffic, for example because its namespace is not labeled or the pod was not restarted. Bring it into the mesh or allow plain traffic for exactly one port.

## Who may call whom: authorization policies
All traffic is encrypted, and every service has an identity. But the blog can still call `POST /refunds` of the payment service. A certificate only says **who** somebody is. The `AuthorizationPolicy` says what this identity **may do**.

### A first rule

```yaml
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: payment
  namespace: shop
spec:
  selector:
    matchLabels: { app: payment }
  action: ALLOW
  rules:
    - from:
        - source:
            principals: ["cluster.local/ns/shop/sa/checkout"]
      to:
        - operation:
            methods: ["POST"]
            paths: ["/payments", "/payments/*"]
```

It says: pods with `app: payment` accept only `POST` to these paths, and only from the identity `checkout`. The rule is checked by the proxy of the **called** service. Everybody else gets `403` with the text `RBAC: access denied`.

In a rule, `from`, `to` and `when` are connected with "and". Several entries in the list `rules` are connected with "or".

### The order of the decision

1. Does a policy with `CUSTOM` refuse (an external service was asked)? Then no.
2. Does a policy with `DENY` fit? Then no.
3. Is there **no** `ALLOW` policy for this pod? Then yes.
4. Does an `ALLOW` policy fit? Then yes.
5. Otherwise no.

Step 3 and 5 together surprise many people. Without any policy, everything is allowed. With the first `ALLOW` policy, everything that does not fit is refused, also requests that nobody thought of, such as those of the monitoring system.

```python
def decide(policies, request):
    def fits(policy):
        return all(request.get(k) in v for k, v in policy["rule"].items())

    if any(p["action"] == "DENY" and fits(p) for p in policies):
        return "403 (deny)"
    allow = [p for p in policies if p["action"] == "ALLOW"]
    if not allow or any(fits(p) for p in allow):
        return "200"
    return "403 (no allow fits)"


checkout = {"from": "checkout", "method": "POST"}
blog = {"from": "blog", "method": "GET"}
policies = []
print("no policy:   ", decide(policies, blog))
policies.append({"action": "ALLOW", "rule": {"from": ["checkout"]}})
print("allow added: ", decide(policies, blog), "|", decide(policies, checkout))
policies.append({"action": "DENY", "rule": {"method": ["POST"]}})
print("deny added:  ", decide(policies, checkout))
```

Output:
```text
no policy:    200
allow added:  403 (no allow fits) | 200
deny added:   403 (deny)
```

### Refuse everything first

The safest base is a policy that allows nothing, in each namespace:

```yaml
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: allow-nothing
  namespace: shop
spec: {}
```

An empty `spec` is an `ALLOW` policy without rules, so nothing fits. After that, each team adds what it needs. Note the similar form `rules: [{}]`, with one empty rule. It fits **everything**. One character more turns "nothing" into "all".

### Users with tokens

For people, the identity is often in a **JWT**, a signed token in the header `Authorization`. Two objects belong together:

```yaml
apiVersion: security.istio.io/v1
kind: RequestAuthentication
metadata:
  name: api-jwt
  namespace: shop
spec:
  selector:
    matchLabels: { app: api }
  jwtRules:
    - issuer: https://login.example.com
      jwksUri: https://login.example.com/keys
---
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: api-needs-user
  namespace: shop
spec:
  selector:
    matchLabels: { app: api }
  action: ALLOW
  rules:
    - from:
        - source:
            requestPrincipals: ["https://login.example.com/*"]
      when:
        - key: request.auth.claims[role]
          values: ["editor", "admin"]
```

`RequestAuthentication` alone checks only tokens that **are there**. A wrong one gives `401`. A request **without** a token passes. Only the second object demands one. Forgetting it is the most famous security hole in this area.

### Traps

- **HTTP fields on a TCP port.** For a port without HTTP, the proxy knows no methods and paths. A rule with `methods` then does not work as intended. Check the name of the port.
- **Paths.** `/admin` and `/admin/` are different. Prefer `ALLOW` with the exact list over `DENY` with a pattern, because a forgotten spelling is then refused and not let through.
- **Identities need mTLS.** With plain traffic, `principals` is empty, and the rule never fits.
- **At the gateway**, the caller is the browser. Use tokens or addresses there. For the service behind it, the caller is the gateway with its own identity.
- **Order of introduction.** Apply the rules with the annotation `istio.io/dry-run: "true"` first. The proxy then writes to the log and the metrics what it would have done, and changes nothing.

### More than one lock

The rules are carried out by a proxy in the same pod. Whoever controls the called pod completely can go around its proxy. So keep NetworkPolicies as a second layer: they work in the kernel of the node and do not depend on Istio. And the program itself must still check whether **this user** may see **this order**. The mesh does not know who owns which order.

### Exercise

The service `reports` may be read by everybody in the namespace `shop` (`GET`). Only `finance` in the namespace `office` may use `DELETE`. Write the rules. What happens to a `GET` from the namespace `test`?

### Solution

```yaml
spec:
  selector:
    matchLabels: { app: reports }
  action: ALLOW
  rules:
    - from: [{ source: { namespaces: ["shop"] } }]
      to: [{ operation: { methods: ["GET"] } }]
    - from:
        - source: { principals: ["cluster.local/ns/office/sa/finance"] }
      to: [{ operation: { methods: ["DELETE"] } }]
```

The `GET` from `test` fits neither rule. Since there is an `ALLOW` policy for these pods, it is refused with 403. `finance` may delete but not read. If it should do both, add `GET` to the second rule.

### Key points

- mTLS says who calls. An `AuthorizationPolicy` says what they may do.
- `DENY` is checked before `ALLOW`. With the first `ALLOW` policy, all other requests are refused.
- `spec: {}` allows nothing, and `rules: [{}]` allows everything.
- `RequestAuthentication` alone lets requests without a token pass.

### Questions

Question: All traffic uses mTLS in STRICT mode. Why do you still need authorization policies?
Answer: mTLS makes sure that only workloads with a valid identity connect. It does not limit what they may call. Without policies, every service in the mesh can use every path of the payment service.

Question: In which order does Istio evaluate policies?
Answer: First CUSTOM, then DENY, then ALLOW. If a DENY fits, the request is refused. If there is no ALLOW policy for the workload, it is allowed. If there is one, at least one must fit.

Question: You add RequestAuthentication, and requests without any token still work. Why?
Answer: This object only validates tokens that are present. To demand a token, you need an AuthorizationPolicy that allows only requests with a request principal.

Question: After the first ALLOW policy for a service, its monitoring stops. Why?
Answer: As soon as an ALLOW policy exists, everything that does not fit is refused. The calls of the monitoring system are not in the rules. Add its identity and path, or leave this port out.

## Traffic that leaves the mesh
The shop calls a payment provider and an old database outside of the cluster. An attacker who has taken over a pod would also like to call something outside: their own server, to send stolen data to it. So you want to know and to control what goes out.

### What happens by default

The proxy knows all services in the cluster. If a program calls an unknown name, the proxy passes the connection on unchanged. The setting for this is `outboundTrafficPolicy`, with the value `ALLOW_ANY`. With `REGISTRY_ONLY`, unknown targets are refused. Then you must announce each one.

```yaml
apiVersion: networking.istio.io/v1
kind: ServiceEntry
metadata:
  name: payment-provider
  namespace: shop
spec:
  hosts: ["api.payments.example.com"]
  ports:
    - { number: 443, name: tls, protocol: TLS }
  resolution: DNS
  location: MESH_EXTERNAL
  exportTo: ["."]
```

A **ServiceEntry** adds a target to the list of the mesh. Now the proxy knows its name. Metrics carry this name instead of `PassthroughCluster`, and you can set rules, limits and timeouts for it as for an internal service. `exportTo: ["."]` makes it visible only in its own namespace.

In `REGISTRY_ONLY`, a call to an unknown address fails: with plain HTTP you see `502`, and with TLS the connection ends at once. In the metrics, the target is called `BlackHoleCluster`.

### Seeing what is inside

For HTTPS, the proxy sees only the name from the handshake, not the path or the status code. If the program sends plain HTTP to its proxy, and the proxy adds the encryption, Istio sees everything. This is called **TLS origination**:

```yaml
apiVersion: networking.istio.io/v1
kind: ServiceEntry
metadata:
  name: rates
  namespace: shop
spec:
  hosts: ["rates.example.com"]
  ports:
    - { number: 80, name: http, protocol: HTTP, targetPort: 443 }
  resolution: DNS
---
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata:
  name: rates
  namespace: shop
spec:
  host: rates.example.com
  trafficPolicy:
    portLevelSettings:
      - port: { number: 80 }
        tls:
          mode: SIMPLE
          sni: rates.example.com
```

The program calls `http://rates.example.com`. The proxy opens an encrypted connection to port 443. The way from the program to the proxy is inside of the pod. Now retries, timeouts and metrics by status code work.

### An egress gateway

An **egress gateway** is a proxy at the edge for traffic that leaves. All calls to the outside go through a few pods with known addresses. Reasons for it:

- A partner lets in only certain addresses.
- Only certain nodes may have access to the internet.
- There must be one place with logs of all calls to the outside.

It costs an additional station and quite a lot of configuration: a gateway, routes from the sidecar to the gateway and from there to the target. Use it only when one of these reasons really exists.

### What this does not protect against

This is the most important sentence of the lesson: the rules in the sidecar are **not a wall against attackers**. The sidecar shares the pod with the program. Whoever controls the pod can try to go around it, for example with protocols such as UDP that are not redirected, or by running as the user of the proxy. For a real barrier, combine it with something outside of the pod:

| Layer | Prevents |
|---|---|
| `REGISTRY_ONLY` and `ServiceEntry` | mistakes and forgotten dependencies |
| NetworkPolicy: only the egress gateway may leave | going around the sidecar |
| rules at the egress gateway by identity | service A using the partner of service B |
| firewall of the cloud | everything that is not the address of the gateway |

This check over a list of calls finds dependencies that nobody has announced:

```python
allowed = {
    "shop": {"api.payments.example.com", "rates.example.com"},
    "mail": {"smtp.example.com"},
}
calls = [
    ("shop", "api.payments.example.com", 5200),
    ("shop", "files.unknown.example", 3),
    ("mail", "smtp.example.com", 800),
    ("mail", "rates.example.com", 12),
]
for namespace, host, count in calls:
    if host not in allowed.get(namespace, set()):
        print(f"{namespace} -> {host}: {count} calls, not announced")
```

Output:
```text
shop -> files.unknown.example: 3 calls, not announced
mail -> rates.example.com: 12 calls, not announced
```

Use it in this order: watch with `ALLOW_ANY`, collect the names, write the entries, and only then switch to `REGISTRY_ONLY`, namespace by namespace. A `Sidecar` object can set the policy for a single namespace.

### Databases and other TCP targets

For a database outside, use `protocol: TCP` with its port. The proxy then knows only addresses and bytes. If two entries use the same port without different addresses, the proxy cannot tell them apart. Give `addresses` for such targets, or leave the port out of the redirection with the annotation `traffic.sidecar.istio.io/excludeOutboundPorts: "5432"`. After this, the mesh neither sees nor protects this traffic.

### Exercise

After the change to `REGISTRY_ONLY`, the shop cannot reach `https://api.payments.example.com` any more. The ServiceEntry exists in the namespace `platform` with `exportTo: ["."]`. What is wrong? How do you see it?

### Solution

`exportTo: ["."]` limits the entry to the namespace `platform`. The proxies in `shop` do not know it. `istioctl proxy-config cluster deploy/shop -n shop | grep payments` shows nothing. Either create the entry in `shop`, or write `exportTo: ["shop"]`. The second way is good if a platform team manages all targets in one place.

### Key points

- By default, all targets outside are allowed. `REGISTRY_ONLY` demands a `ServiceEntry`.
- For HTTPS, the proxy sees only the name, unless the proxy itself adds the encryption.
- An egress gateway gives fixed addresses and one place for logs.
- Rules in the sidecar prevent mistakes. Against attackers, you need network policies too.

### Questions

Question: What is a ServiceEntry for?
Answer: It makes a target outside of the mesh known. Then metrics have its name, and timeouts, retries and other rules can be applied. With the policy REGISTRY_ONLY, it also permits the call.

Question: Is REGISTRY_ONLY enough to prevent the theft of data?
Answer: No. The rule is carried out in the sidecar, in the same pod as the attacker. It prevents mistakes. For a real barrier, a NetworkPolicy or a firewall must allow only an egress gateway to leave the cluster.

Question: You want to see status codes of calls to an external HTTPS service. How?
Answer: The proxy must see plain HTTP. The program sends HTTP to its proxy, and a DestinationRule lets the proxy open the TLS connection. This is called TLS origination.

Question: When do you need an egress gateway?
Answer: When a partner allows only fixed addresses, when only certain nodes may reach the internet, or when all outgoing calls must be controlled and logged at one place. Otherwise it is only an additional station.

## Metrics, logs and traces from the mesh
Forty services, and one of them is slow. Without a mesh, each team measures in its own way, or not at all. The proxies see every request, so they deliver the same numbers for all services, without a line of code.

### The four golden numbers

| Question | Metric |
|---|---|
| How much traffic? | `istio_requests_total` |
| How many errors? | the same with the label `response_code` |
| How slow? | `istio_request_duration_milliseconds` |
| How large? | `istio_request_bytes`, `istio_response_bytes` |

Prometheus collects them from the proxies. Each metric has labels: `source_workload`, `destination_service`, `response_code`, `response_flags`, `reporter` and more. An example for the share of errors:

```text
sum(rate(istio_requests_total{reporter="destination",
      destination_service_name="stock", response_code=~"5.."}[5m]))
/ sum(rate(istio_requests_total{reporter="destination",
      destination_service_name="stock"}[5m]))
```

### Two reporters

Each request is counted twice: by the proxy of the caller (`reporter="source"`) and by that of the target (`reporter="destination"`). If you forget the label, all numbers are doubled.

The difference is useful. A request that never arrived is known only to the source. If the source reports many 503 and the target none, the problem lies between them: no healthy pod, a limit, or TLS.

### The access log and its flags

Switch the log on with the Telemetry API, for the whole mesh or for one namespace:

```yaml
apiVersion: telemetry.istio.io/v1
kind: Telemetry
metadata:
  name: errors-only
  namespace: shop
spec:
  accessLogging:
    - providers: [{ name: envoy }]
      filter:
        expression: "response.code >= 400"
```

A line contains the code and a **flag** that says why the proxy itself answered:

| Flag | Meaning | Usual cause |
|---|---|---|
| `-` | the answer came from the service | the program itself |
| `UH` | no healthy target | no ready pod, or all removed |
| `UF` | connection to the target failed | wrong port, TLS modes do not agree |
| `UO` | limit reached | `connectionPool` too small |
| `UT` | timeout | target too slow |
| `UC` | the target closed the connection | program closes idle connections early, or crashes |
| `NR` | no route | host or path fits no rule |
| `DC` | the caller closed the connection | caller gave up |

This is the most valuable table for daily work. `503` with `-` is a matter for the developers of the service. `503` with `UH` is one for the platform. This program reads some shortened lines:

```python
meaning = {
    "-": "ask the service team",
    "UH": "no ready pod: look at the Deployment",
    "UO": "limit reached: look at the DestinationRule",
    "UT": "too slow: timeout of the route",
    "NR": "no route: host, path or gateway",
}
log = """POST /orders 503 UO stock
GET /items 503 UH stock
GET /items 500 - stock
GET /report 504 UT reports
GET /old 404 NR -"""
for line in log.splitlines():
    method, path, code, flag, target = line.split()
    print(f"{code} {flag:3}{path:9}{meaning[flag]}")
```

Output:
```text
503 UO /orders  limit reached: look at the DestinationRule
503 UH /items   no ready pod: look at the Deployment
500 -  /items   ask the service team
504 UT /report  too slow: timeout of the route
404 NR /old     no route: host, path or gateway
```

### Traces need your help

A **trace** shows one request on its way through all services, with the time at each one. The proxies create the parts of it, called spans. But to join them, they need an identifier that travels along. When `web` receives a request and then calls `stock`, only the program knows that both belong together. So **the program must copy the headers** from the incoming to the outgoing request:

- `traceparent` and `tracestate` (the common standard)
- or `x-b3-traceid` and its relatives in older systems
- `x-request-id`

Without this, you get many short traces with one hop each. "Tracing works without any change to the code" is therefore not true. Libraries of OpenTelemetry do the copying for you, and they also show what happens inside of the program.

By default, only a small share of the requests is recorded, 1 percent. For a search, raise it for one namespace, not for everything.

### Kiali

**Kiali** is a page for Istio. It draws the services and their connections from the metrics, colors the faulty ones red, shows which connections use mTLS, and checks the configuration. It is excellent for the question "who calls whom?". For alerts, use Prometheus.

### Costs

Each combination of labels is a series of its own in Prometheus. With 200 workloads, each talking to many others, this becomes hundreds of thousands. Reduce it: remove labels that nobody uses with the Telemetry API, keep raw data only for a short time, and store calculated sums for longer. Do not add labels with user numbers or paths.

### What the mesh does not see

It sees requests between the services. It does not see slow functions inside, database queries in detail, the length of a queue, or whether the calculated price is right. The metrics of the mesh are a good first floor. The program needs its own.

### Exercise

The dashboard says that `stock` has 12 percent errors with 503. The developers of `stock` say: "Our log shows no error." The query uses no label `reporter`. How do you find out who is right?

### Solution

Compare both reporters. If `reporter="destination"` shows no 503 and `reporter="source"` shows many, the requests never reach the program, and both sides are right. Then the flag in the access log of a **caller** tells the reason: `UH` for missing pods, `UO` for a limit, `UF` for connection or TLS. The query without the label mixes both views, so the percentage was wrong anyway.

### Key points

- The proxies deliver traffic, errors and times in the same form for all services.
- Always choose a `reporter`, or you count twice.
- The response flag says whether the proxy or the program answered, and why.
- Traces need programs that pass on the headers.

### Questions

Question: Which observability do you get from Istio without changes in the code?
Answer: Metrics for traffic, errors, delay and size for each pair of services, access logs with response flags, and a map of the connections. For complete traces, the programs must pass on the trace headers.

Question: The source proxies report 503 for a service, but the destination proxy reports none. What does this mean?
Answer: The requests did not arrive. The proxy of the caller answered itself, for example because no pod was healthy, a connection limit was reached or TLS failed. The response flag in the caller's log shows which.

Question: What is the difference between 503 with the flag UH and 503 without a flag?
Answer: UH means that the proxy found no healthy target, so the service was not reached. Without a flag, the service itself answered with 503. The first is a matter of pods and configuration, the second of the program.

Question: Your traces consist of single hops. What is missing?
Answer: The services do not pass on the trace headers from the incoming to the outgoing request. The proxies cannot know which requests belong together. An OpenTelemetry library or a few lines of code that copy the headers solve it.
