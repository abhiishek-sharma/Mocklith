---
title: How Kubernetes works inside
level: advanced
---

## The API server, watches and controllers
You type `kubectl apply -f shop.yaml`, and a few seconds later three containers run on three machines. Nobody gave an order to these machines. If you can explain this path step by step, you have answered the most popular Kubernetes question of all.

### The path of a Deployment

1. **kubectl** reads the file and sends an HTTPS request to the API server.
2. The **API server** checks who you are and whether you may do this, runs the admission steps, checks the schema, and stores the Deployment in etcd. Then it answers "created". No container runs yet.
3. The **Deployment controller** sees a new Deployment and creates a ReplicaSet.
4. The **ReplicaSet controller** sees a ReplicaSet that wants three pods and has none, and creates three pod objects. They have no node.
5. The **scheduler** sees pods without a node, chooses one for each and writes its name into the pod.
6. The **kubelet** on each chosen node sees a pod with its name, starts the containers and writes the status back.
7. The **EndpointSlice controller** sees ready pods that match a Service and adds their addresses. `kube-proxy` on each node sees this and updates its rules.

All of them talk only to the API server, never to each other. Each has one small job. This is why you can replace the scheduler or add your own controller without touching the rest.

### How they notice changes

They do not ask every second. They open a **watch**: a request that stays open, over which the API server sends each change. You can see one yourself:

```bash
kubectl get pods --watch
kubectl get --raw '/api/v1/namespaces/default/pods?limit=1'
kubectl get pod shop-7d9c5-x -v=8
```

`--raw` shows that everything is plain HTTP with JSON. `-v=8` prints the requests that kubectl makes.

A controller first **lists** all objects, keeps them in a local cache, and then watches from this point on. Each object has a `resourceVersion`, which changes with each write. After an interruption, the controller continues from the last version it knows. If that is too old, it lists everything again. So nothing is lost.

### Two writers at the same time

What if two controllers change the same object at the same moment? Kubernetes does not lock. It uses **optimistic concurrency**: a write names the version that was read. If the object has changed since, the API server refuses with the code 409, and the writer must read again and repeat.

```python
class Conflict(Exception):
    pass


class Store:
    def __init__(self):
        self.version, self.data = 1, {"replicas": 3}

    def read(self):
        return self.version, dict(self.data)

    def write(self, version, data):
        if version != self.version:
            raise Conflict("the object has been modified")
        self.version, self.data = version + 1, data


store = Store()
first_version, first = store.read()
second_version, second = store.read()
first["replicas"] = 5
store.write(first_version, first)
second["paused"] = True
try:
    store.write(second_version, second)
except Conflict as error:
    print("409:", error)
    version, fresh = store.read()
    store.write(version, {**fresh, "paused": True})
print(store.version, store.data)
```

Output:
```text
409: the object has been modified
3 {'replicas': 5, 'paused': True}
```

Without the check, the second write would have set the replicas back to 3. You see this message, `the object has been modified; please apply your changes to the latest version and try again`, sometimes in the logs of controllers. Now and then it is harmless.

### Why loops and not orders

Suppose the ReplicaSet controller crashes after it has created two of three pods. It restarts, lists the state, sees two, and creates one more. It needs no memory of what it was doing. An order that was given once can be lost. A comparison of wish and reality is always possible again. This makes the system slow by a second or two, and very hard to break.

### Who cleans up

Pods carry a reference to their owner. The **garbage collector** deletes objects whose owner is gone. When you delete a Deployment, it disappears first, and the ReplicaSets and pods follow in the background. With `--cascade=foreground`, the owner waits until its children are gone.

### Only one controller manager works

In a cluster with several control plane nodes, several copies of the controller manager and the scheduler run, but only one of each is active. They compete for a small object, a **Lease**, that must be renewed every few seconds. If the holder fails, another takes over. This is called **leader election**. The API servers, in contrast, all work at the same time.

### Exercise

The control plane fails for ten minutes, and the worker nodes are fine. For each event in this time, say what happens: a container crashes; a node loses power; a user opens the website; a colleague runs `kubectl scale`.

### Solution

The kubelet restarts the crashed container, since it knows its pods and needs no control plane for this. The pods of the dead node are not replaced, because no controller and no scheduler work. If the website has other copies, it still answers, but some requests may fail, as the dead addresses are not removed from the endpoints. The website itself works, because the rules on the nodes stay as they are. The `scale` command fails, since the API server does not answer. When the control plane returns, the controllers compare and repair everything that is missing.

### Key points

- All parts talk only to the API server, and each has one small job.
- Controllers list once and then watch for changes.
- Writes with an old version are refused with a conflict, and the writer tries again.
- If the control plane fails, running pods continue, but nothing is repaired or changed.

### Questions

Question: What happens after kubectl apply for a Deployment?
Answer: The API server authenticates, authorizes, runs admission and stores the object in etcd. The Deployment controller creates a ReplicaSet, whose controller creates pods. The scheduler assigns nodes, and the kubelets start the containers and report the status. When pods are ready, they become endpoints of their Services.

Question: The control plane is down. Does your application stop?
Answer: No. Running containers continue, kubelets restart crashed ones, and Services keep working with the rules they have. But nothing new can be created, scaled or moved, and a failed node is not replaced until the control plane is back.

Question: How do controllers learn about changes?
Answer: They list all objects once and then keep a watch open, over which the API server streams the changes. The resourceVersion lets them continue after an interruption without missing something. They do not poll constantly.

Question: What does the error "the object has been modified" mean?
Answer: Somebody else changed the object between your read and your write. The API server compares the resourceVersion and refuses the old one. Read the object again, apply your change to it, and retry. Controllers do this automatically.

## etcd and a control plane that survives failures
All objects of the cluster are in one place: etcd. If it is lost, the cluster forgets everything: every Deployment, every Secret, every rule. If it is slow, everything is slow. So you should know how it works, even if a cloud provider runs it for you.

### What etcd is

**etcd** is a database for keys and values. It runs on several machines, which all hold the same data. Only the API server talks to it. A pod is stored under a key such as `/registry/pods/shop/shop-7d9c5-x`.

It is made for small, important data and not for large amounts. The default limit is 2 GB, and it is usually kept below 8 GB. This is why a ConfigMap may not be larger than about a megabyte.

### How the members agree

The members use a method called **Raft**. One is the **leader**. Every write goes to the leader, which sends it to the others. When a **majority** has stored it on disk, the write counts. This majority is called the **quorum**. If the leader fails, the others elect a new one within seconds.

Without a majority, etcd accepts no more writes. It prefers to stop over giving two different truths. So the number of members matters:

```python
print("members  quorum  may fail")
for members in range(1, 8):
    quorum = members // 2 + 1
    print(f"{members:7}  {quorum:6}  {members - quorum:8}")
```

Output:
```text
members  quorum  may fail
      1       1         0
      2       2         0
      3       2         1
      4       3         1
      5       3         2
      6       4         2
      7       4         3
```

Two members are worse than one: both must work, so there are two that can fail. Four are no better than three. That is why you use 3 or 5, and never an even number. More than five makes writes slower, because more must confirm.

### Disks decide

Before a member confirms a write, it must be on the disk for real. A slow disk therefore slows the whole cluster. The signs in its log are `apply request took too long` and frequent elections of a leader. Give etcd a fast SSD of its own, and put the members close to each other, in zones of one region and not on different continents.

### A control plane with three nodes

```text
                    load balancer :6443
                 /          |          \
        control plane 1  control plane 2  control plane 3
        API server       API server       API server       (all active)
        scheduler        scheduler        scheduler        (one active)
        controllers      controllers      controllers      (one active)
        etcd             etcd             etcd             (one leader)
```

The API servers keep no state, so any number can work side by side behind a load balancer. The scheduler and the controllers choose one active copy each. Put the three nodes into three different zones. With only two zones, one of them has two members, and its failure takes the majority with it.

In this design etcd runs on the same nodes. This is called **stacked**. In large clusters, etcd gets its own machines.

### Backup

A copy on three nodes is no backup. A wrong `kubectl delete namespace` is copied faithfully to all three. Take a **snapshot** at regular times:

```bash
ETCDCTL_API=3 etcdctl snapshot save /backup/etcd-$(date +%F).db \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key
etcdutl snapshot status /backup/etcd-2026-05-01.db --write-out=table
```

Store it outside of the cluster and encrypt it, because it contains all Secrets. Also save the certificates in `/etc/kubernetes/pki`.

To restore, stop the API servers, build a new data directory on each member with `etcdutl snapshot restore`, point etcd to it, and start again. The cluster is then at the time of the snapshot. Pods that were created later still run on the nodes, but no longer exist in the data, so the kubelets stop them. The disks of your applications are not part of the snapshot.

> Practice the restore in a test cluster before you need it. In managed clusters you have no access to etcd. There, your safety net is Git with all manifests, plus backups of the volumes.

### Housekeeping

etcd keeps old versions of each key for a while, so that watches can continue. The API server lets it drop them every few minutes, which is called **compaction**. The space in the file is not given back until a **defragmentation**. If the limit is reached, etcd sets an alarm and accepts no more writes: `etcdserver: mvcc: database space exceeded`. Frequent causes are millions of events, or a controller that creates objects in an endless loop. Delete the cause, compact, defragment, and switch off the alarm.

### Exercise

A cluster has three control plane nodes in two data centers: two in A and one in B. Data center A burns down. What works, and what can you do? Would a fourth node in B have helped?

### Solution

One of three members is left. There is no quorum, so etcd accepts no writes, and the control plane is useless. Pods on workers in B continue to run. The way out is to make a new cluster with one member from the last one (with the option `--force-new-cluster` or from a snapshot) and then to add members again. A fourth node would not help: with 2 and 2, the quorum is 3, so the failure of either side stops everything. You need a third place, even a small one, for the member that decides.

### Key points

- etcd holds the whole state, and only the API server talks to it.
- A write needs a majority, so 3 members survive one failure and 5 survive two.
- An even number of members brings no advantage.
- Copies are not a backup, so take snapshots, store them elsewhere, and practice the restore.

### Questions

Question: Why does etcd run with three or five members and not with four?
Answer: A write needs a majority. With four members the majority is three, so only one may fail, as with three members. The fourth adds cost and one more machine that can fail, but no safety. Five members survive two failures.

Question: What happens when etcd loses its quorum?
Answer: It accepts no more writes, and the API server cannot change anything. Running pods and Services continue on the nodes, but there is no scheduling, scaling or repair. The quorum must be restored, or the cluster recovered from a remaining member or a snapshot.

Question: Is replication across three etcd members a backup?
Answer: No. A wrong deletion or a corrupt write is replicated to all members. A backup is a snapshot stored outside of the cluster, together with the certificates, and it must be tested by restoring it.

Question: The whole cluster reacts slowly, and etcd logs "apply request took too long". What do you check?
Answer: The latency of its disk first, because every write must reach the disk of a majority. Then the network between the members, the size of the database and whether a program sends huge list requests or creates very many objects.

## The scheduler, the kubelet and the container runtime
A pod object is stored, and now it must become a process. Two programs do this: the scheduler decides where, and the kubelet makes it happen. When a pod is stuck in `Pending` or `ContainerCreating`, one of these two is waiting for something. This lesson shows for what.

### The scheduler: filter, score, bind

For each pod without a node, the scheduler works in three steps.

1. **Filter**: remove all nodes that are impossible: too little free CPU or memory, wrong labels, a taint without toleration, a volume in another zone, a port that is taken.
2. **Score**: give the others points: how evenly are they filled, is the image already there, do preferred rules fit, are the copies spread well?
3. **Bind**: write the name of the best node into the pod.

```python
nodes = {
    "a": {"free_cpu": 300, "zone": "1", "copies": 0, "taint": None},
    "b": {"free_cpu": 1500, "zone": "2", "copies": 1, "taint": None},
    "c": {"free_cpu": 2500, "zone": "3", "copies": 0, "taint": None},
    "d": {"free_cpu": 4000, "zone": "3", "copies": 0, "taint": "gpu"},
}
need = 500
possible, reasons = {}, []
for name, node in nodes.items():
    if node["taint"]:
        reasons.append(f"{name}: untolerated taint")
    elif node["free_cpu"] < need:
        reasons.append(f"{name}: Insufficient cpu")
    else:
        possible[name] = node["free_cpu"] // 100 - 20 * node["copies"]
print(reasons)
print(possible, "->", max(possible, key=possible.get))
```

Output:
```text
['a: Insufficient cpu', 'd: untolerated taint']
{'b': -5, 'c': 25} -> c
```

If no node is left after filtering, the event lists the reasons with their counts:

```text
0/4 nodes are available: 1 Insufficient cpu, 1 node(s) had untolerated
taint {gpu: }, 2 node(s) didn't match Pod's node affinity/selector.
```

This one message answers nearly every `Pending`. Read it slowly: the counts add up to the number of nodes. The decision is made once. The scheduler never moves a pod later.

### The kubelet: from pod to process

The kubelet watches for pods with the name of its node. For a new one, it does this:

1. Check whether the node really has room.
2. Wait until the volumes are attached and mount them, with the help of a CSI driver.
3. Ask the runtime for a **pod sandbox**. That is a tiny container, called `pause`, that does nothing. It holds the network namespace of the pod. Since it never crashes, the pod keeps its address when your containers restart.
4. The **network plugin** (CNI) gives the sandbox an address.
5. Pull the images, with the credentials from `imagePullSecrets`.
6. Run the init containers in order, and then start the containers.
7. Run probes, watch, restart, and report the status.

`ContainerCreating` means that it is somewhere between 1 and 5. `kubectl describe pod` shows where: `FailedMount`, `FailedCreatePodSandBox` or `Failed to pull image`.

### Three interfaces

Kubernetes does not contain a container runtime, a network or a storage driver. It defines interfaces for them, and others deliver the parts.

| Interface | For | Examples |
|---|---|---|
| CRI | container runtime | containerd, CRI-O |
| CNI | network of the pods | Calico, Cilium, Flannel |
| CSI | storage | drivers of clouds and storage systems |

The runtime uses a smaller program, usually `runc`, to create namespaces and cgroups. Docker is not needed. Images that were built with Docker work without a change, because the format is a standard.

On a node, there is no `docker ps`. The tool is `crictl`:

```bash
sudo crictl ps -a
sudo crictl logs CONTAINER_ID
sudo journalctl -u kubelet --since "10 min ago"
```

With managed nodes you often have no SSH. Then `kubectl debug node/worker-1 -it --image=busybox:1.37` starts a pod on the node, with its file system under `/host`.

### Static pods

How does the control plane start, if starting pods needs the control plane? The kubelet also reads a directory, usually `/etc/kubernetes/manifests`. For each file there it runs a pod by itself, without asking anybody. In clusters made with kubeadm, the API server, etcd, the scheduler and the controller manager are such **static pods**. You see them in `kube-system` with the name of the node at the end, but a `kubectl delete` does not remove them. A typing error in such a file is the classic reason for an API server that does not come back. Then only the log of the kubelet and `crictl` help.

### Signs of life

Each kubelet renews a small Lease object every 10 seconds. If this stops for about 50 seconds (40 in older versions), the node controller sets the node to `NotReady` or `Unknown` and adds a taint. After a further 300 seconds, the pods are evicted. So a dead node costs you five to six minutes, unless you have copies on other nodes. That is the real reason for several replicas: Kubernetes repairs, but not immediately.

### Exercise

A pod has been in `ContainerCreating` for ten minutes. The events show `FailedCreatePodSandBox: ... no IP addresses available in range set: 10.244.3.1-10.244.3.254`. Which part reports this, what does it mean, and what helps?

### Solution

The network plugin reports it. Each node has its own range of addresses for pods, here 254, and all are used. Perhaps the node has very many pods, for example thousands of finished Jobs that still hold their entries, or addresses were not given back after crashes. Look with `kubectl get pods -A --field-selector spec.nodeName=worker-3 | wc -l`, delete what is not needed, and move pods to other nodes. In the long run, set a larger range or limit the number of pods per node.

### Key points

- The scheduler filters, scores and binds, and it decides only once.
- The kubelet mounts volumes, creates the sandbox, pulls images and starts containers.
- CRI, CNI and CSI are interfaces for the runtime, the network and the storage.
- Static pods are started by the kubelet alone and carry the control plane.

### Questions

Question: How does the scheduler choose a node?
Answer: It first filters out nodes that cannot run the pod because of resources, taints, affinity or volumes. The remaining ones get points, for example for balance, spreading and images that are already present. The best one is written into the pod. If none remains, the pod stays Pending, with the reasons in an event.

Question: What is the pause container for?
Answer: It is the sandbox of the pod and holds the shared namespaces, above all the network. The application containers join them. When one crashes and restarts, the pause container still exists, so the pod keeps its IP address.

Question: What are static pods?
Answer: Pods that the kubelet starts from files on its node, without the API server. The control plane of a kubeadm cluster runs this way. They are visible in the API as a mirror, but deleting them there has no effect. You change them by editing the file on the node.

Question: Does Kubernetes need Docker?
Answer: No. It talks to a runtime through the CRI, usually containerd or CRI-O. Images built with Docker follow the OCI standard and run without change.

## Pod networking, CNI and kube-proxy
A pod on node 1 opens a connection to `http://shop`, and a pod on node 3 answers. Between the two are DNS, a virtual address, two virtual cables and a real network. When something breaks there, you need a map.

### The rules of the network

Kubernetes sets three demands and leaves the rest to the plugin:

1. Every pod has its own IP address.
2. Every pod can reach every other pod directly at this address, without translation, also on another node.
3. Programs on a node can reach the pods of this node.

So a pod is like a small machine in one large flat network. No port must be published, and two pods can both use port 80.

### Inside a node

The pod has an interface `eth0`. It is one end of a virtual cable (a **veth pair**). The other end is on the node, connected to a virtual switch or to the routing table. Two pods on one node reach each other there, and the packets never leave the machine.

### Between nodes

Each node has a range of pod addresses, for example `10.244.1.0/24`. How do packets for `10.244.3.7` find node 3? There are two ways:

| Way | How | Price |
|---|---|---|
| Overlay | the packet is wrapped into another one, addressed to the node (VXLAN) | a little more work, smaller packets |
| Routing | the real network knows the way to each range (for example with BGP, or the routes of the cloud) | the network must cooperate |

In some clouds, pods get addresses directly from the network of the provider. That is simple and fast, but uses up many addresses.

The wrapping makes packets larger. If the size limit (**MTU**) is set wrongly, small requests work and large answers hang. This strange symptom, "ping works, download hangs", is worth remembering.

### Services: the address that does not exist

The cluster IP of a Service belongs to no interface. On every node, `kube-proxy` watches Services and EndpointSlices and writes rules into the kernel. When a pod opens a connection to `10.96.14.7:80`, the kernel on **its own node** picks an endpoint, replaces the target address by, say, `10.244.3.7:8080`, and remembers this for the connection. The answers are translated back.

```python
import random

endpoints = ["10.244.1.8:8080", "10.244.2.5:8080", "10.244.3.7:8080"]
table = {}


def send(source, target):
    if target == "10.96.14.7:80":
        if source not in table:
            table[source] = random.choice(endpoints)
        return table[source]
    return target


random.seed(4)
first = send("10.244.1.9:41000", "10.96.14.7:80")
again = send("10.244.1.9:41000", "10.96.14.7:80")
print("same connection, same pod:", first == again)
used = {send(f"10.244.1.9:{port}", "10.96.14.7:80") for port in range(41001, 41050)}
print("49 new connections reach", len(used), "pods")
print("other traffic:", send("10.244.1.9:42000", "10.244.2.5:8080"))
```

Output:
```text
same connection, same pod: True
49 new connections reach 3 pods
other traffic: 10.244.2.5:8080
```

This model explains three facts from earlier lessons: the balancing is per connection, a cluster IP often does not answer a ping, and there is no central balancer that could fail.

`kube-proxy` can use different kernel features: `iptables` as the traditional way, and `nftables`, which handles thousands of Services better. An older mode, `ipvs`, is being phased out. Some network plugins, such as Cilium, replace `kube-proxy` completely with programs in the kernel (**eBPF**).

### In and out

Traffic to the internet leaves through the node, which usually replaces the pod address by its own. So external systems see the address of a node or of a NAT gateway. If a partner wants to allow your address in a firewall, you need a fixed gateway for outgoing traffic.

Traffic from outside comes through a load balancer to a node port, or directly to the pods if the provider supports this, and then usually to the ingress controller or gateway.

### Service meshes

A **service mesh**, such as Istio or Linkerd, adds a proxy to the network path, beside each pod or once per node. It encrypts traffic between pods, repeats failed requests, balances per request and measures everything, without a change in the applications. The price is more CPU, memory and complexity. Use one when you need encryption and identity between many services, and not because it looks modern.

### Testing the path

Go in small steps, and find the first that fails:

```bash
kubectl run net --rm -it --image=nicolaka/netshoot --restart=Never -- bash
nslookup shop
curl -m 3 http://10.244.3.7:8080/readyz
curl -m 3 http://10.96.14.7/readyz
```

If the pod address works and the Service address does not, look at the endpoints and at kube-proxy. If the pod address fails only from another node, look at the plugin, the MTU or a firewall between the nodes. If it fails from everywhere, look at the application or a network policy.

### Exercise

Pods on node 1 reach pods on node 2, but not those on node 3. Pods on node 3 reach each other. All nodes are `Ready`. Which parts are fine, and where do you search?

### Solution

The application and the inner network of node 3 are fine, since pods reach each other there. The path between the nodes 1 and 3 is broken. Check whether the pod of the network plugin runs on node 3: `kubectl get pods -n kube-system -o wide | grep worker-3`, and read its log. Then check whether a firewall blocks the traffic of the overlay to this node, for example UDP port 4789 or 8472 for VXLAN. `Ready` says only that the kubelet reports and that a network configuration exists, not that each path works.

### Key points

- Every pod has an address, and all pods reach each other without translation.
- The CNI plugin connects nodes by an overlay or by routing.
- The cluster IP is translated on the node of the client, once per connection.
- Test name, pod address and service address one after another.

### Questions

Question: How does a packet from a pod reach a Service?
Answer: The pod resolves the name through CoreDNS and gets the cluster IP. When it opens the connection, rules in the kernel of its own node replace this address by the address of one ready pod. The packet then goes to that pod directly or through the overlay, and answers are translated back.

Question: What is the job of a CNI plugin?
Answer: It gives each pod a network interface and an IP address, and makes sure that pods on different nodes can reach each other, by an overlay or by routes. Many plugins also enforce network policies.

Question: Small requests between nodes work, but large responses hang. What do you suspect?
Answer: A wrong MTU. The overlay adds bytes to every packet, and packets that become too large are dropped. The MTU of the pod interfaces must be smaller than that of the real network by the size of the wrapping.

Question: When would you introduce a service mesh?
Answer: When many services need encrypted and authenticated traffic between each other, uniform retries and detailed traffic numbers, and changing each application is not realistic. For a few services it costs more in resources and complexity than it gives.
