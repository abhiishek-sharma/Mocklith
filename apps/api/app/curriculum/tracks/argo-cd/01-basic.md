---
title: The basics
level: basic
---

## Git holds the desired state
In GitOps, a Git repository describes how the system should look, and a program inside the cluster makes it so. Argo CD is such a program for Kubernetes. It reads manifests from Git, compares them with the live cluster and applies the difference. You deploy by merging a change, so each deployment has an author, a review and a history. Your build pipeline no longer needs a password for the production cluster, because the cluster pulls changes instead of receiving them. The trap is a quick manual fix with `kubectl`: it is not in Git, so it will be shown as a difference and probably overwritten.

### Key points

- The pipeline does not need powerful cluster credentials, so a stolen pipeline secret is less harmful.

### Questions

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

### Key points

- It connects a source in Git with a destination.

### Questions

Question: What does an Argo CD Application connect, and which details does each side need?
Answer: It connects a source in Git with a destination. The source needs a repository, a revision and a path; the destination needs a cluster and a namespace.
