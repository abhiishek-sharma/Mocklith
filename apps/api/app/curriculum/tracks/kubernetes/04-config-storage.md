---
title: Configuration and storage
level: intermediate
---

## ConfigMaps: settings outside the image
The same image should run in test and in production. Only the settings differ: the log level, the address of another service, a configuration file. In Kubernetes these settings live in a **ConfigMap**, an object that holds keys and values. Pods read it as environment variables or as files.

### Creating one

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-config
data:
  LOG_LEVEL: info
  CACHE_SECONDS: "60"
  app.yaml: |
    features:
      search: true
    page_size: 25
```

All values are text, so a number needs quotes. A value can be a whole file, as with `app.yaml`. The sign `|` keeps the line breaks. From existing files, kubectl makes the object for you:

```bash
kubectl create configmap shop-config --from-file=app.yaml \
  --from-literal=LOG_LEVEL=info --dry-run=client -o yaml > configmap.yaml
```

### Using it as variables

```yaml
containers:
  - name: web
    image: registry.example.com/shop:1.4.0
    env:
      - name: LOG_LEVEL
        valueFrom:
          configMapKeyRef:
            name: shop-config
            key: LOG_LEVEL
    envFrom:
      - configMapRef:
          name: shop-config
```

`env` with `configMapKeyRef` takes a single key. `envFrom` takes all keys at once. That is short, but nobody sees which variables the application uses, and keys that are no valid names cause surprises. Prefer single keys, or a ConfigMap that holds only variables.

If the ConfigMap or the key is missing, the container does not start. The status is `CreateContainerConfigError`, and `describe` names what is missing. `optional: true` allows it to be missing.

### Using it as files

```yaml
spec:
  containers:
    - name: web
      image: registry.example.com/shop:1.4.0
      volumeMounts:
        - name: config
          mountPath: /etc/shop
          readOnly: true
  volumes:
    - name: config
      configMap:
        name: shop-config
        items:
          - key: app.yaml
            path: app.yaml
```

The directory `/etc/shop` now contains the file `app.yaml`. A mount hides everything the image has in this directory. To put a single file into a directory that must keep its other files, use `subPath: app.yaml` with `mountPath: /etc/shop/app.yaml`.

### What happens after a change

This is the most common question about ConfigMaps, and the answer depends on the way you use it.

| Use | After a change of the ConfigMap |
|---|---|
| environment variable | nothing, until the pod is replaced |
| mounted directory | the files change within about a minute or two |
| mounted with `subPath` | nothing, until the pod is replaced |

And even with a mounted directory, the application must notice the change and read the file again. Many do not. So the usual way is to start new pods after a change.

```bash
kubectl rollout restart deployment shop
```

This is easy to forget. And there is a hidden danger: a pod that happens to be replaced at night gets the new settings, while the others still have the old ones. A better pattern is a **new name for each content**. Tools do this for you. Kustomize adds a hash to the name, such as `shop-config-7f2k8m`. The pod template then changes with the configuration, a rolling update starts, and a rollback also brings back the old settings. In Helm, people write a hash of the file into an annotation of the template.

### Limits and good habits

- A ConfigMap can hold at most 1 MiB. Larger files belong in a volume or in object storage.
- `immutable: true` forbids changes. It protects against accidents and saves the cluster work, since the nodes no longer watch the object.
- A ConfigMap is visible only in its own namespace.
- It is not for passwords. That is what the next lesson is about.

### Facts about the pod itself

Sometimes the application needs to know something about its pod, such as its name or the memory limit. The **downward API** provides this without any request to the API server:

```yaml
env:
  - name: POD_NAME
    valueFrom:
      fieldRef: { fieldPath: metadata.name }
  - name: MEMORY_LIMIT
    valueFrom:
      resourceFieldRef: { resource: limits.memory }
```

### Exercise

A Deployment mounts a ConfigMap with `nginx.conf` through `subPath`. An administrator changes the ConfigMap and waits ten minutes. Nothing happens. She then removes `subPath` and mounts the directory. The file in the container changes now, but nginx still behaves as before. Explain both.

### Solution

A file mounted with `subPath` is never updated in a running pod. With the directory mount, the kubelet replaces the files after a short time. But nginx reads its configuration only at the start and on a reload signal, so the new file has no effect. The simple solution for both is `kubectl rollout restart deployment web` after each change, or better a new name for each version of the configuration, which starts a rolling update by itself.

### Key points

- A ConfigMap holds settings as text and is used as variables or files.
- Variables and `subPath` mounts never change in a running pod.
- A missing key gives `CreateContainerConfigError`.
- A new name for each content makes changes visible as rollouts and allows a rollback.

### Questions

Question: You changed a ConfigMap, but the application still uses the old value. Why?
Answer: Environment variables are set when the container starts and never change afterwards. Mounted files are updated after a short delay, but not with subPath, and the application must read them again. The usual step is a rollout restart.

Question: Why do tools add a hash to the name of a ConfigMap?
Answer: The pod template refers to the name. When the content changes, the name changes, so the template changes, and the Deployment starts a rolling update. All pods get the same settings, and a rollback restores the old ones, because the old ConfigMap still exists.

Question: A new pod is in the state CreateContainerConfigError. What is the cause?
Answer: The container refers to a ConfigMap or Secret, or a key in one, that does not exist in this namespace. kubectl describe pod names the missing object. Often it was created in another namespace or the key is misspelled.

## Secrets: what they protect and what they do not
Passwords, tokens and private keys must also come from outside the image. Kubernetes has its own kind for them, the **Secret**. It looks almost like a ConfigMap, and the name promises more than the object does. So it is important to know what is protected.

### Creating and using a Secret

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: shop-db
type: Opaque
stringData:
  username: shop
  password: change-me
```

You write `stringData` in plain text, and the API server stores it under `data`, encoded in base64. In a pod it works like a ConfigMap, with `secretKeyRef`, `secretRef` or a volume:

```yaml
spec:
  containers:
    - name: api
      image: registry.example.com/shop-api:1.4.0
      env:
        - name: DB_USER
          valueFrom:
            secretKeyRef: { name: shop-db, key: username }
      volumeMounts:
        - { name: db, mountPath: /run/secrets/db, readOnly: true }
  volumes:
    - name: db
      secret:
        secretName: shop-db
        defaultMode: 0400
```

The file `/run/secrets/db/password` then holds the password. On the node, such a volume lies in memory and never on the disk. Files are better than variables, because variables appear in error reports, are passed on to child processes and are easily printed by accident. If the container runs as a normal user, files with the mode `0400` may not be readable for it, since they belong to root. Then set `fsGroup` in the security context of the pod and use the mode `0440`.

### base64 is not encryption

```python
import base64

stored = base64.b64encode(b"change-me").decode()
print(stored)
print(base64.b64decode(stored).decode())
```

Output:
```text
Y2hhbmdlLW1l
change-me
```

Anybody can turn it back without a key. The encoding exists only so that binary data fits into YAML. So a Secret in a Git repository is a password in a Git repository.

```bash
kubectl get secret shop-db -o jsonpath='{.data.password}' | base64 -d
```

> A favorite mistake: `echo "change-me" | base64` also encodes the line end, and then the password is wrong. Use `echo -n`, or `stringData`, which needs no encoding.

### What a Secret does give you

- It is a separate kind, so access rights can be given separately from ConfigMaps.
- It is sent only to nodes that run a pod which needs it.
- `kubectl describe` does not show its values.
- The storage in etcd **can** be encrypted, but an administrator must configure this. Managed clusters often do it in some form. Check it.

### Who can read it

More people than you think. Whoever may `get` or `list` Secrets in the namespace. Whoever may **create pods** in the namespace, since a pod can mount any Secret there and print it. Whoever has administrator rights on a node with such a pod. And whoever can read etcd or its backups. So use separate namespaces for separate trust, and give out the right to create pods with care.

### Where the real value comes from

You need the objects in the cluster, but not in plain text in Git. There are three common ways:

| Way | How it works | Examples |
|---|---|---|
| External store | a controller reads a central store and creates the Secret | External Secrets Operator |
| Encrypted in Git | the file is encrypted, and only the cluster or the pipeline can decrypt it | Sealed Secrets, SOPS |
| Mounted directly | a driver mounts the value from the store into the pod, without an object | Secrets Store CSI Driver |

The first is the most widespread. The central store records who read what, and the password can be changed in one place. When it changes, remember the rule from the last lesson: pods with variables must be replaced.

Even better is a password that does not exist. Many clouds let a pod prove its identity with its service account and get short-lived access without any stored key. The chapter on security returns to this.

### Types

Besides `Opaque` there are types with a fixed form. `kubernetes.io/tls` holds a certificate and a key. `kubernetes.io/dockerconfigjson` holds the login for a private registry:

```bash
kubectl create secret docker-registry regcred \
  --docker-server=registry.example.com \
  --docker-username=puller --docker-password="$TOKEN"
```

The pod names it under `imagePullSecrets: [{ name: regcred }]`. If it is missing or in another namespace, you get `ImagePullBackOff`.

### Exercise

An audit finds that developers have the role "may create Deployments, but not read Secrets" in the namespace `prod`. The auditor asks whether the database password is safe from them. What do you answer, and what do you propose?

### Solution

It is not safe. A developer can create a Deployment whose pod mounts the Secret and prints it to the log. The missing right to read Secrets protects only against the direct way. Proposals: nobody creates workloads in `prod` by hand. A deployment tool applies reviewed files from Git, and people have only the right to read there. If different teams share the cluster, each gets its own namespace, so a team can reach only its own Secrets.

### Key points

- base64 is an encoding, not a protection.
- The right to create pods in a namespace includes access to its Secrets.
- Mount Secrets as files, and turn on encryption at rest.
- Keep the source of the value in a secret store or encrypted, never in plain text in Git.

### Questions

Question: What is the difference between a ConfigMap and a Secret?
Answer: Both hold keys and values. A Secret is meant for sensitive data: it has its own access rights, is kept in memory on the nodes, is not shown by describe, and can be encrypted in etcd. Its values are only base64 encoded, so it is not safe by itself.

Question: Is it fine to commit a Secret manifest to a private Git repository?
Answer: No. base64 can be decoded by anyone who can read the repository, including old copies and its history. Commit an encrypted form, as with SOPS or Sealed Secrets, or only a reference to an external secret store.

Question: A user may create pods but may not read Secrets. Can they get a password anyway?
Answer: Yes. They create a pod that mounts the Secret or uses it as a variable, and read it there. So the right to create workloads must be limited too, and different trust levels need different namespaces.

Question: How do you rotate a database password without downtime?
Answer: Create a second user or a second valid password first, put it into the secret store, and let the pods restart in a rolling update. When all pods use the new one, remove the old one. If the database allows only one password, there is a short time in which old connections work but new ones fail.

## Volumes that live with the pod
Files in a container disappear when the container restarts. Often you need a bit more: two containers want to share files, a temporary directory should survive a restart, or a file should come from the API. For this, a pod defines **volumes**, and its containers mount them.

### Two places in the manifest

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: report
spec:
  volumes:
    - name: work
      emptyDir:
        sizeLimit: 1Gi
  containers:
    - name: writer
      image: alpine:3.22
      command: ["sh", "-c", "while true; do date > /out/now; sleep 5; done"]
      volumeMounts:
        - name: work
          mountPath: /out
    - name: reader
      image: nginx:1.29
      volumeMounts:
        - name: work
          mountPath: /usr/share/nginx/html
          readOnly: true
```

Under `volumes` you say what the volume **is**, once for the whole pod. Under `volumeMounts` each container says **where** it wants to see it. The names must match. If they do not, the API server refuses the pod.

### emptyDir

An `emptyDir` is created empty when the pod arrives on a node, and deleted when the pod leaves it. It survives a crash of a container, because the pod is still the same. It does not survive the replacement of the pod.

Uses are temporary files, a cache, and files that containers hand to each other. With `medium: Memory`, it lives in memory. That is fast, but it counts toward the memory limit of the containers that write to it. If the content passes `sizeLimit`, the pod is evicted from the node.

This is important with a read-only root file system, which you will meet in the security chapter: mount an `emptyDir` at `/tmp`, and most programs are content.

### hostPath: files of the node

```yaml
volumes:
  - name: logs
    hostPath:
      path: /var/log
      type: Directory
```

This mounts a directory of the node. Agents that collect logs or watch the machine need it. For applications it is wrong for two reasons. On another node the files are different, so a pod "loses" its data when it moves. And it is a security hole: a pod that may mount `/` of the node owns the node. Many clusters forbid it for normal users.

### Files from the API

ConfigMaps and Secrets are volumes too, as you have seen. A **projected** volume puts several sources into one directory:

```yaml
volumes:
  - name: settings
    projected:
      sources:
        - configMap: { name: shop-config }
        - secret: { name: shop-db }
        - downwardAPI:
            items:
              - path: labels
                fieldRef: { fieldPath: metadata.labels }
```

### Overview

| Volume | Lives as long as | Use |
|---|---|---|
| `emptyDir` | the pod | temporary files, sharing between containers |
| `configMap`, `secret`, `projected` | the object | settings and credentials |
| `hostPath` | the node | agents of the system |
| `persistentVolumeClaim` | the claim, independent of pods | databases, uploads |
| `ephemeral` | the pod, on real storage | very large temporary data |

### Permissions

Many images run as a normal user, for example 10001. A freshly mounted volume often belongs to root, and the program gets `Permission denied`. The security context of the pod helps:

```yaml
spec:
  securityContext:
    runAsUser: 10001
    fsGroup: 10001
    fsGroupChangePolicy: OnRootMismatch
```

`fsGroup` makes Kubernetes give the files of the volume to this group, with write access. With a volume that has millions of files, this can take minutes at each start. `OnRootMismatch` skips the work if the top directory is already right. `fsGroup` has no effect on `hostPath`, and with network file systems it depends on the driver.

### Space on the node

The writable layers of containers, their logs and `emptyDir` share the disk of the node. You can request and limit this like memory:

```yaml
resources:
  requests:
    ephemeral-storage: 500Mi
  limits:
    ephemeral-storage: 2Gi
```

A pod above its limit is evicted, with the reason in its status. If the disk of the node as a whole runs low, the kubelet removes unused images and then evicts pods, starting with those that use more than they requested.

### Exercise

An application resizes images. It needs about 5 GB of temporary space per job, runs with a read-only root file system as user 10001, and was evicted yesterday with the message `Pod ephemeral local storage usage exceeds the total limit of containers 2Gi`. Write the relevant parts of the pod.

### Solution

```yaml
spec:
  securityContext:
    runAsUser: 10001
    fsGroup: 10001
  containers:
    - name: resize
      image: registry.example.com/resize:2.1.0
      securityContext:
        readOnlyRootFilesystem: true
      resources:
        requests: { ephemeral-storage: 6Gi }
        limits: { ephemeral-storage: 8Gi }
      volumeMounts:
        - { name: tmp, mountPath: /tmp }
  volumes:
    - name: tmp
      emptyDir: { sizeLimit: 7Gi }
```

The request makes sure that the pod goes to a node with enough free disk. The limit is above the need. The program should also delete files after each job. Otherwise the limit is only reached later.

### Key points

- `volumes` says what it is, and `volumeMounts` says where each container sees it.
- `emptyDir` survives a container restart but not the replacement of the pod.
- `hostPath` is for system agents and not for applications.
- `fsGroup` solves most permission problems with volumes.

### Questions

Question: Does the content of an emptyDir survive a crash of the container?
Answer: Yes. It belongs to the pod and not to the container, so a restarted container finds the files again. It is deleted when the pod is removed or replaced, for example during an update or after a node failure.

Question: Why is hostPath dangerous?
Answer: The pod sees directories of the node. With write access to the right path it can take over the machine and thereby other pods. The data also stays on that node, so a pod that is started elsewhere does not find it. Only trusted system agents should use it.

Question: A container that runs as user 10001 cannot write to its mounted volume. What do you do?
Answer: The volume belongs to root. I set fsGroup in the security context of the pod, so that Kubernetes gives the files to a group that the process belongs to. Running the container as root would also work, but it gives up a protection for no reason.

## Persistent volumes, claims and storage classes
A database needs storage that outlives every pod and follows it to another node. In a cloud this is a network disk, in your own data center perhaps a storage system. An application developer should not need to know which. Kubernetes separates the wish from the thing.

### Three objects

- A **PersistentVolumeClaim**, short PVC, is the wish: "I need 20 GB that one node can write to". It belongs to a namespace, and you write it.
- A **PersistentVolume**, short PV, is a real piece of storage in the cluster.
- A **StorageClass** describes how new volumes of a kind are made. A driver, called a **provisioner**, does the work. This is the usual way today and is called **dynamic provisioning**.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: uploads
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: fast
  resources:
    requests:
      storage: 20Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: files
spec:
  containers:
    - name: web
      image: registry.example.com/files:1.2.0
      volumeMounts:
        - { name: data, mountPath: /data }
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: uploads
```

The driver creates a disk of 20 GB, a PV for it, and binds the two together. Without `storageClassName`, the default class of the cluster is used. When the pod is replaced, the new one uses the same claim and finds the same files.

```bash
kubectl get pvc,pv
kubectl get storageclass
```

### Access modes

| Mode | Short | Meaning |
|---|---|---|
| `ReadWriteOnce` | RWO | read and write from **one node** |
| `ReadWriteOncePod` | RWOP | read and write by exactly one pod |
| `ReadOnlyMany` | ROX | read from many nodes |
| `ReadWriteMany` | RWX | read and write from many nodes |

Note "one node": two pods on the same node can both use an RWO volume. Network disks of the clouds offer only RWO. For RWX you need a network file system, such as NFS or a file service of the cloud. A claim with a mode that the driver does not support stays `Pending`.

This leads to a famous problem. A Deployment with one pod and an RWO volume is updated. The rolling update starts the new pod first, perhaps on another node, but the disk is still attached to the old node. The event says `Multi-Attach error for volume`, and the update hangs. Use `strategy: Recreate` for such a Deployment, or a StatefulSet.

### The StorageClass

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast
provisioner: csi.example.com
parameters:
  type: ssd
reclaimPolicy: Retain
allowVolumeExpansion: true
volumeBindingMode: WaitForFirstConsumer
```

- `provisioner` names the driver. Drivers follow a common standard, the **Container Storage Interface**, CSI.
- `volumeBindingMode: WaitForFirstConsumer` creates the disk only when a pod needs it, in the zone where the pod is placed. With `Immediate`, the disk may be made in a zone where no node has room for the pod. The pod then can never start.
- `reclaimPolicy` says what happens to the disk when the **claim** is deleted. `Delete` destroys it with the data, and this is the default of most classes. `Retain` keeps it, and an administrator must clean up by hand.

> Deleting a namespace deletes its claims, and with the policy `Delete` also the disks and the data. For important data, use a class with `Retain`, and make backups.

A claim that is in use cannot vanish: it stays `Terminating` until no pod uses it any more.

### Growing

If the class allows it, you raise the size in the claim, and the disk and the file system grow, usually without a stop:

```bash
kubectl patch pvc uploads \
  -p '{"spec":{"resources":{"requests":{"storage":"50Gi"}}}}'
```

Making a volume smaller is not possible.

### Snapshots

If the driver supports it, a `VolumeSnapshot` freezes the state of a volume, and a new claim can start from it with `dataSource`. This is quick and useful before an upgrade. It is no full backup: many systems keep it in the same place, and for a running database it corresponds to a sudden power cut. The database must recover when it starts from it.

### Local disks

A disk inside the node is much faster than one over the network, but it does not move. The kind `local` binds a volume to one node. This fits databases that copy their data to other members themselves. If the node dies, the member must be built again.

### Exercise

A claim is `Pending` for minutes. `kubectl describe pvc uploads` shows one of these events. Explain each: (a) `waiting for first consumer to be created before binding`; (b) `storageclass.storage.k8s.io "fst" not found`; (c) `no persistent volumes available for this claim and no storage class is set`.

### Solution

(a) This is normal. The class waits until a pod uses the claim. Create the pod, and it goes on. (b) A typing error in the name of the class. The field cannot be changed, so delete the claim and create it again. (c) The claim names no class, and the cluster has no default class. `kubectl get storageclass` shows whether one is marked `(default)`. Name a class in the claim, or mark one as the default.

### Key points

- A claim is the wish, a persistent volume is the storage, and a storage class makes new ones.
- `ReadWriteOnce` means one node, and `ReadWriteMany` needs a shared file system.
- With the policy `Delete`, deleting the claim destroys the data.
- Use `WaitForFirstConsumer` so that the disk is created in the right zone.

### Questions

Question: What is the difference between a PersistentVolume and a PersistentVolumeClaim?
Answer: The volume is the real storage, an object of the cluster. The claim is a request from an application for storage of a certain size and access mode, in its namespace. Kubernetes binds a claim to a fitting volume, or a storage class creates one.

Question: A Deployment with a ReadWriteOnce volume hangs during updates with a Multi-Attach error. Why, and what helps?
Answer: The rolling update starts the new pod before the old one ends. If it lands on another node, the disk cannot be attached there, because it is still attached to the old one. Use the strategy Recreate or a StatefulSet, which stops the old pod first.

Question: What happens to the data when someone deletes a PVC?
Answer: It depends on the reclaim policy. With Delete, the disk is removed with all its data. With Retain, the volume stays in the state Released, and an administrator can recover the data. Pods that still use the claim delay the deletion.

Question: Why can a pod stay Pending with a "volume node affinity conflict"?
Answer: The disk exists in one zone or on one node, and no node there can take the pod, because of missing resources or other rules. It is typical for disks that were created before the pod was scheduled. WaitForFirstConsumer avoids it.
