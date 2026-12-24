---
title: Reaching your applications
level: basic
---

## Services and endpoints
Your three pods run, and each has an IP address. But which one should a client use? Pods come and go, and with every update all addresses change. Clients need something that stays the same. That is a **Service**: one name and one virtual address for a changing group of pods.

### The manifest

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop
spec:
  selector:
    app: shop
  ports:
    - name: http
      port: 80
      targetPort: 8080
```

- `selector` picks the pods by label, wherever they run.
- `port` is the port of the Service, which clients use.
- `targetPort` is the port of the container. It may also be the name of a container port, such as `http`.

Any pod in the namespace can now call `http://shop`. The connection goes to one of the pods, on port 8080.

### What stands behind it

The Service gets a **cluster IP**, for example `10.96.14.7`. This address does not belong to any network card, and you usually cannot ping it. On every node, `kube-proxy` writes rules into the kernel: "a connection to 10.96.14.7, port 80, goes to one of these pod addresses". The choice is made per **connection**, more or less at random. No process stands in the middle, so a Service costs almost no time.

The list of pod addresses is kept in objects called **EndpointSlices**. A controller watches the pods and the selector and updates the list. Only pods that are **ready** are used.

```bash
kubectl get service shop
kubectl get endpointslices -l kubernetes.io/service-name=shop
kubectl describe service shop
```

```text
Name:              shop
Selector:          app=shop
Type:              ClusterIP
IP:                10.96.14.7
Port:              http  80/TCP
TargetPort:        8080/TCP
Endpoints:         10.244.1.8:8080,10.244.2.5:8080,10.244.2.9:8080
```

(Shortened.) The line `Endpoints` is the most important one when something does not work. If it is empty, the Service has nobody to send traffic to.

### An empty list of endpoints

There are only a few reasons, so check them in this order:

1. **The labels do not match.** Compare `kubectl get service shop -o jsonpath='{.spec.selector}'` with `kubectl get pods --show-labels`. A typing error is enough.
2. **The pods are not ready.** `kubectl get pods` shows `0/1` in the column `READY`.
3. **Another namespace.** A Service finds only pods in its own namespace.

If the list is filled but the connection is refused, the `targetPort` is wrong, or the program listens only on `127.0.0.1`.

### Balancing per connection

The choice happens when a connection opens. A client that keeps one connection open for hours, as with HTTP/2, gRPC or database pools, always talks to the same pod. If you then scale from 2 to 10 pods, the new ones stay idle. Solutions are clients that balance by themselves, a proxy that understands HTTP and balances single requests, or simply closing connections after some time.

If a client should always reach the same pod, set `sessionAffinity: ClientIP`. It works by the address of the client, and so poorly behind proxies, where many users share one address. It is better when the application does not need this.

### Services without a selector

A Service can also stand for something outside of the cluster. Leave out the selector and create an EndpointSlice yourself with the address of, for example, an old database server. The applications use the name `db`, and when the database moves into the cluster, only the Service changes.

### Several ports and names

A Service can have several ports, and then each needs a name:

```yaml
spec:
  selector: { app: shop }
  ports:
    - { name: http, port: 80, targetPort: http }
    - { name: metrics, port: 9090, targetPort: metrics }
```

If `targetPort` uses names, you can change the port number in the pod without touching the Service.

### Exercise

`kubectl get pods --show-labels` shows `shop-7d9c5-x 1/1 Running app=shop,tier=web`. The Service has the selector `app: shop, tier: frontend`, `port: 80` and `targetPort: 80`. The container listens on 8080. Requests time out or are refused. Name both errors and the order in which you find them.

### Solution

First, `kubectl describe service shop` shows no endpoints. The selector demands `tier=frontend`, but the pod has `tier=web`. All labels in the selector must match. After this fix the endpoints appear, but with port 80, and connections are refused, because nothing listens there. `targetPort` must be 8080. `kubectl port-forward pod/shop-7d9c5-x 8080:8080` is a good test in between: it shows that the pod itself works.

### Key points

- A Service gives a changing group of pods one stable name and address.
- It finds pods by labels, and only ready pods receive traffic.
- An empty list of endpoints means wrong labels, pods that are not ready, or another namespace.
- The balancing is per connection, not per request.

### Questions

Question: Why do you need a Service when pods already have IP addresses?
Answer: The addresses of pods change with every replacement, and there are several of them. A Service has a stable name and virtual address and spreads connections over all ready pods that match its selector.

Question: What is the difference between port and targetPort?
Answer: port is the port on which the Service is reached. targetPort is the port of the container to which the traffic goes. They can differ, for example 80 for the Service and 8080 in the container.

Question: A Service has no endpoints. What do you check?
Answer: Whether the selector matches the labels of the pods exactly, whether the pods are ready, and whether Service and pods are in the same namespace. kubectl describe service and kubectl get pods --show-labels answer this quickly.

Question: After scaling a gRPC service from 2 to 8 pods, the new pods get no traffic. Why?
Answer: A Service balances when a connection is opened. gRPC keeps one long HTTP/2 connection and sends all requests through it, so existing clients stay with the old pods. Use balancing in the client, a proxy or mesh that balances requests, or limit the age of connections.

## Service types from ClusterIP to LoadBalancer
Some services are only for other pods. Others must be reached from the internet. The field `type` of a Service decides how far its address reaches. Each type builds on the one before.

### The types

| Type | Reachable from | Typical use |
|---|---|---|
| `ClusterIP` | inside the cluster | the default, for everything internal |
| `NodePort` | every node, on a high port | tests, or behind your own load balancer |
| `LoadBalancer` | outside, through an external load balancer | one public entry |
| `ExternalName` | only a name in DNS that points elsewhere | an alias for an external service |

### NodePort

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop
spec:
  type: NodePort
  selector: { app: shop }
  ports:
    - port: 80
      targetPort: 8080
      nodePort: 30080
```

Now port 30080 is open on **every** node, even on those without a pod of this application. The node passes the connection on. The port must be between 30000 and 32767. If you leave it out, Kubernetes picks one. For real users this is awkward: the port is odd, and clients would need the addresses of the nodes.

### LoadBalancer

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop
spec:
  type: LoadBalancer
  selector: { app: shop }
  ports:
    - port: 443
      targetPort: 8443
```

Kubernetes itself has no load balancer. It asks the environment for one. In a cloud, a controller of the provider creates a load balancer and writes its address into the Service. You see it in the column `EXTERNAL-IP`. In a cluster without such a controller, for example a plain one on your own machines, the column stays at `<pending>` forever. There you install a program such as MetalLB. On a laptop, minikube offers `minikube tunnel`, and for kind there is a separate tool.

Each Service of this type usually creates one paid load balancer with its own address. With twenty services, this gets expensive. Then you use one entry for HTTP that distributes by host name and path: an Ingress or a Gateway, which come in later lessons.

Many settings of the provider, such as "internal only", are made through annotations. They differ from provider to provider.

### The address of the client

With `NodePort` and `LoadBalancer`, a connection may arrive at a node that has no pod of the Service. The node then sends it on to another node and replaces the address of the client by its own. The application sees the address of a node and not that of the user.

```yaml
spec:
  type: LoadBalancer
  externalTrafficPolicy: Local
```

With `Local`, a node only serves its own pods, and the address of the client is kept. The load balancer checks which nodes have a pod and uses only those. The price: if one node has one pod and another has three, each node may still get the same share, so the load per pod is uneven. The default is `Cluster`.

### Headless services

Sometimes a client wants to know all pods and not one address, for example a database driver that connects to each member. For this, set `clusterIP: None`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: db
spec:
  clusterIP: None
  selector: { app: db }
  ports:
    - port: 5432
```

There is no virtual address and no balancing. A DNS query for `db` returns the addresses of all ready pods. Together with a StatefulSet, each pod even gets its own name. This is called a **headless** service.

### ExternalName

```yaml
apiVersion: v1
kind: Service
metadata:
  name: billing
spec:
  type: ExternalName
  externalName: billing.example.com
```

A query for `billing` gets the answer "look at billing.example.com". No traffic passes through Kubernetes. With HTTPS this often fails, because the client asks for the name `billing`, which does not fit the certificate of the server.

### Reaching a service while you develop

```bash
kubectl port-forward service/shop 8080:80
kubectl run tmp --rm -it --image=curlimages/curl:8.15.0 --restart=Never -- \
  curl -s http://shop
```

The first opens a tunnel to one pod behind the Service. It goes through the API server and does not test the Service itself, since kubectl chooses a pod once and connects to it directly. The second tests the real way from inside the cluster.

### Exercise

Choose the type for each: a PostgreSQL that only the API uses; a public website in the cloud, the only one in the cluster; twelve public APIs under one domain; a Cassandra whose clients must connect to every node.

### Solution

PostgreSQL: `ClusterIP`, since nobody outside needs it. The single website: `LoadBalancer` is simple and enough. Twelve APIs: `ClusterIP` for each and one Ingress or Gateway in front, so there is only one load balancer. Cassandra: a headless service, because its clients manage the list of members themselves.

### Key points

- `ClusterIP` is internal, `NodePort` opens a high port on all nodes, `LoadBalancer` asks the environment for an external address.
- `EXTERNAL-IP <pending>` means that no controller provides load balancers.
- `externalTrafficPolicy: Local` keeps the address of the client.
- A headless service returns the addresses of all pods and does not balance.

### Questions

Question: Explain the difference between ClusterIP, NodePort and LoadBalancer.
Answer: ClusterIP gives a virtual address that works only in the cluster. NodePort also opens the same high port on every node. LoadBalancer in addition asks the cloud or another controller for an external load balancer that sends traffic to the cluster.

Question: A Service of type LoadBalancer shows EXTERNAL-IP pending for an hour. Why?
Answer: Nothing in the cluster fulfills the request. On your own machines there is no cloud controller, so you need something like MetalLB. In a cloud, the controller may lack rights or a limit was reached, which the events of the Service show.

Question: When do you use a headless service?
Answer: When clients must know the single pods, as with databases and queues that have members with different roles. DNS then returns the addresses of all pods, and with a StatefulSet each pod has a stable name. Kubernetes does no balancing in this case.

Question: Your application logs only the addresses of nodes and not of the users. What can you do?
Answer: The traffic is forwarded between nodes, and the source address is replaced. Set externalTrafficPolicy to Local, which keeps it. For HTTP behind a proxy, read the header X-Forwarded-For, but only if it was set by a proxy that you trust.

## Names in the cluster: DNS
You wrote `http://shop` in the last lessons, and it worked. Behind this short word is a name system with its own rules. If you know them, you understand why a name works in one namespace and not in another, and why a single lookup sometimes causes ten queries.

### The full name

Every Service gets a DNS name:

```text
shop.staging.svc.cluster.local
|--| |-----| |-| |-----------|
name namespace     domain of the cluster
```

Inside the same namespace, `shop` is enough. From another namespace, write `shop.staging`. The full form always works. The domain is `cluster.local`, unless the administrator chose another one.

The names are answered by **CoreDNS**, which runs as pods in `kube-system` behind a Service named `kube-dns`. The kubelet writes the address of this Service into the file `/etc/resolv.conf` of each pod:

```text
search staging.svc.cluster.local svc.cluster.local cluster.local
nameserver 10.96.0.10
options ndots:5
```

### How a short name becomes a full one

The line `search` lists endings to try. `ndots:5` means: if the name has fewer than five dots, try the endings first, and the name as it stands last.

```python
SEARCH = ["staging.svc.cluster.local", "svc.cluster.local", "cluster.local"]


def queries(name, ndots=5):
    if name.endswith("."):
        return [name]
    with_endings = [f"{name}.{ending}." for ending in SEARCH]
    if name.count(".") >= ndots:
        return [name + ".", *with_endings]
    return [*with_endings, name + "."]


for name in ("shop", "db.data", "api.example.com"):
    print(name)
    for query in queries(name):
        print("   ", query)
```

Output:
```text
shop
    shop.staging.svc.cluster.local.
    shop.svc.cluster.local.
    shop.cluster.local.
    shop.
db.data
    db.data.staging.svc.cluster.local.
    db.data.svc.cluster.local.
    db.data.cluster.local.
    db.data.
api.example.com
    api.example.com.staging.svc.cluster.local.
    api.example.com.svc.cluster.local.
    api.example.com.cluster.local.
    api.example.com.
```

The search stops at the first answer. So `shop` needs one query and `db.data` two. But `api.example.com` needs four, three of which are useless. And usually each is asked twice, for IPv4 and IPv6. A program that calls an external API without keeping connections open can flood the DNS servers.

Ways to improve this: a dot at the end of the name (`api.example.com.`) marks it as complete, or set a smaller `ndots` in the pod:

```yaml
spec:
  dnsConfig:
    options:
      - name: ndots
        value: "2"
```

Best of all, reuse connections, so that few lookups are needed.

### Names of pods

With a normal Service, the answer is the virtual address of the Service. With a headless one, it is the list of pod addresses. The pods of a StatefulSet get names of their own: `db-0.db.staging.svc.cluster.local`, that is pod, service, namespace.

There are also entries for the ports with a name, called SRV records: `_http._tcp.shop.staging.svc.cluster.local`. Few programs use them.

### Testing DNS

```bash
kubectl run tmp --rm -it --image=busybox:1.37 --restart=Never -- \
  nslookup shop.staging.svc.cluster.local
kubectl get pods -n kube-system -l k8s-app=kube-dns
kubectl logs -n kube-system -l k8s-app=kube-dns
kubectl exec shop-7d9c5-x -- cat /etc/resolv.conf
```

| Result | Meaning |
|---|---|
| `NXDOMAIN` | the name does not exist: wrong spelling or namespace |
| a timeout | CoreDNS is not reachable; often a network policy blocks port 53 |
| the name works, the connection does not | not a DNS problem; look at endpoints and ports |

> A program can also cause trouble by itself. If it looks a name up once and keeps the address forever, it does not notice changes. This matters for headless services and external names, less for normal Services, whose address stays the same.

### Old variables

A pod also gets environment variables for every Service that existed when it started, such as `SHOP_SERVICE_HOST`. This is older than DNS and hardly used. It can hurt, though. A Service named `redis` creates a variable `REDIS_PORT` with a value like `tcp://10.96.3.4:6379`, and a program that expects a number there fails. `enableServiceLinks: false` in the pod switches these variables off.

### Exercise

An application in the namespace `web` is configured with `DB_HOST=db`. The Service `db` is in the namespace `data`. The log says `could not translate host name "db" to address`. Give two solutions and say which is better.

### Solution

Either set `DB_HOST=db.data`, which works at once. Or create a Service `db` of the type `ExternalName` in `web` that points to `db.data.svc.cluster.local`. The first is better, because it is honest and simple. The second is useful if the application cannot be changed, or if test and production should use the same name `db` for different targets. A copy of the Service in `web` with the same selector would not work, because a selector finds only pods of its own namespace.

### Key points

- The full name is service, namespace, `svc.cluster.local`, and within a namespace the service name is enough.
- CoreDNS answers, and `/etc/resolv.conf` in the pod lists the endings to try.
- External names cause extra queries because of `ndots:5`.
- NXDOMAIN points to a wrong name or namespace, and a timeout to blocked DNS.

### Questions

Question: How does a pod reach a Service in another namespace?
Answer: With the name service.namespace, for example db.data, or with the full name db.data.svc.cluster.local. The short name alone is searched only in the namespace of the pod.

Question: Why can calls to external names produce a lot of DNS traffic in Kubernetes?
Answer: resolv.conf has ndots 5, so names with fewer than five dots are first tried with all search endings of the cluster. Each external lookup causes several useless queries, often for IPv4 and IPv6. A trailing dot, a smaller ndots or reused connections reduce this.

Question: After you added a default deny network policy, all name lookups in the namespace time out. Why?
Answer: The policy also blocks traffic to CoreDNS in kube-system. Allow egress to the DNS pods on port 53, for UDP and TCP. Every policy that limits egress needs this exception.

## Ingress: one entry for many services
You have twelve web services and one domain. A load balancer for each would be expensive, and you would manage certificates in twelve places. You want one entry that looks at the host name and the path and passes the request on. In Kubernetes, the classic object for this is the **Ingress**.

### Two parts: the rules and the controller

An Ingress is only a set of rules. By itself it does **nothing**. An **ingress controller** must run in the cluster: a proxy that reads these rules from the API and follows them. Well-known proxies such as Traefik, HAProxy, Envoy and NGINX have controllers, and cloud providers offer their own.

```text
internet -> LoadBalancer Service -> ingress controller (pods) -> pods of shop
                                          reads Ingress rules    -> pods of blog
```

So you need one load balancer for the controller, and all other services stay of type `ClusterIP`.

> For years, the most common controller was the community project Ingress NGINX. It was retired in March 2026 and gets no more fixes, not even for security. Do not install it in a new cluster, and plan a move where it still runs. (The controller made by the company behind NGINX is another product.)

### The manifest

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop
spec:
  ingressClassName: traefik
  tls:
    - hosts: [shop.example.com]
      secretName: shop-tls
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: shop-api
                port: { number: 80 }
          - path: /
            pathType: Prefix
            backend:
              service:
                name: shop-web
                port: { number: 80 }
```

`ingressClassName` says which controller should follow this Ingress. If several are installed, or none is marked as the default, a missing class means that nobody does. A rule consists of a host, paths and a target Service.

### How a path is matched

| `pathType` | `/api` matches |
|---|---|
| `Exact` | only `/api` |
| `Prefix` | `/api`, `/api/` and `/api/orders`, but not `/apis` |
| `ImplementationSpecific` | whatever the controller decides |

`Prefix` compares whole parts between slashes. If several rules match, the longest path wins, so `/api/orders` goes to `shop-api` although `/` matches too. The Service receives the path unchanged, with `/api` at the front. Removing it is possible with most controllers, but each has its own annotation or object for that.

### TLS

The certificate and its key are in a Secret of the type `kubernetes.io/tls`, in the same namespace as the Ingress:

```bash
kubectl create secret tls shop-tls --cert=shop.crt --key=shop.key
```

The controller ends the encrypted connection and speaks plain HTTP to the pods, unless you configure it otherwise. In practice nobody renews certificates by hand. The program **cert-manager** requests them from a certificate authority, stores them in the Secret and renews them in time. You only add an annotation to the Ingress.

### What Ingress cannot do

The standard knows hosts, paths and TLS. Everything else is an extension of each controller, usually through annotations: redirects, timeouts, limits, splitting traffic. So an Ingress that uses them cannot be moved to another controller without changes. Also, the standard covers only HTTP and HTTPS. The API is stable but is no longer developed. New features go into the Gateway API, which the next lesson shows.

### When it does not work

Follow the request from outside to inside:

1. **DNS**: does the name point to the address of the controller? `kubectl get ingress` shows it in the column `ADDRESS`. If it is empty, no controller has taken the Ingress.
2. **Host**: test without DNS by naming the address: `curl -v --resolve shop.example.com:443:203.0.113.10 https://shop.example.com/api`.
3. **The answer**: the table below.
4. **The controller**: its log tells you why it ignored a rule.

| Answer | Likely cause |
|---|---|
| 404 from the controller | no rule fits the host or path |
| 502 | the pod refused or broke the connection, often a wrong `targetPort` |
| 503 | the Service has no ready pods |
| 504 | the pod did not answer in time |
| a wrong certificate | the Secret is missing or in another namespace |

Often it is hard to see whether an error comes from the controller or the application. Look at the `Server` header, or check whether the request appears in the log of the application.

### Exercise

`https://shop.example.com/` works. `https://shop.example.com/api/orders` returns a 404, and the log of `shop-api` shows `GET /api/orders 404`. The application has a route `/orders`. What is wrong, and which two solutions are there?

### Solution

The routing works, because the request arrives at `shop-api`. The 404 comes from the application, which knows `/orders` but not `/api/orders`, since the Ingress does not change the path. Either the application serves its routes under `/api`, which many frameworks support with a single setting. Or the controller removes the prefix, with its own annotation or object. The first way does not depend on the controller.

### Key points

- An Ingress is only a set of rules, and a controller must be installed to follow them.
- One load balancer serves many hosts and paths, and the Services stay `ClusterIP`.
- `Prefix` matches whole path parts, and the longest match wins.
- 502 means a bad connection to the pod, 503 means no ready pods, 504 means no answer in time.

### Questions

Question: You created an Ingress, but nothing answers. What is the first thing to check?
Answer: Whether an ingress controller runs at all and is responsible for this Ingress, through ingressClassName or a default class. The column ADDRESS of kubectl get ingress stays empty if nobody has taken it. The object alone does nothing.

Question: What is the advantage of an Ingress over a LoadBalancer Service for each application?
Answer: One external load balancer and one address serve many applications, separated by host name and path. TLS certificates are handled in one place. A Service of type LoadBalancer works on the level of connections and cannot look at HTTP paths.

Question: What is the difference between a 502 and a 503 from the controller?
Answer: 502 means that the controller had a target but the connection to the pod failed or broke, for example because of a wrong port or a crash. 503 usually means that the Service has no ready endpoints.

Question: How do certificates get into an Ingress and stay valid?
Answer: They are stored in a Secret of type kubernetes.io/tls, which the Ingress names. cert-manager can request them from a certificate authority, write the Secret and renew it before it expires.

## Gateway API: the newer way to route traffic
Ingress has two weaknesses. Everything beyond hosts and paths depends on annotations that differ from product to product. And one object mixes the concerns of two groups: the platform team, which owns the entrance and the certificates, and the application teams, which only want to add a route. The **Gateway API** separates these and brings many features into the standard.

### Three objects

| Object | Owner | Says |
|---|---|---|
| `GatewayClass` | the provider of the controller | which implementation exists |
| `Gateway` | the platform team | on which ports and hosts to listen, with which certificates |
| `HTTPRoute` | the application team | which requests go to which Service |

These kinds are not built into Kubernetes. They are installed as extensions, together with a controller. Many proxies and all large cloud providers offer one.

### The Gateway

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: public
  namespace: infra
spec:
  gatewayClassName: example-class
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
      hostname: "*.example.com"
      tls:
        mode: Terminate
        certificateRefs:
          - name: wildcard-tls
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              public-routes: "true"
```

A **listener** is a port with a protocol. `allowedRoutes` decides who may attach routes: here only namespaces with the label `public-routes: "true"`. The default allows only the namespace of the Gateway itself. When the Gateway is created, the controller usually also creates the load balancer.

### The route

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop
  namespace: shop
spec:
  parentRefs:
    - name: public
      namespace: infra
  hostnames: ["shop.example.com"]
  rules:
    - matches:
        - path: { type: PathPrefix, value: /api }
      filters:
        - type: URLRewrite
          urlRewrite:
            path:
              type: ReplacePrefixMatch
              replacePrefixMatch: /
      backendRefs:
        - name: shop-api
          port: 80
    - backendRefs:
        - name: shop-web
          port: 80
```

`parentRefs` attaches the route to the Gateway. The first rule matches paths under `/api` and removes this prefix, so the application sees `/orders`. With Ingress this needed an annotation. The second rule has no `matches`, so it takes everything else.

### Splitting traffic

Weights allow a canary release without another tool:

```yaml
rules:
  - backendRefs:
      - name: shop-v1
        port: 80
        weight: 95
      - name: shop-v2
        port: 80
        weight: 5
```

Of 100 requests, about 5 go to the new version. This is per request and not per pod, so it is far more exact than mixing pods behind one Service. You can also match on a header, for example to send only testers to the new version:

```yaml
matches:
  - headers:
      - name: X-Group
        value: testers
```

Other filters in the standard set and remove headers, redirect (for example from HTTP to HTTPS) and copy requests to a second Service. Besides `HTTPRoute` there is `GRPCRoute`, and further kinds for TLS and TCP, which not every controller supports.

### Across namespaces

If a route in one namespace should send traffic to a Service in **another** one, the owner of the target must agree with an object `ReferenceGrant`. Without it, the reference is refused. The same is true for a Gateway that uses a certificate from another namespace. So nobody can expose foreign services by accident.

### Reading the status

The objects report in their status what the controller thinks of them. This is a real advantage over Ingress.

```bash
kubectl get gateway -n infra public
kubectl describe httproute -n shop shop
```

| Condition | False means |
|---|---|
| `Accepted` | the route was not taken: wrong Gateway name, host does not fit, or the namespace is not allowed |
| `ResolvedRefs` | a Service or certificate does not exist, or a `ReferenceGrant` is missing |
| `Programmed` (Gateway) | the proxy is not configured, for example because there is no address |

### Ingress or Gateway

Ingress still works and stays in Kubernetes. For new projects, prefer the Gateway API if your controller supports it well. Both can run side by side during a move, and there are tools that translate Ingress objects into routes. Annotations need special attention in such a move, because each may hide a behavior that users depend on.

### Exercise

A team created an HTTPRoute in its namespace `blog` for the Gateway `public` above. `kubectl describe` shows `Accepted: False` with the reason `NotAllowedByListeners`. Who must change what?

### Solution

The listener accepts routes only from namespaces with the label `public-routes: "true"`. The namespace `blog` does not have it. The platform team, which may change namespaces, adds it: `kubectl label namespace blog public-routes=true`. The team itself can do nothing in its route. This is intended, because the platform team decides who may publish something. The host name must also fit `*.example.com`.

### Key points

- `Gateway` belongs to the platform team, and `HTTPRoute` to the application team.
- Rewrites, redirects, header rules and weights are part of the standard.
- A route is attached only if the listener allows its namespace and host.
- The conditions in the status say why a route does not work.

### Questions

Question: What are the advantages of the Gateway API over Ingress?
Answer: It separates roles: the platform team owns the Gateway, application teams own routes. Features such as header matching, rewriting and traffic splitting are part of the standard and not of annotations, so they work with different controllers. The status also explains why a route was refused.

Question: How would you send 5 percent of the requests to a new version?
Answer: With an HTTPRoute that has two backendRefs, the old Service with weight 95 and the new one with weight 5. Then I watch errors and latency and raise the weight step by step. With only a Service, I would need to mix pods, which is much less exact.

Question: What is a ReferenceGrant for?
Answer: It allows objects in another namespace to refer to a resource, such as a Service or a certificate Secret. The owner of the target creates it. Without it, routes cannot send traffic to Services in foreign namespaces, which prevents unwanted exposure.
