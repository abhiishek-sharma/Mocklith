---
title: Using charts
level: basic
---

## What Helm adds to Kubernetes, and a first release
An application on Kubernetes is rarely one file. A web service needs a Deployment, a Service, an Ingress, a ConfigMap and perhaps five more objects. With plain `kubectl apply` you must keep these files together yourself, change them for each environment, and remember what to delete when the application goes away. **Helm** treats all of it as one package.

### Three words

- A **chart** is the package. It contains templates of Kubernetes objects and default settings.
- **Values** are the settings. You give your own, and the rest comes from the defaults.
- A **release** is one installation of a chart in a cluster, with a name and a history. You can install the same chart several times under different names.

Think of the chart as the recipe with some open choices, the values as your choices, and the release as the finished result that runs.

Helm is a program on your computer or in your pipeline. It fills in the templates, sends the finished objects to the Kubernetes API, and stores a record of the release in the cluster. No part of Helm runs in the cluster. (Very old versions had a server part named Tiller. It has been gone since Helm 3.) Helm uses the same login file as `kubectl` and has exactly your rights, no more.

### A first release

You need a cluster, for example a local one, and the `helm` program. Then:

```bash
helm version
helm create hello
helm install web ./hello --namespace demo --create-namespace
helm list --namespace demo
kubectl get deployments,services --namespace demo
```

`helm create` makes a working example chart in the folder `hello`. `helm install` takes the name of the release, `web`, and the chart. The output ends with **notes**, a text from the chart that tells you what to do next.

```text
NAME: web
NAMESPACE: demo
STATUS: deployed
REVISION: 1
```

`deployed` means that Kubernetes accepted the objects. It does not mean that the pods run. For that, look at `kubectl get pods`, or use the option `--wait`, which a later lesson explains.

A release belongs to a namespace. `helm list` shows only the present one, and `helm list -A` shows all. Most confusion of beginners ends with the words "wrong namespace".

### Charts made by others

Charts come from two kinds of places:

```bash
# a chart repository: an index file on a web server
helm repo add example https://charts.example.com
helm repo update
helm search repo example/redis --versions
helm install cache example/redis --version 21.3.0

# an OCI registry: the same registry that holds container images
helm install cache oci://registry.example.com/charts/redis --version 21.3.0
```

For a repository, `helm repo add` stores a short name on your computer, and `helm repo update` downloads the present list. If a new version is not found, you probably forgot the update. A registry needs neither, but you must know the full address.

Always give `--version`. Without it, Helm takes the newest stable version, so the same command can install something different next week.

### Read before you install

A chart from the internet runs with your rights and can create anything you can. Look at it first:

```bash
helm show chart example/redis --version 21.3.0
helm show values example/redis --version 21.3.0 > defaults.yaml
helm template cache example/redis --version 21.3.0 > rendered.yaml
helm pull example/redis --version 21.3.0 --untar
```

`show values` prints all settings with their comments. This is the most useful documentation of any chart. `template` prints the finished Kubernetes objects without a cluster. Read them for three things: which rights the chart asks for (`ClusterRole`), where its images come from, and whether it stores data in volumes.

### Helm or something else

| Need | Fits |
|---|---|
| Install software of others with settings | Helm |
| Give your own software to many teams or customers | Helm |
| Small differences between two environments of one application | Kustomize or Helm |
| One small application, one environment | plain YAML |
| Software that must be operated, such as a database with failover | an operator, often installed with Helm |

### Exercise

You want to install version 8.2.1 of a chart `example/mail` as the release `newsletter` in the namespace `marketing`. Write the commands to look at its settings, to see the objects it would create, and to install it.

### Solution

```bash
helm show values example/mail --version 8.2.1
helm template newsletter example/mail --version 8.2.1 -n marketing
helm install newsletter example/mail --version 8.2.1 \
  -n marketing --create-namespace
```

`-n` is short for `--namespace`. The same version stands in all three commands, so you install what you have read.

### Key points

- A chart is the package, values are the settings, and a release is an installed copy with a history.
- Helm runs outside the cluster and has the rights of your own login.
- A release belongs to a namespace.
- Always name the version of the chart, and read its values and rendered objects first.

### Questions

Question: What are a chart, a release and a repository?
Answer: A chart is a package of templates and default values. A release is one installation of a chart in a namespace, with a name and numbered revisions. A repository or an OCI registry is a place from which charts are downloaded.

Question: What problem does Helm solve that kubectl apply does not?
Answer: It treats many objects as one unit with a version and a history. You can install, upgrade, roll back and remove them together, and change settings through values without editing files. With kubectl apply, I have to track all of that myself.

Question: helm install says STATUS deployed, but the application does not work. How can that be?
Answer: Deployed only means that the API server accepted the objects. The pods can still fail, for example because of a wrong image name. I look at the pods, or use `--wait`, so that Helm waits until they are ready.

Question: Does Helm need special rights in the cluster?
Answer: Helm has no part in the cluster and uses the credentials of the person or pipeline that starts it. It needs the rights to create the objects of the chart, and to read and write Secrets in the namespace, where it stores the release.

## Values: changing a chart without editing it
The defaults of a chart are never exactly right. You need two copies instead of one, another image, a real host name. You do not edit the chart for that. You give your own values, and Helm lays them over the defaults.

### A values file

The chart has defaults in its `values.yaml`:

```yaml
replicaCount: 1
image:
  repository: registry.example.com/hello
  tag: "1.0.0"
  pullPolicy: IfNotPresent
ingress:
  enabled: false
  hosts:
    - host: chart.example.com
resources: {}
```

Your own file holds only what differs:

```yaml
# values-prod.yaml
replicaCount: 3
image:
  tag: "1.4.2"
ingress:
  enabled: true
  hosts:
    - host: hello.example.com
```

```bash
helm upgrade --install web ./hello -n demo -f values-prod.yaml
```

Do not copy the complete default file and change three lines in it. Then nobody can see your choices, and when a new chart version changes a default, your old copy hides it.

### How values are merged

- **Dictionaries are merged** key by key. In the example, `image.repository` stays as in the defaults, because you gave only `tag`.
- **Lists are replaced** completely. Your `hosts` list replaces the default list. You cannot change just the second item of a list from a values file.
- **`null` removes** a key of the defaults. `pullPolicy: null` makes it disappear.

Here is this rule as a short program:

```python
def merge(defaults, own):
    result = dict(defaults)
    for key, value in own.items():
        if value is None:
            result.pop(key, None)
        elif isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = merge(result[key], value)
        else:
            result[key] = value
    return result


defaults = {"image": {"name": "hello", "tag": "1.0"}, "hosts": ["a", "b"], "x": 1}
own = {"image": {"tag": "1.4"}, "hosts": ["c"], "x": None}
print(merge(defaults, own))
```

Output:
```text
{'image': {'name': 'hello', 'tag': '1.4'}, 'hosts': ['c']}
```

### Several sources

You can give more than one file, and single values on the command line. From weak to strong:

1. `values.yaml` in the chart
2. each `-f` file, from left to right, so the last file wins
3. `--set` and its relatives

```bash
helm upgrade --install web ./hello -n demo \
  -f values-common.yaml -f values-prod.yaml --set image.tag=1.4.3
```

This order suits a pipeline: common settings, then the environment, then the one value that the build knows.

### The set options

| Option | Use |
|---|---|
| `--set a.b=1` | one value, the type is guessed |
| `--set-string a.b=1` | the same, always as text |
| `--set-file cert=ca.pem` | the content of a file |
| `--set-json 'tolerations=[{"key":"gpu"}]'` | lists and structures |

`--set` has its own small syntax, and it surprises people:

- `--set hosts[0].host=x` sets an item of a list, and `--set names={a,b}` sets a list.
- A comma separates two values. A comma inside a value needs a backslash: `a\,b`.
- A dot in a key needs one too: `--set 'annotations.example\.com/team=web'`.
- Types are guessed. `--set tag=1234567` becomes a number, and `--set enabled=false` a boolean. An image tag that has only digits must be given with `--set-string`.

If you need more than two or three `--set` options, write a file. It can be reviewed and has no syntax of its own.

### What a release really uses

```bash
helm get values web -n demo
helm get values web -n demo --all
helm get manifest web -n demo
```

The first shows only what you gave. With `--all`, you see the final result with the defaults. `get manifest` prints the objects as Helm sent them.

### A trap in upgrades

On an upgrade, what happens to values that you gave last time?

- If you give **any** value (`-f` or `--set`), Helm starts again from the defaults of the chart and your new values. What you gave earlier and do not repeat is lost.
- If you give **no** value at all, Helm reuses the values of the last release.

So this sequence sets the replicas back to 1:

```bash
helm install web ./hello --set replicaCount=3
helm upgrade web ./hello --set image.tag=1.4.3
```

`--reuse-values` takes the old values as the base. But it also ignores new defaults of a new chart version, so templates can fail on keys that are missing. `--reset-then-reuse-values` starts from the new defaults and lays the old values over them. The best way needs none of these: keep all values in files in Git and pass them every time.

### Exercise

The defaults are `cache: {enabled: true, size: 1Gi}` and `args: ["--fast", "--quiet"]`. You pass a file with `cache: {size: 5Gi}` and `args: ["--slow"]`, and `--set cache.enabled=false`. What are the final values?

### Solution

```yaml
cache:
  enabled: false
  size: 5Gi
args:
  - --slow
```

The dictionary `cache` is merged, so both changes apply. The list is replaced, so the two default arguments are gone. If you want to keep `--quiet`, you must repeat it in your list.

### Key points

- Dictionaries are merged, lists are replaced, and `null` removes a default.
- Strength grows from the chart's defaults over `-f` files, left to right, to `--set`.
- An upgrade with any value forgets the values of the last one, so pass all files each time.
- Use `--set-string` for image tags, and `helm get values` to see what a release uses.

### Questions

Question: In which order are values applied?
Answer: First the defaults in the chart's values.yaml, then the files given with -f from left to right, then the --set options. Later sources win. Dictionaries are merged, but a list is replaced as a whole.

Question: After an upgrade with only --set image.tag, the number of replicas went back to the default. Why?
Answer: When any value is given, Helm starts from the chart's defaults and the new values, and drops what was set in the previous release. I pass the complete values files in every upgrade instead of relying on earlier commands.

Question: What is the problem with --reuse-values when the chart version changes?
Answer: It uses the old final values as the base, so new default keys of the new chart are missing. Templates that expect them can fail or behave wrongly. `--reset-then-reuse-values`, or passing the full files, avoids this.

Question: Why is it a bad idea to copy the whole values.yaml of a chart into your own file?
Answer: My real choices disappear among hundreds of default lines. When a new version changes a default, for example for security, my copy silently keeps the old value. A small file with only the differences stays readable and lets new defaults through.

## Upgrades, history, rollback and removal
A release lives for years. It gets new versions and new settings, and sometimes an upgrade goes wrong at the worst moment. Helm keeps a history for this.

### Upgrade

```bash
helm upgrade --install web ./hello -n demo -f values-prod.yaml \
  --wait --timeout 5m
```

`--install` creates the release if it does not exist yet, so one command serves both cases. This is what pipelines use.

Each successful or failed upgrade creates a new **revision**, a number that counts up from 1. Helm stores for each revision the chart, the values and the finished objects.

```bash
helm history web -n demo
```

```text
REVISION  STATUS      CHART        APP VERSION  DESCRIPTION
1         superseded  hello-0.1.0  1.0.0        Install complete
2         superseded  hello-0.1.0  1.0.0        Upgrade complete
3         deployed    hello-0.2.0  1.4.2        Upgrade complete
```

| Status | Meaning |
|---|---|
| `deployed` | the present revision |
| `superseded` | an older one that was replaced |
| `failed` | this upgrade did not finish |
| `pending-upgrade`, `pending-install`, `pending-rollback` | in progress, or interrupted |
| `uninstalled` | removed, but the history was kept |

By default, Helm keeps the last 10 revisions. The option `--history-max` changes that.

### Waiting

Without `--wait`, Helm ends as soon as the API accepted the objects, and a pipeline is green although the pods crash. With `--wait`, Helm waits until the Deployments have ready pods, the volumes are bound, and so on. If this takes longer than `--timeout` (5 minutes by default), the upgrade is marked as failed.

Failed does not mean undone. The new objects stay in the cluster in whatever state they are. For an automatic way back, use `--rollback-on-failure`. In Helm 3 this option was named `--atomic`, and the old name still works in Helm 4 with a warning. For a first installation that fails, it removes the release again.

The name of the pods matters too. `--wait` is only as good as the readiness probe of your application. Without a probe, a pod counts as ready as soon as its process runs.

### Rollback

```bash
helm rollback web 2 -n demo --wait
```

Helm takes the stored objects of revision 2 and applies them again. This creates a **new** revision, number 4, with the description "Rollback to 2". The history only grows. Without a number, Helm goes to the previous revision.

What a rollback does not do:

- It does not restore data. A changed database schema, deleted records and messages in a queue stay as they are.
- It does not bring back an image tag that was overwritten in the registry. If revision 2 used the tag `latest`, you get today's `latest`. Use fixed tags.
- It does not touch things outside the release, such as objects made by hand.
- It does not change your files in Git. If the pipeline runs again, it installs the bad version once more. Correct Git first or at once after.

### Seeing the difference first

A widely used plugin, `helm-diff`, compares the running release with the planned one:

```bash
helm diff upgrade web ./hello -n demo -f values-prod.yaml
```

Without a plugin, two commands of `kubectl` and Helm help:

```bash
helm template web ./hello -n demo -f values-prod.yaml \
  | kubectl diff -n demo -f -
```

Show this in every change request for production. Reviewers understand a difference in objects much better than a difference in templates.

### Uninstall

```bash
helm uninstall web -n demo
helm uninstall web -n demo --keep-history
```

This deletes all objects of the release and its history. With `--keep-history`, the record stays, and you can roll back to it. Some things remain on purpose or by nature:

- Volumes that a StatefulSet created from its `volumeClaimTemplates` are not part of the release, so they stay. Your data survives, and so do the costs.
- Objects with the annotation `helm.sh/resource-policy: keep` stay.
- Custom resource definitions from the folder `crds` stay.
- The namespace stays, even if `--create-namespace` made it.

> A PersistentVolumeClaim that is a normal template of the chart is deleted by an uninstall, and with the usual settings its data too. Check that before you remove a release with a database.

### Exercise

An upgrade to revision 7 brought errors. You run `helm rollback web 6`. Ten minutes later, a colleague merges a small text change, the pipeline runs, and the errors are back. What happened? What would you do differently?

### Solution

The rollback changed only the cluster. The repository still contained the bad version, so the pipeline installed it again as the next revision. The right order in a team with a pipeline is to revert the change in Git and let the pipeline release it. If speed matters, use `helm rollback` and open the revert at the same moment, and stop the pipeline until it is merged.

### Key points

- Each upgrade and each rollback creates a new revision.
- `--wait` makes the result honest, and `--rollback-on-failure` goes back by itself.
- A rollback restores Kubernetes objects, not data, overwritten images or Git.
- `helm uninstall` deletes the objects of the release, and some objects stay on purpose.

### Questions

Question: What exactly does helm rollback do?
Answer: It takes the objects that were stored for an earlier revision and applies them again, as a new revision. It does not restore data in databases or volumes, and it does not change the files in Git, so those need their own step.

Question: Why use helm upgrade --install in a pipeline?
Answer: The same command works whether the release exists or not, so the pipeline needs no check. Together with fixed versions and all values files, each run gives the same result. I add --wait so that the job fails when the pods do not get ready.

Question: Is a failed upgrade undone automatically?
Answer: No. By default the new objects stay as they are, and the revision is marked as failed. With `--rollback-on-failure`, called `--atomic` in Helm 3, Helm goes back to the last successful revision.

Question: What remains in the cluster after helm uninstall?
Answer: Volume claims created by a StatefulSet, custom resource definitions from the crds folder, objects with the resource policy keep, objects created by hooks without a delete policy, and the namespace. Everything else of the release is deleted.
