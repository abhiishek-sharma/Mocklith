---
title: The basics
level: basic
---

## Charts, values and releases
A Kubernetes application needs several manifests: a Deployment, a Service, settings and more. Helm packages them as a chart. A chart holds templates, which are manifests with blanks, and a `values.yaml` file with the default values for those blanks. When you install a chart into a cluster, Helm creates a release, which is one named copy with its own settings. You can install the same chart twice under two names. The benefit is that you write the manifests once and change only the values for test and production, instead of keeping copied files that slowly become different.

```bash
helm create shop
helm install shop-test ./shop --namespace test --create-namespace
helm list --namespace test
```

### Key points

- A chart is the package of templates and default values.

### Questions

Question: What is the difference between a chart and a release?
Answer: A chart is the package of templates and default values. A release is one installed copy of that chart in a cluster, with its own name, settings and history, so one chart can have many releases.

## Upgrade and roll back
Helm stores each version of a release as a numbered revision, by default in Secrets in the release's namespace. `helm upgrade` applies a new chart or new values and creates the next revision. `helm rollback` applies an older one again, and that also counts as a new revision. With `--install`, the upgrade command installs the release if it does not exist yet, so a pipeline can use one command every time. The trap is that a rollback restores Kubernetes objects, not your data. If the new version changed a database schema, the old code may not work with it.

```bash
helm upgrade --install shop ./shop -f values-prod.yaml --namespace prod
helm history shop --namespace prod
helm rollback shop 4 --namespace prod
```

### Key points

- Helm brings back the old manifests, but the changed schema and data stay as they are.

### Questions

Question: What can go wrong if you rely on helm rollback after a release that also changed the database?
Answer: Helm brings back the old manifests, but the changed schema and data stay as they are. The old code may fail with them, so database changes should work with both the old and the new version.
