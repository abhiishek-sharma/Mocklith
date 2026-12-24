---
title: First steps with Nginx
level: basic
---

## What Nginx does and a first running server
An application written in Python, Java or JavaScript can answer HTTP requests by itself. So why does almost every company put another program in front of it? Because the job at the front door is different from the job of the application. The front door must hold thousands of slow connections, speak TLS, send files quickly, refuse abuse and choose between several copies of the application. **Nginx** (say "engine x") is a small and fast server that does this work.

### The roles it can play

| Role | What Nginx does |
|---|---|
| Web server | sends files from a disk: HTML, scripts, images |
| Reverse proxy | passes requests to an application and returns its answers |
| Load balancer | spreads requests over several copies of an application |
| TLS endpoint | encrypts the traffic with the browser |
| Cache | keeps answers and serves them again without the application |
| Gate | limits speed, blocks addresses, asks for a password |

One Nginx often plays all of them at the same time. A **reverse proxy** stands in front of servers and acts for them. A normal, or forward, proxy stands in front of clients and acts for them, for example in an office network.

### Install and start it

On Debian and Ubuntu, one package is enough. The service starts at once.

```bash
sudo apt update
sudo apt install nginx
sudo systemctl status nginx
curl -I http://localhost
```

`curl -I` asks only for the headers of the answer. You should see something like this:

```text
HTTP/1.1 200 OK
Server: nginx
Content-Type: text/html
Content-Length: 615
```

With Docker you need no installation. This command serves the files of the current folder on port 8080:

```bash
docker run --rm -p 8080:80 \
  -v "$PWD":/usr/share/nginx/html:ro nginx:stable
```

There are two release lines. **Mainline** gets new features first. **Stable** gets only important fixes during its life. Both are used in production.

### Where things are

| Path | Content |
|---|---|
| `/etc/nginx/nginx.conf` | the main configuration file |
| `/etc/nginx/conf.d/*.conf` | your sites, one file for each |
| `/etc/nginx/sites-available` and `sites-enabled` | the same idea in the Debian package |
| `/var/log/nginx/access.log` | one line for each request |
| `/var/log/nginx/error.log` | problems, with the reason |
| `/usr/share/nginx/html` or `/var/www/html` | the example page |

In the Debian layout, you write a file in `sites-available` and switch it on with a symbolic link in `sites-enabled`. Packages from the Nginx project use only `conf.d`.

### Your own first site

Create a folder with one page, and a file `/etc/nginx/conf.d/hello.conf`:

```nginx
server {
    listen 8081;
    root /srv/hello;
}
```

This says: for requests on port 8081, look for files in `/srv/hello`. Now test the files, load them and try the result.

```bash
sudo mkdir -p /srv/hello
echo "Hello from Nginx" | sudo tee /srv/hello/index.html
sudo nginx -t
sudo systemctl reload nginx
curl http://localhost:8081
```

`nginx -t` checks the configuration without using it. A **reload** makes the running server read its files again. Until you reload, an edit has no effect at all. This is the most common reason for "I changed it and nothing happened".

### If it does not work

Nginx does not run as you. The part that reads your files runs as a user such as `www-data` or `nginx`. That user needs read permission for the file, and permission to enter **every** folder above it. A site in a home folder often fails for this reason with `403 Forbidden`. The error log says `Permission denied` and names the path.

```bash
sudo tail -n 5 /var/log/nginx/error.log
namei -l /srv/hello/index.html
```

`namei -l` lists each folder in a path with its permissions, so you see at once which one blocks.

If the start fails with `Address already in use`, another program holds the port. `sudo ss -ltnp` shows which one.

### Exercise

You placed a page in `/home/dev/site/index.html` and set `root /home/dev/site;`. The browser shows `403 Forbidden`. The file itself has the permission `644`. Explain the cause and give two repairs.

### Solution

The file is readable for everybody, but the folder `/home/dev` usually is not open for other users, so the Nginx user cannot pass through it. The better repair is to move the site to a folder meant for this, such as `/srv/site`. The other one is `chmod o+x /home/dev`, which lets others pass through the home folder without listing it. The first is preferred, because it does not open a private folder.

### Key points

- Nginx is a web server, reverse proxy, load balancer, TLS endpoint and cache in one program.
- An edit counts only after `nginx -t` and a reload.
- The Nginx user needs access to every folder in the path of a file.
- The error log names the exact reason and path of a failure.

### Questions

Question: Why do you put Nginx in front of an application server that already speaks HTTP?
Answer: It handles work that applications do badly or should not do: many slow connections, TLS, static files, compression, limits and the choice between several copies. The application stays simple, and its port does not need to be reachable from the internet.

Question: What is the difference between a forward proxy and a reverse proxy?
Answer: A forward proxy acts for clients, for example for all computers in an office, and the servers see the proxy. A reverse proxy acts for servers. Clients talk to it as if it were the site, and they do not know which server behind it answers.

Question: You changed a configuration file, and the server behaves as before. What do you check first?
Answer: Whether the configuration was reloaded. I run nginx -t to see that it is valid, then reload. If that changes nothing, I use nginx -T to check that my file is really included in the active configuration.

Question: A static file has the permission 644 but Nginx answers 403. What can be wrong?
Answer: One of the parent folders does not let the Nginx user pass. Every folder on the path needs the execute permission for that user. The error log shows Permission denied with the path.

## How the configuration is built
Nginx has no graphical tool. Everything is in text files, and the rules of these files are few. If you learn them once, you can read any configuration, also one that somebody else wrote.

### Directives and contexts

A **simple directive** is a name with values and a semicolon: `listen 80;`. A **block directive** has braces instead: `server { ... }`. The inside of a block is called a **context**. Everything outside of all braces is the main context.

```nginx
user www-data;
worker_processes auto;
error_log /var/log/nginx/error.log warn;

events {
    worker_connections 1024;
}

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    access_log /var/log/nginx/access.log;
    sendfile on;
    server_tokens off;

    server {
        listen 80;
        server_name www.example.com;
        root /srv/www;

        location /docs/ {
            autoindex on;
        }
    }
}
```

Read it from the outside to the inside:

- The main context sets the user and the number of worker processes. `auto` means one for each CPU core.
- `events` holds settings for connections.
- `http` holds everything about HTTP. There is only one such block.
- `server` describes one site, and `location` a group of paths in that site.
- `include` reads another file as if its text stood there. `mime.types` maps endings such as `.css` to content types. Without it, browsers refuse your style sheets, because their type is wrong.
- `server_tokens off` hides the version number in answers and error pages.

Each directive is allowed only in certain contexts. If you put `listen` into a `location`, the test fails with `"listen" directive is not allowed here`.

### Inheritance, and its trap

A value set outside is valid inside, unless the inner block sets its own. So `root` in the `server` counts for all its locations.

For directives that can appear several times, such as `add_header` and `proxy_set_header`, there is a trap. An inner block inherits them **only if it has none of its own**. One line inside a location removes all lines from outside.

```nginx
server {
    add_header X-Frame-Options "DENY";
    add_header X-Content-Type-Options "nosniff";

    location /assets/ {
        # Both headers above are lost here.
        add_header Cache-Control "public, max-age=3600";
    }
}
```

The files in `/assets/` get only `Cache-Control`. The common solution is a small file with the shared lines, which you include in each block that adds its own.

### Variables

Names with a dollar sign are **variables**. Nginx computes most of them for each request.

| Variable | Content |
|---|---|
| `$host` | the host name of the request, in small letters |
| `$uri` | the current path, decoded and cleaned, without the query |
| `$request_uri` | the original path with the query, exactly as sent |
| `$args` | the query text after the `?` |
| `$remote_addr` | the address of the client |
| `$scheme` | `http` or `https` |
| `$http_user_agent` | any request header: `$http_` plus the name with `_` |

You can make your own with `set $name value;` or `map`, which a later lesson explains.

### Test, reload, print

```bash
sudo nginx -t                 # check syntax and referred files
sudo nginx -s reload          # or: sudo systemctl reload nginx
sudo nginx -T | less          # print the full active set of files
nginx -V                      # version and compiled modules
```

During a **reload**, the main process reads the new files. If they are good, it starts new worker processes. The old ones take no new connections, finish what they have and end. No request is lost. If the files contain an error, the old configuration simply stays active.

A **restart** stops everything and starts again. With a broken file, Nginx does not come back, and the site is down. So in scripts always write `nginx -t && systemctl reload nginx`: the reload runs only after a good test.

> `nginx -t` does not find everything. It checks the syntax, opens certificates and log files, and looks up names in the files. It cannot know whether your application really listens on the port that you wrote.

### Size and time units

Sizes take `k`, `m` and in some places `g`: `client_max_body_size 20m;`. Times take `ms`, `s`, `m`, `h` and `d`: `expires 30d;`. A number without a unit usually means seconds or bytes.

### Exercise

A server block has `add_header Strict-Transport-Security "max-age=31536000";`. A security scan reports that the header is missing for everything below `/api/`. In that location you find `add_header X-Api "2";`. Explain it and repair it.

### Solution

`add_header` lines are inherited only by blocks that have none of their own. The line in the location switches off the one from the server. Repeat the line in the location, or keep shared headers in one file:

```nginx
location /api/ {
    include /etc/nginx/snippets/security-headers.conf;
    add_header X-Api "2";
}
```

An included file is better, because the next shared header needs only one change.

### Key points

- Contexts are nested: main, `http`, `server`, `location`, and each directive has its allowed places.
- `add_header` and `proxy_set_header` from outside are lost if the inner block has one of its own.
- A reload keeps the old configuration when the new one is broken. A restart does not.
- `nginx -T` prints what is really active.

### Questions

Question: What happens inside Nginx when you reload?
Answer: The main process reads and checks the new configuration. If it is valid, it starts new workers with it and asks the old workers to finish their current connections and then exit. If it is not valid, the old workers simply go on.

Question: You set a security header in the server block, and it is missing in one location. Why?
Answer: That location has its own add_header line. Such directives are inherited only when the inner level defines none. Repeat them there, usually with an included file.

Question: What is the difference between $uri and $request_uri?
Answer: $request_uri is the original request line part with the query, unchanged. $uri is the decoded and cleaned path without the query, and it changes when Nginx rewrites the request internally.

Question: Why is a restart in a deployment script riskier than a reload?
Answer: A restart ends the running server first. If the new files have an error, Nginx cannot start and the site stays down. A reload with the same error is refused, and the old workers continue. A restart also cuts open connections.

## Which server block answers a request
One machine often serves many sites on the same address and the same port. The browser connects to an IP address, so how does Nginx know which site is wanted? The answer is in the request: the `Host` header holds the name that the user typed.

### Two steps

Nginx chooses in this order:

1. **Address and port.** It looks at all `listen` lines and keeps the server blocks that match the address and port of the connection.
2. **Name.** Among these, it compares the `Host` header with `server_name`.

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    root /srv/main;
}

server {
    listen 80;
    server_name shop.example.com;
    root /srv/shop;
}
```

`listen 80;` means port 80 on all IPv4 addresses. Write `listen [::]:80;` in addition for IPv6. `listen 127.0.0.1:8080;` is reachable only from the machine itself.

### Kinds of names

`server_name` accepts four kinds, and they are checked in this order:

| Order | Kind | Example |
|---|---|---|
| 1 | exact name | `shop.example.com` |
| 2 | longest name that starts with a star | `*.example.com` |
| 3 | longest name that ends with a star | `mail.*` |
| 4 | first regular expression in the file | `~^api\d+\.example\.com$` |

A star may stand only at the start or the end, next to a dot. A regular expression starts with `~`. The special form `.example.com` means the name itself and all names below it.

### The default server

If no name fits, Nginx does not refuse the request. It uses the **default server** of that port. This is the first block with that `listen` line, unless one is marked with `default_server`.

This small program follows the same rules, without regular expressions:

```python
servers = [
    {"names": ["example.com", "www.example.com"], "root": "main"},
    {"names": ["shop.example.com"], "root": "shop"},
    {"names": ["*.example.com"], "root": "other"},
]


def choose(host):
    for server in servers:
        if host in server["names"]:
            return server["root"]
    best = ("", servers[0]["root"] + " (default)")
    for server in servers:
        for name in server["names"]:
            if name.startswith("*.") and host.endswith(name[1:]):
                best = max(best, (name, server["root"]), key=lambda b: len(b[0]))
    return best[1]


for host in ["shop.example.com", "blog.example.com", "203.0.113.7"]:
    print(host, "->", choose(host))
```

Output:
```text
shop.example.com -> shop
blog.example.com -> other
203.0.113.7 -> main (default)
```

The last line is important. Someone who types your IP address, or points a foreign name at it, sees your first site. The same happens after a typing error in `server_name`: you get the wrong site and no error message.

### A safe default

Say clearly what happens to unknown names. This block drops them:

```nginx
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    return 444;
}
```

`444` is a special code of Nginx. It closes the connection without any answer. The name `_` has no magic. It is only a name that no real request will have, and `default_server` does the work.

For HTTPS, the default block needs its own handling, because the certificate is chosen before the request is read. The browser sends the wanted name during the TLS handshake (this is called **SNI**), and Nginx uses it to find the block and its certificate. In the default block for port 443 you can write `ssl_reject_handshake on;`. Then unknown names are refused before any certificate is shown.

### Several files, one set of rules

It does not matter in which file a server block stands. Nginx reads all included files into one configuration first. If two blocks have the same port and the same name, the test prints the warning `conflicting server name ... ignored`, and the second block never gets a request. This happens easily when somebody copies a file as a backup and leaves it in `conf.d` with the ending `.conf`.

### Testing without DNS

You can test a site before its name exists. Tell curl what to send:

```bash
curl -H "Host: shop.example.com" http://127.0.0.1/
curl --resolve shop.example.com:443:127.0.0.1 https://shop.example.com/
```

The first form sets the header by hand and works for plain HTTP. The second gives curl a fixed address for the name, so that the TLS handshake also uses the right name.

### Exercise

Three blocks listen on port 80, in this order: `server_name *.example.com;`, `server_name api.example.com;`, `server_name ~^api;`. None is marked as default. Which block answers for `api.example.com`, for `api.example.org` and for `example.com`?

### Solution

- `api.example.com`: the second block. An exact name is always checked first, and the order in the file does not matter.
- `api.example.org`: the third block. No exact name and no star name fits, and the regular expression matches names that begin with `api`.
- `example.com`: the first block, but only because it is the default. The star form `*.example.com` does not include the bare name.

### Key points

- Nginx first selects by address and port, then by the `Host` header.
- Exact names win, then names with a star, then regular expressions.
- An unknown name goes to the default server and causes no error.
- Mark a `default_server` that refuses unknown names.

### Questions

Question: How can one Nginx serve twenty sites on one IP address?
Answer: Each site has a server block with its server_name. The browser sends the name in the Host header, and for HTTPS also in the TLS handshake with SNI. Nginx compares it with the names and picks the block.

Question: Visitors of a new domain see a different site of the same server. What is the likely cause?
Answer: No server_name matches, so the default server for that port answered. Often the name has a typing error, the file is not included or the server was not reloaded. nginx -T shows the active names.

Question: What does server_name _ do?
Answer: Nothing special. It is an invalid name that never matches a real request. A block catches unknown names because of default_server on its listen line, not because of the underscore.

Question: Why is a wrong Host header a security topic?
Answer: Applications often build links, such as password reset links, from the Host header. If unknown names reach the application, an attacker can send a request with their own name in it. A default server that refuses unknown names stops this at the door.

## Static files with root, alias and try_files
Sending files is the task that Nginx does best. You give it a folder, and it maps the path of each request to a file. Most errors with static files come from a wrong idea of how this mapping works.

### root adds the whole path

With `root`, Nginx puts the folder and the **complete** request path together.

```nginx
location /images/ {
    root /srv/www;
}
```

A request for `/images/logo.png` reads `/srv/www/images/logo.png`. The part `/images/` stays in the path. If you write `root /srv/www/images;` here, Nginx looks for `/srv/www/images/images/logo.png` and answers 404.

### alias replaces the matched part

With `alias`, the part that the location matched is **replaced** by the folder.

```nginx
location /img/ {
    alias /srv/media/pictures/;
}
```

Now `/img/logo.png` reads `/srv/media/pictures/logo.png`. Use it when the address and the folder have different names. In all other cases `root` is simpler.

| Directive | Request `/img/a.png` in `location /img/` |
|---|---|
| `root /data;` | `/data/img/a.png` |
| `alias /data/;` | `/data/a.png` |

> With `alias`, end both the location and the folder with a slash. If you write `location /img { alias /srv/media/pictures/; }`, a request for `/img../secret.txt` reads `/srv/media/pictures/../secret.txt`, which is outside of the folder. This mistake is a well-known security hole.

### index and folders

If the path ends with a slash, Nginx looks for the files named in `index`, in order:

```nginx
index index.html index.htm;
```

If none exists, the answer is 403, unless `autoindex on;` lists the folder. Keep it off, unless you want visitors to see every file name. If somebody asks for a folder without the final slash, Nginx answers with a redirect that adds it.

### try_files

`try_files` checks several candidates and uses the first that exists. The last value is different: it is not checked but used in any case, as an internal jump to another path or as a status code.

```nginx
location / {
    try_files $uri $uri/ =404;
}
```

This tries the file, then the folder, and then answers 404. For a **single-page application**, the browser builds the pages itself. A path such as `/orders/17` exists only in the JavaScript, not on the disk. After a refresh, the browser asks the server for it. So the last value is the start page:

```nginx
server {
    listen 80;
    server_name app.example.com;
    root /srv/app;

    location / {
        try_files $uri /index.html;
    }

    location /assets/ {
        try_files $uri =404;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
    }
}
```

The second location matters. Without it, a missing script would return the HTML of the start page with status 200, and the browser would show a strange syntax error, `Unexpected token '<'`. Files in `/assets/` normally have a checksum in the name, so they may be cached for a year. The start page must be checked each time, because it names the newest scripts.

### Large files and ranges

Nginx answers **range requests** by itself. A video player can ask for a part of a file and gets status `206`. For protected downloads, let the application decide and let Nginx send. The application checks the user and answers with the header `X-Accel-Redirect: /protected/report.pdf`. Nginx then sends the file from an `internal` location, which outside requests cannot reach:

```nginx
location /protected/ {
    internal;
    alias /srv/reports/;
}
```

The application process is free again after a few milliseconds, although the download may take minutes.

### Exercise

Files are in `/srv/manuals/en/intro.html`. They must be reachable as `/help/en/intro.html`. Write the location. Then say what goes wrong with `location /help/ { root /srv/manuals; }`.

### Solution

```nginx
location /help/ {
    alias /srv/manuals/;
}
```

With `root /srv/manuals;`, Nginx would add the whole path and look for `/srv/manuals/help/en/intro.html`. This folder does not exist, so every page would be 404. The error log shows the full path that was tried, which makes this mistake easy to see.

### Key points

- `root` adds the full request path to the folder. `alias` replaces the matched part.
- End both the location and the `alias` path with a slash.
- The last value of `try_files` is a fallback that is used without a check.
- A single-page application needs `/index.html` as the fallback, but not for its assets.

### Questions

Question: What is the difference between root and alias?
Answer: root joins the folder with the complete request path, so the location part stays in the file path. alias replaces the part matched by the location with the folder. Use alias when the public path and the folder name differ.

Question: A single-page application works, but a refresh on /orders/17 gives 404. Why, and what is the fix?
Answer: The path exists only in the browser router. On refresh, the browser asks the server, which finds no such file. Use try_files $uri /index.html, so that unknown paths return the start page and the router can read the address.

Question: After a deployment, some users get the error Unexpected token '<' in a script. What happened?
Answer: An old page asks for a script that the deployment removed. The fallback of the single-page application answers with index.html, so the browser reads HTML as JavaScript. Return 404 for missing assets, keep old assets for a while, and do not cache index.html.

Question: How can an application protect downloads without sending the files itself?
Answer: It checks the rights and answers with an X-Accel-Redirect header that names a path. Nginx maps this path to an internal location and sends the file. Clients cannot request the internal location directly.
