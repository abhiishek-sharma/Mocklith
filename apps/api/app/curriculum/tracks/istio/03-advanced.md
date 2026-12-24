---
title: In depth
level: advanced
---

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

### Key points

- If the cause is shared, such as a slow database, all Pods return errors.

### Questions

Question: Outlier detection removes failing Pods. Why should you limit the share that can be removed?
Answer: If the cause is shared, such as a slow database, all Pods return errors. Without a limit, most would be removed, and the few that remain would get all traffic and fail as well.

## Sidecars or ambient mode
A sidecar in each Pod uses memory and CPU many times over, and updating the proxy means restarting your Pods. Istio's ambient mode works without sidecars. A shared proxy on each node, called ztunnel, handles encryption, identity and simple network rules. If you need rules that look into HTTP, such as weights, retries or access by path, you add a waypoint proxy for a namespace or service. So you pay for the heavier part only where you use it. The trade is a wider effect of a failure: a problem in the node proxy touches all mesh Pods on that node. A common mistake is to write an HTTP rule without a waypoint. The node proxy cannot read HTTP, so the rule does not work as intended.

```bash
kubectl label namespace shop istio.io/dataplane-mode=ambient
istioctl waypoint apply --namespace shop --enroll-namespace
```

### Key points

- The node proxy is enough for encryption, identity and rules about who may connect.

### Questions

Question: In ambient mode, when do you need a waypoint proxy and when is the node proxy enough?
Answer: The node proxy is enough for encryption, identity and rules about who may connect. You need a waypoint when rules must understand HTTP, such as traffic weights, retries or access by path and method.
