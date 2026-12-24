---
title: Project, a safe release in the mesh
level: advanced
---

## Project: secure a small shop and release version 2
You bring three services into the mesh, encrypt everything, allow only the needed calls, and release a new version of `stock` step by step. In the middle, version 2 turns out to be faulty, and you go back without anybody losing an order. Everything runs in a practice cluster.

### Step 1: the services

`web` calls `stock`. A third service, `blog`, has nothing to do with the stock. For the practice, a tiny server in Python is enough. It answers with its version and can fail on purpose:

```python
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = os.environ.get("VERSION", "v1")
FAIL_EVERY = int(os.environ.get("FAIL_EVERY", "0"))
count = 0


class Stock(BaseHTTPRequestHandler):
    def do_GET(self):
        global count
        healthy = self.path == "/ready"
        if not healthy:
            count += 1
        broken = not healthy and FAIL_EVERY and count % FAIL_EVERY == 0
        body = f"stock {VERSION}\n".encode()
        self.send_response(500 if broken else 200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Stock).serve_forever()
```

Put it into a ConfigMap: `kubectl -n shop create configmap stock --from-file=app.py`. The path `/ready` always works, so Kubernetes considers the faulty version healthy. This is realistic: many errors are invisible to a probe.

### Step 2: two versions, one Service

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: stock-v1, namespace: shop }
spec:
  replicas: 2
  selector: { matchLabels: { app: stock, version: v1 } }
  template:
    metadata: { labels: { app: stock, version: v1 } }
    spec:
      serviceAccountName: stock
      containers:
        - name: stock
          image: python:3.13-slim
          command: ["python", "/app/app.py"]
          env: [{ name: VERSION, value: v1 }]
          readinessProbe: { httpGet: { path: /ready, port: 8080 } }
          volumeMounts: [{ name: app, mountPath: /app }]
      volumes: [{ name: app, configMap: { name: stock } }]
---
apiVersion: v1
kind: Service
metadata: { name: stock, namespace: shop }
spec:
  selector: { app: stock }
  ports: [{ name: http, port: 8080 }]
```

`stock-v2` is the same with `v2` and additionally `FAIL_EVERY: "4"`. For `web` and `blog`, take the image `curlimages/curl` with the command `sleep infinity`. Create a service account for each: `stock`, `web`, `blog`. Label the namespace with `istio-injection=enabled` **before** you create the pods. Every pod must show `2/2`.

**Do not start `stock-v2` yet.** Without rules, it would get traffic at once, because the Service selects it.

### Step 3: rules before the new version

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: { name: stock, namespace: shop }
spec:
  host: stock
  subsets:
    - { name: v1, labels: { version: v1 } }
    - { name: v2, labels: { version: v2 } }
---
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: { name: stock, namespace: shop }
spec:
  hosts: [stock]
  http:
    - match: [{ headers: { x-tester: { exact: "yes" } } }]
      route: [{ destination: { host: stock, subset: v2 } }]
    - timeout: 2s
      route:
        - { destination: { host: stock, subset: v1 }, weight: 100 }
        - { destination: { host: stock, subset: v2 }, weight: 0 }
```

Now start `stock-v2`. It gets no request, except from testers:

```bash
kubectl -n shop exec deploy/web -c web -- \
  curl -s -H "x-tester: yes" http://stock:8080/items
```

### Step 4: encryption and permissions

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata: { name: default, namespace: shop }
spec: { mtls: { mode: STRICT } }
---
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata: { name: allow-nothing, namespace: shop }
spec: {}
---
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata: { name: stock, namespace: shop }
spec:
  selector: { matchLabels: { app: stock } }
  action: ALLOW
  rules:
    - from:
        - source: { principals: ["cluster.local/ns/shop/sa/web"] }
      to: [{ operation: { methods: ["GET"] } }]
```

Test what must work and what must not:

```bash
kubectl -n shop exec deploy/web -c web -- \
  curl -s -o /dev/null -w "%{http_code}\n" http://stock:8080/items
kubectl -n shop exec deploy/blog -c blog -- \
  curl -s -o /dev/null -w "%{http_code}\n" http://stock:8080/items
kubectl -n shop exec deploy/web -c web -- \
  curl -s -o /dev/null -w "%{http_code}\n" -X DELETE http://stock:8080/items
```

Expected: 200, 403, 403. A pod in a namespace without a proxy gets no HTTP code at all, since the connection is reset.

### Step 5: the release

Change the weights to 90 and 10. Then send 200 requests from `web` and count the codes. What will you see? You can calculate it before:

```python
def simulate(requests, weight_v2, fail_every):
    result = {"v1 200": 0, "v2 200": 0, "v2 500": 0}
    seen_v2 = 0
    for number in range(requests):
        if number % 100 < weight_v2:
            seen_v2 += 1
            key = "v2 500" if seen_v2 % fail_every == 0 else "v2 200"
        else:
            key = "v1 200"
        result[key] += 1
    return result


result = simulate(200, weight_v2=10, fail_every=4)
print(result)
total_errors = result["v2 500"] / 200
errors_v2 = result["v2 500"] / (result["v2 500"] + result["v2 200"])
print(f"errors in total: {total_errors:.1%}, in version 2: {errors_v2:.0%}")
```

Output:
```text
{'v1 200': 180, 'v2 200': 15, 'v2 500': 5}
errors in total: 2.5%, in version 2: 25%
```

This is the lesson for your alerts. The total rate of 2.5 percent looks like a small disturbance. Only the view by version shows that every fourth request to version 2 fails. In Prometheus, divide by the label `destination_version`. The real shares vary a little, because the proxy chooses at random.

### Step 6: back

Set the weights to 100 and 0. Within a second or two, no user reaches version 2 any more. You restarted no pod, and version 1 was always at full size. Then correct `FAIL_EVERY`, release again with 10, 50 and 100 percent, and watch the rate for each version at every step.

In real operation, nobody turns the weights by hand. A tool such as Argo Rollouts or Flagger changes them, asks the metrics and goes back by itself.

### Step 7: clean up in the right order

First the route to 100 percent for `v2`, then remove the subset `v1` from the route, then from the `DestinationRule`, and at the end delete the Deployment `stock-v1`. In the other order, users get 503.

### Exercise

Add retries: two attempts for the status 5xx in the general route. Calculate the error rate that users see with 10 percent for version 2. Why is this result dangerous for your decision?

### Solution

```yaml
retries: { attempts: 2, retryOn: 5xx, perTryTimeout: 500ms }
```

About 2.5 percent of the first attempts fail. The repeated request stays with the version that the route has chosen. With this server, the request after a failed one succeeds, so almost no user sees an error. With an error that happens by chance in one of four cases, three attempts would still fail only in about 1.6 percent of the requests to version 2. This is pleasant, but the total rate now says that version 2 is fine. The metrics of the **target** still show the 25 percent. So judge a new version with the reporter `destination`, or with a retry condition that does not cover 5xx.

### Key points

- Create the rules first, and start the new version afterwards.
- Test forbidden calls as well as allowed ones.
- Judge errors for each version. The total rate hides a bad canary.
- Changing the weights back is quicker than any new deployment.

### Questions

Question: Describe a canary release with Istio from the beginning to the end.
Answer: Subsets for both versions, a route with 100 percent to the old one, then the new pods start without traffic. Testers reach them with a header. Then the share grows, for example 5, 25, 50 and 100 percent, and at each step I compare errors and times for each version. If it is worse, I set the share to 0. At the end, I remove the old subset and pods.

Question: Why must the DestinationRule and the route exist before the pods of version 2 start?
Answer: The Kubernetes Service selects all pods with its label. Without a route by subset, the new pods get their part of the traffic as soon as they are ready, and the release is not controlled.

Question: During a canary with 10 percent, the total error rate rises from 0.1 to 1 percent. Is this serious?
Answer: Yes, probably. If all additional errors come from the new version, about 9 percent of its requests fail. At 100 percent, all users would have this rate. So I look at the rate for each version and stop.
