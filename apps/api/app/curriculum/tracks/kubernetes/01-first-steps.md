---
title: First steps with Kubernetes
level: basic
---

## What Kubernetes does and what a cluster consists of
You have an application in containers, and one server runs them well. Then the server breaks at night, and everything is down until somebody wakes up. Or the load grows, and you need ten copies on four machines. Who decides where each copy runs? Who notices that one died? Who sends users only to the copies that work?

**Kubernetes** does this. You tell it what you want, for example "three copies of this image, reachable under this name". It places the containers on a group of machines and keeps watching. When a machine fails, it starts the lost copies elsewhere. This course assumes that you know what an image and a container are, and how to build an image.

### Say what you want, not how

With a script, you give orders: start this, then that. If a step fails halfway, you have to clean up yourself. Kubernetes works in a **declarative** way. You describe the **desired state** in a file, and programs called **controllers** compare it with the actual state, again and again. If something differs, they correct it. This circle of comparing and correcting is the idea behind everything in Kubernetes. It is called the **reconciliation loop**.

A tiny model of such a loop:

```python
def reconcile(desired, running):
    running = list(running)
    while len(running) < desired:
        running.append(f"copy-{len(running) + 1}")
        print("start", running[-1])
    while len(running) > desired:
        print("stop", running.pop())
    return running


state = reconcile(3, [])
state.remove("copy-2")
print("a machine failed, left:", state)
state = reconcile(3, state)
print("running:", len(state))
```

Output:
```text
start copy-1
start copy-2
start copy-3
a machine failed, left: ['copy-1', 'copy-3']
start copy-3
running: 3
```

The loop does not know why a copy is missing. It only sees two instead of three, and starts one. (The real one gives each copy a new, unique name.) That makes it robust: it repairs crashes, deleted copies and broken machines in the same way.

### The machines

A **cluster** is a group of machines, called **nodes**. There are two kinds.

- **Worker nodes** run your containers.
- The **control plane** makes the decisions. It runs on one node or, in production, on three or more.

```text
control plane                            each worker node
  API server   <-- all talk to it -->      kubelet
  etcd         (the memory)                container runtime
  scheduler    (chooses a node)            kube-proxy
  controllers  (repair differences)        your pods
```

| Part | Job |
|---|---|
| API server | the only door; every request, from people or programs, goes through it |
| etcd | a database that stores the state of the cluster |
| scheduler | picks a node for each new pod |
| controller manager | runs the controllers for copies, nodes, jobs and more |
| kubelet | the agent on each node; starts containers and reports their state |
| container runtime | runs the containers, for example containerd |
| kube-proxy | sends traffic for a service to the right pods |

Notice that nobody gives orders directly to a node. You write to the API server, and the others read from it and do their part.

### The words for your application

The smallest thing you run is a **pod**: one or more containers that belong together. A **Deployment** keeps a number of equal pods running. A **Service** gives them one stable name and address. These three are enough for a simple application, and the next chapters explain each of them.

### When you do not need it

Kubernetes has a price. There are many concepts to learn, a cluster needs care, and the control plane costs money or work. For one small application on one server, Docker Compose or a simple platform of a cloud provider is the better choice. Kubernetes pays off when you have several services, several machines, more than one team, or need updates without interruption.

Most companies do not run the control plane themselves. The large cloud providers offer it as a service, and you manage only your applications and often the nodes. What you learn here is the same everywhere, because the API is the same.

### Exercise

For each event, say which part of the cluster acts first: a new pod has no node yet; a container on a node crashed; a user runs `kubectl get pods`; one of three pods was deleted.

### Solution

The scheduler sees a pod without a node and chooses one. The kubelet on the node notices the crash and starts the container again. The API server answers the user, reading from etcd or its cache. A controller for the copies sees two pods instead of three and creates a new one, for which the scheduler then finds a node.

### Key points

- You describe the desired state, and controllers keep making the actual state match it.
- The API server is the only door, and etcd is the memory of the cluster.
- The scheduler chooses nodes, and the kubelet on each node runs the containers.
- Kubernetes pays off with several services, machines or teams, not for one small program.

### Questions

Question: What does "declarative" mean in Kubernetes?
Answer: You describe the result you want, for example three copies of an image, and not the steps to get there. Controllers compare this desired state with the actual state all the time and correct differences. So the same mechanism handles the first start, updates and failures.

Question: Name the parts of the control plane and their jobs.
Answer: The API server receives all requests and checks them. etcd stores the state. The scheduler assigns new pods to nodes. The controller manager runs the control loops, for example those that keep the number of copies or react to lost nodes.

Question: What runs on every worker node?
Answer: The kubelet, which starts containers and reports their state, a container runtime such as containerd, and usually kube-proxy, which directs service traffic. The pods of the applications run there too.

Question: When would you advise against Kubernetes?
Answer: For a small application on one server, or a team without time to learn and operate it. Compose or a managed platform gives the same result with far less work. The advantages appear with several machines, many services, and the need for automatic repair and updates without interruption.

## A practice cluster and your first application
You learn Kubernetes by using it, and you can break nothing if the cluster is your own. This lesson gives you a cluster on your laptop, installs the command line tool, and runs a first application from start to finish.

### A cluster on your laptop

With Docker installed, **kind** creates a cluster whose nodes are containers. The name stands for "Kubernetes in Docker". A popular alternative is **minikube**. You also need `kubectl`, the command line client of Kubernetes. Install both with the package manager of your system. Then create a cluster:

```bash
kind create cluster --name lab
kubectl cluster-info
kubectl get nodes
```

The last command prints a table with one node and the status `Ready`:

```text
NAME                STATUS   ROLES           AGE   VERSION
lab-control-plane   Ready    control-plane   60s   v1.35.0
```

(Your version will differ.) To practice with several nodes, describe them in a file and pass it with `--config`:

```yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
  - role: worker
  - role: worker
```

`kind delete cluster --name lab` removes everything without a trace.

### How kubectl finds the cluster

`kubectl` reads the file `~/.kube/config`. It contains the addresses of clusters, the credentials of users, and **contexts**. A context combines a cluster, a user and a default namespace. One of them is the current one.

```bash
kubectl config get-contexts
kubectl config current-context
kubectl config use-context kind-lab
```

> Many accidents happen because somebody types a command for the test cluster while the context points to production. Look at the current context before you change or delete something, and show it in the prompt of your shell.

### Run something

```bash
kubectl create deployment web --image=nginx:1.29 --replicas=2
kubectl get pods
```

```text
NAME                   READY   STATUS    RESTARTS   AGE
web-6b7f675859-4x2zq   1/1     Running   0          12s
web-6b7f675859-hx8mk   1/1     Running   0          12s
```

You asked for a Deployment with two copies. Kubernetes created two pods and gave them unique names. `READY 1/1` means that one of one container in the pod is ready.

Now make them reachable inside the cluster under one name, and then from your laptop:

```bash
kubectl expose deployment web --port=80
kubectl port-forward service/web 8080:80
```

`expose` creates a Service with the name `web`. `port-forward` opens a tunnel from port 8080 of your laptop to the cluster, as long as the command runs. Open `http://localhost:8080`, and you see nginx. This tunnel is a tool for development and debugging, not a way to serve users.

### See it repair itself

Open a second terminal with `kubectl get pods --watch`, and in the first one delete a pod:

```bash
kubectl delete pod web-6b7f675859-4x2zq
```

In the second terminal, the pod goes to `Terminating`, and at almost the same moment a new one with another name appears. You wanted two copies, and one was missing. To really have fewer, change the wish:

```bash
kubectl scale deployment web --replicas=1
kubectl set image deployment/web nginx=nginx:1.29-alpine
kubectl rollout status deployment/web
kubectl delete service,deployment web
```

`set image` starts an update to another image. `nginx` on the left side is the name of the container in the pod. `create deployment` took it from the image. The last line removes both objects.

### Commands and files

The commands above are called **imperative**. They are good for learning and quick tests. For real work you write the objects into YAML files and keep them in Git. Then everybody sees what should run, and changes are reviewed. A comfortable way to get a first file is to let kubectl print what it would create:

```bash
kubectl create deployment web --image=nginx:1.29 --replicas=2 \
  --dry-run=client -o yaml > deployment.yaml
kubectl apply -f deployment.yaml
```

### First errors

| Message | Meaning |
|---|---|
| `The connection to the server localhost:8080 was refused` | no context is set, or the config file is missing |
| `Unable to connect to the server: dial tcp ... timeout` | the cluster is off, or a VPN is missing |
| `error: You must be logged in to the server (Unauthorized)` | the credentials have expired |
| `Error from server (Forbidden)` | you are known, but you may not do this |
| `Error from server (NotFound)` | wrong name, or another namespace |

### Exercise

Create a Deployment `hello` with three copies of the image `nginx:1.29`. Change the number to five with a file, and not with `scale`. Then show which node each pod runs on.

### Solution

```bash
kubectl create deployment hello --image=nginx:1.29 --replicas=3 \
  --dry-run=client -o yaml > hello.yaml
kubectl apply -f hello.yaml
sed -i 's/replicas: 3/replicas: 5/' hello.yaml
kubectl apply -f hello.yaml
kubectl get pods -o wide
```

`-o wide` adds the columns `IP` and `NODE`. The second `apply` changes only the number, so the three existing pods keep running, and two new ones are added.

### Key points

- kind or minikube gives you a cluster on a laptop.
- `kubectl` reads contexts from `~/.kube/config`, so check the current one before you change anything.
- A deleted pod of a Deployment is replaced, because the desired number did not change.
- Commands are for tests, and YAML files in Git are for real work.

### Questions

Question: What is a context in kubectl?
Answer: An entry in the kubeconfig file that combines a cluster, a user and a default namespace. The current context decides where every command goes. Switching with kubectl config use-context lets you work with several clusters from one machine.

Question: You delete a pod, and a new one appears immediately. How do you get rid of it?
Answer: The pod belongs to a Deployment, which restores the desired number. Scale the Deployment to a smaller number, or delete the Deployment itself. Deleting single pods only replaces them.

Question: Is kubectl port-forward suitable for giving users access?
Answer: No. It is a tunnel through the API server to a single pod, and it lasts only as long as the command runs. It is made for debugging. Users come in through a Service of type LoadBalancer, an Ingress or a Gateway.

Question: How do you create a YAML file for a Deployment quickly?
Answer: With kubectl create deployment, the option --dry-run=client and -o yaml. This prints the object without creating it. Then I add what is missing, such as resources and probes, and apply the file.

## Objects, YAML and apply
Everything in Kubernetes is an **object**: a pod, a Service, a rule about access. An object is a piece of structured data in the API server. If you understand the common structure of all objects and how changes are merged, you can read any manifest, even for a kind that you have never seen.

### The four parts

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
  namespace: default
  labels:
    app: shop
spec:
  replicas: 2
  selector:
    matchLabels:
      app: shop
  template:
    metadata:
      labels:
        app: shop
    spec:
      containers:
        - name: web
          image: registry.example.com/shop:1.4.0
          ports:
            - containerPort: 8080
```

- **`apiVersion`** names the group and version of the API. Old, basic kinds such as Pod and Service have just `v1`. Others belong to a group, as in `apps/v1` or `batch/v1`.
- **`kind`** is the type of the object.
- **`metadata`** identifies it: name, namespace, labels, annotations.
- **`spec`** is the desired state, written by you.

When you read the object back, there is a fifth part, **`status`**. It is the actual state, written by the controllers. Never write it yourself. The whole system is the attempt to bring `status` to `spec`.

The `spec` of a Deployment contains a complete pod description under `template`. So you see `metadata` and `spec` twice: once for the Deployment and once for its pods.

### YAML in five sentences

Indentation shows the structure, and you use spaces, never tabs. A line with a dash is an entry of a list. `name: web` is a key with a value. `---` on its own line separates several objects in one file. Values such as `yes`, `on`, `1.20` or `08` may be read as something other than text, so put version numbers and environment values in quotes.

Two mistakes produce most errors: a key with the wrong indentation, and a missing dash before a list entry.

### Asking the cluster for the fields

You do not need to remember all fields. The cluster can tell you:

```bash
kubectl explain deployment.spec.strategy
kubectl explain pod.spec.containers.resources --recursive
kubectl api-resources
```

`explain` describes a field with its type. `api-resources` lists all kinds, with their short names, such as `deploy`, `svc`, `po`, `cm` and `ns`, and whether they belong to a namespace.

### create, apply and what they do

`kubectl create -f` creates an object and fails if it exists. `kubectl apply -f` creates it or **changes** the existing one to match the file. You can run it as often as you like. That is why teams use `apply` everywhere.

```bash
kubectl apply -f k8s/
kubectl diff -f k8s/
kubectl delete -f k8s/
```

`diff` shows what `apply` would change. Make it a habit before production.

How does `apply` know that you removed a field from the file? In the classic way, kubectl stores the last file in an annotation of the object. It compares three things: the last file, the new file and the object in the cluster. A field that was in the last file and is missing in the new one is removed. A field that was never in your file, for example the number of copies set by an autoscaler, is left alone.

The newer way is **server-side apply**, with the option `--server-side`. The API server itself keeps a record of who manages which field. If you try to change a field that somebody else manages, you get a conflict in place of a silent overwrite. Many tools use it today.

> If you change an object with `kubectl edit` in an emergency, write the change into the file as well. Otherwise the next `apply` takes it back, usually weeks later, when nobody remembers.

### Checks before the cluster

| Command | Checks |
|---|---|
| `kubectl apply --dry-run=client -f x.yaml` | the basic form |
| `kubectl apply --dry-run=server -f x.yaml` | everything the API server would check, without saving |
| `kubectl diff -f x.yaml` | the difference to the running state |

An unknown field, such as `replica` for `replicas`, is reported as an error by current versions: `unknown field "spec.replica"`.

Some fields cannot be changed after the creation, for example the selector of a Deployment. The message is `field is immutable`. Then you delete the object and create it again, or create a new one with another name.

### Exercise

Find the four mistakes in this manifest: `apiVersion: v1`, `kind: Deployment`, `metadata: { name: Shop_API }`, a `spec` with `replicas: "2"`, `selector.matchLabels.app: shop` and a template whose label is `app: shop-api`.

### Solution

A Deployment belongs to `apps/v1`. The name may contain only lower case letters, digits, hyphens and dots, so `shop-api`. `replicas` must be a number, without quotes. And the selector must match the label of the template, so both must be the same. The API server reports the last one as `selector does not match template labels`.

### Key points

- Every object has apiVersion, kind, metadata and spec, and the cluster adds status.
- `spec` is what you want, and `status` is what is.
- `kubectl apply` can be repeated, and it removes fields that you deleted from the file.
- `kubectl explain`, `diff` and `--dry-run=server` save you from guessing.

### Questions

Question: What is the difference between spec and status?
Answer: spec is the desired state and is written by the user. status is the state that the controllers observe and write. Controllers work until status matches spec.

Question: What is the difference between kubectl create and kubectl apply?
Answer: create makes a new object and fails if it already exists. apply creates it or changes the existing object to match the file, and it can be repeated without harm. For files under version control, use apply.

Question: How does kubectl apply know which fields to remove?
Answer: The classic way compares three versions: the file that was last applied, which is stored in an annotation, the new file, and the live object. Fields that were in the last file but not in the new one are deleted. With server-side apply, the API server tracks the owner of each field instead.

Question: Somebody fixed production with kubectl edit, and a week later the fix is gone. Why?
Answer: The change was only in the cluster. The next kubectl apply, or the deployment tool, brought the object back to the state in the file. Changes must go into the files in Git, also after an emergency.

## Labels, namespaces and daily work with kubectl
After a few weeks, a cluster holds hundreds of objects. You need to find the right ones, keep teams apart, and answer simple questions quickly. Labels and namespaces bring order, and some habits with kubectl save you hours.

### Labels and selectors

A **label** is a key with a value on an object. A **selector** picks objects by their labels. This is not only for people: a Service finds its pods with a selector, and so does a Deployment. There is no other connection between them. If the labels do not match, nothing happens, and usually nobody reports an error.

```bash
kubectl get pods -l app=shop
kubectl get pods -l 'app=shop,tier!=db'
kubectl get pods -l 'env in (test,staging)'
kubectl label pod shop-7d9c5 debug=true
kubectl get pods -L app,version
```

A comma means "and". `-L` shows labels as columns. The rules are simple enough to write down:

```python
def matches(selector, labels):
    return all(labels.get(key) == value for key, value in selector.items())


pods = {
    "shop-1": {"app": "shop", "version": "1.4"},
    "shop-2": {"app": "shop", "version": "1.5"},
    "db-0": {"app": "db"},
}
for selector in (
    {"app": "shop"},
    {"app": "shop", "version": "1.5"},
    {"app": "Shop"},
):
    found = [name for name, own in pods.items() if matches(selector, own)]
    print(selector, "->", found)
```

Output:
```text
{'app': 'shop'} -> ['shop-1', 'shop-2']
{'app': 'shop', 'version': '1.5'} -> ['shop-2']
{'app': 'Shop'} -> []
```

A pod may have more labels than the selector asks for. Capitals count. Recommended names for common labels are `app.kubernetes.io/name`, `app.kubernetes.io/instance` and `app.kubernetes.io/version`. Many tools use them.

An **annotation** looks the same, but you cannot select by it. It carries information for tools and people, such as a link to the source or settings for a controller, and may be long.

### Namespaces

A **namespace** is a named part of the cluster. Names must be unique only within a namespace, so `shop` can exist in `test` and in `staging`. Access rights, limits for resources and network rules are usually set per namespace.

```bash
kubectl create namespace staging
kubectl get pods -n staging
kubectl get pods -A
kubectl config set-context --current --namespace=staging
```

`-A` shows all namespaces. The last command sets a default, so that you need not type `-n` each time.

| Namespace | Content |
|---|---|
| `default` | what you create without naming one |
| `kube-system` | parts of Kubernetes itself, do not touch |
| `kube-public` | data that everybody may read, hardly used |
| `kube-node-lease` | signs of life from the nodes |

Nodes, persistent volumes and namespaces themselves belong to no namespace. Deleting a namespace deletes **everything** in it, without another question. A namespace is a border for names and rights, and not by itself for the network: a pod in `test` can reach one in `prod`, unless you forbid it.

### The commands of every day

| Goal | Command |
|---|---|
| overview | `kubectl get deploy,svc,pods` |
| why is it in this state | `kubectl describe pod NAME` |
| the log | `kubectl logs NAME -c CONTAINER --tail=100 -f` |
| the log of the crashed run | `kubectl logs NAME --previous` |
| logs of all copies | `kubectl logs -l app=shop --prefix` |
| a shell | `kubectl exec -it NAME -- sh` |
| events in order | `kubectl get events --sort-by=.lastTimestamp` |
| the whole object | `kubectl get pod NAME -o yaml` |
| resource use | `kubectl top pods` |
| copy a file | `kubectl cp NAME:/tmp/report.csv ./report.csv` |

`describe` is the most important one. It shows the state of each container, the last exit code and, at the end, the **events**: short messages from the scheduler, the kubelet and the controllers. Most problems are explained there in plain words. Events are deleted after about an hour, so look soon.

After `exec`, the two dashes separate the options of kubectl from the command for the container.

### Getting exactly the fields you need

```bash
kubectl get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName
kubectl get deploy shop -o jsonpath='{.spec.template.spec.containers[0].image}'
kubectl get pods --field-selector=status.phase=Pending -A
kubectl wait --for=condition=Available deploy/shop --timeout=90s
```

`jsonpath` picks a field by its path, which is useful in scripts. `wait` blocks until a condition is true, and is far better than `sleep`.

### Exercise

Show the names and images of all pods in all namespaces that do not have the label `app`, and write the command that deletes all pods with the label `job=import` in the namespace `test`.

### Solution

```bash
kubectl get pods -A -l '!app' -o custom-columns=\
NAMESPACE:.metadata.namespace,NAME:.metadata.name,IMAGE:'.spec.containers[*].image'
kubectl delete pods -n test -l job=import
```

`!app` selects objects without this label. The quotes keep the shell from interpreting the exclamation mark. Before a delete with a selector, run `get` with the same selector to see what it would hit.

### Key points

- Labels connect objects: a Service and a Deployment find their pods only by selectors.
- Namespaces separate names, rights and limits, but not the network by themselves.
- `kubectl describe` with its events explains most problems.
- `kubectl logs --previous` shows the output of the run that crashed.

### Questions

Question: What is the difference between labels and annotations?
Answer: Labels identify objects and can be used in selectors, so Services, Deployments and people find objects by them. Annotations carry extra information for tools or people, can be long, and cannot be selected.

Question: Does a namespace isolate applications from each other?
Answer: It separates names, and it is the place where access rights, quotas and policies are attached. By itself it does not limit the network, so pods can reach pods in other namespaces. You need RBAC, quotas and network policies for real separation.

Question: Which kubectl command do you use first when a pod does not start, and why?
Answer: kubectl describe pod. It shows the state and reason of each container, the exit code and the events. The events tell whether scheduling, pulling the image, mounting a volume or a probe failed. The logs come next, but they exist only if the container started at all.

Question: What happens when you delete a namespace?
Answer: All objects in it are deleted: Deployments, Services, Secrets, volume claims and everything else. There is no way back. With the default setting of many storage classes, the data of the volumes is deleted as well.
