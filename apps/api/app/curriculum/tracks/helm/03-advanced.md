---
title: In depth
level: advanced
---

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

### Key points

- The hook runs before the new Pods replace the old ones, so the old code uses the changed schema for a while.

### Questions

Question: A migration runs as a pre-upgrade hook. Why must the new schema still work with the old application version?
Answer: The hook runs before the new Pods replace the old ones, so the old code uses the changed schema for a while. If a later step fails, the old code may stay for much longer.

## Drift, custom resources and failed upgrades
Helm 3 compares three things in an upgrade: the last manifest it applied, the new manifest and the live object. This keeps fields that other tools added, but a manual edit to a field that your chart did not change may stay in place unnoticed. Helm also treats files in a chart's `crds` folder in a special way: it installs them the first time and never upgrades or deletes them, because removing a custom resource definition deletes every object of that type. So you upgrade those definitions as a separate step. Finally, by default an upgrade can report success while the new Pods crash. Use `--wait` with a timeout so that Helm checks readiness.

```bash
helm get manifest shop --namespace prod | kubectl diff --namespace prod -f -
helm upgrade shop ./shop --namespace prod --wait --timeout 5m
```

### Key points

- Helm installs files from the crds folder only once and does not upgrade them, since a mistake there could delete all objects of that type.

### Questions

Question: You upgraded a chart, but its custom resource definitions are still the old version. Why, and what do you do?
Answer: Helm installs files from the crds folder only once and does not upgrade them, since a mistake there could delete all objects of that type. Apply the new definitions yourself as a separate, reviewed step before the upgrade.
