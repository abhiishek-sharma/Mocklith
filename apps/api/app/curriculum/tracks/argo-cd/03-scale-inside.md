---
title: Scale, security and the inside of Argo CD
level: advanced
---

## Many applications with ApplicationSet
You have 30 services, 3 environments and 4 clusters. That could be several hundred Application objects, which differ in few words. Writing them by hand leads to mistakes. An **ApplicationSet** creates them from a template and a list.

### Generator and template

```yaml
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: shop
  namespace: argocd
spec:
  goTemplate: true
  goTemplateOptions: ["missingkey=error"]
  generators:
    - list:
        elements:
          - env: test
            revision: main
          - env: prod
            revision: v1.4.2
  template:
    metadata:
      name: "shop-{{ .env }}"
    spec:
      project: shop
      source:
        repoURL: https://git.example.com/platform/deploy.git
        targetRevision: "{{ .revision }}"
        path: "shop/{{ .env }}"
      destination:
        server: https://kubernetes.default.svc
        namespace: "shop-{{ .env }}"
```

The **generator** delivers sets of parameters, and for each set the **template** gives one Application. `missingkey=error` stops with an error if a parameter is missing. Without it, you would get an application with a strange name such as `shop-<no value>`.

### The generators

| Generator | One application for each | Use |
|---|---|---|
| `list` | entry in the list | few fixed cases |
| `clusters` | registered cluster, chosen by labels | basic tools on every cluster |
| `git` with `directories` | folder in a repository | a new folder is a new application |
| `git` with `files` | file with parameters | a small description for each service |
| `pullRequest` | open pull request | preview environments |
| `scmProvider` | repository of an organization | one application for each repository |
| `matrix` | combination of two generators | services times clusters |
| `merge` | joined parameters with exceptions | general values, some overwritten |

Two of them combined, folders times clusters:

```yaml
generators:
  - matrix:
      generators:
        - git:
            repoURL: https://git.example.com/platform/deploy.git
            revision: main
            directories:
              - path: addons/*
              - path: addons/old-*
                exclude: true
        - clusters:
            selector:
              matchLabels:
                env: prod
```

This program does what the matrix does:

```python
from itertools import product

folders = ["addons/ingress", "addons/metrics", "addons/old-logs"]
clusters = [
    {"name": "eu-1", "env": "prod"},
    {"name": "us-1", "env": "prod"},
    {"name": "lab", "env": "test"},
]
chosen = [f for f in folders if not f.startswith("addons/old-")]
targets = [c["name"] for c in clusters if c["env"] == "prod"]
for folder, cluster in product(chosen, targets):
    print(f"{folder.split('/')[-1]}-{cluster}")
```

Output:
```text
ingress-eu-1
ingress-us-1
metrics-eu-1
metrics-us-1
```

If a cluster gets the label `env: prod`, two applications appear without any other change. If it loses the label, they **disappear with everything in them**.

### The danger

With one change of the template, you change all clusters at the same moment. And when an element leaves the generator, its application is deleted together with its objects. A wrong label or a renamed folder is enough. Protect yourself:

```yaml
spec:
  syncPolicy:
    preserveResourcesOnDeletion: true
    applicationsSync: create-update
```

- `preserveResourcesOnDeletion` leaves the objects in the cluster when an application is deleted.
- `applicationsSync: create-update` creates and changes applications but never deletes one.

Changes should reach the clusters in steps. The simplest way is a revision for each stage, as in the first example: production stays on a tag until you move it. **Progressive syncs** do it inside of one ApplicationSet with `strategy: RollingSync`: first the applications with the label `env: test`, and when they are healthy, the next group. Check whether this function must be switched on in your version.

### Preview environments

With the generator `pullRequest`, each open pull request gets its own application in its own namespace. When it is closed, everything is removed. Reviewers can try the change. Take care of costs with small sizes and a time limit, and give these environments no real data. For pull requests from strangers, this is dangerous, since foreign code would run in your cluster.

### ApplicationSet or app of apps

| Point | App of apps | ApplicationSet |
|---|---|---|
| Each application | written by hand, can be different | from one template |
| Good for | the start of a cluster, a few unequal applications | many equal ones |
| Overview | files in Git | the result is visible only in the cluster |

Many teams combine them: a root application creates some ApplicationSets.

### Exercise

A generator with `directories: apps/*` creates 25 applications. Somebody renames the folder `apps/billing` to `apps/invoicing`. What happens in production? How should they have done it?

### Solution

The application `billing` is deleted with all its objects, and `invoicing` is created anew. In between, the service is not available, and volumes with data can be lost. Better: set `preserveResourcesOnDeletion` and `create-update`. Create the new folder first, wait until the new application is healthy, move the traffic, and then remove the old one on purpose. For data, plan the move of the volumes separately.

### Key points

- A generator delivers parameters, and the template makes one application from each set.
- Removing an element deletes its application and its objects, unless you prevent it.
- One wrong template reaches all clusters at once, so use stages.
- `goTemplateOptions: ["missingkey=error"]` finds missing parameters early.

### Questions

Question: What does an ApplicationSet do?
Answer: It creates and updates Applications from a template. Generators such as list, clusters, Git folders or pull requests deliver the parameters. A new cluster or folder then leads to new applications without more work.

Question: What is the biggest risk of an ApplicationSet, and how do you reduce it?
Answer: The reach. A wrong template changes all clusters, and a missing element deletes applications. I use separate revisions or progressive syncs for stages, forbid deletions with create-update, and keep resources on deletion.

Question: How would you build preview environments for pull requests?
Answer: With the pull request generator. It creates an application in its own namespace for each open pull request, with the image of this commit. After closing, it is removed. I limit sizes and use no real data or secrets.

Question: When do you prefer app of apps?
Answer: For a small number of applications that differ from each other, and for the start of a cluster. Each application is a readable file. For many equal ones, the ApplicationSet saves the repetition.

## Projects, permissions and login for many teams
Argo CD usually has administrator rights in the clusters. So everybody who can use Argo CD freely is an administrator too, even without `kubectl`. If several teams share it, you must limit what each one can deploy, and who may press which button.

### Projects limit applications

An **AppProject** says what its applications may do:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AppProject
metadata:
  name: shop
  namespace: argocd
spec:
  sourceRepos:
    - https://git.example.com/shop/*
  destinations:
    - server: https://kubernetes.default.svc
      namespace: "shop-*"
  clusterResourceWhitelist: []
  namespaceResourceBlacklist:
    - group: ""
      kind: ResourceQuota
    - group: rbac.authorization.k8s.io
      kind: RoleBinding
  roles:
    - name: deployer
      policies:
        - p, proj:shop:deployer, applications, sync, shop/*, allow
```

- `sourceRepos`: only these repositories may be the source.
- `destinations`: only these clusters and namespaces are allowed as targets.
- `clusterResourceWhitelist`: objects without a namespace, for example ClusterRole, are allowed only if they stand here. Empty means none.
- `namespaceResourceBlacklist`: these kinds are forbidden. If a team could create a `RoleBinding`, it could give itself more rights.

The project `default` allows everything. In a shared system, change it so that it allows nothing. Then nobody lands there by mistake.

Never allow a team to use the namespace `argocd` as a target. Whoever may create Application objects there can choose any project, and all limits are gone. For the same reason, only the platform team may write into the repository with the Applications.

### RBAC limits people

The rights of people stand in the ConfigMap `argocd-rbac-cm`:

```yaml
data:
  policy.default: ""
  scopes: "[groups]"
  policy.csv: |
    p, role:shop-dev, applications, get, shop/*, allow
    p, role:shop-dev, applications, sync, shop/shop-test, allow
    p, role:shop-dev, logs, get, shop/*, allow
    p, role:shop-lead, applications, sync, shop/*, allow
    g, team-shop, role:shop-dev
    g, team-shop-leads, role:shop-lead
    g, team-shop-leads, role:shop-dev
```

A line with `p` has the role, the kind, the action, the object and `allow` or `deny`. For applications, the object is `project/application`. A line with `g` connects a group of the login system with a role.

This function follows the same rules: a `deny` wins, and without a fitting line the answer is no.

```python
from fnmatch import fnmatch

rules = [
    ("role:dev", "applications", "get", "shop/*", "allow"),
    ("role:dev", "applications", "sync", "shop/shop-test", "allow"),
    ("role:lead", "applications", "sync", "shop/*", "allow"),
    ("role:lead", "applications", "sync", "shop/shop-pay", "deny"),
]
groups = {"anna": {"role:dev"}, "ben": {"role:dev", "role:lead"}}


def may(user, kind, action, name):
    effects = {
        effect for role, k, a, pattern, effect in rules
        if role in groups[user] and k == kind and a == action
        and fnmatch(name, pattern)
    }
    return "allow" in effects and "deny" not in effects


print("anna syncs test:", may("anna", "applications", "sync", "shop/shop-test"))
print("anna syncs prod:", may("anna", "applications", "sync", "shop/shop-prod"))
print("ben syncs prod: ", may("ben", "applications", "sync", "shop/shop-prod"))
print("ben syncs pay:  ", may("ben", "applications", "sync", "shop/shop-pay"))
```

Output:
```text
anna syncs test: True
anna syncs prod: False
ben syncs prod:  True
ben syncs pay:   False
```

Important actions besides `get` and `sync` are `create`, `update`, `delete`, `override` (sync with other parameters than in Git) and `action/*` (for example a restart of a Deployment). `exec` opens a shell in a pod through the page. It is off by default, and it should stay off for production. Since version 3, reading logs needs its own right, `logs, get`.

Test your rules without a real login:

```bash
argocd admin settings rbac can role:shop-dev sync applications \
  shop/shop-prod --policy-file policy.csv
```

### Login

Connect Argo CD with the login service of the company by OIDC, directly or through the included component **Dex**. Then:

1. Groups come from the login service, and rights follow the team.
2. Switch off the user `admin` with `admin.enabled: "false"` in `argocd-cm`, after you have tested the login.
3. For pipelines, use a role in a project with a token that expires, not a person's account.

### Applications in the namespaces of teams

You can allow teams to keep Application objects in their own namespaces, with the setting `application.namespaces`. The project must name these namespaces in `sourceNamespaces`. Teams can then create applications by themselves, and Kubernetes rights decide who can write there. This is convenient, but only as safe as the project behind it.

### What to protect most

- **Write access to Git.** With GitOps, a merge is a deployment. Protect the main branch: reviews, required checks, no direct push, code owners for the folder `prod`.
- **The namespace `argocd`.** It holds the credentials of all clusters.
- **The page.** It should not be open to the whole internet.
- **Updates.** Argo CD is a strong target, so follow its security notes and update soon.

### Exercise

The team `search` may deploy only into `search-test` and `search-prod`, everybody in the team may sync the test environment, and only the leads may sync production. A developer notices that they can still change production through Git. Is this a hole?

### Solution

The project gets the destinations `search-test` and `search-prod` and the repository of the team. The roles are as in the example. With automated sync in production, however, a merge is enough for a deployment, and the button does not matter. So the real gate is the review in Git: a code owner rule for the folder `search/prod` that requires the approval of a lead. The rights in Argo CD protect only the actions in Argo CD.

### Key points

- An AppProject limits sources, targets and kinds. Roles limit the actions of people.
- Nobody except the platform team may write Applications into the namespace of Argo CD.
- With automated sync, whoever can merge can deploy. Protect the branch.
- Use single sign-on, switch off the admin account, and test rules with the command line.

### Questions

Question: What is an AppProject for?
Answer: It groups applications and limits them: which repositories, which clusters and namespaces, and which kinds of objects are allowed. It can also hold roles and time windows. So one team cannot deploy into the area of another.

Question: Why is write access to the argocd namespace so dangerous?
Answer: There are the Application objects and the credentials of all connected clusters. Whoever creates an Application there can choose any project and deploy anything with the rights of Argo CD. This is the same as being administrator everywhere.

Question: A developer may not press sync in production, but automated sync is on. Can they deploy?
Answer: Yes, if they can merge into the branch. The protection must therefore be in Git, with required reviews and code owners for production folders.

Question: How do you give a pipeline access to Argo CD?
Answer: With a role in a project that allows only what is needed, such as sync on one application, and an expiring token for this role. Better still, the pipeline only commits to Git and needs no access at all.

## Inside Argo CD: components, performance and recovery
Argo CD is itself an application on Kubernetes. If you know its parts, you know where to look when it becomes slow, and what you have to back up.

### The parts

| Component | Task | Under load |
|---|---|---|
| `application-controller` | compares, computes the health, syncs | memory and CPU grow with the number of objects |
| `repo-server` | fetches Git, runs Helm and Kustomize | CPU and disk grow with commits and charts |
| `server` | page, API, login | grows with the number of users |
| `redis` | cache for manifests and trees | can be lost at any time |
| `applicationset-controller` | creates applications | small |
| `notifications-controller` | sends messages | small |
| `dex` | connects login services | small, optional |

### What happens in one comparison

1. The controller has a timer for each application, about two to three minutes. A commit through a webhook, a change in the cluster or a click also starts it.
2. It asks the repo server for the manifests of a revision. The repo server looks into the cache. If nothing is there, it fetches the repository and renders.
3. The controller knows the live objects already. It keeps a **watch** open on each cluster and holds a copy in memory. So it need not ask the API server for each comparison.
4. It computes the difference and the health, and writes the result into the status of the Application.
5. If automated sync is on and there is a difference, it starts a sync.

Where is the state? Applications, projects and settings are **Kubernetes objects** in the namespace `argocd`. The wish is in Git. Redis is only a cache. So Argo CD needs no database of its own.

### Large repositories

The key for the cached manifests contains the commit. In a repository with 300 applications, each commit makes the cache of **all** applications invalid, even if only one file has changed. The repo server then renders 300 times. This is the most common reason for slowness. An annotation helps:

```yaml
metadata:
  annotations:
    argocd.argoproj.io/manifest-generate-paths: .;../base
```

It says which paths concern this application. If a commit changes nothing there, the old result is used. This works especially well together with webhooks. The effect in numbers:

```python
applications = 300
commits_per_hour = 40
seconds_per_render = 1.5
parallel = 10


def minutes(renders):
    return renders * seconds_per_render / parallel / 60


without = applications * commits_per_hour
with_paths = 2 * commits_per_hour
print(f"without paths: {without} renders, {minutes(without):.0f} min an hour")
print(f"with paths:    {with_paths} renders, {minutes(with_paths):.1f} min an hour")
```

Output:
```text
without paths: 12000 renders, 30 min an hour
with paths:    80 renders, 0.2 min an hour
```

### More measures in a good order

1. Webhooks instead of short intervals.
2. The annotation with the paths.
3. More copies of the repo server, and a limit for parallel renderings, so that it does not run out of memory.
4. Exclude kinds that change all the time and that nobody manages by Git. Version 3 already excludes some, such as `EndpointSlice` and `Lease`.
5. Divide the clusters over several controllers (**sharding**). Each one then handles some of the clusters. A single cluster is not divided.
6. Split a very large repository.

### One Argo CD or many

| Model | Advantage | Disadvantage |
|---|---|---|
| one central for all clusters | one page, one place for rights | a single point of failure, holds the keys of all clusters |
| one for each cluster | independent, no foreign keys | many installations, no common view |
| one for each group, for example test and production | a middle way | some more work |

A central instance connects a cluster with `argocd cluster add CONTEXT`. This creates a service account with wide rights there. Limit it to what is needed, or use the identity of the cloud instead of a long-lived token.

### If Argo CD fails

Your applications continue. Argo CD only applies descriptions, and Kubernetes does the rest. During the failure, there are only no new deployments and no self-healing. This is a strong argument for GitOps. In a high-availability installation, the server and the repo server have several copies, and Redis runs with several nodes.

### Backup and recovery

```bash
argocd admin export -n argocd > backup.yaml
argocd admin import -n argocd - < backup.yaml
```

The export contains applications, projects, settings and **secrets in readable form**, so protect the file. If everything is in Git, also the settings of Argo CD, recovery is simple: install, apply the root application, bring back the secrets. Practice this on an empty cluster. Attention with a second installation that points at the same clusters: both would then manage the same objects.

### Argo CD manages itself

It is common that an Application describes Argo CD itself. An update is then a commit. Read the upgrade notes of each version first, take one minor version after the other, and use server-side apply, since the definitions have become large. Do not switch on `prune` for this application without thinking. If a mistake stops Argo CD, you repair it with `kubectl` or `helm` by hand, so keep the commands ready.

### Numbers to watch

`argocd_app_info` has labels for the sync status and the health. From it you build alerts such as "production application degraded for 10 minutes". `argocd_app_reconcile` shows the time for comparisons, `workqueue_depth` how many wait, and `argocd_git_request_duration_seconds` the speed of Git.

### Exercise

Since the number of applications in one repository went from 50 to 400, it takes 20 minutes until a commit arrives. The repo server uses all its CPU, the controller is calm. Name the cause and three measures in a good order.

### Solution

Each commit makes the manifests of all 400 applications invalid, and the repo server renders them all again. First: the annotation `manifest-generate-paths`, so that only affected applications are rendered. Second: a webhook, so that the change is noticed at once and with the information which files changed. Third: more copies of the repo server. More memory for the controller would not help, because it is not the brake.

### Key points

- The controller compares, the repo server renders, the server shows, and Redis is only a cache.
- State lives in Git and in Kubernetes objects, so there is no separate database to back up.
- In large repositories, `manifest-generate-paths` brings the most.
- If Argo CD fails, the applications keep running.

### Questions

Question: Name the main components of Argo CD and their tasks.
Answer: The application controller compares Git with the cluster and syncs. The repo server fetches repositories and renders manifests. The API server offers the page, the API and the login. Redis caches. The ApplicationSet and notifications controllers do what their names say.

Question: What happens to your applications when Argo CD is down?
Answer: They keep running, because Kubernetes manages them. Only new deployments, self-healing and the overview are missing. After the restart, Argo CD compares again and catches up.

Question: Argo CD is slow with a large repository. What do you check?
Answer: Whether each commit causes a rendering of all applications. The annotation with the relevant paths and a webhook reduce this. Then the number of repo server copies, the time for rendering a chart and the duration of Git requests.

Question: What do you need to rebuild Argo CD after the loss of its cluster?
Answer: An installation of the same version, the settings, the projects and applications from Git or an export, and the credentials for repositories and clusters. If everything is described in Git, one root application restores the rest.

## Progressive delivery with Argo Rollouts
A normal Deployment replaces the pods step by step and looks only at readiness. If the new version answers but calculates wrong prices, all users have it after a minute. **Progressive delivery** gives a new version to few users first, measures, and then decides. Argo CD does not do this itself. Its sister project **Argo Rollouts** does.

### The Rollout object

A controller for Rollouts is installed in the cluster. A `Rollout` looks like a Deployment with a different strategy:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: shop
spec:
  replicas: 10
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      containers:
        - name: web
          image: registry.example.com/shop:1.5.0
  strategy:
    canary:
      steps:
        - setWeight: 10
        - pause: { duration: 5m }
        - analysis:
            templates:
              - templateName: error-rate
        - setWeight: 50
        - pause: { duration: 10m }
```

After the last step, the weight goes to 100. `pause: {}` without a duration waits until a person continues.

### Two strategies

| Question | Canary | Blue-green |
|---|---|---|
| idea | a growing share of the traffic | two complete sets, one switch |
| extra capacity | small | double |
| way back | reduce the share to 0 | switch back at once |
| both versions answer at the same time | yes, for a long time | only the preview |
| good for | many users, gradual trust | versions that must not be mixed |

With blue-green, `activeService` points at the current version and `previewService` at the new one. Testers use the preview address before the switch.

### Weight without a mesh

Without further help, the controller can control the share only by the **number of pods**. With 10 pods, 10 percent is one new pod. With 3 pods, 10 percent is not possible. For exact shares, it works together with something that divides the traffic: a service mesh, an ingress controller or the Gateway API. Then one new pod can receive exactly 1 percent.

### The analysis

An **AnalysisTemplate** asks a monitoring system and judges the answer:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata:
  name: error-rate
spec:
  metrics:
    - name: errors
      interval: 1m
      count: 5
      failureLimit: 1
      successCondition: len(result) > 0 && result[0] < 0.01
      provider:
        prometheus:
          address: http://prometheus.monitoring:9090
          query: |
            sum(rate(http_requests_total{app="shop",code=~"5.."}[2m]))
            / sum(rate(http_requests_total{app="shop"}[2m]))
```

It measures five times, once a minute. If more than one measurement fails, the rollout is **aborted**, and all traffic goes back to the old version. This simulation shows the whole run:

```python
def rollout(steps, error_rates, limit=0.01, allowed_failures=1):
    failures = 0
    rates = iter(error_rates)
    for kind, value in steps:
        if kind == "weight":
            print(f"new version gets {value}%")
        else:
            for _ in range(value):
                rate = next(rates)
                failures += rate >= limit
                if failures > allowed_failures:
                    print(f"error rate {rate:.1%}, abort, back to 0%")
                    return
            print("analysis passed")
    print("new version gets 100%")


steps = [("weight", 10), ("measure", 3), ("weight", 50), ("measure", 3)]
rollout(steps, [0.002, 0.004, 0.001, 0.003, 0.09, 0.12])
```

Output:
```text
new version gets 10%
analysis passed
new version gets 50%
error rate 12.0%, abort, back to 0%
```

The fifth measurement was already bad, with 9 percent, but one failure is allowed, because a single value can be chance. The sixth is the second failure, and the rollout stops. Half of the traffic went to the bad version for a short time, and with a plain Deployment it would have been all of it.

### Good measurements

- Compare the new version with the **old one at the same time**, not only with a fixed number. If the database is slow for everybody, the new version is not guilty.
- The new version needs enough requests. With 1 percent of 100 requests a minute, there is one request a minute, and this says nothing. Decide by numbers of requests, not only by time.
- Watch technical values (errors, delay) and at least one business value, such as orders per minute.
- Make sure that the query separates the versions, for example by the label `rollouts-pod-template-hash`. The query above mixes both versions, so a bad canary with 10 percent is hidden by the good majority.

### Together with Argo CD

Argo CD applies the changed Rollout object, and the controller for Rollouts runs the steps. During this time, the application is `Progressing`, in a pause without end it is `Suspended`, and after an abort it is `Degraded`.

After an abort, Git still says 1.5.0, and 1.4.2 is running. The state is still `Synced`, since the object itself is equal to Git. So you finish the case with a `git revert` or a corrected version.

```bash
kubectl argo rollouts get rollout shop --watch
kubectl argo rollouts promote shop
kubectl argo rollouts abort shop
```

### Conditions and limits

Both versions run at the same time, so the database and all interfaces must fit both. A change of the database that only the new version understands makes a canary impossible. Queue consumers and scheduled jobs are not controlled by the traffic: a new consumer takes its share of the messages from the first moment. For features, **feature flags** in the application are often finer: you deploy the code for all and switch the function on for a few users.

### Exercise

A service gets 20 requests a minute. The team uses 5 percent for 5 minutes and the condition "error rate below 1 percent". Twice, broken versions went through. Why, and how do you change the plan?

### Solution

5 percent of 20 requests are one request a minute, so five in total. A version that fails for every tenth request passes such a test in more than half of the cases. Better: a larger share, for example 50 percent, for a longer time, until at least some hundred requests have been counted. Or artificial requests from a test tool that go directly to the new version before real users get it. For so little traffic, blue-green with good automatic tests is often the better choice.

### Key points

- Rollouts replaces the Deployment and adds steps, shares and measurements.
- Exact shares need a mesh, an ingress controller or the Gateway API.
- An analysis needs enough requests and must separate the new from the old version.
- After an abort, Git still contains the bad version, so correct it there.

### Questions

Question: What is the difference between canary and blue-green?
Answer: Canary sends a growing share of the real traffic to the new version and measures. Blue-green starts a complete second set, tests it and switches all traffic at once. Blue-green needs double capacity but never mixes versions for users.

Question: How does an automatic rollback work with Argo Rollouts?
Answer: During the steps, an analysis asks for metrics, for example the error rate. If the result breaks the condition too often, the controller aborts and sends all traffic back to the old version, which is still running. Git must then be corrected by a revert.

Question: Why can a canary release miss a serious error?
Answer: Too few requests reach the new version, the query mixes both versions, or the error appears only later or for special users. So decide by the number of requests, compare both versions, and watch business values as well.

Question: Which condition must the database fulfill for a canary release?
Answer: Its schema must work with the old and the new version at the same time. So additions come first and removals in a later release, when no old version is running any more.

## Finding faults in Argo CD
Problems with GitOps have a big advantage: each step leaves a trace. The commit, the rendered manifest, the difference, the result of the sync, the events of the object. The skill is to find out at which step it stops.

### Five stations

```text
Git --> render --> compare --> apply --> run
 1        2           3          4        5
```

| Station | Sign | Look at |
|---|---|---|
| 1 Git | the old revision is shown | webhook, branch, credentials |
| 2 render | `ComparisonError`, status `Unknown` | message, Helm or Kustomize on your own machine |
| 3 compare | `OutOfSync` without end | `argocd app diff` |
| 4 apply | sync failed | sync result for each object |
| 5 run | `Degraded` or `Progressing` | events and logs of the pod |

First always run `argocd app get shop`. It shows the revision, the conditions, the last sync and the state of every object.

### Station 1 and 2: Git and rendering

| Message | Cause |
|---|---|
| `authentication required` | wrong or expired credential for the repository |
| `unable to resolve 'main' to a commit SHA` | branch or tag does not exist |
| `app path does not exist` | wrong `path`, or a slash at the beginning |
| `failed to generate manifest ... helm template` | missing value or error in the template |
| `rpc error ... context deadline exceeded` | rendering takes too long, large repository |

Render on your own machine with the same version of the tools: `helm template shop ./shop -f prod.yaml` or `kustomize build shop/prod`. If this works and Argo CD fails, compare the versions. `argocd app manifests shop --source git` shows what Argo CD itself has rendered. After a change in a chart that has the same version number, the cache may still hold the old one. A **hard refresh** (`argocd app get shop --hard-refresh`) removes it.

### Station 4: the sync fails

| Message | Cause and way out |
|---|---|
| `field is immutable` | for example the selector of a Deployment; delete the object on purpose, or use a new name |
| `the server could not find the requested resource` | definition is missing; see the lesson about waves |
| `metadata.annotations: Too long` | use `ServerSideApply=true` |
| `namespaces "shop" not found` | `CreateNamespace=true`, or an object for the namespace |
| `is not permitted in project` | kind, repository or target is not allowed in the AppProject |
| `admission webhook ... denied the request` | a rule of the cluster refuses the object; read its text |
| `forbidden: User ... cannot create` | missing rights of the service account in the target cluster |

For fields that cannot be changed, there is the option `Replace=true` together with `Force=true`. Argo CD then deletes the object and creates it again. For a Deployment this means an outage, for a volume the loss of data. Use it only for single objects and on purpose.

### Station 5: the program does not run

From here on, it is normal Kubernetes work: `kubectl describe pod`, `kubectl logs --previous`, events. Argo CD is only the messenger. Typical reasons are a wrong image tag, a missing Secret, too little memory or a probe that fails.

### Things that hang

**A sync that never ends.** A hook Job or an object in a wave does not become healthy. The result of the sync names what it is waiting for. Stop with `argocd app terminate-op shop`.

**An application that cannot be deleted.** The finalizer waits until all objects are gone. One of them has its own finalizer whose controller no longer exists, or the target cluster cannot be reached. Find the remaining object and repair its cause. Only if the cluster is really gone, remove the finalizer of the application:

```bash
kubectl -n argocd patch application shop --type merge \
  -p '{"metadata":{"finalizers":null}}'
```

After this, nobody cleans up what is left.

**Always `Progressing`.** An Ingress or a load balancer without an address, or a Deployment that is not finished.

### A decision helper

```python
def next_step(revision_ok, rendered, synced, sync_failed, health):
    if not revision_ok:
        return "Git: webhook, branch, credentials, then refresh"
    if not rendered:
        return "render locally with the same tool version"
    if sync_failed:
        return "read the sync result of the failed object"
    if not synced:
        return "look at the diff: who else writes this field?"
    if health != "Healthy":
        return "Kubernetes: events and logs of the red object"
    return "Argo CD is fine: look at DNS, ingress, the program"


print(next_step(True, False, False, False, "Unknown"))
print(next_step(True, True, False, True, "Healthy"))
print(next_step(True, True, True, False, "Degraded"))
print(next_step(True, True, True, False, "Healthy"))
```

Output:
```text
render locally with the same tool version
read the sync result of the failed object
Kubernetes: events and logs of the red object
Argo CD is fine: look at DNS, ingress, the program
```

### Log files of Argo CD

If many applications have trouble at the same time, the problem is Argo CD itself or a cluster connection. Look at the log of the component for the station: repo server for rendering, application controller for comparing and syncing, server for login and page. `argocd cluster list` shows whether the connections work.

### Exercise

An application shows `Synced` and `Healthy` with yesterday's revision. The developer merged one hour ago. The page says `Last refresh: a minute ago`. Another application from the same repository has the new revision. What do you check?

### Solution

Credentials and Git work, since the other application is up to date. So the difference is in this Application. Its `targetRevision` may be a tag or another branch. Or the merge went to another branch than expected. `argocd app get shop` shows the target revision and the commit in use. If the annotation `manifest-generate-paths` is set, there is a third possibility: the changed file is outside of these paths, so the commit is seen as not relevant for this application.

### Key points

- Find the station first: Git, render, compare, apply or run.
- Render on your own machine with the same version to find template errors.
- Immutable fields need a new object. Do it on purpose, not with a general force.
- Removing a finalizer leaves objects behind, so it is the last resort.

### Questions

Question: An application is in the state Unknown with a ComparisonError. What does this mean?
Answer: Argo CD could not build or read the wanted state, so it cannot compare. Usually Git access, the path or the rendering with Helm or Kustomize fails. The message names the reason, and rendering locally shows it as well.

Question: A sync fails with field is immutable. What do you do?
Answer: Some fields, such as the selector of a Deployment, cannot be changed after creation. The object must be created again, best under a new name with a clean move of the traffic. Forcing a replace deletes the old object first and causes an outage.

Question: An application hangs while it is being deleted. How do you proceed?
Answer: The finalizer waits for remaining objects. I look for the object that is still there, usually because of its own finalizer or a missing controller, and repair that. Only if the target cluster no longer exists do I remove the finalizer of the application.

Question: Many applications suddenly show Unknown. Where do you look?
Answer: Not at the single applications but at the common part: the connection to Git, the repo server, or the connection to the cluster. The logs of these components and argocd cluster list show which one fails.
