---
title: Project, one repository for three environments
level: advanced
---

## Project: from an empty cluster to a delivery with review
You build a complete delivery on your own machine: one repository, a shop in the environments test, staging and prod, a project with limits, automated sync with protection, and a promotion by pull request. At the end, you destroy the cluster and bring it back from Git.

### Step 1: the repository

```text
deploy/
  bootstrap/root.yaml
  platform/
    project-shop.yaml
    appset-shop.yaml
  shop/
    base/
      deployment.yaml
      service.yaml
      migrate-job.yaml
      kustomization.yaml
    test/kustomization.yaml
    staging/kustomization.yaml
    prod/kustomization.yaml
```

The folder `platform` belongs to the platform team, the folder `shop` to the shop team. This border becomes a rule in Git later.

### Step 2: the base

```yaml
# shop/base/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - deployment.yaml
  - service.yaml
  - migrate-job.yaml
labels:
  - pairs: { team: shop }
```

```yaml
# shop/base/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      containers:
        - name: web
          image: nginx
          ports: [{ containerPort: 80 }]
          readinessProbe:
            httpGet: { path: /, port: 80 }
          resources:
            requests: { cpu: 50m, memory: 64Mi }
            limits: { memory: 128Mi }
```

A readiness probe is part of the base. Without it, Argo CD would call a pod healthy before it can answer.

The migration is a Job with a hook. Here it only waits three seconds, but it shows the behavior:

```yaml
# shop/base/migrate-job.yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: shop-migrate
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation
spec:
  backoffLimit: 0
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: busybox:1.37
          command: ["sh", "-c", "echo migrating; sleep 3"]
```

### Step 3: the overlays

```yaml
# shop/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources: [../base]
replicas:
  - { name: shop, count: 3 }
images:
  - { name: nginx, newTag: "1.28.0" }
```

`test` and `staging` look the same with `count: 1`. Check each one before you commit: `kubectl kustomize shop/prod`.

### Step 4: the project

```yaml
# platform/project-shop.yaml
apiVersion: argoproj.io/v1alpha1
kind: AppProject
metadata:
  name: shop
  namespace: argocd
spec:
  sourceRepos: ["https://git.example.com/platform/deploy.git"]
  destinations:
    - { server: "https://kubernetes.default.svc", namespace: "shop-*" }
  clusterResourceWhitelist:
    - { group: "", kind: Namespace }
```

`Namespace` is allowed, because Argo CD is to create the namespaces. Everything else without a namespace is forbidden.

### Step 5: three applications from one template

```yaml
# platform/appset-shop.yaml
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: shop
  namespace: argocd
spec:
  goTemplate: true
  goTemplateOptions: ["missingkey=error"]
  syncPolicy:
    applicationsSync: create-update
  generators:
    - list:
        elements:
          - { env: test }
          - { env: staging }
          - { env: prod }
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
      syncPolicy:
        automated: { prune: true, selfHeal: true }
        syncOptions: [CreateNamespace=true, PruneLast=true]
```

### Step 6: the root and the start

```yaml
# bootstrap/root.yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: root
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://git.example.com/platform/deploy.git
    targetRevision: main
    path: platform
  destination:
    server: https://kubernetes.default.svc
    namespace: argocd
  syncPolicy:
    automated: { selfHeal: true }
```

Replace the address with your own repository everywhere, commit, push, and apply this one file by hand: `kubectl apply -f bootstrap/root.yaml`. After about two minutes, `argocd app list` shows four applications. The root has no `prune`, since it manages the most important objects.

### Step 7: a release

1. In `test`, write `newTag: "1.29.0"`, commit and push. Follow it with `argocd app get shop-test --refresh`. You see the Job first, then the Deployment.
2. Create a branch, change `staging`, open a pull request, read the difference, merge.
3. Do the same for `prod`. The merge **is** the deployment.

Add the protection in your Git server: `main` accepts only pull requests, and the folders `shop/prod` and `platform` need the approval of named people. A check in the pipeline catches simple errors:

```bash
for env in test staging prod; do
  kubectl kustomize "shop/$env" > "/tmp/$env.yaml"
  if grep "image:" "/tmp/$env.yaml" | grep -Evq ":v?[0-9][^/]*$|@sha256:"; then
    echo "$env: image without a fixed version" && exit 1
  fi
done
```

The second `grep` finds every image line that does not end with a version number or a digest.

### Step 8: break it

1. `kubectl -n shop-prod scale deploy/shop --replicas=1`. Watch how quickly there are 3 again.
2. Set a tag that does not exist in `test`. The application becomes `Synced` and then `Degraded`, while the old pod still answers. Repair it with `git revert`.
3. Change the command of the Job to `exit 1`. The sync fails in `PreSync`, and the Deployment is not touched.
4. In an overlay, add a ClusterRole. The project refuses it: `is not permitted in project shop`.

### Step 9: the real test

```bash
kind delete cluster --name gitops
kind create cluster --name gitops
# install Argo CD as in the first lesson, then:
kubectl apply -f bootstrap/root.yaml
```

After a few minutes, everything is back, without any document about the steps. Measure the time. What is missing? The password of the administrator, the credentials of a private repository and all data in volumes. This list is your real plan for a disaster.

### What to add for real use

- an operator for secrets, with a store outside
- notifications for failed syncs and degraded applications
- webhooks for speed, single sign-on, and no `admin` account
- quotas and network rules for each namespace, as part of `platform`
- two clusters, so that errors of the platform in the test do not reach production

### Exercise

Add a fourth environment `demo` that has the same image as `prod` but one copy. List the files that change. What happens if the element is deleted from the list again after the demonstration?

### Solution

A new file `shop/demo/kustomization.yaml` with `count: 1` and the tag of `prod`, and one line `- { env: demo }` in the ApplicationSet. When the element is removed, the application stays, because `applicationsSync: create-update` forbids deletions. This protects production, but the cleaning is now work by hand: `argocd app delete shop-demo`. Since generated applications have a finalizer that removes their objects, the pods and the Service disappear too. The namespace itself, created by `CreateNamespace`, remains and must be deleted separately.

### Key points

- One root application by hand, everything else from Git.
- The project limits the team, and the rules of the Git server limit the merge.
- A promotion is a small pull request, and the merge is the deployment.
- Rebuild the cluster from Git once, to find out what is missing.

### Questions

Question: Describe the structure of a GitOps repository for three environments.
Answer: A base with the common manifests and one overlay folder for each environment with its copies, image tag and settings. A separate folder for the platform with projects and ApplicationSets. One root application points at this folder. All on one branch, with review rules for production.

Question: Which safety nets prevent that a wrong commit destroys production?
Answer: Review and code owners in Git, checks of the rendered manifests in the pipeline, a project that limits kinds and targets, a PreSync hook that stops before the deployment, annotations against pruning for data, and probes, so that a broken version does not replace the running pods.

Question: You rebuild a cluster from Git. What does not come back by itself?
Answer: Data in volumes, secrets that are not in Git, the credentials for private repositories, and things outside of the cluster such as DNS entries. Each of these needs its own backup or automation.
