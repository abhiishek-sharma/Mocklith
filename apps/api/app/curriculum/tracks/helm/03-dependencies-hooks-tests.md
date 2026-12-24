---
title: Dependencies, hooks and tests
level: intermediate
---

## Dependencies and subcharts
Your application needs a cache. Somebody has already written a good chart for it. You can name that chart as a **dependency**, and one installation brings both. This lesson shows how, and when it is a bad idea.

### Declaring a dependency

```yaml
# Chart.yaml
apiVersion: v2
name: shop
version: 0.4.0
dependencies:
  - name: redis
    version: "~21.3.0"
    repository: oci://registry.example.com/charts
    condition: redis.enabled
  - name: common
    version: 1.2.0
    repository: file://../common
```

```bash
helm dependency update ./shop
helm dependency list ./shop
helm dependency build ./shop
```

- `update` looks for the newest versions that fit, downloads them into `charts/`, and writes the exact versions into `Chart.lock`.
- `build` downloads exactly what `Chart.lock` says. Use it in pipelines, so that every build gets the same result.
- Commit `Chart.lock`. The files in `charts/` are usually ignored in Git, like other downloaded packages.

The version can be a range:

| Range | Allows |
|---|---|
| `21.3.0` | exactly this |
| `~21.3.0` | 21.3.x |
| `^21.3.0` | 21.x, from 21.3.0 |
| `>=21.0.0 <23.0.0` | everything between |

### Values for a subchart

The settings of a dependency stand under its name:

```yaml
# values.yaml of shop
redis:
  enabled: true
  architecture: standalone
  auth:
    existingSecret: shop-redis
```

Inside the subchart, these appear as `.Values.architecture`. The rules are strict:

- A parent can set values of its children. A child **cannot** see the values of its parent.
- The key `global` is the exception. `.Values.global.imageRegistry` is visible in the parent and in all children. Use it for very few things, such as the address of the registry.
- `alias: sessions` gives a dependency another name. So you can use one chart twice, with values under `sessions:` and under `cart:`.

How does your own template know the address of the cache? Its name follows the rules of the subchart, in many charts `<release>-redis-master`. Look at the rendered Service, and do not guess.

### Switching a dependency off

With `condition: redis.enabled`, a value decides whether the subchart is included. This is the usual pattern: on a laptop, the chart brings its own cache, and in production it uses one that exists already:

```yaml
# values-prod.yaml
redis:
  enabled: false
externalRedis:
  host: cache.internal.example.com
```

```text
{{- define "shop.redisHost" -}}
{{- if .Values.redis.enabled -}}
{{ .Release.Name }}-redis-master
{{- else -}}
{{ required "externalRedis.host is required" .Values.externalRedis.host }}
{{- end -}}
{{- end }}
```

### One release for everything

All objects of the parent and its children belong to **one** release. They are installed, upgraded, rolled back and removed together. Helm does not install the subchart first and wait for it. It sorts all objects by kind and sends them together. So your application must be able to wait for its cache by itself, with retries.

This is also the reason for a warning. A database inside the chart of an application means:

- `helm uninstall shop` can delete the database.
- An upgrade of the application chart can restart or change the database.
- A rollback of the application also rolls back the version of the database, which many databases do not support.
- Three applications cannot share it.

For development, a database as a dependency is comfortable. For production, give data its own release, an operator or a managed service, and pass only the address.

### Umbrella charts

An **umbrella chart** has no templates of its own, only dependencies: `shop`, `payments` and `search`. One command installs the whole product. The disadvantage is the same as above. A change to one service is a release of everything, and a problem in one part marks the complete release as failed. For several teams, separate releases that a tool such as Argo CD, Flux or Helmfile holds together are usually better.

### Exercise

You want two caches from the same chart `redis`, one for sessions and one for the shopping cart. The one for the cart should have `replicas: 3`. Write the dependencies and the values.

### Solution

```yaml
# Chart.yaml
dependencies:
  - name: redis
    alias: sessions
    version: "~21.3.0"
    repository: oci://registry.example.com/charts
  - name: redis
    alias: cart
    version: "~21.3.0"
    repository: oci://registry.example.com/charts
```

```yaml
# values.yaml
sessions:
  replicas: 1
cart:
  replicas: 3
```

The alias is the name under which the values stand. Most charts also use it in the names of the objects, because `.Chart.Name` is the alias for that copy.

### Key points

- `update` chooses versions and writes `Chart.lock`, and `build` uses the lock file.
- Values for a subchart stand under its name or alias, and only `global` is shared.
- `condition` lets users replace a bundled service with their own.
- Parent and children are one release, so keep production data out of it.

### Questions

Question: What is the difference between helm dependency update and helm dependency build?
Answer: Update resolves the version ranges in Chart.yaml again, downloads the newest matching charts and rewrites Chart.lock. Build downloads exactly the versions in the lock file. Pipelines use build, so that nothing changes without a commit.

Question: How do you set a value in a subchart, and can the subchart read values of the parent?
Answer: I put it in the parent's values under the name or alias of the subchart. The subchart sees only its own part and the key global. It cannot read other values of the parent.

Question: Does Helm start a dependency before the parent chart?
Answer: No. All objects of all charts are collected, sorted by kind and applied as one release. The application must handle that its cache or database is not ready yet, for example with retries at the start.

Question: Why would you not bundle the production database into the application chart?
Answer: It shares the life of the release. An uninstall, an upgrade or a rollback of the application then also touches the data store. I give the database its own release or use a managed service, and pass its address through values.

## Hooks and chart tests
Before the new version of the application starts, the schema of the database must change. After an installation, you want to load some data once. A **hook** runs such work at a fixed point of a release.

### A migration as a hook

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ include "shop.fullname" . }}-migrate
  annotations:
    "helm.sh/hook": pre-install,pre-upgrade
    "helm.sh/hook-weight": "0"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  backoffLimit: 1
  activeDeadlineSeconds: 300
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: {{ include "shop.image" . | quote }}
          args: ["migrate"]
          envFrom:
            - secretRef:
                name: {{ .Values.database.existingSecret }}
```

The annotation makes the object a hook. Helm renders the chart, creates this Job, waits until it is complete, and only then sends the normal objects. If the Job fails, the upgrade fails, and the application stays as it was.

| Hook | Runs |
|---|---|
| `pre-install`, `post-install` | before or after the objects of the first installation |
| `pre-upgrade`, `post-upgrade` | the same for an upgrade |
| `pre-rollback`, `post-rollback` | the same for a rollback |
| `pre-delete`, `post-delete` | the same for an uninstall |
| `test` | only with `helm test` |

Several hooks of the same kind run in the order of their **weight**, from the lowest number to the highest. Weights are texts, so quote them.

### Hooks are not part of the release

Helm creates hook objects and then forgets them. They do not appear in `helm get manifest`, and `helm uninstall` does not delete them. The **delete policy** says when they go:

- `before-hook-creation`: delete the old one just before a new one is created. This is the default.
- `hook-succeeded`: delete it after a success.
- `hook-failed`: delete it after a failure. Avoid this one, because the logs you need would be gone.

The names of Jobs matter for this reason. The template of a Job cannot be changed, so the old one must be deleted before the next upgrade. The default policy does exactly that.

### Two traps

**A pre-install hook runs before everything else.** If the Job needs a ConfigMap or a ServiceAccount of the same chart, that object does not exist yet at the first installation, and the pod waits until the deadline. Either make these objects hooks too, with a lower weight, or use objects that exist before. If you bundle a database as a subchart, a `pre-install` migration cannot reach it at all, because it is installed later. Then use `post-install`.

**The old version still runs during a pre-upgrade hook.** The new schema is there, and the old program works with it until its pods are replaced. If the upgrade then fails, the old program stays for much longer. So a migration must work with both versions: first add columns, and remove old ones only in a later release.

A rollback runs no migration back. `pre-rollback` hooks exist, but undoing a schema change automatically is dangerous. Changes that only add things make it unnecessary.

### Hook or something else

| Need | Better place |
|---|---|
| A migration before new code | hook, or a separate step of the pipeline |
| Wait for a service before the start | retries in the application, or an init container |
| Create a secret once | outside the chart |
| Regular work | a CronJob |

Tools such as Argo CD render charts themselves and translate Helm hooks into their own. Not every combination behaves the same, so test it with your tool.

### Tests

A chart test is a pod with the hook `test`. It starts only when you ask:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{ include "shop.fullname" . }}-test
  annotations:
    "helm.sh/hook": test
    "helm.sh/hook-delete-policy": before-hook-creation
spec:
  restartPolicy: Never
  containers:
    - name: check
      image: registry.example.com/tools/curl:8.11.0
      command: ["curl", "-fsS", "--retry", "5"]
      args:
        - "http://{{ include "shop.fullname" . }}:{{ .Values.service.port }}/health"
```

```bash
helm test web -n demo --logs
```

The test succeeds if the container ends with the code 0. `curl -f` returns an error code for a status of 400 or more. The test runs inside the cluster, so it proves that the name, the Service and the pods work together. Put this command after the upgrade in your pipeline.

### Exercise

A `post-install` hook loads example data with a Job. After an upgrade, the example data is not updated, and after `helm uninstall`, the finished Job is still there. Explain both, and give the annotations for a Job that runs after every installation and upgrade and leaves nothing behind when it was successful.

### Solution

`post-install` runs only at the first installation, not at an upgrade. And hook objects are not managed by the release, so an uninstall leaves them.

```yaml
annotations:
  "helm.sh/hook": post-install,post-upgrade
  "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

A failed Job stays, so you can read its logs. The next run deletes it first. The script must be able to run again without creating the data twice.

### Key points

- A hook runs at a fixed point, and Helm waits for a hook Job to finish.
- Hook objects are not part of the release, and a delete policy cleans them up.
- A `pre-install` hook cannot use normal objects of the same chart.
- During `pre-upgrade`, the old version runs with the new schema.
- `helm test` runs a pod in the cluster that checks the release.

### Questions

Question: What is a Helm hook, and what is a typical use?
Answer: It is an object with an annotation that makes Helm run it at a certain point, such as before an upgrade. A typical use is a Job that migrates the database. If the Job fails, the upgrade stops and the application is not changed.

Question: A pre-install Job hangs because it cannot find its ConfigMap, although the ConfigMap is in the chart. Why?
Answer: Normal objects are created after the pre-install hooks. So the ConfigMap does not exist yet. I make it a hook with a lower weight, pass the values directly in the Job, or run the Job as post-install.

Question: Why must a migration in a pre-upgrade hook be compatible with the old version of the application?
Answer: The hook runs while the old pods serve traffic, and if the upgrade fails, they stay. So the old code works with the new schema for a while. I add things first and remove old columns in a later release.

Question: What happens to hook objects on helm uninstall?
Answer: They are not deleted, because they are not part of the release. A delete policy such as hook-succeeded removes them after they finish. Otherwise they must be cleaned up by hand.

## Checking a chart: lint, schema and unit tests
A chart has many paths: Ingress on or off, one replica or five, with or without a cache. Nobody tests them all by hand. Checks in the pipeline catch most mistakes before a cluster sees them.

### From quick to thorough

```bash
helm lint ./shop --strict -f ci/prod-values.yaml
helm template web ./shop -f ci/prod-values.yaml > rendered.yaml
kubeconform -strict -summary rendered.yaml
helm install web ./shop -n test --dry-run=server -f ci/prod-values.yaml
```

- `helm lint` checks the structure of the chart and renders it. With `--strict`, warnings count as errors.
- `helm template` proves that the templates work with these values.
- `kubeconform` is a separate program. It compares the objects with the schemas of Kubernetes and finds a misspelled field such as `replica:`.
- The server dry run also asks the cluster and its admission rules.

Keep several files in the folder `ci/` of the chart, one per important combination, and run the checks for each.

### A schema for the values

A typing mistake in values gives no error. `replicacount: 3` is simply an unknown key, and one pod runs. A file `values.schema.json` in the chart changes that. It describes the allowed values with **JSON Schema**, a common format for describing JSON data:

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "additionalProperties": false,
  "required": ["image"],
  "properties": {
    "replicaCount": {"type": "integer", "minimum": 0},
    "image": {
      "type": "object",
      "required": ["repository"],
      "properties": {
        "repository": {"type": "string", "minLength": 1},
        "tag": {"type": "string"}
      }
    },
    "service": {
      "type": "object",
      "properties": {
        "type": {"enum": ["ClusterIP", "NodePort", "LoadBalancer"]},
        "port": {"type": "integer"}
      }
    },
    "global": {"type": "object"}
  }
}
```

Helm checks the final values against it in `install`, `upgrade`, `lint` and `template`, and stops with the path of the wrong value. `"additionalProperties": false` refuses unknown keys, which finds typing mistakes. But then every key must be listed, also those of subcharts, and `global`. A good middle way is to be strict inside your own sections, such as `image`.

### Unit tests for templates

The plugin `helm-unittest` renders a template with given values and checks the result. No cluster is needed:

```yaml
# tests/deployment_test.yaml
suite: deployment
templates:
  - templates/deployment.yaml
tests:
  - it: uses the version of the application if no tag is set
    set:
      image.tag: ""
    chart:
      appVersion: "2.0.0"
    asserts:
      - equal:
          path: spec.template.spec.containers[0].image
          value: registry.example.com/shop:2.0.0

  - it: leaves out replicas when autoscaling is on
    set:
      autoscaling.enabled: true
    asserts:
      - notExists:
          path: spec.replicas
```

```bash
helm unittest ./shop
```

Test the logic, that is conditions, defaults and helpers. A test that compares the complete output with a stored copy breaks with every small change, and then people update it without reading.

### A real installation

The last step uses a small temporary cluster, for example with `kind`, which runs Kubernetes in containers. The tool `chart-testing` (`ct`) combines the steps for repositories with many charts. It finds the changed charts, checks that the version was raised, installs each with the files in `ci/`, and runs `helm test`.

Test the **upgrade** as well as the installation: install the last released version of the chart, then upgrade to the new one. This finds the errors that hurt most, such as a changed selector, which never appears in a fresh installation.

### Security checks

Scanners such as Trivy or Checkov read rendered objects and report containers that run as root, missing limits or wide rights. Run them on `rendered.yaml`, not on the templates.

### Documentation

Comments above each key in `values.yaml` are the documentation of a chart. The tool `helm-docs` can turn comments of the form `# -- Number of pods` into a table in the README. Because it is generated, it does not go out of date.

### Exercise

A colleague changes the label `app.kubernetes.io/name` in the selector helper. Lint, schema, unit tests and a fresh installation in the test cluster are green. In production, the upgrade fails. Why, and which test would have found it?

### Solution

The selector of a Deployment is immutable, so Kubernetes refuses the change for an object that exists: `spec.selector: Invalid value: ... field is immutable`. A fresh installation has no old object, so it works. A test that installs the last released chart and then upgrades to the new one would have failed in the pipeline.

If the change is really needed, the Deployment must be deleted and created again. That is a breaking change, so the chart needs a new major version and a note for its users.

### Key points

- Lint, rendering and a schema check of the objects need no cluster and find most mistakes.
- `values.schema.json` turns typing mistakes in values into clear errors.
- Unit tests check the logic of templates, not every line.
- Test upgrades from the last released version, not only fresh installations.

### Questions

Question: How do you test a Helm chart in a pipeline?
Answer: I run helm lint and render the chart with several values files, check the objects against the Kubernetes schemas, and run unit tests for the conditions. Then I install the last release in a temporary cluster, upgrade to the new version with --wait, and run helm test.

Question: What does values.schema.json give you?
Answer: Helm validates the final values against it before anything is sent. Wrong types, missing required values and, if I choose so, unknown keys stop the command with a clear message. Without it, a misspelled key is silently ignored.

Question: Does helm lint prove that a chart works?
Answer: No. It checks the structure and that the templates render to YAML with the given values. It does not know whether the fields are valid in Kubernetes, whether the image exists, or whether the application starts.
