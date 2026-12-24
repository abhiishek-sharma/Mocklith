---
title: Inside Nginx, operation and a project
level: advanced
---

## How Nginx works inside
A classic web server starts one process or thread for each connection. Ten thousand open connections then need ten thousand threads, each with its own stack memory, and the kernel spends much time changing between them. Most of these connections do nothing: they wait for a slow client. Nginx was built around this observation.

### One master and a few workers

```text
root      812  nginx: master process /usr/sbin/nginx
www-data  813  nginx: worker process
www-data  814  nginx: worker process
www-data  820  nginx: cache manager process
```

- The **master** runs as root. It reads the configuration, opens ports below 1024, opens the log files and starts the workers. It never handles a request.
- The **workers** run as a normal user and do all the work. `worker_processes auto;` starts one for each CPU core.
- The **cache manager** and the short-lived **cache loader** exist only when you use a cache.

If an attacker finds a hole in a worker, they have only the rights of a normal user. If a worker crashes, the master starts a new one.

### The event loop

A worker is one thread with a loop. It asks the kernel: "which of my connections has something to do?" On Linux, the call is `epoll_wait`. The kernel returns a short list, and the worker handles each entry until it would have to wait. Then it takes the next one. Waiting connections cost no CPU time and only a few kilobytes of memory.

A small model shows the idea. Each connection is a list of steps, and the worker never waits for one of them:

```python
from collections import deque

connections = deque([
    ("A", deque(["read", "send"])),
    ("B", deque(["read", "proxy", "send"])),
    ("C", deque(["read", "send"])),
])

while connections:
    name, steps = connections.popleft()
    print(name, steps.popleft(), end="; ")
    if steps:
        connections.append((name, steps))
print("done")
```

Output:
```text
A read; B read; C read; A send; B proxy; C send; B send; done
```

This model has one weakness: a step that blocks stops **all** connections of that worker. Reading a file from a slow disk is such a step. `aio threads;` moves it to a pool of threads. For the same reason, code in embedded languages must never make a blocking call.

### How many connections

`worker_connections 1024;` is the limit for one worker. It counts all connections, also those to the application. A proxied request needs two, so with 4 workers and 1024 each, about 2048 clients can be served at the same time. Each connection also needs a file descriptor, and the limit of the system must be higher:

```nginx
worker_processes auto;
worker_rlimit_nofile 65535;

events {
    worker_connections 16384;
}
```

If the limit is reached, the error log says `worker_connections are not enough` or `Too many open files`.

### Phases of a request

Inside a worker, each request goes through fixed **phases**. The order of the lines in your file does not matter. The order of the phases does.

| Phase | Typical directives |
|---|---|
| server rewrite | `rewrite`, `return`, `set` in the server block |
| find location | the choice of the location |
| rewrite | `rewrite`, `return`, `set` in the location |
| preaccess | `limit_req`, `limit_conn` |
| access | `allow`, `deny`, `auth_basic`, `auth_request` |
| precontent | `try_files` |
| content | `proxy_pass`, static files, `index` |
| log | `access_log` |

This explains a surprise. In a location with `deny all;` and `return 200;`, the answer is 200, because `return` runs in an earlier phase than the access check.

After the content is created, it runs through a chain of **filters**: gzip, headers, ranges. They work piece by piece, so even a large file needs little memory.

### Reload and upgrade

On a reload, the master checks the files, opens new log files and ports, and starts new workers. Then it tells the old ones to finish. Old workers with open WebSockets can live for hours. If you reload often, many of them collect in memory. `worker_shutdown_timeout 5m;` ends them after this time.

| Signal to the master | Effect |
|---|---|
| `HUP` | reload the configuration |
| `QUIT` | finish open requests and stop |
| `TERM` | stop at once |
| `USR1` | open the log files again, for log rotation |

Even the program itself can be replaced without losing connections. The new master takes over the open ports from the old one (`USR2`). Packages of Linux distributions use this.

### Modules

Nginx consists of modules. Some are compiled in, and `nginx -V` lists them. **Dynamic modules** are files that you load with `load_module` in the main context. With **njs**, you can write small functions in JavaScript. **OpenResty** is a distribution with Lua. Both are for cases that the configuration cannot express. Business rules belong in the application.

### Exercise

A server has 2 workers and `worker_connections 1024`. All requests go to an application, and clients keep their connections open for a long time. At 1,000 users at the same time, some get errors. Check the numbers and give the right repair.

### Solution

There are 2 times 1024, so 2048 connections in total. 1,000 users need up to 2,000 connections, if each has one to the application as well. Some more are used for idle keepalive connections to the application, for listening and for health checks. The load is also never spread perfectly over the two workers. So the limit is reached. Raise `worker_connections`, for example to 8192, and `worker_rlimit_nofile` with it. More workers than CPU cores is not the right answer, because the CPU is not the limit.

### Key points

- One master with root rights, and one worker for each core as a normal user.
- Each worker handles thousands of connections in one event loop, so nothing may block.
- A proxied request uses two connections and two file descriptors.
- Phases decide the order of work, not the order in the file.

### Questions

Question: Why can Nginx hold ten thousand connections with so little memory?
Answer: It does not use a thread for each connection. A worker asks the kernel with epoll which connections are ready and handles only those. A waiting connection is just a small data structure, without a stack and without switches between threads.

Question: What is the job of the master process?
Answer: It reads the configuration, opens ports and log files with root rights, starts and watches the workers, and handles signals such as reload. It does not handle requests. The workers do that as an unprivileged user.

Question: You need 5,000 clients at the same time through a proxy on 4 cores. How do you set worker_connections?
Answer: Each client needs up to two connections, so 10,000 in total or 2,500 for each worker. Since the load is not spread evenly and idle connections exist, I would take 4096 or more and raise the limit for open files.

Question: A location contains deny all and return 200, and everybody gets 200. Why?
Answer: return belongs to the rewrite phase, which runs before the access phase. The request ends before deny is checked. Use a content directive such as proxy_pass there, or decide with return alone.

## Logs, status codes and finding faults
"The site is slow" and "sometimes there is an error" are not enough to repair anything. Nginx sits between the user and the application, so its logs can tell you which side has the problem. You only need to log the right values.

### An access log that answers questions

The standard format has no times. Define your own, best as JSON, so that tools can read it:

```nginx
log_format main_json escape=json
    '{"time":"$time_iso8601","ip":"$remote_addr",'
    '"host":"$host","method":"$request_method",'
    '"uri":"$request_uri","status":$status,'
    '"bytes":$body_bytes_sent,"rt":$request_time,'
    '"up":"$upstream_addr","up_status":"$upstream_status",'
    '"up_time":"$upstream_response_time",'
    '"id":"$request_id"}';

access_log /var/log/nginx/access.json main_json buffer=64k flush=5s;
```

- `$request_time` is the whole time, from the first byte of the client to the last byte sent.
- `$upstream_response_time` is the time of the application. If several servers were tried, there are several values with commas.
- `$request_id` is a random number for each request. Pass it to the application with `proxy_set_header X-Request-ID $request_id;`, and you can find the same request in both logs.

If `rt` is 9 seconds and `up_time` is 0.1, the client or the network is slow. If both are 9, the application is slow.

A short script finds the slow paths. The log is included here as text:

```python
import json
from collections import defaultdict

log = """{"uri":"/","status":200,"rt":0.02,"up_time":"0.018"}
{"uri":"/report","status":504,"rt":60.0,"up_time":"60.000"}
{"uri":"/video","status":200,"rt":9.1,"up_time":"0.110"}
{"uri":"/report","status":200,"rt":41.2,"up_time":"41.190"}
{"uri":"/","status":502,"rt":0.01,"up_time":"0.001"}"""

times = defaultdict(list)
for line in log.splitlines():
    entry = json.loads(line)
    times[entry["uri"]].append((entry["rt"], float(entry["up_time"])))
    if entry["status"] >= 500:
        print("error", entry["status"], entry["uri"])

for uri, values in times.items():
    total, app = map(max, zip(*values))
    print(f"{uri:8} max total {total:5.1f}s, max app {app:5.1f}s")
```

Output:
```text
error 504 /report
error 502 /
/        max total   0.0s, max app   0.0s
/report  max total  60.0s, max app  60.0s
/video   max total   9.1s, max app   0.1s
```

### What the status codes of a proxy mean

| Code | Meaning | Look at |
|---|---|---|
| `400` | request header too large or broken | `large_client_header_buffers`, big cookies |
| `403` | file rights, `deny`, or a folder without index | error log |
| `404` | wrong `root`, or the application itself | `up_status` in the access log |
| `413` | body too large | `client_max_body_size` |
| `499` | the **client** closed the connection first | slow application, impatient client |
| `502` | no valid answer from the application | is it running, on which address |
| `503` | limit reached, or answered by the application | `limit_req`, `up_status` |
| `504` | the application did not answer in time | `up_time`, slow queries |

`499` appears only in the log, since nobody was there to receive it. Many of them after exactly 10 seconds mean that some client or load balancer in front has a timeout of 10 seconds.

If `up_status` is empty or `-`, the answer came from Nginx itself. If it has a value, the application or an attempt to reach it was involved.

### The error log and its messages

| Message | Cause |
|---|---|
| `connect() failed (111: Connection refused)` | nothing listens on that address and port |
| `(13: Permission denied) while connecting to upstream` | rights of a socket, or SELinux |
| `upstream timed out (110: ...)` | application or network too slow |
| `upstream prematurely closed connection` | the application crashed or ended the connection |
| `no live upstreams while connecting` | all servers of the group are marked as failed |
| `upstream sent too big header` | raise `proxy_buffer_size` |
| `open() "..." failed (2: No such file or directory)` | wrong `root` or `alias`, read the shown path |

The level is the last word: `error_log /var/log/nginx/error.log warn;`. With `debug`, each step is logged, also the choice of the location. This needs a program with debug support and produces a lot of text.

### A method for 502

1. Read the newest line of the error log. It names the address that was tried.
2. Ask the application directly, from the same machine: `curl -v http://127.0.0.1:8000/health`.
3. If this fails, the problem is not Nginx. Look at the process and its log.
4. If it works, compare the address. In a container, `127.0.0.1` is the container itself and not the host.
5. If it happens only sometimes, look for restarts of the application, for lack of memory, and for the keepalive time. The application should keep idle connections open longer than Nginx does. Otherwise it closes one just when Nginx uses it.

### Numbers for monitoring

`stub_status` shows a few counters:

```nginx
location = /nginx_status {
    stub_status;
    allow 127.0.0.1;
    deny all;
}
```

It reports active connections, accepted and handled connections, and requests. If `handled` is smaller than `accepts`, a limit was reached. An exporter can turn this into metrics. Rates of status codes and times come from the access log. Alert on the share of 5xx answers and on high response times, not on CPU use alone.

Log files grow without end. `logrotate` moves them away and sends `USR1`, so that Nginx opens new files. Without this signal, it goes on writing into the moved file. In containers, write to `/dev/stdout` and `/dev/stderr`.

### Exercise

In the log you see: `status 502, rt 0.003, up "10.0.1.11:8000, 10.0.1.12:8000", up_status "502, 502"`. The error log says `Connection refused` for both. Ten minutes earlier, a release took place. What do you conclude, and what do you check?

### Solution

Nginx tried both servers, and both refused within milliseconds, so the network works, but nothing listens on port 8000. The release is the likely cause. Check whether the processes run (`systemctl status` or the container list), whether they listen on another port, or only on `127.0.0.1` (`ss -ltnp`). Go back to the old version first, and then search. For the future, release one server after the other and check its health before you go on.

### Key points

- Log `$request_time` and `$upstream_response_time` to separate a slow client from a slow application.
- 502 means no valid answer, 504 means no answer in time, 499 means the client went away.
- The error log names the address and the system error. Read it first.
- Ask the application directly from the same machine, to divide the problem in two.

### Questions

Question: What is the difference between 502 and 504?
Answer: With 502, Nginx could not connect or got an invalid or broken answer. With 504, the connection worked, but the answer did not come within the timeout. 502 suggests a stopped or crashed application, 504 a slow one.

Question: What does status 499 tell you?
Answer: The client closed the connection before Nginx could answer. Usually the application was slow and the user, a mobile app or a load balancer in front gave up. Check the times of these entries. A constant value shows a timeout in front.

Question: Users complain about slow downloads, and request_time is high, but upstream_response_time is low. What does it mean?
Answer: The application answered fast. The time goes into sending to the client, so the client connection or the network is slow. Changes in the application would not help. A smaller file or a delivery network near the users would.

Question: Rare 502 errors appear with the message upstream prematurely closed connection, although the application is healthy. What can cause it?
Answer: The application closes idle keepalive connections at the same moment when Nginx sends a new request on one of them. Set the idle time of the application longer than that of Nginx. Other causes are workers that restart after a number of requests or are killed for memory.

## Project: an application behind Nginx in containers
Now you build the setup that you meet in most jobs: a front end with static files, an API in two copies, HTTPS, a cache, limits and good logs. It runs on any machine with Docker, so you can break it and repair it.

### Step 1: the files

```text
shop/
  compose.yaml
  api/app.py
  web/index.html
  web/assets/app.4f1a.js
  nginx/nginx.conf
  nginx/certs/   (made in step 3)
```

The API uses only the standard library of Python. It returns its own name, so that you see the load balancing.

```python
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Api(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        body = json.dumps({
            "path": self.path,
            "server": os.environ.get("HOSTNAME", "local"),
            "client": self.headers.get("X-Forwarded-For"),
            "scheme": self.headers.get("X-Forwarded-Proto"),
        }).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8000), Api).serve_forever()
```

It listens on `0.0.0.0`. With `127.0.0.1`, it would be reachable only inside its own container, and Nginx would answer 502.

### Step 2: compose

```yaml
services:
  api1: &api
    image: python:3.13-slim
    command: python /app/app.py
    volumes: ["./api:/app:ro"]
    init: true
  api2: *api
  nginx:
    image: nginx:stable
    ports: ["8080:80", "8443:443"]
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/certs:/etc/nginx/certs:ro
      - ./web:/srv/web:ro
    depends_on: [api1, api2]
```

Only Nginx has open ports. The API cannot be reached from outside, except through the proxy.

### Step 3: a certificate for tests

```bash
mkdir -p nginx/certs
openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost" \
  -keyout nginx/certs/key.pem -out nginx/certs/cert.pem
```

The browser will warn, because no known authority signed it. For curl, use `--cacert`.

### Step 4: the configuration

```nginx
worker_processes auto;
events { worker_connections 4096; }

http {
    include /etc/nginx/mime.types;
    server_tokens off;
    sendfile on;
    gzip on;
    gzip_types text/css text/javascript application/javascript application/json;

    log_format short '$remote_addr "$request" $status '
                     'rt=$request_time up=$upstream_addr '
                     'ut=$upstream_response_time c=$upstream_cache_status';
    access_log /dev/stdout short;

    limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
    limit_req_status 429;
    proxy_cache_path /var/cache/nginx/api keys_zone=api:10m max_size=100m;

    upstream api {
        zone api_servers 64k;
        server api1:8000 max_fails=2 fail_timeout=5s;
        server api2:8000 max_fails=2 fail_timeout=5s;
        keepalive 16;
    }

    server {
        listen 80 default_server;
        return 301 https://localhost:8443$request_uri;
    }

    server {
        listen 443 ssl;
        http2 on;
        server_name localhost;
        ssl_certificate     /etc/nginx/certs/cert.pem;
        ssl_certificate_key /etc/nginx/certs/key.pem;
        root /srv/web;

        location / { try_files $uri /index.html; }

        location /assets/ {
            try_files $uri =404;
            expires 1y;
        }

        location /api/ {
            limit_req zone=api burst=20 nodelay;
            proxy_pass http://api/;
            proxy_http_version 1.1;
            proxy_set_header Connection "";
            proxy_set_header Host $host;
            proxy_set_header X-Forwarded-For $remote_addr;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_connect_timeout 2s;
            proxy_read_timeout 10s;
        }

        location = /api/prices {
            proxy_pass http://api/prices;
            proxy_cache api;
            proxy_cache_valid 200 5s;
            proxy_cache_use_stale error timeout updating;
            add_header X-Cache $upstream_cache_status always;
        }
    }
}
```

Go through it once in the order of a request:

- The first server block has only one task: it sends everybody from HTTP to HTTPS, with the same path.
- `location /` serves the front end. Unknown paths get the start page, because the browser does the routing.
- `location /assets/` answers 404 for a missing file, so that a script is never replaced by HTML.
- `location /api/` cuts off `/api` with the slash at the end of `proxy_pass`. The timeouts are short, since a healthy copy answers fast.
- `location = /api/prices` is an exact match and wins over `/api/`. Its answers are kept for five seconds.
- `zone api_servers` lets all workers share what they know about failed copies.

`X-Forwarded-For` gets only `$remote_addr` here. Nginx is the first proxy, so nothing that the client sends in this header is kept.

### Step 5: start and test

```bash
docker compose up -d
docker compose exec nginx nginx -t
C="curl -s --cacert nginx/certs/cert.pem"
$C https://localhost:8443/api/users
$C https://localhost:8443/api/users
$C -D - -o /dev/null https://localhost:8443/api/prices | grep -i x-cache
for i in $(seq 40); do
  $C -o /dev/null -w "%{http_code}\n" https://localhost:8443/api/x &
done | sort | uniq -c
```

You should see `/users` as the path, without `/api`, and the name of the server changing between the two copies. The second request for prices within five seconds is a `HIT`. In the last test, some of the 40 requests get 429.

### Step 6: break it

1. Stop one copy: `docker compose stop api1`. Requests still work. The log shows two addresses for the first ones.
2. Stop both. `/api/users` gives 502. `/api/prices` still answers with the last value, marked `STALE`, if you called it before.
3. Write an error into the configuration and run `docker compose exec nginx nginx -s reload`. The site goes on with the old one.
4. Recreate the copies with `docker compose up -d --force-recreate api1 api2`. If their addresses changed, Nginx gives 502 until a reload, because names are looked up at the start.

> An editor may replace the file `nginx.conf` instead of changing it. A container with a single mounted file then still sees the old one. Mount the folder, or recreate the container.

### Before real production

- Real certificates with automatic renewal and a reload.
- Logs collected in one place, and alerts on 5xx and on the end of the certificate.
- The configuration in Git, with `nginx -t` in the pipeline before each release.
- Two Nginx servers behind a balancer or a shared address, because one Nginx is a single point of failure.
- Run without root: the image `nginxinc/nginx-unprivileged` listens on 8080.

### Exercise

Add a rule: the path `/api/admin/` must be reachable only from `10.0.0.0/8`, and it needs a longer timeout of 60 seconds. Which settings of `/api/` must you repeat, and why?

### Solution

```nginx
location /api/admin/ {
    allow 10.0.0.0/8;
    deny all;
    include /etc/nginx/proxy-headers.conf;
    proxy_pass http://api/admin/;
    proxy_read_timeout 60s;
}
```

All proxy settings must be repeated, because only one location handles a request, and nothing is taken over from `/api/`. So move the shared lines into a file and include it in both places. Notice the path in `proxy_pass`: the matched part is now `/api/admin/`, so the target must contain `/admin/`.

### Key points

- Only the proxy has public ports, and applications listen on all addresses of their own container.
- Repeated proxy settings belong in an included file.
- Test the failures too: a stopped copy, a broken configuration, changed addresses.
- `nginx -t` in the pipeline stops broken files before they reach a server.

### Questions

Question: In a container setup, Nginx answers 502 although the application runs and answers inside its container. What is the likely reason?
Answer: The application listens only on 127.0.0.1 of its own container, or Nginx uses 127.0.0.1, which is the Nginx container itself. Listen on 0.0.0.0, and use the service name in proxy_pass.

Question: How do you make sure that a broken configuration never reaches production?
Answer: Keep it in Git with a review, run nginx -t in the pipeline with the same image version, and use reload instead of restart. The reload refuses broken files. A short test with curl after the release checks the behavior, which the syntax check cannot see.

Question: Why does stopping one of two API servers hardly affect users in this setup?
Answer: The connection attempt fails, and proxy_next_upstream sends the request to the other server. After two failures, the stopped server is skipped for five seconds. Only requests that were running at the moment of the stop can fail.

Question: One Nginx balances four application servers. What is still missing for high availability?
Answer: Nginx itself is a single point of failure. Run at least two, behind a cloud load balancer or with an address that moves to the other machine when one fails, and deploy the same configuration to both.
