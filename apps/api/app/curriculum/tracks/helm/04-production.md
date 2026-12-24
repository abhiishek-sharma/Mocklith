---
title: Helm in production
level: advanced
---

## What happens inside an upgrade
You run `helm upgrade`, and some seconds later a new revision exists. When something goes wrong in between, you need to know the steps, where Helm keeps its memory, and how it decides what to change.

### The steps

1. Helm loads the chart, checks the dependencies, and merges the values. If there is a schema, it checks them.
2. It asks the cluster for its version and its APIs and renders the templates.
3. It sorts the objects by kind: namespaces, quotas, accounts, Secrets and ConfigMaps come before Services, and those before Deployments and Ingresses.
4. It reads the last revision from the cluster and stores a new one with the status `pending-upgrade`.
5. It runs the `pre-upgrade` hooks and waits for them.
6. It creates new objects, changes existing ones, and deletes those that are no longer in the chart.
7. With `--wait`, it waits until the objects are ready.
8. It runs the `post-upgrade` hooks, sets the new revision to `deployed` and the old one to `superseded`.

### Where the history is

Each revision is a Secret in the namespace of the release:

```bash
kubectl get secrets -n demo -l owner=helm
```

```text
NAME                        TYPE                 DATA   AGE
sh.helm.release.v1.web.v1   helm.sh/release.v1   1      12d
sh.helm.release.v1.web.v2   helm.sh/release.v1   1      3d
```

Such a Secret contains the chart, the values and the rendered objects, compressed. You can read it:

```bash
kubectl get secret sh.helm.release.v1.web.v2 -n demo \
  -o jsonpath='{.data.release}' | base64 -d | base64 -d | gunzip
```

This has consequences:

- Everyone who may read Secrets in the namespace can see all values, including passwords given with `--set`.
- A Secret can hold about 1 MiB. A chart with very large files fails with `Too long: must have at most 1048576 bytes`.
- If somebody deletes these Secrets, the application goes on running, but Helm no longer knows the release.
- A backup of the namespace should include them.

### How Helm decides what to change

Suppose the chart had `replicas: 3`, somebody changed the cluster to 5 by hand, and the new chart has a new image but still 3. What is the result?

The traditional way, used by Helm 3, is a **three-way merge**. Helm compares the old objects from the last revision, the new objects from the chart, and the live objects in the cluster. It takes what differs between the new and the live state for fields that the chart sets, and it leaves alone fields that the chart never mentioned, such as a container that a service mesh added. In the example, the number goes back to 3.

Helm 4 uses **server-side apply** for new releases. The API server itself merges the objects and remembers for every field which program set it, its **field manager**. If another manager owns a field that your chart also sets, the upgrade stops:

```text
conflict with "kubectl-edit" using apps/v1: .spec.replicas
```

That is a useful message: two parties want to control the same field. Decide who should own it. Often the right answer is to remove the field from the chart, for example when an autoscaler sets the replicas. `--force-conflicts` takes the field over.

For a release that already exists, Helm 4 stays with the method of its last revision. The option `--server-side` with the value `true`, `false` or `auto` chooses.

### Drift

Helm looks at the cluster only when you run it. If somebody deletes a Service of the release, nothing happens until the next upgrade, which creates it again. To see differences, compare:

```bash
helm get manifest web -n demo | kubectl diff -n demo -f -
```

A GitOps tool does this comparison all the time.

### What ready means

With `--wait`, Helm 4 watches the status of the objects, with the same rules that other Kubernetes tools use. A Deployment is ready when its rollout is complete. A Job counts only as created, unless you add `--wait-for-jobs`. Without `--wait`, Helm waits only for hooks.

### Custom resource definitions

A chart can bring new kinds of objects in the folder `crds/`. Helm treats these files in a special way:

- It creates them before everything else at the first installation, if they do not exist.
- It **never** updates or deletes them. Deleting a definition deletes all objects of that kind in the whole cluster.
- They are plain YAML. Template actions are not evaluated.

So after an upgrade of an operator chart, the definitions may be old, and the new version of the operator reports unknown fields. Update them as a separate step, before the upgrade:

```bash
helm show crds example/operator --version 3.2.0 \
  | kubectl apply --server-side -f -
```

Some charts put the definitions among the normal templates instead, with the annotation `helm.sh/resource-policy: keep`. Then they are updated with the chart. Read the notes of the chart to see which way it uses.

### Exercise

After `helm uninstall`, a colleague says that the values with the old database password are still readable in the cluster. The release was removed with `--keep-history`. Explain where they are, and what you do.

### Solution

With `--keep-history`, the Secrets `sh.helm.release.v1.<name>.v<number>` stay. Each contains the values of its revision. Remove them with `helm uninstall <name>`, which purges the history of an uninstalled release, or delete the Secrets with the labels `owner=helm,name=<name>`. Then change the password, because it was readable for everyone with access to Secrets. In future, do not pass passwords as values.

### Key points

- Each revision is a Secret in the namespace, with chart, values and objects.
- Helm 3 compares old, new and live objects, and Helm 4 uses server-side apply for new releases.
- A conflict message means that two programs want to own the same field.
- Files in `crds/` are created once and never updated.
- Helm corrects manual changes only when it runs.

### Questions

Question: Where does Helm store its state, and what follows for security?
Answer: In Secrets of the type helm.sh/release.v1 in the release's namespace, one per revision. They contain all values. So everyone who can read Secrets there can read passwords that were passed as values.

Question: What is a three-way merge in Helm?
Answer: Helm compares the objects of the last revision, the new rendered objects and the live objects. It changes the fields that the chart controls and keeps fields that others added. So injected containers survive, while manual changes to fields of the chart are normally set back.

Question: You upgraded an operator with Helm, and it complains about unknown fields. Why?
Answer: Its custom resource definitions are probably in the crds folder, which Helm installs only once and never upgrades. I apply the definitions of the new version separately, before the upgrade.

Question: An upgrade with Helm 4 stops with a conflict on spec.replicas. What do you do?
Answer: Another field manager, such as an autoscaler or a person with kubectl, owns the field. I decide who should control it. If it is the autoscaler, I remove replicas from the chart. If it was a manual change that is not wanted, I can take over with --force-conflicts.

## Environments, secrets and delivery with GitOps
A chart is one part. The other part is the question of how the right version with the right values gets to each cluster, and where the passwords come from.

### One chart, several environments

```text
deploy/
  shop/
    values-common.yaml
    values-test.yaml
    values-prod.yaml
```

Build the chart and the image once, and use the same versions everywhere. Only the values differ. If production needs another template than the test environment, you have not tested what you ship.

Two things belong into the values of each environment, and nothing else: sizes (replicas, resources) and addresses (host names, external services). If the difference between two files gets long, look for a better default.

### Secrets

Values are readable in Git, in the pipeline and in the release Secret. So a password should never be a value. The chart should take the **name** of an existing Secret:

```yaml
# values.yaml
database:
  host: ""
  # Secret with the keys username and password
  existingSecret: ""
```

```yaml
env:
  - name: DB_PASSWORD
    valueFrom:
      secretKeyRef:
        name: {{ .Values.database.existingSecret | required "Secret name missing" }}
        key: password
```

Who creates that Secret? There are three common ways:

| Way | How it works |
|---|---|
| External Secrets Operator | copies values from a secret manager into Secrets of the cluster |
| Sealed Secrets | encrypted objects in Git that only a controller in the cluster can open |
| SOPS, with the plugin helm-secrets | encrypted values files in Git, opened during the deployment |

With the third way, the values still land in the release Secret. The first is the usual choice when a secret manager exists.

### A pipeline that pushes

```bash
helm upgrade --install shop oci://registry.example.com/charts/shop \
  --version 0.4.1 -n shop-prod \
  -f values-common.yaml -f values-prod.yaml \
  --set-string image.tag="$BUILD_TAG" \
  --rollback-on-failure --timeout 5m
helm test shop -n shop-prod
```

This is simple and gives a clear result in the job. Its weaknesses: the pipeline has strong rights in the cluster, two jobs can disturb each other, and manual changes in the cluster stay unnoticed.

### GitOps

With **GitOps**, a controller in the cluster reads the wanted chart version and values from Git and applies them. The two common tools use Helm in different ways, and interviewers like to ask about it:

| Question | Argo CD | Flux |
|---|---|---|
| Uses Helm for | rendering only, like `helm template` | real releases, through the Helm library |
| `helm list` shows the release | no | yes |
| Rollback | revert in Git, or the history of Argo CD | revert in Git, or automatic Helm rollback |
| `lookup` in templates | empty result | works |
| Hooks | translated into its own hooks | run by Helm |

```yaml
apiVersion: helm.toolkit.fluxcd.io/v2
kind: HelmRelease
metadata:
  name: shop
  namespace: shop-prod
spec:
  interval: 10m
  chart:
    spec:
      chart: shop
      version: 0.4.1
      sourceRef:
        kind: HelmRepository
        name: company-charts
  values:
    replicaCount: 4
    image:
      tag: "1.4.2"
```

A release is now a change of `version` or `tag` in this file. Do not run `helm upgrade` by hand beside it. The controller would take the change back, or both would write revisions in turn.

### Changing charts of others

You need one label that a public chart does not offer. Before you copy the whole chart, look for these ways:

1. Many charts have values such as `extraObjects`, `podAnnotations` or `extraEnv`.
2. Write a small chart of your own with the public one as a dependency, and add your objects beside it.
3. A **post-renderer** is a program that gets the rendered objects and returns changed ones, often with Kustomize. In Helm 4 it must be installed as a plugin. GitOps tools have similar features.

A copied chart is yours forever: each update of the original must be merged by hand.

### Exercise

A team stores `values-prod.yaml` with `dbPassword: ...` in Git and passes it to the chart, which creates a Secret from it. List the places where the password can be read, and describe a better design in three steps.

### Solution

It is in Git with its whole history, on every clone, in the logs of the pipeline if it prints values, in the Secrets of every Helm revision, and in the Secret itself.

1. Put a **new** password into a secret manager, and let the External Secrets Operator create the Secret `shop-db` in the namespace.
2. Change the chart: remove the template of the Secret and the value, and add `database.existingSecret`.
3. Set `existingSecret: shop-db` in the values, and delete old revisions that contain the former password.

### Key points

- Use the same chart version and image in all environments, with small values files.
- Pass the name of an existing Secret, never the secret itself.
- Argo CD only renders charts, while Flux creates real Helm releases.
- With GitOps, a manual `helm upgrade` fights against the controller.
- Extend foreign charts through their values or a wrapper chart before you copy them.

### Questions

Question: How do you handle secrets with Helm?
Answer: The chart accepts the name of an existing Secret and never the value. The Secret is created by another tool, for example an operator that copies it from a secret manager. Values passed to Helm are stored in the release Secret of each revision and often in Git, so they are not a safe place.

Question: You deploy a chart with Argo CD, and `helm list` shows nothing. Is something broken?
Answer: No. Argo CD uses Helm only to render the templates and applies the objects itself. There is no Helm release and no Helm history. The state and the history are in Argo CD and in Git.

Question: How do you add a label to a third party chart that has no setting for it?
Answer: First I look for general values such as commonLabels or extraObjects. If there are none, I use a post-renderer or the Kustomize support of the GitOps tool to patch the rendered objects. Copying the chart is the last choice, because I would have to merge every update.

## Publishing charts: versions, registries and signatures
Other teams want to use your chart. They need a fixed address, versions that they can trust, and a promise about what an update may change.

### Package and push

```bash
helm lint ./shop --strict
helm package ./shop --app-version 1.4.2
helm registry login registry.example.com
helm push shop-0.4.1.tgz oci://registry.example.com/charts
helm show chart oci://registry.example.com/charts/shop --version 0.4.1
```

`helm package` writes `shop-0.4.1.tgz`, with the name and version from `Chart.yaml`. `helm push` sends it to an **OCI registry**, which is the same kind of registry that stores container images. The name of the chart is added to the address by itself, so do not write it in the push command.

The older way is a **chart repository**: a web server with the packages and a file `index.yaml`, which `helm repo index` creates. It still works and is common for public charts. A registry is simpler for a company, because it exists already, with its users and rights.

### Version numbers are a promise

Charts use three numbers. For a chart, "breaking" is measured by the values and the objects, not by the application:

| Change | Raise |
|---|---|
| Fix in a template, no effect on values | patch: 0.4.1 to 0.4.2 |
| New optional value, off by default | minor: 0.4.2 to 0.5.0 |
| Renamed or removed value, changed selector, manual step needed | major: 1.x to 2.0.0 |

By common agreement, a version `0.x` may break at any time. Move to `1.0.0` when others depend on the chart.

Never push different content under an existing version. Somebody may have it in a cache, and two clusters would run different things with the same number. Most registries can forbid it. Turn that on.

### Renaming a value without pain

You want to rename `replicas` to `replicaCount`. In one step, every user breaks, and silently, because an unknown key gives no error. A softer way has two releases:

```yaml
{{- if .Values.replicas }}
{{- fail "replicas was renamed to replicaCount, see the upgrade notes" }}
{{- end }}
```

First release a minor version that accepts both names and mentions the change in the notes. In the next major version, stop with the clear message above. Describe each major version in a file with upgrade steps.

### Trust

A user of the chart asks two questions: is this the package that the team built, and did nobody change it?

- **Digest.** Each package in a registry has a digest, a checksum of its content. Helm 4 can install by digest, with `oci://registry.example.com/charts/shop@sha256:...`. A digest always means the same content, a version number only by agreement.
- **Signature.** `helm package --sign` creates a provenance file `.prov` with a PGP signature, and `helm verify` or `helm install --verify` checks it. For registries, the tool `cosign` signs the digest of the package, and a policy in the cluster or in the pipeline can require a valid signature.

A signature says who built it, not that it is harmless. The review of the content remains your work.

### The pipeline of a chart

1. On each change request: check that `version` was raised, lint, render, unit tests, installation and upgrade in a temporary cluster.
2. After the merge: package, push, sign.
3. Update a file with the changes, so that users can decide.

Chart and application can live in the same repository or in separate ones. Together, one change can contain new code and its new setting. Then the build raises both versions. Separate repositories fit a general chart that many applications share.

### One chart for all services?

Companies with fifty similar services often build one **generic chart**, and each service has only a values file. The advantage: a security setting is added once for all. The danger: the chart grows a value for every special wish until it is as complex as Kubernetes itself. Keep it for the common case, let special services have their own chart, and share helpers through a library chart.

### Exercise

You change three things in chart 2.3.1: the default of `service.type` from `LoadBalancer` to `ClusterIP`, a new optional value `podAnnotations`, and a corrected comment. Which version comes next, and what do you tell the users?

### Solution

3.0.0. A changed default can break users who relied on it: after the update, their service would lose its external address. The other two changes alone would give 2.4.0. The notes for the upgrade say: "If you use the external load balancer, set `service.type: LoadBalancer` before you update." Better still, ship `podAnnotations` in 2.4.0 now, and keep the changed default for a major version with other breaking changes.

### Key points

- `helm package` and `helm push` put a chart into an OCI registry.
- A changed default or a renamed value is a breaking change and needs a major version.
- A published version never changes its content.
- A digest fixes the content, and a signature proves the origin.

### Questions

Question: When do you raise the major version of a chart?
Answer: When users must do something before they can upgrade, for example after a renamed value, a changed default with visible effect, or a changed selector that needs a new Deployment. New optional values raise the minor version, and fixes raise the patch version.

Question: What is the difference between a chart repository and an OCI registry?
Answer: A chart repository is a web server with packages and an index file, and users add it with helm repo add. An OCI registry stores charts beside container images, with the same login, and is addressed directly with oci://. Both work, and registries are the newer and usual way inside companies.

Question: How can a user be sure that a chart was not changed?
Answer: By installing it through its digest, which is a checksum of the content, and by checking a signature of the publisher with helm verify or cosign. A version number alone is only an agreement, because it could be overwritten if the registry allows that.

## When a release fails: a troubleshooting guide
An upgrade fails at five in the afternoon. The message is long, and the pipeline is red. First ask: at which step did it stop? Rendering, the API server, the pods, or the state of Helm itself?

### Which step?

| Message contains | Step | Look at |
|---|---|---|
| `parse error`, `nil pointer evaluating`, `error converting YAML to JSON` | rendering | `helm template --debug` |
| `values don't meet the specifications of the schema` | values | the path in the message |
| `unable to build kubernetes objects`, `no matches for kind` | the kind is unknown | missing or old definitions, removed API |
| `is invalid`, `field is immutable`, `forbidden` | API server | the field and the reason in the message |
| `context deadline exceeded`, `timed out waiting` | waiting | pods, events, probes |
| `another operation ... is in progress` | state of Helm | `helm history` |

Nothing has changed in the cluster after an error of the first two kinds. After the others, some objects may be new already.

### Rendering errors

```text
error converting YAML to JSON: yaml: line 23: did not find expected key
```

The line number belongs to the **rendered** file, not to your template. Print it and look there:

```bash
helm template web ./shop --debug -s templates/deployment.yaml \
  | cat -n | sed -n 15,30p
```

Most often the reason is a wrong number in `nindent`, a missing `-`, or a text without quotes that contains a colon.

### Timeouts

`context deadline exceeded` says nothing about the reason. Helm only waited too long. The reason is in the pods:

```bash
kubectl get pods -n demo
kubectl describe pod -n demo -l app.kubernetes.io/instance=web
kubectl logs -n demo -l app.kubernetes.io/instance=web --previous
kubectl get events -n demo --sort-by=.lastTimestamp
```

Typical causes: a wrong image tag, a missing Secret, a failing readiness probe, or no space on the nodes. A longer timeout helps only if the application really needs more time.

With `--rollback-on-failure`, the bad pods are already gone when you look. Repeat the upgrade in a test namespace without this option, or read the logs in your central log system.

### A pending release

```text
Error: UPGRADE FAILED: another operation (install/upgrade/rollback)
is in progress
```

The last revision has the status `pending-upgrade`. Either somebody else is really working on it, or a Helm process was killed, for example because the pipeline was cancelled. Check first that no job runs. Then go back to the last good revision:

```bash
helm history web -n demo
helm rollback web 6 -n demo
```

If the very first installation is stuck in `pending-install`, there is nothing to go back to. Run `helm uninstall web -n demo` and install again.

### Ownership

```text
invalid ownership metadata; label validation error: missing key
"app.kubernetes.io/managed-by": must be set to "Helm"
```

The object already exists and does not belong to this release. Somebody created it with `kubectl`, or another release owns it. If it should belong to the release, use `--take-ownership`, or add the label and the annotations `meta.helm.sh/release-name` and `meta.helm.sh/release-namespace`. If another release owns it, change the name in one of the charts.

### Immutable fields

Some fields cannot change after the creation: the selector of a Deployment, the template of a Job, the size settings in a StatefulSet's `volumeClaimTemplates`. The clean ways are a new name for the object, or to delete the old object at a planned moment. For a StatefulSet, `kubectl delete statefulset db --cascade=orphan` removes only the StatefulSet and leaves the pods running, and the next upgrade creates it again.

`--force-replace` replaces objects instead of patching them. Do not use it as a habit. It can delete and create objects, and it does not remove the reason.

### An API that no longer exists

After an update of the cluster, an upgrade fails with `no matches for kind "Ingress" in version "networking.k8s.io/v1beta1"`. The new chart may be right already. The problem is the **stored** old revision, which Helm needs for the comparison. The plugin `helm-mapkubeapis` rewrites the stored objects. Better: before each cluster update, look for old APIs in all releases, and update the charts first.

### Exercise

`helm upgrade` ends with `timed out waiting for the condition`. `helm history` shows revision 9 as `failed` and 8 as `superseded`. The site still works. Describe the state of the cluster and your next steps.

### Solution

The objects of revision 9 are in the cluster. The rolling update started new pods that do not become ready, and Kubernetes keeps enough old pods, so the site works, but it is in the middle of an update. The steps:

1. Look at the new pods with `kubectl get pods` and `describe`, and at their logs, and note the reason.
2. If the reason needs more than a few minutes, run `helm rollback web 8 --wait`, so the state is clean again.
3. Correct the chart or the values in Git, test, and upgrade. This will be revision 11.

### Key points

- Find the step first: rendering, API server, waiting, or the state of Helm.
- Line numbers in YAML errors refer to the rendered file.
- A timeout only says that something did not get ready, so look at pods and events.
- A stuck `pending-upgrade` is solved with a rollback, after checking that nobody is working.
- Ownership errors mean that the object belongs to somebody else.

### Questions

Question: helm upgrade fails with "context deadline exceeded". What do you do?
Answer: The message only says that the objects did not get ready in time. I look at the pods, their events and logs, and usually find a wrong image, a missing Secret or a failing probe. I fix that, and raise the timeout only if the application really needs longer to start.

Question: What do you do about "another operation is in progress"?
Answer: I check that no other pipeline or person is upgrading. If not, the last process was interrupted and the revision is stuck as pending. I roll back to the last deployed revision, and then a new upgrade works.

Question: An installation fails because a ConfigMap already exists with invalid ownership metadata. What does that mean?
Answer: The object was not created by this release. Helm refuses to take it over silently. I find out who owns it, and then either adopt it with --take-ownership, or rename one of the two objects.

Question: Why is --force-replace not a good standard option?
Answer: It replaces objects instead of changing them, which can interrupt the service or lose changes by other controllers. It also hides the real problem, such as an immutable field. I use it only when I know which object is affected and what the interruption means.
