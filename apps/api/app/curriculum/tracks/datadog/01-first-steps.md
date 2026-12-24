---
title: First steps with Datadog
level: basic
---

## What Datadog does and how data gets there
A team runs a shop on thirty machines. One tool shows processor load, another one stores logs, and a third one checks the website from outside. When the shop is slow, three people look at three tools and compare times by hand. Datadog puts these kinds of data into one hosted service, so that you can move from one to the other with a click.

**Hosted** means that you do not run the storage or the web pages. You send data over the internet, and you pay by the amount and kind of data. This is comfortable, and it is why the question "what do we send?" is part of your work from the first day.

### The kinds of data

| Data | Example | Good for |
|---|---|---|
| Metrics | processor load, orders per minute | seeing that something changed |
| Traces | one request through five services | seeing where the time goes |
| Logs | "card refused, order 4711" | seeing why |
| Synthetic tests | a robot opens the login page every minute | seeing what users would see |
| Real user monitoring | load times in the browsers of visitors | seeing what users do see |
| Events | a release, a restart | explaining a change in a chart |

### The path of the data

```text
host or container
  system numbers  ---+
  integrations    ---+
  log files       ---+--> Datadog Agent --HTTPS--> Datadog
  your metrics (UDP 8125) +                          charts, alerts,
  your traces (TCP 8126)  +                          search
cloud accounts ------------- read by API ----------> 
```

The **Agent** is a program that you install on each machine or in each cluster node. It collects numbers from the system every 15 seconds, reads logs, takes metrics and traces from your applications on local ports, and sends everything on in packages. Your programs only talk to the machine they run on. So a slow internet connection does not slow them down.

An **integration** is a ready package for one product, such as nginx, PostgreSQL or Kafka. It contains the code to read its numbers, and dashboards and alerts that fit. For cloud providers there are integrations without an Agent: Datadog asks the provider's API for numbers. These arrive some minutes later than those of the Agent, so prefer the Agent for fast alerts.

### Site, API key and application key

Your account lives in one of several regions, which Datadog calls **sites**. Each has its own web address, and data sent to the wrong one never appears in your account. The setting is called `site`, for example `datadoghq.eu` for the one in Europe.

There are two kinds of keys, and an interviewer may ask for the difference:

- An **API key** belongs to the organization and allows **sending** data. The Agent needs only this one.
- An **application key** belongs to a user or a service account. Together with an API key it allows **reading and changing** things through the API, with the rights of its owner. Scripts and Terraform need it.

Treat both as secrets. If an API key leaks, strangers can send false data at your cost. If an application key leaks, they can read your logs.

### What Datadog does not do for you

It does not know which numbers matter to your business, and it does not repair anything. After the installation you get hundreds of system metrics and pretty charts. The useful part starts when you add names of services, versions, business numbers and a small number of alerts that people trust. This course goes in that order.

### Exercise

For each question, name the kind of data that you would look at first: (a) Did the error rate rise after the release at 15:00? (b) Why did order 4711 fail? (c) Which service makes the checkout slow? (d) Can customers in Asia open the start page?

### Solution

(a) A metric, with the release shown as an event on the chart. (b) The logs, searched for the order number. (c) A trace of a slow checkout. (d) A synthetic test from a location in Asia, or the data of real users there.

### Key points

- The Agent collects on the machine and sends in packages, so applications talk only locally.
- Metrics say that something is wrong, traces say where, logs say why.
- An API key sends data; an application key with it reads and changes.
- The site must match your account, or data never arrives there.

### Questions

Question: What is the job of the Datadog Agent?
Answer: It runs on each host or node, collects system and integration metrics, reads logs, and receives custom metrics and traces from applications on local ports. It adds tags, groups the data and sends it to Datadog. Applications therefore need no direct connection and no key.

Question: What is the difference between an API key and an application key?
Answer: The API key identifies the organization and is used to send data, for example by the Agent. The application key belongs to a user or service account and is needed in addition for reading or changing things through the API. Its rights are those of the owner and can be limited.

Question: The Agent runs without errors, but the account shows no data. What simple settings can be wrong?
Answer: The site may point to another region, or the API key may belong to another organization. A firewall can also block the outgoing HTTPS connection. The status command of the Agent shows whether the key is valid and whether sending works.

Question: Why do metrics from a cloud provider appear later than those from the Agent?
Answer: They are fetched from the provider's API at intervals, and the provider itself needs time to prepare them. The Agent measures on the machine every 15 seconds and sends directly. For fast alerts on hosts I use the Agent.

## Installing the Agent and connecting a service
You learn the Agent best by looking into it: what it reads, what it sends and what it says about itself. This lesson installs it, connects a database and shows the commands you will use for years.

### On a laptop with Docker

```bash
docker run -d --name dd-agent \
  -e DD_API_KEY="$DD_API_KEY" \
  -e DD_SITE="$DD_SITE" \
  -e DD_ENV=dev \
  -e DD_HOSTNAME=my-laptop \
  -e DD_LOGS_ENABLED=true \
  -e DD_DOGSTATSD_NON_LOCAL_TRAFFIC=true \
  -p 127.0.0.1:8125:8125/udp -p 127.0.0.1:8126:8126/tcp \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -v /proc/:/host/proc/:ro \
  -v /sys/fs/cgroup/:/host/sys/fs/cgroup:ro \
  gcr.io/datadoghq/agent:7
```

- The variables with `DD_` are the settings. Each option of the configuration file has such a variable.
- `DD_DOGSTATSD_NON_LOCAL_TRAFFIC` allows other containers to send metrics. Without it, the Agent accepts only its own local traffic.
- The first volume lets the Agent see the other containers. The next two let it read numbers of the host, because a container normally sees only itself.

> Access to the Docker socket is powerful, even when it is mounted as read-only. Whoever controls the Agent container can control Docker. Use only the official image and keep it up to date.

### On a server

On a server, you install a package, and the settings live in files under `/etc/datadog-agent`:

```yaml
# /etc/datadog-agent/datadog.yaml
api_key: "<from your secret store>"
site: datadoghq.eu
env: prod
tags:
  - team:shop
logs_enabled: true
```

After a change, restart with `sudo systemctl restart datadog-agent`. The Agent does not notice edits by itself.

### Connecting PostgreSQL

Each integration has a folder in `conf.d`. The example file there explains all options. A small configuration:

```yaml
# /etc/datadog-agent/conf.d/postgres.d/conf.yaml
init_config:
instances:
  - host: localhost
    port: 5432
    username: datadog
    password: "ENC[postgres_password]"
    dbname: shop
    tags:
      - service:orders-db
logs:
  - type: file
    path: /var/log/postgresql/*.log
    source: postgresql
    service: orders-db
```

An **instance** is one thing to watch, and you can list several. In the database, create a user for the Agent with the right to read statistics only. The text `ENC[...]` says that the password comes from a secret store. For this, the Agent calls a small program that you configure in `secret_backend_command`. The part `logs` reads files too. Its `source` tells Datadog which parsing rules fit.

### The commands to remember

| Command | Shows |
|---|---|
| `datadog-agent status` | everything: checks, errors, traffic, key |
| `datadog-agent configcheck` | which configurations were loaded, and from where |
| `datadog-agent check postgres` | runs one check now and prints the result |
| `datadog-agent health` | whether the parts of the Agent work |
| `datadog-agent flare` | packs logs and settings for the support team |

On a server write `sudo -u dd-agent` or `sudo` in front. In a container use `docker exec dd-agent agent status`. In the output of `status`, look for your integration. A healthy one looks like this:

```text
postgres (22.0.0)
-----------------
  Instance ID: postgres:7f2c [OK]
  Total Runs: 128
  Metric Samples: Last Run: 96, Total: 12,288
```

If it says `[ERROR]`, the reason stands below, for example a refused password. If the integration is not in the list at all, its file was not loaded: wrong folder, wrong name or broken YAML.

### Rights matter

The Agent runs as the user `dd-agent`, not as root. So it often cannot read log files, and then the logs are missing although everything else works. Give this user the right to read the files, for example through a group. Do not solve it by running the Agent as root.

### Exercise

You added a configuration for nginx, but `datadog-agent status` does not mention nginx. List the steps to find the reason.

### Solution

1. Check the place and name: `/etc/datadog-agent/conf.d/nginx.d/conf.yaml`, not `conf.yaml.example`.
2. Restart the Agent, since it reads files only at the start.
3. Run `sudo datadog-agent configcheck`. It reports a YAML mistake, or shows that the file is not found.
4. Check that the user `dd-agent` may read the file.
5. Run `sudo -u dd-agent datadog-agent check nginx` to see the numbers or the error at once.

### Key points

- Settings come from `datadog.yaml` or from variables that begin with `DD_`.
- One folder per integration in `conf.d`, and a restart after changes.
- `status`, `configcheck` and `check NAME` solve most problems.
- The Agent is not root, so log files need read rights for its user.

### Questions

Question: How do you find out why an integration sends no data?
Answer: I run the status command and look for the check. If it is missing, configcheck shows whether the file was found and is valid. If it shows an error, I run that single check by hand and read the reason, usually an address, a password or missing rights.

Question: Why does the Agent container mount parts of the host such as /proc?
Answer: A container sees only its own processes and limits. To report processor, memory and disk of the machine and of the other containers, the Agent needs to read these files of the host. They are mounted read-only.

Question: How do you keep a database password out of the Agent's configuration?
Answer: I write a reference such as ENC[name] and configure a secret backend, a program that the Agent calls to get the value from a secret manager. In Kubernetes the value can come from a secret. The database user itself only has rights to read statistics.

## Tags and unified service tagging
You have the metric `system.cpu.user` from thirty machines. What do you do with thirty lines in one chart? You want to say: only production, one line for each service. This works only if the data knows what it belongs to. That knowledge is in the **tags**.

### What a tag is

A tag is a short label, normally `key:value`, such as `env:prod`, `team:payments` or `region:eu`. Every kind of data in Datadog carries tags: metrics, logs, traces, monitors and hosts. You use them in two ways:

- **Filter:** `{env:prod}` keeps only data with this tag.
- **Group:** `by {service}` makes one result for each value of the key.

```python
from collections import defaultdict

points = [
    ({"env": "prod", "service": "cart", "host": "a"}, 40),
    ({"env": "prod", "service": "cart", "host": "b"}, 60),
    ({"env": "prod", "service": "search", "host": "b"}, 10),
    ({"env": "dev", "service": "cart", "host": "c"}, 99),
]


def average(where, by):
    groups = defaultdict(list)
    for tags, value in points:
        if all(tags.get(key) == wanted for key, wanted in where.items()):
            groups[tags[by]].append(value)
    return {name: sum(values) / len(values) for name, values in groups.items()}


print(average({"env": "prod"}, "service"))
print(average({"env": "prod"}, "host"))
```

Output:
```text
{'cart': 50.0, 'search': 10.0}
{'a': 40.0, 'b': 35.0}
```

The same numbers answer two different questions, only because the tags are there.

### Three tags that hold everything together

Datadog reserves three names, and together they are called **unified service tagging**:

| Tag | Meaning | Variable |
|---|---|---|
| `env` | environment, such as `prod` or `staging` | `DD_ENV` |
| `service` | the name of the program | `DD_SERVICE` |
| `version` | the released version | `DD_VERSION` |

If metrics, traces and logs of a program have the same three values, you can go from a trace to its logs and to the numbers of its container without a search. In a container you set them once:

```yaml
env:
  - name: DD_ENV
    value: prod
  - name: DD_SERVICE
    value: checkout
  - name: DD_VERSION
    value: "2.14.0"
```

`version` answers the first question of each incident: did it start with the release? You can put the error rate of 2.13 and 2.14 side by side. Let the build pipeline fill in the value. A version that a person must type by hand is soon wrong.

### Where tags come from

- From `tags` in `datadog.yaml`: they are added to everything from this machine.
- From integrations and cloud accounts, for example `availability-zone` or `kube_namespace`.
- From your code, for a single metric.
- From rules in Datadog, for example in log pipelines.

A tag of the host is added to the metrics of this host automatically. So a new host tag changes many charts at once.

### Rules for good tags

1. Write everything in lower case. Datadog turns tags into lower case for most data, and mixing leads to confusion in searches.
2. Use one spelling. `env:prod` and `environment:production` never meet in a chart.
3. Use values from a small and known set. A user id or a full web address has endless values. In metrics this creates enormous numbers of series; a later lesson shows the cost.
4. Do not put changing data into host tags, such as the number of users.
5. Write the list down: key, allowed values, who owns it.

> Tags without a colon, such as `production`, are allowed, but you cannot group by them, because there is no key. Always write a key.

### Exercise

A team uses these tags: `Env:Production`, `checkout`, `customer:88121`, `v2.14`, `server:web-01`. Correct each one, or say why it should go.

### Solution

`env:prod`, in lower case and with the agreed value. `service:checkout`, because a tag needs a key. `customer:88121` goes away from metrics; the id belongs in logs and traces. `version:2.14`, the reserved key. `server:web-01` is not needed, because the Agent already adds `host`.

### Key points

- Tags are `key:value` labels for filtering and grouping all kinds of data.
- `env`, `service` and `version` connect metrics, traces and logs.
- One spelling, lower case, and a small set of values.
- The version should come from the build pipeline.

### Questions

Question: What is unified service tagging, and what do you gain from it?
Answer: It means that metrics, traces and logs of a program carry the same env, service and version tags. Datadog can then connect them, so I can move from a slow trace to its logs and compare versions. I set them once through DD_ENV, DD_SERVICE and DD_VERSION.

Question: How does the version tag help when errors rise in production?
Answer: I group the error rate by version. If only the new version has more errors, the release is the likely cause and I roll back. If all versions are affected, I look for a common cause such as a database or an outside service.

Question: Why should all teams agree on tag names before they send data?
Answer: Queries, dashboards, alerts and even cost reports filter and group by tags. If the same idea has two spellings, each query misses a part. Changing names later means changing every dashboard and monitor that uses them.

Question: What is the difference between filtering and grouping by a tag?
Answer: Filtering keeps only data with a certain value, for example env:prod. Grouping splits the result into one series for each value of a key, for example one line for each service. Most useful queries do both.

## Sending your own metrics with DogStatsD
The Agent measures machines and known products. It cannot know how many orders your shop takes. For such numbers you add a line to your program. The way is **DogStatsD**, a small server inside the Agent that listens on port 8125.

### The first metrics

```python
from datadog import initialize, statsd

initialize(statsd_host="localhost", statsd_port=8125)

statsd.increment("shop.orders.placed", tags=["payment:card"])
statsd.gauge("shop.queue.length", 42)
statsd.distribution("shop.checkout.duration", 0.38, tags=["payment:card"])
```

Look at how it works underneath, because it explains many effects. The library writes a short text into a network packet and sends it without waiting for an answer:

```python
import socket


def metric_line(name, value, kind, tags):
    return f"{name}:{value}|{kind}|#{','.join(tags)}"


line = metric_line("shop.orders.placed", 1, "c", ["env:dev", "payment:card"])
print(line)
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
    sock.sendto(line.encode(), ("127.0.0.1", 8125))
print("sent, no answer expected")
```

Output:
```text
shop.orders.placed:1|c|#env:dev,payment:card
sent, no answer expected
```

The protocol is UDP, which sends without checking whether anybody receives. So a metric costs your program almost nothing, and the program never waits for the Agent. The other side: if no Agent is running, the numbers disappear silently. The second program above succeeds even if nobody listens.

### The types

| Type | Call | Meaning |
|---|---|---|
| Count | `increment`, `decrement` | how many things happened |
| Gauge | `gauge` | a value now; the last one in the interval wins |
| Set | `set` | how many different values, for example different users |
| Histogram | `histogram` | statistics of values, calculated **on each host** |
| Distribution | `distribution` | statistics of values, calculated **over all hosts** |

The Agent collects for ten seconds and then sends one summary. A thousand calls to `increment` become one number.

Choose a gauge only for a state, like the length of a queue. If two processes on one host send the same gauge with the same tags, one overwrites the other, and you see a line that jumps. Add a tag that tells them apart, or use a count.

A histogram creates several metrics: `.avg`, `.median`, `.95percentile`, `.max` and `.count`. For response times across many machines, use a distribution. The lesson about percentiles in the advanced part explains why.

### Measuring time

You need not calculate durations yourself:

```python
from datadog import statsd


@statsd.distributed("shop.report.duration", tags=["report:daily"])
def build_report():
    collect_rows()
    write_file()
```

`distributed` measures each call of the function and sends the seconds as a distribution. There is also a form for a `with` block.

### Names and units

- Begin with the name of your company or product, and go from general to special: `shop.orders.placed`.
- Do not put values into the name. `shop.orders.card` and `shop.orders.invoice` are worse than one metric with the tag `payment`.
- Keep one unit, seconds or milliseconds, and enter it in the page of the metric, so that charts show it.
- Use letters, digits, points and underscores. Other characters are replaced.

### High volume

In a function that runs 50,000 times a second, even a small packet is too much. Two settings help. The client library collects several lines into one packet by itself. And you can send only a part with `sample_rate=0.1`: the library sends one call in ten and marks it, and the Agent multiplies by ten. The total stays right on average, but rare events can be missed.

If the Agent runs in the same machine or pod, you can use a **Unix domain socket** instead of the network, which is a special file. It is faster, and lost packets can be noticed.

### Exercise

You want to know: the number of failed logins, the number of users who are online now, and the size of uploaded files. Choose type, name and tags for each.

### Solution

`shop.login.failed` as a count with the tag `reason:wrong_password` or `reason:locked`, never with the user name. `shop.users.online` as a gauge. If several processes report it, each counts its own users and has its own tag, and the chart adds them up. `shop.upload.size` as a distribution in bytes with the tag `type:image`.

### Key points

- DogStatsD uses UDP on port 8125, so sending is cheap and gives no error when nobody listens.
- The Agent sums up ten seconds and sends one value.
- Count for events, gauge for a state, distribution for durations and sizes.
- Changing values go into tags, and tags have few values.

### Questions

Question: Your code calls statsd.increment, there is no error, and no metric appears. What do you check?
Answer: UDP gives no error if nobody listens, so I check whether the Agent runs and whether host and port are right from where the program runs. In containers, localhost is the container itself, and the Agent must accept traffic from outside. The status page of the Agent shows how many packets DogStatsD received.

Question: When do you use a count and when a gauge?
Answer: A count is for events that add up, such as orders, and the Agent sums them within an interval. A gauge is for a state at a moment, such as queue length, and only the last value of the interval counts. Using a gauge for events would lose most of them.

Question: What does a sample rate of 0.1 do?
Answer: The client sends only about every tenth call and marks it, and the Agent multiplies the value by ten. That lowers the traffic for very frequent events. The result is an estimate, so it is not suitable for rare or important events such as payments.

Question: Two processes on one host send the same gauge, and the chart jumps. Why?
Answer: For one combination of name, host and tags only one value per interval is kept, so the last writer wins. I add a tag for each process and sum in the query, or use a count if the values are events.
