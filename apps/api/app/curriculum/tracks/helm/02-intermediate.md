---
title: Going further
level: intermediate
---

## Render templates before you apply them
Templates produce text, and small mistakes in spacing or quoting give broken YAML. Look at the result before the cluster does. `helm template` renders the manifests on your computer, and `helm lint` finds common mistakes. Inside a template, `.Values` reads your settings, `quote` makes a value a string, and `toYaml` with `nindent` inserts a block with the right spacing. Values can come from the chart defaults, then from files given with `-f`, then from `--set`, and later sources win. Quote values that look like numbers: an environment variable must be a string, and an unquoted `8080` is rejected.

```yaml
containers:
  - name: {{ .Chart.Name }}
    image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
    env:
      - name: PORT
        value: {{ .Values.port | quote }}
    resources:
      {{- toYaml .Values.resources | nindent 6 }}
```

### Key points

- The --set value wins, then the file passed with -f, then the chart default.

### Questions

Question: The same setting is in values.yaml, in values-prod.yaml passed with -f, and in a --set flag. Which one is used, and how can you check before deploying?
Answer: The --set value wins, then the file passed with -f, then the chart default. Run helm template with the same options and read the rendered manifest.

## Depending on other charts
A chart can list other charts as dependencies in `Chart.yaml`, for example a cache that your application needs. Helm downloads them into the `charts` folder and records exact versions in `Chart.lock`. You set a dependency's values under its name, and a `condition` lets you switch it off, perhaps because production uses a managed service. A dependency becomes part of the same release, so it is upgraded and removed together with your application. For that reason, think twice before you put a database with real data inside an application chart: uninstalling the application may also remove the database's workload.

```yaml
# Chart.yaml
dependencies:
  - name: redis
    version: "~20.1.0"
    repository: https://charts.example.com
    condition: redis.enabled
```

### Key points

- The dependency belongs to the same release, so upgrading or uninstalling the application also touches the database.

### Questions

Question: Why is it risky to make the production database a dependency of your application's chart?
Answer: The dependency belongs to the same release, so upgrading or uninstalling the application also touches the database. Data that must outlive the application should have its own release or be a managed service.
