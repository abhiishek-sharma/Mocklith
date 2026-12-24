---
title: First steps with GitOps and Argo CD
level: basic
---

## What GitOps is and why teams use it
A team runs its services on Kubernetes. The build pipeline ends with `kubectl apply`. On Monday, somebody corrects a memory limit by hand during an incident. On Thursday, the pipeline runs again and overwrites it, and the incident is back. Nobody knows why, because the change was written down nowhere.

**GitOps** is a way to work that prevents this. The full desired state of the system is in Git, and a program makes the real state equal to it, again and again.

### The four principles

1. **Declarative.** You describe the result, for example "three copies of version 1.4", and not the steps.
2. **Versioned.** The description is stored in Git. Each change has an author, a time, a reason and often a review.
3. **Pulled automatically.** A program in the cluster fetches the description by itself.
4. **Reconciled continuously.** The program compares wish and reality all the time and corrects differences.

Kubernetes already works like this inside: a Deployment describes three pods, and a controller keeps them alive. GitOps extends the same idea to the outside. The source of the description is now Git.

### Push and pull

| Question | Push from a pipeline | Pull by an agent |
|---|---|---|
| who has access to the cluster | the build system | only the agent inside the cluster |
| manual change in the cluster | not noticed | shown, and can be undone |
| what is running now? | look into old pipeline logs | look into Git |
| new cluster | run all pipelines again | point the agent at Git |
| undo | run an old pipeline and hope | `git revert` |

The first row is about security. A build system runs code from many people and many packages. If it has administrator rights for production, one bad package can delete everything. With pull, the build system can only write into Git, and there a review can be demanded.

### What the agent does

**Argo CD** is such an agent for Kubernetes. In a loop, it does three things: read the wish from Git, read the reality from the cluster, and act on the difference. This program has the same three parts:

```python
wanted = {"web": {"image": "web:1.4", "replicas": 3},
          "worker": {"image": "worker:2.0", "replicas": 1}}
live = {"web": {"image": "web:1.4", "replicas": 5},
        "old-job": {"image": "job:0.9", "replicas": 1}}


def compare(wanted, live):
    plan = []
    for name in sorted(wanted.keys() | live.keys()):
        if name not in live:
            plan.append(("create", name))
        elif name not in wanted:
            plan.append(("remove", name))
        elif wanted[name] != live[name]:
            plan.append(("change", name))
    return plan


def apply(plan):
    for action, name in plan:
        if action == "remove":
            del live[name]
        else:
            live[name] = dict(wanted[name])


plan = compare(wanted, live)
print(plan)
apply(plan)
print("second run:", compare(wanted, live))
```

Output:
```text
[('remove', 'old-job'), ('change', 'web'), ('create', 'worker')]
second run: []
```

A difference between wish and reality is called **drift**. The second run finds none, so nothing happens. A loop like this can run every few minutes without harm.

### What it does not do

- It does not build images and does not run tests. For that you still need a pipeline (CI).
- It does not decide whether a version is good. A wrong wish in Git is carried out faithfully.
- It does not store passwords. Plain secrets do not belong into Git, and a later lesson shows the alternatives.
- It does not undo everything. If a new version changed the data in a database, a `git revert` brings back the program, but not the data.

### When it is worth it

GitOps fits when you run on Kubernetes, several people make changes, and you have more than one environment. For one small application that one person deploys twice a year, a script is enough. You also pay with discipline: during an incident, a change goes through Git, and this must be fast enough. If a review needs three hours, people will find a way around it.

**Flux** is another well-known agent with the same principles. Argo CD has a graphical page and its own user management. Flux consists of several small controllers and is used completely through Kubernetes objects. The way of thinking is the same.

### Exercise

A company has a pipeline with the steps test, build image, push image, `kubectl set image` in production. Describe the new way with GitOps. Which credential can be removed from the pipeline, and which new one does it need?

### Solution

New way: test, build image, push image, and then change the image tag in the repository with the manifests, directly or with a pull request. The agent in the cluster sees the commit and applies it. The pipeline no longer needs credentials for the cluster. It needs the right to write to this one repository. If it is stolen, the attacker can only create commits, which are visible and can be reviewed and reverted.

### Key points

- Git holds the wish, and an agent in the cluster makes the reality equal to it.
- Pull means that the build system needs no access to the cluster.
- Drift is a difference between Git and the cluster. The agent finds and corrects it.
- GitOps does not replace tests, builds or the management of secrets.

### Questions

Question: What is GitOps in two sentences?
Answer: The desired state of a system is described in Git, and every change goes through a commit. An agent compares this description with the running system all the time and corrects differences.

Question: Why is pull safer than push?
Answer: With push, the build system needs strong credentials for the cluster, and it runs a lot of foreign code. With pull, the agent lives in the cluster and only needs read access to Git. A stolen pipeline credential can then change only Git, where it is visible.

Question: What is drift, and how can it arise?
Answer: Drift means that the cluster differs from Git. It arises from manual changes with kubectl, from other programs that change objects, or from a failed deployment. A GitOps agent shows it and can undo it.

Question: Does GitOps make a rollback always easy?
Answer: For stateless services yes: git revert, and the agent restores the old manifests. Data is different. A migration that removed a column cannot be undone by a commit, so migrations must work with the old and the new version.

## Installing Argo CD and deploying a first application
Reading about GitOps takes an hour. Seeing it work takes ten minutes. You need a practice cluster, for example with `kind` or `minikube`, and a Git repository that the cluster can reach.

### Install it

```bash
kind create cluster --name gitops
helm install argocd oci://ghcr.io/argoproj/argo-helm/argo-cd \
  --namespace argocd --create-namespace
kubectl -n argocd rollout status deploy/argocd-server
kubectl -n argocd get pods
```

The project also publishes plain manifests, `install.yaml`, with each release. If you use them, apply them with `kubectl apply --server-side --force-conflicts`, because one of the objects is too large for the normal way. For real use, add a fixed version with `--version`, so that a second installation gives the same result.

You now have some pods. The most important ones are `argocd-server` (page and API), `argocd-repo-server` (reads Git) and `argocd-application-controller` (compares and applies). A later lesson looks inside.

### Log in

```bash
kubectl -n argocd port-forward svc/argocd-server 8080:443 &
argocd admin initial-password -n argocd
argocd login localhost:8080 --username admin --insecure
argocd account update-password
```

The first password is random and is stored in a Kubernetes Secret. Change it and delete this Secret. `--insecure` accepts the certificate that Argo CD made for itself. Use it only on your own machine. The same address in the browser shows the page.

### The repository

Create a repository with one folder:

```text
deploy/
  shop/
    deployment.yaml
    service.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 2
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      containers:
        - name: web
          image: nginx:1.28
          ports:
            - containerPort: 80
```

The Service is the usual one for port 80. There is nothing special about Argo CD in these files.

### The first application

```bash
argocd app create shop \
  --repo https://git.example.com/platform/deploy.git \
  --path shop \
  --dest-server https://kubernetes.default.svc \
  --dest-namespace shop \
  --sync-option CreateNamespace=true
argocd app get shop
```

`https://kubernetes.default.svc` means the cluster in which Argo CD itself runs. The application now appears with the state `OutOfSync` and `Missing`: Git wants objects that do not exist. By default, Argo CD only shows this. You must say go:

```bash
argocd app diff shop
argocd app sync shop
argocd app wait shop --health --timeout 120
```

`diff` shows what would change. `sync` applies it. `wait` ends when everything is healthy, or with an error after two minutes. In the page, you see a tree: the application, the Deployment, its ReplicaSet and the pods. A click on a pod shows events and logs.

For a private repository, you first add a credential with read rights, best with a key only for this repository:

```bash
argocd repo add git@git.example.com:platform/deploy.git \
  --ssh-private-key-path ./deploy_key
```

### See GitOps at work

1. Change `replicas` to 3 in Git, commit and push. After at most a few minutes, the state is `OutOfSync`. Press **Refresh** if you do not want to wait. Then sync.
2. Change something by hand: `kubectl -n shop scale deploy/shop --replicas=5`. The state is `OutOfSync` again, and the diff shows 5 instead of 3. A sync brings back 3.
3. Delete the Deployment with `kubectl`. The state is `Missing`. A sync creates it again.

Point 2 is the central experience: a change outside of Git has no future.

### Do it the GitOps way

You created the application with a command. So this application itself is not described in Git. This contradicts the principle. In practice, you write it as a YAML file, as the next lesson shows, and use `argocd app create` only for trying things out.

### Clean up

`argocd app delete shop` deletes the application **and** all objects that belong to it. With `--cascade=false`, only the application is removed, and the objects stay. Know this difference before you type it in production.

### Exercise

After `argocd app create`, a colleague waits for ten minutes and no pod appears. The page shows `OutOfSync` and `Missing` in yellow. Is something broken? Name two ways to get the pods.

### Solution

Nothing is broken. Without automated sync, Argo CD only reports the difference. Either start the sync by hand, with `argocd app sync shop` or the button, or switch on automated sync, for example with `argocd app set shop --sync-policy automated`. With the second way, later commits are applied without a click as well.

### Key points

- Argo CD runs in the cluster, reads Git and compares it with the live objects.
- By default, it shows differences and waits for a sync.
- Manual changes appear as `OutOfSync` and disappear with the next sync.
- Deleting an application normally deletes its objects too.

### Questions

Question: What happens after you create an application without a sync policy?
Answer: Argo CD reads the repository, compares it with the cluster and shows the state OutOfSync. It changes nothing until somebody starts a sync.

Question: Which access does Argo CD need to your Git repository?
Answer: Only read access, for example with a deploy key for one repository. It needs write access only if you use a function that commits, such as an image updater.

Question: How long does it take until Argo CD notices a commit?
Answer: It asks the repository regularly, about every two to three minutes by default. With a webhook from the Git server, it notices the commit within seconds. A manual refresh also works.

Question: What is the difference between refresh and sync?
Answer: Refresh reads Git and the cluster again and computes the difference. Sync changes the cluster so that it is equal to Git. A refresh never changes anything in the cluster.

## The Application object and repository layout
In Argo CD, everything turns around one object: the **Application**. It answers two questions. Where does the description come from? Where should it go? If you can read this object, you understand most of an existing setup.

### The full object

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop-prod
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: shop
  source:
    repoURL: https://git.example.com/platform/deploy.git
    targetRevision: main
    path: shop/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: shop
  syncPolicy:
    syncOptions:
      - CreateNamespace=true
```

- `metadata.namespace` is the namespace of **Argo CD**, not of your program. Beginners often mix this up with `destination.namespace`.
- `project` is a group with rules about allowed sources and targets. `default` allows everything, so use your own.
- `source` has the repository, the revision and the folder.
- `destination` has the cluster, by address or with `name`, and the namespace for all objects that do not name one themselves.
- The **finalizer** makes the deletion complete. If somebody deletes the Application, Kubernetes waits until Argo CD has removed all its objects. Without it, the objects stay in the cluster and belong to nobody.

### Revisions

| `targetRevision` | Meaning | Use |
|---|---|---|
| `main` or another branch | always the newest commit | normal for environments |
| `v1.4.2` | a tag | releases that you choose |
| a full commit hash | exactly this state | fixed, for example for foreign charts |
| `HEAD` | newest commit of the default branch | for tests |

A tag can be moved, a commit hash cannot. For something that must never change by itself, use the hash or protect the tags.

### Which files are read

Argo CD looks into the folder and decides by the content:

- a file `Chart.yaml`: Helm
- a file `kustomization.yaml`: Kustomize
- otherwise: all `.yaml`, `.yml` and `.json` files in the folder as plain manifests

With plain manifests, subfolders are ignored, unless you set `directory.recurse: true`. A file with `include` and `exclude` patterns can be selected or left out.

### Two repositories

Keep the manifests in another repository than the source code of the application:

- A change of the number of copies does not start a build.
- The pipeline that writes a new image tag does not start itself again.
- Other people may approve a deployment than a code change.
- The history of deployments is clean: each commit is one change of the system.

Small teams sometimes begin with one repository and a folder `deploy/`. That works, if the pipeline ignores changes in this folder.

### Folders, not branches, for environments

It looks natural to have a branch for test and a branch for production. In practice, this goes wrong. The branches differ for good reasons, such as another number of copies, and a merge brings these differences along. After a few months, nobody knows which difference is intended. Use folders on one branch:

```text
shop/
  base/            what all environments share
  test/            only the differences
  staging/
  prod/
```

You see all environments side by side. A `diff` between two folders shows how they differ. A promotion is a small change of one line in the folder `prod`.

### Applications in Git too

The Application objects are YAML files as well, so they belong into Git. Usually there is a folder `apps/` with one file for each. One first application, the **root application**, points at this folder. It creates all the others. This pattern is called **app of apps**. Only the root application is created by hand.

```text
apps/
  shop-prod.yaml
  shop-test.yaml
  monitoring.yaml
bootstrap/
  root.yaml        an Application with the path apps/
```

A new cluster then needs two commands: install Argo CD and apply `root.yaml`.

### Useful fields for later

`spec.revisionHistoryLimit` says how many old states are remembered, 10 by default. `spec.info` holds links for people, for example to the runbook. The annotation `argocd.argoproj.io/refresh: normal` triggers a new comparison.

### Exercise

Find three errors in this description: an Application lies in the namespace `shop`, has `destination.namespace: argocd`, `path: /shop/prod`, no finalizer and `targetRevision: main`. The team wonders why nothing appears in the page.

### Solution

1. The Application must be in the namespace `argocd`. By default, Argo CD ignores Application objects in other namespaces. This is why the page shows nothing.
2. The destination is the namespace of Argo CD. The shop would be installed there. It must be `shop`.
3. The path must be relative to the root of the repository, without a slash at the beginning: `shop/prod`.

The missing finalizer is not an error now, but when somebody deletes the Application, the objects stay behind.

### Key points

- An Application connects a source (repository, revision, path) with a destination (cluster, namespace).
- It lives in the namespace of Argo CD.
- Use folders for environments, not branches, and a separate repository for manifests.
- One root application can create all other applications.

### Questions

Question: What are the most important fields of an Application?
Answer: The project, the source with repository, revision and path, the destination with cluster and namespace, and the sync policy. Together they say what goes where and how it is applied.

Question: Why keep manifests in a different repository than the code?
Answer: A change of settings does not start a build, and a pipeline that writes the new image tag does not trigger itself. Rights and reviews can differ, and the history shows only deployments.

Question: Why are branches for each environment a bad idea?
Answer: Environments differ on purpose, and merges between branches mix these differences with real changes. The branches move apart, and nobody has an overview. Folders on one branch show all environments at once.

Question: An Application was deleted, but its pods are still running. Why?
Answer: It had no resources finalizer, or it was deleted without cascade. Then only the Application object disappears. Its objects stay in the cluster and are no longer managed.

## Sync status and health are two different answers
On a Friday, the page shows a green `Synced`, and the shop is down. How can this be? Argo CD answers two questions, and people often read only one of them.

### Two questions

- **Sync status:** is the cluster equal to Git?
- **Health:** do the objects work?

| Sync | Health | Example |
|---|---|---|
| `Synced` | `Healthy` | everything is as described and runs |
| `Synced` | `Degraded` | Git asks for an image that does not exist |
| `OutOfSync` | `Healthy` | a commit waits for the sync, the old version runs |
| `OutOfSync` | `Missing` | not applied yet |

The second row is the shop on Friday. Git had an error, and the cluster has this error too. The third row is normal before each deployment with manual sync.

### How the comparison works

Argo CD renders the manifests from Git and reads the live objects. But live objects always contain more: default values, a status, fields of other controllers. If every additional field counted, nothing would ever be `Synced`. So the comparison looks mainly at fields that Git names:

```python
def differences(wanted, live, path=""):
    found = []
    for key, value in wanted.items():
        here = f"{path}/{key}"
        if key not in live:
            found.append(f"{here}: missing")
        elif isinstance(value, dict):
            found += differences(value, live[key], here)
        elif value != live[key]:
            found.append(f"{here}: {live[key]} -> {value}")
    return found


wanted = {"spec": {"replicas": 3, "strategy": {"type": "RollingUpdate"}}}
live = {
    "spec": {"replicas": 5, "strategy": {"type": "RollingUpdate"},
             "revisionHistoryLimit": 10},
    "status": {"readyReplicas": 5},
}
print(differences(wanted, live))
```

Output:
```text
['/spec/replicas: 5 -> 3']
```

`revisionHistoryLimit` was added by Kubernetes, and Git does not mention it, so it is no difference. The consequence: if somebody adds a field by hand that Git does not mention, for example a label, the default comparison may not report it. If you want to own a field, write it into Git.

The real comparison is a bit smarter. It also takes into account what was applied last, so that a field removed from Git is noticed.

### Health of objects

| State | Meaning |
|---|---|
| `Healthy` | works |
| `Progressing` | not finished yet, may become healthy |
| `Degraded` | failed |
| `Suspended` | paused, for example a stopped CronJob or a waiting rollout |
| `Missing` | does not exist |
| `Unknown` | the health could not be determined |

Argo CD knows rules for the common kinds. A Deployment is healthy when all its new copies are available. It is `Degraded` when the rollout exceeded its deadline, which is ten minutes by default. A Service of type `LoadBalancer` waits for an address. A PersistentVolumeClaim must be bound.

The health of the application is the **worst** of its objects. One broken object makes the whole application red.

The health depends on your probes. If a pod has no readiness probe, Kubernetes calls it ready as soon as the process runs. Then Argo CD is green although every request fails.

For your own kinds, Argo CD knows no rule. Without one, a custom object does not count for the health. You can write a rule in the small language Lua:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: argocd-cm
  namespace: argocd
  labels:
    app.kubernetes.io/part-of: argocd
data:
  resource.customizations.health.example.com_Backup: |
    hs = { status = "Progressing", message = "Waiting" }
    if obj.status ~= nil and obj.status.phase == "Done" then
      hs.status = "Healthy"
      hs.message = "Backup finished"
    end
    return hs
```

For many well-known operators, such rules are already included.

### Reading a red application

1. Which object is red? The tree shows it, or `argocd app get shop`.
2. What does its message say? Health messages come from the conditions of the object.
3. Go one level deeper: Deployment, ReplicaSet, pod, events, log.
4. Compare: what changed in the last commit?

```bash
argocd app get shop
argocd app diff shop
argocd app history shop
argocd app logs shop --tail 50
```

### For pipelines

Many teams end a pipeline with `argocd app sync`. This only says that the objects were applied. Add `argocd app wait shop --sync --health --timeout 300`. The pipeline then fails if the new version does not become healthy. Alerts should watch both states too: `Degraded` for some minutes, and `OutOfSync` for some hours.

### Exercise

An application has been `Progressing` for 40 minutes. The Deployment is healthy. An Ingress in the tree shows a blue circle. The cluster is a laptop with `kind`. What is the reason, and does it matter?

### Solution

For an Ingress, Argo CD waits until it has an address in its status. On a laptop, no load balancer gives it one, so it stays in progress forever, and the application takes the worst state. The program itself works. Remedies: install an ingress controller that sets the address, or leave the Ingress out of this environment. In a cloud, the same picture would be a real hint that the controller does not work.

### Key points

- `Synced` means equal to Git. It does not mean that the program works.
- The comparison looks at the fields that Git names.
- The health of an application is that of its worst object, and it depends on good probes.
- In pipelines, wait for the health and not only for the sync.

### Questions

Question: Can an application be Synced and Degraded at the same time?
Answer: Yes. Git may contain a wrong image or a wrong setting, and the cluster has exactly that. The sync status compares with Git, while the health says whether the objects work.

Question: Somebody added a label by hand, and Argo CD still shows Synced. Why?
Answer: The comparison is based on the fields that Git defines. A field that Git never mentions is not a difference. Many fields are added by Kubernetes, so everything would always be out of sync otherwise.

Question: How does Argo CD know whether a custom resource is healthy?
Answer: It has built-in rules for many known kinds. For others, you write a rule in Lua in the ConfigMap argocd-cm that reads the status of the object. Without a rule, the object does not influence the health.

Question: All pods are green in Argo CD, but users get errors. How is this possible?
Answer: The health comes from Kubernetes conditions. Without a real readiness probe, a pod is ready as soon as its process runs. Also, Argo CD does not test the function from outside. For that you need probes, tests after the sync and monitoring.
