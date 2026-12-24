---
title: Going further
level: intermediate
---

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

### Key points

- Synced only means that the cluster matches Git.

### Questions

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

### Key points

- Revert the commit in Git, and Argo CD applies the old state.

### Questions

Question: With automated sync and self-heal on, how do you undo a bad deployment, and why not with a manual change?
Answer: Revert the commit in Git, and Argo CD applies the old state. A manual change in the cluster is seen as drift and is replaced again by whatever Git says.
