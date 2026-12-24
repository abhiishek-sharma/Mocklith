---
title: Packaging and extending
level: intermediate
---

## Kustomize: one base, several environments
You have ten YAML files for your application. Production needs six copies and other settings, the test environment needs one copy. Copying the files leads to two sets that slowly drift apart. **Kustomize** solves this without any template language. It takes complete, valid YAML and applies changes to it. It is built into kubectl.

### Base and overlays

```text
k8s/
  base/
    kustomization.yaml
    deployment.yaml
    service.yaml
  overlays/
    test/
      kustomization.yaml
    prod/
      kustomization.yaml
      replicas.yaml
```

The **base** holds what is common. Its `kustomization.yaml` lists the files:

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - deployment.yaml
  - service.yaml
configMapGenerator:
  - name: shop-config
    literals:
      - LOG_LEVEL=info
```

An **overlay** refers to the base and says what is different:

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: shop-prod
resources:
  - ../../base
labels:
  - pairs:
      env: prod
images:
  - name: registry.example.com/shop
    newTag: 1.5.0
patches:
  - path: replicas.yaml
configMapGenerator:
  - name: shop-config
    behavior: merge
    literals:
      - LOG_LEVEL=warning
```

The patch `replicas.yaml` is a piece of the object, with just enough to identify it and the fields that change:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 6
```

### Using it

```bash
kubectl kustomize k8s/overlays/prod
kubectl diff -k k8s/overlays/prod
kubectl apply -k k8s/overlays/prod
```

The first command prints the result, so you can see exactly what will be sent. Make it a habit to look at it, and let the pipeline show the difference in each change request.

### The generator and its hash

`configMapGenerator` does not create `shop-config` but something like `shop-config-9m4t2kd86h`. The end is a hash of the content, and Kustomize puts the full name into all places that refer to it. If a value changes, the name changes, the pod template changes, and a rolling update starts. In the lesson on ConfigMaps you saw why this is good. Old ConfigMaps stay in the cluster and must be cleaned up from time to time, for example with the pruning of your deployment tool.

There is a `secretGenerator` too. It reads values from files. Those files must not be in Git in plain text.

### Two kinds of patches

The example above is a **strategic merge patch**: you write a part of the object, and it is merged. Lists with a known key, such as containers with their `name`, are merged by this key. So this patch adds a variable to the container `web` and leaves everything else:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  template:
    spec:
      containers:
        - name: web
          env:
            - name: FEATURE_X
              value: "on"
```

For single, exact operations there are **JSON patches**, with a path:

```yaml
patches:
  - target:
      kind: Deployment
      name: shop
    patch: |-
      - op: remove
        path: /spec/template/spec/containers/0/resources/limits/cpu
```

A path with an index, such as `/0/`, breaks silently when somebody adds a container before it. Prefer the first kind where possible.

### Components

Some options should be usable in several overlays, for example "with monitoring". A `kind: Component` holds such a part, and overlays list it under `components`. This avoids chains of overlays on overlays, which nobody understands after a year.

### Strengths and weaknesses

- The files in the base are normal manifests. You can read and check them without any tool.
- There are no variables and no conditions. That keeps things simple, and it sometimes means more repetition.
- It does not know releases. There is no command to go back. You revert the change in Git and apply again.
- It is made for your own applications. To give software to others who need many options, Helm fits better.

### Exercise

In an overlay for `test`, you want one replica, the namespace `shop-test`, the image tag from the pipeline and no persistent volume claim, which the base contains as `pvc.yaml`. The claim must not be created in `test`. How do you remove an object that the base contains?

### Solution

A patch with the marker `$patch: delete` removes it:

```yaml
namespace: shop-test
resources:
  - ../../base
replicas:
  - name: shop
    count: 1
patches:
  - patch: |-
      $patch: delete
      apiVersion: v1
      kind: PersistentVolumeClaim
      metadata:
        name: uploads
```

The Deployment also refers to the claim, so its volume needs a second patch that replaces it with an `emptyDir`. The pipeline sets the tag with `kustomize edit set image registry.example.com/shop:$TAG`. If you often need to delete things from the base, the base contains too much. Move the claim into a component that only some overlays use.

### Key points

- The base has complete manifests, and overlays describe only the differences.
- `kubectl kustomize` prints the result, and `kubectl apply -k` applies it.
- Generators add a hash to names, so changed settings start a rollout.
- Patches merge parts of objects by name.

### Questions

Question: What is the difference between Kustomize and Helm?
Answer: Kustomize takes complete manifests and changes them with overlays and patches, without a template language. Helm generates manifests from templates with values and manages releases with a history. Kustomize suits your own applications, Helm suits packages for others and software with many options.

Question: Why does Kustomize add a suffix to the names of generated ConfigMaps?
Answer: The suffix is a hash of the content. A changed value gives a new name, the pod template refers to the new name, and so the Deployment starts a rolling update. Without this, running pods would keep the old settings.

Question: How do you use a different image version in each environment with Kustomize?
Answer: The overlay has an images entry with the name of the image and a newTag. The pipeline can change it with kustomize edit set image. The base stays the same for all environments.

## Helm charts and GitOps
You want to install a monitoring system with forty objects, and you need to set only three values. Or your company gives the same application to twenty customers, each with other options. For this you need packages with settings. **Helm** is the package manager of Kubernetes.

### The words

- A **chart** is a package: templates plus default values.
- **Values** are the settings that you pass in.
- A **release** is an installed chart in a namespace, with a name and a history.

```bash
helm repo add example https://charts.example.com
helm show values example/redis > defaults.yaml
helm upgrade --install cache example/redis --version 21.3.0 \
  -n shop -f values-prod.yaml --set replica.count=2
helm list -n shop
helm history cache -n shop
helm rollback cache 3 -n shop
helm uninstall cache -n shop
```

`upgrade --install` installs or updates, so the same command fits both cases. Always name the version of the chart. Charts are also stored in normal image registries, with names such as `oci://registry.example.com/charts/redis`.

Each upgrade makes a new **revision**, and `rollback` goes back to one. Helm stores this history in Secrets in the namespace. A rollback changes the Kubernetes objects but not the data in your database.

### Inside a chart

```text
shop/
  Chart.yaml        name, version of the chart, version of the application
  values.yaml       default values
  templates/
    deployment.yaml
    service.yaml
    _helpers.tpl    named pieces for reuse
```

A template is YAML with expressions of the Go template language:

```text
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}-shop
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicas }}
  {{- end }}
  template:
    metadata:
      annotations:
        checksum/config: {{ include "shop.config" . | sha256sum }}
    spec:
      containers:
        - name: web
          image: "{{ .Values.image.name }}:{{ .Values.image.tag }}"
          {{- with .Values.resources }}
          resources:
            {{- toYaml . | nindent 12 }}
          {{- end }}
```

- `.Values` holds the settings, and `.Release.Name` the name of the release.
- `{{-` removes the white space before the expression. Most problems with templates come from white space.
- `toYaml` and `nindent 12` insert a whole block with the right indentation.
- The checksum changes when the configuration changes, so new pods are started. It is the same idea as the hash of Kustomize.

### Checking before installing

```bash
helm lint ./shop
helm template shop ./shop -f values-prod.yaml
helm upgrade --install shop ./shop -n shop --dry-run=server
```

`helm template` prints the finished YAML without a cluster. It is the best way to see what a foreign chart will do. Read it before you install software from the internet, and look at the roles and the security settings.

> `--wait` lets Helm wait until the pods are ready. With `--atomic`, a failed upgrade is rolled back by itself. In Helm 4 this option is named `--rollback-on-failure`.

### When a release hangs

If an upgrade was interrupted, for example because the pipeline was stopped, the next one may fail with `another operation (install/upgrade/rollback) is in progress`. `helm history` shows the state `pending-upgrade`. Go back to the last good revision with `helm rollback`, and it continues to work.

### GitOps

So far, a person or a pipeline runs `kubectl apply` or `helm upgrade`. This has two weaknesses. The pipeline needs strong rights in the cluster. And if somebody changes something by hand, nobody notices.

With **GitOps**, a program **in** the cluster reads the desired state from a Git repository and brings the cluster to it, all the time. It is the reconciliation loop once more, with Git as the source. The common tools are **Argo CD** and **Flux**.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://git.example.com/platform/deployments.git
    path: shop/overlays/prod
    targetRevision: main
  destination:
    server: https://kubernetes.default.svc
    namespace: shop-prod
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

`prune` deletes objects that were removed from Git, and `selfHeal` takes back changes made by hand. A release is now a merge, a rollback is a revert, and the history of Git is the record of who changed what and when. The pipeline only builds the image and changes the tag in the repository. It needs no access to the cluster any more.

Secrets need a solution of their own, as in the lesson on Secrets, because everything is in Git.

### Exercise

A chart should create an Ingress only if `ingress.enabled` is true, with the host from the values. Write the part of `values.yaml` and the frame of the template.

### Solution

```yaml
ingress:
  enabled: false
  host: shop.example.com
```

```text
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ .Release.Name }}
spec:
  rules:
    - host: {{ .Values.ingress.host | quote }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ .Release.Name }}
                port: { number: 80 }
{{- end }}
```

The condition stands around the whole file. If it is false, the result is empty, and Helm creates nothing. The default is off, so nobody publishes something by accident. Test both cases with `helm template --set ingress.enabled=true`.

### Key points

- A chart is a package of templates, values are its settings, and a release is an installed copy with a history.
- Look at the result with `helm template` before you install.
- A checksum annotation starts new pods when the configuration changes.
- With GitOps, a controller in the cluster follows a Git repository, and a release is a merge.

### Questions

Question: What does helm rollback restore, and what not?
Answer: It applies the Kubernetes objects of an older revision again, so the old image and settings return. It does not restore data: a changed database schema, deleted volumes or messages in a queue stay as they are.

Question: What is GitOps, and what are its advantages?
Answer: The desired state is in Git, and a controller in the cluster applies it continuously. Every change is reviewed and recorded, a rollback is a revert, manual changes are detected or undone, and the build pipeline needs no credentials for the cluster.

Question: helm upgrade says that another operation is in progress. What happened?
Answer: An earlier upgrade was interrupted, so the release is stuck in a pending state. I check helm history and roll back to the last deployed revision. Then a new upgrade is possible.

Question: How do you review a third party chart before installing it?
Answer: I render it with helm template and my values and read the result. I look for cluster-wide roles, privileged pods, hostPath volumes, images from unknown registries, and missing resource settings. Then I pin the chart version and install it in a test cluster first.

## Custom resources and operators
Kubernetes knows pods, Services and Deployments. It does not know what a PostgreSQL cluster or a certificate is. But you can teach it new kinds. This is why so much software feels like a part of Kubernetes, and why "operator" appears in many job descriptions.

### New kinds of objects

A **CustomResourceDefinition**, CRD, adds a kind to the API:

```yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: backups.shop.example.com
spec:
  group: shop.example.com
  scope: Namespaced
  names:
    kind: Backup
    plural: backups
    singular: backup
    shortNames: [bk]
  versions:
    - name: v1
      served: true
      storage: true
      subresources:
        status: {}
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              required: [database, schedule]
              properties:
                database: { type: string }
                schedule: { type: string }
                keepDays: { type: integer, minimum: 1, default: 7 }
            status:
              type: object
              properties:
                lastSuccess: { type: string, format: date-time }
      additionalPrinterColumns:
        - { name: Database, type: string, jsonPath: .spec.database }
```

After applying it, you can create objects of this kind, and kubectl treats them like all others:

```yaml
apiVersion: shop.example.com/v1
kind: Backup
metadata:
  name: orders-nightly
spec:
  database: orders
  schedule: "0 1 * * *"
```

`kubectl get backups` lists them, and access rights work as for any kind. The API server checks each object against the schema. A text in `keepDays` is refused.

But nothing happens yet. A CRD only stores data. Somebody must act on it.

### The controller

An **operator** is a custom resource plus a controller that acts on it. The controller contains the knowledge of a human operator in the form of code: how to create a replica, how to fail over, how to make a backup. The core is always the same reconciliation loop:

```python
def reconcile(backup, cluster):
    name = f"backup-{backup['name']}"
    wanted = {"schedule": backup["schedule"], "target": backup["database"]}
    current = cluster.get(name)
    if current is None:
        cluster[name] = wanted
        return "created"
    if current != wanted:
        cluster[name] = wanted
        return "updated"
    return "nothing to do"


cluster = {}
backup = {"name": "orders", "database": "orders", "schedule": "0 1 * * *"}
print(reconcile(backup, cluster))
print(reconcile(backup, cluster))
backup["schedule"] = "0 3 * * *"
print(reconcile(backup, cluster))
cluster.clear()
print(reconcile(backup, cluster))
```

Output:
```text
created
nothing to do
updated
created
```

The function does not ask what event happened. It only compares wish and reality. So it can run any number of times, and after a crash it simply starts again. This style is called **level-based**, in contrast to reacting to single events, which can be missed.

Real operators are mostly written in Go, with the tools Kubebuilder or Operator SDK. They set owner references on the objects they create, so that these disappear with the custom resource. They write their results into `status`.

### Finalizers

Sometimes something outside must be cleaned up before an object may go, for example a database in the cloud. The controller adds a **finalizer**, a name in `metadata.finalizers`. When somebody deletes the object, Kubernetes only sets a deletion time and waits. The controller cleans up and removes the finalizer, and then the object disappears.

If the controller is no longer there, the object hangs in `Terminating` forever, and with it its namespace. You can remove the finalizer by hand:

```bash
kubectl patch backup orders-nightly --type=merge \
  -p '{"metadata":{"finalizers":null}}'
```

Do this only when you know what is not cleaned up then. The usual cause is that an operator was removed before its objects. The right order is: first the objects, then the operator, then the CRDs. Deleting a CRD deletes **all** objects of this kind in the whole cluster.

### Operators you will meet

| Purpose | Examples |
|---|---|
| certificates | cert-manager |
| PostgreSQL | CloudNativePG |
| Kafka | Strimzi |
| monitoring | Prometheus Operator |
| secrets | External Secrets Operator |

### When to write your own

Rarely. An operator is software that runs with strong rights in your cluster and must be maintained for years. Try the simpler ways first: a Helm chart, a CronJob, an existing operator. Your own is worth it if many teams need the same complex thing and the steps depend on the current state.

The API of the custom resource is a promise to its users. With several versions, a **conversion** between them is needed, and old fields cannot simply be removed.

### Exercise

A company deletes the namespace `old-shop`. It stays in `Terminating` for a day. How do you find the cause, and how do you solve it?

### Solution

```bash
kubectl get namespace old-shop -o yaml
kubectl api-resources --verbs=list --namespaced -o name \
  | xargs -n1 kubectl get -n old-shop --ignore-not-found --show-kind
```

The status of the namespace names the reason, for example `some content in the namespace has finalizers remaining: backups.shop.example.com`. The second command lists everything that is left. If the operator still exists, look into its log to see why it cannot clean up. If it was removed, install it again for a moment, or clean up the outside parts yourself and remove the finalizer with the patch above. Do not remove the finalizer of the namespace itself, since this leaves hidden remains.

### Key points

- A CRD adds a kind to the API, and only a controller gives it an effect.
- An operator puts the knowledge of running a system into a reconciliation loop.
- Reconciliation compares wish and reality and can be repeated at any time.
- Finalizers delay deletion until cleaning up is done, and hang if the controller is gone.

### Questions

Question: What is an operator?
Answer: A custom resource together with a controller that manages a complex application. Users describe the wish, such as a database with three members, and the controller creates the objects and handles failover, backups and upgrades. It uses the same loop as the built-in controllers.

Question: You created a custom resource, but nothing happens. Why?
Answer: The CRD only makes the API accept and store the object. A controller must run that watches this kind. Check whether the operator is installed, whether it watches this namespace, and what its log and the status of the object say.

Question: What is a finalizer?
Answer: An entry in the metadata that delays the deletion of an object until a controller has cleaned up and removed the entry. If the controller no longer runs, the object stays in Terminating.

Question: What does it mean that a controller should be level-based?
Answer: It looks at the current state as a whole and not at single events. Missed or repeated events do no harm, and after a restart it reaches the right result again. So its actions must be idempotent.
