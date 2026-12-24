---
title: Everyday work with Argo CD
level: intermediate
---

## Automated sync, pruning, self-heal and rollback
With manual sync, a person presses a button for each deployment. After some weeks of trust, you want merged changes to arrive by themselves. Argo CD has three switches for this. Each one gives it more power, so you should know what each one can destroy.

### The three switches

```yaml
spec:
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    retry:
      limit: 5
      backoff:
        duration: 10s
        factor: 2
        maxDuration: 3m
    syncOptions:
      - PruneLast=true
```

- `automated` applies new commits without a click.
- `prune` **deletes** objects that are no longer in Git. Without it, they stay, and the application is `OutOfSync`.
- `selfHeal` undoes manual changes in the cluster, usually within seconds. Without it, automated sync reacts only to new commits.

`prune` and `selfHeal` are off by default, because both can surprise you. A good way to introduce them: first `automated` alone in the test environment, then `selfHeal`, then `prune`, and production at the end.

### What can go wrong with prune

Somebody moves a folder and forgets to change the path in the Application, or a wrong commit removes ten files. With `prune`, the live objects are deleted a minute later. There are several protections:

- If the source suddenly contains **no** objects at all, automated sync refuses to delete everything. You must allow it with `allowEmpty: true`. Do not.
- An annotation protects single objects:

```yaml
metadata:
  annotations:
    argocd.argoproj.io/sync-options: Prune=false,Delete=false
```

`Prune=false` prevents the deletion by a sync. `Delete=false` keeps the object even when the whole application is deleted. Use both for volumes with data and for namespaces.

- `Prune=confirm` waits for the confirmation of a person before this object is deleted.
- `PruneLast=true` deletes only at the end, after everything else is healthy.

### Self-heal in an incident

At night, somebody scales a service by hand from 3 to 10 to save it. Ten seconds later, there are 3 again. Self-heal does what it was told. So the team needs a known way for emergencies: change Git quickly (a review by one person is enough at night), or switch off automated sync for this one application, and switch it on again afterwards.

```bash
argocd app set shop-prod --sync-policy none
argocd app set shop-prod --sync-policy automated --self-heal --auto-prune
```

If the Application itself is managed by a root application with self-heal, your change is undone as well. Then the change must happen in Git or at the root.

### Failed syncs

If a sync fails, for example because a webhook does not answer, Argo CD can try again. `retry` sets how often and with which pauses. When all attempts have failed, automated sync does not start again for the same commit with the same settings. This prevents an endless loop. You need a new commit or a manual sync. The pauses grow like this:

```python
def pauses(limit, duration, factor, maximum):
    result = []
    for attempt in range(limit):
        result.append(min(duration * factor**attempt, maximum))
    return result


waits = pauses(limit=5, duration=10, factor=2, maximum=180)
print("pauses in seconds:", waits)
print("gives up after about", sum(waits), "seconds of waiting")
```

Output:
```text
pauses in seconds: [10, 20, 40, 80, 160]
gives up after about 310 seconds of waiting
```

### Going back to the old version

The right way is Git:

```bash
git revert --no-edit HEAD
git push
```

The history then shows that a change was made and taken back. Argo CD applies the old state.

There is also `argocd app rollback shop 12`, which goes to an earlier entry of the history. Argo CD **refuses** this while automated sync is on, because the next comparison would bring back the bad version from Git. Use it with manual sync, when Git is out of reach, and correct Git afterwards.

> A revert restores objects, not data. If the new version ran a migration that deletes a column, the old program does not work any more. Split such changes: first add the new column, then move the program, and remove the old column in a later release.

### Forbidding changes at certain times

A **sync window** in a project allows or forbids syncs by time, for example no automated deployments on Friday evening:

```yaml
spec:
  syncWindows:
    - kind: deny
      schedule: "0 16 * * 5"
      duration: 62h
      timeZone: Europe/Berlin
      applications: ["*-prod"]
      manualSync: true
```

`manualSync: true` still allows a person to sync by hand in an emergency.

### Exercise

An application has `automated: {}` without more settings. A developer deletes `cronjob.yaml` from Git and merges. Another one changes the number of copies with `kubectl`. What happens in each case, and what does the page show?

### Solution

The CronJob stays in the cluster and goes on running, because `prune` is off. The page shows `OutOfSync` and marks the object as one that needs pruning. The manual change of the copies also stays, because `selfHeal` is off, and the state is `OutOfSync` too. The next commit that changes the application starts a sync, and this sets the copies back. The CronJob remains even then.

### Key points

- `automated` reacts to commits, `selfHeal` to changes in the cluster, and `prune` deletes what left Git.
- Protect data with `Prune=false,Delete=false`.
- Undo a release with `git revert`. The rollback command is refused while automated sync is on.
- Agree on a fast way for emergencies before you switch on self-heal.

### Questions

Question: What is the difference between automated sync and self-heal?
Answer: Automated sync applies new commits. Self-heal also reacts when the live state changes without a commit, for example through kubectl, and restores the state from Git.

Question: Why is prune off by default?
Answer: It deletes live objects that are missing in Git. A moved folder or a wrong path could remove a running system. You switch it on when the team knows the effect, and protect volumes and namespaces with annotations.

Question: How do you roll back with GitOps?
Answer: With git revert and a merge, so that Git stays the truth. Argo CD then applies the old manifests. Its own rollback command works only without automated sync, because Git would otherwise restore the bad version at once.

Question: A manual change in the cluster disappears after a few seconds. What is the reason, and what should the person do?
Answer: Self-heal restores the state from Git. The change must be made in Git. In an emergency, the team can switch off automated sync for the application, repair it, and then write the change into Git.

## Kustomize, Helm and several sources
Three environments differ in few lines: the number of copies, the image tag, the host name. Copying all files three times means that every change must be made three times. Two tools solve this, and Argo CD knows both. The Kubernetes and Helm courses explain the tools themselves. Here you learn how Argo CD uses them.

### Kustomize

A **base** holds the common files, and an **overlay** for each environment holds the differences:

```yaml
# shop/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: shop
resources:
  - ../base
images:
  - name: registry.example.com/shop
    newTag: "1.4.2"
replicas:
  - name: shop
    count: 5
configMapGenerator:
  - name: shop-settings
    literals:
      - LOG_LEVEL=info
```

The Application only names the folder `shop/prod`. Argo CD finds the `kustomization.yaml` and builds the result. You can see it in advance with `kubectl kustomize shop/prod`.

`configMapGenerator` adds a checksum of the content to the name, such as `shop-settings-7g2k`. A new content gives a new name, and so the pods restart with the new settings. The old ConfigMaps are left over, and `prune` removes them. This is a good reason to use it.

### Helm

```yaml
spec:
  source:
    repoURL: https://charts.example.com
    chart: shop
    targetRevision: 2.3.1
    helm:
      releaseName: shop
      valuesObject:
        replicas: 5
        image:
          tag: "1.4.2"
```

With a chart from a chart repository, you use `chart` instead of `path`, and `targetRevision` is the version of the chart. If the chart lies in Git, you use `path` and list files with `valueFiles`.

The important point: Argo CD uses Helm only to **render** the templates. It calls `helm template` and applies the result itself. This has consequences:

| Topic | With `helm install` | With Argo CD |
|---|---|---|
| `helm list` | shows the release | shows nothing |
| rollback | `helm rollback` | `git revert` |
| hooks | run by Helm | translated into hooks of Argo CD |
| `lookup` in a template | reads the cluster | returns nothing |
| `randAlphaNum` in a template | new value at each upgrade | new value at **each comparison** |

The last row is a famous trap. A chart that creates a random password gives another result each time it is rendered. The application is never `Synced`, and with self-heal the password changes all the time. Give the value from outside, or let the chart use an existing Secret.

### Values from another repository

Often the chart comes from others, and your values are in your own repository. For this, an Application can have several **sources**:

```yaml
spec:
  sources:
    - repoURL: https://charts.example.com
      chart: monitoring
      targetRevision: 61.2.0
      helm:
        valueFiles:
          - $values/monitoring/prod/values.yaml
    - repoURL: https://git.example.com/platform/deploy.git
      targetRevision: main
      ref: values
```

The second source has the name `values` and creates no objects. `$values` in the first one points at its root. So the version of the chart and your settings are both in Git.

Do not use several sources to put different programs into one application. They would then share one state and one history.

### Which tool to choose

- **Kustomize** for your own services with few differences. The files stay normal Kubernetes YAML.
- **Helm** for foreign software and for your own services if many of them look the same and only values change.
- Both together are possible: Kustomize can process the output of a chart. Use this only when you really need to change something that the chart does not allow.

This model shows why overlays are easier to keep than copies. The base has the common values, and each environment only its own:

```python
def merge(base, extra):
    result = dict(base)
    for key, value in extra.items():
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = merge(result[key], value)
        else:
            result[key] = value
    return result


base = {"replicas": 1, "image": "shop:1.4.2", "limits": {"cpu": 1, "mem": 256}}
overlays = {"test": {}, "prod": {"replicas": 5, "limits": {"mem": 1024}}}
for name, extra in overlays.items():
    print(name, merge(base, extra))
```

Output:
```text
test {'replicas': 1, 'image': 'shop:1.4.2', 'limits': {'cpu': 1, 'mem': 256}}
prod {'replicas': 5, 'image': 'shop:1.4.2', 'limits': {'cpu': 1, 'mem': 1024}}
```

### See the result before the merge

A reviewer sees a change of one line in `base`, but it affects all environments. Let the pipeline render both versions and show the difference in the pull request:

```bash
git worktree add -q ../main origin/main
kustomize build ../main/shop/prod > old.yaml
kustomize build shop/prod > new.yaml
diff -u old.yaml new.yaml
```

Argo CD offers `argocd app diff shop-prod --revision my-branch` for the same purpose, if the pipeline may talk to it. Some teams go further and commit the rendered manifests into a separate branch, so that Git shows exactly what reaches the cluster.

### Parameters outside of Git

`argocd app set shop -p image.tag=1.5` overwrites a value in the Application. If this Application is not in Git, nobody sees it in the repository. Use it for tests only.

### Exercise

An application with a chart is always `OutOfSync`. The diff shows only one Secret, whose value `password` is different at each refresh. Explain the cause and give a solution that also works in five years.

### Solution

The chart creates the password with a random function, and Argo CD renders the chart at each comparison. Ignoring the difference would hide it, but the next sync could still write a new password. The lasting solution: create the Secret outside of the chart, for example from a secret store by an operator, and tell the chart to use it, often with a value such as `existingSecret`. Then the chart contains nothing random any more.

### Key points

- Argo CD recognizes Kustomize and Helm by the files in the folder.
- Helm is used only for rendering, so there is no release and no `helm rollback`.
- Random values in a chart lead to an endless difference.
- With several sources, a foreign chart can use values from your own repository.

### Questions

Question: You deploy a chart with Argo CD, and helm list shows nothing. Why?
Answer: Argo CD renders the chart with helm template and applies the objects itself. Helm stores no release in the cluster. History and rollback are in Git and Argo CD.

Question: When do you choose Kustomize and when Helm?
Answer: Kustomize for own services whose environments differ in a few fields, because the files stay plain YAML. Helm for foreign software and for many similar services that differ only in values.

Question: What is a problem with charts that generate random values?
Answer: Argo CD renders at each comparison, so each time there is another value, and the application is never synced. The value must come from outside, for example from an existing Secret.

Question: How can you use a public chart with values from your own Git repository?
Answer: With several sources. One source is the chart with a fixed version, the other is the Git repository with a ref name. The value file is then addressed with this name as a variable.

## Order in a sync: phases, hooks and waves
A new version needs a new column in the database. If the pods start before the migration, they fail. An operator must exist before its custom resources. A sync normally applies everything at once, so you need a way to give an order.

### Phases

A sync has phases: `PreSync`, `Sync`, `PostSync`, and `SyncFail` if something went wrong. Normal objects belong to `Sync`. An object with a **hook** annotation runs in the phase that it names:

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: shop-migrate
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation
spec:
  backoffLimit: 1
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: registry.example.com/shop:1.5.0
          command: ["./shop", "migrate"]
```

- If the Job fails, the sync ends. The new Deployment is **not** applied, and the old version goes on.
- `BeforeHookCreation` deletes the old Job before the next one is created. It is the default. A Job cannot be changed after its creation, so without a deletion the next sync would fail.

| Hook | Use |
|---|---|
| `PreSync` | migrations, backups, checks |
| `Sync` | together with normal objects, for special cases |
| `PostSync` | tests after the deployment, messages |
| `SyncFail` | clean up, alarm |
| `PostDelete` | clean up after the application was deleted |
| `PreDelete` | work before the deletion, since version 3.3 |

| Deletion policy | The hook object is deleted |
|---|---|
| `BeforeHookCreation` | before the next hook is created |
| `HookSucceeded` | after success |
| `HookFailed` | after a failure |

For the search after errors, keep failed Jobs: use the first or the second policy, not the third.

### A migration must be repeatable

A sync can run many times: after each commit, by hand, after a failure. So the hook runs many times too, also when nothing about the database has changed. Migration tools keep a table of steps already done and do nothing the second time. A hand-written `ALTER TABLE` without a check fails at the second run and blocks all deployments.

And while the migration runs, the **old** version is still working. The changed database must fit both versions.

### Waves

Inside a phase, **sync waves** give an order. The annotation holds a number. Lower numbers come first, the default is 0, and negative numbers are allowed.

```yaml
metadata:
  annotations:
    argocd.argoproj.io/sync-wave: "-1"
```

Argo CD applies one wave, waits until its objects are healthy, and then begins the next. Within a wave, it sorts by kind: namespaces first, then network rules, service accounts, configuration, and later workloads and custom resources. So many simple cases need no waves at all.

```python
objects = [
    ("Sync", 0, "Deployment/shop"),
    ("PreSync", 0, "Job/migrate"),
    ("Sync", -1, "Deployment/operator"),
    ("PostSync", 0, "Job/smoke-test"),
    ("Sync", 1, "Cache/shop"),
    ("PreSync", -1, "Job/backup"),
]
phases = ["PreSync", "Sync", "PostSync"]
healthy = {name: True for _, _, name in objects}
healthy["Deployment/operator"] = False

for phase, wave, name in sorted(objects, key=lambda o: (phases.index(o[0]), o[1])):
    print(f"{phase:9}{wave:3}  {name}")
    if not healthy[name]:
        print("not healthy, the sync stops here")
        break
```

Output:
```text
PreSync   -1  Job/backup
PreSync    0  Job/migrate
Sync      -1  Deployment/operator
not healthy, the sync stops here
```

When objects are pruned, the waves run backwards: the highest number is removed first.

### Custom resources and their definitions

If a commit contains a CustomResourceDefinition and an object of this new kind, the first check fails, because the cluster does not know the kind yet: `the server could not find the requested resource`. Argo CD handles a definition in the **same** application by itself. If the definition is created by an operator that starts later, add an annotation to the object:

```yaml
metadata:
  annotations:
    argocd.argoproj.io/sync-options: SkipDryRunOnMissingResource=true
```

Better, put the operator and the objects that use it into two applications.

### Waves between applications

With app of apps, you can give waves to the Application objects. But since version 1.8, Argo CD has no built-in health rule for the kind Application. The root application then considers a child finished as soon as it is created, and does not wait. If you need the waiting, add a health rule for `argoproj.io_Application` in `argocd-cm`. It is a few lines in Lua that take over the health of the child.

### Do not overdo it

It is tempting to order all services: first the database, then the users, then the orders, then the shop. This makes every deployment slow, and it hides a weakness. In operation, a neighbor can disappear at any moment, and nobody orders the restart then. Services should wait and try again by themselves. Use waves only for real conditions: definitions, operators, migrations.

### Exercise

After each deployment, a test should call `http://shop/health`. If it fails, the team wants to see it. Write the hook. What happens with the new version if the test fails?

### Solution

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  generateName: shop-smoke-
  annotations:
    argocd.argoproj.io/hook: PostSync
    argocd.argoproj.io/hook-delete-policy: HookSucceeded
spec:
  backoffLimit: 2
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: test
          image: curlimages/curl:8.10.1
          args: ["--fail", "--max-time", "5", "http://shop/health"]
```

`PostSync` runs only when all objects are healthy. If the test fails, the sync is marked as failed, and the Job stays for the search. The new version is **still running**. A hook does not roll back. For an automatic way back, you need a tool such as Argo Rollouts, which a later lesson shows.

### Key points

- Hooks run Jobs before, during or after a sync. A failed `PreSync` keeps the old version.
- Hooks run at every sync, so they must be safe to repeat.
- Waves order objects within a phase and wait for their health.
- Use an order only for real conditions, not for all services.

### Questions

Question: How do you run a database migration with Argo CD?
Answer: As a Job with a PreSync hook. The new pods are applied only after it succeeds. The migration must be repeatable and must fit the old version too, which still runs in this moment.

Question: What is the difference between a hook and a sync wave?
Answer: A hook puts an object into a phase such as PreSync or PostSync and is meant for Jobs that run at every sync. A wave is a number that orders objects within a phase. Argo CD waits for the health of one wave before the next.

Question: A PostSync test fails. Is the deployment rolled back?
Answer: No. The sync is marked as failed, but the new version keeps running. A rollback needs a revert in Git, or a progressive delivery tool that judges the new version during the rollout.

Question: You use app of apps with waves, but all applications start at the same time. Why?
Answer: Argo CD has no built-in health check for the Application kind, so a child counts as finished when it is created. Add a health rule for this kind in argocd-cm, and the root will wait.

## Differences that never end
An application should be `Synced`, but it returns to `OutOfSync` again and again. With self-heal, it is even worse: Argo CD writes a field, another program writes it back, and both fight all day. This is one of the most frequent problems in practice, and it has only a few causes.

### Who else writes?

| Cause | Example |
|---|---|
| an autoscaler | changes `spec.replicas` |
| an admission webhook | adds a sidecar, a label or a certificate |
| the API server | writes `1000m` as `1`, or adds default values |
| an operator | completes fields of its custom resource |
| the template | random values, the current date |
| a second application | manages the same object |

First look: `argocd app diff shop`. The path of the field usually tells you who it was. If not, the object itself knows, because Kubernetes records the writers of each field:

```bash
kubectl get deploy shop -n shop -o yaml --show-managed-fields | less
```

### Best solution: do not name the field

If the autoscaler owns the number of copies, **remove** `replicas` from the manifest in Git. A field that is not in Git is not compared. One warning: when you remove it for the first time, a moment with one copy is possible, since the default is 1. Check it in the test environment first.

### Ignoring a field

If you cannot remove the field, for example in a foreign chart, ignore it:

```yaml
spec:
  ignoreDifferences:
    - group: apps
      kind: Deployment
      jsonPointers:
        - /spec/replicas
    - group: admissionregistration.k8s.io
      kind: MutatingWebhookConfiguration
      jqPathExpressions:
        - .webhooks[].clientConfig.caBundle
    - group: "*"
      kind: "*"
      managedFieldsManagers:
        - kube-controller-manager
  syncPolicy:
    syncOptions:
      - RespectIgnoreDifferences=true
```

- `jsonPointers` names one exact path. A `/` inside of a name is written as `~1`.
- `jqPathExpressions` can address list elements by their content.
- `managedFieldsManagers` ignores all fields that a certain program owns.

There is a trap: `ignoreDifferences` affects only the **comparison**. When a sync runs for another reason, it still writes the value from Git. `RespectIgnoreDifferences=true` also leaves the field alone during the sync. Without it, each deployment sets the copies back to the value in Git, and the service has too few copies for some minutes. This program shows both cases:

```python
def sync(git, live, ignored, respect):
    result = dict(live)
    for field, value in git.items():
        if field in ignored and respect:
            continue
        result[field] = value
    return result


git = {"image": "shop:1.5", "replicas": 2}
live = {"image": "shop:1.4", "replicas": 9}
print("without:", sync(git, live, {"replicas"}, respect=False))
print("with:   ", sync(git, live, {"replicas"}, respect=True))
```

Output:
```text
without: {'image': 'shop:1.5', 'replicas': 2}
with:    {'image': 'shop:1.5', 'replicas': 9}
```

Ignore as little as possible. Whoever ignores all of `/spec` is blind to real drift.

### Server-side apply

Normally, `kubectl apply` stores the whole manifest in an annotation, to know later what was removed. For large objects, this fails with `metadata.annotations: Too long`. With **server-side apply**, the API server keeps track of who owns which field. You switch it on with an option:

```yaml
syncOptions:
  - ServerSideApply=true
```

It solves the problem with large definitions, and several programs can share an object more cleanly. For a single object, there is the annotation `argocd.argoproj.io/sync-options: ServerSideApply=true`. In addition, the comparison itself can be done on the server (`ServerSideDiff`), and then defaults and webhooks are taken into account.

### Two applications, one object

Argo CD marks each object with the name of its application. Since version 3, it uses an annotation for this by default (`argocd.argoproj.io/tracking-id`). Before that, it was the label `app.kubernetes.io/instance`, which other tools also use. If two applications contain the same object, you get a `SharedResourceWarning`, and they fight. The solution is to decide who owns it. Usually it is a namespace or a common ConfigMap that belongs into an application of its own.

### Objects that Argo CD does not know

Objects that exist in the namespace but in no application are not a difference. Argo CD does not touch them. If you want to find them, use a project with **orphaned resources** monitoring. It lists objects without an owner.

An object that some controller creates and marks with your label can appear as additional and in need of pruning. The annotation `argocd.argoproj.io/compare-options: IgnoreExtraneous` removes it from the overall state.

### Exercise

A Deployment has `cpu: 1000m` in Git, and an autoscaler works between 3 and 12 copies. Git says `replicas: 3`. At each release, the service is slow for five minutes. The page is always `Synced`, because `/spec/replicas` is ignored. What happens, and what is the best repair?

### Solution

The comparison ignores the copies, so the state is green. But the sync of the release writes 3 copies, although there were 10. The autoscaler needs some minutes to come back to 10. The best repair is to remove `replicas` from Git, because the autoscaler is the owner. If this is not possible, set `RespectIgnoreDifferences=true`. The value `1000m` is harmless, since Argo CD knows that it equals `1`.

### Key points

- Endless differences mean that somebody else writes the same field. Find out who.
- The best solution is to leave the field out of Git.
- `ignoreDifferences` affects the comparison. For the sync, you also need `RespectIgnoreDifferences=true`.
- An object must belong to only one application.

### Questions

Question: A Deployment with an autoscaler is always OutOfSync. What do you do?
Answer: Remove replicas from the manifest, because the autoscaler owns this field. If that is impossible, ignore the path and set RespectIgnoreDifferences, so that a sync does not reset it.

Question: What does ignoreDifferences do, and what does it not do?
Answer: It removes a field from the comparison, so it does not cause OutOfSync. A sync that runs for another reason still applies the value from Git, unless RespectIgnoreDifferences is set.

Question: When do you need server-side apply?
Answer: When an object is too large for the annotation of the last applied state, typically large custom resource definitions, or when several programs manage different fields of one object.

Question: How does Argo CD know which application an object belongs to?
Answer: It writes a tracking mark into the object. Since version 3, this is an annotation by default, earlier it was a label. If two applications claim the same object, there is a warning about a shared resource.

## From a commit to production: images and promotion
You have a repository with code and one with manifests. A developer merges a change in the code. How does the new version reach the test environment and later production? Argo CD does not care about this part, so you design it.

### The chain

1. The pipeline of the code tests, builds the image and pushes it with a **unique tag**, for example the short commit hash.
2. Something writes the new tag into the repository with the manifests, in the folder `test`.
3. Argo CD applies it in the test environment.
4. After the checks, the same tag is written into `staging` and later into `prod`, by a pull request.
5. Argo CD applies it there.

The image is built **once** and moves through all environments. If you build again for production, you run something that nobody has tested.

### Never use the tag latest

With `image: shop:latest`, Git does not change when a new image appears. Argo CD sees no difference and does nothing. Nobody can say which version runs, and a revert has nothing to go back to. A unique tag solves all three. Even stricter is a **digest**, `shop@sha256:...`, which cannot be moved.

### Who writes the tag

**The pipeline.** The most direct way:

```bash
git clone https://git.example.com/platform/deploy.git && cd deploy
cd shop/test
kustomize edit set image registry.example.com/shop="registry.example.com/shop:$TAG"
git commit -am "shop: deploy $TAG to test"
git pull --rebase && git push
```

`git pull --rebase` matters, because other pipelines write into the same repository. If the push still fails, repeat it. The pipeline has a token that may write only here.

**An image updater.** The project **Argo CD Image Updater** watches the registry and writes new tags into Git by a rule, for example "newest version 1.x". The pipeline then needs no access to the manifests. In return, the registry decides what is deployed, so whoever may push images may also deploy.

**A bot for dependencies.** Such a bot opens a pull request for each new version. This fits foreign charts and images well.

### Promotion

A promotion copies the tag from one folder to the next. This program does it for simple text files and shows what the reviewer needs to see:

```python
import re

files = {
    "test": "images:\n  - name: shop\n    newTag: \"a41f9c2\"\n",
    "staging": "images:\n  - name: shop\n    newTag: \"a41f9c2\"\n",
    "prod": "images:\n  - name: shop\n    newTag: \"77b0e13\"\n",
}
order = ["test", "staging", "prod"]


def tag(env):
    return re.search(r'newTag: "(\w+)"', files[env])[1]


def promote(source, target):
    if order.index(target) - order.index(source) != 1:
        return f"refused: {source} -> {target} skips a stage"
    old, new = tag(target), tag(source)
    if old == new:
        return f"{target} already runs {new}"
    files[target] = files[target].replace(old, new)
    return f"{target}: {old} -> {new}"


print(promote("test", "prod"))
print(promote("test", "staging"))
print(promote("staging", "prod"))
```

Output:
```text
refused: test -> prod skips a stage
staging already runs a41f9c2
prod: 77b0e13 -> a41f9c2
```

The pull request for production contains one changed line. The text of it should say which changes of the code are between the two tags. For many services and many stages, there are tools that automate promotion, such as **Kargo**.

### What is allowed to be different

Between environments, only sizes and addresses should differ, not the structure. If the test environment has no cache and production has one, you test another system. New settings are added in all folders in the same pull request, with their own values.

### Speed

Argo CD asks Git regularly, about every two to three minutes. A **webhook** from the Git server to `/api/webhook` makes it react in seconds. Set the shared secret for the webhook, so that nobody else can send such calls.

From the merge to the running pod, these times add up: pipeline, commit into the manifests, webhook, sync, start of the pods. If the whole chain needs more than ten to fifteen minutes, people begin to work around it. Measure it.

### Telling people

The **notifications** of Argo CD send messages to a chat or a Git server. Useful triggers are `on-deployed`, `on-sync-failed` and `on-health-degraded`. An application subscribes with an annotation:

```yaml
metadata:
  annotations:
    notifications.argoproj.io/subscribe.on-sync-failed.slack: team-shop
```

A message back to the commit in Git is even better: the developer sees at the commit whether it runs.

### Exercise

A team has one pipeline: it builds `shop:latest`, commits nothing and calls `argocd app sync shop`. Developers complain: "Sometimes nothing happens." Explain it and list the changes.

### Solution

The manifest does not change, so the Deployment does not change, and Kubernetes starts no new pods. Sometimes a pod restarts for another reason and pulls the new image, which makes it look random. Changes: a unique tag for each build, a commit of this tag into the repository with the manifests, automated sync instead of the command, and `argocd app wait --health` or a notification for the result. As a side effect, `git log` now shows when which version was deployed.

### Key points

- Build an image once, give it a unique tag, and move the same tag through the environments.
- The pipeline ends with a commit into the manifests, and not with access to the cluster.
- Production changes by a pull request with a small, readable difference.
- `latest` hides changes from Git and from Argo CD.

### Questions

Question: A developer merges code. Describe the way to production with GitOps.
Answer: The pipeline tests, builds an image with a unique tag and commits the tag to the test folder of the manifest repository. Argo CD deploys it there. After checks, a pull request copies the tag to staging and to production, and Argo CD applies each merge.

Question: Why does a new image with the tag latest not lead to a deployment?
Answer: The text in Git stays the same, so there is no difference, and the Deployment is not changed. Use a unique tag or a digest that is written into Git for each version.

Question: What is an advantage and a risk of an image updater?
Answer: The pipeline needs no right to write into the manifests, and new versions arrive by themselves. But the registry then decides what runs. Whoever can push an image can deploy it, so it fits test environments better than production.

Question: Two pipelines commit into the manifest repository at the same time, and one fails. How do you solve it?
Answer: Fetch and rebase before the push, and repeat a few times on failure. Since each pipeline changes only its own file, there are no real conflicts. A lock in the pipeline system is an alternative.

## Secrets without plain text in Git
GitOps says that everything is in Git. Security says that passwords must not be in Git. Both are right, and this conflict must be solved before the first real application goes live. A Kubernetes Secret in a repository is no solution, because its values are only encoded with base64, which anybody can read.

### Two families of solutions

**Family 1: encrypted in Git.** The repository contains the secret, but only in encrypted form. Something in the cluster decrypts it.

**Family 2: only a reference in Git.** The secret is in a store outside, and Git only says where. An operator fetches it.

| Tool | Family | Who can decrypt |
|---|---|---|
| Sealed Secrets | encrypted | only a controller in this one cluster |
| SOPS with age or a cloud key | encrypted | everyone with the key |
| External Secrets Operator | reference | the operator, by the rights of the store |
| Vault Secrets Operator, CSI driver | reference | by the rights in Vault |

### Sealed Secrets

A controller in the cluster owns a key pair. With the public key, everybody can encrypt, but only the controller can decrypt:

```bash
kubectl create secret generic shop-db --dry-run=client -o yaml \
  --from-file=password=./password.txt \
  | kubeseal --format yaml > shop/prod/db-sealed.yaml
```

The file can be committed. In the cluster, the controller turns the `SealedSecret` into a normal Secret. It is easy to start with, because you need no other system. Weak points: each cluster has its own key, so you need a separate file for each. You must back up the key, or nobody can read the files after the loss of the cluster. And changing a value is work by hand.

### References to a store

```yaml
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: shop-db
spec:
  refreshInterval: 1h
  secretStoreRef:
    kind: ClusterSecretStore
    name: company-store
  target:
    name: shop-db
  data:
    - secretKey: password
      remoteRef:
        key: prod/shop/db
        property: password
```

Git contains only names. The operator logs in to the store with the identity of the cluster, reads the value and creates the Secret `shop-db`. If the value changes in the store, the Secret follows within an hour. There is one place for rights, logs and changes. The price is the store itself, which must be running.

For teams with a secret store, this is the usual choice.

### Do not decrypt inside of Argo CD

There are plugins that insert secrets while Argo CD renders the manifests. The documentation of Argo CD advises against it, for these reasons:

- The rendered manifests, now with readable secrets, are stored in the cache of Argo CD (Redis).
- Argo CD needs access to all secrets of all teams, so it becomes the most valuable target.
- A new value in the store is not a new commit, so it arrives only with a new rendering.

With an operator in the target cluster, Argo CD never sees a secret value.

### Pods must notice a change

The Secret has a new value, but the pods read it only at the start. Three ways lead to a restart: a checksum of the content in an annotation of the pod template, a generated name as with Kustomize, or a small controller such as **Reloader** that watches Secrets. With values from a store, the first two do not work, because the value is not in Git. So you need the third way or a program that reads the file again.

### Finding secrets that slipped in

A check before each commit and in the pipeline looks for typical patterns. This small version shows the idea:

```python
import base64
import re

files = {
    "values.yaml": "logLevel: info\ndbPassword: example-only-123\n",
    "secret.yaml": "kind: Secret\ndata:\n  token: "
    + base64.b64encode(b"example-token").decode() + "\n",
    "external.yaml": "kind: ExternalSecret\nkey: prod/shop/db\n",
}


def findings(text):
    found = []
    if re.search(r"^kind: Secret$", text, re.M):
        found.append("a plain Secret object")
    for name in re.findall(r"(\w*(?:password|token)\w*): *\S+", text, re.I):
        found.append(f"value for {name}")
    return found


for name, text in files.items():
    print(name, findings(text) or "ok")
```

Output:
```text
values.yaml ['value for dbPassword']
secret.yaml ['a plain Secret object', 'value for token']
external.yaml ok
```

Real scanners know hundreds of patterns. If something is found that was already pushed, change the secret at its source. Removing the file is not enough, because it stays in the history.

### Secrets of Argo CD itself

Argo CD needs credentials for repositories and for other clusters. They are Kubernetes Secrets in the namespace `argocd`, with labels such as `argocd.argoproj.io/secret-type: repository`. You can create them with the same operator. Whoever can read Secrets in this namespace controls all connected clusters, so give this right to very few people.

### Exercise

A company has 4 clusters, a cloud secret manager and 30 services. One team suggests Sealed Secrets, another the External Secrets Operator. Decide, and name one situation in which you would decide differently.

### Solution

I take the External Secrets Operator. The store already exists, one value can serve several clusters, rights and logs are in the store, and a change happens in one place. With Sealed Secrets, up to 120 files would have to be encrypted again for each change that concerns all clusters. I would choose Sealed Secrets for a single cluster without an external store, for example for a small project or a place without a connection to the cloud.

### Key points

- A Kubernetes Secret in Git is plain text for everybody who can read the repository.
- Either commit encrypted values, or commit references and let an operator fetch the values.
- Do not let Argo CD insert secrets while rendering, because they end in its cache.
- After a change of a secret, the pods need a restart or must read it again.

### Questions

Question: How do you manage secrets with GitOps?
Answer: Not as plain Secrets in Git. Either encrypted, for example with Sealed Secrets or SOPS, or as references that an operator resolves from a store such as Vault or a cloud secret manager. With an existing store, I prefer references, because rights, logs and rotation are in one place.

Question: Why is it a problem if Argo CD inserts the secrets during rendering?
Answer: The rendered manifests are cached in Redis with readable values, and Argo CD needs access to all secrets. An operator in the target cluster avoids both, because Argo CD only sees references.

Question: What do you have to back up with Sealed Secrets?
Answer: The private keys of the controller. Without them, a new cluster cannot decrypt the files in Git. They must be stored in a safe place outside of the cluster.

Question: The password in the store was changed, the Kubernetes Secret has the new value, but the pods use the old one. Why?
Answer: Environment variables are read only at the start of a container. The pods need a restart, for example by a controller that watches Secrets, or the application must read a mounted file again.
