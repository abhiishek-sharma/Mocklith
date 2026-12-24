---
title: Grafana dashboards
level: intermediate
---

## Variables, transformations and links
You built a dashboard for one service. Now you need the same for twelve more. Copying it twelve times means twelve places to correct. A **variable** turns one dashboard into all of them.

### A variable from a query

In the settings of the dashboard, add a variable named `job` of the type Query, with the Prometheus data source and this query:

```text
label_values(up{env="prod"}, job)
```

`label_values` is a function of Grafana, not of PromQL. It returns all values of the label `job` in the series of `up` in production. A list appears at the top of the dashboard. In the panels, use the variable:

```promql
sum by (route) (rate(http_requests_total{job="$job"}[$__rate_interval]))
```

When you choose another service, all panels ask again.

### Several values

Turn on **Multi-value** and **Include All option**, and people can choose more than one. Grafana then puts `(shop|search)` into the query. So the matcher must be a regular expression: `job=~"$job"`. With `=`, nothing is found. This is a common mistake.

Variables can depend on each other. The query for a second one, `label_values(up{job=~"$job"}, instance)`, shows only the instances of the chosen services.

| Type | Use |
|---|---|
| Query | values from the data source |
| Custom | a fixed list, such as `p50,p95,p99` |
| Interval | a list of durations |
| Data source | switch between two Prometheus servers |
| Text box | free text |

### Built-in variables

| Variable | Meaning |
|---|---|
| `$__rate_interval` | a safe window for `rate` |
| `$__interval` | the step of the chart, for `max_over_time` |
| `$__range` | the whole period shown, for totals |
| `$__from`, `$__to` | the ends of the period in milliseconds |

A Stat panel with the number of orders in the shown period uses `sum(increase(shop_orders_total[$__range]))`, with the option **Instant**, because one value for the whole period is enough.

### Repeating

A panel or a row can be repeated for each value of a variable. With `Repeat by variable: instance`, you get one small chart per server, drawn next to each other. Give them the same maximum on the axis, or you cannot compare them.

### Transformations

A **transformation** changes the data after the query, inside Grafana. The usual cases are tables:

- **Merge** or **Join by field** puts several queries into one table, for example requests, errors and duration per route.
- **Organize fields** hides and renames columns.
- **Add field from calculation** computes a column from two others.
- **Filter data by values** drops rows.

To build a table of routes, write three queries with `sum by (route)`, set each to the format Table and the type Instant, join them by `route`, and name the columns. Whatever PromQL can do should be done in PromQL. It is faster, and the result can be used in alerts too.

### Links between things

A chart answers one question and raises the next. Make the way short:

- A **data link** on a panel opens another page with the values of the point that was clicked, for example the dashboard of this instance: `/d/instance-details?var-instance=${__field.labels.instance}&${__url_time_range}`. The last part keeps the time range, so you do not lose the moment of the incident.
- An **annotation** draws a vertical line in all panels. Mark each release. The query can come from Prometheus, for example `changes(shop_build_info[1m]) > 0`, or your pipeline sends an entry to the Grafana API. When the errors begin at the line of a release, the search is over.
- An **exemplar** is one sample request attached to a histogram, with its trace number. Grafana shows it as a small point in the chart, and one click opens the trace.

### Logs beside metrics

**Loki** is a system for logs that uses the same idea of labels as Prometheus. Its query language, LogQL, looks familiar:

```text
{job="shop"} |= "timeout" | json | duration > 2s
sum by (route) (rate({job="shop"} | json | level="error" [5m]))
```

The first line selects log lines, keeps those with the word "timeout", reads them as JSON and filters by a field. The second counts errors per second. Put the logs of the service below its charts in the same dashboard, with the same variable. Then the lines always belong to the period that you are looking at.

### Exercise

A dashboard has a variable `env` with the values `test` and `prod`. Add a variable `job` that shows only the services in the chosen environments, allows several values, and is used in a panel for errors per service. Write both queries.

### Solution

The query of the variable, with Multi-value turned on:

```text
label_values(up{env=~"$env"}, job)
```

The panel:

```promql
sum by (job) (
  rate(http_requests_total{env=~"$env", job=~"$job", status=~"5.."}
    [$__rate_interval])
)
```

`=~` works for one value and for several, so it is a good habit for every variable.

### Key points

- Variables make one dashboard serve many services, with `label_values` as their source.
- With several values, use `=~` and not `=`.
- `$__rate_interval` belongs in `rate`, and `$__range` in totals.
- Mark releases as annotations and link to details with the same time range.

### Questions

Question: After you allowed several values for a variable, the panels are empty when two are chosen. Why?
Answer: Grafana inserts both values as a regular expression such as (shop|search). The matcher uses `=`, which looks for this exact text. It must be `=~`.

Question: What is the difference between $__interval and $__rate_interval?
Answer: `$__interval` is the step between two points of the chart and can be shorter than the scrape interval. `$__rate_interval` is always long enough for rate, at least four scrape intervals. So the second is right for rate and increase.

Question: How do you find out quickly whether a release caused a problem?
Answer: I mark releases as annotations in the dashboards. If the errors start at the line, the release is the first suspect. A panel that shows the running versions with count by (version) also helps during a gradual rollout.

## Designing dashboards that help in an incident
At three in the morning, somebody opens your dashboard. That person is tired and does not know the service well. In ten seconds, the page must answer: Are users affected? Since when? Which part is it? Most dashboards fail this test, because they show everything that can be measured.

### One page, one question

Think of three levels:

1. **Overview**: all services, one line or color for each. Which one has a problem?
2. **Service**: the state of one service as its users see it, and its dependencies.
3. **Detail**: one database, one server, one queue.

Each level links to the next. A page that tries to be all three has 80 panels and helps nobody.

### The order on a service page

Read from top to bottom, from effect to cause:

| Row | Content |
|---|---|
| 1 | requests per second, share of errors, duration (p50 and p95) |
| 2 | the same three for each important route |
| 3 | calls to other services and the database: rate, errors, duration |
| 4 | resources: processor, memory, connections, queues |
| 5 | versions, restarts, number of instances |

Row 1 is the **RED** method for services: rate, errors, duration. Row 4 follows the **USE** method for resources: **u**tilization (how busy), **s**aturation (how much waits), **e**rrors. For a database connection pool, utilization is used by total, and saturation is the number of requests that wait for a connection. Saturation is often the more useful number: a pool at 100 percent with nobody waiting is fine.

### Make comparison easy

- Show the same time last week as a thin grey line. Then "500 requests per second" gets a meaning.
- Draw the goal as a line, for example at 300 milliseconds.
- Keep the same colors for the same meaning: red for errors only, on all pages.
- Use the same unit and the same axis for panels that stand side by side.
- Two lines with different units in one chart, with an axis on each side, suggest a connection that may not exist. Use two charts, one above the other.

### What to leave out

For each panel, ask: which decision depends on it? If no answer comes, remove it. A dashboard is not a proof of work. Look at the usage statistics or ask the team after an incident: "Which panels did you use?" The others go to a detail page or away.

Averages of durations, gauges with needles, pie charts, and tables with 200 rows seldom help. A logarithmic axis helps when values lie between 1 and 100,000, but write it in the title.

### Speed

A page that loads for 30 seconds is closed. The reasons are nearly always in the queries:

- Queries over many raw series: use recording rules.
- Long periods with a short step: Grafana normally chooses the step by the width of the panel, so do not set a small one by hand.
- A refresh every 5 seconds for metrics that come every 30 seconds: set it to 30 seconds or more.
- Variables that list 10,000 instances: filter them first.

Panels outside of the screen are loaded only when you scroll to them. So put the important ones first, and the heavy ones into closed rows.

### Words

Give each panel a title that a new colleague understands: "Payments that fail (share)" and not "pay_err_ratio". In the description, one sentence says what is normal: "Usually below 0.5 percent. Above 2 percent, see the runbook." At the top, a text panel with four links is enough: runbook, logs, code, the team's chat.

### Dashboards and alerts

A dashboard is for people who already look. Do not expect that somebody watches a screen all day. Everything that needs a reaction needs an alert. The message of the alert should contain the link to the dashboard, with the variables and the time set. After each incident, ask whether the page showed the problem, and change it if not.

### Exercise

A dashboard for a shop starts with these rows: processor of 12 servers (gauges), memory of 12 servers (gauges), average duration, number of pods, requests since the start as one large number. Redesign the first two rows.

### Solution

Row 1, for the whole shop: requests per second with last week as a grey line, share of failed requests with the goal as a line, p50 and p95 of the duration with the promised limit. All three are time series.

Row 2: orders per minute, because it shows harm that technical numbers may miss. Then the share of errors per route, limited to the five worst, and the calls to the payment provider with errors and duration.

Processor and memory move to a lower row with one thin line per server. The number of requests since the start is removed, because it answers no question.

### Key points

- One page has one purpose: overview, service or detail.
- Order from the effect on users down to the causes.
- RED fits services, and USE fits resources.
- Every panel needs a unit, a clear title and a reason to exist.
- Alerts call people, and dashboards help those who came.

### Questions

Question: What do you put at the top of a service dashboard, and why?
Answer: Requests, errors and duration of the whole service, because they show at once whether users are affected and since when. Resources such as CPU and memory come below. They may explain a problem, but they do not show whether there is one.

Question: What are RED and USE?
Answer: RED stands for rate, errors and duration, and describes a service from the view of its callers. USE stands for utilization, saturation and errors, and describes a resource such as a disk or a connection pool. I use RED for services and USE to search for bottlenecks.

Question: A dashboard needs 40 seconds to load. What do you do?
Answer: I look with the query inspector for the slowest panels. Then I replace heavy queries with recording rules, let Grafana choose the step, reduce the refresh rate, and move details to another page. Often half of the panels can be deleted.

## Dashboards, data sources and users as code
Somebody deletes a panel by mistake on Friday. Somebody else edits an alert, and nobody knows why. What you click together in Grafana lives in its database, without review and often without backup. For everything that a team depends on, use files.

### Provisioning

Grafana reads files at its start and creates data sources and dashboards from them. This is called **provisioning**:

```yaml
# provisioning/datasources/prometheus.yaml
apiVersion: 1
datasources:
  - name: Prometheus
    uid: prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
    jsonData:
      timeInterval: 15s
```

```yaml
# provisioning/dashboards/files.yaml
apiVersion: 1
providers:
  - name: files
    folder: Services
    type: file
    allowUiUpdates: false
    options:
      path: /var/lib/grafana/dashboards
```

`access: proxy` means that the Grafana server makes the requests. `timeInterval` is the scrape interval and is needed for `$__rate_interval`. A fixed `uid` is important, because dashboards refer to data sources by it.

In the Compose file, mount both folders:

```yaml
grafana:
  image: grafana/grafana:12.1.0
  volumes:
    - ./provisioning:/etc/grafana/provisioning:ro
    - ./dashboards:/var/lib/grafana/dashboards:ro
```

Grafana checks the folder of dashboards regularly, so a changed file appears after a short time. With `allowUiUpdates: false`, nobody can save changes in the interface.

### The JSON of a dashboard

A dashboard is a JSON document. The practical way to work is:

1. Build or change the dashboard in a test Grafana, by hand. That is much faster than writing JSON.
2. Export it as JSON and save it in Git.
3. Remove what changes with each export, such as `id` and `version`, so that reviews show only real changes.
4. The pipeline delivers the file.

Long JSON files are hard to review. If you have many similar dashboards, generate them. The tools are **Jsonnet** with a library for Grafana, the **Grafana Foundation SDK** for languages such as Go, TypeScript and Python, or **Terraform**, which can also manage folders, rights and alerts:

```hcl
resource "grafana_folder" "shop" {
  title = "Shop"
}

resource "grafana_dashboard" "shop" {
  folder      = grafana_folder.shop.id
  config_json = file("${path.module}/dashboards/shop.json")
}
```

A function that builds "the standard page for a service" from a name and a list of routes gives forty services the same page. A new panel is added in one place. During an incident, everybody finds the same thing in the same position.

### In Kubernetes

The Helm chart of Grafana can start a helper container that looks for ConfigMaps with a certain label, for example `grafana_dashboard: "1"`, and loads the JSON inside. So each team ships its dashboard together with its application. Kubernetes operators for Grafana offer dashboards as objects of their own kind.

### Users and rights

- Do not let people share the account `admin`. Connect Grafana to the login of your company, with OAuth or LDAP. Give roles by groups.
- There are three basic roles: **Viewer**, **Editor** and **Admin**. Most people need Viewer, and Editor in a folder for experiments.
- Folders carry rights, so each team can own its folder.
- Programs such as your pipeline use a **service account** with a token, and not the password of a person.

> A Viewer may send any query to a data source, not only the queries of the panels. If a Prometheus server holds data that not everyone may see, limits in Grafana dashboards do not protect it.

### The database of Grafana

By default, Grafana stores users, dashboards and settings in a SQLite file. For one server with a backup, this is fine. To run two Grafana servers side by side, they need a shared PostgreSQL or MySQL database. If everything important is provisioned from files, a lost database is no disaster.

### Exercise

A colleague improved a provisioned dashboard in the interface, but after the next restart the change is gone. Explain why, and describe the right way.

### Solution

The dashboard comes from a file. At the start, or when the file changes, Grafana loads it again and replaces what is in its database. The colleague should save the dashboard under another name in a folder for experiments and work there. Then the JSON is exported, put into the repository, and reviewed. After the delivery, the experiment is deleted. With `allowUiUpdates: false`, Grafana shows at the first attempt to save that this is not possible, so nobody loses work.

### Key points

- Provisioning creates data sources and dashboards from files at the start.
- Give data sources a fixed `uid`, because dashboards refer to it.
- Build by hand, export to JSON, review in Git, deliver by pipeline.
- Generate the pages if many services should look the same.
- Viewers can query a data source freely, so protect data in the source itself.

### Questions

Question: Why should dashboards be stored in Git?
Answer: Changes get a review, an author and a history, and a deleted or broken dashboard can be restored. Test and production Grafana show the same pages. A new Grafana server can be built from the files without a backup of its database.

Question: How do you give forty services the same dashboard?
Answer: Either one dashboard with a variable for the service, which is the simplest, or a generated dashboard per service from one template, for example with the Foundation SDK or Terraform. Generation is better when services differ in some panels or when each team wants the page in its own folder.

Question: How should a pipeline log in to Grafana?
Answer: With a service account that has only the rights it needs, and a token that expires and is stored as a secret in the build system. The account of a person or the admin password should not be used, because they have too many rights and break when the person leaves.
