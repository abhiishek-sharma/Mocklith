---
title: Helm
group: devops
summary: Package Kubernetes manifests as charts, set values per environment and upgrade or roll back safely.
aliases: Helm charts, Kubernetes Helm, Helm 3
---

# Basic

## Charts, values and releases
A Kubernetes application needs several manifests: a Deployment, a Service, settings and more. Helm packages them as a chart. A chart holds templates, which are manifests with blanks, and a `values.yaml` file with the default values for those blanks. When you install a chart into a cluster, Helm creates a release, which is one named copy with its own settings. You can install the same chart twice under two names. The benefit is that you write the manifests once and change only the values for test and production, instead of keeping copied files that slowly become different.

```bash
helm create shop
helm install shop-test ./shop --namespace test --create-namespace
helm list --namespace test
```

Question: What is the difference between a chart and a release?
Answer: A chart is the package of templates and default values. A release is one installed copy of that chart in a cluster, with its own name, settings and history, so one chart can have many releases.

## Upgrade and roll back
Helm stores each version of a release as a numbered revision, by default in Secrets in the release's namespace. `helm upgrade` applies a new chart or new values and creates the next revision. `helm rollback` applies an older one again, and that also counts as a new revision. With `--install`, the upgrade command installs the release if it does not exist yet, so a pipeline can use one command every time. The trap is that a rollback restores Kubernetes objects, not your data. If the new version changed a database schema, the old code may not work with it.

```bash
helm upgrade --install shop ./shop -f values-prod.yaml --namespace prod
helm history shop --namespace prod
helm rollback shop 4 --namespace prod
```

Question: What can go wrong if you rely on helm rollback after a release that also changed the database?
Answer: Helm brings back the old manifests, but the changed schema and data stay as they are. The old code may fail with them, so database changes should work with both the old and the new version.

# Intermediate

## Render templates before you apply them
Templates produce text, and small mistakes in spacing or quoting give broken YAML. Look at the result before the cluster does. `helm template` renders the manifests on your computer, and `helm lint` finds common mistakes. Inside a template, `.Values` reads your settings, `quote` makes a value a string, and `toYaml` with `nindent` inserts a block with the right spacing. Values can come from the chart defaults, then from files given with `-f`, then from `--set`, and later sources win. Quote values that look like numbers: an environment variable must be a string, and an unquoted `8080` is rejected.

```yaml
containers:
  - name: {{ .Chart.Name }}
    image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
    env:
      - name: PORT
        value: {{ .Values.port | quote }}
    resources:
      {{- toYaml .Values.resources | nindent 6 }}
```

Question: The same setting is in values.yaml, in values-prod.yaml passed with -f, and in a --set flag. Which one is used, and how can you check before deploying?
Answer: The --set value wins, then the file passed with -f, then the chart default. Run helm template with the same options and read the rendered manifest.

## Depending on other charts
A chart can list other charts as dependencies in `Chart.yaml`, for example a cache that your application needs. Helm downloads them into the `charts` folder and records exact versions in `Chart.lock`. You set a dependency's values under its name, and a `condition` lets you switch it off, perhaps because production uses a managed service. A dependency becomes part of the same release, so it is upgraded and removed together with your application. For that reason, think twice before you put a database with real data inside an application chart: uninstalling the application may also remove the database's workload.

```yaml
# Chart.yaml
dependencies:
  - name: redis
    version: "~20.1.0"
    repository: https://charts.example.com
    condition: redis.enabled
```

Question: Why is it risky to make the production database a dependency of your application's chart?
Answer: The dependency belongs to the same release, so upgrading or uninstalling the application also touches the database. Data that must outlive the application should have its own release or be a managed service.

# Advanced

## Hooks are outside the normal release
A hook is a manifest with an annotation that tells Helm to run it at a certain moment, such as a Job that migrates the database before an upgrade. Helm waits for a hook Job to finish, and if it fails, the upgrade fails. Helm does not manage hook objects like the rest of the release: they are not removed when you uninstall it. A delete policy says when they go, and by default the old one is deleted just before the new one is created. Remember that the old application is still running during a `pre-upgrade` hook, so the migration must not break the old code. Run the migration so that a second run is harmless, because a failed upgrade is usually tried again.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: "{{ .Release.Name }}-migrate"
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-delete-policy": before-hook-creation
```

Question: A migration runs as a pre-upgrade hook. Why must the new schema still work with the old application version?
Answer: The hook runs before the new Pods replace the old ones, so the old code uses the changed schema for a while. If a later step fails, the old code may stay for much longer.

## Drift, custom resources and failed upgrades
Helm 3 compares three things in an upgrade: the last manifest it applied, the new manifest and the live object. This keeps fields that other tools added, but a manual edit to a field that your chart did not change may stay in place unnoticed. Helm also treats files in a chart's `crds` folder in a special way: it installs them the first time and never upgrades or deletes them, because removing a custom resource definition deletes every object of that type. So you upgrade those definitions as a separate step. Finally, by default an upgrade can report success while the new Pods crash. Use `--wait` with a timeout so that Helm checks readiness.

```bash
helm get manifest shop --namespace prod | kubectl diff --namespace prod -f -
helm upgrade shop ./shop --namespace prod --wait --timeout 5m
```

Question: You upgraded a chart, but its custom resource definitions are still the old version. Why, and what do you do?
Answer: Helm installs files from the crds folder only once and does not upgrade them, since a mistake there could delete all objects of that type. Apply the new definitions yourself as a separate, reviewed step before the upgrade.
