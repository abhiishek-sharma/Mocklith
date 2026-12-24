---
title: Argo CD and GitOps
group: devops
summary: Keep Kubernetes clusters equal to what Git says, with reviewed changes and visible drift.
aliases: Argo CD, ArgoCD, GitOps, Argo Rollouts, ApplicationSet
---

# Basic

## Git holds the desired state
In GitOps, a Git repository describes how the system should look, and a program inside the cluster makes it so. Argo CD is such a program for Kubernetes. It reads manifests from Git, compares them with the live cluster and applies the difference. You deploy by merging a change, so each deployment has an author, a review and a history. Your build pipeline no longer needs a password for the production cluster, because the cluster pulls changes instead of receiving them. The trap is a quick manual fix with `kubectl`: it is not in Git, so it will be shown as a difference and probably overwritten.

Question: Why is it safer when the cluster pulls changes from Git than when the build pipeline pushes them into the cluster?
Answer: The pipeline does not need powerful cluster credentials, so a stolen pipeline secret is less harmful. Every change also goes through Git, which gives review and history.

## An Application links Git to a cluster
The main object in Argo CD is the Application. It names a source, which is a repository, a revision and a path, and a destination, which is a cluster and a namespace. Argo CD can read plain YAML, Kustomize folders and Helm charts. For Helm it renders the templates and applies the result itself, so `helm list` does not show the release. It is common to keep manifests in a different repository from the application code. Then a change of settings does not start a build, and a build that writes the new image tag does not trigger itself again.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://git.example.com/platform/deploy.git
    targetRevision: main
    path: shop/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: shop
```

Question: What does an Argo CD Application connect, and which details does each side need?
Answer: It connects a source in Git with a destination. The source needs a repository, a revision and a path; the destination needs a cluster and a namespace.

# Intermediate

## Sync status is not health
Argo CD shows two different answers. Sync status says whether the live objects match Git: Synced or OutOfSync. Health says whether they work: Healthy, Progressing, Degraded and so on. An application can be Synced and Degraded, because Git asked for a broken image and the cluster faithfully has it. It can also be Healthy and OutOfSync, because a merged change was not applied yet. Some fields change by themselves, for example the replica count when an autoscaler owns it. Leave that field out of Git, or tell Argo CD to ignore it, or the two will argue forever.

```yaml
spec:
  ignoreDifferences:
    - group: apps
      kind: Deployment
      jsonPointers:
        - /spec/replicas
```

Question: Argo CD says Synced, but users get errors. How is that possible?
Answer: Synced only means that the cluster matches Git. If Git contains a bad image or setting, the cluster can match it perfectly and still fail, so look at the health status and the application itself.

## Automated sync, pruning and self-heal
By default Argo CD shows a difference and waits for you to sync. With automated sync it applies new commits by itself. Two more switches are off by default. `prune` deletes objects that were removed from Git. `selfHeal` undoes manual changes in the cluster. Together they make Git the only way to change things, which is the point, but a careless commit that removes a folder can then delete live objects. Protect important ones with an annotation that stops pruning. To undo a bad release, revert the commit in Git. Argo CD refuses its own rollback while automated sync is on, because Git would bring the bad version back.

```yaml
spec:
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - PruneLast=true
```

Question: With automated sync and self-heal on, how do you undo a bad deployment, and why not with a manual change?
Answer: Revert the commit in Git, and Argo CD applies the old state. A manual change in the cluster is seen as drift and is replaced again by whatever Git says.

# Advanced

## Order a deployment with waves and hooks
Applying all objects at once can fail, for example when a custom resource needs an operator that is not running yet. A sync wave is a number in an annotation: Argo CD applies lower waves first and waits until their objects are healthy before it goes on. Hooks run a Job at a phase, such as `PreSync` for a database migration or `PostSync` for a quick test. If a `PreSync` Job fails, the rest is not applied, so the old version keeps running. Because a sync can run many times, hook Jobs must be safe to repeat. Do not use waves to order every service. Services should handle a missing neighbor for a while, because that also happens after the deployment.

```yaml
metadata:
  name: migrate-db
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation
```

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

Question: An ApplicationSet saves a lot of copied files. What new risk does it bring, and how do you lower it?
Answer: One wrong change in the template or generator reaches every cluster at once and can even delete applications. Roll changes out one environment at a time, review generator changes carefully and limit each team with projects.
