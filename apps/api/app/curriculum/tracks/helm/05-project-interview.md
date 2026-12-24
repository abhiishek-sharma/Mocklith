---
title: Project and interview preparation
level: advanced
---

## Project: a complete chart for a web service
You will build a chart for a service named `notes`. It has an API, a worker that handles jobs, a database that exists outside the chart, and different needs in the test and production environments. The order of the steps is the order in which you should work on any chart.

### Step 1: write down the questions

What do users of the chart decide? The image tag, the number of replicas, the host name, the size, and the address of the database. Everything else gets a fixed value or a safe default. This list becomes `values.yaml`:

```yaml
image:
  repository: registry.example.com/notes
  tag: ""                # empty means the appVersion of the chart

api:
  replicas: 2
  resources:
    requests: {cpu: 100m, memory: 128Mi}
    limits: {memory: 256Mi}

worker:
  enabled: true
  replicas: 1

ingress:
  enabled: false
  className: ""
  host: ""

database:
  host: ""
  existingSecret: ""     # keys: username, password

config:
  LOG_LEVEL: info
  PAGE_SIZE: "50"
```

### Step 2: helpers

`_helpers.tpl` gets the names and labels from the lesson on named templates: `notes.fullname`, `notes.selectorLabels`, `notes.labels` and `notes.image`. There are two Deployments, so each needs its own selector. Pass the part as an argument:

```text
{{- define "notes.partLabels" -}}
{{ include "notes.selectorLabels" .root }}
app.kubernetes.io/component: {{ .part }}
{{- end }}
```

Without the component, the Service would also send traffic to the worker pods, which do not listen on any port. This is a very common mistake with charts that have two Deployments.

### Step 3: the configuration

```yaml
# templates/config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "notes.fullname" . }}
  labels:
    {{- include "notes.labels" . | nindent 4 }}
data:
  DB_HOST: {{ required "database.host is required" .Values.database.host | quote }}
  {{- range $name, $value := .Values.config }}
  {{ $name }}: {{ $value | quote }}
  {{- end }}
```

`required` stops an installation without a database at once. `quote` turns every setting into a text, as a ConfigMap demands.

### Step 4: the API

```yaml
# templates/api.yaml
{{- $labels := include "notes.partLabels" (dict "root" . "part" "api") }}
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "notes.fullname" . }}-api
  labels:
    {{- include "notes.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.api.replicas }}
  selector:
    matchLabels:
      {{- $labels | nindent 6 }}
  template:
    metadata:
      labels:
        {{- $labels | nindent 8 }}
      annotations:
        checksum/config: {{ toJson .Values.config | sha256sum }}
    spec:
      containers:
        - name: api
          image: {{ include "notes.image" . | quote }}
          args: ["api"]
          ports:
            - name: http
              containerPort: 8080
          envFrom:
            - configMapRef:
                name: {{ include "notes.fullname" . }}
            - secretRef:
                name: {{ required "database.existingSecret is required"
                  .Values.database.existingSecret }}
          readinessProbe:
            httpGet: {path: /ready, port: http}
          securityContext:
            allowPrivilegeEscalation: false
            runAsNonRoot: true
          {{- with .Values.api.resources }}
          resources:
            {{- toYaml . | nindent 12 }}
          {{- end }}
```

The checksum here covers only `config`. That is enough, because the address of the database rarely changes, but the version from the lesson on helpers, which renders the whole file, is safer. The security settings are not values. A user should not have to ask for a safe container.

The worker is a second file with the same shape, inside `{{- if .Values.worker.enabled }}`, with `args: ["worker"]` and without ports.

### Step 5: Service, Ingress, migration

The Service selects the part `api`. The Ingress stands inside a condition. The migration is a Job with the annotation `pre-install,pre-upgrade`. It cannot use the ConfigMap at the first installation, so it gets `DB_HOST` directly from the values:

```yaml
env:
  - name: DB_HOST
    value: {{ .Values.database.host | quote }}
```

The Secret with the password already exists before the installation, so the Job can use it.

### Step 6: check

```bash
helm lint ./notes --strict -f ci/minimal.yaml
helm template n ./notes -f ci/minimal.yaml | kubeconform -strict
helm template n ./notes -f ci/minimal.yaml --set worker.enabled=false \
  | grep -c 'kind: Deployment'
```

The last command must print 1. `ci/minimal.yaml` sets only the required values. Then add `values.schema.json`, some unit tests for the image tag and the switches, and an upgrade test in a temporary cluster.

### Step 7: deliver

```bash
helm package ./notes
helm push notes-0.1.0.tgz oci://registry.example.com/charts
helm upgrade --install notes oci://registry.example.com/charts/notes \
  --version 0.1.0 -n notes --create-namespace \
  -f values-test.yaml --rollback-on-failure --timeout 5m
```

The files `values-test.yaml` and `values-prod.yaml` live in the repository for deployments, not in the chart. A chart should not know who uses it.

### Exercise

The team wants to scale the API automatically between 2 and 10 pods, but only in production. Extend the chart. Say which file changes how.

### Solution

`values.yaml` gets `api.autoscaling: {enabled: false, max: 10}`. In `api.yaml`, the field `replicas` stands inside a condition, so that an upgrade does not fight with the autoscaler:

```yaml
spec:
  {{- if not .Values.api.autoscaling.enabled }}
  replicas: {{ .Values.api.replicas }}
  {{- end }}
```

```yaml
# templates/autoscaler.yaml
{{- if .Values.api.autoscaling.enabled }}
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: {{ include "notes.fullname" . }}-api
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: {{ include "notes.fullname" . }}-api
  minReplicas: {{ .Values.api.replicas }}
  maxReplicas: {{ .Values.api.autoscaling.max }}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: {type: Utilization, averageUtilization: 70}
{{- end }}
```

The value `api.replicas` becomes the minimum. Only `values-prod.yaml` switches it on. The chart version goes up to 0.2.0, because this is a new optional feature.

### Key points

- Start with the list of decisions that users make, and keep it short.
- Two Deployments in one chart need a component label in their selectors.
- Required settings stop the rendering with a clear message.
- Values of environments live outside the chart.

### Questions

Question: Your chart has an API and a worker, and some requests to the Service fail at random. What do you suspect?
Answer: The selector of the Service probably matches the worker pods as well, because both Deployments share the same labels. A request that goes to a worker finds no open port. A label such as app.kubernetes.io/component in the selectors separates them.

Question: Which settings should a chart not offer as values?
Answer: Things that users should not have to think about or should not weaken, such as basic security settings, and fields that nobody has asked for. Each value is something to document and to test. I start with few values and add others when there is a real need.

Question: Why does the migration Job in this chart not use the chart's ConfigMap?
Answer: It runs as a pre-install hook, before normal objects such as the ConfigMap exist. It gets the address of the database directly from the values and the password from a Secret that was created before.

## Interview preparation for Helm
Questions about Helm come in most interviews for Kubernetes work. They start with words, go on to templates, and end with a broken release. Read this the day before.

### The core

1. A chart is a package, values are settings, and a release is an installed copy with revisions.
2. Helm runs outside the cluster and stores its history in Secrets of the namespace.
3. Values: defaults, then `-f` files from left to right, then `--set`. Dictionaries merge, lists replace.
4. Templates produce text, so quote texts and count spaces.
5. `upgrade --install --wait --rollback-on-failure` is the usual command of a pipeline.
6. A rollback brings back objects, not data.
7. Hooks run outside the release, and files in `crds/` are created only once.
8. Production delivery is usually GitOps, with Argo CD or Flux.

### Helm 3 and Helm 4

Helm 4 is the present major version. Charts with `apiVersion: v2` work in both. What an interviewer may ask:

| Topic | Helm 3 | Helm 4 |
|---|---|---|
| How objects are changed | merge computed by Helm | server-side apply for new releases |
| Automatic rollback | `--atomic` | `--rollback-on-failure`, old name still accepted |
| Replace objects | `--force` | `--force-replace`, old name still accepted |
| Waiting | asks regularly | watches the status |
| Post-renderer | any program | a plugin |
| Registry login | with a full address or name | name of the host only |

And from Helm 2 to 3: the server part Tiller disappeared, and release names became separate per namespace.

### Helm and its neighbors

| Question | Short answer |
|---|---|
| Helm or Kustomize? | Helm for packages with settings and versions, Kustomize for small changes to plain YAML. Both can work together. |
| Helm or an operator? | Helm installs and updates objects. An operator runs all the time and reacts, for example to a failed database. |
| Helm or Terraform? | Terraform for the cluster and cloud, Helm for what runs in the cluster. |
| Helm and GitOps? | The controller installs charts from Git, so nobody runs Helm by hand. |

### Facts that surprise people

- A misspelled key in values gives no error, unless the chart has a schema.
- `default` replaces `false` and `0`.
- `--set tag=123` makes a number.
- `STATUS: deployed` does not mean that the pods run.
- An upgrade with one `--set` forgets the values of the last upgrade.
- `helm template` gives an empty result for `lookup`.
- A failed upgrade leaves its new objects in the cluster.
- Values can be read by everyone who can read Secrets in the namespace.

### Scenario: a red pipeline

"The pipeline says that the upgrade failed. Users report nothing. What do you do?"

"I look at `helm history` for the status and at the message in the job, to see at which step it stopped. If it is a timeout, I look at the new pods, their events and logs. The old pods still serve, because the rolling update does not remove them before new ones are ready. I decide quickly: if I know the reason and the fix is small, I correct it in Git and release again. If not, I roll back first and search afterwards. In the end I ask how the pipeline could have found it earlier, for example with a server dry run or the same upgrade in the test environment."

### Scenario: forty copies

"Forty services have copied charts, all a bit different. A security rule now demands `runAsNonRoot` everywhere. What do you propose?"

"For now, a policy in the cluster reports which services break the rule, so we know the size. For the long run, I would write one library chart or one generic chart with the safe settings, a schema and tests. I would move three different services first to see what is missing, then the others step by step. For each service, I compare the rendered objects of the old and the new chart, so the move changes nothing by accident. A fixed version in each service lets teams update at their own time, and the report shows who is behind. Finally the policy refuses what does not follow the rule."

### Scenario: the disappeared database

"Somebody ran `helm uninstall shop`, and the data is gone."

"First stop and save what is left: if the PersistentVolumes have the policy `Retain`, the data still exists and can be bound again. Otherwise restore from the backup. Then the cause: the database was part of the application's release. I would give it its own release or a managed service, set `helm.sh/resource-policy: keep` on the volume claim as a second protection, limit who may uninstall in production, and test the restore regularly."

### Exercise

This template has six problems. Find at least four:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  namespace: production
spec:
  replicas: {{ .Values.replicas | default 2 }}
  selector:
    matchLabels:
      app: api
      version: {{ .Chart.AppVersion }}
  template:
    spec:
      containers:
        - name: api
          image: registry.example.com/api:latest
          env:
            - name: DEBUG
              value: {{ .Values.debug }}
```

### Solution

1. The fixed name and namespace allow only one release and ignore `-n`.
2. The version in the selector makes the next upgrade fail, because selectors are immutable.
3. The pod template has no labels, so it does not match the selector, and the API refuses the object.
4. `latest` makes the version unknown, a new image does not start a rollout, and a rollback does nothing.
5. `debug: false` becomes a boolean, but a text is needed: add `| quote`.
6. `default 2` prevents `replicas: 0`.

Say the effect of each, not just that it is bad.

### Key points

- Know the order of values, the limits of rollback, and the special treatment of hooks and definitions.
- Say what happens in the cluster after a failed step.
- In scenarios: secure the service first, then find the reason, then improve the process.
- Helm packages and installs, operators operate, and Kustomize changes plain YAML.

### Questions

Question: What changed for users between Helm 3 and Helm 4?
Answer: Charts mostly stay the same. New releases use server-side apply, so conflicts between field managers become visible. Some options have new names, such as --rollback-on-failure for --atomic. Waiting watches the status of objects, and post-renderers must be plugins.

Question: When would you choose Kustomize instead of Helm?
Answer: When I own the YAML, have a few environments with small differences, and do not need to share a package. Kustomize works on plain YAML without a template language. For software that others install with their own settings and versions, Helm fits better.

Question: Can you explain how you review a chart upgrade for production?
Answer: I render the old and the new version with our production values and look at the difference of the objects, for example with helm diff. I read the change notes of the chart, look for changed definitions, selectors and defaults, run the upgrade in a test environment, and plan the way back.

Question: What are the weaknesses of Helm?
Answer: Templates are text, so mistakes in white space and types are easy to make. Values are not checked without a schema. It corrects drift only when it runs, does not upgrade custom resource definitions from the crds folder, and stores all values in readable form in the release Secrets.
