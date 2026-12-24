---
title: Writing charts
level: intermediate
---

## Your first chart, file by file
You have a working Deployment and a Service for your application `shop`. Three teams want to run it, each with another host name and size. It is time for your own chart. You build it by hand here, because the output of `helm create` contains many parts that you do not need yet.

### The files

```text
shop/
  Chart.yaml           name and versions
  values.yaml          default settings
  templates/
    deployment.yaml
    service.yaml
    _helpers.tpl       named pieces, no objects
    NOTES.txt          text shown after an installation
  charts/              other charts that this one needs
  crds/                custom resource definitions
  .helmignore          files that do not go into the package
```

Only `Chart.yaml` and something in `templates/` are really needed. Files in `templates/` whose name begins with an underscore produce no objects.

### Chart.yaml

```yaml
apiVersion: v2
name: shop
description: The shop web application
type: application
version: 0.1.0
appVersion: "1.4.2"
kubeVersion: ">=1.30.0-0"
```

- `apiVersion: v2` is the format of the chart itself. It is right for Helm 3 and Helm 4. `v1` belongs to Helm 2.
- `version` is the version of the **chart**. It must change with every change of the chart. It follows the form of three numbers, major, minor and patch.
- `appVersion` is the version of the **application** inside. It is information only. Quote it, or `1.10` becomes the number 1.1.
- `type` is `application`, or `library` for a chart that holds only helpers.
- `kubeVersion` refuses clusters that are too old. The `-0` lets versions such as `1.31.2-gke.100` pass, which count as pre-releases.

Many people mix up the two versions. If you only fix a template, `version` goes up and `appVersion` stays. If you ship a new image, both go up.

### From an object to a template

Begin with the working YAML and replace only what must differ:

```yaml
# templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}-shop
  labels:
    app.kubernetes.io/name: shop
    app.kubernetes.io/instance: {{ .Release.Name }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      app.kubernetes.io/name: shop
      app.kubernetes.io/instance: {{ .Release.Name }}
  template:
    metadata:
      labels:
        app.kubernetes.io/name: shop
        app.kubernetes.io/instance: {{ .Release.Name }}
    spec:
      containers:
        - name: shop
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          ports:
            - name: http
              containerPort: 8080
```

```yaml
# templates/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: {{ .Release.Name }}-shop
spec:
  type: {{ .Values.service.type }}
  selector:
    app.kubernetes.io/name: shop
    app.kubernetes.io/instance: {{ .Release.Name }}
  ports:
    - port: {{ .Values.service.port }}
      targetPort: http
```

```yaml
# values.yaml
# Number of pods
replicaCount: 1
image:
  repository: registry.example.com/shop
  # Defaults to a fixed version, never latest
  tag: "1.4.2"
service:
  type: ClusterIP
  port: 80
```

`{{ ... }}` is an **action**. Helm replaces it. `.Values` holds the settings, and `.Release.Name` is the name given at the installation. It is part of every object name, so two releases can live in one namespace. It is also in the selector, or the Service of one release would send traffic to the pods of the other.

There is no `namespace:` in the metadata. Helm sets the namespace from the command line. Writing it into the template takes this choice away from the user.

### Trying it

```bash
helm lint ./shop
helm template test ./shop
helm template test ./shop --set replicaCount=3 --show-only templates/deployment.yaml
helm install test ./shop -n demo --dry-run=server
helm upgrade --install test ./shop -n demo --wait
```

`helm template` needs no cluster and is the tool you will use all day. `--show-only` prints one file. `--dry-run=server` asks the real API server whether it would accept the objects, without creating them, so it finds a wrong field name.

If a template gives broken YAML, `helm template ... --debug` prints the text anyway, so you can see the fault.

### Notes

`templates/NOTES.txt` is a template too. Use it for the next step of the user:

```text
Shop {{ .Chart.AppVersion }} was installed as {{ .Release.Name }}.

Open it on your computer:
  kubectl -n {{ .Release.Namespace }} port-forward \
    svc/{{ .Release.Name }}-shop 8080:{{ .Values.service.port }}
```

### How many settings?

It is tempting to turn every field into a value. Then `values.yaml` is longer than the YAML it replaces, and nobody knows which combinations work. Offer what users really change: image, size, host name, resources, a switch for optional parts, and extra environment variables. Add others when somebody asks.

### Exercise

The chart is at `version: 0.1.0` with `appVersion: "1.4.2"`. You add an optional Ingress to the templates, and the application stays the same. Later you change the default image tag to 1.5.0. Which versions do you set each time, and why can the image tag not simply use `latest`?

### Solution

After the first change: `version: 0.2.0`, because a new feature came without breaking anything, and `appVersion` stays `"1.4.2"`. After the second: `version: 0.3.0` or `0.2.1` and `appVersion: "1.5.0"`.

With `latest`, two installations of the same chart version could run different programs. The object in Kubernetes would also not change with a new build, so no rolling update would start, and a rollback could not bring back the old program.

### Key points

- `version` belongs to the chart and changes with every change, `appVersion` describes the application.
- Put the release name into object names and selectors, so several releases can live together.
- Leave the namespace out of the templates.
- `helm template` shows the result without a cluster, and `--dry-run=server` checks it against the API.

### Questions

Question: What is the difference between version and appVersion in Chart.yaml?
Answer: `version` is the version of the chart package and must go up with every change to templates or defaults. `appVersion` is information about the application inside. A fix in a template changes only version.

Question: Why should templates use the release name in object names?
Answer: A chart can be installed several times, even in one namespace. Without the release name, the second installation fails because the objects already exist. The selectors need it too, or a Service would match the pods of another release.

Question: Which files of a chart are required?
Answer: Chart.yaml with apiVersion, name and version, and at least one template to be useful. values.yaml is normal but optional. The folders charts and crds are needed only for dependencies and custom resource definitions.

Question: What is the difference between helm template and helm install with --dry-run=server?
Answer: `helm template` renders on my computer and never contacts a cluster by default. A server dry run sends the objects to the API server, which checks the fields, admission rules and existing objects, but stores nothing.

## The template language: objects, pipelines and white space
Helm uses the template language of Go, plus about a hundred extra functions. It produces **text**. It does not know that the text is YAML. That one fact explains most problems: a wrong number of spaces or a missing quote gives broken or, worse, wrong YAML.

### Built-in objects

| Object | Content |
|---|---|
| `.Values` | the merged settings |
| `.Release.Name`, `.Release.Namespace` | from the command line |
| `.Release.IsInstall`, `.Release.IsUpgrade` | true or false |
| `.Release.Revision` | the number of the revision |
| `.Chart.Name`, `.Chart.Version`, `.Chart.AppVersion` | from `Chart.yaml` |
| `.Files` | other files in the chart |
| `.Capabilities.KubeVersion.Version` | the version of the cluster |
| `.Capabilities.APIVersions.Has "..."` | whether an API exists |

Built-in names begin with a capital letter. The dot at the beginning means "the present object". At the top of a template, this is the root with all the objects in the table.

### Functions and pipelines

A function takes its arguments after its name, separated by spaces, without brackets. A **pipeline** passes the result on with `|`, as the last argument of the next function:

```text
{{ quote .Values.mode }}
{{ .Values.mode | quote }}
{{ .Values.mode | default "safe" | upper | quote }}
{{ printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" }}
```

The first two lines are equal. The last line builds a name, cuts it to 63 characters, because names used as labels may not be longer, and removes a hyphen at the end.

### Quote texts

Environment variables must be texts. This template looks right and fails:

```yaml
env:
  - name: PORT
    value: {{ .Values.port }}
```

With `port: 8080` the result is `value: 8080`, a number, and Kubernetes refuses it. Write `value: {{ .Values.port | quote }}`. The same holds for values such as `true`, `no` and `1.10`. Rule: quote every text. Do not quote fields that must be numbers, such as `replicas`.

Large numbers have a trap of their own. Depending on how the value was given, `1000000` can be printed as `1e+06`. Write `{{ .Values.limit | int64 }}`, or put the value in quotes in `values.yaml`.

### White space

An action leaves the text around it alone, including the line break. This template:

```text
env:
{{ if .Values.debug }}
  - name: DEBUG
    value: "1"
{{ end }}
image: x
```

gives empty lines where the actions were. That is ugly, and inside some blocks it is wrong. A hyphen inside the braces removes white space, **including line breaks**, on that side:

```text
env:
{{- if .Values.debug }}
  - name: DEBUG
    value: "1"
{{- end }}
image: x
```

```yaml
env:
  - name: DEBUG
    value: "1"
image: x
```

The usual pattern is `{{-` on the left and `}}` without a hyphen on the right. `-}}` also removes the line break **after** the action, and then two lines run together. If you see an error such as `mapping values are not allowed in this context`, look for this first.

### Whole blocks with toYaml

Resources, tolerations and labels are structures. Instead of a template for each field, print the structure as YAML and indent it:

```yaml
spec:
  containers:
    - name: shop
      resources:
        {{- toYaml .Values.resources | nindent 8 }}
```

`indent 8` puts 8 spaces before every line. `nindent 8` does the same and adds a line break at the start. Together with `{{-`, you can place the action at a readable position, and the number says where the text really goes. Count the spaces of the parent, here `resources` with 6, and add 2.

With `resources: {limits: {cpu: 500m}}`, the result is:

```yaml
spec:
  containers:
    - name: shop
      resources:
        limits:
          cpu: 500m
```

### Comments and special texts

`{{/* This comment is not in the result */}}` is a comment of the template. A YAML comment with `#` stays in the result, and actions inside it are still executed. So to switch off a line with an action, a `#` is not enough.

To print braces themselves, for example in a dashboard file, write `{{ "{{" }}`, or read the text with `.Files.Get`, which does not evaluate it.

### Exercise

`values.yaml` contains `podLabels: {tier: front, costcenter: "0042"}`. Write the lines under `metadata:` that print them below `labels:`, where `labels:` has 2 spaces. What does the number of `costcenter` look like in the result?

### Solution

```yaml
metadata:
  labels:
    {{- toYaml .Values.podLabels | nindent 4 }}
```

```yaml
metadata:
  labels:
    costcenter: "0042"
    tier: front
```

`toYaml` sorts the keys by name and keeps the quotes where they are needed. If you printed the value with `{{ .Values.podLabels.costcenter }}` without `quote`, you would get `0042`, which YAML can read as a number.

### Key points

- Helm templates produce text and know nothing about YAML.
- Quote every text value with `quote`, above all environment variables.
- `{{-` removes white space and line breaks before the action, and `-}}` those after it.
- `toYaml` with `nindent` prints whole structures at the right depth.

### Questions

Question: What is the difference between indent and nindent?
Answer: Both put a number of spaces before each line. `nindent` also starts with a line break. So it is used with `{{-`, on a line of its own, while `indent` must start at the left edge to give the right result.

Question: An upgrade fails because an environment variable is a number. What do you change?
Answer: Values of environment variables must be strings. I add `| quote` in the template. If somebody passes the value with --set, `--set-string` keeps it a text as well, but the quote in the template solves it for everyone.

Question: What does the hyphen in {{- do?
Answer: It removes all white space before the action, including the line break. That way control lines such as if and end leave no empty lines. On the right side, `-}}` removes white space after the action, which can join two lines by mistake.

Question: Why is a line with an action not disabled when you put # in front of it?
Answer: The template engine runs first and does not know YAML comments. The action is still evaluated, and it can fail or print several lines, of which only the first is a comment. A template comment `{{/* */}}` really removes it.

## Conditions, loops and scope
Optional parts and lists make a chart useful for many users. They also bring the most common beginner error, the message `nil pointer evaluating interface {}`. This lesson explains both.

### if

```yaml
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ .Release.Name }}-shop
spec:
  rules:
    - host: {{ .Values.ingress.host | quote }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ .Release.Name }}-shop
                port:
                  number: {{ .Values.service.port }}
{{- end }}
```

If the condition is false, the file is empty, and Helm creates no object. These values count as false: `false`, `0`, an empty text, an empty list or dictionary, and a missing value.

Conditions use functions, not signs:

| You mean | You write |
|---|---|
| a = b | `eq .Values.mode "fast"` |
| a is one of b, c | `eq .Values.mode "fast" "safe"` |
| not a | `not .Values.debug` |
| a and b | `and .Values.tls .Values.host` |
| a or b | `or .Values.tls .Values.proxy` |
| a > 3 | `gt (int .Values.replicaCount) 3` |
| the key exists | `hasKey .Values "replicas"` |

Round brackets group: `{{ if and .Values.tls (eq .Values.mode "fast") }}`.

### range

`range` repeats its content. Inside it, the dot is the present item:

```yaml
hosts:
{{- range .Values.hosts }}
  - name: {{ $.Release.Name }}
    host: {{ . | quote }}
{{- end }}
env:
{{- range $name, $value := .Values.env }}
  - name: {{ $name }}
    value: {{ $value | quote }}
{{- end }}
```

With `hosts: [a.example.com, b.example.com]` and `env: {MODE: fast, PORT: 8080}`, in a release named `web`:

```yaml
hosts:
  - name: web
    host: "a.example.com"
  - name: web
    host: "b.example.com"
env:
  - name: MODE
    value: "fast"
  - name: PORT
    value: "8080"
```

A range over a dictionary goes through the keys in sorted order, so the result is always the same.

### The scope of the dot

Inside `range` and `with`, the dot has changed. `.Release.Name` would look for `Release` inside the item and fail. The variable `$` always points to the root, so write `$.Release.Name` and `$.Values.image.tag`.

`with` moves the dot to a value, and skips the block if the value is empty:

```yaml
{{- with .Values.nodeSelector }}
nodeSelector:
  {{- toYaml . | nindent 2 }}
{{- end }}
```

This is the best form for optional structures: no value, no line in the result. You can also keep a value in a variable: `{{- $port := .Values.service.port }}`. A variable with a clear name is often easier to read than a moving dot.

### Missing values

If `values.yaml` has no key `ingress` at all, then `.Values.ingress` is empty, and `.Values.ingress.enabled` tries to look inside nothing:

```text
Error: ... <.Values.ingress.enabled>: nil pointer evaluating
interface {}.enabled
```

Read it as "the thing before `.enabled` does not exist". There are three ways to avoid it:

1. Give every setting a default in `values.yaml`, even an empty one such as `ingress: {}`. This is the best way, because it documents the setting.
2. Use brackets: `(.Values.ingress).enabled`. An empty value inside brackets gives an empty result and no error.
3. Use `dig`: `{{ dig "ingress" "enabled" false .Values.AsMap }}` looks for a path and has a default.

### The trap with default

`default` replaces every value that counts as false, and that includes `false` and `0`:

```text
replicas: {{ .Values.replicas | default 2 }}
```

A user who sets `replicas: 0` to stop the application gets 2. The same happens with `enabled: false | default true`. Put such defaults into `values.yaml`, where they are overridden correctly. In the template, use `default` only for texts and structures.

Another case is an optional field that must be missing, not 0. With an autoscaler, the Deployment should have no `replicas` at all, or each upgrade sets the number back:

```yaml
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicaCount }}
  {{- end }}
```

### Exercise

`volumes` is a list such as `[{name: data, size: 5Gi}, {name: cache}]`. Write a template that creates one PersistentVolumeClaim per item, named `<release>-<name>`, with 1Gi if no size is given.

### Solution

```yaml
{{- range .Values.volumes }}
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: {{ $.Release.Name }}-{{ .name }}
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: {{ .size | default "1Gi" }}
{{- end }}
```

`---` separates the objects, so one file can create many. `$` is needed for the release, because the dot is the item. Here `default` is fine, since an empty size makes no sense. In `values.yaml`, write `volumes: []`.

### Key points

- Empty text, zero, empty lists and missing values all count as false.
- In `range` and `with`, the dot is the item, and `$` is the root.
- `with` plus `toYaml` prints optional structures only if they exist.
- `default` also replaces `false` and `0`, so put such defaults in `values.yaml`.
- "nil pointer evaluating" means that the parent of the key is missing.

### Questions

Question: Inside a range, .Release.Name fails. Why, and what is the fix?
Answer: In a range, the dot is the present item, not the root. The item has no Release. The variable `$` always refers to the root, so `$.Release.Name` works.

Question: What is wrong with `replicas: {{ .Values.replicas | default 3 }}`?
Answer: Zero counts as empty, so a user who sets replicas to 0 gets 3. The default belongs in values.yaml, and the template only prints the value. The same problem exists for booleans that are false.

Question: What does the error "nil pointer evaluating interface {}.enabled" mean?
Answer: The template asks for a key inside something that does not exist, for example .Values.ingress.enabled while values has no ingress. I add a default for ingress to values.yaml, or put the parent in round brackets.

Question: Why should a chart leave out replicas when autoscaling is on?
Answer: The autoscaler changes the number of replicas in the cluster. If the chart also sets it, an upgrade can put it back to the chart's number, and the application suddenly has too few pods. Without the field, only the autoscaler decides.

## Named templates and functions that solve real problems
The same five label lines stand in each object of your chart. One day somebody changes them in the Deployment but not in the Service, and the Service finds no pods. A **named template** keeps them in one place.

### define and include

```text
{{/* templates/_helpers.tpl */}}
{{- define "shop.fullname" -}}
{{- if contains .Chart.Name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end }}

{{- define "shop.selectorLabels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{- define "shop.labels" -}}
{{ include "shop.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{- end }}
```

```yaml
metadata:
  name: {{ include "shop.fullname" . }}
  labels:
    {{- include "shop.labels" . | nindent 4 }}
```

- `define` gives a piece of template a name. Names are shared by the chart and all charts it depends on, so begin them with the name of the chart.
- `include` inserts the result. Its second argument, `.`, becomes the dot inside. If you forget it, the named template sees nothing.
- Go also has the action `template`. Its result cannot be piped into `nindent`, so always use `include`.
- The name `shop.fullname` avoids a name like `shop-shop` for a release named `shop`.

There are two sets of labels on purpose. The **selector** of a Deployment cannot be changed after its creation. A version in the selector would make the next upgrade fail. So `selectorLabels` contains only what never changes.

To pass more than one thing, build a dictionary: `{{ include "shop.env" (dict "root" . "name" "worker") }}`. Inside, use `.root.Values` and `.name`.

### Restart pods when the configuration changes

If a ConfigMap changes, Kubernetes does not restart the pods that use it. A checksum in the pod template solves this:

```yaml
spec:
  template:
    metadata:
      annotations:
        {{- $file := print $.Template.BasePath "/config.yaml" }}
        checksum/config: {{ include $file . | sha256sum }}
```

`$.Template.BasePath` is the path of the folder `templates` in this chart. `include` renders the file `config.yaml` from it, and `sha256sum` prints a checksum of the result. New content gives a new annotation, the pod template differs, and a rolling update starts.

### Stop with a clear message

```yaml
image: {{ required "image.repository is required" .Values.image.repository }}
```

`required` stops if the value is empty. `fail` stops always, so it stands inside a condition:

```text
{{- if and .Values.persistence.enabled (gt (int .Values.replicaCount) 1) }}
{{- fail "persistence works with one replica only" }}
{{- end }}
```

A message at rendering time is much better than a broken pod an hour later.

### Files

`.Files.Get "files/app.conf"` returns the content of a file in the chart, but not of files in `templates/`. A whole folder becomes a ConfigMap like this:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "shop.fullname" . }}-files
data:
  {{- (.Files.Glob "files/*").AsConfig | nindent 2 }}
```

### Templates inside values

A user may want to refer to the release name in a value: `host: "{{ .Release.Name }}.example.com"`. Values are plain data, so the braces would be printed as they are. `tpl` evaluates them: `{{ tpl .Values.host . }}`. Use it only for fields where you document it, because it makes values harder to understand.

### Asking the cluster

`lookup` reads an existing object during an installation. The usual example is a random password that must not change with each upgrade:

```yaml
{{- $name := printf "%s-db" (include "shop.fullname" .) }}
{{- $old := lookup "v1" "Secret" .Release.Namespace $name }}
apiVersion: v1
kind: Secret
metadata:
  name: {{ $name }}
data:
  {{- if $old }}
  password: {{ index $old.data "password" }}
  {{- else }}
  password: {{ randAlphaNum 24 | b64enc }}
  {{- end }}
```

With `helm template` there is no cluster, so `lookup` returns an empty result and a new random value appears each time. Tools that render charts this way, such as Argo CD, would then change the password on every run. A secret that is made outside of the chart is the safer design.

### Useful functions

| Function | Use |
|---|---|
| `default`, `coalesce` | the first value that is not empty |
| `ternary "a" "b" .Values.x` | `a` if true, else `b` |
| `b64enc`, `b64dec` | base64 for Secrets |
| `merge`, `mergeOverwrite` | combine dictionaries |
| `list`, `dict`, `append`, `has` | build and search structures |
| `replace`, `lower`, `regexMatch` | texts |
| `semverCompare ">=1.31-0" .Capabilities.KubeVersion.Version` | compare versions |

### Library charts

If ten charts of your company repeat the same helpers, put them into a chart with `type: library`. It cannot be installed. Other charts name it as a dependency and call its named templates.

### Exercise

Write a named template `shop.image` that prints `repository:tag`, and uses the `appVersion` of the chart if the tag is empty. Show its use in the Deployment.

### Solution

```text
{{- define "shop.image" -}}
{{- $tag := .Values.image.tag | default .Chart.AppVersion -}}
{{- printf "%s:%s" .Values.image.repository $tag -}}
{{- end }}
```

```yaml
image: {{ include "shop.image" . | quote }}
```

Now `values.yaml` can have `tag: ""`, and a release of the chart with a new `appVersion` uses the right image. This is what most public charts do. `default` is safe here, because an empty tag is never useful.

### Key points

- Named templates keep labels and names in one place, and `include` can be piped.
- Selector labels must never contain a version, because selectors cannot change.
- A checksum annotation restarts pods when their configuration changes.
- `required` and `fail` stop early with a clear message.
- `lookup` returns nothing without a cluster, so charts that depend on it surprise GitOps tools.

### Questions

Question: What is the difference between template and include?
Answer: Both insert a named template. `template` is an action whose output cannot be passed on, so it cannot be indented. `include` is a function that returns text, so it works with `nindent`. In charts, people use include.

Question: You changed a ConfigMap in the chart, the upgrade was successful, but the pods use the old settings. Why?
Answer: The pod template did not change, so no rolling update started. Environment variables from a ConfigMap are read only when the container starts. An annotation with the checksum of the ConfigMap changes the pod template and starts new pods.

Question: Why does a chart with randAlphaNum for a password cause problems?
Answer: The template is evaluated at every upgrade, so the password changes each time, while the database keeps the old one. `lookup` can reuse the existing Secret, but it does not work with tools that only render. It is better to create the secret outside and pass its name.

Question: Why must the version of the chart not be part of the selector labels?
Answer: The selector of a Deployment is immutable. If the version is part of it, the next upgrade tries to change the selector and fails. The version can be a normal label on the metadata.
