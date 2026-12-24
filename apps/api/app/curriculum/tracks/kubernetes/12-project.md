---
title: Project that deploys a polling application step by step
level: advanced
---

## Project part 1: the application, its image and a database
You will bring a complete application into a cluster, piece by piece, and test each piece before the next. The application is a poll: people vote for a drink, and a page shows the result. It is small, but it has everything that real services have: an API, a database, a schema, secrets, traffic from outside and updates.

### The plan

| Object | Purpose |
|---|---|
| Namespace `polls` | keeps everything together |
| Secret, ConfigMap | password and settings |
| StatefulSet and headless Service `db` | PostgreSQL with one disk |
| Job `migrate` | creates the table |
| Deployment and Service `api` | the application, three copies |
| HTTPRoute, NetworkPolicy, HPA, PodDisruptionBudget | entry, protection, scaling |

You need Docker, kind and kubectl. Create a cluster with three workers, as in the first chapter: `kind create cluster --name polls --config kind.yaml`.

### The code

`requirements.txt` holds `flask`, `gunicorn` and `psycopg[binary]`, each with a fixed version. This is `app.py`:

```python
import os
import sys

import psycopg
from flask import Flask, jsonify, request

app = Flask(__name__)
CHOICES = os.environ.get("CHOICES", "tea,coffee").split(",")


def connect():
    with open("/run/secrets/db/password", encoding="utf-8") as file:
        password = file.read().strip()
    return psycopg.connect(
        host=os.environ["DB_HOST"],
        dbname="polls",
        user="polls",
        password=password,
        connect_timeout=3,
    )


@app.get("/livez")
@app.get("/readyz")
def alive():
    return "ok"


@app.post("/votes")
def vote():
    choice = (request.get_json(silent=True) or {}).get("choice")
    if choice not in CHOICES:
        return jsonify(error="unknown choice"), 400
    with connect() as db:
        db.execute("INSERT INTO votes (choice) VALUES (%s)", (choice,))
    return jsonify(status="counted"), 201


@app.get("/results")
def results():
    with connect() as db:
        rows = db.execute("SELECT choice, count(*) FROM votes GROUP BY choice")
        return jsonify(dict(rows.fetchall()))


if __name__ == "__main__" and sys.argv[1:] == ["migrate"]:
    with connect() as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS votes ("
            " id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,"
            " choice text NOT NULL,"
            " created_at timestamptz NOT NULL DEFAULT now())"
        )
    print("schema is ready")
```

Neither health address asks the database. If the database is down, users get a clear error from the API, and Kubernetes does not take all pods out of the traffic. In a larger program, `/readyz` would also check whether this pod has finished loading.

### The image

```dockerfile
FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
USER 10001
CMD ["gunicorn", "app:app", "--bind", "0.0.0.0:8080", "--workers", "2", \
     "--worker-tmp-dir", "/dev/shm"]
```

```bash
docker build -t polls-api:1.0.0 .
kind load docker-image polls-api:1.0.0 --name polls
```

kind has its own store for images inside its nodes, so `load` copies the image there. In a real cluster, you push to a registry. The tag is a real version and not `latest`. With `latest`, Kubernetes would try to pull the image from the internet each time and fail.

### Namespace, settings and the database

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: polls
---
apiVersion: v1
kind: ConfigMap
metadata: { name: api-config, namespace: polls }
data:
  DB_HOST: db
  CHOICES: tea,coffee,water
---
apiVersion: v1
kind: Service
metadata: { name: db, namespace: polls }
spec:
  clusterIP: None
  selector: { app: db }
  ports:
    - port: 5432
---
apiVersion: apps/v1
kind: StatefulSet
metadata: { name: db, namespace: polls }
spec:
  serviceName: db
  replicas: 1
  selector:
    matchLabels: { app: db }
  template:
    metadata:
      labels: { app: db }
    spec:
      containers:
        - name: postgres
          image: postgres:17
          env:
            - { name: POSTGRES_USER, value: polls }
            - { name: POSTGRES_DB, value: polls }
            - { name: POSTGRES_PASSWORD_FILE, value: /run/secrets/db/password }
            - { name: PGDATA, value: /var/lib/postgresql/data/pgdata }
          readinessProbe:
            exec: { command: ["pg_isready", "-U", "polls"] }
            periodSeconds: 5
          resources:
            requests: { cpu: 100m, memory: 256Mi }
            limits: { memory: 512Mi }
          volumeMounts:
            - { name: data, mountPath: /var/lib/postgresql/data }
            - { name: password, mountPath: /run/secrets/db, readOnly: true }
      volumes:
        - name: password
          secret: { secretName: db }
  volumeClaimTemplates:
    - metadata: { name: data }
      spec:
        accessModes: ["ReadWriteOnce"]
        resources: { requests: { storage: 1Gi } }
```

The password does not belong in this file. Create the Secret with a command:

```bash
kubectl create namespace polls
kubectl create secret generic db -n polls \
  --from-literal=password="$(openssl rand -hex 16)"
kubectl apply -f k8s/database.yaml
kubectl rollout status statefulset/db -n polls
kubectl get pods,pvc -n polls
kubectl exec -n polls db-0 -- psql -U polls -c 'SELECT 1'
```

Before you go on, check three things: `db-0` is `1/1`, the claim `data-db-0` is `Bound`, and the query returns a row. `apply` prints a warning about the namespace, because it was made with `create`. That is harmless.

### Test the disk

Create a table, delete the pod, and look again:

```bash
kubectl exec -n polls db-0 -- psql -U polls -c 'CREATE TABLE proof (x int)'
kubectl delete pod -n polls db-0
kubectl wait -n polls --for=condition=ready pod/db-0 --timeout=60s
kubectl exec -n polls db-0 -- psql -U polls -c '\d proof'
```

The new pod has the same name and the same data. If `wait` says that the pod was not found, it was a moment too early. Repeat it.

### Exercise

Suppose you forgot to create the Secret and applied `database.yaml` first. Which state do you expect, where is the reason written, and do you have to delete the pod after you created the Secret?

### Solution

The pod stays in `ContainerCreating`, since a **volume** refers to the Secret. The event says `MountVolume.SetUp failed for volume "password" : secret "db" not found`. (With a variable from the Secret it would be `CreateContainerConfigError`.) After you create the Secret, nothing else is needed. The kubelet tries again regularly, and within a minute or two the pod starts. That is the reconciliation loop at work.

### Key points

- Build up in steps, and test each before the next.
- Passwords are created by command or by a secret store, not in the manifest.
- For kind, load the image into the nodes, and give it a real tag.
- Prove that the data survives the deletion of the pod.

### Questions

Question: Why is the database a StatefulSet here although it has only one replica?
Answer: The pod keeps its name and its claim, and during an update the old pod ends before the new one starts. So two processes never use the disk at the same time. A Deployment with a rolling update would try exactly that.

Question: Why do the health endpoints not check the database?
Answer: A database problem would make all pods unready or restart them, although they work. Users would get a general 503 in place of a clear message, and restarts would add load to the database. The database has its own probe and its own alarms.

Question: You use the tag latest with an image loaded into kind, and get ImagePullBackOff. Why?
Answer: For latest, the default pull policy is Always, so the node asks the registry, where the image does not exist. Use a version tag, for which the default is IfNotPresent, or set the policy explicitly.

## Project part 2: migration, API and traffic from outside
The database runs. Now the table must be created, the API must start in three copies, and users must reach it. Again you test each step from the inside to the outside.

### The migration

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: migrate-1-0-0
  namespace: polls
spec:
  backoffLimit: 5
  ttlSecondsAfterFinished: 86400
  template:
    metadata:
      labels: { app: migrate }
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: polls-api:1.0.0
          command: ["python", "app.py", "migrate"]
          envFrom:
            - configMapRef: { name: api-config }
          volumeMounts:
            - { name: password, mountPath: /run/secrets/db, readOnly: true }
      volumes:
        - name: password
          secret: { secretName: db }
```

```bash
kubectl apply -f k8s/migrate.yaml
kubectl wait -n polls --for=condition=complete job/migrate-1-0-0 --timeout=60s
kubectl logs -n polls job/migrate-1-0-0
```

The log shows `schema is ready`. The Job uses the same image as the API, so code and schema belong together. The version is in its name, because the template of a Job cannot be changed. If the database is not ready yet, the Job fails and tries again, up to five times.

### The API

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  namespace: polls
spec:
  replicas: 3
  selector:
    matchLabels: { app: api }
  strategy:
    rollingUpdate: { maxSurge: 1, maxUnavailable: 0 }
  template:
    metadata:
      labels: { app: api }
    spec:
      terminationGracePeriodSeconds: 45
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels: { app: api }
      containers:
        - name: api
          image: polls-api:1.0.0
          ports:
            - { name: http, containerPort: 8080 }
          envFrom:
            - configMapRef: { name: api-config }
          startupProbe:
            httpGet: { path: /livez, port: http }
            periodSeconds: 2
            failureThreshold: 30
          readinessProbe:
            httpGet: { path: /readyz, port: http }
            periodSeconds: 5
            timeoutSeconds: 2
          livenessProbe:
            httpGet: { path: /livez, port: http }
            periodSeconds: 10
            timeoutSeconds: 3
          lifecycle:
            preStop:
              sleep: { seconds: 8 }
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
          volumeMounts:
            - { name: password, mountPath: /run/secrets/db, readOnly: true }
      volumes:
        - name: password
          secret: { secretName: db }
---
apiVersion: v1
kind: Service
metadata:
  name: api
  namespace: polls
spec:
  selector: { app: api }
  ports:
    - { name: http, port: 80, targetPort: http }
```

You have met every line in an earlier lesson. Read it once from the top and explain each to yourself. If you cannot explain one, go back to that lesson.

### Testing from the inside to the outside

```bash
kubectl rollout status deployment/api -n polls
kubectl get endpointslices -n polls -l kubernetes.io/service-name=api
kubectl run t -n polls --rm -it --restart=Never --image=curlimages/curl:8.15.0 -- \
  curl -s -X POST http://api/votes -H 'Content-Type: application/json' \
  -d '{"choice": "tea"}'
kubectl port-forward -n polls svc/api 8080:80
```

The endpoints must show three addresses. The request in the cluster answers `{"status":"counted"}`. With the tunnel, open `http://localhost:8080/results` in a browser, and you see `{"tea":1}`.

### The entry for users

In a cluster with a Gateway, one more object is enough:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: api
  namespace: polls
spec:
  parentRefs:
    - { name: public, namespace: infra }
  hostnames: ["polls.example.com"]
  rules:
    - backendRefs:
        - { name: api, port: 80 }
```

For kind, you first install a controller for the Gateway API with its GatewayClass, following the instructions of the product, and create the Gateway as in the lesson on it. If its listener accepts only namespaces with a certain label, set that label on `polls`. For learning, the tunnel is enough. In a cluster with Ingress, use an Ingress with the same host and Service.

### Directory and Kustomize

You now have several files. Put them into a base and add an overlay:

```yaml
# k8s/overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: polls
resources:
  - ../../base
images:
  - name: polls-api
    newName: registry.example.com/polls-api
    newTag: 1.0.0
```

Generate the ConfigMap with `configMapGenerator`, so that a changed list of choices starts a rolling update by itself. Until then, you need `kubectl rollout restart` after such a change.

The Job is a special case. With `kubectl apply -k`, a changed image in an existing Job fails with `field is immutable`. Many teams therefore run the migration as a separate step of the pipeline. Helm and Argo CD offer **hooks** for it: an annotation says that the Job runs before everything else and is deleted and created again each time.

### Exercise

You add the choice `juice` to the ConfigMap and apply it. A vote for `juice` still gets `unknown choice`. After a colleague deletes one pod by hand, a third of the votes for `juice` work. Explain, and solve it properly.

### Solution

`CHOICES` is an environment variable, and it is read when a container starts. The three old pods keep the old list. The pod that replaced the deleted one started later and got the new list, and the Service sends about a third of the connections to it. This mixture is worse than either state. `kubectl rollout restart deployment/api -n polls` repairs it. With `configMapGenerator`, the name of the ConfigMap changes with its content, all pods are replaced in an orderly way, and a rollback restores the old list too.

### Key points

- Run the migration as a Job before the Deployment, with the same image.
- Test endpoints, then a request in the cluster, then the way from outside.
- Settings in variables need new pods, and a hash in the name makes this automatic.
- Jobs cannot be changed, so give them a versioned name or use hooks.

### Questions

Question: Why does the migration use the same image as the API?
Answer: The code and the schema change that it needs are then built, tested and versioned together. There is no second artifact that could be forgotten. The Job only starts another command in the same image.

Question: How do you prove that the Service works before you look at the Ingress?
Answer: I check that the EndpointSlice lists all ready pods, and send a request to the Service name from a temporary pod in the cluster. If this works and access from outside fails, the fault is in the route, the controller or the public DNS.

Question: Why does the Deployment have maxUnavailable 0 and maxSurge 1?
Answer: During an update, the full number of ready copies must stay available, so a new pod is started first, and an old one is removed only when the new one is ready. The cluster needs room for one additional pod.

## Project part 3: protection, scaling and tests with failures
The application works. For production it must also be protected, react to load and survive accidents. You add four objects and then break things on purpose. This last step teaches more than all manifests.

### Hardening the pods

Add these lines to the template of the Deployment and, without the volume, to the Job:

```yaml
spec:
  automountServiceAccountToken: false
  securityContext:
    runAsNonRoot: true
    runAsUser: 10001
    seccompProfile: { type: RuntimeDefault }
  containers:
    - name: api
      securityContext:
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities: { drop: ["ALL"] }
      volumeMounts:
        - { name: tmp, mountPath: /tmp }
  volumes:
    - name: tmp
      emptyDir: { sizeLimit: 64Mi }
```

Python and gunicorn need `/tmp`, so it gets a small volume. Then let the namespace check it. The official PostgreSQL image starts as root by default, so enforce `baseline` and only warn about `restricted`:

```bash
kubectl label namespace polls \
  pod-security.kubernetes.io/enforce=baseline \
  pod-security.kubernetes.io/warn=restricted
```

### The network

Everything is forbidden except three ways: DNS for all, the API and the migration to the database, and the gateway to the API.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: polls }
spec:
  podSelector: {}
  policyTypes: ["Ingress", "Egress"]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: db, namespace: polls }
spec:
  podSelector:
    matchLabels: { app: db }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector:
            matchExpressions:
              - { key: app, operator: In, values: ["api", "migrate"] }
      ports:
        - { port: 5432 }
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: clients, namespace: polls }
spec:
  podSelector:
    matchExpressions:
      - { key: app, operator: In, values: ["api", "migrate"] }
  policyTypes: ["Ingress", "Egress"]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: infra }
      ports:
        - { port: 8080 }
  egress:
    - to:
        - podSelector:
            matchLabels: { app: db }
      ports:
        - { port: 5432 }
    - to:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: kube-system }
      ports:
        - { port: 53, protocol: UDP }
        - { port: 53, protocol: TCP }
```

Prove it with a pod that may not connect. This command must fail:

```bash
kubectl run evil -n polls --rm -it --restart=Never --image=busybox:1.37 -- \
  nc -zv -w 3 db 5432
```

Even the name lookup fails here, because this pod may not use DNS. If the connection works, the network plugin of your cluster does not support policies.

### Scaling and planned work

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: api, namespace: polls }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: api }
  minReplicas: 3
  maxReplicas: 12
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 60 }
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: api, namespace: polls }
spec:
  maxUnavailable: 1
  selector:
    matchLabels: { app: api }
```

Now remove `replicas` from the Deployment, or each `apply` works against the autoscaler. The number 12 has a reason. Each pod has 2 workers, and each opens one connection at a time, so at most 24 connections reach a database that allows 100 by default. During an update there is one pod more.

### Break it

Keep a loop running in a second terminal, against the tunnel or the public address, that prints every failed request. A tunnel ends with its pod, so for tests 1 to 3 run the loop inside the cluster:

```bash
kubectl run loop -n infra --rm -it --restart=Never \
  --image=curlimages/curl:8.15.0 -- sh -c \
  'while true; do curl -fsS -m 2 http://api.polls/livez >/dev/null \
   || echo "failed $(date +%T)"; sleep 0.2; done'
```

(Create the namespace `infra` if you have none. The policy allows requests from it.)

| Test | Command | Expected |
|---|---|---|
| 1. a pod dies | `kubectl delete pod -n polls POD_NAME` | no failed request |
| 2. a release | build `1.0.1`, load it, `kubectl set image ...` | no failed request |
| 3. a node is emptied | `kubectl drain polls-worker2 --ignore-daemonsets --delete-emptydir-data` | none for the API; `db-0` waits if it was there |
| 4. a broken release | set the tag `9.9.9` | the update hangs, users notice nothing |
| 5. the database dies | `kubectl delete pod -n polls db-0` | `/results` fails for some seconds, `/livez` does not |

In test 3, a drained `db-0` stays `Pending` in kind until you run `kubectl uncordon`, because kind keeps the volumes on the disk of one node. With network disks in a cloud, it starts on another node.

After test 4, `kubectl rollout undo deployment/api -n polls`. If tests 1 or 2 show failures, look for the missing part: probe, `preStop`, or signals. Remove the `preStop` on purpose once, and watch a few errors appear.

### What is still missing for real life

A database with one copy is the weak point: use an operator or a managed service, and back it up. Add metrics at `/metrics`, a central log, alarms on the error rate, a pipeline with GitOps, and secrets from a store. You know the place for each of them now.

### Exercise

You repeat test 3 in a cloud cluster with network disks. The drain of the node with `db-0` works, but `/votes` fails for 40 seconds. Your manager asks how to avoid this at the next maintenance. What do you answer, without promising too much?

### Solution

With a single database pod, a move always means an interruption: the old pod must end, the disk must be attached to another node, and PostgreSQL must start. A disruption budget would only block the drain. For a small poll, an announced maintenance at a quiet hour is a good answer. The API can also soften it: it repeats a failed write for a minute, or accepts votes into a queue. If interruptions are really not acceptable, the database needs a second copy with automatic failover, from an operator or as a managed service. That shortens the pause to a few seconds and costs more money and care.

### Key points

- Harden the pods, and let the namespace enforce the level.
- Forbid all traffic first, allow the few known ways, and prove that the rest is blocked.
- Match the largest number of pods to the connections of the database.
- Break your application on purpose, and measure whether users would notice.

### Questions

Question: How do you prove that a release causes no downtime?
Answer: I run a loop of requests through the Service during the rollout and count failures. With a readiness probe, a preStop sleep, handled signals and enough copies, there should be none. Removing one of these on purpose shows whether the test really detects errors.

Question: How do you choose maxReplicas for an API with a database?
Answer: From the bottleneck behind it. The number of pods times the connections per pod must stay below the limit of the database, with some reserve for updates and administration. More pods would only overload it. If that is not enough, a connection pooler or read replicas come first.

Question: Which part of this project would you change first for production?
Answer: The database, because it is a single pod without backups. I would use a managed service or an operator with replication and test the restore. After that come monitoring with alarms and a delivery through Git.
