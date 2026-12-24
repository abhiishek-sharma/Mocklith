---
title: In depth
level: advanced
---

## Order a deployment with waves and hooks
Applying all objects at once can fail, for example when a custom resource needs an operator that is not running yet. A sync wave is a number in an annotation: Argo CD applies lower waves first and waits until their objects are healthy before it goes on. Hooks run a Job at a phase, such as `PreSync` for a database migration or `PostSync` for a quick test. If a `PreSync` Job fails, the rest is not applied, so the old version keeps running. Because a sync can run many times, hook Jobs must be safe to repeat. Do not use waves to order every service. Services should handle a missing neighbor for a while, because that also happens after the deployment.

```yaml
metadata:
  name: migrate-db
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation
```

### Key points

- The sync stops before the new manifests are applied, so the old version keeps running.

### Questions

Question: What happens to the running version if a PreSync migration Job fails, and why is that useful?
Answer: The sync stops before the new manifests are applied, so the old version keeps running. Users are not moved to code that expects a schema which was never created.

## Many clusters from one ApplicationSet
Writing one Application for each service, environment and cluster does not scale. An ApplicationSet has a generator, such as a list, the registered clusters or the folders in a repository, and a template. It creates an Application for each item. Adding a cluster then means adding one entry. The danger is reach: a mistake in the template changes every cluster at the same moment, and removing an item from the generator can delete its Application and the objects it manages. Roll out in steps, for example with separate revisions per environment. Limit teams with Argo CD projects, which say which repositories, clusters and namespaces they may use. Keep secrets out of Git as plain text: commit only encrypted values or references to a secret store.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: shop
spec:
  goTemplate: true
  generators:
    - list:
        elements:
          - env: test
          - env: prod
  template:
    metadata:
      name: "shop-{{ .env }}"
    spec:
      project: shop
      source:
        repoURL: https://git.example.com/platform/deploy.git
        targetRevision: main
        path: "shop/{{ .env }}"
      destination:
        server: https://kubernetes.default.svc
        namespace: "shop-{{ .env }}"
```

### Key points

- One wrong change in the template or generator reaches every cluster at once and can even delete applications.

### Questions

Question: An ApplicationSet saves a lot of copied files. What new risk does it bring, and how do you lower it?
Answer: One wrong change in the template or generator reaches every cluster at once and can even delete applications. Roll changes out one environment at a time, review generator changes carefully and limit each team with projects.
