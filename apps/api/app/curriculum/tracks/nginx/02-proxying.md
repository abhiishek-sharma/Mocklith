---
title: Locations, proxying and load balancing
level: intermediate
---

## How Nginx picks a location
A server block usually has several locations. Two of them can match the same path. Many people guess that the first one in the file wins, and then they search for hours. The real rule has a fixed order, and you can learn it in five minutes.

### The five forms

| Form | Name | Matches |
|---|---|---|
| `location = /health` | exact | only this path |
| `location ^~ /static/` | prefix with priority | paths that begin with this, no regular expressions after it |
| `location /static/` | prefix | paths that begin with this |
| `location ~ \.php$` | regular expression | with difference between large and small letters |
| `location ~* \.(png\|jpg)$` | regular expression | without this difference |

### The order of the search

1. If an exact location (`=`) fits, it is used at once.
2. Nginx finds the **longest** prefix that fits and remembers it. The order in the file does not matter here.
3. If this longest prefix has `^~`, the search ends, and it is used.
4. Otherwise the regular expressions are tried **in the order of the file**. The first that fits is used.
5. If none fits, the remembered prefix is used.

So a regular expression beats a normal prefix, however long the prefix is. This program contains the whole rule:

```python
import re

locations = [
    ("=", "/health", "A"),
    ("", "/", "B"),
    ("", "/files/", "C"),
    ("^~", "/static/", "D"),
    ("~*", r"\.(png|css)$", "E"),
    ("~", r"^/files/.*\.pdf$", "F"),
]


def pick(path):
    longest = ("", "", None)
    for kind, pattern, name in locations:
        if kind == "=" and path == pattern:
            return name
        if kind in ("", "^~") and path.startswith(pattern):
            longest = max(longest, (kind, pattern, name), key=lambda x: len(x[1]))
    if longest[0] == "^~":
        return longest[2]
    for kind, pattern, name in locations:
        flags = re.I if kind == "~*" else 0
        if kind.startswith("~") and re.search(pattern, path, flags):
            return name
    return longest[2]


for path in ["/health", "/health/", "/files/a.txt", "/files/a.PNG",
             "/static/site.css", "/files/b.pdf"]:
    print(f"{path:18}{pick(path)}")
```

Output:
```text
/health           A
/health/          B
/files/a.txt      C
/files/a.PNG      E
/static/site.css  D
/files/b.pdf      F
```

Look at `/files/a.PNG`. The prefix `/files/` fits, but the regular expression `E` takes the request. If you want everything below `/files/` to stay in one place, write `^~ /files/`.

### What is compared

Nginx compares the **path** without the query. `location ~ id=5` can never match `/item?id=5`. Before the comparison, the path is cleaned: `%20` becomes a space, `/a/../b` becomes `/b`, and several slashes become one.

### One location at a time

A request is handled by exactly one location. Settings of another matching location are not added. If `/api/` has the proxy settings and `~ \.json$` also fits, a request for `/api/data.json` gets only the settings of the second one, and the application never sees it.

Some directives start the search again with a new path: `try_files` with its last value, `index`, `error_page` and `rewrite ... last`. This is called an **internal redirect**. The browser does not notice it. It explains why a request for `/` can end in `location ~ \.html$`: `index` turned `/` into `/index.html`, and the search began again.

A **named location** such as `location @backend` can be reached only by such a jump. It is useful as the last value of `try_files`:

```nginx
location / {
    try_files $uri @backend;
}

location @backend {
    proxy_pass http://127.0.0.1:8000;
}
```

Existing files are sent directly. Everything else goes to the application.

### Habits that prevent trouble

- Use prefixes where you can. They are fast, and their order does not matter.
- Use few regular expressions, and keep them next to each other, because their order matters.
- Use `=` for one hot path such as `/health` or `/`.
- To find out which location answered, add a header for a moment: `add_header X-Loc "files" always;`.

### Exercise

A server has `location / {...}` (1), `location /docs/ {...}` (2), `location ~ ^/docs/v\d+/ {...}` (3), `location ~ \.html$ {...}` (4). Which one handles `/docs/v2/a.html`, `/docs/a.html`, `/docs/a.txt`? What changes if 3 and 4 swap their places?

### Solution

`/docs/v2/a.html` is handled by 3, the first regular expression that fits. `/docs/a.html` goes to 4, although `/docs/` is a longer literal match. `/docs/a.txt` goes to 2, because no regular expression fits. After the swap, `/docs/v2/a.html` goes to 4. The two other results stay the same.

### Key points

- Order: exact, then longest prefix, then regular expressions in file order, then back to the prefix.
- `^~` on the longest prefix stops the search for regular expressions.
- The query is never part of the match.
- Only one location handles a request, and nothing is merged from others.

### Questions

Question: Explain how Nginx selects a location.
Answer: An exact match with = wins at once. Otherwise Nginx remembers the longest matching prefix. If it has ^~, it is used. If not, regular expressions are tried in file order, and the first match wins. Only if none matches is the remembered prefix used.

Question: What does ^~ mean, and when do you use it?
Answer: It is a normal prefix match, but if it is the longest one, regular expressions are skipped. I use it for folders such as /static/ or uploads, where a general rule for .php or .png must not take over.

Question: Requests for /api/export.csv never reach the application, but /api/export does. Why?
Answer: Probably a regular expression such as \.(csv|png)$ matches and wins over the prefix /api/. That location serves files or caches them. Change the prefix to ^~ /api/, or make the regular expression narrower.

Question: Can you select a location by a query parameter?
Answer: No. Only the path is compared. Use a map or an if on $arg_name inside the location, or decide in the application.

## Passing requests to an application
Your application listens on `127.0.0.1:8000`. Users should reach it on port 443 with a proper name. The directive `proxy_pass` connects the two. It is short, but two details cause most of the problems: the headers and a slash.

### The minimum and the headers

```nginx
server {
    listen 80;
    server_name app.example.com;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

There are now two connections: from the browser to Nginx and from Nginx to the application. The application sees only the second. Without help, it believes that every user has the address `127.0.0.1`, that the site is called `127.0.0.1:8000` and that nobody uses HTTPS.

- `Host` passes on the name that the user typed. By default Nginx sends the name from `proxy_pass`.
- `X-Forwarded-For` is a list of addresses. `$proxy_add_x_forwarded_for` takes the list from the request and adds the address of the client.
- `X-Forwarded-Proto` says `https` or `http`. Without it, an application that forces HTTPS redirects forever, because it always sees `http`.

> A client can send its own `X-Forwarded-For`. So the left end of the list is not trustworthy. The application must be told which proxies it may trust, and it takes the last address that did not come from them.

If another load balancer stands in front of Nginx, `$remote_addr` is the address of that machine. The realip module repairs it: `set_real_ip_from 10.0.0.0/8;` names the trusted proxies, and `real_ip_header X-Forwarded-For;` names the header. Never trust all addresses here, or any visitor can choose their address in your logs and limits.

### The slash at the end

Compare these two lines inside `location /api/`:

| `proxy_pass` | Request | The application receives |
|---|---|---|
| `http://127.0.0.1:8000` | `/api/users` | `/api/users` |
| `http://127.0.0.1:8000/` | `/api/users` | `/users` |
| `http://127.0.0.1:8000/v2/` | `/api/users` | `/v2/users` |
| `http://127.0.0.1:8000/v2` | `/api/users` | `/v2users` |

The rule: if `proxy_pass` has nothing after the port, the path goes on unchanged. If it has a path, even only `/`, the part that the location matched is replaced by this path. The last row shows what happens if one slash is missing.

In a location with a regular expression, you cannot give a path this way. Use `rewrite` or a captured group instead.

### Variables and names

Nginx looks up a host name in `proxy_pass` **once**, when it loads the configuration. If the address behind the name changes later, for example in a cloud or with containers, Nginx goes on with the old one until the next reload. With a variable, the name is looked up again while Nginx runs, and this needs a `resolver`:

```nginx
resolver 127.0.0.11 valid=10s;

location / {
    set $backend http://shop:8000;
    proxy_pass $backend;
}
```

`127.0.0.11` is the DNS server inside of Docker networks. A side effect: Nginx also starts when the name does not exist yet. Without the variable, it stops with `host not found in upstream`.

### Redirects and cookies of the application

If the application redirects to `http://127.0.0.1:8000/login`, the browser could not follow. `proxy_redirect` rewrites the `Location` header, and its default setting handles the common case. If `Host` and `X-Forwarded-Proto` are right, most frameworks create right addresses by themselves.

### Keeping connections open

A new TCP connection for each request costs time. Since version 1.29.7, Nginx speaks HTTP/1.1 to applications and reuses connections by default. Older versions used HTTP/1.0 and closed each connection. There you need three lines, which do no harm in new versions:

```nginx
upstream app {
    server 127.0.0.1:8000;
    keepalive 32;
}
# In the location:
#   proxy_pass http://app;
#   proxy_http_version 1.1;
#   proxy_set_header Connection "";
```

`keepalive 32` is the number of **idle** connections that each worker keeps. It is not a limit for all connections.

### Exercise

The application has the paths `/users` and `/orders`. The public addresses must be `/api/v1/users` and `/api/v1/orders`. Write the location. What reaches the application if you forget the last slash in the location, but not in `proxy_pass`?

### Solution

```nginx
location /api/v1/ {
    proxy_pass http://127.0.0.1:8000/;
}
```

With `location /api/v1` and `proxy_pass http://127.0.0.1:8000/;`, only `/api/v1` is replaced by `/`. So `/api/v1/users` becomes `//users`, and many applications answer 404. Let both end with a slash, or neither.

### Key points

- The application sees Nginx as its client, so pass on host, address and scheme in headers.
- A path in `proxy_pass`, even a single slash, replaces the matched part.
- A name in `proxy_pass` is looked up once at load, unless you use a variable and a resolver.
- Trust forwarded addresses only from proxies that you know.

### Questions

Question: What is the difference between proxy_pass http://app; and proxy_pass http://app/; in location /api/?
Answer: Without the slash, the application receives the full path /api/users. With the slash, the matched part /api/ is replaced by /, so it receives /users.

Question: The application behind Nginx redirects from HTTPS to HTTPS in an endless loop. Why?
Answer: Nginx ends the TLS connection and speaks plain HTTP to the application. The application believes the request was not secure and redirects. Send X-Forwarded-Proto with $scheme, and configure the application to trust it from this proxy.

Question: Can an application use the first address in X-Forwarded-For as the address of the user?
Answer: Not safely. A client can send this header with invented values, and proxies add to the end. Go from the right, skip the known proxies and take the first address after them.

Question: After a container was replaced, Nginx answers 502 until it is reloaded. Why?
Answer: The name in proxy_pass was looked up when the configuration was loaded, and the new container has another address. Use a resolver with a variable, or an upstream server with the resolve parameter in versions that support it, or a stable address.

## Buffers, timeouts and other protocols
A user on a slow phone needs ten seconds to receive a page. Your application has eight worker processes. If each one waits for a slow phone, eight users are enough to block everything. **Buffering** in Nginx solves this. Knowing it also explains several error codes.

### What buffering does

By default, Nginx reads the answer of the application as fast as it can and keeps it in memory. The application is free again after milliseconds. Then Nginx sends the data to the client at the speed of the client. If the answer does not fit into the memory buffers, the rest goes to a temporary file.

The same is true for the other direction. Nginx reads the whole request body first and opens the connection to the application only then.

| Directive | Default | Meaning |
|---|---|---|
| `proxy_buffering` | `on` | collect the answer of the application |
| `proxy_buffer_size` | 4k or 8k | buffer for the headers of the answer |
| `proxy_buffers` | 8 buffers of 4k or 8k | buffers for the body |
| `proxy_request_buffering` | `on` | collect the request body first |
| `client_max_body_size` | `1m` | largest allowed request body |

Two of them are well known from error messages. An upload of more than one megabyte gives `413` until you raise `client_max_body_size`. And `upstream sent too big header` in the error log, with status 502, means that the headers of the answer, often large cookies, do not fit into `proxy_buffer_size`.

### When buffering is wrong

Some answers must arrive piece by piece: server-sent events, progress messages, text from a language model. With buffering, the user sees nothing for a long time and then everything at once. Switch it off for these paths only:

```nginx
location /events/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_buffering off;
    proxy_read_timeout 1h;
}
```

An application can also decide for a single answer. It sends the header `X-Accel-Buffering: no`.

### Timeouts

| Directive | Default | The clock runs while Nginx waits for |
|---|---|---|
| `proxy_connect_timeout` | 60s | the connection to the application |
| `proxy_send_timeout` | 60s | the application to accept more data |
| `proxy_read_timeout` | 60s | the next piece of the answer |
| `client_header_timeout` | 60s | the headers of the request |
| `client_body_timeout` | 60s | the next piece of the body |

Notice the words "next piece". `proxy_read_timeout` does not limit the whole answer. A download that sends something every few seconds can run for an hour. A report that stays silent for 61 seconds ends with `504 Gateway Timeout`.

Raising this value to ten minutes hides a problem. Long work belongs in a background job, and the user asks for the result later. A short `proxy_connect_timeout` such as `3s` is almost always better than the default, since a healthy server on the same network answers in milliseconds.

### WebSockets

A **WebSocket** begins as an HTTP request that asks to change the protocol, with the headers `Upgrade` and `Connection`. These two are valid only for one connection, so a proxy does not pass them on by itself. You must say it:

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;

    location /ws/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 300s;
    }
}
```

`map` sets the variable `$connection_upgrade`: normally `upgrade`, and `close` if the client did not ask for an upgrade. Without these lines, the browser reports that the handshake failed, often with status 400 or 426. If connections break after exactly one minute of silence, the read timeout is the reason. Raise it, or let the application send a ping every 30 seconds.

### Applications that do not speak HTTP

PHP-FPM speaks **FastCGI**, not HTTP. For it there is a different directive. It works in the same way:

```nginx
location ~ \.php$ {
    try_files $uri =404;
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
    fastcgi_pass unix:/run/php/php-fpm.sock;
}
```

`SCRIPT_FILENAME` tells PHP which file to run. If it is wrong, you see `File not found.` and `Primary script unknown` in the log. The line with `try_files` ensures that only existing files are run.

| Directive | For |
|---|---|
| `proxy_pass` | HTTP and HTTPS |
| `fastcgi_pass` | PHP-FPM and other FastCGI programs |
| `uwsgi_pass` | Python with the uWSGI protocol |
| `grpc_pass` | gRPC, with HTTP/2 to the application |

For plain TCP or UDP, such as a database, there is a separate `stream { }` block beside `http`. It forwards bytes and knows nothing about paths or headers.

### Exercise

A report page needs 90 seconds and sends nothing before it is ready. Users get 504. A colleague sets `proxy_read_timeout 1h` in the `http` block. Give two reasons against it, and propose something better.

### Solution

First, the value counts for every application on this server, so a hanging backend now holds connections for an hour, and nobody notices the fault early. Second, users, browsers and other proxies in between still give up. As a quick fix, set `proxy_read_timeout 120s` only in the location of this report. The real solution is a job: the request starts the work and returns at once with `202`, and the page asks for the result.

### Key points

- Buffering frees the application from slow clients. Switch it off only for streams.
- `proxy_read_timeout` is the time between two pieces of data, not the total time.
- WebSockets need the `Upgrade` and `Connection` headers and a longer read timeout.
- 413 means `client_max_body_size`, and a too big header means `proxy_buffer_size`.

### Questions

Question: How does Nginx protect an application from slow clients?
Answer: It buffers. It reads the full request before it contacts the application, and it takes the full answer quickly and sends it slowly to the client. So an application worker is busy only for the real work.

Question: Server-sent events arrive all at once at the end. What do you change?
Answer: Response buffering collects them. Set proxy_buffering off for that location or send X-Accel-Buffering: no from the application, and raise proxy_read_timeout, because long silence would end the connection.

Question: What does proxy_read_timeout 60s limit exactly?
Answer: The time between two successive reads from the application, not the length of the whole answer. If nothing arrives for 60 seconds, the client gets a 504 or the running answer is cut.

Question: WebSocket connections drop after one minute without messages. Why?
Answer: The default proxy_read_timeout is 60 seconds and counts silence. Raise it for this location, or send regular ping frames from the application, which also helps with other proxies on the way.

## Load balancing over several servers
One copy of an application has two weaknesses. It can become too slow, and when it fails, everything is down. With several copies, Nginx can spread the requests and leave out a broken copy.

### The upstream block

```nginx
upstream shop {
    least_conn;
    server 10.0.1.11:8000 weight=3;
    server 10.0.1.12:8000;
    server 10.0.1.13:8000 max_fails=2 fail_timeout=10s;
    server 10.0.1.14:8000 backup;
}

server {
    listen 80;
    location / {
        proxy_pass http://shop;
    }
}
```

The name `shop` is free to choose, and `proxy_pass` uses it like a host name. A `backup` server gets requests only when all others are unavailable. `down` marks a server that must not be used, for example during repairs.

### Methods

| Method | Rule | Good for |
|---|---|---|
| round robin (default) | one after the other, by weight | equal servers and short requests |
| `least_conn` | the fewest active connections, with weight | requests of very different length |
| `ip_hash` | the client address selects the server | simple session binding |
| `hash $key consistent` | any key selects the server | caches: the same path, the same server |
| `random two least_conn` | two random ones, the less busy wins | several Nginx servers side by side |

With `weight=3`, a server gets three of five requests if two others have weight 1. Nginx does not send these three in a row. It mixes them, with an algorithm called smooth weighted round robin. In each round, every server gains its weight, the highest one is chosen, and it loses the sum of all weights:

```python
weights = {"a": 3, "b": 1, "c": 1}
current = dict.fromkeys(weights, 0)
total = sum(weights.values())
order = []

for _ in range(10):
    for name, weight in weights.items():
        current[name] += weight
    best = max(current, key=current.get)
    current[best] -= total
    order.append(best)

print(" ".join(order))
```

Output:
```text
a b a c a a b a c a
```

### When a server fails

Open source Nginx uses **passive checks**: it learns from real requests. If `max_fails` attempts fail within `fail_timeout`, the server is left out for the length of `fail_timeout`. The defaults are 1 and 10 seconds. A failure is normally a refused connection or a timeout.

`proxy_next_upstream` decides when the same request is tried on another server. The default is `error timeout`. Two points are important:

- Requests with methods such as `POST` are not sent again if they already reached a server, unless you add `non_idempotent`. Otherwise an order could be placed twice.
- If you add `http_502 http_503`, such answers also count as failures and are tried elsewhere.

Limit the attempts, so that a problem in all servers does not multiply the load: `proxy_next_upstream_tries 2;` and `proxy_next_upstream_timeout 5s;`.

**Active checks** ask a health address regularly, even without traffic. They are part of the commercial version. In other setups, the platform does this job. Kubernetes, for example, removes unready pods itself.

### Sessions

If the application keeps the login in its own memory, a user must always come back to the same server. This is called a **sticky session**. `ip_hash` does it by address, but a whole office shares one address, and a phone changes its address on the way. New versions (1.29.6 and later) can use a cookie: `sticky cookie srv_id expires=1h;`.

The better design keeps no state in the servers. Put sessions in a shared store such as Redis, or in a signed cookie. Then any server can answer, and you can remove one without logging out its users.

### Several workers, one view

Each worker process counts failures and connections for itself. With `zone shop 64k;` in the upstream block, they share this state in memory. Then `least_conn` and `max_fails` are exact for the whole Nginx, not only for one worker. The zone is also needed for `server name.example.com resolve;`, which follows changes in DNS in newer versions.

### Exercise

Three servers have the weights 5, 1 and 1. The first is taken out for repair with `down`. What share of the traffic did each get before, and what now? Say what you must check before you do this at noon.

### Solution

Before, they got 5/7, 1/7 and 1/7, about 71, 14 and 14 percent. Now the two small ones get 50 percent each. This is 3.5 times their usual load. Before you do it, check that each can carry half of the noon traffic. If not, do it at night, or add a server first.

### Key points

- `upstream` names a group of servers. The default method is weighted round robin.
- Failed servers are found by real requests and left out for `fail_timeout`.
- Requests that are not safe to repeat are not sent to a second server by default.
- Prefer stateless servers over sticky sessions.

### Questions

Question: Which load balancing methods do you know, and when do you use least_conn?
Answer: Round robin with weights, least_conn, ip_hash, hash on a key and random. least_conn is good when requests take very different times, because a server with long requests then gets fewer new ones.

Question: How does open source Nginx notice that a backend is down?
Answer: Passively, through real requests. After max_fails failures within fail_timeout, the server is skipped for fail_timeout. So a few users can be affected first, although proxy_next_upstream usually sends their request to another server.

Question: Why does Nginx not retry a POST on the next server?
Answer: The first server may have done the work before the connection broke. A second attempt could create a second order. Only methods that are safe to repeat are tried again, unless you add non_idempotent.

Question: With ip_hash, one of four servers gets half of all traffic. How can this be?
Answer: Many users come through one address, such as a company network, a mobile provider or another proxy in front. All of them are sent to the same server. Balance without ip_hash and keep sessions in a shared store, or use a cookie.

## Redirects, rewrites and map
Addresses change. A shop moves from `/item.php?id=7` to `/items/7`, a company drops the `www`, and old links must still work. Nginx can do this without the application. There are two different tools, and mixing them up leads to confusing results.

### Redirect or rewrite

- A **redirect** tells the browser to ask for another address. The user sees the new address, and it costs one more request.
- A **rewrite** changes the path only inside of Nginx. The browser does not notice.

| Code | Meaning | Method |
|---|---|---|
| `301` | moved forever, browsers remember it | POST may become GET |
| `302` | moved for now | POST may become GET |
| `307` | moved for now | stays the same |
| `308` | moved forever | stays the same |

> Test with 302 first. Browsers keep a 301 for a long time. If it was wrong, you cannot take it back from users who already received it.

### return is the simple tool

`return` ends the processing with a code, and for redirects with an address. It is fast and easy to read.

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://www.example.com$request_uri;
}

server {
    listen 443 ssl;
    server_name www.example.com;

    location = /old-prices { return 301 /prices; }
    location = /health { return 200 "ok\n"; }
    location /private/ { return 403; }
}
```

The first block sends everybody to one name with HTTPS. `$request_uri` keeps the path and the query. Write a fixed name here and not `$host`, unless unknown names are already refused.

### rewrite for patterns

`rewrite` takes a regular expression, a new path and a flag. Groups in round brackets are available as `$1`, `$2`.

```nginx
rewrite ^/item/(\d+)$ /items/$1 permanent;
rewrite ^/v1/(.*)$ /$1 break;
```

| Flag | Effect |
|---|---|
| `last` | stop here, and search the location again with the new path |
| `break` | stop here, and stay in this location |
| `redirect` | send 302 to the browser |
| `permanent` | send 301 to the browser |

Inside of a location, use `break` if the new path should be handled right there, for example by `proxy_pass`. With `last`, the search begins again. If the new path matches the same location and the same rule, you get a loop. Nginx stops after ten rounds with status 500 and `rewrite or internal redirection cycle` in the log.

The query is added automatically. If you do not want it, end the new path with a question mark: `rewrite ^/old$ /new? permanent;`.

### Why if is dangerous

`if` looks like a programming language, but it is part of the rewrite module. Inside a location, only `return` and `rewrite ... last` are fully predictable in it. Together with directives such as `add_header`, `proxy_pass` or `try_files`, the result can surprise you, because `if` creates a hidden inner location. There is also no `else`, and conditions cannot be nested. This use is fine:

```nginx
if ($request_method !~ ^(GET|HEAD|POST)$) {
    return 405;
}
```

### map instead of if

`map` creates a variable whose value depends on another one. It stands in the `http` block. It is computed only when it is used, so even a long table costs nothing for other requests.

```nginx
map $uri $new_uri {
    default "";
    /item.php      /items;
    /about-us.html /about;
    ~^/news/(\d+)$ /articles/$1;
}

map $http_user_agent $is_bot {
    default 0;
    ~*(crawler|spider) 1;
}

server {
    listen 80;
    if ($new_uri != "") {
        return 301 $new_uri;
    }
}
```

One `if` with a `return` handles a table of any length. You can keep the table in its own file and `include` it. A colleague without knowledge of Nginx can then add lines.

`map` also chooses other things: a log setting, a limit, a cache rule or the upstream for a slow release. For a fixed share of users, `split_clients` divides by a hash:

```nginx
split_clients "$remote_addr" $variant {
    10% new;
    *   old;
}
```

About 10 percent of the addresses get `new`, and an address always gets the same value. With `proxy_pass http://$variant;` and two upstream groups of these names, you have a simple canary release.

### Exercise

Old links look like `/blog.php?post=42`. The new address is `/blog/42`. Write a redirect. Remember what a location cannot see.

### Solution

A location does not see the query, but the variable `$arg_post` holds the value of the parameter `post`.

```nginx
location = /blog.php {
    if ($arg_post ~ ^\d+$) {
        return 301 /blog/$arg_post;
    }
    return 301 /blog;
}
```

The `if` contains only a `return`, so it is safe. The check for digits prevents that foreign text gets into the address.

### Key points

- `return` for simple redirects, `rewrite` for patterns, `map` for tables.
- `last` searches the location again, `break` stays in it.
- In a location, use `if` only with `return` or `rewrite ... last`.
- Browsers remember 301, so test with 302.

### Questions

Question: What is the difference between a redirect and a rewrite?
Answer: A redirect is an answer to the browser, which then sends a second request to the new address. A rewrite changes the path inside Nginx, without any message to the client, so the address bar stays the same.

Question: What do the flags last and break do in a rewrite?
Answer: Both stop the current set of rewrite rules. After last, Nginx searches a location for the new path. After break, the request stays in the current location and goes on with the new path.

Question: Why should you avoid if inside a location?
Answer: It belongs to the rewrite module and creates a hidden inner configuration, so other directives behave in unexpected ways. It is safe with return or rewrite last. For choosing values, map is clearer and works for all directives that accept variables.

Question: A form that is sent with POST to an old address arrives as a GET without data. Why?
Answer: The old address answers with 301 or 302, and browsers usually change the method to GET then. Use 308 or 307, which keep the method and the body.
