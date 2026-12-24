---
title: Security in the cluster
level: advanced
---

## Who may do what: users, service accounts and RBAC
Every action in a cluster is a request to the API server. If everybody may do everything, one stolen laptop or one hacked pod is enough to lose all. So each request must answer two questions: who are you, and may you do this?

### Who are you

**Authentication** finds the name behind a request. There are two kinds of callers.

**People and external systems.** Kubernetes has no list of users and no object for them. It trusts a proof from outside: a client certificate that contains the name and the groups, or a token from an identity system of the company through OpenID Connect. In managed clusters the login of the cloud provider is used.

**Programs in pods.** For these there is a real object, the **ServiceAccount**. Each pod runs as one, and if you name none, as `default` of its namespace. The kubelet puts a token into the pod at `/var/run/secrets/kubernetes.io/serviceaccount/token`. It is valid for a limited time, usually about an hour, and is renewed automatically.

Most applications never talk to the Kubernetes API. Then switch the token off, so that an attacker finds nothing:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: shop
  namespace: shop
automountServiceAccountToken: false
```

### May you do this

**Authorization** is done by **role-based access control**, RBAC. There are four kinds of objects:

| Object | Says | Valid in |
|---|---|---|
| `Role` | which actions on which resources | one namespace |
| `ClusterRole` | the same | the whole cluster, or reusable in namespaces |
| `RoleBinding` | who gets a role | one namespace |
| `ClusterRoleBinding` | who gets a ClusterRole | everywhere |

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: deployer
  namespace: shop
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["get", "list", "watch", "patch", "update"]
  - apiGroups: [""]
    resources: ["pods", "pods/log"]
    verbs: ["get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: deployer
  namespace: shop
subjects:
  - kind: ServiceAccount
    name: ci
    namespace: shop
  - kind: Group
    name: shop-developers
    apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: Role
  name: deployer
  apiGroup: rbac.authorization.k8s.io
```

The empty text `""` is the group of the old basic kinds, such as pods, Services and Secrets. `pods/log` is a **subresource**. `pods/exec` is another one, and it is powerful. `roleRef` cannot be changed later. Delete the binding and create it again.

Rules only **add**. There is no "deny". If any binding allows something, it is allowed. Everything else is forbidden. In a few lines:

```python
def allowed(rules, verb, resource):
    return any(
        (verb in rule["verbs"] or "*" in rule["verbs"])
        and (resource in rule["resources"] or "*" in rule["resources"])
        for rule in rules
    )


rules = [
    {"resources": ["deployments"], "verbs": ["get", "patch"]},
    {"resources": ["pods"], "verbs": ["get", "list"]},
]
print(allowed(rules, "patch", "deployments"))
print(allowed(rules, "delete", "pods"))
print(allowed(rules + [{"resources": ["*"], "verbs": ["*"]}], "delete", "pods"))
```

Output:
```text
True
False
True
```

### A useful combination

A ClusterRole can be given with a **RoleBinding**. Then it counts only in the namespace of the binding. So you write a role once and use it in many namespaces. Kubernetes has ready ones: `view`, `edit`, `admin` and `cluster-admin`. `view` does not include Secrets.

```bash
kubectl create rolebinding ana-edit --clusterrole=edit --user=ana -n shop
kubectl auth can-i delete pods -n shop --as ana
kubectl auth can-i --list -n shop --as system:serviceaccount:shop:ci
```

`can-i` with `--as` tests the rights of somebody else, if you may do that. It is the best tool for finding mistakes. The error message names all you need: `User "system:serviceaccount:shop:ci" cannot patch resource "deployments" in API group "apps" in the namespace "shop"`.

### Rights that are larger than they look

- **Create pods**: mount every Secret of the namespace, or use every ServiceAccount in it.
- **`pods/exec`**: work inside every pod.
- **`list` on Secrets**: includes the contents, not only the names.
- **`escalate`, `bind`, `impersonate`**: get more rights than one was given.
- **`*`**: also covers kinds that do not exist yet.

Normally, a user can hand out only rights that they have themselves. The first two of the fourth line switch this protection off.

### Identity outside of the cluster

The token of a ServiceAccount can also prove who the pod is to others. Cloud providers accept it and give short-lived access to storage or databases in return. So no permanent key lies in a Secret. This is called **workload identity**.

### Exercise

A monitoring program in the namespace `monitoring` must read pods and nodes in the whole cluster, and nothing else. Which objects do you create? Why is a `Role` not enough?

### Solution

A ServiceAccount `monitor` in `monitoring`, a ClusterRole with `get`, `list` and `watch` on `pods` and `nodes`, and a ClusterRoleBinding that connects them. A `Role` is valid in one namespace only, and nodes belong to no namespace at all, so only a ClusterRole can name them. With a RoleBinding, the program would see only the pods of one namespace.

### Key points

- People come from outside, and programs in pods use ServiceAccounts.
- A role lists allowed actions, and a binding gives it to somebody.
- Rights only add up, and there is no rule that forbids.
- The right to create pods or to use exec is nearly as strong as reading all Secrets of the namespace.

### Questions

Question: What is the difference between a Role and a ClusterRole?
Answer: A Role belongs to one namespace. A ClusterRole belongs to none and can also cover resources without a namespace, such as nodes. With a ClusterRoleBinding it is valid everywhere, and with a RoleBinding only in the namespace of that binding.

Question: A program in a pod gets "forbidden" when it lists pods. How do you solve it?
Answer: The message names the ServiceAccount and the missing right. I create a Role with get and list on pods and bind it to that ServiceAccount, and check it with kubectl auth can-i and --as. I do not give it cluster-admin.

Question: How do you take one right away from a user who has it through a group?
Answer: RBAC has no deny rules. I must change the role or the binding, or split the group so that this user gets a smaller role. An admission policy can forbid certain actions in addition.

Question: Why should automountServiceAccountToken be false for most applications?
Answer: They never use the Kubernetes API. If an attacker takes over the pod, a mounted token is a gift that they can use for requests to the API server. Without it, one way of attack is gone.

## Pod security: security contexts and standards
A container is a process on the node. If an attacker breaks into your application, the settings of the pod decide whether the damage stays in this container or reaches the machine. The good news: a few lines give strong protection, and the cluster can demand them from everybody.

### The security context

```yaml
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
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 10001
        fsGroup: 10001
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: web
          image: registry.example.com/shop:1.4.0
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          volumeMounts:
            - { name: tmp, mountPath: /tmp }
      volumes:
        - name: tmp
          emptyDir: {}
```

Some settings stand on the pod and count for all containers, others only on a container.

| Setting | Effect |
|---|---|
| `runAsNonRoot` | the kubelet refuses to start a container that would run as root |
| `runAsUser` | sets the number of the user and replaces that of the image |
| `allowPrivilegeEscalation: false` | no process can gain more rights, for example through `sudo` |
| `capabilities.drop: ALL` | takes away the special rights that containers normally keep |
| `readOnlyRootFilesystem` | the files of the image cannot be changed |
| `seccompProfile: RuntimeDefault` | blocks unusual system calls |

This is the standard block for every application. If something does not work with it, give back exactly what is missing, and nothing more.

### Typical errors

- `container has runAsNonRoot and image will run as root`: the image has no user. Set `runAsUser`, or `USER` in the Dockerfile.
- `container has runAsNonRoot and image has non-numeric user (app), cannot verify user is non-root`: the Dockerfile says `USER app`. Write the number.
- `Read-only file system`: the program writes somewhere. Mount an `emptyDir` at that place.
- `Permission denied` on port 80: listen on a high port, such as 8080. The Service can still offer port 80.

### Settings that open the door

`privileged: true` gives nearly all rights of the node. `hostNetwork`, `hostPID` and `hostPath` connect the pod with the machine. Some system agents need them. An application never does. Such a pod is a way to take over the node, and from there the Secrets of all pods on it.

### Rules for everybody

Good settings help only if nobody forgets them. Kubernetes defines three **Pod Security Standards**:

| Level | Allows |
|---|---|
| `privileged` | everything |
| `baseline` | the usual, but no known ways out, such as `privileged`, `hostPath` or the host network |
| `restricted` | only hardened pods: no root, no escalation, all capabilities dropped, a seccomp profile |

A built-in check, **Pod Security Admission**, enforces them per namespace. You switch it on with labels:

```bash
kubectl label namespace shop \
  pod-security.kubernetes.io/enforce=baseline \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/audit=restricted
```

`enforce` refuses pods, `warn` shows a warning to the user, and `audit` writes into the audit log. So you can see first what `restricted` would break, repair it, and then enforce it. Before you change a namespace with running pods, test it:

```bash
kubectl label --dry-run=server --overwrite namespace shop \
  pod-security.kubernetes.io/enforce=restricted
```

The command lists existing pods that would violate the level. Pods that already run are not removed. They are only refused when they are created again.

> The check refuses **pods**. If a Deployment violates the rule, `apply` succeeds with a warning, and no pods appear. The refusal is in the events of the ReplicaSet, just as with quotas.

The older mechanism, PodSecurityPolicy, was removed in version 1.25. If you read about it, the text is old.

### Stronger walls

For code that you do not trust, a shared kernel is not enough. A `RuntimeClass` chooses another runtime, such as gVisor or Kata Containers, which puts a second kernel or a small virtual machine around the pod. With `hostUsers: false`, a pod gets its own **user namespace**: root inside is an ordinary number on the node. It needs a current version of Kubernetes and a node that supports it.

### Exercise

You set `enforce=restricted` for a namespace. A Deployment with nginx no longer gets pods. The events say `violates PodSecurity "restricted:latest": allowPrivilegeEscalation != false, unrestricted capabilities, runAsNonRoot != true, seccompProfile`. The image is `nginx:1.29`. What do you change?

### Solution

Add the four settings from the manifest above. But then the official image fails, because it starts as root, listens on port 80 and writes to `/var/cache/nginx` and `/run`. Use a variant that is made for this, such as `nginxinc/nginx-unprivileged:1.29`, which runs as user 101 and listens on port 8080. Change `containerPort` and the `targetPort` of the Service. The clients still use port 80 of the Service and notice nothing.

### Key points

- Run as a numeric user, drop all capabilities, forbid escalation and use the default seccomp profile.
- `privileged`, host namespaces and `hostPath` give access to the node.
- Labels on the namespace enforce the levels baseline and restricted.
- Refused pods of a Deployment appear only in the events of the ReplicaSet.

### Questions

Question: Which settings would you put into the security context of every application?
Answer: runAsNonRoot with a numeric user, allowPrivilegeEscalation false, all capabilities dropped, the seccomp profile RuntimeDefault, and a read-only root file system with an emptyDir for temporary files. I also switch off the ServiceAccount token if the application does not need it.

Question: What are the Pod Security Standards?
Answer: Three levels for the settings of pods: privileged allows everything, baseline forbids known ways to the host, and restricted demands hardened pods. Labels on a namespace choose which level is enforced, warned about or logged.

Question: An image says USER app, and with runAsNonRoot the pod does not start. Why?
Answer: The kubelet cannot know from the name whether this user is root, because the name exists only in a file inside the image. Use the numeric ID in the Dockerfile, or set runAsUser in the pod.

Question: What replaced PodSecurityPolicy?
Answer: Pod Security Admission, which is built in and enforces the Pod Security Standards with labels on namespaces. For finer rules, use ValidatingAdmissionPolicy or tools such as Kyverno or OPA Gatekeeper.

## Network policies
By default, every pod can talk to every other pod in the cluster, across all namespaces. If an attacker takes over the public website, they can connect to the payment database. **Network policies** are the firewall inside the cluster.

### How a policy works

A policy chooses pods and lists what is allowed for them. The rules are easy to state and often misunderstood:

1. A pod that **no** policy selects may do everything.
2. As soon as a policy selects a pod for a direction, everything in this direction is forbidden except what a policy allows.
3. Several policies add up. There is no order and no "deny" rule.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-from-api
  namespace: shop
spec:
  podSelector:
    matchLabels: { app: db }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector:
            matchLabels: { app: api }
      ports:
        - { protocol: TCP, port: 5432 }
```

In this kind, "ingress" means incoming traffic and "egress" outgoing traffic. It has nothing to do with the object Ingress. The policy selects the database pods. They now accept connections only from pods with the label `app: api` in the same namespace, on port 5432. Answers to an allowed connection always get through. The port is that of the pod and not that of the Service.

> The policies are carried out by the network plugin. If it does not support them, the API accepts your objects, and **nothing happens**. No warning appears. Test it once with a connection that must fail.

### Start with nothing

A good start for each namespace is to forbid everything, and then to allow what is needed:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny
  namespace: shop
spec:
  podSelector: {}
  policyTypes: ["Ingress", "Egress"]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-dns
  namespace: shop
spec:
  podSelector: {}
  policyTypes: ["Egress"]
  egress:
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
      ports:
        - { protocol: UDP, port: 53 }
        - { protocol: TCP, port: 53 }
```

The empty `podSelector: {}` selects all pods of the namespace. The second policy is nearly always needed, because without DNS nothing works. The label `kubernetes.io/metadata.name` is set by Kubernetes itself on every namespace.

A connection needs permission on **both** sides: the egress of the client and the ingress of the server. With the default above, you must allow both.

### And, or: the famous trap

Look closely at the dashes:

```yaml
from:
  - namespaceSelector:
      matchLabels: { team: blue }
    podSelector:
      matchLabels: { app: api }
```

```yaml
from:
  - namespaceSelector:
      matchLabels: { team: blue }
  - podSelector:
      matchLabels: { app: api }
```

The first has **one** entry with two conditions: pods with `app=api` **in** namespaces of the team blue. The second has **two** entries: all pods in the namespaces of blue, **or** pods with `app=api` in the own namespace. One dash turns a narrow rule into a wide one.

```python
def one_entry(pod):
    return pod["team"] == "blue" and pod["app"] == "api"


def two_entries(pod):
    return pod["team"] == "blue" or (pod["app"] == "api" and pod["own_ns"])


pods = [
    {"team": "blue", "app": "api", "own_ns": False},
    {"team": "blue", "app": "batch", "own_ns": False},
    {"team": "red", "app": "api", "own_ns": True},
    {"team": "red", "app": "api", "own_ns": False},
]
for pod in pods:
    both, either = one_entry(pod), two_entries(pod)
    print(f"{pod['team']:4} {pod['app']:5} and={both} or={either}")
```

Output:
```text
blue api   and=True or=True
blue batch and=False or=True
red  api   and=False or=True
red  api   and=False or=False
```

### Traffic from and to the outside

`ipBlock` allows ranges of addresses, for example for a database outside of the cluster:

```yaml
egress:
  - to:
      - ipBlock:
          cidr: 10.20.0.0/16
          except: ["10.20.5.0/24"]
    ports:
      - { protocol: TCP, port: 5432 }
```

Names such as `api.example.com` are not possible in the standard. Some network plugins offer this in their own kinds, together with rules about HTTP paths. Remember to allow the traffic from your ingress controller or gateway to the web pods, or the website goes down with the first default-deny.

Pods with `hostNetwork: true` are usually outside of the reach of policies. And the kubelet may always reach the pods of its node, so probes work.

### Exercise

After you applied `default-deny` and `allow-dns` in the namespace `shop`, the API cannot reach the database, both in `shop`. You add `db-from-api` from the top of the lesson. It still does not work, and the connection times out. What is missing?

### Solution

`db-from-api` allows the incoming side at the database. The outgoing side of the API is still blocked by `default-deny`. Add an egress policy for it:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-to-db
  namespace: shop
spec:
  podSelector:
    matchLabels: { app: api }
  policyTypes: ["Egress"]
  egress:
    - to:
        - podSelector:
            matchLabels: { app: db }
      ports:
        - { protocol: TCP, port: 5432 }
```

A timeout, in place of "connection refused", is the typical sign of a policy, because the packets are dropped without an answer.

### Key points

- Without a policy, all pods can reach each other.
- A selected pod accepts only what some policy allows, and policies add up.
- One list entry with two selectors means "and", two entries mean "or".
- The network plugin must support policies, or they have no effect.

### Questions

Question: What is the default behavior of the network between pods?
Answer: Every pod can reach every other pod in all namespaces. Only when a network policy selects a pod for a direction is the traffic in this direction limited to what policies allow.

Question: You created a policy, but forbidden connections still work. What is the likely reason?
Answer: The network plugin of the cluster does not implement network policies, so the object is only stored. Or the podSelector does not match the pods. I check the labels and test with a temporary pod.

Question: After a default deny policy, applications report that names cannot be resolved. What do you do?
Answer: Allow egress to the DNS pods in kube-system on port 53 for UDP and TCP for all pods of the namespace. Every policy that limits egress needs this.

Question: What is the difference between one from entry with two selectors and two from entries?
Answer: In one entry, both conditions must be true: pods with this label in namespaces with that label. Two entries are alternatives, so each alone is enough. The second form is usually much wider than intended.

## Admission control, encryption and audit
RBAC answers "may this user create a Deployment?" It cannot answer "may this Deployment use an image from the internet?" Such questions about the content of an object are answered by **admission control**. This lesson adds two more parts of a secure cluster: the encryption of stored data and the record of who did what.

### Where admission stands

Each request that changes something goes through these steps:

```text
authentication -> authorization -> mutating admission -> schema check
   -> validating admission -> stored in etcd
```

**Mutating** steps may change the object, for example add a default value or a sidecar. **Validating** steps may only say yes or no. They come last, so they see the final object. Reading is not checked by admission.

Many steps are built in. You already know their effects: LimitRange sets defaults, ResourceQuota refuses, and Pod Security Admission checks the pods.

### Your own rules without a server

A **ValidatingAdmissionPolicy** contains rules in a small language called CEL. The API server evaluates them itself:

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: trusted-images
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: ["apps"]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["deployments"]
  validations:
    - expression: >-
        object.spec.template.spec.containers.all(c,
        c.image.startsWith('registry.example.com/'))
      message: images must come from registry.example.com
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: trusted-images-prod
spec:
  policyName: trusted-images
  validationActions: ["Deny"]
  matchResources:
    namespaceSelector:
      matchLabels: { env: prod }
```

The policy says what is checked, and the binding says where. Start with `validationActions: ["Warn", "Audit"]`, see who would be affected, and then change to `Deny`. A complete rule set would also cover other kinds that create pods, and init containers.

### Webhooks and policy tools

Before this existed, all own rules needed an **admission webhook**: a service in the cluster that the API server asks by HTTPS. Tools such as **Kyverno** and **OPA Gatekeeper** work this way and offer more: they can change objects, create additional ones, check signatures of images and write reports.

A webhook is a risk for the whole cluster. If it does not answer, `failurePolicy: Fail` blocks every request that it is responsible for. If its rule includes pods in `kube-system`, the cluster may not be able to repair itself. The symptom is `failed calling webhook ... context deadline exceeded`. So exclude the system namespaces, run several copies, set a short timeout, and consider `failurePolicy: Ignore` for rules that are not critical.

### Useful rules

| Rule | Reason |
|---|---|
| images only from your own registry | no unknown software |
| no tag `latest`, or only digests | releases can be repeated |
| requests and a memory limit are required | the scheduler can plan |
| a label for the owner is required | costs and questions reach the right team |
| no Service of type `LoadBalancer` outside of `infra` | nobody publishes something by accident |

Begin with few rules and good messages. A developer must understand from the message what to change.

### Encryption at rest

Secrets lie in etcd. Without further steps, they lie there readable, and so do they in every backup. If you run the control plane yourself, give the API server a configuration:

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources: ["secrets"]
    providers:
      - kms:
          apiVersion: v2
          name: company-kms
          endpoint: unix:///var/run/kms/socket.sock
      - identity: {}
```

The first provider is used for writing. `identity` means "not encrypted" and is there so that old data can still be read. With a key service outside of the cluster (KMS), the key is not beside the data. After switching it on, existing Secrets must be written once more:

```bash
kubectl get secrets -A -o json | kubectl replace -f -
```

In managed clusters, this is often an option when you create the cluster.

### Audit logs

The API server can record each request: who, when, what, on which object, and whether it was allowed. A policy decides how much:

```yaml
apiVersion: audit.k8s.io/v1
kind: Policy
rules:
  - level: Metadata
    resources:
      - group: ""
        resources: ["secrets", "configmaps"]
  - level: None
    verbs: ["get", "list", "watch"]
  - level: Request
```

The first rule that matches counts. For Secrets, record only the metadata. Otherwise the passwords themselves are in the log. Send the log to a system outside of the cluster, where an attacker cannot delete it. Useful alarms are: `exec` into production pods, new ClusterRoleBindings, and many refused requests from one ServiceAccount.

### A short list for a secure cluster

1. The API server is not open to the whole internet.
2. People use personal logins, and nobody uses `cluster-admin` every day.
3. Namespaces enforce `baseline` or `restricted`.
4. Network policies begin with a default deny.
5. Secrets are encrypted and come from a central store.
6. Images are scanned, and only trusted registries are allowed.
7. Nodes and the control plane get updates in time.
8. Audit logs are stored elsewhere, and somebody reads the alarms.

### Exercise

On Monday morning, no pod can be created in the entire cluster. The events say `failed calling webhook "check.policy.example.com": connect: connection refused`. The policy service itself runs as a Deployment in the cluster, and its node failed at night. Explain the deadlock, and solve it.

### Solution

The API server must ask the webhook for each new pod. The webhook has no running pod, and its own new pod also needs the permission of the webhook. So it can never start. As an emergency measure, remove the configuration for a moment: save it with `kubectl get validatingwebhookconfiguration policy -o yaml > saved.yaml`, delete it, wait until the policy service runs, and apply the file again. To prevent it, exclude the namespace of the policy service and `kube-system` with a `namespaceSelector`, and run three copies on different nodes with a disruption budget.

### Key points

- RBAC checks the user and the action, and admission checks the content of the object.
- `ValidatingAdmissionPolicy` checks rules without an additional service.
- A webhook that does not answer can stop the whole cluster.
- Encrypt Secrets in etcd, and keep audit logs outside of the cluster.

### Questions

Question: What is admission control?
Answer: The step after authentication and authorization, before an object is stored. Mutating admission can change the object, validating admission can refuse it. Rules such as trusted registries, required labels or pod security are enforced there.

Question: Why can a webhook take down a cluster, and how do you protect yourself?
Answer: With failurePolicy Fail, every matching request is refused when the webhook does not answer. If that includes pods, even the webhook itself cannot be restarted. Exclude system namespaces and its own namespace, run several copies, use a short timeout, and prefer built-in policies where they are enough.

Question: Secrets are encrypted at rest now. Are old Secrets protected too?
Answer: Not automatically. The setting is used when an object is written. Read and replace all Secrets once, so that they are stored again in encrypted form. Old backups still contain the readable values.

Question: How do you find out who deleted a Deployment last night?
Answer: From the audit log of the API server. It records the user, the time, the verb and the object. Without audit logging there is no reliable answer, because events expire after about an hour and do not name the user.
